import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { Role } from '../src/modules/auth/enums/role.enum';
import { FacilityType } from '../src/modules/facilities/facilities/enums/facility-type.enum';
import { VerificationStatus } from '../src/modules/source/verification/verification-status.enum';
import { callerWithRole, httpAs, TestCaller } from './utils/auth';
import { createTestApp } from './utils/create-test-app';

const fixtureToken = randomUUID();
const fixtureIds = {
  governorate: randomUUID(),
  village: randomUUID(),
  otherVillage: randomUUID(),
  sources: [randomUUID(), randomUUID()] as const,
};

interface FacilityRow {
  id: string;
  village_id: string;
  source_id: string;
  name: string;
  type: FacilityType;
  status: VerificationStatus;
  latitude: number | null;
  longitude: number | null;
  reviewed_at: Date | null;
  reviewed_by_id: string | null;
  review_note: string | null;
}

describe('Facilities module (e2e)', () => {
  let app: INestApplication<App> | undefined;
  let dataSource: DataSource | undefined;
  const facilityIds = new Set<string>();
  let viewer: TestCaller;
  let editor: TestCaller;
  let verifier: TestCaller;
  let admin: TestCaller;

  const db = (): DataSource => {
    if (!dataSource) throw new Error('The test database is not initialized');
    return dataSource;
  };

  const path = (villageId = fixtureIds.village) =>
    `/api/v1/villages/${villageId}/facilities`;

  const insertFacility = async (
    status: VerificationStatus = VerificationStatus.PENDING,
    type: FacilityType = FacilityType.SCHOOL,
    villageId = fixtureIds.village,
  ): Promise<string> => {
    const id = randomUUID();
    await db().query(
      `INSERT INTO facilities
         (id, village_id, source_id, name, type, description, address,
          latitude, longitude, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        id,
        villageId,
        fixtureIds.sources[0],
        `E2E Facility ${fixtureToken}`,
        type,
        'Test facility description',
        'Test address',
        32,
        35,
        status,
      ],
    );
    facilityIds.add(id);
    return id;
  };

  const readFacility = async (id: string): Promise<FacilityRow | undefined> => {
    const rows = await db().query<FacilityRow[]>(
      `SELECT id, village_id, source_id, name, type, status,
              latitude, longitude, reviewed_at, reviewed_by_id, review_note
       FROM facilities WHERE id = $1`,
      [id],
    );
    return rows[0];
  };

  const cleanupFacilities = async (): Promise<void> => {
    const ids = [...facilityIds];
    if (ids.length > 0) {
      await db().query('DELETE FROM facilities WHERE id = ANY($1::uuid[])', [
        ids,
      ]);
      facilityIds.clear();
    }
  };

  const cleanupFixtures = async (): Promise<void> => {
    if (!dataSource) return;
    await cleanupFacilities();
    await db().query(
      'DELETE FROM facilities WHERE village_id = ANY($1::uuid[])',
      [[fixtureIds.village, fixtureIds.otherVillage]],
    );
    await db().query('DELETE FROM villages WHERE id = ANY($1::uuid[])', [
      [fixtureIds.village, fixtureIds.otherVillage],
    ]);
    await db().query('DELETE FROM sources WHERE id = ANY($1::uuid[])', [
      [...fixtureIds.sources],
    ]);
    await db().query('DELETE FROM governorates WHERE id = $1', [
      fixtureIds.governorate,
    ]);
  };

  beforeAll(async () => {
    app = await createTestApp();
    [viewer, editor, verifier, admin] = await Promise.all([
      callerWithRole(app, Role.VIEWER),
      callerWithRole(app, Role.EDITOR),
      callerWithRole(app, Role.VERIFIER),
      callerWithRole(app, Role.ADMIN),
    ]);
    dataSource = app.get(DataSource);

    await db().query(
      `INSERT INTO governorates (id, name_ar, name_en)
       VALUES ($1, $2, $3)`,
      [
        fixtureIds.governorate,
        `E2E-FACILITY-${fixtureToken}`,
        `E2E Facility ${fixtureToken}`,
      ],
    );
    await db().query(
      `INSERT INTO villages (id, name_ar, name_en, governorate_id)
       VALUES ($1, $2, $3, $4), ($5, $6, $7, $4)`,
      [
        fixtureIds.village,
        `E2E-FACILITY-${fixtureToken}-village`,
        `E2E Facility Village ${fixtureToken}`,
        fixtureIds.governorate,
        fixtureIds.otherVillage,
        `E2E-FACILITY-${fixtureToken}-other`,
        `E2E Other Facility Village ${fixtureToken}`,
      ],
    );
    await db().query(
      `INSERT INTO sources (id, title, type)
       VALUES ($1, $2, 'BOOK'), ($3, $4, 'SURVEY')`,
      [
        fixtureIds.sources[0],
        `E2E Facility Source One ${fixtureToken}`,
        fixtureIds.sources[1],
        `E2E Facility Source Two ${fixtureToken}`,
      ],
    );
  }, 30000);

  afterEach(async () => cleanupFacilities());

  afterAll(async () => {
    try {
      await cleanupFixtures();
    } finally {
      await app?.close();
    }
  });

  it('lists verified facilities publicly and applies pagination and filters', async () => {
    await insertFacility(VerificationStatus.PENDING);
    await insertFacility(VerificationStatus.VERIFIED, FacilityType.HOSPITAL);
    await insertFacility(VerificationStatus.VERIFIED, FacilityType.SCHOOL);

    const response = await request(app!.getHttpServer())
      .get(`${path()}?status=VERIFIED&type=SCHOOL&page=1&limit=5`)
      .expect(200);

    expect(response.body.meta).toMatchObject({
      page: 1,
      limit: 5,
      total: 1,
      totalPages: 1,
    });
    expect(response.body.data[0]).toMatchObject({
      villageId: fixtureIds.village,
      type: FacilityType.SCHOOL,
      status: VerificationStatus.VERIFIED,
    });
  });

  it('allows authorized roles to access unverified records and rejects VIEWER', async () => {
    const id = await insertFacility(VerificationStatus.PENDING);

    await request(app!.getHttpServer())
      .get(`${path()}?status=PENDING`)
      .expect(401);
    await httpAs(app!, viewer).get(`${path()}?status=PENDING`).expect(403);

    for (const caller of [editor, verifier, admin]) {
      await httpAs(app!, caller).get(`${path()}?status=PENDING`).expect(200);
    }
    await httpAs(app!, viewer).get(`${path()}/${id}`).expect(403);
  });

  it('creates PENDING facilities and persists coordinate pairs', async () => {
    const response = await httpAs(app!, editor)
      .post(path())
      .send({
        sourceId: fixtureIds.sources[0],
        name: `E2E Facility Create ${fixtureToken}`,
        type: FacilityType.LIBRARY,
        description: 'Test library',
        latitude: 32,
        longitude: 35,
      })
      .expect(201);

    const responseBody: unknown = response.body;
    if (
      typeof responseBody === 'object' &&
      responseBody !== null &&
      'id' in responseBody &&
      typeof responseBody.id === 'string'
    ) {
      const id: string = responseBody.id;
      facilityIds.add(id);
    } else {
      throw new Error('Expected the facility response to contain an ID');
    }
    expect(response.body).toMatchObject({
      status: VerificationStatus.PENDING,
      villageId: fixtureIds.village,
      sourceId: fixtureIds.sources[0],
      latitude: 32,
      longitude: 35,
    });
  });

  it('rejects invalid coordinates and source IDs without creating records', async () => {
    await httpAs(app!, admin)
      .post(path())
      .send({
        sourceId: '00000000-0000-4000-8000-000000000000',
        name: 'Unknown source',
        type: FacilityType.SCHOOL,
        latitude: 32,
        longitude: 35,
      })
      .expect(422);

    const response = await httpAs(app!, admin)
      .post(path())
      .send({
        sourceId: fixtureIds.sources[0],
        name: 'Invalid coordinates',
        type: FacilityType.SCHOOL,
        latitude: 32,
      })
      .expect(400);

    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          field: 'latitude',
          messages: expect.arrayContaining([
            expect.stringContaining('longitude'),
          ]),
        }),
      ]),
    );
  });

  it('updates PENDING facilities but not VERIFIED or REJECTED facilities', async () => {
    const pending = await insertFacility(VerificationStatus.PENDING);
    await httpAs(app!, editor)
      .patch(`${path()}/${pending}`)
      .send({ name: 'Updated facility', address: null })
      .expect(200);

    const updated = await readFacility(pending);
    expect(updated?.name).toBe('Updated facility');

    const verified = await insertFacility(VerificationStatus.VERIFIED);
    await httpAs(app!, editor)
      .patch(`${path()}/${verified}`)
      .send({ name: 'Should fail' })
      .expect(409);

    const rejected = await insertFacility(VerificationStatus.REJECTED);
    await httpAs(app!, editor)
      .patch(`${path()}/${rejected}`)
      .send({ name: 'Should also fail' })
      .expect(409);

    await httpAs(app!, admin)
      .patch(`${path()}/${pending}`)
      .send({ sourceId: fixtureIds.sources[1] })
      .expect(400);
  });

  it('supports verification and rejection with JWT reviewer identity', async () => {
    const pending = await insertFacility(VerificationStatus.PENDING);
    const reviewed = await httpAs(app!, verifier)
      .post(`${path()}/${pending}/verify`)
      .send({ reviewNote: 'Evidence confirmed' })
      .expect(200);

    expect(reviewed.body).toMatchObject({
      status: VerificationStatus.VERIFIED,
      reviewedById: verifier.userId,
      reviewNote: 'Evidence confirmed',
    });

    await httpAs(app!, verifier)
      .post(`${path()}/${pending}/reject`)
      .send({ reviewNote: 'Evidence is no longer valid' })
      .expect(200);

    await httpAs(app!, verifier)
      .post(`${path()}/${pending}/reject`)
      .send({ reviewNote: 'Terminal rejection' })
      .expect(409);

    const rejected = await readFacility(pending);
    expect(rejected?.status).toBe(VerificationStatus.REJECTED);
  });

  it('returns 404 for wrong-village records and 409 for verified duplicates', async () => {
    const first = await insertFacility(
      VerificationStatus.VERIFIED,
      FacilityType.HOSPITAL,
    );
    await request(app!.getHttpServer())
      .get(`${path(fixtureIds.otherVillage)}/${first}`)
      .expect(404);

    const duplicate = await insertFacility(
      VerificationStatus.PENDING,
      FacilityType.HOSPITAL,
    );
    await httpAs(app!, verifier)
      .post(`${path()}/${duplicate}/verify`)
      .expect(409);
  });

  it('allows ADMIN to delete PENDING and REJECTED facilities only', async () => {
    const pending = await insertFacility(VerificationStatus.PENDING);
    await httpAs(app!, admin).delete(`${path()}/${pending}`).expect(204);
    await request(app!.getHttpServer()).get(`${path()}/${pending}`).expect(404);

    const rejected = await insertFacility(VerificationStatus.REJECTED);
    await httpAs(app!, admin).delete(`${path()}/${rejected}`).expect(204);
    await request(app!.getHttpServer())
      .get(`${path()}/${rejected}`)
      .expect(404);

    const verified = await insertFacility(VerificationStatus.VERIFIED);
    await httpAs(app!, admin).delete(`${path()}/${verified}`).expect(409);
  });

  it('restricts facility deletion to ADMIN and scopes it to the village', async () => {
    const id = await insertFacility(VerificationStatus.PENDING);
    await request(app!.getHttpServer()).delete(`${path()}/${id}`).expect(401);
    for (const caller of [viewer, editor, verifier]) {
      await httpAs(app!, caller).delete(`${path()}/${id}`).expect(403);
    }
    await httpAs(app!, admin)
      .delete(`${path(fixtureIds.otherVillage)}/${id}`)
      .expect(404);
  });
});
