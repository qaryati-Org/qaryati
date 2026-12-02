import {
  BadRequestException,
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
import { FacilityType } from './enums/facility-type.enum';
import { CreateFacilityDto } from './dto/create-facility.dto';
import { QueryFacilitiesDto } from './dto/query-facilities.dto';
import { RejectFacilityDto } from './dto/reject-facility.dto';
import { UpdateFacilityDto } from './dto/update-facility.dto';
import { VerifyFacilityDto } from './dto/verify-facility.dto';
import { Facility } from './entities/facility.entity';
import {
  FacilitiesService,
  FacilityReviewerContext,
} from './facilities.service';

const VILLAGE_ID = '00000000-0000-4000-8000-000000000001';
const OTHER_VILLAGE_ID = '00000000-0000-4000-8000-000000000002';
const SOURCE_ID = '00000000-0000-4000-8000-000000000003';
const OTHER_SOURCE_ID = '00000000-0000-4000-8000-000000000004';
const FACILITY_ID = '00000000-0000-4000-8000-000000000005';
const REVIEWER_ID = '00000000-0000-4000-8000-000000000006';
const VERIFIED_FACILITY_IDENTITY_CONSTRAINT = 'uq_facilities_verified_identity';
const SOURCE_FOREIGN_KEY = 'facilities_source_id_fkey';
const COORDINATES_CHECK_CONSTRAINT = 'chk_facilities_coordinates';
const createdAt = new Date('2026-01-01T00:00:00.000Z');
const updatedAt = new Date('2026-01-02T00:00:00.000Z');

const user = (role: Role): AuthenticatedUser => ({
  id: REVIEWER_ID,
  email: 'reviewer@example.test',
  role,
});

const reviewer: FacilityReviewerContext = { reviewerId: REVIEWER_ID };

const facility = (overrides: Partial<Facility> = {}): Facility => ({
  id: FACILITY_ID,
  villageId: VILLAGE_ID,
  sourceId: SOURCE_ID,
  name: 'Burqa Primary School',
  type: FacilityType.SCHOOL,
  description: 'Primary education',
  address: 'Main Road',
  latitude: 32.2,
  longitude: 35.2,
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
  overrides: Partial<CreateFacilityDto> = {},
): CreateFacilityDto =>
  Object.assign(new CreateFacilityDto(), {
    sourceId: SOURCE_ID,
    name: 'Burqa Primary School',
    type: FacilityType.SCHOOL,
    description: 'Primary education',
    address: 'Main Road',
    ...overrides,
  });

const queryDto = (
  overrides: Partial<QueryFacilitiesDto> = {},
): QueryFacilitiesDto => Object.assign(new QueryFacilitiesDto(), overrides);

function pgError(code: string, constraint?: string): QueryFailedError {
  const driverError = Object.assign(new Error(`database error ${code}`), {
    code,
    constraint,
  });
  return new QueryFailedError('facilities write', [], driverError);
}

describe('FacilitiesService', () => {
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
  let service: FacilitiesService;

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
      create: jest.fn((fields: Partial<Facility>) => facility(fields)),
      save: jest.fn((record: Facility) => Promise.resolve(record)),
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

    service = new FacilitiesService(
      repository as unknown as Repository<Facility>,
      villages as unknown as VillageService,
      sources as unknown as SourceService,
    );
  });

  describe('create', () => {
    it('validates references and creates a PENDING Facility with source details', async () => {
      const result = await service.create(VILLAGE_ID, createDto());

      expect(villages.ensureExists).toHaveBeenCalledWith(VILLAGE_ID);
      expect(sources.ensureExists).toHaveBeenCalledWith(SOURCE_ID);
      expect(repository.create).toHaveBeenCalledWith({
        villageId: VILLAGE_ID,
        sourceId: SOURCE_ID,
        name: 'Burqa Primary School',
        type: FacilityType.SCHOOL,
        description: 'Primary education',
        address: 'Main Road',
        latitude: null,
        longitude: null,
        status: VerificationStatus.PENDING,
        reviewedAt: null,
        reviewedById: null,
        reviewNote: null,
      });
      expect(repository.save).toHaveBeenCalledTimes(1);
      expect(result).toMatchObject({
        status: VerificationStatus.PENDING,
        reviewedAt: null,
        reviewedById: null,
        reviewNote: null,
        source: { id: SOURCE_ID, title: `Source ${SOURCE_ID}` },
      });
    });

    it('accepts a complete coordinate pair and explicit null coordinates', async () => {
      await expect(
        service.create(
          VILLAGE_ID,
          createDto({ latitude: -90, longitude: 180 }),
        ),
      ).resolves.toMatchObject({ latitude: -90, longitude: 180 });
      await expect(
        service.create(
          VILLAGE_ID,
          createDto({ latitude: null, longitude: null }),
        ),
      ).resolves.toMatchObject({ latitude: null, longitude: null });
    });

    it('rejects a one-sided coordinate pair before saving', async () => {
      await expect(
        service.create(VILLAGE_ID, createDto({ latitude: 32.2 })),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('returns 404 for an unknown village without saving', async () => {
      villages.ensureExists.mockRejectedValueOnce(
        new NotFoundException('Village not found'),
      );

      await expect(
        service.create(VILLAGE_ID, createDto()),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(sources.ensureExists).not.toHaveBeenCalled();
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('returns 422 for an unknown source without saving', async () => {
      sources.ensureExists.mockRejectedValueOnce(
        new UnprocessableEntityException('Source does not exist'),
      );

      await expect(
        service.create(VILLAGE_ID, createDto()),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('maps a source foreign-key race to 422', async () => {
      repository.save.mockRejectedValueOnce(
        pgError('23503', SOURCE_FOREIGN_KEY),
      );

      await expect(
        service.create(VILLAGE_ID, createDto()),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);
    });

    it('maps only the named coordinate check violation to 400', async () => {
      repository.save.mockRejectedValueOnce(
        pgError('23514', COORDINATES_CHECK_CONSTRAINT),
      );
      await expect(
        service.create(
          VILLAGE_ID,
          createDto({ latitude: 32.2, longitude: 35.2 }),
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      const unrelatedError = pgError('23514', 'other_check');
      repository.save.mockRejectedValueOnce(unrelatedError);
      await expect(
        service.create(
          VILLAGE_ID,
          createDto({ latitude: 32.2, longitude: 35.2 }),
        ),
      ).rejects.toBe(unrelatedError);
    });
  });

  describe('list', () => {
    it('defaults to VERIFIED and validates the village', async () => {
      await service.list(VILLAGE_ID, queryDto());

      expect(villages.ensureExists).toHaveBeenCalledWith(VILLAGE_ID);
      expect(queryBuilder.where).toHaveBeenCalledWith(
        'facility.villageId = :villageId',
        { villageId: VILLAGE_ID },
      );
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'facility.status = :status',
        { status: VerificationStatus.VERIFIED },
      );
    });

    it.each([VerificationStatus.PENDING, VerificationStatus.REJECTED])(
      'requires authentication and an allowed role to list %s Facilities',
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
      'allows %s to list unverified Facilities',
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

    it('applies approved filters, escaped search, allowlisted sort and pagination', async () => {
      queryBuilder.getManyAndCount.mockResolvedValueOnce([[facility()], 1]);

      const result = await service.list(
        VILLAGE_ID,
        queryDto({
          type: FacilityType.SCHOOL,
          status: VerificationStatus.PENDING,
          sourceId: SOURCE_ID,
          search: 'School%',
          sort: 'createdAt',
          order: 'desc',
          page: 2,
          limit: 5,
        }),
        user(Role.EDITOR),
      );

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'facility.type = :type',
        { type: FacilityType.SCHOOL },
      );
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'facility.sourceId = :sourceId',
        { sourceId: SOURCE_ID },
      );
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'facility.name ILIKE :search',
        { search: '%School\\%%' },
      );
      expect(queryBuilder.orderBy).toHaveBeenCalledWith(
        'facility.createdAt',
        'DESC',
      );
      expect(queryBuilder.addOrderBy).toHaveBeenCalledWith(
        'facility.id',
        'ASC',
      );
      expect(queryBuilder.skip).toHaveBeenCalledWith(5);
      expect(queryBuilder.take).toHaveBeenCalledWith(5);
      expect(result).toMatchObject({
        data: [{ id: FACILITY_ID, source: { id: SOURCE_ID } }],
        meta: { page: 2, limit: 5, total: 1, totalPages: 1 },
      });
    });

    it('batch-loads unique source details for list results', async () => {
      queryBuilder.getManyAndCount.mockResolvedValueOnce([
        [
          facility(),
          facility({ id: OTHER_SOURCE_ID, sourceId: OTHER_SOURCE_ID }),
        ],
        2,
      ]);

      const result = await service.list(VILLAGE_ID, queryDto());

      expect(sources.findByIds).toHaveBeenCalledTimes(1);
      expect(sources.findByIds).toHaveBeenCalledWith([
        SOURCE_ID,
        OTHER_SOURCE_ID,
      ]);
      expect(result.data.map((item) => item.source.id)).toEqual([
        SOURCE_ID,
        OTHER_SOURCE_ID,
      ]);
    });

    it('supports empty results without a source lookup', async () => {
      const result = await service.list(VILLAGE_ID, queryDto());

      expect(result).toMatchObject({
        data: [],
        meta: { total: 0, totalPages: 0 },
      });
      expect(sources.findByIds).toHaveBeenCalledWith([]);
    });

    it('reports an unavailable source in returned records', async () => {
      queryBuilder.getManyAndCount.mockResolvedValueOnce([[facility()], 1]);
      sources.findByIds.mockResolvedValueOnce([]);

      await expect(service.list(VILLAGE_ID, queryDto())).rejects.toBeInstanceOf(
        InternalServerErrorException,
      );
    });
  });

  describe('findOne', () => {
    it('returns a VERIFIED Facility and enriches its source', async () => {
      repository.findOneBy.mockResolvedValueOnce(
        facility({ status: VerificationStatus.VERIFIED }),
      );

      await expect(
        service.findOne(VILLAGE_ID, FACILITY_ID),
      ).resolves.toMatchObject({
        id: FACILITY_ID,
        status: VerificationStatus.VERIFIED,
        source: { id: SOURCE_ID },
      });
      expect(villages.ensureExists).toHaveBeenCalledWith(VILLAGE_ID);
      expect(repository.findOneBy).toHaveBeenCalledWith({
        id: FACILITY_ID,
        villageId: VILLAGE_ID,
      });
    });

    it('returns 404 for a missing Facility or one scoped to another village', async () => {
      await expect(
        service.findOne(VILLAGE_ID, FACILITY_ID),
      ).rejects.toBeInstanceOf(NotFoundException);

      repository.findOneBy.mockResolvedValueOnce(null);
      await expect(
        service.findOne(OTHER_VILLAGE_ID, FACILITY_ID),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repository.findOneBy).toHaveBeenLastCalledWith({
        id: FACILITY_ID,
        villageId: OTHER_VILLAGE_ID,
      });
    });

    it.each([VerificationStatus.PENDING, VerificationStatus.REJECTED])(
      'restricts %s Facilities to authorized users',
      async (status) => {
        repository.findOneBy.mockResolvedValue(facility({ status }));
        await expect(
          service.findOne(VILLAGE_ID, FACILITY_ID),
        ).rejects.toBeInstanceOf(UnauthorizedException);
        await expect(
          service.findOne(VILLAGE_ID, FACILITY_ID, user(Role.VIEWER)),
        ).rejects.toBeInstanceOf(ForbiddenException);
        await expect(
          service.findOne(VILLAGE_ID, FACILITY_ID, user(Role.EDITOR)),
        ).resolves.toBeDefined();
      },
    );
  });

  describe('update', () => {
    it('updates only supplied fields for a PENDING Facility', async () => {
      const updated = facility({ name: 'Updated School' });
      repository.findOneBy
        .mockResolvedValueOnce(facility())
        .mockResolvedValueOnce(updated);

      const result = await service.update(
        VILLAGE_ID,
        FACILITY_ID,
        Object.assign(new UpdateFacilityDto(), { name: 'Updated School' }),
      );

      expect(repository.update).toHaveBeenCalledWith(
        {
          id: FACILITY_ID,
          villageId: VILLAGE_ID,
          status: VerificationStatus.PENDING,
        },
        { name: 'Updated School' },
      );
      expect(repository.update.mock.calls[0][1]).not.toHaveProperty('sourceId');
      expect(repository.update.mock.calls[0][1]).not.toHaveProperty('status');
      expect(repository.update.mock.calls[0][1]).not.toHaveProperty(
        'reviewedAt',
      );
      expect(result.name).toBe('Updated School');
    });

    it('returns the current response for an empty patch', async () => {
      repository.findOneBy.mockResolvedValueOnce(facility());

      await expect(
        service.update(VILLAGE_ID, FACILITY_ID, new UpdateFacilityDto()),
      ).resolves.toMatchObject({ id: FACILITY_ID });
      expect(repository.update).not.toHaveBeenCalled();
    });

    it('preserves source attribution and review metadata', async () => {
      const reviewedAt = new Date('2026-02-01T00:00:00.000Z');
      const initial = facility({
        reviewedAt,
        reviewedById: REVIEWER_ID,
        reviewNote: 'Prior review',
      });
      repository.findOneBy
        .mockResolvedValueOnce(initial)
        .mockResolvedValueOnce(initial);

      await service.update(
        VILLAGE_ID,
        FACILITY_ID,
        Object.assign(new UpdateFacilityDto(), { description: null }),
      );

      expect(repository.update).toHaveBeenCalledWith(expect.any(Object), {
        description: null,
      });
      expect(repository.update.mock.calls[0][1]).not.toHaveProperty('sourceId');
      expect(repository.update.mock.calls[0][1]).not.toHaveProperty(
        'reviewNote',
      );
      expect(sources.findByIds).toHaveBeenCalledWith([SOURCE_ID]);
    });

    it.each([VerificationStatus.VERIFIED, VerificationStatus.REJECTED])(
      'rejects updating a %s Facility',
      async (status) => {
        repository.findOneBy.mockResolvedValueOnce(facility({ status }));
        await expect(
          service.update(
            VILLAGE_ID,
            FACILITY_ID,
            Object.assign(new UpdateFacilityDto(), { name: 'Changed' }),
          ),
        ).rejects.toBeInstanceOf(ConflictException);
        expect(repository.update).not.toHaveBeenCalled();
      },
    );

    it('returns 404 when the Facility is missing', async () => {
      await expect(
        service.update(
          VILLAGE_ID,
          FACILITY_ID,
          Object.assign(new UpdateFacilityDto(), { name: 'Changed' }),
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('returns the village not-found error before looking up a Facility', async () => {
      const error = new NotFoundException('Village not found');
      villages.ensureExists.mockRejectedValueOnce(error);

      await expect(
        service.update(
          VILLAGE_ID,
          FACILITY_ID,
          Object.assign(new UpdateFacilityDto(), { name: 'Changed' }),
        ),
      ).rejects.toBe(error);
      expect(repository.findOneBy).not.toHaveBeenCalled();
      expect(repository.update).not.toHaveBeenCalled();
    });

    it('returns 409 when a conditional update affects no rows', async () => {
      repository.findOneBy.mockResolvedValueOnce(facility());
      repository.update.mockResolvedValueOnce({ affected: 0 });

      await expect(
        service.update(
          VILLAGE_ID,
          FACILITY_ID,
          Object.assign(new UpdateFacilityDto(), { name: 'Changed' }),
        ),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('validates coordinates against the merged stored state', async () => {
      repository.findOneBy
        .mockResolvedValueOnce(facility({ latitude: 30, longitude: 40 }))
        .mockResolvedValueOnce(facility({ latitude: 31, longitude: 40 }));
      await expect(
        service.update(
          VILLAGE_ID,
          FACILITY_ID,
          Object.assign(new UpdateFacilityDto(), { latitude: 31 }),
        ),
      ).resolves.toMatchObject({ latitude: 31, longitude: 40 });
      expect(repository.update).toHaveBeenLastCalledWith(expect.any(Object), {
        latitude: 31,
      });

      repository.findOneBy
        .mockResolvedValueOnce(facility({ latitude: 30, longitude: 40 }))
        .mockResolvedValueOnce(facility({ latitude: 30, longitude: 41 }));
      await expect(
        service.update(
          VILLAGE_ID,
          FACILITY_ID,
          Object.assign(new UpdateFacilityDto(), { longitude: 41 }),
        ),
      ).resolves.toMatchObject({ latitude: 30, longitude: 41 });
    });

    it('allows clearing both coordinates', async () => {
      repository.findOneBy
        .mockResolvedValueOnce(facility())
        .mockResolvedValueOnce(facility({ latitude: null, longitude: null }));

      await expect(
        service.update(
          VILLAGE_ID,
          FACILITY_ID,
          Object.assign(new UpdateFacilityDto(), {
            latitude: null,
            longitude: null,
          }),
        ),
      ).resolves.toMatchObject({ latitude: null, longitude: null });
      expect(repository.update).toHaveBeenCalledWith(expect.any(Object), {
        latitude: null,
        longitude: null,
      });
    });

    it.each([
      [
        'clearing only one coordinate',
        { latitude: null },
        { latitude: 32, longitude: 35 },
      ],
      [
        'setting a coordinate when the other is null',
        { latitude: 32 },
        { latitude: null, longitude: null },
      ],
    ])(
      'rejects %s based on merged coordinates',
      async (_label, patch, current) => {
        repository.findOneBy.mockResolvedValueOnce(facility(current));

        await expect(
          service.update(
            VILLAGE_ID,
            FACILITY_ID,
            Object.assign(new UpdateFacilityDto(), patch),
          ),
        ).rejects.toBeInstanceOf(BadRequestException);
        expect(repository.update).not.toHaveBeenCalled();
      },
    );

    it('maps only the named coordinate check violation to 400 on update', async () => {
      repository.findOneBy.mockResolvedValueOnce(facility());
      repository.update.mockRejectedValueOnce(
        pgError('23514', COORDINATES_CHECK_CONSTRAINT),
      );

      await expect(
        service.update(
          VILLAGE_ID,
          FACILITY_ID,
          Object.assign(new UpdateFacilityDto(), { name: 'Changed' }),
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      const unrelatedError = pgError('23514', 'other_check');
      repository.findOneBy.mockResolvedValueOnce(facility());
      repository.update.mockRejectedValueOnce(unrelatedError);
      await expect(
        service.update(
          VILLAGE_ID,
          FACILITY_ID,
          Object.assign(new UpdateFacilityDto(), { name: 'Changed' }),
        ),
      ).rejects.toBe(unrelatedError);
    });
  });

  describe('remove', () => {
    it('returns 404 for missing village or record', async () => {
      villages.ensureExists.mockRejectedValueOnce(
        new NotFoundException('Village not found'),
      );
      await expect(
        service.remove(VILLAGE_ID, FACILITY_ID),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repository.findOneBy).not.toHaveBeenCalled();

      repository.findOneBy.mockResolvedValueOnce(null);
      await expect(
        service.remove(VILLAGE_ID, FACILITY_ID),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repository.delete).not.toHaveBeenCalled();
    });

    it.each([VerificationStatus.PENDING, VerificationStatus.REJECTED])(
      'deletes a %s facility with a conditional delete',
      async (status) => {
        repository.findOneBy.mockResolvedValueOnce(facility({ status }));

        await expect(
          service.remove(VILLAGE_ID, FACILITY_ID),
        ).resolves.toBeUndefined();

        expect(repository.delete).toHaveBeenCalledWith({
          id: FACILITY_ID,
          villageId: VILLAGE_ID,
          status: In([VerificationStatus.PENDING, VerificationStatus.REJECTED]),
        });
      },
    );

    it('rejects deleting a VERIFIED facility', async () => {
      repository.findOneBy.mockResolvedValueOnce(
        facility({ status: VerificationStatus.VERIFIED }),
      );
      await expect(
        service.remove(VILLAGE_ID, FACILITY_ID),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(repository.delete).not.toHaveBeenCalled();
    });

    it('returns 409 when the conditional delete affects no rows', async () => {
      repository.findOneBy.mockResolvedValueOnce(facility());
      repository.delete.mockResolvedValueOnce({ affected: 0 });
      await expect(
        service.remove(VILLAGE_ID, FACILITY_ID),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('verify', () => {
    it('transitions PENDING to VERIFIED and stores reviewer metadata', async () => {
      const verifiedAt = new Date('2026-03-01T00:00:00.000Z');
      repository.findOneBy
        .mockResolvedValueOnce(facility())
        .mockResolvedValueOnce(
          facility({
            status: VerificationStatus.VERIFIED,
            reviewedAt: verifiedAt,
            reviewedById: REVIEWER_ID,
            reviewNote: 'Evidence confirmed',
          }),
        );

      const result = await service.verify(
        VILLAGE_ID,
        FACILITY_ID,
        reviewer,
        Object.assign(new VerifyFacilityDto(), {
          reviewNote: 'Evidence confirmed',
        }),
      );

      expect(repository.update).toHaveBeenCalledWith(
        {
          id: FACILITY_ID,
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
      expect(result).toMatchObject({
        status: VerificationStatus.VERIFIED,
        reviewedById: REVIEWER_ID,
        reviewNote: 'Evidence confirmed',
      });
    });

    it('returns the village not-found error before looking up a Facility', async () => {
      const error = new NotFoundException('Village not found');
      villages.ensureExists.mockRejectedValueOnce(error);

      await expect(
        service.verify(
          VILLAGE_ID,
          FACILITY_ID,
          reviewer,
          new VerifyFacilityDto(),
        ),
      ).rejects.toBe(error);
      expect(repository.findOneBy).not.toHaveBeenCalled();
      expect(repository.update).not.toHaveBeenCalled();
    });

    it('rejects invalid transitions and zero-row concurrent updates', async () => {
      repository.findOneBy.mockResolvedValueOnce(
        facility({ status: VerificationStatus.REJECTED }),
      );
      await expect(
        service.verify(
          VILLAGE_ID,
          FACILITY_ID,
          reviewer,
          new VerifyFacilityDto(),
        ),
      ).rejects.toBeInstanceOf(ConflictException);

      repository.findOneBy.mockResolvedValueOnce(facility());
      repository.update.mockResolvedValueOnce({ affected: 0 });
      await expect(
        service.verify(
          VILLAGE_ID,
          FACILITY_ID,
          reviewer,
          new VerifyFacilityDto(),
        ),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('maps only the verified identity unique violation to 409', async () => {
      repository.findOneBy.mockResolvedValueOnce(facility());
      repository.update.mockRejectedValueOnce(
        pgError('23505', VERIFIED_FACILITY_IDENTITY_CONSTRAINT),
      );
      await expect(
        service.verify(
          VILLAGE_ID,
          FACILITY_ID,
          reviewer,
          new VerifyFacilityDto(),
        ),
      ).rejects.toBeInstanceOf(ConflictException);

      const unrelatedError = pgError('23505', 'other_unique_constraint');
      repository.findOneBy.mockResolvedValueOnce(facility());
      repository.update.mockRejectedValueOnce(unrelatedError);
      await expect(
        service.verify(
          VILLAGE_ID,
          FACILITY_ID,
          reviewer,
          new VerifyFacilityDto(),
        ),
      ).rejects.toBe(unrelatedError);
    });
  });

  describe('reject', () => {
    it.each([VerificationStatus.PENDING, VerificationStatus.VERIFIED])(
      'transitions %s to REJECTED and stores the review note',
      async (status) => {
        repository.findOneBy
          .mockResolvedValueOnce(facility({ status }))
          .mockResolvedValueOnce(
            facility({
              status: VerificationStatus.REJECTED,
              reviewedById: REVIEWER_ID,
              reviewNote: 'Evidence could not be confirmed',
            }),
          );

        const result = await service.reject(
          VILLAGE_ID,
          FACILITY_ID,
          reviewer,
          Object.assign(new RejectFacilityDto(), {
            reviewNote: 'Evidence could not be confirmed',
          }),
        );

        expect(repository.update).toHaveBeenCalledWith(
          {
            id: FACILITY_ID,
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
        expect(result).toMatchObject({
          status: VerificationStatus.REJECTED,
          reviewedById: REVIEWER_ID,
          reviewNote: 'Evidence could not be confirmed',
        });
      },
    );

    it('returns the village not-found error before looking up a Facility', async () => {
      const error = new NotFoundException('Village not found');
      villages.ensureExists.mockRejectedValueOnce(error);

      await expect(
        service.reject(
          VILLAGE_ID,
          FACILITY_ID,
          reviewer,
          Object.assign(new RejectFacilityDto(), { reviewNote: 'Retry' }),
        ),
      ).rejects.toBe(error);
      expect(repository.findOneBy).not.toHaveBeenCalled();
      expect(repository.update).not.toHaveBeenCalled();
    });

    it('rejects REJECTED to REJECTED and concurrent zero-row updates', async () => {
      repository.findOneBy.mockResolvedValueOnce(
        facility({ status: VerificationStatus.REJECTED }),
      );
      await expect(
        service.reject(
          VILLAGE_ID,
          FACILITY_ID,
          reviewer,
          Object.assign(new RejectFacilityDto(), { reviewNote: 'Retry' }),
        ),
      ).rejects.toBeInstanceOf(ConflictException);

      repository.findOneBy.mockResolvedValueOnce(facility());
      repository.update.mockResolvedValueOnce({ affected: 0 });
      await expect(
        service.reject(
          VILLAGE_ID,
          FACILITY_ID,
          reviewer,
          Object.assign(new RejectFacilityDto(), { reviewNote: 'Retry' }),
        ),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });
});
