import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { Role } from '../src/modules/auth/enums/role.enum';
import { CreateEconomicStatisticDto } from '../src/modules/economy/dto/create-economic-statistic.dto';
import { EconomicStatisticPeriodType } from '../src/modules/economy/enums/economic-statistic-period-type.enum';
import { VerificationStatus } from '../src/modules/source/verification/verification-status.enum';
import { callerWithRole, httpAs, TestCaller } from './utils/auth';
import { createTestApp } from './utils/create-test-app';

const fixtureToken = randomUUID();
const fixtureIds = {
  governorate: randomUUID(),
  village: randomUUID(),
  sources: [randomUUID(), randomUUID()] as const,
};

describe('Economic statistics (e2e)', () => {
  let app: INestApplication<App> | undefined;
  let dataSource: DataSource | undefined;
  let editor: TestCaller;
  let verifier: TestCaller;
  let viewer: TestCaller;
  const statisticIds = new Set<string>();
  const statisticsPath = '/api/v1/economic-statistics';

  const db = (): DataSource => {
    if (!dataSource) {
      throw new Error('The test database is not initialized');
    }
    return dataSource;
  };

  const createStatistic = async (
    overrides: Partial<CreateEconomicStatisticDto> = {},
  ) => {
    const response = await httpAs(app!, editor)
      .post(statisticsPath)
      .send({
        villageId: fixtureIds.village,
        sourceId: fixtureIds.sources[0],
        indicator: `E2E statistic ${randomUUID()}`,
        value: '12500.5',
        unit: 'people',
        referenceYear: new Date().getFullYear(),
        periodType: EconomicStatisticPeriodType.QUARTERLY,
        periodNumber: 2,
        description: 'Economic statistic E2E fixture',
        ...overrides,
      });
    const responseId: unknown = response.body.id;
    if (typeof responseId === 'string') {
      statisticIds.add(responseId);
    }
    return response;
  };

  const cleanupStatistics = async (): Promise<void> => {
    const ids = [...statisticIds];
    if (ids.length > 0) {
      await db().query(
        'DELETE FROM economic_statistics WHERE id = ANY($1::uuid[])',
        [ids],
      );
      statisticIds.clear();
    }
  };

  const cleanupFixtures = async (): Promise<void> => {
    if (!dataSource) return;
    await cleanupStatistics();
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
        `E2E-ECONOMY-STAT-${fixtureToken}`,
        `E2E Economy Statistic ${fixtureToken}`,
      ],
    );
    await db().query(
      `INSERT INTO villages (id, name_ar, name_en, governorate_id)
       VALUES ($1, $2, $3, $4)`,
      [
        fixtureIds.village,
        `E2E-ECONOMY-STAT-${fixtureToken}-village`,
        `E2E Economy Statistic Village ${fixtureToken}`,
        fixtureIds.governorate,
      ],
    );
    await db().query(
      `INSERT INTO sources (id, title, type)
       VALUES ($1, $2, 'BOOK'), ($3, $4, 'SURVEY')`,
      [
        fixtureIds.sources[0],
        `E2E Economy Statistic Source One ${fixtureToken}`,
        fixtureIds.sources[1],
        `E2E Economy Statistic Source Two ${fixtureToken}`,
      ],
    );
  }, 30000);

  afterEach(async () => cleanupStatistics());

  afterAll(async () => {
    try {
      await cleanupFixtures();
    } finally {
      await app?.close();
    }
  });

  it('creates PENDING decimal-string records and protects unverified list access', async () => {
    const pending = await createStatistic({
      value: '90071992547409.1234',
    });
    expect(pending.status).toBe(201);
    expect(pending.body).toMatchObject({
      value: '90071992547409.1234',
      status: VerificationStatus.PENDING,
      reviewedAt: null,
      reviewedById: null,
      reviewNote: null,
      villageId: fixtureIds.village,
      sourceId: fixtureIds.sources[0],
    });

    const verified = await createStatistic({
      indicator: `Public statistic ${randomUUID()}`,
    });
    await httpAs(app!, verifier)
      .post(`${statisticsPath}/${verified.body.id}/verify`)
      .send({ reviewNote: 'Confirmed for public list' })
      .expect(200);

    const publicList = await request(app!.getHttpServer())
      .get(statisticsPath)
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
      .get(statisticsPath)
      .query({ villageId: fixtureIds.village, status: 'PENDING' })
      .expect(401);
    await httpAs(app!, viewer)
      .get(statisticsPath)
      .query({ villageId: fixtureIds.village, status: 'PENDING' })
      .expect(403);
    const authorizedPending = await httpAs(app!, editor)
      .get(statisticsPath)
      .query({ villageId: fixtureIds.village, status: 'PENDING' })
      .expect(200);
    expect(
      authorizedPending.body.data.map((record: { id: string }) => record.id),
    ).toContain(pending.body.id);
  });

  it('returns the same fixed-scale decimal on creation and subsequent read', async () => {
    const created = await createStatistic({ value: '12500.5' });
    expect(created.status).toBe(201);

    const read = await httpAs(app!, editor)
      .get(`${statisticsPath}/${created.body.id}`)
      .expect(200);

    expect(created.body.value).toBe('12500.5000');
    expect(read.body.value).toBe(created.body.value);
  });

  it('verifies and rejects statistics with review metadata and blocks terminal transitions', async () => {
    const pending = await createStatistic();
    const verified = await httpAs(app!, verifier)
      .post(`${statisticsPath}/${pending.body.id}/verify`)
      .send({ reviewNote: 'Data source confirmed' })
      .expect(200);
    expect(verified.body).toMatchObject({
      status: VerificationStatus.VERIFIED,
      reviewedById: verifier.userId,
      reviewNote: 'Data source confirmed',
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
       FROM economic_statistics WHERE id = $1`,
      [pending.body.id],
    );
    expect(verifiedRows[0]).toMatchObject({
      status: VerificationStatus.VERIFIED,
      reviewed_by_id: verifier.userId,
      review_note: 'Data source confirmed',
    });
    expect(verifiedRows[0].reviewed_at).toBeInstanceOf(Date);

    const rejectedPending = await createStatistic();
    const rejected = await httpAs(app!, verifier)
      .post(`${statisticsPath}/${rejectedPending.body.id}/reject`)
      .send({ reviewNote: 'Data could not be confirmed' })
      .expect(200);
    expect(rejected.body).toMatchObject({
      status: VerificationStatus.REJECTED,
      reviewedById: verifier.userId,
      reviewNote: 'Data could not be confirmed',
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
       FROM economic_statistics WHERE id = $1`,
      [rejectedPending.body.id],
    );
    expect(rejectedRows[0]).toMatchObject({
      status: VerificationStatus.REJECTED,
      reviewed_by_id: verifier.userId,
      review_note: 'Data could not be confirmed',
    });
    await httpAs(app!, verifier)
      .post(`${statisticsPath}/${rejectedPending.body.id}/verify`)
      .send({})
      .expect(409);
  });

  it('rejects a second verified statistic with the same logical identity', async () => {
    const identity = `E2E population ${randomUUID()}`;
    const first = await createStatistic({ indicator: identity });
    const second = await createStatistic({ indicator: identity });

    await httpAs(app!, verifier)
      .post(`${statisticsPath}/${first.body.id}/verify`)
      .send({})
      .expect(200);
    await httpAs(app!, verifier)
      .post(`${statisticsPath}/${second.body.id}/verify`)
      .send({})
      .expect(409);

    const stillPending = await httpAs(app!, editor)
      .get(`${statisticsPath}/${second.body.id}`)
      .expect(200);
    expect(stillPending.body.status).toBe(VerificationStatus.PENDING);
  });

  it('accepts annual, quarterly, and monthly periods and rejects invalid create/update combinations', async () => {
    const validPeriods: Array<{
      periodType: EconomicStatisticPeriodType;
      periodNumber: number | null;
    }> = [
      { periodType: EconomicStatisticPeriodType.ANNUAL, periodNumber: null },
      { periodType: EconomicStatisticPeriodType.QUARTERLY, periodNumber: 4 },
      { periodType: EconomicStatisticPeriodType.MONTHLY, periodNumber: 12 },
    ];
    for (const [index, period] of validPeriods.entries()) {
      const created = await createStatistic({
        indicator: `Valid period ${index} ${randomUUID()}`,
        ...period,
      });
      expect(created.status).toBe(201);
      expect(created.body).toMatchObject(period);
    }

    const basePayload = {
      villageId: fixtureIds.village,
      sourceId: fixtureIds.sources[0],
      indicator: `Invalid period ${randomUUID()}`,
      value: '12500.5',
      unit: 'people',
      referenceYear: new Date().getFullYear(),
    };
    await httpAs(app!, editor)
      .post(statisticsPath)
      .send({
        ...basePayload,
        periodType: EconomicStatisticPeriodType.ANNUAL,
        periodNumber: 1,
      })
      .expect(400);
    await httpAs(app!, editor)
      .post(statisticsPath)
      .send({
        ...basePayload,
        indicator: `Invalid quarter ${randomUUID()}`,
        periodType: EconomicStatisticPeriodType.QUARTERLY,
        periodNumber: 5,
      })
      .expect(400);
    await httpAs(app!, editor)
      .post(statisticsPath)
      .send({
        ...basePayload,
        indicator: `Invalid month ${randomUUID()}`,
        periodType: EconomicStatisticPeriodType.MONTHLY,
        periodNumber: 13,
      })
      .expect(400);

    const annual = await createStatistic({
      indicator: `Annual update ${randomUUID()}`,
      periodType: EconomicStatisticPeriodType.ANNUAL,
      periodNumber: null,
    });
    await httpAs(app!, editor)
      .patch(`${statisticsPath}/${annual.body.id}`)
      .send({ periodNumber: 1 })
      .expect(400);

    const quarterly = await createStatistic({
      indicator: `Quarter update ${randomUUID()}`,
    });
    await httpAs(app!, editor)
      .patch(`${statisticsPath}/${quarterly.body.id}`)
      .send({ periodNumber: 5 })
      .expect(400);
  });

  it('rejects future years and returns 422 for unknown body references', async () => {
    const futureYear = new Date().getFullYear() + 1;
    const futureYearResponse = await createStatistic({
      referenceYear: futureYear,
    });
    expect(futureYearResponse.status).toBe(400);
    expect(futureYearResponse.body.error.details).toContainEqual(
      expect.objectContaining({ field: 'referenceYear' }),
    );

    const pending = await createStatistic();
    const futureYearUpdate = await httpAs(app!, editor)
      .patch(`${statisticsPath}/${pending.body.id}`)
      .send({ referenceYear: futureYear });
    expect(futureYearUpdate.status).toBe(400);
    expect(futureYearUpdate.body.error.details).toContainEqual({
      field: 'referenceYear',
      messages: ['referenceYear cannot be in the future'],
    });

    const unknownVillage = await createStatistic({ villageId: randomUUID() });
    expect(unknownVillage.status).toBe(422);
    const unknownSource = await createStatistic({ sourceId: randomUUID() });
    expect(unknownSource.status).toBe(422);

    const pendingForReferences = await createStatistic();
    await httpAs(app!, editor)
      .patch(`${statisticsPath}/${pendingForReferences.body.id}`)
      .send({ villageId: randomUUID() })
      .expect(422);
    await httpAs(app!, editor)
      .patch(`${statisticsPath}/${pendingForReferences.body.id}`)
      .send({ sourceId: randomUUID() })
      .expect(422);
  });

  it('preserves malformed and nonexistent statistic path ID responses', async () => {
    await request(app!.getHttpServer())
      .get(`${statisticsPath}/not-a-uuid`)
      .expect(400);
    await request(app!.getHttpServer())
      .get(`${statisticsPath}/${randomUUID()}`)
      .expect(404);
    await httpAs(app!, editor)
      .patch(`${statisticsPath}/not-a-uuid`)
      .send({ unit: 'workers' })
      .expect(400);
    await httpAs(app!, editor)
      .patch(`${statisticsPath}/${randomUUID()}`)
      .send({ unit: 'workers' })
      .expect(404);
  });
});
