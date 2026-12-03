import {
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, QueryDeepPartialEntity, Repository } from 'typeorm';
import {
  isForeignKeyViolation,
  isUniqueViolation,
} from '../../../common/database/pg-errors';
import { Paginated, paginate } from '../../../common/pagination/paginated';
import type { AuthenticatedUser } from '../../auth';
import { Role } from '../../auth';
import {
  assertTransition,
  SourceService,
  VerificationStatus,
} from '../../source';
import { VillageService as SharedVillageService } from '../../village/village.service';
import { CreateVillageServiceDto } from './dto/create-village-service.dto';
import {
  QueryVillageServicesDto,
  VillageServiceSortField,
} from './dto/query-village-services.dto';
import { RejectVillageServiceDto } from './dto/reject-village-service.dto';
import { UpdateVillageServiceDto } from './dto/update-village-service.dto';
import { VerifyVillageServiceDto } from './dto/verify-village-service.dto';
import { VillageServiceResponseDto } from './dto/village-service-response.dto';
import { VillageUtility } from './entities/village-service.entity';

const VERIFIED_VILLAGE_SERVICE_IDENTITY_CONSTRAINT =
  'uq_village_services_verified_identity';
const SOURCE_FOREIGN_KEY = 'village_services_source_id_fkey';

const VILLAGE_SERVICE_SORT_COLUMNS: Record<VillageServiceSortField, string> = {
  serviceType: 'service.serviceType',
  availability: 'service.availability',
  createdAt: 'service.createdAt',
};

export interface VillageServiceReviewerContext {
  readonly reviewerId: string;
}

@Injectable()
export class VillageServicesService {
  constructor(
    @InjectRepository(VillageUtility)
    private readonly villageServices: Repository<VillageUtility>,
    private readonly villages: SharedVillageService,
    private readonly sources: SourceService,
  ) {}

  async create(
    villageId: string,
    dto: CreateVillageServiceDto,
  ): Promise<VillageServiceResponseDto> {
    await this.villages.ensureExists(villageId);
    await this.sources.ensureExists(dto.sourceId);

    const villageService = this.villageServices.create({
      villageId,
      sourceId: dto.sourceId,
      serviceType: dto.serviceType,
      availability: dto.availability,
      coverage: dto.coverage ?? null,
      quality: dto.quality ?? null,
      description: dto.description ?? null,
      status: VerificationStatus.PENDING,
      reviewedAt: null,
      reviewedById: null,
      reviewNote: null,
    });

    let saved: VillageUtility;
    try {
      saved = await this.villageServices.save(villageService);
    } catch (error) {
      this.handleWriteError(error, dto.sourceId);
    }
    return this.toResponse(saved);
  }

  async list(
    villageId: string,
    query: QueryVillageServicesDto,
    user?: AuthenticatedUser,
  ): Promise<Paginated<VillageServiceResponseDto>> {
    const status = query.status ?? VerificationStatus.VERIFIED;
    if (status !== VerificationStatus.VERIFIED) {
      this.assertCanViewUnverified(user);
    }

    await this.villages.ensureExists(villageId);
    const queryBuilder = this.villageServices
      .createQueryBuilder('service')
      .where('service.villageId = :villageId', { villageId })
      .andWhere('service.status = :status', { status });

    if (query.serviceType !== undefined) {
      queryBuilder.andWhere('service.serviceType = :serviceType', {
        serviceType: query.serviceType,
      });
    }
    if (query.availability !== undefined) {
      queryBuilder.andWhere('service.availability = :availability', {
        availability: query.availability,
      });
    }
    if (query.sourceId !== undefined) {
      queryBuilder.andWhere('service.sourceId = :sourceId', {
        sourceId: query.sourceId,
      });
    }

    const [villageServices, total] = await queryBuilder
      .orderBy(
        VILLAGE_SERVICE_SORT_COLUMNS[query.sort ?? 'serviceType'],
        query.order === 'desc' ? 'DESC' : 'ASC',
      )
      .addOrderBy('service.id', 'ASC')
      .skip(query.offset)
      .take(query.limit)
      .getManyAndCount();

    const sources = await this.sources.findByIds([
      ...new Set(
        villageServices.map((villageService) => villageService.sourceId),
      ),
    ]);
    const sourcesById = new Map(sources.map((source) => [source.id, source]));
    const data = villageServices.map((villageService) => {
      const source = sourcesById.get(villageService.sourceId);
      if (!source) {
        throw new InternalServerErrorException(
          'Village service contains an unavailable source',
        );
      }
      return VillageServiceResponseDto.from(villageService, source);
    });

    return paginate(data, total, query);
  }

  async findOne(
    villageId: string,
    serviceId: string,
    user?: AuthenticatedUser,
  ): Promise<VillageServiceResponseDto> {
    await this.villages.ensureExists(villageId);
    const villageService = await this.getOrFail(villageId, serviceId);
    if (villageService.status !== VerificationStatus.VERIFIED) {
      this.assertCanViewUnverified(user);
    }
    return this.toResponse(villageService);
  }

