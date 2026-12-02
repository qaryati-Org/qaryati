import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  In,
  QueryDeepPartialEntity,
  QueryFailedError,
  Repository,
} from 'typeorm';
import { escapeLike } from '../../../common/database/escape-like';
import {
  isForeignKeyViolation,
  isUniqueViolation,
} from '../../../common/database/pg-errors';
import { Paginated, paginate } from '../../../common/pagination/paginated';
import { ValidationException } from '../../../common/errors/validation.exception';
import type { AuthenticatedUser } from '../../auth';
import { Role } from '../../auth';
import {
  assertTransition,
  SourceService,
  VerificationStatus,
} from '../../source';
import { VillageService } from '../../village/village.service';
import { CreateFacilityDto } from './dto/create-facility.dto';
import {
  FacilitySortField,
  QueryFacilitiesDto,
} from './dto/query-facilities.dto';
import { FacilityResponseDto } from './dto/facility-response.dto';
import { RejectFacilityDto } from './dto/reject-facility.dto';
import { UpdateFacilityDto } from './dto/update-facility.dto';
import { VerifyFacilityDto } from './dto/verify-facility.dto';
import { Facility } from './entities/facility.entity';

const VERIFIED_FACILITY_IDENTITY_CONSTRAINT = 'uq_facilities_verified_identity';
const SOURCE_FOREIGN_KEY = 'facilities_source_id_fkey';
const COORDINATES_CHECK_CONSTRAINT = 'chk_facilities_coordinates';

const FACILITY_SORT_COLUMNS: Record<FacilitySortField, string> = {
  name: 'facility.name',
  type: 'facility.type',
  createdAt: 'facility.createdAt',
};

export interface FacilityReviewerContext {
  readonly reviewerId: string;
}

@Injectable()
export class FacilitiesService {
  constructor(
    @InjectRepository(Facility)
    private readonly facilities: Repository<Facility>,
    private readonly villages: VillageService,
    private readonly sources: SourceService,
  ) {}

  async create(
    villageId: string,
    dto: CreateFacilityDto,
  ): Promise<FacilityResponseDto> {
    await this.villages.ensureExists(villageId);
    await this.sources.ensureExists(dto.sourceId);

    const latitude = dto.latitude ?? null;
    const longitude = dto.longitude ?? null;
    this.assertValidCoordinates(latitude, longitude);

    const facility = this.facilities.create({
      villageId,
      sourceId: dto.sourceId,
      name: dto.name,
      type: dto.type,
      description: dto.description ?? null,
      address: dto.address ?? null,
      latitude,
      longitude,
      status: VerificationStatus.PENDING,
      reviewedAt: null,
      reviewedById: null,
      reviewNote: null,
    });

    let saved: Facility;
    try {
      saved = await this.facilities.save(facility);
    } catch (error) {
      this.handleWriteError(error, dto.sourceId);
    }
    return this.toResponse(saved);
  }

  async list(
    villageId: string,
    query: QueryFacilitiesDto,
    user?: AuthenticatedUser,
  ): Promise<Paginated<FacilityResponseDto>> {
    const status = query.status ?? VerificationStatus.VERIFIED;
    if (status !== VerificationStatus.VERIFIED) {
      this.assertCanViewUnverified(user);
    }

    await this.villages.ensureExists(villageId);
    const queryBuilder = this.facilities
      .createQueryBuilder('facility')
      .where('facility.villageId = :villageId', { villageId })
      .andWhere('facility.status = :status', { status });

    if (query.type !== undefined) {
      queryBuilder.andWhere('facility.type = :type', { type: query.type });
    }
    if (query.sourceId !== undefined) {
      queryBuilder.andWhere('facility.sourceId = :sourceId', {
        sourceId: query.sourceId,
      });
    }
    if (query.search !== undefined) {
      queryBuilder.andWhere('facility.name ILIKE :search', {
        search: `%${escapeLike(query.search)}%`,
      });
    }

    const [facilities, total] = await queryBuilder
      .orderBy(
        FACILITY_SORT_COLUMNS[query.sort ?? 'name'],
        query.order === 'desc' ? 'DESC' : 'ASC',
      )
      .addOrderBy('facility.id', 'ASC')
      .skip(query.offset)
      .take(query.limit)
      .getManyAndCount();

    const sources = await this.sources.findByIds([
      ...new Set(facilities.map((facility) => facility.sourceId)),
    ]);
    const sourcesById = new Map(sources.map((source) => [source.id, source]));
    const data = facilities.map((facility) => {
      const source = sourcesById.get(facility.sourceId);
      if (!source) {
        throw new InternalServerErrorException(
          'Facility contains an unavailable source',
        );
      }
      return FacilityResponseDto.from(facility, source);
    });

    return paginate(data, total, query);
  }

