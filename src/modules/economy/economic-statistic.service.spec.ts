import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { QueryFailedError, Repository } from 'typeorm';
import { ValidationException } from '../../common/errors/validation.exception';
import { SourceService, VerificationStatus } from '../source';
import { VillageService } from '../village/village.service';
import { CreateEconomicStatisticDto } from './dto/create-economic-statistic.dto';
import { EconomicStatisticQueryDto } from './dto/economic-statistic-query.dto';
import { UpdateEconomicStatisticDto } from './dto/update-economic-statistic.dto';
import { EconomicStatistic } from './entities/economic-statistic.entity';
import { EconomicStatisticPeriodType } from './enums/economic-statistic-period-type.enum';
import { EconomicStatisticService } from './economic-statistic.service';
import { VerifyEconomicStatisticDto } from './dto/verify-economic-statistic.dto';
import { RejectEconomicStatisticDto } from './dto/reject-economic-statistic.dto';
import { Role } from '../auth';

const VILLAGE_ID = '00000000-0000-4000-8000-000000000001';
const OTHER_VILLAGE_ID = '00000000-0000-4000-8000-000000000002';
const SOURCE_ID = '00000000-0000-4000-8000-000000000003';
const OTHER_SOURCE_ID = '00000000-0000-4000-8000-000000000004';
const STATISTIC_ID = '00000000-0000-4000-8000-000000000005';
const VERIFIED_STATISTIC_IDENTITY_CONSTRAINT =
  'uq_economic_statistics_verified_village_indicator_period';
const invalidPeriodUpdates: Array<{
  periodType: EconomicStatisticPeriodType;
  periodNumber: number;
}> = [
  {
    periodType: EconomicStatisticPeriodType.QUARTERLY,
    periodNumber: 5,
  },
  {
    periodType: EconomicStatisticPeriodType.MONTHLY,
    periodNumber: 13,
  },
];
const createdAt = new Date('2026-01-01T00:00:00.000Z');
const updatedAt = new Date('2026-01-02T00:00:00.000Z');

const statistic = (
  overrides: Partial<EconomicStatistic> = {},
): EconomicStatistic => ({
  id: STATISTIC_ID,
  villageId: VILLAGE_ID,
  sourceId: SOURCE_ID,
  indicator: 'employment',
  value: '12345678901234.1200',
  unit: 'people',
  referenceYear: 2025,
  periodType: EconomicStatisticPeriodType.QUARTERLY,
  periodNumber: 2,
  description: 'Employment data',
  status: VerificationStatus.PENDING,
  reviewedAt: null,
  reviewedById: null,
  reviewNote: null,
  createdAt,
  updatedAt,
  ...overrides,
});

const createDto = (
  overrides: Partial<CreateEconomicStatisticDto> = {},
): CreateEconomicStatisticDto =>
  Object.assign(new CreateEconomicStatisticDto(), {
    villageId: VILLAGE_ID,
    sourceId: SOURCE_ID,
    indicator: 'employment',
    value: '-12345678901234.1200',
    unit: 'people',
    referenceYear: 2025,
    periodType: EconomicStatisticPeriodType.QUARTERLY,
    periodNumber: 2,
    description: 'Employment data',
    ...overrides,
  });

const queryDto = (
  overrides: Partial<EconomicStatisticQueryDto> = {},
): EconomicStatisticQueryDto =>
  Object.assign(new EconomicStatisticQueryDto(), overrides);

const updateDto = (
  overrides: Partial<UpdateEconomicStatisticDto> = {},
): UpdateEconomicStatisticDto =>
  Object.assign(new UpdateEconomicStatisticDto(), overrides);

function pgError(code: string, constraint?: string): QueryFailedError {
  const driverError = Object.assign(new Error(`database error ${code}`), {
    code,
    constraint,
  });
  return new QueryFailedError('economic_statistics write', [], driverError);
}

