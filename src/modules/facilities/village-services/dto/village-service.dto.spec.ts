import { plainToInstance } from 'class-transformer';
import { validate, ValidationError } from 'class-validator';
import { ServiceAvailability } from '../enums/service-availability.enum';
import { VillageServiceType } from '../enums/village-service-type.enum';
import { CreateVillageServiceDto } from './create-village-service.dto';
import { QueryVillageServicesDto } from './query-village-services.dto';
import { RejectVillageServiceDto } from './reject-village-service.dto';
import { UpdateVillageServiceDto } from './update-village-service.dto';
import { VerifyVillageServiceDto } from './verify-village-service.dto';

const SOURCE_ID = '00000000-0000-4000-8000-000000000001';

async function validateDto<T extends object>(
  dto: new () => T,
  input: Record<string, unknown>,
): Promise<ValidationError[]> {
  return validate(plainToInstance(dto, input), {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
}

const properties = (errors: ValidationError[]) =>
  errors.map((error) => error.property);

describe('Village Service DTO validation', () => {
  const validInput = {
    sourceId: SOURCE_ID,
    serviceType: VillageServiceType.WATER,
    availability: ServiceAvailability.AVAILABLE,
  };

  describe('CreateVillageServiceDto', () => {
    it('requires sourceId, serviceType, and availability', async () => {
      const errors = await validateDto(CreateVillageServiceDto, {});
      expect(properties(errors)).toEqual(
        expect.arrayContaining(['sourceId', 'serviceType', 'availability']),
      );
    });

    it('accepts valid values and omitted or nullable text fields', async () => {
      await expect(
        validateDto(CreateVillageServiceDto, validInput),
      ).resolves.toHaveLength(0);
      await expect(
        validateDto(CreateVillageServiceDto, {
          ...validInput,
          coverage: null,
          quality: null,
          description: null,
        }),
      ).resolves.toHaveLength(0);
    });

    it('rejects invalid UUIDs and enum values', async () => {
      const errors = await validateDto(CreateVillageServiceDto, {
        ...validInput,
        sourceId: 'invalid',
        serviceType: 'INVALID',
        availability: 'INVALID',
      });
      expect(properties(errors)).toEqual(
        expect.arrayContaining(['sourceId', 'serviceType', 'availability']),
      );
    });

    it.each([
      ['coverage', ''],
      ['coverage', ' \t '],
      ['coverage', 12],
      ['coverage', 'x'.repeat(101)],
      ['quality', ''],
      ['quality', ' \t '],
      ['quality', 12],
      ['quality', 'x'.repeat(101)],
      ['description', ''],
      ['description', ' \t '],
      ['description', 12],
    ])('rejects invalid optional text %s=%p', async (field, value) => {
      const errors = await validateDto(CreateVillageServiceDto, {
        ...validInput,
        [field]: value,
      });
      expect(properties(errors)).toContain(field);
    });

    it('rejects fields outside the create contract', async () => {
      const errors = await validateDto(CreateVillageServiceDto, {
        ...validInput,
        villageId: SOURCE_ID,
        status: 'VERIFIED',
      });
      expect(properties(errors)).toEqual(
        expect.arrayContaining(['villageId', 'status']),
      );
    });
  });

  describe('UpdateVillageServiceDto', () => {
    it('allows an empty partial update and nullable text fields', async () => {
      await expect(
        validateDto(UpdateVillageServiceDto, {}),
      ).resolves.toHaveLength(0);
      await expect(
        validateDto(UpdateVillageServiceDto, {
          coverage: null,
          quality: null,
          description: null,
        }),
      ).resolves.toHaveLength(0);
    });

    it('rejects null for optional non-nullable enum fields', async () => {
      for (const field of ['serviceType', 'availability']) {
        const errors = await validateDto(UpdateVillageServiceDto, {
          [field]: null,
        });
        expect(properties(errors)).toContain(field);
      }
    });

    it('rejects invalid enums and fields outside the update contract', async () => {
      const invalid = await validateDto(UpdateVillageServiceDto, {
        serviceType: 'INVALID',
        availability: 'INVALID',
      });
      expect(properties(invalid)).toEqual(
        expect.arrayContaining(['serviceType', 'availability']),
      );

      const forbidden = await validateDto(UpdateVillageServiceDto, {
        sourceId: SOURCE_ID,
        villageId: SOURCE_ID,
        status: 'VERIFIED',
        reviewedById: SOURCE_ID,
        reviewNote: 'not an update field',
      });
      expect(properties(forbidden)).toEqual(
        expect.arrayContaining([
          'sourceId',
          'villageId',
          'status',
          'reviewedById',
          'reviewNote',
        ]),
      );
    });
  });

  describe('QueryVillageServicesDto', () => {
    it('allows omitted optional filters and sort', async () => {
      await expect(
        validateDto(QueryVillageServicesDto, {}),
      ).resolves.toHaveLength(0);
    });

    it('accepts valid filters and an allowed sort field', async () => {
      await expect(
        validateDto(QueryVillageServicesDto, {
          serviceType: VillageServiceType.WATER,
          availability: ServiceAvailability.PARTIAL,
          status: 'VERIFIED',
          sourceId: SOURCE_ID,
          sort: 'createdAt',
        }),
      ).resolves.toHaveLength(0);
    });

    it.each(['serviceType', 'availability', 'status', 'sourceId', 'sort'])(
      'rejects null for optional non-nullable query field %s',
      async (field) => {
        const errors = await validateDto(QueryVillageServicesDto, {
          [field]: null,
        });
        expect(properties(errors)).toContain(field);
      },
    );

    it('rejects invalid filters, unsupported sort, and villageId', async () => {
      const errors = await validateDto(QueryVillageServicesDto, {
        serviceType: 'INVALID',
        availability: 'INVALID',
        status: 'INVALID',
        sourceId: 'invalid',
        sort: 'status; DROP TABLE village_services',
        villageId: SOURCE_ID,
      });
      expect(properties(errors)).toEqual(
        expect.arrayContaining([
          'serviceType',
          'availability',
          'status',
          'sourceId',
          'sort',
          'villageId',
        ]),
      );
    });
  });

  describe('VerifyVillageServiceDto and RejectVillageServiceDto', () => {
    it('allows an omitted or nullable verification note and enforces its maximum length', async () => {
      await expect(
        validateDto(VerifyVillageServiceDto, {}),
      ).resolves.toHaveLength(0);
      await expect(
        validateDto(VerifyVillageServiceDto, { reviewNote: null }),
      ).resolves.toHaveLength(0);
      await expect(
        validateDto(VerifyVillageServiceDto, {
          reviewNote: 'Reviewed evidence',
        }),
      ).resolves.toHaveLength(0);
      await expect(
        validateDto(VerifyVillageServiceDto, {
          reviewNote: 'x'.repeat(1001),
        }),
      ).resolves.toContainEqual(
        expect.objectContaining({ property: 'reviewNote' }),
      );
    });

    it.each([
      ['missing', {}],
      ['empty', { reviewNote: '' }],
      ['whitespace-only', { reviewNote: ' \t ' }],
      ['non-string', { reviewNote: 12 }],
      ['too long', { reviewNote: 'x'.repeat(1001) }],
    ])('requires a valid rejection note (%s)', async (_label, input) => {
      await expect(
        validateDto(RejectVillageServiceDto, input),
      ).resolves.toContainEqual(
        expect.objectContaining({ property: 'reviewNote' }),
      );
    });
  });
});
