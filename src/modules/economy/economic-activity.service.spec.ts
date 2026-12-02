import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { QueryFailedError, Repository } from 'typeorm';
import { EconomicActivityQueryDto } from './dto/economic-activity-query.dto';
import { CreateEconomicActivityDto } from './dto/create-economic-activity.dto';
import { UpdateEconomicActivityDto } from './dto/update-economic-activity.dto';
import { EconomicActivity } from './entities/economic-activity.entity';
import { EconomicActivityCategory } from './enums/economic-activity-category.enum';
import { EconomicActivityService } from './economic-activity.service';
import { SourceService, VerificationStatus } from '../source';
import { Role } from '../auth';
import { VerifyEconomicActivityDto } from './dto/verify-economic-activity.dto';
import { RejectEconomicActivityDto } from './dto/reject-economic-activity.dto';
import { VillageService } from '../village/village.service';

const VILLAGE_ID = '00000000-0000-4000-8000-000000000001';
const OTHER_VILLAGE_ID = '00000000-0000-4000-8000-000000000002';
const SOURCE_ID = '00000000-0000-4000-8000-000000000003';
const OTHER_SOURCE_ID = '00000000-0000-4000-8000-000000000004';
const ACTIVITY_ID = '00000000-0000-4000-8000-000000000005';
const VERIFIED_ACTIVITY_IDENTITY_CONSTRAINT =
  'uq_economic_activities_verified_village_category_norm_name';
const createdAt = new Date('2026-01-01T00:00:00.000Z');
const updatedAt = new Date('2026-01-02T00:00:00.000Z');

const activity = (
  overrides: Partial<EconomicActivity> = {},
): EconomicActivity => ({
  id: ACTIVITY_ID,
  villageId: VILLAGE_ID,
  sourceId: SOURCE_ID,
  name: 'Olive farming',
  category: EconomicActivityCategory.AGRICULTURE,
  description: 'Olive production',
  status: VerificationStatus.PENDING,
  reviewedAt: null,
  reviewedById: null,
  reviewNote: null,
  createdAt,
  updatedAt,
  ...overrides,
});

const createDto = (
  overrides: Partial<CreateEconomicActivityDto> = {},
): CreateEconomicActivityDto =>
  Object.assign(new CreateEconomicActivityDto(), {
    villageId: VILLAGE_ID,
    sourceId: SOURCE_ID,
    name: 'Olive farming',
    category: EconomicActivityCategory.AGRICULTURE,
    description: 'Olive production',
    ...overrides,
  });

const queryDto = (
  overrides: Partial<EconomicActivityQueryDto> = {},
): EconomicActivityQueryDto =>
  Object.assign(new EconomicActivityQueryDto(), overrides);

function pgError(code: string, constraint?: string): QueryFailedError {
  const driverError = Object.assign(new Error(`database error ${code}`), {
    code,
    constraint,
  });
  return new QueryFailedError('economic_activities write', [], driverError);
}

