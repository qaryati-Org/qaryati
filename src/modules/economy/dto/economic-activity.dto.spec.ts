import { plainToInstance } from 'class-transformer';
import { validate, ValidationError } from 'class-validator';
import { CreateEconomicActivityDto } from './create-economic-activity.dto';
import { EconomicActivityQueryDto } from './economic-activity-query.dto';
import { RejectEconomicActivityDto } from './reject-economic-activity.dto';
import { UpdateEconomicActivityDto } from './update-economic-activity.dto';
import { VerifyEconomicActivityDto } from './verify-economic-activity.dto';
import { EconomicActivityCategory } from '../enums/economic-activity-category.enum';

const VILLAGE_ID = '00000000-0000-4000-8000-000000000001';
const SOURCE_ID = '00000000-0000-4000-8000-000000000002';

async function validateDto<T extends object>(
  dto: new () => T,
  input: Record<string, unknown>,
): Promise<ValidationError[]> {
  return validate(plainToInstance(dto, input), {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
}

describe('Economic activity DTO validation', () => {
  describe('CreateEconomicActivityDto', () => {
    const validInput = {
      villageId: VILLAGE_ID,
      sourceId: SOURCE_ID,
      name: 'Olive farming',
      category: EconomicActivityCategory.AGRICULTURE,
    };

    it('accepts required fields and an omitted or nullable description', async () => {
      await expect(
        validateDto(CreateEconomicActivityDto, validInput),
      ).resolves.toHaveLength(0);
      await expect(
        validateDto(CreateEconomicActivityDto, {
          ...validInput,
          description: null,
        }),
      ).resolves.toHaveLength(0);
      await expect(
        validateDto(CreateEconomicActivityDto, {
          ...validInput,
          description: 123,
        }),
      ).resolves.toContainEqual(
        expect.objectContaining({ property: 'description' }),
      );
    });

    it('requires valid UUIDs, a nonblank bounded name, and a valid category', async () => {
      const missing = await validateDto(CreateEconomicActivityDto, {});
      expect(missing.map((error) => error.property)).toEqual(
        expect.arrayContaining(['villageId', 'sourceId', 'name', 'category']),
      );

      const invalid = await validateDto(CreateEconomicActivityDto, {
        ...validInput,
        villageId: 'not-a-uuid',
        name: ' '.repeat(2),
        category: 'INVALID',
      });
      expect(invalid.map((error) => error.property)).toEqual(
        expect.arrayContaining(['villageId', 'name', 'category']),
      );
      await expect(
        validateDto(CreateEconomicActivityDto, {
          ...validInput,
          name: 'x'.repeat(151),
        }),
      ).resolves.toContainEqual(expect.objectContaining({ property: 'name' }));
    });
  });

  describe('UpdateEconomicActivityDto', () => {
    it('allows an empty partial update and validates fields when supplied', async () => {
      await expect(
        validateDto(UpdateEconomicActivityDto, {}),
      ).resolves.toHaveLength(0);
      const errors = await validateDto(UpdateEconomicActivityDto, {
        sourceId: 'invalid',
        category: 'INVALID',
        name: '',
      });
      expect(errors.map((error) => error.property)).toEqual(
        expect.arrayContaining(['sourceId', 'category', 'name']),
      );
    });
  });

  describe('EconomicActivityQueryDto', () => {
    it('accepts valid filters and rejects invalid UUID, enum, and sort values', async () => {
      await expect(
        validateDto(EconomicActivityQueryDto, {
          villageId: VILLAGE_ID,
          category: EconomicActivityCategory.COMMERCE,
          q: 'olive',
          sort: 'createdAt',
        }),
      ).resolves.toHaveLength(0);
      const errors = await validateDto(EconomicActivityQueryDto, {
        villageId: 'invalid',
        category: 'INVALID',
        sort: 'status',
      });
      expect(errors.map((error) => error.property)).toEqual(
        expect.arrayContaining(['villageId', 'category', 'sort']),
      );
    });
  });

  describe('review DTOs', () => {
    it('allows an omitted verification note and validates one when present', async () => {
      await expect(
        validateDto(VerifyEconomicActivityDto, {}),
      ).resolves.toHaveLength(0);
      await expect(
        validateDto(VerifyEconomicActivityDto, {
          reviewNote: 'Evidence confirmed',
        }),
      ).resolves.toHaveLength(0);
      await expect(
        validateDto(VerifyEconomicActivityDto, {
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
      ['non-string', { reviewNote: 123 }],
      ['too long', { reviewNote: 'x'.repeat(1001) }],
    ])(
      'requires a valid non-empty rejection note (%s)',
      async (_label, input) => {
        await expect(
          validateDto(RejectEconomicActivityDto, input),
        ).resolves.toContainEqual(
          expect.objectContaining({ property: 'reviewNote' }),
        );
      },
    );
  });
});
