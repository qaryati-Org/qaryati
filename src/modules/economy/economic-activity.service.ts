import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, QueryDeepPartialEntity, Repository } from 'typeorm';
import { escapeLike } from '../../common/database/escape-like';
import { isUniqueViolation } from '../../common/database/pg-errors';
import { paginate, Paginated } from '../../common/pagination/paginated';
import { SourceService, VerificationStatus } from '../source';
import { VillageService } from '../village/village.service';
import { CreateEconomicActivityDto } from './dto/create-economic-activity.dto';
import {
  EconomicActivityQueryDto,
  EconomicActivitySortField,
} from './dto/economic-activity-query.dto';
import { EconomicActivityResponseDto } from './dto/economic-activity-response.dto';
import { UpdateEconomicActivityDto } from './dto/update-economic-activity.dto';
import { EconomicActivity } from './entities/economic-activity.entity';

const VERIFIED_ACTIVITY_IDENTITY_CONSTRAINT =
  'uq_economic_activities_verified_village_category_normalized_name';

const ECONOMIC_ACTIVITY_SORT_COLUMNS: Record<
  EconomicActivitySortField,
  string
> = {
  name: 'activity.name',
  category: 'activity.category',
  createdAt: 'activity.createdAt',
};

@Injectable()
export class EconomicActivityService {
  constructor(
    @InjectRepository(EconomicActivity)
    private readonly activities: Repository<EconomicActivity>,
    private readonly villages: VillageService,
    private readonly sources: SourceService,
  ) {}

  async create(
    dto: CreateEconomicActivityDto,
  ): Promise<EconomicActivityResponseDto> {
    await this.villages.ensureExists(dto.villageId);
    await this.sources.ensureExists(dto.sourceId);

    const activity = this.activities.create({
      villageId: dto.villageId,
      sourceId: dto.sourceId,
      name: dto.name,
      category: dto.category,
      description: dto.description ?? null,
      status: VerificationStatus.PENDING,
      reviewedAt: null,
      reviewedById: null,
      reviewNote: null,
    });

    try {
      return EconomicActivityResponseDto.from(
        await this.activities.save(activity),
      );
    } catch (error) {
      this.handleWriteError(error);
    }
  }

  async list(
    query: EconomicActivityQueryDto,
  ): Promise<Paginated<EconomicActivityResponseDto>> {
    const status = query.status ?? VerificationStatus.VERIFIED;
    const queryBuilder = this.activities
      .createQueryBuilder('activity')
      .where('activity.status = :status', { status });

    if (query.villageId !== undefined) {
      queryBuilder.andWhere('activity.villageId = :villageId', {
        villageId: query.villageId,
      });
    }
    if (query.sourceId !== undefined) {
      queryBuilder.andWhere('activity.sourceId = :sourceId', {
        sourceId: query.sourceId,
      });
    }
    if (query.category !== undefined) {
      queryBuilder.andWhere('activity.category = :category', {
        category: query.category,
      });
    }
    if (query.q) {
      queryBuilder.andWhere('activity.name ILIKE :q', {
        q: `%${escapeLike(query.q)}%`,
      });
    }

    const [activities, total] = await queryBuilder
      .orderBy(
        ECONOMIC_ACTIVITY_SORT_COLUMNS[query.sort ?? 'name'],
        query.order === 'desc' ? 'DESC' : 'ASC',
      )
      .addOrderBy('activity.id', 'ASC')
      .skip(query.offset)
      .take(query.limit)
      .getManyAndCount();

    return paginate(
      activities.map((activity) => EconomicActivityResponseDto.from(activity)),
      total,
      query,
    );
  }

  async findOne(id: string): Promise<EconomicActivityResponseDto> {
    const activity = await this.getOrFail(id);
    return EconomicActivityResponseDto.from(activity);
  }

  async update(
    id: string,
    dto: UpdateEconomicActivityDto,
  ): Promise<EconomicActivityResponseDto> {
    const activity = await this.getOrFail(id);
    if (activity.status !== VerificationStatus.PENDING) {
      throw new ConflictException(
        'Only PENDING economic activities can be updated',
      );
    }

    const patch: QueryDeepPartialEntity<EconomicActivity> = {};
    if (dto.villageId !== undefined) {
      await this.villages.ensureExists(dto.villageId);
      patch.villageId = dto.villageId;
    }
    if (dto.sourceId !== undefined) {
      await this.sources.ensureExists(dto.sourceId);
      patch.sourceId = dto.sourceId;
    }
    if (dto.name !== undefined) patch.name = dto.name;
    if (dto.category !== undefined) patch.category = dto.category;
    if (dto.description !== undefined) patch.description = dto.description;

    if (Object.keys(patch).length === 0) {
      return EconomicActivityResponseDto.from(activity);
    }

    try {
      const result = await this.activities.update(
        {
          id,
          status: VerificationStatus.PENDING,
        },
        patch,
      );
      if (result.affected !== 1) {
        throw new ConflictException(
          'Economic activity status changed during update',
        );
      }
    } catch (error) {
      this.handleWriteError(error);
    }

    return EconomicActivityResponseDto.from(await this.getOrFail(id));
  }

  async remove(id: string): Promise<void> {
    const activity = await this.getOrFail(id);
    if (activity.status === VerificationStatus.VERIFIED) {
      throw new ConflictException(
        'VERIFIED economic activities cannot be deleted',
      );
    }

    const result = await this.activities.delete({
      id,
      status: In([VerificationStatus.PENDING, VerificationStatus.REJECTED]),
    });
    if (result.affected !== 1) {
      throw new ConflictException(
        'Economic activity status changed before deletion',
      );
    }
  }

  private async getOrFail(id: string): Promise<EconomicActivity> {
    const activity = await this.activities.findOneBy({ id });
    if (!activity) {
      throw new NotFoundException(`Economic activity ${id} not found`);
    }
    return activity;
  }

  private handleWriteError(error: unknown): never {
    if (isUniqueViolation(error, VERIFIED_ACTIVITY_IDENTITY_CONSTRAINT)) {
      throw new ConflictException(
        'A verified economic activity already exists for this village, category, and name',
      );
    }
    throw error;
  }
}
