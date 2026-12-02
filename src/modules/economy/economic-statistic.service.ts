import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, QueryDeepPartialEntity, Repository } from 'typeorm';
import { escapeLike } from '../../common/database/escape-like';
import { isUniqueViolation } from '../../common/database/pg-errors';
import { ValidationException } from '../../common/errors/validation.exception';
import { paginate, Paginated } from '../../common/pagination/paginated';
import type { AuthenticatedUser } from '../auth';
import { Role } from '../auth';
import { assertTransition, SourceService, VerificationStatus } from '../source';
import { VillageService } from '../village/village.service';
import { CreateEconomicStatisticDto } from './dto/create-economic-statistic.dto';
import {
  EconomicStatisticQueryDto,
  EconomicStatisticSortField,
} from './dto/economic-statistic-query.dto';
import { EconomicStatisticResponseDto } from './dto/economic-statistic-response.dto';
import { UpdateEconomicStatisticDto } from './dto/update-economic-statistic.dto';
import { EconomicStatistic } from './entities/economic-statistic.entity';
import { EconomicStatisticPeriodType } from './enums/economic-statistic-period-type.enum';
import { VerifyEconomicStatisticDto } from './dto/verify-economic-statistic.dto';
import { RejectEconomicStatisticDto } from './dto/reject-economic-statistic.dto';

export interface EconomicStatisticReviewContext {
  reviewerId: string;
}

const VERIFIED_STATISTIC_IDENTITY_CONSTRAINT =
  'uq_economic_statistics_verified_village_indicator_period';

const ECONOMIC_STATISTIC_SORT_COLUMNS: Record<
  EconomicStatisticSortField,
  string
> = {
  indicator: 'statistic.indicator',
  value: 'statistic.value',
  referenceYear: 'statistic.referenceYear',
  createdAt: 'statistic.createdAt',
};

@Injectable()
export class EconomicStatisticService {
  constructor(
    @InjectRepository(EconomicStatistic)
    private readonly statistics: Repository<EconomicStatistic>,
    private readonly villages: VillageService,
    private readonly sources: SourceService,
  ) {}

  async create(
    dto: CreateEconomicStatisticDto,
  ): Promise<EconomicStatisticResponseDto> {
    await this.ensureVillageExists(dto.villageId);
    await this.sources.ensureExists(dto.sourceId);
    this.assertReferenceYearNotInFuture(dto.referenceYear);

    const statistic = this.statistics.create({
      villageId: dto.villageId,
      sourceId: dto.sourceId,
      indicator: dto.indicator,
      value: dto.value,
      unit: dto.unit,
      referenceYear: dto.referenceYear,
      periodType: dto.periodType,
      periodNumber: dto.periodNumber ?? null,
      description: dto.description ?? null,
      status: VerificationStatus.PENDING,
      reviewedAt: null,
      reviewedById: null,
      reviewNote: null,
    });

    try {
      return EconomicStatisticResponseDto.from(
        await this.statistics.save(statistic),
      );
    } catch (error) {
      this.handleWriteError(error);
    }
  }

