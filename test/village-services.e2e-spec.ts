import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { Role } from '../src/modules/auth/enums/role.enum';
import { ServiceAvailability } from '../src/modules/facilities/village-services/enums/service-availability.enum';
import { VillageServiceType } from '../src/modules/facilities/village-services/enums/village-service-type.enum';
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

interface VillageServiceRow {
  id: string;
  village_id: string;
  source_id: string;
  service_type: VillageServiceType;
  availability: ServiceAvailability;
  coverage: string | null;
  quality: string | null;
  description: string | null;
  status: VerificationStatus;
  reviewed_at: Date | null;
  reviewed_by_id: string | null;
  review_note: string | null;
}

describe('Village Services module (e2e)', () => {
  let app: INestApplication<App> | undefined;
  let dataSource: DataSource | undefined;
  const serviceIds = new Set<string>();
  let viewer: TestCaller;
  let editor: TestCaller;
  let verifier: TestCaller;
  let admin: TestCaller;

  const db = (): DataSource => {
    if (!dataSource) throw new Error('The test database is not initialized');
    return dataSource;
  };

  const path = (villageId = fixtureIds.village) =>
    `/api/v1/villages/${villageId}/services`;

  const insertService = async (
    status: VerificationStatus = VerificationStatus.PENDING,
    serviceType: VillageServiceType = VillageServiceType.WATER,
    availability: ServiceAvailability = ServiceAvailability.AVAILABLE,
  ): Promise<string> => {
    const id = randomUUID();
    await db().query(
      `INSERT INTO village_services
         (id, village_id, source_id, service_type, availability,
          coverage, quality, description, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        id,
        fixtureIds.village,
        fixtureIds.sources[0],
        serviceType,
        availability,
        'Central area',
        'Good',
        'Municipal network',
        status,
      ],
    );
    serviceIds.add(id);
    return id;
  };

  const readService = async (
    id: string,
  ): Promise<VillageServiceRow | undefined> => {
    const rows = await db().query<VillageServiceRow[]>(
      `SELECT id, village_id, source_id, service_type, availability,
              coverage, quality, description, status,
              reviewed_at, reviewed_by_id, review_note
       FROM village_services WHERE id = $1`,
      [id],
    );
    return rows[0];
  };

  const cleanupServices = async (): Promise<void> => {
    const ids = [...serviceIds];
    if (ids.length > 0) {
      await db().query(
        'DELETE FROM village_services WHERE id = ANY($1::uuid[])',
        [ids],
      );
      serviceIds.clear();
    }
  };

  const cleanupFixtures = async (): Promise<void> => {
    if (!dataSource) return;
    await cleanupServices();
    await db().query(
      'DELETE FROM village_services WHERE village_id = ANY($1::uuid[])',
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
        `E2E-SERVICE-${fixtureToken}`,
        `E2E Service ${fixtureToken}`,
      ],
    );
    await db().query(
      `INSERT INTO villages (id, name_ar, name_en, governorate_id)
       VALUES ($1, $2, $3, $4), ($5, $6, $7, $4)`,
      [
        fixtureIds.village,
        `E2E-SERVICE-${fixtureToken}-village`,
        `E2E Service Village ${fixtureToken}`,
        fixtureIds.governorate,
        fixtureIds.otherVillage,
        `E2E-SERVICE-${fixtureToken}-other`,
        `E2E Other Service Village ${fixtureToken}`,
      ],
    );
    await db().query(
      `INSERT INTO sources (id, title, type)
       VALUES ($1, $2, 'BOOK'), ($3, $4, 'SURVEY')`,
      [
        fixtureIds.sources[0],
        `E2E Service Source One ${fixtureToken}`,
        fixtureIds.sources[1],
        `E2E Service Source Two ${fixtureToken}`,
      ],
    );
  }, 30000);

  afterEach(async () => cleanupServices());

  afterAll(async () => {
    try {
      await cleanupFixtures();
    } finally {
      await app?.close();
    }
  });

  it('lists verified services publicly and applies query filters', async () => {
    await insertService(VerificationStatus.PENDING, VillageServiceType.WATER);
    await insertService(
      VerificationStatus.VERIFIED,
      VillageServiceType.ELECTRICITY,
      ServiceAvailability.PARTIAL,
    );

    const response = await request(app!.getHttpServer())
      .get(
        `${path()}?status=VERIFIED&serviceType=ELECTRICITY&availability=PARTIAL&page=1&limit=5&sort=createdAt&order=asc`,
      )
      .expect(200);

    expect(response.body.meta).toMatchObject({
      page: 1,
      limit: 5,
      total: 1,
      totalPages: 1,
    });
    expect(response.body.data[0]).toMatchObject({
      villageId: fixtureIds.village,
      serviceType: VillageServiceType.ELECTRICITY,
      availability: ServiceAvailability.PARTIAL,
      status: VerificationStatus.VERIFIED,
    });
  });

  it('enforces unverified visibility by role', async () => {
    await insertService(VerificationStatus.PENDING, VillageServiceType.WATER);
    await request(app!.getHttpServer())
      .get(`${path()}?status=PENDING`)
      .expect(401);
    await httpAs(app!, viewer).get(`${path()}?status=PENDING`).expect(403);

    for (const caller of [editor, verifier, admin]) {
      await httpAs(app!, caller).get(`${path()}?status=PENDING`).expect(200);
    }
  });

  it('creates PENDING services and supports EDITOR and ADMIN', async () => {
    for (const caller of [editor, admin]) {
      const response = await httpAs(app!, caller)
        .post(path())
        .send({
          sourceId: fixtureIds.sources[0],
          serviceType: VillageServiceType.INTERNET,
          availability: ServiceAvailability.PARTIAL,
          coverage: 'Central and eastern areas',
          quality: 'Variable',
          description: 'Fiber network',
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
        serviceIds.add(id);
      } else {
        throw new Error(
          'Expected the village service response to contain an ID',
        );
      }
      expect(response.body.status).toBe(VerificationStatus.PENDING);
      expect(response.body.sourceId).toBe(fixtureIds.sources[0]);
    }
  });

  it('rejects unknown source, invalid DTO values and wrong-village lookup', async () => {
    await httpAs(app!, admin)
      .post(path())
      .send({
        sourceId: '00000000-0000-4000-8000-000000000000',
        serviceType: VillageServiceType.WATER,
        availability: ServiceAvailability.AVAILABLE,
      })
      .expect(422);

    await httpAs(app!, admin)
      .post(path())
      .send({
        sourceId: fixtureIds.sources[0],
        serviceType: 'UNKNOWN',
        availability: 'AVAILABLE',
      })
      .expect(400);

    const id = await insertService(
      VerificationStatus.VERIFIED,
      VillageServiceType.SEWAGE,
    );
    await request(app!.getHttpServer())
      .get(`${path(fixtureIds.otherVillage)}/${id}`)
      .expect(404);
  });

  it('updates PENDING services and preserves immutable sourceId', async () => {
    const id = await insertService(
      VerificationStatus.PENDING,
      VillageServiceType.WATER,
    );
    await httpAs(app!, editor)
      .patch(`${path()}/${id}`)
      .send({
        availability: ServiceAvailability.PARTIAL,
        coverage: null,
        quality: null,
        description: null,
      })
      .expect(200);

    const updated = await readService(id);
    expect(updated).toMatchObject({
      availability: ServiceAvailability.PARTIAL,
      coverage: null,
      quality: null,
      description: null,
      source_id: fixtureIds.sources[0],
    });

    await httpAs(app!, admin)
      .patch(`${path()}/${id}`)
      .send({ sourceId: fixtureIds.sources[1] })
      .expect(400);

    await db().query('UPDATE village_services SET status = $1 WHERE id = $2', [
      VerificationStatus.VERIFIED,
      id,
    ]);
    await httpAs(app!, editor)
      .patch(`${path()}/${id}`)
      .send({ quality: 'Changed' })
      .expect(409);
  });

  it('verifies and rejects with JWT reviewer metadata and terminal rejection', async () => {
    const id = await insertService(
      VerificationStatus.PENDING,
      VillageServiceType.PUBLIC_TRANSPORT,
    );
    await httpAs(app!, verifier)
      .post(`${path()}/${id}/verify`)
      .send({ reviewNote: 'Evidence confirmed' })
      .expect(200);

    const verified = await readService(id);
    expect(verified).toMatchObject({
      status: VerificationStatus.VERIFIED,
      reviewed_by_id: verifier.userId,
      review_note: 'Evidence confirmed',
    });

    await httpAs(app!, admin)
      .post(`${path()}/${id}/reject`)
      .send({ reviewNote: 'Evidence is no longer valid' })
      .expect(200);
    await httpAs(app!, verifier)
      .post(`${path()}/${id}/reject`)
      .send({ reviewNote: 'Terminal' })
      .expect(409);
  });

  it('enforces verified village and service-type uniqueness', async () => {
    const first = await insertService(
      VerificationStatus.VERIFIED,
      VillageServiceType.WASTE_COLLECTION,
    );
    const duplicate = await insertService(
      VerificationStatus.PENDING,
      VillageServiceType.WASTE_COLLECTION,
    );
    await httpAs(app!, verifier)
      .post(`${path()}/${duplicate}/verify`)
      .expect(409);
    expect(await readService(first)).toMatchObject({
      status: VerificationStatus.VERIFIED,
    });
  });

  it('allows ADMIN to delete PENDING and REJECTED village services only', async () => {
    const pending = await insertService(
      VerificationStatus.PENDING,
      VillageServiceType.WATER,
    );
    await httpAs(app!, admin).delete(`${path()}/${pending}`).expect(204);
    await request(app!.getHttpServer()).get(`${path()}/${pending}`).expect(404);

    const rejected = await insertService(
      VerificationStatus.REJECTED,
      VillageServiceType.ELECTRICITY,
    );
    await httpAs(app!, admin).delete(`${path()}/${rejected}`).expect(204);
    await request(app!.getHttpServer())
      .get(`${path()}/${rejected}`)
      .expect(404);

    const verified = await insertService(
      VerificationStatus.VERIFIED,
      VillageServiceType.SEWAGE,
    );
    await httpAs(app!, admin).delete(`${path()}/${verified}`).expect(409);
  });

  it('restricts village service deletion to ADMIN and scopes it to the village', async () => {
    const id = await insertService(
      VerificationStatus.PENDING,
      VillageServiceType.INTERNET,
    );
    await request(app!.getHttpServer()).delete(`${path()}/${id}`).expect(401);
    for (const caller of [viewer, editor, verifier]) {
      await httpAs(app!, caller).delete(`${path()}/${id}`).expect(403);
    }
    await httpAs(app!, admin)
      .delete(`${path(fixtureIds.otherVillage)}/${id}`)
      .expect(404);
  });
});
