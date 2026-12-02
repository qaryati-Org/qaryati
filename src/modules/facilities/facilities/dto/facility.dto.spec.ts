import { plainToInstance } from 'class-transformer';
import { validate, ValidationError } from 'class-validator';
import { FacilityType } from '../enums/facility-type.enum';
import { CreateFacilityDto } from './create-facility.dto';
import { QueryFacilitiesDto } from './query-facilities.dto';
import { RejectFacilityDto } from './reject-facility.dto';
import { UpdateFacilityDto } from './update-facility.dto';
import { VerifyFacilityDto } from './verify-facility.dto';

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

describe('Facility DTO validation', () => {
  const validInput = {
    sourceId: SOURCE_ID,
    name: 'Burqa Primary School',
    type: FacilityType.SCHOOL,
  };

  describe('CreateFacilityDto', () => {
    it('accepts required fields, trims the name, and permits nullable fields', async () => {
      const dto = plainToInstance(CreateFacilityDto, {
        ...validInput,
        name: '  Burqa Primary School  ',
        description: null,
        address: null,
        latitude: 90,
        longitude: -180,
      });

      await expect(validate(dto)).resolves.toHaveLength(0);
      expect(dto.name).toBe('Burqa Primary School');
      await expect(
        validateDto(CreateFacilityDto, validInput),
      ).resolves.toHaveLength(0);
    });

    it('requires a valid source UUID, name, and facility type', async () => {
      const missing = await validateDto(CreateFacilityDto, {});
      expect(properties(missing)).toEqual(
        expect.arrayContaining(['sourceId', 'name', 'type']),
      );

      const invalid = await validateDto(CreateFacilityDto, {
        ...validInput,
        sourceId: 'invalid',
        type: 'INVALID',
      });
      expect(properties(invalid)).toEqual(
        expect.arrayContaining(['sourceId', 'type']),
      );
    });

    it.each([
      ['description', ''],
      ['description', ' \t '],
      ['description', 12],
      ['address', ''],
      ['address', ' \t '],
      ['address', 12],
    ])('rejects invalid optional text %s=%p', async (field, value) => {
      const errors = await validateDto(CreateFacilityDto, {
        ...validInput,
        [field]: value,
      });
      expect(properties(errors)).toContain(field);
    });

    it('accepts optional text omission and null, and rejects an overlong name', async () => {
      await expect(
        validateDto(CreateFacilityDto, validInput),
      ).resolves.toHaveLength(0);
      await expect(
        validateDto(CreateFacilityDto, {
          ...validInput,
          description: null,
          address: null,
        }),
      ).resolves.toHaveLength(0);
      await expect(
        validateDto(CreateFacilityDto, {
          ...validInput,
          name: 'x'.repeat(151),
        }),
      ).resolves.toContainEqual(expect.objectContaining({ property: 'name' }));
    });

    it.each([
      ['latitude', -90.01],
      ['latitude', 90.01],
      ['longitude', -180.01],
      ['longitude', 180.01],
      ['latitude', '32.2'],
    ])('rejects invalid coordinate %s=%p', async (field, value) => {
      const errors = await validateDto(CreateFacilityDto, {
        ...validInput,
        [field]: value,
      });
      expect(properties(errors)).toContain(field);
    });

    it('accepts omitted or null coordinates and validates a single coordinate independently', async () => {
      await expect(
        validateDto(CreateFacilityDto, validInput),
      ).resolves.toHaveLength(0);
      await expect(
        validateDto(CreateFacilityDto, {
          ...validInput,
          latitude: null,
          longitude: null,
        }),
      ).resolves.toHaveLength(0);
      const latitudeOnly = await validateDto(CreateFacilityDto, {
        ...validInput,
        latitude: 32.2,
      });
      expect(properties(latitudeOnly)).toContain('latitude');
      const longitudeOnly = await validateDto(CreateFacilityDto, {
        ...validInput,
        longitude: 35.2,
      });
      expect(properties(longitudeOnly)).toContain('longitude');
    });

    it('rejects fields outside the create contract', async () => {
      const errors = await validateDto(CreateFacilityDto, {
        ...validInput,
        villageId: SOURCE_ID,
        status: 'VERIFIED',
      });
      expect(properties(errors)).toEqual(
        expect.arrayContaining(['villageId', 'status']),
      );
    });
  });

  describe('UpdateFacilityDto', () => {
    it('allows an empty partial update', async () => {
      await expect(validateDto(UpdateFacilityDto, {})).resolves.toHaveLength(0);
    });

    it('rejects null for optional non-nullable fields', async () => {
      for (const field of ['name', 'type']) {
        const errors = await validateDto(UpdateFacilityDto, {
          [field]: null,
        });
        expect(properties(errors)).toContain(field);
      }
    });

    it('accepts null for nullable fields and one-sided coordinate patches', async () => {
      await expect(
        validateDto(UpdateFacilityDto, {
          description: null,
          address: null,
          latitude: null,
          longitude: null,
        }),
      ).resolves.toHaveLength(0);
      await expect(
        validateDto(UpdateFacilityDto, { latitude: 32.2 }),
      ).resolves.toHaveLength(0);
      await expect(
        validateDto(UpdateFacilityDto, { longitude: 35.2 }),
      ).resolves.toHaveLength(0);
    });

    it('validates provided names and rejects source, village, and review fields', async () => {
      const invalid = await validateDto(UpdateFacilityDto, {
        name: ' \t ',
      });
      expect(properties(invalid)).toContain('name');

      const forbidden = await validateDto(UpdateFacilityDto, {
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

  describe('QueryFacilitiesDto', () => {
    it('allows omitted optional filters and sort', async () => {
      await expect(validateDto(QueryFacilitiesDto, {})).resolves.toHaveLength(
        0,
      );
    });

    it('accepts valid filters and an allowed sort field', async () => {
      await expect(
        validateDto(QueryFacilitiesDto, {
          type: FacilityType.SCHOOL,
          status: 'VERIFIED',
          sourceId: SOURCE_ID,
          search: 'school',
          sort: 'createdAt',
        }),
      ).resolves.toHaveLength(0);
    });

    it.each(['type', 'status', 'sourceId', 'search', 'sort'])(
      'rejects null for optional non-nullable query field %s',
      async (field) => {
        const errors = await validateDto(QueryFacilitiesDto, {
          [field]: null,
        });
        expect(properties(errors)).toContain(field);
      },
    );

    it('rejects invalid filters, blank search, unsupported sort, and villageId', async () => {
      const errors = await validateDto(QueryFacilitiesDto, {
        type: 'INVALID',
        status: 'INVALID',
        sourceId: 'invalid',
        search: ' \t ',
        sort: 'status; DROP TABLE facilities',
        villageId: SOURCE_ID,
      });
      expect(properties(errors)).toEqual(
        expect.arrayContaining([
          'type',
          'status',
          'sourceId',
          'search',
          'sort',
          'villageId',
        ]),
      );
    });

    it('rejects a search string longer than the facility-name limit', async () => {
      await expect(
        validateDto(QueryFacilitiesDto, { search: 'x'.repeat(151) }),
      ).resolves.toContainEqual(
        expect.objectContaining({ property: 'search' }),
      );
    });
  });

  describe('VerifyFacilityDto and RejectFacilityDto', () => {
    it('allows an omitted or nullable verification note and enforces its maximum length', async () => {
      await expect(validateDto(VerifyFacilityDto, {})).resolves.toHaveLength(0);
      await expect(
        validateDto(VerifyFacilityDto, { reviewNote: null }),
      ).resolves.toHaveLength(0);
      await expect(
        validateDto(VerifyFacilityDto, { reviewNote: 'Reviewed evidence' }),
      ).resolves.toHaveLength(0);
      await expect(
        validateDto(VerifyFacilityDto, { reviewNote: 'x'.repeat(1001) }),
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
        validateDto(RejectFacilityDto, input),
      ).resolves.toContainEqual(
        expect.objectContaining({ property: 'reviewNote' }),
      );
    });
  });
});