describe('EconomicActivityService', () => {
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
  let service: EconomicActivityService;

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
      create: jest.fn((fields: Partial<EconomicActivity>) => activity(fields)),
      save: jest.fn((record: EconomicActivity) => Promise.resolve(record)),
      findOneBy: jest.fn().mockResolvedValue(null),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
      delete: jest.fn().mockResolvedValue({ affected: 1 }),
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
    };
    villages = { ensureExists: jest.fn().mockResolvedValue(undefined) };
    sources = { ensureExists: jest.fn().mockResolvedValue(undefined) };

    service = new EconomicActivityService(
      repository as unknown as Repository<EconomicActivity>,
      villages as unknown as VillageService,
      sources as unknown as SourceService,
    );
  });

  describe('create', () => {
    it('validates references and creates a PENDING activity', async () => {
      const result = await service.create(
        createDto({ description: undefined }),
      );

      expect(villages.ensureExists).toHaveBeenCalledWith(VILLAGE_ID);
      expect(sources.ensureExists).toHaveBeenCalledWith(SOURCE_ID);
      expect(repository.create).toHaveBeenCalledWith({
        villageId: VILLAGE_ID,
        sourceId: SOURCE_ID,
        name: 'Olive farming',
        category: EconomicActivityCategory.AGRICULTURE,
        description: null,
        status: VerificationStatus.PENDING,
        reviewedAt: null,
        reviewedById: null,
        reviewNote: null,
      });
      expect(result.status).toBe(VerificationStatus.PENDING);
    });

    it('does not save when a referenced village does not exist', async () => {
      villages.ensureExists.mockRejectedValueOnce(
        new NotFoundException('Village not found'),
      );

      await expect(service.create(createDto())).rejects.toBeInstanceOf(
        UnprocessableEntityException,
      );
      expect(sources.ensureExists).not.toHaveBeenCalled();
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('does not save when a referenced source does not exist', async () => {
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

    it('translates only the verified logical identity unique violation', async () => {
      repository.save.mockRejectedValueOnce(
        pgError('23505', VERIFIED_ACTIVITY_IDENTITY_CONSTRAINT),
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
      'requires authorization to list %s activities',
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
      'allows %s to list unverified activities',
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

    it('applies filters, escaped name search, allowlisted sort, and pagination', async () => {
      queryBuilder.getManyAndCount.mockResolvedValueOnce([[activity()], 1]);

      const result = await service.list(
        queryDto({
          villageId: VILLAGE_ID,
          sourceId: SOURCE_ID,
          category: EconomicActivityCategory.AGRICULTURE,
          status: VerificationStatus.PENDING,
          q: 'Olive%',
          sort: 'createdAt',
          order: 'desc',
          page: 2,
          limit: 5,
        }),
        { id: 'reviewer-id', email: 'editor@example.com', role: Role.EDITOR },
      );

      expect(queryBuilder.where).toHaveBeenCalledWith(
        'activity.status = :status',
        { status: VerificationStatus.PENDING },
      );
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'activity.villageId = :villageId',
        { villageId: VILLAGE_ID },
      );
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'activity.sourceId = :sourceId',
        { sourceId: SOURCE_ID },
      );
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'activity.category = :category',
        { category: EconomicActivityCategory.AGRICULTURE },
      );
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'activity.name ILIKE :q',
        { q: '%Olive\\%%' },
      );
      expect(queryBuilder.orderBy).toHaveBeenCalledWith(
        'activity.createdAt',
        'DESC',
      );
      expect(queryBuilder.skip).toHaveBeenCalledWith(5);
      expect(queryBuilder.take).toHaveBeenCalledWith(5);
      expect(result).toMatchObject({
        data: [{ id: ACTIVITY_ID }],
        meta: { page: 2, limit: 5, total: 1, totalPages: 1 },
      });
    });

    it('defaults the status filter to VERIFIED', async () => {
      await service.list(queryDto());

      expect(queryBuilder.where).toHaveBeenCalledWith(
        'activity.status = :status',
        { status: VerificationStatus.VERIFIED },
      );
    });
  });

  describe('findOne', () => {
    it('allows public access to VERIFIED activities', async () => {
      repository.findOneBy.mockResolvedValueOnce(
        activity({ status: VerificationStatus.VERIFIED }),
      );
      await expect(service.findOne(ACTIVITY_ID)).resolves.toBeDefined();
    });

    it.each([VerificationStatus.PENDING, VerificationStatus.REJECTED])(
      'restricts %s activities by ID',
      async (status) => {
        repository.findOneBy.mockResolvedValue(activity({ status }));
        await expect(service.findOne(ACTIVITY_ID)).rejects.toBeInstanceOf(
          UnauthorizedException,
        );
        await expect(
          service.findOne(ACTIVITY_ID, {
            id: 'viewer-id',
            email: 'viewer@example.com',
            role: Role.VIEWER,
          }),
        ).rejects.toBeInstanceOf(ForbiddenException);
      },
    );

    it('returns a response DTO and reports missing records', async () => {
      repository.findOneBy.mockResolvedValueOnce(activity());
      await expect(
        service.findOne(ACTIVITY_ID, {
          id: 'reviewer-id',
          email: 'editor@example.com',
          role: Role.EDITOR,
        }),
      ).resolves.toMatchObject({
        id: ACTIVITY_ID,
      });

      await expect(service.findOne(ACTIVITY_ID)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('review', () => {
    it('verifies a PENDING activity with the trusted reviewer context', async () => {
      repository.findOneBy
        .mockResolvedValueOnce(activity())
        .mockResolvedValueOnce(
          activity({
            status: VerificationStatus.VERIFIED,
            reviewedById: 'reviewer-id',
            reviewNote: 'Approved',
            reviewedAt: new Date('2026-03-01T00:00:00.000Z'),
          }),
        );

      const result = await service.verify(
        ACTIVITY_ID,
        Object.assign(new VerifyEconomicActivityDto(), {
          reviewNote: 'Approved',
        }),
        { reviewerId: 'reviewer-id' },
      );

      expect(repository.update).toHaveBeenCalledWith(
        { id: ACTIVITY_ID, status: VerificationStatus.PENDING },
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

    it('rejects a PENDING activity and stores the required note', async () => {
      repository.findOneBy
        .mockResolvedValueOnce(activity())
        .mockResolvedValueOnce(
          activity({
            status: VerificationStatus.REJECTED,
            reviewedById: 'reviewer-id',
            reviewNote: 'Incorrect category',
          }),
        );

      const result = await service.reject(
        ACTIVITY_ID,
        Object.assign(new RejectEconomicActivityDto(), {
          reviewNote: 'Incorrect category',
        }),
        { reviewerId: 'reviewer-id' },
      );

      expect(repository.update).toHaveBeenCalledWith(
        { id: ACTIVITY_ID, status: VerificationStatus.PENDING },
        expect.objectContaining({
          status: VerificationStatus.REJECTED,
          reviewedById: 'reviewer-id',
          reviewNote: 'Incorrect category',
        }),
      );
      expect(result.reviewNote).toBe('Incorrect category');
    });

    it('rejects invalid transitions and zero-row conditional updates', async () => {
      repository.findOneBy.mockResolvedValueOnce(
        activity({ status: VerificationStatus.REJECTED }),
      );
      await expect(
        service.verify(ACTIVITY_ID, new VerifyEconomicActivityDto(), {
          reviewerId: 'reviewer-id',
        }),
      ).rejects.toBeInstanceOf(ConflictException);

      repository.findOneBy.mockResolvedValueOnce(activity());
      repository.update.mockResolvedValueOnce({ affected: 0 });
      await expect(
        service.verify(ACTIVITY_ID, new VerifyEconomicActivityDto(), {
          reviewerId: 'reviewer-id',
        }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('translates only the verified identity constraint and rethrows other errors', async () => {
      repository.findOneBy.mockResolvedValueOnce(activity());
      repository.update.mockRejectedValueOnce(
        pgError('23505', VERIFIED_ACTIVITY_IDENTITY_CONSTRAINT),
      );
      await expect(
        service.verify(ACTIVITY_ID, new VerifyEconomicActivityDto(), {
          reviewerId: 'reviewer-id',
        }),
      ).rejects.toBeInstanceOf(ConflictException);

      const unrelatedError = pgError('23505', 'other_unique_constraint');
      repository.findOneBy.mockResolvedValueOnce(activity());
      repository.update.mockRejectedValueOnce(unrelatedError);
      await expect(
        service.verify(ACTIVITY_ID, new VerifyEconomicActivityDto(), {
          reviewerId: 'reviewer-id',
        }),
      ).rejects.toBe(unrelatedError);
    });
  });

  describe('update', () => {
    it('updates supplied fields with a PENDING status condition', async () => {
      const initial = activity();
      const updated = activity({ name: 'Updated activity' });
      repository.findOneBy
        .mockResolvedValueOnce(initial)
        .mockResolvedValueOnce(updated);

      await service.update(
        ACTIVITY_ID,
        Object.assign(new UpdateEconomicActivityDto(), {
          name: 'Updated activity',
        }),
      );

      expect(repository.update).toHaveBeenCalledWith(
        { id: ACTIVITY_ID, status: VerificationStatus.PENDING },
        { name: 'Updated activity' },
      );
    });

    it.each([VerificationStatus.VERIFIED, VerificationStatus.REJECTED])(
      'rejects updating a %s activity',
      async (status) => {
        repository.findOneBy.mockResolvedValueOnce(activity({ status }));

        await expect(
          service.update(
            ACTIVITY_ID,
            Object.assign(new UpdateEconomicActivityDto(), {
              name: 'Updated activity',
            }),
          ),
        ).rejects.toBeInstanceOf(ConflictException);
        expect(repository.update).not.toHaveBeenCalled();
      },
    );

    it('checks a changed village and source through their services', async () => {
      repository.findOneBy
        .mockResolvedValueOnce(activity())
        .mockResolvedValueOnce(
          activity({ villageId: OTHER_VILLAGE_ID, sourceId: OTHER_SOURCE_ID }),
        );

      await service.update(
        ACTIVITY_ID,
        Object.assign(new UpdateEconomicActivityDto(), {
          villageId: OTHER_VILLAGE_ID,
          sourceId: OTHER_SOURCE_ID,
        }),
      );

      expect(villages.ensureExists).toHaveBeenCalledWith(OTHER_VILLAGE_ID);
      expect(sources.ensureExists).toHaveBeenCalledWith(OTHER_SOURCE_ID);
    });

    it('converts only a missing body village reference to 422', async () => {
      repository.findOneBy.mockResolvedValueOnce(activity());
      villages.ensureExists.mockRejectedValueOnce(
        new NotFoundException('Village does not exist'),
      );

      await expect(
        service.update(
          ACTIVITY_ID,
          Object.assign(new UpdateEconomicActivityDto(), {
            villageId: OTHER_VILLAGE_ID,
          }),
        ),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);
      expect(repository.update).not.toHaveBeenCalled();
    });

    it('conflicts when a conditional update no longer affects a PENDING row', async () => {
      repository.findOneBy.mockResolvedValueOnce(activity());
      repository.update.mockResolvedValueOnce({ affected: 0 });

      await expect(
        service.update(
          ACTIVITY_ID,
          Object.assign(new UpdateEconomicActivityDto(), {
            name: 'Updated activity',
          }),
        ),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('remove', () => {
    it('conditionally deletes only PENDING or REJECTED activities', async () => {
      repository.findOneBy.mockResolvedValueOnce(
        activity({ status: VerificationStatus.REJECTED }),
      );

      await service.remove(ACTIVITY_ID);

      expect(repository.delete).toHaveBeenCalledWith(
        expect.objectContaining({ id: ACTIVITY_ID }),
      );
      const criteria = repository.delete.mock.calls[0][0];
      expect(criteria.status.value).toEqual([
        VerificationStatus.PENDING,
        VerificationStatus.REJECTED,
      ]);
    });

    it('does not delete a VERIFIED activity', async () => {
      repository.findOneBy.mockResolvedValueOnce(
        activity({ status: VerificationStatus.VERIFIED }),
      );

      await expect(service.remove(ACTIVITY_ID)).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(repository.delete).not.toHaveBeenCalled();
    });

    it('conflicts when a conditional delete no longer affects an allowed row', async () => {
      repository.findOneBy.mockResolvedValueOnce(activity());
      repository.delete.mockResolvedValueOnce({ affected: 0 });

      await expect(service.remove(ACTIVITY_ID)).rejects.toBeInstanceOf(
        ConflictException,
      );
    });
  });
});