  async findOne(
    villageId: string,
    facilityId: string,
    user?: AuthenticatedUser,
  ): Promise<FacilityResponseDto> {
    await this.villages.ensureExists(villageId);
    const facility = await this.getOrFail(villageId, facilityId);
    if (facility.status !== VerificationStatus.VERIFIED) {
      this.assertCanViewUnverified(user);
    }
    return this.toResponse(facility);
  }

  async update(
    villageId: string,
    facilityId: string,
    dto: UpdateFacilityDto,
  ): Promise<FacilityResponseDto> {
    await this.villages.ensureExists(villageId);
    const facility = await this.getOrFail(villageId, facilityId);
    if (facility.status !== VerificationStatus.PENDING) {
      throw new ConflictException('Only PENDING facilities can be updated');
    }

    const latitude =
      dto.latitude !== undefined ? dto.latitude : facility.latitude;
    const longitude =
      dto.longitude !== undefined ? dto.longitude : facility.longitude;
    this.assertValidCoordinates(latitude, longitude);

    const patch: QueryDeepPartialEntity<Facility> = {};
    if (dto.name !== undefined) patch.name = dto.name;
    if (dto.type !== undefined) patch.type = dto.type;
    if (dto.description !== undefined) patch.description = dto.description;
    if (dto.address !== undefined) patch.address = dto.address;
    if (dto.latitude !== undefined) patch.latitude = dto.latitude;
    if (dto.longitude !== undefined) patch.longitude = dto.longitude;

    if (Object.keys(patch).length === 0) {
      return this.toResponse(facility);
    }

    try {
      const result = await this.facilities.update(
        {
          id: facilityId,
          villageId,
          status: VerificationStatus.PENDING,
        },
        patch,
      );
      if (result.affected !== 1) {
        throw new ConflictException('Facility status changed during update');
      }
    } catch (error) {
      this.handleWriteError(error, facility.sourceId);
    }

    return this.toResponse(await this.getOrFail(villageId, facilityId));
  }

  verify(
    villageId: string,
    facilityId: string,
    reviewer: FacilityReviewerContext,
    dto: VerifyFacilityDto,
  ): Promise<FacilityResponseDto> {
    return this.review(
      villageId,
      facilityId,
      reviewer,
      VerificationStatus.VERIFIED,
      dto.reviewNote ?? null,
    );
  }

  reject(
    villageId: string,
    facilityId: string,
    reviewer: FacilityReviewerContext,
    dto: RejectFacilityDto,
  ): Promise<FacilityResponseDto> {
    return this.review(
      villageId,
      facilityId,
      reviewer,
      VerificationStatus.REJECTED,
      dto.reviewNote,
    );
  }

  async remove(villageId: string, facilityId: string): Promise<void> {
    await this.villages.ensureExists(villageId);
    const facility = await this.getOrFail(villageId, facilityId);
    if (facility.status === VerificationStatus.VERIFIED) {
      throw new ConflictException('VERIFIED facilities cannot be deleted');
    }

    const result = await this.facilities.delete({
      id: facilityId,
      villageId,
      status: In([VerificationStatus.PENDING, VerificationStatus.REJECTED]),
    });
    if (result.affected !== 1) {
      throw new ConflictException('Facility status changed before deletion');
    }
  }