  async update(
    villageId: string,
    serviceId: string,
    dto: UpdateVillageServiceDto,
  ): Promise<VillageServiceResponseDto> {
    await this.villages.ensureExists(villageId);
    const villageService = await this.getOrFail(villageId, serviceId);
    if (villageService.status !== VerificationStatus.PENDING) {
      throw new ConflictException(
        'Only PENDING village services can be updated',
      );
    }

    const patch: QueryDeepPartialEntity<VillageUtility> = {};
    if (dto.serviceType !== undefined) patch.serviceType = dto.serviceType;
    if (dto.availability !== undefined) patch.availability = dto.availability;
    if (dto.coverage !== undefined) patch.coverage = dto.coverage;
    if (dto.quality !== undefined) patch.quality = dto.quality;
    if (dto.description !== undefined) patch.description = dto.description;

    if (Object.keys(patch).length === 0) {
      return this.toResponse(villageService);
    }

    try {
      const result = await this.villageServices.update(
        {
          id: serviceId,
          villageId,
          status: VerificationStatus.PENDING,
        },
        patch,
      );
      if (result.affected !== 1) {
        throw new ConflictException(
          'Village service status changed during update',
        );
      }
    } catch (error) {
      this.handleWriteError(error, villageService.sourceId);
    }

    return this.toResponse(await this.getOrFail(villageId, serviceId));
  }

  verify(
    villageId: string,
    serviceId: string,
    reviewer: VillageServiceReviewerContext,
    dto: VerifyVillageServiceDto,
  ): Promise<VillageServiceResponseDto> {
    return this.review(
      villageId,
      serviceId,
      reviewer,
      VerificationStatus.VERIFIED,
      dto.reviewNote ?? null,
    );
  }

  reject(
    villageId: string,
    serviceId: string,
    reviewer: VillageServiceReviewerContext,
    dto: RejectVillageServiceDto,
  ): Promise<VillageServiceResponseDto> {
    return this.review(
      villageId,
      serviceId,
      reviewer,
      VerificationStatus.REJECTED,
      dto.reviewNote,
    );
  }

  async remove(villageId: string, serviceId: string): Promise<void> {
    await this.villages.ensureExists(villageId);
    const villageService = await this.getOrFail(villageId, serviceId);
    if (villageService.status === VerificationStatus.VERIFIED) {
      throw new ConflictException(
        'VERIFIED village services cannot be deleted',
      );
    }

    const result = await this.villageServices.delete({
      id: serviceId,
      villageId,
      status: In([VerificationStatus.PENDING, VerificationStatus.REJECTED]),
    });
    if (result.affected !== 1) {
      throw new ConflictException(
        'Village service status changed before deletion',
      );
    }
  }

  private async getOrFail(
    villageId: string,
    serviceId: string,
  ): Promise<VillageUtility> {
    const villageService = await this.villageServices.findOneBy({
      id: serviceId,
      villageId,
    });
    if (!villageService) {
      throw new NotFoundException(
        `Village service ${serviceId} not found for village ${villageId}`,
      );
    }
    return villageService;
  }

  private assertCanViewUnverified(user?: AuthenticatedUser): void {
    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }
    if (![Role.EDITOR, Role.VERIFIER, Role.ADMIN].includes(user.role)) {
      throw new ForbiddenException(
        'Your role is not allowed to view unverified village services',
      );
    }
  }

  private async review(
    villageId: string,
    serviceId: string,
    reviewer: VillageServiceReviewerContext,
    targetStatus: VerificationStatus,
    reviewNote: string | null,
  ): Promise<VillageServiceResponseDto> {
    await this.villages.ensureExists(villageId);
    const villageService = await this.getOrFail(villageId, serviceId);
    assertTransition(villageService.status, targetStatus);

    try {
      const result = await this.villageServices.update(
        {
          id: serviceId,
          villageId,
          status: villageService.status,
        },
        {
          status: targetStatus,
          reviewedAt: new Date(),
          reviewedById: reviewer.reviewerId,
          reviewNote,
        },
      );
      if (result.affected !== 1) {
        throw new ConflictException(
          'Village service status changed during review',
        );
      }
    } catch (error) {
      this.handleWriteError(error, villageService.sourceId);
    }

    return this.toResponse(await this.getOrFail(villageId, serviceId));
  }

  private async toResponse(
    villageService: VillageUtility,
  ): Promise<VillageServiceResponseDto> {
    const [source] = await this.sources.findByIds([villageService.sourceId]);
    if (!source) {
      throw new InternalServerErrorException(
        'Village service contains an unavailable source',
      );
    }
    return VillageServiceResponseDto.from(villageService, source);
  }

  private handleWriteError(error: unknown, sourceId: string): never {
    if (
      isUniqueViolation(error, VERIFIED_VILLAGE_SERVICE_IDENTITY_CONSTRAINT)
    ) {
      throw new ConflictException(
        'A verified village service already exists for this village and service type',
      );
    }
    if (isForeignKeyViolation(error, SOURCE_FOREIGN_KEY)) {
      throw new UnprocessableEntityException(
        `Source ${sourceId} does not exist`,
      );
    }
    throw error;
  }
}
