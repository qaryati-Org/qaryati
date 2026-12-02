import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { Role } from '../src/modules/auth/enums/role.enum';
import { CreateEconomicActivityDto } from '../src/modules/economy/dto/create-economic-activity.dto';
import { EconomicActivityCategory } from '../src/modules/economy/enums/economic-activity-category.enum';
import { VerificationStatus } from '../src/modules/source/verification/verification-status.enum';
import { callerWithRole, httpAs, TestCaller } from './utils/auth';
import { createTestApp } from './utils/create-test-app';

const fixtureToken = randomUUID();
const fixtureIds = {
  governorate: randomUUID(),
  village: randomUUID(),
  sources: [randomUUID(), randomUUID()] as const,
};

describe('Economic activities (e2e)', () => {
  let app: INestApplication<App> | undefined;
  let dataSource: DataSource | undefined;
  let editor: TestCaller;
  let verifier: TestCaller;
  let viewer: TestCaller;
  const activityIds = new Set<string>();
  const activitiesPath = '/api/v1/economic-activities';

  const db = (): DataSource => {
    if (!dataSource) {
      throw new Error('The test database is not initialized');
    }
    return dataSource;
  };

  const createActivity = async (
    overrides: Partial<CreateEconomicActivityDto> = {},
  ) => {
    const response = await httpAs(app!, editor)
      .post(activitiesPath)
      .send({
        villageId: fixtureIds.village,
        sourceId: fixtureIds.sources[0],
        name: `E2E activity ${randomUUID()}`,
        category: EconomicActivityCategory.AGRICULTURE,
        description: 'Economic activity E2E fixture',
        ...overrides,
      });
    const responseId: unknown = response.body.id;
    if (typeof responseId === 'string') {
      activityIds.add(responseId);
    }
    return response;
  };

  const cleanupActivities = async (): Promise<void> => {
    const ids = [...activityIds];
    if (ids.length > 0) {
      await db().query(
        'DELETE FROM economic_activities WHERE id = ANY($1::uuid[])',
        [ids],
      );
      activityIds.clear();
    }
  };

  const cleanupFixtures = async (): Promise<void> => {
    if (!dataSource) return;
    await cleanupActivities();
    await db().query('DELETE FROM villages WHERE id = $1', [
      fixtureIds.village,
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
    dataSource = app.get(DataSource);
    editor = await callerWithRole(app, Role.EDITOR);
    verifier = await callerWithRole(app, Role.VERIFIER);
    viewer = await callerWithRole(app, Role.VIEWER);

    await db().query(
      `INSERT INTO governorates (id, name_ar, name_en)
       VALUES ($1, $2, $3)`,
      [
        fixtureIds.governorate,
        `E2E-ECONOMY-${fixtureToken}`,
        `E2E Economy ${fixtureToken}`,
      ],
    );
    await db().query(
      `INSERT INTO villages (id, name_ar, name_en, governorate_id)
       VALUES ($1, $2, $3, $4)`,
      [
        fixtureIds.village,
        `E2E-ECONOMY-${fixtureToken}-village`,
        `E2E Economy Village ${fixtureToken}`,
        fixtureIds.governorate,
      ],
    );
    await db().query(
      `INSERT INTO sources (id, title, type)
       VALUES ($1, $2, 'BOOK'), ($3, $4, 'SURVEY')`,
      [
        fixtureIds.sources[0],
        `E2E Economy Source One ${fixtureToken}`,
        fixtureIds.sources[1],
        `E2E Economy Source Two ${fixtureToken}`,
      ],
    );
  }, 30000);

  afterEach(async () => cleanupActivities());

  afterAll(async () => {
    try {
      await cleanupFixtures();
    } finally {
      await app?.close();
    }
  });

  it('creates PENDING records and protects unverified list access', async () => {
    const pending = await createActivity();
    expect(pending.status).toBe(201);
    expect(pending.body).toMatchObject({
      status: VerificationStatus.PENDING,
      reviewedAt: null,
      reviewedById: null,
      reviewNote: null,
      villageId: fixtureIds.village,
      sourceId: fixtureIds.sources[0],
    });

    const verified = await createActivity();
    const verifiedResponse = await httpAs(app!, verifier)
      .post(`${activitiesPath}/${verified.body.id}/verify`)
      .send({ reviewNote: 'Confirmed for public list' })
      .expect(200);
    expect(verifiedResponse.body.status).toBe(VerificationStatus.VERIFIED);

    const publicList = await request(app!.getHttpServer())
      .get(activitiesPath)
      .query({ villageId: fixtureIds.village })
      .expect(200);
    expect(
      publicList.body.data.map((record: { id: string }) => record.id),
    ).toContain(verified.body.id);
    expect(
      publicList.body.data.map((record: { id: string }) => record.id),
    ).not.toContain(pending.body.id);
    expect(
      publicList.body.data.every(
        (record: { status: VerificationStatus }) =>
          record.status === VerificationStatus.VERIFIED,
      ),
    ).toBe(true);

    await request(app!.getHttpServer())
      .get(activitiesPath)
      .query({ villageId: fixtureIds.village, status: 'PENDING' })
      .expect(401);
    await httpAs(app!, viewer)
      .get(activitiesPath)
      .query({ villageId: fixtureIds.village, status: 'PENDING' })
      .expect(403);
    const authorizedPending = await httpAs(app!, editor)
      .get(activitiesPath)
      .query({ villageId: fixtureIds.village, status: 'PENDING' })
      .expect(200);
    expect(
      authorizedPending.body.data.map((record: { id: string }) => record.id),
    ).toContain(pending.body.id);
  });

  it('verifies and rejects activities with review metadata and blocks terminal transitions', async () => {
    const pending = await createActivity();
    const verified = await httpAs(app!, verifier)
      .post(`${activitiesPath}/${pending.body.id}/verify`)
      .send({ reviewNote: 'Evidence confirmed' })
      .expect(200);
    expect(verified.body).toMatchObject({
      status: VerificationStatus.VERIFIED,
      reviewedById: verifier.userId,
      reviewNote: 'Evidence confirmed',
    });
    expect(verified.body.reviewedAt).toEqual(expect.any(String));
    const verifiedRows = await db().query<
      Array<{
        status: VerificationStatus;
        reviewed_at: Date;
        reviewed_by_id: string;
        review_note: string;
      }>
    >(
      `SELECT status, reviewed_at, reviewed_by_id, review_note
       FROM economic_activities WHERE id = $1`,
      [pending.body.id],
    );
    expect(verifiedRows[0]).toMatchObject({
      status: VerificationStatus.VERIFIED,
      reviewed_by_id: verifier.userId,
      review_note: 'Evidence confirmed',
    });
    expect(verifiedRows[0].reviewed_at).toBeInstanceOf(Date);

    const rejectedPending = await createActivity();
    const rejected = await httpAs(app!, verifier)
      .post(`${activitiesPath}/${rejectedPending.body.id}/reject`)
      .send({ reviewNote: 'Evidence was insufficient' })
      .expect(200);
    expect(rejected.body).toMatchObject({
      status: VerificationStatus.REJECTED,
      reviewedById: verifier.userId,
      reviewNote: 'Evidence was insufficient',
    });
    expect(rejected.body.reviewedAt).toEqual(expect.any(String));
    const rejectedRows = await db().query<
      Array<{
        status: VerificationStatus;
        reviewed_by_id: string;
        review_note: string;
      }>
    >(
      `SELECT status, reviewed_by_id, review_note
       FROM economic_activities WHERE id = $1`,
      [rejectedPending.body.id],
    );
    expect(rejectedRows[0]).toMatchObject({
      status: VerificationStatus.REJECTED,
      reviewed_by_id: verifier.userId,
      review_note: 'Evidence was insufficient',
    });
    await httpAs(app!, verifier)
      .post(`${activitiesPath}/${rejectedPending.body.id}/verify`)
      .send({})
      .expect(409);
  });

  it('rejects a second verified activity with the same normalized identity', async () => {
    const identity = `E2E Olive Activity ${randomUUID()}`;
    const first = await createActivity({ name: identity });
    const second = await createActivity({
      name: `  ${identity.toLowerCase()}  `,
    });

    await httpAs(app!, verifier)
      .post(`${activitiesPath}/${first.body.id}/verify`)
      .send({})
      .expect(200);
    await httpAs(app!, verifier)
      .post(`${activitiesPath}/${second.body.id}/verify`)
      .send({})
      .expect(409);

    const stillPending = await httpAs(app!, editor)
      .get(`${activitiesPath}/${second.body.id}`)
      .expect(200);
    expect(stillPending.body.status).toBe(VerificationStatus.PENDING);
  });

  it('returns 422 for unknown body references and preserves path ID errors', async () => {
    await createActivity({ villageId: randomUUID() }).then((response) =>
      expect(response.status).toBe(422),
    );
    await createActivity({ sourceId: randomUUID() }).then((response) =>
      expect(response.status).toBe(422),
    );

    const pending = await createActivity();
    await httpAs(app!, editor)
      .patch(`${activitiesPath}/${pending.body.id}`)
      .send({ villageId: randomUUID() })
      .expect(422);
    await httpAs(app!, editor)
      .patch(`${activitiesPath}/${pending.body.id}`)
      .send({ sourceId: randomUUID() })
      .expect(422);

    await request(app!.getHttpServer())
      .get(`${activitiesPath}/not-a-uuid`)
      .expect(400);
    await request(app!.getHttpServer())
      .get(`${activitiesPath}/${randomUUID()}`)
      .expect(404);
    await httpAs(app!, editor)
      .patch(`${activitiesPath}/not-a-uuid`)
      .send({ name: 'Invalid path ID' })
      .expect(400);
    await httpAs(app!, editor)
      .patch(`${activitiesPath}/${randomUUID()}`)
      .send({ name: 'Missing resource' })
      .expect(404);
  });
});
