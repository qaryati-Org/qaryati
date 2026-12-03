import {
  ConflictException,
  ForbiddenException,
  InternalServerErrorException,
  NotFoundException,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { In, QueryFailedError, Repository } from 'typeorm';
import type { AuthenticatedUser } from '../../auth';
import { Role } from '../../auth';
import { SourceService, VerificationStatus } from '../../source';
import { VillageService } from '../../village/village.service';
import { CreateVillageServiceDto } from './dto/create-village-service.dto';
import { QueryVillageServicesDto } from './dto/query-village-services.dto';
import { RejectVillageServiceDto } from './dto/reject-village-service.dto';
import { UpdateVillageServiceDto } from './dto/update-village-service.dto';
import { VerifyVillageServiceDto } from './dto/verify-village-service.dto';
import { VillageUtility } from './entities/village-service.entity';
import { ServiceAvailability } from './enums/service-availability.enum';
import { VillageServiceType } from './enums/village-service-type.enum';
import {
  VillageServiceReviewerContext,
  VillageServicesService,
} from './village-services.service';

const VILLAGE_ID = '00000000-0000-4000-8000-000000000001';
const OTHER_VILLAGE_ID = '00000000-0000-4000-8000-000000000002';
const SOURCE_ID = '00000000-0000-4000-8000-000000000003';
const OTHER_SOURCE_ID = '00000000-0000-4000-8000-000000000004';
const SERVICE_ID = '00000000-0000-4000-8000-000000000005';
const REVIEWER_ID = '00000000-0000-4000-8000-000000000006';
const VERIFIED_UNIQUE = 'uq_village_services_verified_identity';
const SOURCE_FOREIGN_KEY = 'village_services_source_id_fkey';
const createdAt = new Date('2026-01-01T00:00:00.000Z');
const updatedAt = new Date('2026-01-02T00:00:00.000Z');

const user = (role: Role): AuthenticatedUser => ({
  id: REVIEWER_ID,
  email: 'reviewer@example.test',
  role,
});

const reviewer: VillageServiceReviewerContext = {
  reviewerId: REVIEWER_ID,
};

const villageService = (
  overrides: Partial<VillageUtility> = {},
): VillageUtility => ({
  id: SERVICE_ID,
  villageId: VILLAGE_ID,
  sourceId: SOURCE_ID,
  serviceType: VillageServiceType.WATER,
  availability: ServiceAvailability.AVAILABLE,
  coverage: 'Central area',
  quality: 'Good',
  description: 'Municipal network',
  status: VerificationStatus.PENDING,
  reviewedAt: null,
  reviewedById: null,
  reviewNote: null,
  createdAt,
  updatedAt,
  ...overrides,
});

const source = (id = SOURCE_ID) => ({
  id,
  title: `Source ${id}`,
  type: 'BOOK',
  author: 'Researcher',
  url: `https://example.test/${id}`,
  year: 2000,
});

const createDto = (
  overrides: Partial<CreateVillageServiceDto> = {},
): CreateVillageServiceDto =>
  Object.assign(new CreateVillageServiceDto(), {
    sourceId: SOURCE_ID,
    serviceType: VillageServiceType.WATER,
    availability: ServiceAvailability.AVAILABLE,
    coverage: 'Central area',
    quality: 'Good',
    description: 'Municipal network',
    ...overrides,
  });

const queryDto = (
  overrides: Partial<QueryVillageServicesDto> = {},
): QueryVillageServicesDto =>
  Object.assign(new QueryVillageServicesDto(), overrides);

function pgError(code: string, constraint?: string): QueryFailedError {
  const driverError = Object.assign(new Error(`database error ${code}`), {
    code,
    constraint,
  });
  return new QueryFailedError('village_services write', [], driverError);
}

describe('VillageServicesService', () => {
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
  let sources: { ensureExists: jest.Mock; findByIds: jest.Mock };
  let service: VillageServicesService;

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
      create: jest.fn((fields: Partial<VillageUtility>) =>
        villageService(fields),
      ),
      save: jest.fn((record: VillageUtility) => Promise.resolve(record)),
      findOneBy: jest.fn().mockResolvedValue(null),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
      delete: jest.fn().mockResolvedValue({ affected: 1 }),
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
    };
    villages = { ensureExists: jest.fn().mockResolvedValue(undefined) };
    sources = {
      ensureExists: jest.fn().mockResolvedValue(undefined),
      findByIds: jest.fn((ids: string[]) =>
        Promise.resolve(ids.map((id) => source(id))),
      ),
    };

    service = new VillageServicesService(
      repository as unknown as Repository<VillageUtility>,
      villages as unknown as VillageService,
      sources as unknown as SourceService,
    );
  });

  describe('create', () => {
    it('creates a PENDING village service with route villageId and source details', async () => {
      const result = await service.create(VILLAGE_ID, createDto());

      expect(villages.ensureExists).toHaveBeenCalledWith(VILLAGE_ID);
      expect(sources.ensureExists).toHaveBeenCalledWith(SOURCE_ID);
      expect(repository.create).toHaveBeenCalledWith({
        villageId: VILLAGE_ID,
        sourceId: SOURCE_ID,
        serviceType: VillageServiceType.WATER,
        availability: ServiceAvailability.AVAILABLE,
        coverage: 'Central area',
        quality: 'Good',
        description: 'Municipal network',
        status: VerificationStatus.PENDING,
        reviewedAt: null,
        reviewedById: null,
        reviewNote: null,
      });
      expect(repository.save).toHaveBeenCalledTimes(1);
      expect(result).toMatchObject({
        status: VerificationStatus.PENDING,
        source: { id: SOURCE_ID },
      });
    });

    it('defaults omitted nullable fields to null', async () => {
      await expect(
        service.create(
          VILLAGE_ID,
          createDto({
            coverage: undefined,
            quality: undefined,
            description: undefined,
          }),
        ),
      ).resolves.toMatchObject({
        coverage: null,
        quality: null,
        description: null,
      });
    });

    it('returns 404 for unknown village before source validation', async () => {
      villages.ensureExists.mockRejectedValueOnce(
        new NotFoundException('Village not found'),
      );
      await expect(
        service.create(VILLAGE_ID, createDto()),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(sources.ensureExists).not.toHaveBeenCalled();
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('returns 422 for unknown source before saving', async () => {
      sources.ensureExists.mockRejectedValueOnce(
        new UnprocessableEntityException('Source does not exist'),
      );
      await expect(
        service.create(VILLAGE_ID, createDto()),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('maps the exact source foreign-key race to 422', async () => {
      repository.save.mockRejectedValueOnce(
        pgError('23503', SOURCE_FOREIGN_KEY),
      );
      await expect(
        service.create(VILLAGE_ID, createDto()),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);
    });

    it('preserves unrelated foreign-key and database errors', async () => {
      for (const error of [
        pgError('23503', 'other_foreign_key'),
        pgError('23505', 'other_unique'),
        new Error('database unavailable'),
      ]) {
        repository.save.mockRejectedValueOnce(error);
        await expect(service.create(VILLAGE_ID, createDto())).rejects.toBe(
          error,
        );
      }
    });
  });

  describe('list', () => {
    it('defaults to VERIFIED and scopes by village', async () => {
      await service.list(VILLAGE_ID, queryDto());

      expect(villages.ensureExists).toHaveBeenCalledWith(VILLAGE_ID);
      expect(queryBuilder.where).toHaveBeenCalledWith(
        'service.villageId = :villageId',
        { villageId: VILLAGE_ID },
      );
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'service.status = :status',
        { status: VerificationStatus.VERIFIED },
      );
    });

    it.each([VerificationStatus.PENDING, VerificationStatus.REJECTED])(
      'requires authentication and an allowed role for %s',
      async (status) => {
        await expect(
          service.list(VILLAGE_ID, queryDto({ status })),
        ).rejects.toBeInstanceOf(UnauthorizedException);
        await expect(
          service.list(VILLAGE_ID, queryDto({ status }), user(Role.VIEWER)),
        ).rejects.toBeInstanceOf(ForbiddenException);
        expect(repository.createQueryBuilder).not.toHaveBeenCalled();
      },
    );

    it.each([Role.EDITOR, Role.VERIFIER, Role.ADMIN])(
      'allows %s to list PENDING village services',
      async (role) => {
        await expect(
          service.list(
            VILLAGE_ID,
            queryDto({ status: VerificationStatus.PENDING }),
            user(role),
          ),
        ).resolves.toBeDefined();
      },
    );

    it('applies filters, approved sorting, deterministic tie-breaker and pagination', async () => {
      queryBuilder.getManyAndCount.mockResolvedValueOnce([
        [
          villageService({
            status: VerificationStatus.PENDING,
          }),
        ],
        1,
      ]);

      const result = await service.list(
        VILLAGE_ID,
        queryDto({
          serviceType: VillageServiceType.WATER,
          availability: ServiceAvailability.PARTIAL,
          sourceId: SOURCE_ID,
          status: VerificationStatus.PENDING,
          sort: 'createdAt',
          order: 'desc',
          page: 2,
          limit: 5,
        }),
        user(Role.EDITOR),
      );

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'service.serviceType = :serviceType',
        { serviceType: VillageServiceType.WATER },
      );
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'service.availability = :availability',
        { availability: ServiceAvailability.PARTIAL },
      );
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'service.sourceId = :sourceId',
        { sourceId: SOURCE_ID },
      );
      expect(queryBuilder.orderBy).toHaveBeenCalledWith(
        'service.createdAt',
        'DESC',
      );
      expect(queryBuilder.addOrderBy).toHaveBeenCalledWith('service.id', 'ASC');
      expect(queryBuilder.skip).toHaveBeenCalledWith(5);
      expect(queryBuilder.take).toHaveBeenCalledWith(5);
      expect(result.meta).toEqual({
        page: 2,
        limit: 5,
        total: 1,
        totalPages: 1,
      });
    });

    it('batch-loads unique sources and handles empty results', async () => {
      queryBuilder.getManyAndCount.mockResolvedValueOnce([
        [
          villageService(),
          villageService({ id: SERVICE_ID, sourceId: OTHER_SOURCE_ID }),
        ],
        2,
      ]);
      await service.list(VILLAGE_ID, queryDto());
      expect(sources.findByIds).toHaveBeenCalledWith([
        SOURCE_ID,
        OTHER_SOURCE_ID,
      ]);

      queryBuilder.getManyAndCount.mockResolvedValueOnce([[], 0]);
      const empty = await service.list(VILLAGE_ID, queryDto());
      expect(empty.data).toEqual([]);
      expect(sources.findByIds).toHaveBeenCalledWith([]);
    });

    it('returns 500 when a source is unavailable', async () => {
      queryBuilder.getManyAndCount.mockResolvedValueOnce([
        [villageService()],
        1,
      ]);
      sources.findByIds.mockResolvedValueOnce([]);
      await expect(service.list(VILLAGE_ID, queryDto())).rejects.toBeInstanceOf(
        InternalServerErrorException,
      );
    });
  });

  describe('findOne', () => {
    it('returns a VERIFIED village service and enriches its source', async () => {
      repository.findOneBy.mockResolvedValueOnce(
        villageService({ status: VerificationStatus.VERIFIED }),
      );
      await expect(
        service.findOne(VILLAGE_ID, SERVICE_ID),
      ).resolves.toMatchObject({
        id: SERVICE_ID,
        status: VerificationStatus.VERIFIED,
        source: { id: SOURCE_ID },
      });
      expect(repository.findOneBy).toHaveBeenCalledWith({
        id: SERVICE_ID,
        villageId: VILLAGE_ID,
      });
    });

    it('returns 404 for missing or wrong-village records', async () => {
      await expect(
        service.findOne(VILLAGE_ID, SERVICE_ID),
      ).rejects.toBeInstanceOf(NotFoundException);
      repository.findOneBy.mockResolvedValueOnce(null);
      await expect(
        service.findOne(OTHER_VILLAGE_ID, SERVICE_ID),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repository.findOneBy).toHaveBeenLastCalledWith({
        id: SERVICE_ID,
        villageId: OTHER_VILLAGE_ID,
      });
    });

    it('checks village existence before repository lookup', async () => {
      villages.ensureExists.mockRejectedValueOnce(
        new NotFoundException('Village not found'),
      );
      await expect(
        service.findOne(VILLAGE_ID, SERVICE_ID),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repository.findOneBy).not.toHaveBeenCalled();
    });

    it.each([VerificationStatus.PENDING, VerificationStatus.REJECTED])(
      'restricts %s records to authorized users',
      async (status) => {
        repository.findOneBy.mockResolvedValue(villageService({ status }));
        await expect(
          service.findOne(VILLAGE_ID, SERVICE_ID),
        ).rejects.toBeInstanceOf(UnauthorizedException);
        await expect(
          service.findOne(VILLAGE_ID, SERVICE_ID, user(Role.VIEWER)),
        ).rejects.toBeInstanceOf(ForbiddenException);
        await expect(
          service.findOne(VILLAGE_ID, SERVICE_ID, user(Role.EDITOR)),
        ).resolves.toBeDefined();
      },
    );
  });

  describe('update', () => {
    it('updates only supplied fields while preserving source and review metadata', async () => {
      const updated = villageService({
        serviceType: VillageServiceType.ELECTRICITY,
      });
      repository.findOneBy
        .mockResolvedValueOnce(villageService())
        .mockResolvedValueOnce(updated);

      const result = await service.update(
        VILLAGE_ID,
        SERVICE_ID,
        Object.assign(new UpdateVillageServiceDto(), {
          serviceType: VillageServiceType.ELECTRICITY,
        }),
      );

      expect(repository.update).toHaveBeenCalledWith(
        {
          id: SERVICE_ID,
          villageId: VILLAGE_ID,
          status: VerificationStatus.PENDING,
        },
        { serviceType: VillageServiceType.ELECTRICITY },
      );
      expect(repository.update.mock.calls[0][1]).not.toHaveProperty('sourceId');
      expect(repository.update.mock.calls[0][1]).not.toHaveProperty(
        'reviewedAt',
      );
      expect(result.serviceType).toBe(VillageServiceType.ELECTRICITY);
    });

    it('allows null clearing and returns an empty patch without update', async () => {
      repository.findOneBy
        .mockResolvedValueOnce(
          villageService({
            coverage: 'Old',
            quality: 'Old',
            description: 'Old',
          }),
        )
        .mockResolvedValueOnce(
          villageService({
            coverage: null,
            quality: null,
            description: null,
          }),
        );
      await service.update(
        VILLAGE_ID,
        SERVICE_ID,
        Object.assign(new UpdateVillageServiceDto(), {
          coverage: null,
          quality: null,
          description: null,
        }),
      );
      expect(repository.update).toHaveBeenCalledWith(expect.any(Object), {
        coverage: null,
        quality: null,
        description: null,
      });

      repository.findOneBy.mockResolvedValueOnce(villageService());
      await service.update(
        VILLAGE_ID,
        SERVICE_ID,
        new UpdateVillageServiceDto(),
      );
      expect(repository.update).toHaveBeenCalledTimes(1);
    });

    it.each([VerificationStatus.VERIFIED, VerificationStatus.REJECTED])(
      'rejects updating %s records',
      async (status) => {
        repository.findOneBy.mockResolvedValueOnce(villageService({ status }));
        await expect(
          service.update(
            VILLAGE_ID,
            SERVICE_ID,
            Object.assign(new UpdateVillageServiceDto(), {
              availability: ServiceAvailability.PARTIAL,
            }),
          ),
        ).rejects.toBeInstanceOf(ConflictException);
        expect(repository.update).not.toHaveBeenCalled();
      },
    );

    it('returns 404 for missing village or record', async () => {
      villages.ensureExists.mockRejectedValueOnce(
        new NotFoundException('Village not found'),
      );
      await expect(
        service.update(VILLAGE_ID, SERVICE_ID, new UpdateVillageServiceDto()),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repository.findOneBy).not.toHaveBeenCalled();

      await expect(
        service.update(VILLAGE_ID, SERVICE_ID, new UpdateVillageServiceDto()),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('returns 409 when a conditional update affects no rows', async () => {
      repository.findOneBy.mockResolvedValueOnce(villageService());
      repository.update.mockResolvedValueOnce({ affected: 0 });
      await expect(
        service.update(
          VILLAGE_ID,
          SERVICE_ID,
          Object.assign(new UpdateVillageServiceDto(), {
            quality: 'Updated',
          }),
        ),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('reloads the record after a successful update', async () => {
      repository.findOneBy
        .mockResolvedValueOnce(villageService())
        .mockResolvedValueOnce(villageService({ quality: 'Updated' }));
      await expect(
        service.update(
          VILLAGE_ID,
          SERVICE_ID,
          Object.assign(new UpdateVillageServiceDto(), { quality: 'Updated' }),
        ),
      ).resolves.toMatchObject({ quality: 'Updated' });
    });
  });

  describe('remove', () => {
    it('returns 404 for missing village or record', async () => {
      villages.ensureExists.mockRejectedValueOnce(
        new NotFoundException('Village not found'),
      );
      await expect(
        service.remove(VILLAGE_ID, SERVICE_ID),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repository.findOneBy).not.toHaveBeenCalled();

      repository.findOneBy.mockResolvedValueOnce(null);
      await expect(
        service.remove(VILLAGE_ID, SERVICE_ID),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repository.delete).not.toHaveBeenCalled();
    });

    it.each([VerificationStatus.PENDING, VerificationStatus.REJECTED])(
      'deletes a %s village service with a conditional delete',
      async (status) => {
        repository.findOneBy.mockResolvedValueOnce(villageService({ status }));

        await expect(
          service.remove(VILLAGE_ID, SERVICE_ID),
        ).resolves.toBeUndefined();

        expect(repository.delete).toHaveBeenCalledWith({
          id: SERVICE_ID,
          villageId: VILLAGE_ID,
          status: In([VerificationStatus.PENDING, VerificationStatus.REJECTED]),
        });
      },
    );

    it('rejects deleting a VERIFIED village service', async () => {
      repository.findOneBy.mockResolvedValueOnce(
        villageService({ status: VerificationStatus.VERIFIED }),
      );
      await expect(
        service.remove(VILLAGE_ID, SERVICE_ID),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(repository.delete).not.toHaveBeenCalled();
    });

    it('returns 409 when the conditional delete affects no rows', async () => {
      repository.findOneBy.mockResolvedValueOnce(villageService());
      repository.delete.mockResolvedValueOnce({ affected: 0 });
      await expect(
        service.remove(VILLAGE_ID, SERVICE_ID),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('verify', () => {
    it('transitions PENDING to VERIFIED and stores reviewer metadata', async () => {
      const reviewedAt = new Date('2026-03-01T00:00:00.000Z');
      repository.findOneBy
        .mockResolvedValueOnce(villageService())
        .mockResolvedValueOnce(
          villageService({
            status: VerificationStatus.VERIFIED,
            reviewedAt,
            reviewedById: REVIEWER_ID,
            reviewNote: 'Evidence confirmed',
          }),
        );

      const result = await service.verify(
        VILLAGE_ID,
        SERVICE_ID,
        reviewer,
        Object.assign(new VerifyVillageServiceDto(), {
          reviewNote: 'Evidence confirmed',
        }),
      );

      expect(repository.update).toHaveBeenCalledWith(
        {
          id: SERVICE_ID,
          villageId: VILLAGE_ID,
          status: VerificationStatus.PENDING,
        },
        expect.objectContaining({
          status: VerificationStatus.VERIFIED,
          reviewedById: REVIEWER_ID,
          reviewNote: 'Evidence confirmed',
          reviewedAt: expect.any(Date),
        }),
      );
      expect(result.status).toBe(VerificationStatus.VERIFIED);
    });

    it.each([VerificationStatus.VERIFIED, VerificationStatus.REJECTED])(
      'rejects invalid transition from %s',
      async (status) => {
        repository.findOneBy.mockResolvedValueOnce(villageService({ status }));
        await expect(
          service.verify(
            VILLAGE_ID,
            SERVICE_ID,
            reviewer,
            new VerifyVillageServiceDto(),
          ),
        ).rejects.toBeInstanceOf(ConflictException);
        expect(repository.update).not.toHaveBeenCalled();
      },
    );

    it('maps only the exact verified identity unique violation to 409', async () => {
      repository.findOneBy.mockResolvedValueOnce(villageService());
      repository.update.mockRejectedValueOnce(
        pgError('23505', VERIFIED_UNIQUE),
      );
      await expect(
        service.verify(
          VILLAGE_ID,
          SERVICE_ID,
          reviewer,
          new VerifyVillageServiceDto(),
        ),
      ).rejects.toBeInstanceOf(ConflictException);

      repository.findOneBy.mockResolvedValueOnce(villageService());
      const unrelated = pgError('23505', 'other_unique');
      repository.update.mockRejectedValueOnce(unrelated);
      await expect(
        service.verify(
          VILLAGE_ID,
          SERVICE_ID,
          reviewer,
          new VerifyVillageServiceDto(),
        ),
      ).rejects.toBe(unrelated);
    });

    it('returns 404 before lookup for missing village and 409 for zero rows', async () => {
      villages.ensureExists.mockRejectedValueOnce(
        new NotFoundException('Village not found'),
      );
      await expect(
        service.verify(
          VILLAGE_ID,
          SERVICE_ID,
          reviewer,
          new VerifyVillageServiceDto(),
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repository.findOneBy).not.toHaveBeenCalled();

      repository.findOneBy.mockResolvedValueOnce(villageService());
      repository.update.mockResolvedValueOnce({ affected: 0 });
      await expect(
        service.verify(
          VILLAGE_ID,
          SERVICE_ID,
          reviewer,
          new VerifyVillageServiceDto(),
        ),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('reject', () => {
    it.each([VerificationStatus.PENDING, VerificationStatus.VERIFIED])(
      'transitions %s to REJECTED and stores review metadata',
      async (status) => {
        repository.findOneBy
          .mockResolvedValueOnce(villageService({ status }))
          .mockResolvedValueOnce(
            villageService({
              status: VerificationStatus.REJECTED,
              reviewedById: REVIEWER_ID,
              reviewNote: 'Evidence could not be confirmed',
            }),
          );

        const result = await service.reject(
          VILLAGE_ID,
          SERVICE_ID,
          reviewer,
          Object.assign(new RejectVillageServiceDto(), {
            reviewNote: 'Evidence could not be confirmed',
          }),
        );

        expect(repository.update).toHaveBeenCalledWith(
          {
            id: SERVICE_ID,
            villageId: VILLAGE_ID,
            status,
          },
          expect.objectContaining({
            status: VerificationStatus.REJECTED,
            reviewedById: REVIEWER_ID,
            reviewNote: 'Evidence could not be confirmed',
            reviewedAt: expect.any(Date),
          }),
        );
        expect(result.status).toBe(VerificationStatus.REJECTED);
      },
    );

    it('rejects REJECTED to REJECTED and missing records', async () => {
      repository.findOneBy.mockResolvedValueOnce(
        villageService({ status: VerificationStatus.REJECTED }),
      );
      await expect(
        service.reject(
          VILLAGE_ID,
          SERVICE_ID,
          reviewer,
          Object.assign(new RejectVillageServiceDto(), { reviewNote: 'Retry' }),
        ),
      ).rejects.toBeInstanceOf(ConflictException);

      await expect(
        service.reject(
          VILLAGE_ID,
          SERVICE_ID,
          reviewer,
          Object.assign(new RejectVillageServiceDto(), { reviewNote: 'Retry' }),
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('returns 404 before lookup for missing village and 409 for zero rows', async () => {
      villages.ensureExists.mockRejectedValueOnce(
        new NotFoundException('Village not found'),
      );
      await expect(
        service.reject(
          VILLAGE_ID,
          SERVICE_ID,
          reviewer,
          Object.assign(new RejectVillageServiceDto(), { reviewNote: 'Retry' }),
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repository.findOneBy).not.toHaveBeenCalled();

      repository.findOneBy.mockResolvedValueOnce(villageService());
      repository.update.mockResolvedValueOnce({ affected: 0 });
      await expect(
        service.reject(
          VILLAGE_ID,
          SERVICE_ID,
          reviewer,
          Object.assign(new RejectVillageServiceDto(), { reviewNote: 'Retry' }),
        ),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });
});