  async list(
    query: EconomicStatisticQueryDto,
    user?: AuthenticatedUser,
  ): Promise<Paginated<EconomicStatisticResponseDto>> {
    const status = query.status ?? VerificationStatus.VERIFIED;
    if (status !== VerificationStatus.VERIFIED) {
      this.assertCanViewUnverified(user);
    }
    const queryBuilder = this.statistics
      .createQueryBuilder('statistic')
      .where('statistic.status = :status', { status });

    if (query.villageId !== undefined) {
      queryBuilder.andWhere('statistic.villageId = :villageId', {
        villageId: query.villageId,
      });
    }
    if (query.sourceId !== undefined) {
      queryBuilder.andWhere('statistic.sourceId = :sourceId', {
        sourceId: query.sourceId,
      });
    }
    if (query.periodType !== undefined) {
      queryBuilder.andWhere('statistic.periodType = :periodType', {
        periodType: query.periodType,
      });
    }
    if (query.referenceYear !== undefined) {
      queryBuilder.andWhere('statistic.referenceYear = :referenceYear', {
        referenceYear: query.referenceYear,
      });
    }
    if (query.periodNumber !== undefined) {
      queryBuilder.andWhere('statistic.periodNumber = :periodNumber', {
        periodNumber: query.periodNumber,
      });
    }
    if (query.q) {
      queryBuilder.andWhere('statistic.indicator ILIKE :q', {
        q: `%${escapeLike(query.q)}%`,
      });
    }
    if (query.unit !== undefined) {
      queryBuilder.andWhere('statistic.unit = :unit', { unit: query.unit });
    }

    const [statistics, total] = await queryBuilder
      .orderBy(
        ECONOMIC_STATISTIC_SORT_COLUMNS[query.sort ?? 'referenceYear'],
        query.order === 'desc' ? 'DESC' : 'ASC',
      )
      .addOrderBy('statistic.id', 'ASC')
      .skip(query.offset)
      .take(query.limit)
      .getManyAndCount();

    return paginate(
      statistics.map((statistic) =>
        EconomicStatisticResponseDto.from(statistic),
      ),
      total,
      query,
    );
  }

  async findOne(
    id: string,
    user?: AuthenticatedUser,
  ): Promise<EconomicStatisticResponseDto> {
    const statistic = await this.getOrFail(id);
    if (statistic.status !== VerificationStatus.VERIFIED) {
      this.assertCanViewUnverified(user);
    }
    return EconomicStatisticResponseDto.from(statistic);
  }

  async update(
    id: string,
    dto: UpdateEconomicStatisticDto,
  ): Promise<EconomicStatisticResponseDto> {
    const statistic = await this.getOrFail(id);
    if (statistic.status !== VerificationStatus.PENDING) {
      throw new ConflictException(
        'Only PENDING economic statistics can be updated',
      );
    }

    const periodType =
      dto.periodType !== undefined ? dto.periodType : statistic.periodType;
    const periodNumber =
      dto.periodNumber !== undefined
        ? dto.periodNumber
        : statistic.periodNumber;
    this.assertPeriod(periodType, periodNumber);
    this.assertReferenceYearNotInFuture(
      dto.referenceYear ?? statistic.referenceYear,
    );

    const patch: QueryDeepPartialEntity<EconomicStatistic> = {};
    if (dto.villageId !== undefined) {
      await this.ensureVillageExists(dto.villageId);
      patch.villageId = dto.villageId;
    }
    if (dto.sourceId !== undefined) {
      await this.sources.ensureExists(dto.sourceId);
      patch.sourceId = dto.sourceId;
    }
    if (dto.indicator !== undefined) patch.indicator = dto.indicator;
    if (dto.value !== undefined) patch.value = dto.value;
    if (dto.unit !== undefined) patch.unit = dto.unit;
    if (dto.referenceYear !== undefined) {
      patch.referenceYear = dto.referenceYear;
    }
    if (dto.periodType !== undefined) patch.periodType = dto.periodType;
    if (dto.periodNumber !== undefined) patch.periodNumber = dto.periodNumber;
    if (dto.description !== undefined) patch.description = dto.description;

    if (Object.keys(patch).length === 0) {
      return EconomicStatisticResponseDto.from(statistic);
    }

    try {
      const result = await this.statistics.update(
        {
          id,
          status: VerificationStatus.PENDING,
        },
        patch,
      );
      if (result.affected !== 1) {
        throw new ConflictException(
          'Economic statistic status changed during update',
        );
      }
    } catch (error) {
      this.handleWriteError(error);
    }

    return EconomicStatisticResponseDto.from(await this.getOrFail(id));
  }

