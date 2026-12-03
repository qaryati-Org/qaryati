import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import {
  AUTH_TESTING_IMPORTS,
  AUTH_TESTING_PROVIDERS,
  bearerFor,
  TEST_CALLER_ID,
} from '../../../../test/utils/unit-auth';
import { Role } from '../../auth';
import { VerificationStatus } from '../../source';
import { setupApp } from '../../../setup-app';
import { VillageServicesController } from './village-services.controller';
import { VillageServicesService } from './village-services.service';

const VILLAGE_ID = '00000000-0000-4000-8000-000000000001';
const SERVICE_ID = '00000000-0000-4000-8000-000000000002';
const SOURCE_ID = '00000000-0000-4000-8000-000000000003';
const BASE_PATH = `/api/v1/villages/${VILLAGE_ID}/services`;

describe('VillageServicesController with role enforcement', () => {
  let app: INestApplication<App>;
  let service: {
    list: jest.Mock;
    findOne: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    remove: jest.Mock;
    verify: jest.Mock;
    reject: jest.Mock;
  };

  beforeEach(async () => {
    const response = {
      id: SERVICE_ID,
      villageId: VILLAGE_ID,
      sourceId: SOURCE_ID,
      serviceType: 'WATER',
      availability: 'AVAILABLE',
      status: VerificationStatus.PENDING,
    };
    service = {
      list: jest.fn().mockResolvedValue({
        data: [],
        meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
      }),
      findOne: jest.fn().mockResolvedValue({
        ...response,
        status: VerificationStatus.VERIFIED,
      }),
      create: jest.fn().mockResolvedValue(response),
      update: jest.fn().mockResolvedValue(response),
      remove: jest.fn().mockResolvedValue(undefined),
      verify: jest.fn().mockResolvedValue(response),
      reject: jest.fn().mockResolvedValue(response),
    };
    const moduleRef = await Test.createTestingModule({
      imports: [...AUTH_TESTING_IMPORTS],
      controllers: [VillageServicesController],
      providers: [
        { provide: VillageServicesService, useValue: service },
        ...AUTH_TESTING_PROVIDERS,
      ],
    }).compile();
    app = moduleRef.createNestApplication<INestApplication<App>>();
    setupApp(app);
    await app.init();
  });

  afterEach(async () => app.close());

  it('allows anonymous list and findOne and forwards service query parameters', async () => {
    await request(app.getHttpServer())
      .get(
        `${BASE_PATH}?serviceType=WATER&availability=AVAILABLE&page=2&limit=5&sort=createdAt&order=desc`,
      )
      .expect(200);
    await request(app.getHttpServer())
      .get(`${BASE_PATH}/${SERVICE_ID}`)
      .expect(200);

    expect(service.list).toHaveBeenCalledWith(
      VILLAGE_ID,
      expect.objectContaining({
        serviceType: 'WATER',
        availability: 'AVAILABLE',
        page: 2,
        limit: 5,
        sort: 'createdAt',
        order: 'desc',
      }),
      undefined,
    );
    expect(service.findOne).toHaveBeenCalledWith(
      VILLAGE_ID,
      SERVICE_ID,
      undefined,
    );
  });

  it('passes an authenticated user to list and findOne', async () => {
    await request(app.getHttpServer())
      .get(`${BASE_PATH}?status=PENDING`)
      .set('Authorization', bearerFor(Role.EDITOR))
      .expect(200);
    await request(app.getHttpServer())
      .get(`${BASE_PATH}/${SERVICE_ID}`)
      .set('Authorization', bearerFor(Role.VERIFIER))
      .expect(200);

    expect(service.list).toHaveBeenCalledWith(
      VILLAGE_ID,
      expect.objectContaining({ status: VerificationStatus.PENDING }),
      expect.objectContaining({ role: Role.EDITOR }),
    );
    expect(service.findOne).toHaveBeenCalledWith(
      VILLAGE_ID,
      SERVICE_ID,
      expect.objectContaining({ role: Role.VERIFIER }),
    );
  });

  it('rejects invalid query values and UUID route parameters', async () => {
    await request(app.getHttpServer())
      .get(`${BASE_PATH}?serviceType=UNKNOWN`)
      .expect(400);
    await request(app.getHttpServer())
      .get('/api/v1/villages/not-a-uuid/services')
      .expect(400);
    await request(app.getHttpServer())
      .get(`${BASE_PATH}/not-a-uuid`)
      .expect(400);
    expect(service.list).not.toHaveBeenCalled();
    expect(service.findOne).not.toHaveBeenCalled();
  });

  it('requires roles for create and update', async () => {
    await request(app.getHttpServer())
      .post(BASE_PATH)
      .send(validCreateBody())
      .expect(401);
    await request(app.getHttpServer())
      .post(BASE_PATH)
      .set('Authorization', bearerFor(Role.VIEWER))
      .send(validCreateBody())
      .expect(403);

    await request(app.getHttpServer())
      .patch(`${BASE_PATH}/${SERVICE_ID}`)
      .send({ availability: 'PARTIAL' })
      .expect(401);
    await request(app.getHttpServer())
      .patch(`${BASE_PATH}/${SERVICE_ID}`)
      .set('Authorization', bearerFor(Role.VIEWER))
      .send({ availability: 'PARTIAL' })
      .expect(403);

    for (const role of [Role.EDITOR, Role.ADMIN]) {
      await request(app.getHttpServer())
        .post(BASE_PATH)
        .set('Authorization', bearerFor(role))
        .send(validCreateBody())
        .expect(201);
      await request(app.getHttpServer())
        .patch(`${BASE_PATH}/${SERVICE_ID}`)
        .set('Authorization', bearerFor(role))
        .send({ availability: 'PARTIAL' })
        .expect(200);
    }
  });

  it('rejects invalid DTO and unknown create/update properties', async () => {
    await request(app.getHttpServer())
      .post(BASE_PATH)
      .set('Authorization', bearerFor(Role.ADMIN))
      .send({
        sourceId: SOURCE_ID,
        serviceType: 'UNKNOWN',
        availability: 'AVAILABLE',
        coverage: ' ',
      })
      .expect(400);
    await request(app.getHttpServer())
      .patch(`${BASE_PATH}/${SERVICE_ID}`)
      .set('Authorization', bearerFor(Role.ADMIN))
      .send({ sourceId: SOURCE_ID, unknown: true })
      .expect(400);
  });

  it('allows only ADMIN to delete and delegates the route IDs', async () => {
    const path = `${BASE_PATH}/${SERVICE_ID}`;

    await request(app.getHttpServer()).delete(path).expect(401);
    for (const role of [Role.VIEWER, Role.EDITOR, Role.VERIFIER]) {
      await request(app.getHttpServer())
        .delete(path)
        .set('Authorization', bearerFor(role))
        .expect(403);
    }
    await request(app.getHttpServer())
      .delete(path)
      .set('Authorization', bearerFor(Role.ADMIN))
      .expect(204);

    expect(service.remove).toHaveBeenCalledWith(VILLAGE_ID, SERVICE_ID);
  });

  it('rejects invalid UUIDs for delete', async () => {
    await request(app.getHttpServer())
      .delete('/api/v1/villages/not-a-uuid/services/not-a-uuid')
      .set('Authorization', bearerFor(Role.ADMIN))
      .expect(400);
    expect(service.remove).not.toHaveBeenCalled();
  });

  describe.each(['verify', 'reject'] as const)('POST :id/%s', (action) => {
    const path = `${BASE_PATH}/${SERVICE_ID}/${action}`;
    const body =
      action === 'verify'
        ? { reviewNote: 'Evidence confirmed' }
        : { reviewNote: 'Evidence could not be confirmed' };

    it('requires a valid bearer token', async () => {
      await request(app.getHttpServer())
        .post(path)
        .set('x-user-id', SERVICE_ID)
        .set('x-role', 'ADMIN')
        .send(body)
        .expect(401);
      expect(service[action]).not.toHaveBeenCalled();
    });

    it.each([Role.VIEWER, Role.EDITOR])('rejects %s', async (role) => {
      await request(app.getHttpServer())
        .post(path)
        .set('Authorization', bearerFor(role))
        .send(body)
        .expect(403);
    });

    it.each([Role.VERIFIER, Role.ADMIN])(
      'uses the %s caller as reviewer',
      async (role) => {
        await request(app.getHttpServer())
          .post(path)
          .set('Authorization', bearerFor(role))
          .send(body)
          .expect(200);
        expect(service[action]).toHaveBeenCalledWith(
          VILLAGE_ID,
          SERVICE_ID,
          { reviewerId: TEST_CALLER_ID },
          expect.objectContaining(body),
        );
      },
    );

    it('rejects reviewer fields in the request body', async () => {
      await request(app.getHttpServer())
        .post(path)
        .set('Authorization', bearerFor(Role.VERIFIER))
        .send({
          ...body,
          reviewerId: SERVICE_ID,
          reviewedById: SERVICE_ID,
        })
        .expect(400);
      expect(service[action]).not.toHaveBeenCalled();
    });
  });

  function validCreateBody() {
    return {
      sourceId: SOURCE_ID,
      serviceType: 'WATER',
      availability: 'AVAILABLE',
      coverage: 'Central area',
      quality: 'Good',
      description: 'Municipal network',
    };
  }
});