describe('EconomicStatisticService', () => {
  let repository: {
    create: jest.Mock;
    save: jest.Mock;
    findOneBy: jest.Mock;
    update: jest.Mock;
    delete: jest.Mock;
    createQueryBuilder: jest.Mock;
  };
  let queryBuilder: {
    where: jest.Mock;
    andWhere: jest.Mock;
    orderBy: jest.Mock;
    addOrderBy: jest.Mock;
    skip: jest.Mock;
    take: jest.Mock;
    getManyAndCount: jest.Mock;
  };
  let villages: { ensureExists: jest.Mock };
  let sources: { ensureExists: jest.Mock };
  let service: EconomicStatisticService;

  beforeEach(() => {
    jest.clearAllMocks();

    queryBuilder = {
      where: jest.fn(),
      andWhere: jest.fn(),
      orderBy: jest.fn(),
      addOrderBy: jest.fn(),
      skip: jest.fn(),
      take: jest.fn(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    };
    for (const method of [
      queryBuilder.where,
      queryBuilder.andWhere,
      queryBuilder.orderBy,
      queryBuilder.addOrderBy,
      queryBuilder.skip,
      queryBuilder.take,
    ]) {
      method.mockReturnValue(queryBuilder);
    }

    repository = {
      create: jest.fn((fields: Partial<EconomicStatistic>) =>
        statistic(fields),
      ),
      save: jest.fn((record: EconomicStatistic) => Promise.resolve(record)),
      findOneBy: jest.fn().mockResolvedValue(null),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
      delete: jest.fn().mockResolvedValue({ affected: 1 }),
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
    };
    villages = { ensureExists: jest.fn().mockResolvedValue(undefined) };
    sources = { ensureExists: jest.fn().mockResolvedValue(undefined) };

    service = new EconomicStatisticService(
      repository as unknown as Repository<EconomicStatistic>,
      villages as unknown as VillageService,
      sources as unknown as SourceService,
    );
  });

  describe('create', () => {
    it('validates references, creates PENDING, and preserves value exactly', async () => {
      const result = await service.create(createDto());

      expect(villages.ensureExists).toHaveBeenCalledWith(VILLAGE_ID);
      expect(sources.ensureExists).toHaveBeenCalledWith(SOURCE_ID);
      expect(repository.create).toHaveBeenCalledWith({
        villageId: VILLAGE_ID,
        sourceId: SOURCE_ID,
        indicator: 'employment',
        value: '-12345678901234.1200',
        unit: 'people',
        referenceYear: 2025,
        periodType: EconomicStatisticPeriodType.QUARTERLY,
        periodNumber: 2,
        description: 'Employment data',
        status: VerificationStatus.PENDING,
        reviewedAt: null,
        reviewedById: null,
        reviewNote: null,
      });
      expect(result.value).toBe('-12345678901234.1200');
      expect(result.status).toBe(VerificationStatus.PENDING);
    });

    it('returns the same fixed-scale decimal on create and subsequent read', async () => {
      const created = await service.create(createDto({ value: '12500.5' }));
      repository.findOneBy.mockResolvedValueOnce(
        statistic({ value: '12500.5000' }),
      );

      const read = await service.findOne(STATISTIC_ID, {
        id: 'editor-id',
        email: 'editor@example.com',
        role: Role.EDITOR,
      });

      expect(created.value).toBe('12500.5000');
      expect(read.value).toBe(created.value);
    });

    it('does not save when the village or source is missing', async () => {
      villages.ensureExists.mockRejectedValueOnce(
        new NotFoundException('Village not found'),
      );

      await expect(service.create(createDto())).rejects.toBeInstanceOf(
        UnprocessableEntityException,
      );
      expect(sources.ensureExists).not.toHaveBeenCalled();
      expect(repository.save).not.toHaveBeenCalled();

      villages.ensureExists.mockResolvedValue(undefined);
      sources.ensureExists.mockRejectedValueOnce(
        new UnprocessableEntityException('Source does not exist'),
      );
      await expect(service.create(createDto())).rejects.toBeInstanceOf(
        UnprocessableEntityException,
      );
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('does not convert unrelated village lookup errors', async () => {
      const error = new Error('Village lookup failed');
      villages.ensureExists.mockRejectedValueOnce(error);

      await expect(service.create(createDto())).rejects.toBe(error);
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('accepts current and past reference years', async () => {
      const currentYear = new Date().getFullYear();
      const pastYear = Math.max(1, currentYear - 1);

      for (const referenceYear of [currentYear, pastYear]) {
        await expect(
          service.create(createDto({ referenceYear })),
        ).resolves.toMatchObject({ referenceYear });

        repository.findOneBy
          .mockResolvedValueOnce(statistic())
          .mockResolvedValueOnce(statistic({ referenceYear }));
        await expect(
          service.update(STATISTIC_ID, updateDto({ referenceYear })),
        ).resolves.toMatchObject({ referenceYear });
      }
    });

    it.each([
      ['next year', () => new Date().getFullYear() + 1],
      [
        'a much later year',
        () => Math.max(2099, new Date().getFullYear() + 100),
      ],
    ])('rejects %s reference years on create', async (_label, year) => {
      await expect(
        service.create(createDto({ referenceYear: year() })),
      ).rejects.toMatchObject({
        fieldErrors: [
          {
            field: 'referenceYear',
            messages: ['referenceYear cannot be in the future'],
          },
        ],
      });
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('translates only the verified identity unique violation', async () => {
      repository.save.mockRejectedValueOnce(
        pgError('23505', VERIFIED_STATISTIC_IDENTITY_CONSTRAINT),
      );
      await expect(service.create(createDto())).rejects.toBeInstanceOf(
        ConflictException,
      );

      const unrelatedError = pgError('23505', 'other_unique_constraint');
      repository.save.mockRejectedValueOnce(unrelatedError);
      await expect(service.create(createDto())).rejects.toBe(unrelatedError);
    });
  });

  describe('list', () => {
    it.each([VerificationStatus.PENDING, VerificationStatus.REJECTED])(
      'requires authorization to list %s statistics',
      async (status) => {
        await expect(service.list(queryDto({ status }))).rejects.toBeInstanceOf(
          UnauthorizedException,
        );
        await expect(
          service.list(queryDto({ status }), {
            id: 'viewer-id',
            email: 'viewer@example.com',
            role: Role.VIEWER,
          }),
        ).rejects.toBeInstanceOf(ForbiddenException);
      },
    );

    it.each([Role.EDITOR, Role.VERIFIER, Role.ADMIN])(
      'allows %s to list unverified statistics',
      async (role) => {
        await expect(
          service.list(queryDto({ status: VerificationStatus.PENDING }), {
            id: 'reviewer-id',
            email: 'reviewer@example.com',
            role,
          }),
        ).resolves.toBeDefined();
      },
    );

    it('filters, escapes indicator search, sorts, paginates, and preserves decimal strings', async () => {
      const row = statistic({ value: '90071992547409.1234' });
      queryBuilder.getManyAndCount.mockResolvedValueOnce([[row], 1]);

      const result = await service.list(
        queryDto({
          villageId: VILLAGE_ID,
          sourceId: SOURCE_ID,
          status: VerificationStatus.PENDING,
          periodType: EconomicStatisticPeriodType.QUARTERLY,
          referenceYear: 2025,
          periodNumber: 2,
          q: 'jobs_%',
          unit: 'people',
          sort: 'value',
          order: 'desc',
          page: 2,
          limit: 5,
        }),
        { id: 'reviewer-id', email: 'editor@example.com', role: Role.EDITOR },
      );

      expect(queryBuilder.where).toHaveBeenCalledWith(
        'statistic.status = :status',
        { status: VerificationStatus.PENDING },
      );
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'statistic.villageId = :villageId',
        { villageId: VILLAGE_ID },
      );
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'statistic.sourceId = :sourceId',
        { sourceId: SOURCE_ID },
      );
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'statistic.periodType = :periodType',
        { periodType: EconomicStatisticPeriodType.QUARTERLY },
      );
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'statistic.referenceYear = :referenceYear',
        { referenceYear: 2025 },
      );
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'statistic.periodNumber = :periodNumber',
        { periodNumber: 2 },
      );
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'statistic.indicator ILIKE :q',
        { q: '%jobs\\_\\%%' },
      );
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'statistic.unit = :unit',
        { unit: 'people' },
      );
      expect(queryBuilder.orderBy).toHaveBeenCalledWith(
        'statistic.value',
        'DESC',
      );
      expect(queryBuilder.skip).toHaveBeenCalledWith(5);
      expect(queryBuilder.take).toHaveBeenCalledWith(5);
      expect(result).toMatchObject({
        data: [{ value: '90071992547409.1234' }],
        meta: { page: 2, limit: 5, total: 1, totalPages: 1 },
      });
    });

    it('defaults the status filter to VERIFIED', async () => {
      await service.list(queryDto());

      expect(queryBuilder.where).toHaveBeenCalledWith(
        'statistic.status = :status',
        { status: VerificationStatus.VERIFIED },
      );
    });
  });

  describe('findOne', () => {
    it('allows public access to VERIFIED statistics', async () => {
      repository.findOneBy.mockResolvedValueOnce(
        statistic({ status: VerificationStatus.VERIFIED }),
      );
      await expect(service.findOne(STATISTIC_ID)).resolves.toBeDefined();
    });

    it.each([VerificationStatus.PENDING, VerificationStatus.REJECTED])(
      'restricts %s statistics by ID',
      async (status) => {
        repository.findOneBy.mockResolvedValue(statistic({ status }));
        await expect(service.findOne(STATISTIC_ID)).rejects.toBeInstanceOf(
          UnauthorizedException,
        );
        await expect(
          service.findOne(STATISTIC_ID, {
            id: 'viewer-id',
            email: 'viewer@example.com',
            role: Role.VIEWER,
          }),
        ).rejects.toBeInstanceOf(ForbiddenException);
      },
    );

    it('returns the response DTO and reports a missing statistic', async () => {
      repository.findOneBy.mockResolvedValueOnce(statistic());
      await expect(
        service.findOne(STATISTIC_ID, {
          id: 'reviewer-id',
          email: 'editor@example.com',
          role: Role.EDITOR,
        }),
      ).resolves.toMatchObject({
        id: STATISTIC_ID,
        value: '12345678901234.1200',
      });

      await expect(service.findOne(STATISTIC_ID)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('review', () => {
    it('verifies a PENDING statistic with the trusted reviewer context', async () => {
      repository.findOneBy
        .mockResolvedValueOnce(statistic())
        .mockResolvedValueOnce(
          statistic({
            status: VerificationStatus.VERIFIED,
            reviewedById: 'reviewer-id',
            reviewNote: 'Approved',
            reviewedAt: new Date('2026-03-01T00:00:00.000Z'),
          }),
        );

      const result = await service.verify(
        STATISTIC_ID,
        Object.assign(new VerifyEconomicStatisticDto(), {
          reviewNote: 'Approved',
        }),
        { reviewerId: 'reviewer-id' },
      );

      expect(repository.update).toHaveBeenCalledWith(
        { id: STATISTIC_ID, status: VerificationStatus.PENDING },
        expect.objectContaining({
          status: VerificationStatus.VERIFIED,
          reviewedById: 'reviewer-id',
          reviewNote: 'Approved',
          reviewedAt: expect.any(Date),
        }),
      );
      expect(result).toMatchObject({
        status: VerificationStatus.VERIFIED,
        reviewedById: 'reviewer-id',
        reviewNote: 'Approved',
      });
    });

    it('rejects a PENDING statistic and stores the required note', async () => {
      repository.findOneBy
        .mockResolvedValueOnce(statistic())
        .mockResolvedValueOnce(
          statistic({
            status: VerificationStatus.REJECTED,
            reviewedById: 'reviewer-id',
            reviewNote: 'Data is incomplete',
          }),
        );

      const result = await service.reject(
        STATISTIC_ID,
        Object.assign(new RejectEconomicStatisticDto(), {
          reviewNote: 'Data is incomplete',
        }),
        { reviewerId: 'reviewer-id' },
      );

      expect(repository.update).toHaveBeenCalledWith(
        { id: STATISTIC_ID, status: VerificationStatus.PENDING },
        expect.objectContaining({
          status: VerificationStatus.REJECTED,
          reviewedById: 'reviewer-id',
          reviewNote: 'Data is incomplete',
        }),
      );
      expect(result.reviewNote).toBe('Data is incomplete');
    });

    it('rejects invalid transitions and zero-row conditional updates', async () => {
      repository.findOneBy.mockResolvedValueOnce(
        statistic({ status: VerificationStatus.REJECTED }),
      );
      await expect(
        service.verify(STATISTIC_ID, new VerifyEconomicStatisticDto(), {
          reviewerId: 'reviewer-id',
        }),
      ).rejects.toBeInstanceOf(ConflictException);

      repository.findOneBy.mockResolvedValueOnce(statistic());
      repository.update.mockResolvedValueOnce({ affected: 0 });
      await expect(
        service.verify(STATISTIC_ID, new VerifyEconomicStatisticDto(), {
          reviewerId: 'reviewer-id',
        }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('translates only the verified identity constraint and rethrows other errors', async () => {
      repository.findOneBy.mockResolvedValueOnce(statistic());
      repository.update.mockRejectedValueOnce(
        pgError('23505', VERIFIED_STATISTIC_IDENTITY_CONSTRAINT),
      );
      await expect(
        service.verify(STATISTIC_ID, new VerifyEconomicStatisticDto(), {
          reviewerId: 'reviewer-id',
        }),
      ).rejects.toBeInstanceOf(ConflictException);

      const unrelatedError = pgError('23505', 'other_unique_constraint');
      repository.findOneBy.mockResolvedValueOnce(statistic());
      repository.update.mockRejectedValueOnce(unrelatedError);
      await expect(
        service.verify(STATISTIC_ID, new VerifyEconomicStatisticDto(), {
          reviewerId: 'reviewer-id',
        }),
      ).rejects.toBe(unrelatedError);
    });
  });

  describe('update', () => {
    it('rejects a future reference year without updating the repository', async () => {
      repository.findOneBy.mockResolvedValueOnce(statistic());
      await expect(
        service.update(
          STATISTIC_ID,
          updateDto({ referenceYear: new Date().getFullYear() + 1 }),
        ),
      ).rejects.toBeInstanceOf(ValidationException);
      expect(repository.update).not.toHaveBeenCalled();
    });

    it('accepts an omitted reference year when the stored year is current or past', async () => {
      const currentYear = new Date().getFullYear();
      const storedYears = [currentYear, Math.max(1, currentYear - 1)];

      for (const referenceYear of storedYears) {
        repository.findOneBy
          .mockResolvedValueOnce(statistic({ referenceYear }))
          .mockResolvedValueOnce(statistic({ referenceYear }));
        await expect(
          service.update(STATISTIC_ID, updateDto({ unit: 'workers' })),
        ).resolves.toMatchObject({ referenceYear });
      }
      expect(repository.update).toHaveBeenCalledTimes(storedYears.length);
    });

    it('converts only a missing body village reference to 422', async () => {
      repository.findOneBy.mockResolvedValueOnce(statistic());
      villages.ensureExists.mockRejectedValueOnce(
        new NotFoundException('Village does not exist'),
      );

      await expect(
        service.update(
          STATISTIC_ID,
          updateDto({ villageId: OTHER_VILLAGE_ID }),
        ),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);
      expect(repository.update).not.toHaveBeenCalled();
    });

    it('updates only supplied fields and preserves the decimal string', async () => {
      const updated = statistic({ value: '0.0100' });
      repository.findOneBy
        .mockResolvedValueOnce(statistic())
        .mockResolvedValueOnce(updated);

      const result = await service.update(
        STATISTIC_ID,
        updateDto({ value: '0.0100' }),
      );

      expect(repository.update).toHaveBeenCalledWith(
        { id: STATISTIC_ID, status: VerificationStatus.PENDING },
        { value: '0.0100' },
      );
      expect(result.value).toBe('0.0100');
    });

    it.each([VerificationStatus.VERIFIED, VerificationStatus.REJECTED])(
      'rejects updating a %s statistic',
      async (status) => {
        repository.findOneBy.mockResolvedValueOnce(statistic({ status }));

        await expect(
          service.update(STATISTIC_ID, updateDto({ unit: 'workers' })),
        ).rejects.toBeInstanceOf(ConflictException);
        expect(repository.update).not.toHaveBeenCalled();
      },
    );

    it('accepts a merged MONTHLY state when the retained period number is valid', async () => {
      const updated = statistic({
        periodType: EconomicStatisticPeriodType.MONTHLY,
        periodNumber: 2,
      });
      repository.findOneBy
        .mockResolvedValueOnce(statistic())
        .mockResolvedValueOnce(updated);

      await expect(
        service.update(
          STATISTIC_ID,
          updateDto({ periodType: EconomicStatisticPeriodType.MONTHLY }),
        ),
      ).resolves.toMatchObject({
        periodType: EconomicStatisticPeriodType.MONTHLY,
        periodNumber: 2,
      });
      expect(repository.update).toHaveBeenCalledWith(
        { id: STATISTIC_ID, status: VerificationStatus.PENDING },
        { periodType: EconomicStatisticPeriodType.MONTHLY },
      );
    });

    it('rejects switching a non-annual statistic to ANNUAL without clearing its period number', async () => {
      repository.findOneBy.mockResolvedValueOnce(statistic());

      await expect(
        service.update(
          STATISTIC_ID,
          updateDto({ periodType: EconomicStatisticPeriodType.ANNUAL }),
        ),
      ).rejects.toBeInstanceOf(ValidationException);
      expect(repository.update).not.toHaveBeenCalled();
    });

    it('accepts ANNUAL only with a null period number', async () => {
      const updated = statistic({
        periodType: EconomicStatisticPeriodType.ANNUAL,
        periodNumber: null,
      });
      repository.findOneBy
        .mockResolvedValueOnce(statistic())
        .mockResolvedValueOnce(updated);

      await expect(
        service.update(
          STATISTIC_ID,
          updateDto({
            periodType: EconomicStatisticPeriodType.ANNUAL,
            periodNumber: null,
          }),
        ),
      ).resolves.toMatchObject({
        periodType: EconomicStatisticPeriodType.ANNUAL,
        periodNumber: null,
      });
      expect(repository.update).toHaveBeenCalledWith(
        { id: STATISTIC_ID, status: VerificationStatus.PENDING },
        {
          periodType: EconomicStatisticPeriodType.ANNUAL,
          periodNumber: null,
        },
      );
    });

    it('requires a valid number when switching ANNUAL to QUARTERLY', async () => {
      repository.findOneBy.mockResolvedValueOnce(
        statistic({
          periodType: EconomicStatisticPeriodType.ANNUAL,
          periodNumber: null,
        }),
      );

      await expect(
        service.update(
          STATISTIC_ID,
          updateDto({ periodType: EconomicStatisticPeriodType.QUARTERLY }),
        ),
      ).rejects.toBeInstanceOf(ValidationException);
      expect(repository.update).not.toHaveBeenCalled();

      repository.findOneBy
        .mockResolvedValueOnce(
          statistic({
            periodType: EconomicStatisticPeriodType.ANNUAL,
            periodNumber: null,
          }),
        )
        .mockResolvedValueOnce(
          statistic({
            periodType: EconomicStatisticPeriodType.QUARTERLY,
            periodNumber: 4,
          }),
        );
      await expect(
        service.update(
          STATISTIC_ID,
          updateDto({
            periodType: EconomicStatisticPeriodType.QUARTERLY,
            periodNumber: 4,
          }),
        ),
      ).resolves.toMatchObject({
        periodType: EconomicStatisticPeriodType.QUARTERLY,
        periodNumber: 4,
      });
    });

    it('accepts 12 as the MONTHLY upper period number', async () => {
      repository.findOneBy
        .mockResolvedValueOnce(
          statistic({
            periodType: EconomicStatisticPeriodType.MONTHLY,
            periodNumber: 2,
          }),
        )
        .mockResolvedValueOnce(
          statistic({
            periodType: EconomicStatisticPeriodType.MONTHLY,
            periodNumber: 12,
          }),
        );

      await expect(
        service.update(STATISTIC_ID, updateDto({ periodNumber: 12 })),
      ).resolves.toMatchObject({
        periodType: EconomicStatisticPeriodType.MONTHLY,
        periodNumber: 12,
      });
    });

    it.each(invalidPeriodUpdates)(
      'rejects periodNumber $periodNumber for $periodType',
      async ({ periodType, periodNumber }) => {
        repository.findOneBy.mockResolvedValueOnce(
          statistic({ periodType, periodNumber: 1 }),
        );

        await expect(
          service.update(STATISTIC_ID, updateDto({ periodNumber })),
        ).rejects.toBeInstanceOf(ValidationException);
        expect(repository.update).not.toHaveBeenCalled();
      },
    );

    it('validates changed village and source through their services', async () => {
      repository.findOneBy
        .mockResolvedValueOnce(statistic())
        .mockResolvedValueOnce(
          statistic({
            villageId: OTHER_VILLAGE_ID,
            sourceId: OTHER_SOURCE_ID,
          }),
        );

      await service.update(
        STATISTIC_ID,
        updateDto({
          villageId: OTHER_VILLAGE_ID,
          sourceId: OTHER_SOURCE_ID,
        }),
      );

      expect(villages.ensureExists).toHaveBeenCalledWith(OTHER_VILLAGE_ID);
      expect(sources.ensureExists).toHaveBeenCalledWith(OTHER_SOURCE_ID);
    });

    it('conflicts when a conditional update affects no rows', async () => {
      repository.findOneBy.mockResolvedValueOnce(statistic());
      repository.update.mockResolvedValueOnce({ affected: 0 });

      await expect(
        service.update(STATISTIC_ID, updateDto({ unit: 'workers' })),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('rethrows unrelated database errors without translating them to conflicts', async () => {
      const unrelatedError = pgError('23505', 'other_unique_constraint');
      repository.findOneBy.mockResolvedValueOnce(statistic());
      repository.update.mockRejectedValueOnce(unrelatedError);

      await expect(
        service.update(STATISTIC_ID, updateDto({ unit: 'workers' })),
      ).rejects.toBe(unrelatedError);
    });
  });

  describe('remove', () => {
    it.each([VerificationStatus.PENDING, VerificationStatus.REJECTED])(
      'deletes a %s statistic with an allowed-status condition',
      async (status) => {
        repository.findOneBy.mockResolvedValueOnce(statistic({ status }));

        await service.remove(STATISTIC_ID);

        expect(repository.delete).toHaveBeenCalledWith(
          expect.objectContaining({ id: STATISTIC_ID }),
        );
        expect(repository.delete.mock.calls[0][0].status.value).toEqual([
          VerificationStatus.PENDING,
          VerificationStatus.REJECTED,
        ]);
      },
    );

    it('does not delete a VERIFIED statistic', async () => {
      repository.findOneBy.mockResolvedValueOnce(
        statistic({ status: VerificationStatus.VERIFIED }),
      );

      await expect(service.remove(STATISTIC_ID)).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(repository.delete).not.toHaveBeenCalled();
    });

    it('conflicts when a conditional delete affects no rows', async () => {
      repository.findOneBy.mockResolvedValueOnce(statistic());
      repository.delete.mockResolvedValueOnce({ affected: 0 });

      await expect(service.remove(STATISTIC_ID)).rejects.toBeInstanceOf(
        ConflictException,
      );
    });
  });
});
