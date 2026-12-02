import { HTTP_CODE_METADATA } from '@nestjs/common/constants';
import { HttpStatus } from '@nestjs/common';
import { EconomicActivityController } from './economic-activity.controller';
import { CreateEconomicActivityDto } from './dto/create-economic-activity.dto';
import { EconomicActivityQueryDto } from './dto/economic-activity-query.dto';
import { RejectEconomicActivityDto } from './dto/reject-economic-activity.dto';
import { UpdateEconomicActivityDto } from './dto/update-economic-activity.dto';
import { VerifyEconomicActivityDto } from './dto/verify-economic-activity.dto';
import { EconomicActivityService } from './economic-activity.service';
import { AuthenticatedUser, Role } from '../auth';

const ACTIVITY_ID = '00000000-0000-4000-8000-000000000001';
const REVIEWER_ID = '00000000-0000-4000-8000-000000000002';

function getHandler(name: 'remove' | 'verify' | 'reject'): object {
  const handler: unknown = Object.getOwnPropertyDescriptor(
    EconomicActivityController.prototype,
    name,
  )?.value;
  if (typeof handler !== 'function') {
    throw new Error(`Missing controller handler: ${name}`);
  }
  return handler;
}

describe('EconomicActivityController', () => {
  let service: {
    list: jest.Mock;
    findOne: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    remove: jest.Mock;
    verify: jest.Mock;
    reject: jest.Mock;
  };
  let controller: EconomicActivityController;

  beforeEach(() => {
    jest.clearAllMocks();
    service = {
      list: jest.fn(),
      findOne: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      remove: jest.fn(),
      verify: jest.fn(),
      reject: jest.fn(),
    };
    controller = new EconomicActivityController(
      service as unknown as EconomicActivityService,
    );
  });

  it('forwards list query and authenticated user', async () => {
    const query = Object.assign(new EconomicActivityQueryDto(), {
      villageId: ACTIVITY_ID,
    });
    const user: AuthenticatedUser = {
      id: REVIEWER_ID,
      email: 'reviewer@example.com',
      role: Role.EDITOR,
    };
    const result = {
      data: [],
      meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
    };
    service.list.mockResolvedValue(result);

    await expect(controller.list(query, user)).resolves.toBe(result);
    expect(service.list).toHaveBeenCalledWith(query, user);
  });

  it('forwards findOne ID and authenticated user', async () => {
    const user: AuthenticatedUser = {
      id: REVIEWER_ID,
      email: 'reviewer@example.com',
      role: Role.VERIFIER,
    };
    const result = { id: ACTIVITY_ID };
    service.findOne.mockResolvedValue(result);

    await expect(controller.findOne(ACTIVITY_ID, user)).resolves.toBe(result);
    expect(service.findOne).toHaveBeenCalledWith(ACTIVITY_ID, user);
  });

  it('forwards the create DTO', async () => {
    const dto = Object.assign(new CreateEconomicActivityDto(), {
      name: 'Olive farming',
    });
    const result = { id: ACTIVITY_ID };
    service.create.mockResolvedValue(result);

    await expect(controller.create(dto)).resolves.toBe(result);
    expect(service.create).toHaveBeenCalledWith(dto);
  });

  it('forwards update ID and DTO', async () => {
    const dto = Object.assign(new UpdateEconomicActivityDto(), {
      name: 'Updated activity',
    });
    const result = { id: ACTIVITY_ID };
    service.update.mockResolvedValue(result);

    await expect(controller.update(ACTIVITY_ID, dto)).resolves.toBe(result);
    expect(service.update).toHaveBeenCalledWith(ACTIVITY_ID, dto);
  });

  it('forwards remove ID and returns the service result', async () => {
    service.remove.mockResolvedValue(undefined);

    await expect(controller.remove(ACTIVITY_ID)).resolves.toBeUndefined();
    expect(service.remove).toHaveBeenCalledWith(ACTIVITY_ID);
  });

  it('forwards verification DTO and derives reviewer identity from the user', async () => {
    const dto = Object.assign(new VerifyEconomicActivityDto(), {
      reviewNote: 'Approved',
    });
    const user: AuthenticatedUser = {
      id: REVIEWER_ID,
      email: 'reviewer@example.com',
      role: Role.VERIFIER,
    };
    const result = { id: ACTIVITY_ID };
    service.verify.mockResolvedValue(result);

    await expect(controller.verify(ACTIVITY_ID, dto, user)).resolves.toBe(
      result,
    );
    expect(service.verify).toHaveBeenCalledWith(ACTIVITY_ID, dto, {
      reviewerId: REVIEWER_ID,
    });
  });

  it('forwards rejection DTO and derives reviewer identity from the user', async () => {
    const dto = Object.assign(new RejectEconomicActivityDto(), {
      reviewNote: 'Incorrect category',
    });
    const user: AuthenticatedUser = {
      id: REVIEWER_ID,
      email: 'reviewer@example.com',
      role: Role.ADMIN,
    };
    const result = { id: ACTIVITY_ID };
    service.reject.mockResolvedValue(result);

    await expect(controller.reject(ACTIVITY_ID, dto, user)).resolves.toBe(
      result,
    );
    expect(service.reject).toHaveBeenCalledWith(ACTIVITY_ID, dto, {
      reviewerId: REVIEWER_ID,
    });
  });

  it('uses the documented no-content and OK response codes', () => {
    expect(Reflect.getMetadata(HTTP_CODE_METADATA, getHandler('remove'))).toBe(
      HttpStatus.NO_CONTENT,
    );
    expect(Reflect.getMetadata(HTTP_CODE_METADATA, getHandler('verify'))).toBe(
      HttpStatus.OK,
    );
    expect(Reflect.getMetadata(HTTP_CODE_METADATA, getHandler('reject'))).toBe(
      HttpStatus.OK,
    );
  });
});
