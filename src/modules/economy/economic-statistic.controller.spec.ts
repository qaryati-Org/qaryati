import { HttpStatus } from '@nestjs/common';
import { HTTP_CODE_METADATA } from '@nestjs/common/constants';
import { AuthenticatedUser, Role } from '../auth';
import { CreateEconomicStatisticDto } from './dto/create-economic-statistic.dto';
import { EconomicStatisticQueryDto } from './dto/economic-statistic-query.dto';
import { RejectEconomicStatisticDto } from './dto/reject-economic-statistic.dto';
import { UpdateEconomicStatisticDto } from './dto/update-economic-statistic.dto';
import { VerifyEconomicStatisticDto } from './dto/verify-economic-statistic.dto';
import { EconomicStatisticController } from './economic-statistic.controller';
import { EconomicStatisticService } from './economic-statistic.service';

const STATISTIC_ID = '00000000-0000-4000-8000-000000000001';
const REVIEWER_ID = '00000000-0000-4000-8000-000000000002';

function getHandler(name: 'remove' | 'verify' | 'reject'): object {
  const handler: unknown = Object.getOwnPropertyDescriptor(
    EconomicStatisticController.prototype,
    name,
  )?.value;
  if (typeof handler !== 'function') {
    throw new Error(`Missing controller handler: ${name}`);
  }
  return handler;
}

describe('EconomicStatisticController', () => {
  let service: {
    list: jest.Mock;
    findOne: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    remove: jest.Mock;
    verify: jest.Mock;
    reject: jest.Mock;
  };
  let controller: EconomicStatisticController;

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
    controller = new EconomicStatisticController(
      service as unknown as EconomicStatisticService,
    );
  });

  it('forwards list query and authenticated user', async () => {
    const query = Object.assign(new EconomicStatisticQueryDto(), {
      referenceYear: 2025,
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
    const result = { id: STATISTIC_ID };
    service.findOne.mockResolvedValue(result);

    await expect(controller.findOne(STATISTIC_ID, user)).resolves.toBe(result);
    expect(service.findOne).toHaveBeenCalledWith(STATISTIC_ID, user);
  });

  it('forwards the create DTO', async () => {
    const dto = Object.assign(new CreateEconomicStatisticDto(), {
      value: '90071992547409.1234',
    });
    const result = { id: STATISTIC_ID };
    service.create.mockResolvedValue(result);

    await expect(controller.create(dto)).resolves.toBe(result);
    expect(service.create).toHaveBeenCalledWith(dto);
  });

  it('forwards update ID and DTO', async () => {
    const dto = Object.assign(new UpdateEconomicStatisticDto(), {
      value: '0.0100',
    });
    const result = { id: STATISTIC_ID };
    service.update.mockResolvedValue(result);

    await expect(controller.update(STATISTIC_ID, dto)).resolves.toBe(result);
    expect(service.update).toHaveBeenCalledWith(STATISTIC_ID, dto);
  });

  it('forwards remove ID and returns the service result', async () => {
    service.remove.mockResolvedValue(undefined);

    await expect(controller.remove(STATISTIC_ID)).resolves.toBeUndefined();
    expect(service.remove).toHaveBeenCalledWith(STATISTIC_ID);
  });

  it('forwards verification DTO and derives reviewer identity from the user', async () => {
    const dto = Object.assign(new VerifyEconomicStatisticDto(), {
      reviewNote: 'Approved',
    });
    const user: AuthenticatedUser = {
      id: REVIEWER_ID,
      email: 'reviewer@example.com',
      role: Role.VERIFIER,
    };
    const result = { id: STATISTIC_ID };
    service.verify.mockResolvedValue(result);

    await expect(controller.verify(STATISTIC_ID, dto, user)).resolves.toBe(
      result,
    );
    expect(service.verify).toHaveBeenCalledWith(STATISTIC_ID, dto, {
      reviewerId: REVIEWER_ID,
    });
  });

  it('forwards rejection DTO and derives reviewer identity from the user', async () => {
    const dto = Object.assign(new RejectEconomicStatisticDto(), {
      reviewNote: 'Data is incomplete',
    });
    const user: AuthenticatedUser = {
      id: REVIEWER_ID,
      email: 'reviewer@example.com',
      role: Role.ADMIN,
    };
    const result = { id: STATISTIC_ID };
    service.reject.mockResolvedValue(result);

    await expect(controller.reject(STATISTIC_ID, dto, user)).resolves.toBe(
      result,
    );
    expect(service.reject).toHaveBeenCalledWith(STATISTIC_ID, dto, {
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