  async remove(id: string): Promise<void> {
    const statistic = await this.getOrFail(id);
    if (statistic.status === VerificationStatus.VERIFIED) {
      throw new ConflictException(
        'VERIFIED economic statistics cannot be deleted',
      );
    }

    const result = await this.statistics.delete({
      id,
      status: In([VerificationStatus.PENDING, VerificationStatus.REJECTED]),
    });
    if (result.affected !== 1) {
      throw new ConflictException(
        'Economic statistic status changed before deletion',
      );
    }
  }

  verify(
    id: string,
    dto: VerifyEconomicStatisticDto,
    context: EconomicStatisticReviewContext,
  ): Promise<EconomicStatisticResponseDto> {
    return this.review(
      id,
      dto.reviewNote ?? null,
      context,
      VerificationStatus.VERIFIED,
    );
  }

  reject(
    id: string,
    dto: RejectEconomicStatisticDto,
    context: EconomicStatisticReviewContext,
  ): Promise<EconomicStatisticResponseDto> {
    return this.review(
      id,
      dto.reviewNote,
      context,
      VerificationStatus.REJECTED,
    );
  }

  private assertCanViewUnverified(user?: AuthenticatedUser): void {
    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }
    if (![Role.EDITOR, Role.VERIFIER, Role.ADMIN].includes(user.role)) {
      throw new ForbiddenException(
        'Your role is not allowed to view unverified economic statistics',
      );
    }
  }

  private async review(
    id: string,
    reviewNote: string | null,
    context: EconomicStatisticReviewContext,
    targetStatus: VerificationStatus,
  ): Promise<EconomicStatisticResponseDto> {
    const statistic = await this.getOrFail(id);
    assertTransition(statistic.status, targetStatus);

    try {
      const result = await this.statistics.update(
        { id, status: statistic.status },
        {
          status: targetStatus,
          reviewedAt: new Date(),
          reviewedById: context.reviewerId,
          reviewNote,
        },
      );
      if (result.affected !== 1) {
        throw new ConflictException(
          'Economic statistic status changed during review',
        );
      }
    } catch (error) {
      this.handleWriteError(error);
    }

    return EconomicStatisticResponseDto.from(await this.getOrFail(id));
  }

  private async getOrFail(id: string): Promise<EconomicStatistic> {
    const statistic = await this.statistics.findOneBy({ id });
    if (!statistic) {
      throw new NotFoundException(`Economic statistic ${id} not found`);
    }
    return statistic;
  }

  private async ensureVillageExists(villageId: string): Promise<void> {
    try {
      await this.villages.ensureExists(villageId);
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw new UnprocessableEntityException(error.message);
      }
      throw error;
    }
  }

  private assertReferenceYearNotInFuture(year: number): void {
    if (year > new Date().getFullYear()) {
      throw new ValidationException([
        {
          field: 'referenceYear',
          messages: ['referenceYear cannot be in the future'],
        },
      ]);
    }
  }

  private assertPeriod(
    periodType: EconomicStatisticPeriodType,
    periodNumber: number | null,
  ): void {
    const valid =
      (periodType === EconomicStatisticPeriodType.ANNUAL &&
        periodNumber === null) ||
      (periodType === EconomicStatisticPeriodType.QUARTERLY &&
        periodNumber !== null &&
        Number.isInteger(periodNumber) &&
        periodNumber >= 1 &&
        periodNumber <= 4) ||
      (periodType === EconomicStatisticPeriodType.MONTHLY &&
        periodNumber !== null &&
        Number.isInteger(periodNumber) &&
        periodNumber >= 1 &&
        periodNumber <= 12);

    if (!valid) {
      throw new ValidationException([
        {
          field: 'periodNumber',
          messages: [
            'periodNumber must be null for ANNUAL, 1-4 for QUARTERLY, or 1-12 for MONTHLY',
          ],
        },
      ]);
    }
  }

  private handleWriteError(error: unknown): never {
    if (isUniqueViolation(error, VERIFIED_STATISTIC_IDENTITY_CONSTRAINT)) {
      throw new ConflictException(
        'A verified economic statistic already exists for this village, indicator, and period',
      );
    }
    throw error;
  }
}