  private async getOrFail(
    villageId: string,
    facilityId: string,
  ): Promise<Facility> {
    const facility = await this.facilities.findOneBy({
      id: facilityId,
      villageId,
    });
    if (!facility) {
      throw new NotFoundException(
        `Facility ${facilityId} not found for village ${villageId}`,
      );
    }
    return facility;
  }

  private assertCanViewUnverified(user?: AuthenticatedUser): void {
    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }
    if (![Role.EDITOR, Role.VERIFIER, Role.ADMIN].includes(user.role)) {
      throw new ForbiddenException(
        'Your role is not allowed to view unverified facilities',
      );
    }
  }

  private async review(
    villageId: string,
    facilityId: string,
    reviewer: FacilityReviewerContext,
    targetStatus: VerificationStatus,
    reviewNote: string | null,
  ): Promise<FacilityResponseDto> {
    await this.villages.ensureExists(villageId);
    const facility = await this.getOrFail(villageId, facilityId);
    assertTransition(facility.status, targetStatus);

    try {
      const result = await this.facilities.update(
        {
          id: facilityId,
          villageId,
          status: facility.status,
        },
        {
          status: targetStatus,
          reviewedAt: new Date(),
          reviewedById: reviewer.reviewerId,
          reviewNote,
        },
      );
      if (result.affected !== 1) {
        throw new ConflictException('Facility status changed during review');
      }
    } catch (error) {
      this.handleWriteError(error, facility.sourceId);
    }

    return this.toResponse(await this.getOrFail(villageId, facilityId));
  }

  private async toResponse(facility: Facility): Promise<FacilityResponseDto> {
    const [source] = await this.sources.findByIds([facility.sourceId]);
    if (!source) {
      throw new InternalServerErrorException(
        'Facility contains an unavailable source',
      );
    }
    return FacilityResponseDto.from(facility, source);
  }

  private assertValidCoordinates(
    latitude: number | null,
    longitude: number | null,
  ): void {
    if ((latitude === null) !== (longitude === null)) {
      throw new ValidationException([
        {
          field: 'latitude',
          messages: [
            'latitude and longitude must both be provided or both be null',
          ],
        },
        {
          field: 'longitude',
          messages: [
            'latitude and longitude must both be provided or both be null',
          ],
        },
      ]);
    }

    if (latitude === null || longitude === null) {
      return;
    }

    if (
      !Number.isFinite(latitude) ||
      latitude < -90 ||
      latitude > 90 ||
      !Number.isFinite(longitude) ||
      longitude < -180 ||
      longitude > 180
    ) {
      throw new BadRequestException(
        'Facility coordinates are outside the allowed ranges',
      );
    }
  }

  private handleWriteError(error: unknown, sourceId: string): never {
    if (isUniqueViolation(error, VERIFIED_FACILITY_IDENTITY_CONSTRAINT)) {
      throw new ConflictException(
        'A verified facility already exists for this village, type, and name',
      );
    }
    if (isForeignKeyViolation(error, SOURCE_FOREIGN_KEY)) {
      throw new UnprocessableEntityException(
        `Source ${sourceId} does not exist`,
      );
    }
    if (
      isNamedPgConstraintViolation(error, '23514', COORDINATES_CHECK_CONSTRAINT)
    ) {
      throw new BadRequestException(
        'Latitude and longitude must both be provided and within their allowed ranges',
      );
    }
    throw error;
  }
}

function isNamedPgConstraintViolation(
  error: unknown,
  code: string,
  constraint: string,
): boolean {
  if (!(error instanceof QueryFailedError)) {
    return false;
  }

  const driverError: unknown = error.driverError;
  if (
    typeof driverError !== 'object' ||
    driverError === null ||
    !('code' in driverError) ||
    !('constraint' in driverError)
  ) {
    return false;
  }

  return driverError.code === code && driverError.constraint === constraint;
}
