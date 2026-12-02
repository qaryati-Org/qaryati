import { plainToInstance } from 'class-transformer';
import { validate, ValidationError } from 'class-validator';
import { CreateEconomicStatisticDto } from './create-economic-statistic.dto';
import { EconomicStatisticQueryDto } from './economic-statistic-query.dto';
import { RejectEconomicStatisticDto } from './reject-economic-statistic.dto';
import { UpdateEconomicStatisticDto } from './update-economic-statistic.dto';
import { VerifyEconomicStatisticDto } from './verify-economic-statistic.dto';
import { EconomicStatisticPeriodType } from '../enums/economic-statistic-period-type.enum';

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

describe('Economic statistic DTO validation', () => {
  const validInput = {
    villageId: VILLAGE_ID,
    sourceId: SOURCE_ID,
    indicator: 'employment',
    value: '-12345678901234.1200',
    unit: 'people',
    referenceYear: 2025,
    periodType: EconomicStatisticPeriodType.QUARTERLY,
    periodNumber: 2,
  };

  describe('CreateEconomicStatisticDto', () => {
    it('accepts required fields and preserves decimal values as exact strings', async () => {
      const dto = plainToInstance(CreateEconomicStatisticDto, {
        ...validInput,
        value: '90071992547409.1234',
      });
      await expect(validate(dto)).resolves.toHaveLength(0);
      expect(dto.value).toBe('90071992547409.1234');
      expect(typeof dto.value).toBe('string');
    });

    it('accepts optional description and enforces indicator and unit length limits', async () => {
      await expect(
        validateDto(CreateEconomicStatisticDto, {
          ...validInput,
          indicator: 'i'.repeat(100),
          unit: 'u'.repeat(50),
          description: null,
        }),
      ).resolves.toHaveLength(0);

      const errors = await validateDto(CreateEconomicStatisticDto, {
        ...validInput,
        indicator: 'i'.repeat(101),
        unit: 'u'.repeat(51),
      });
      expect(errors.map((error) => error.property)).toEqual(
        expect.arrayContaining(['indicator', 'unit']),
      );
    });

    it('rejects missing required fields, invalid UUIDs, and invalid period enums', async () => {
      const missing = await validateDto(CreateEconomicStatisticDto, {});
      expect(missing.map((error) => error.property)).toEqual(
        expect.arrayContaining([
          'villageId',
          'sourceId',
          'indicator',
          'value',
          'unit',
          'referenceYear',
          'periodType',
        ]),
      );
      const errors = await validateDto(CreateEconomicStatisticDto, {
        ...validInput,
        sourceId: 'invalid',
        periodType: 'WEEKLY',
      });
      expect(errors.map((error) => error.property)).toEqual(
        expect.arrayContaining(['sourceId', 'periodType']),
      );
    });

    it.each([123, '1e3', '1.23456', '123456789012345', '.25', '1.'])(
      'rejects invalid decimal input %p without coercing it',
      async (value) => {
        const dto = plainToInstance(CreateEconomicStatisticDto, {
          ...validInput,
          value,
        });
        const errors = await validate(dto);

        expect(errors.map((error) => error.property)).toContain('value');
        expect(dto.value).toBe(value);
      },
    );

    it.each([0, 2101, 2025.5, '2025'])(
      'rejects invalid reference year %p',
      async (referenceYear) => {
        const errors = await validateDto(CreateEconomicStatisticDto, {
          ...validInput,
          referenceYear,
        });
        expect(errors.map((error) => error.property)).toContain(
          'referenceYear',
        );
      },
    );

    it.each([
      [
        'annual with omitted number',
        EconomicStatisticPeriodType.ANNUAL,
        undefined,
        true,
      ],
      [
        'annual with null number',
        EconomicStatisticPeriodType.ANNUAL,
        null,
        true,
      ],
      ['annual with a number', EconomicStatisticPeriodType.ANNUAL, 1, false],
      [
        'quarterly with no number',
        EconomicStatisticPeriodType.QUARTERLY,
        undefined,
        false,
      ],
      ['quarterly lower bound', EconomicStatisticPeriodType.QUARTERLY, 1, true],
      ['quarterly upper bound', EconomicStatisticPeriodType.QUARTERLY, 4, true],
      [
        'quarterly above bound',
        EconomicStatisticPeriodType.QUARTERLY,
        5,
        false,
      ],
      ['monthly lower bound', EconomicStatisticPeriodType.MONTHLY, 1, true],
      ['monthly upper bound', EconomicStatisticPeriodType.MONTHLY, 12, true],
      ['monthly above bound', EconomicStatisticPeriodType.MONTHLY, 13, false],
    ])(
      'validates period rule: %s',
      async (_label, periodType, periodNumber, valid) => {
        const input = { ...validInput, periodType, periodNumber };
        const errors = await validateDto(CreateEconomicStatisticDto, input);
        expect(errors.some((error) => error.property === 'periodType')).toBe(
          !valid,
        );
      },
    );
  });

  it('accepts current and past integer reference years', async () => {
    const currentYear = new Date().getFullYear();
    const pastYear = Math.max(1, currentYear - 1);
    for (const referenceYear of [currentYear, pastYear]) {
      await expect(
        validateDto(CreateEconomicStatisticDto, {
          ...validInput,
          referenceYear,
        }),
      ).resolves.toHaveLength(0);
    }
  });

  describe('UpdateEconomicStatisticDto', () => {
    it('allows empty partial updates and validates either period field independently', async () => {
      await expect(
        validateDto(UpdateEconomicStatisticDto, {}),
      ).resolves.toHaveLength(0);
      await expect(
        validateDto(UpdateEconomicStatisticDto, {
          periodType: EconomicStatisticPeriodType.MONTHLY,
        }),
      ).resolves.toHaveLength(0);
      await expect(
        validateDto(UpdateEconomicStatisticDto, { periodNumber: 12 }),
      ).resolves.toHaveLength(0);
      await expect(
        validateDto(UpdateEconomicStatisticDto, { periodNumber: 13 }),
      ).resolves.toContainEqual(
        expect.objectContaining({ property: 'periodNumber' }),
      );
      await expect(
        validateDto(UpdateEconomicStatisticDto, {
          periodType: 'WEEKLY',
        }),
      ).resolves.toContainEqual(
        expect.objectContaining({ property: 'periodType' }),
      );
    });

    it.each([0, 2025.5, '2025'])(
      'retains integer and lower-bound validation for update year %p',
      async (referenceYear) => {
        await expect(
          validateDto(UpdateEconomicStatisticDto, { referenceYear }),
        ).resolves.toContainEqual(
          expect.objectContaining({ property: 'referenceYear' }),
        );
      },
    );
  });

  describe('EconomicStatisticQueryDto', () => {
    it('accepts valid filters and rejects invalid IDs, enums, ranges, and sort fields', async () => {
      await expect(
        validateDto(EconomicStatisticQueryDto, {
          villageId: VILLAGE_ID,
          periodType: EconomicStatisticPeriodType.MONTHLY,
          referenceYear: 2025,
          periodNumber: 12,
          sort: 'value',
        }),
      ).resolves.toHaveLength(0);
      const errors = await validateDto(EconomicStatisticQueryDto, {
        villageId: 'invalid',
        periodType: 'WEEKLY',
        referenceYear: 2101,
        periodNumber: 13,
        sort: 'unit',
      });
      expect(errors.map((error) => error.property)).toEqual(
        expect.arrayContaining([
          'villageId',
          'periodType',
          'referenceYear',
          'periodNumber',
          'sort',
        ]),
      );
    });
  });

  describe('review DTOs', () => {
    it('allows an omitted verification note and validates one when present', async () => {
      await expect(
        validateDto(VerifyEconomicStatisticDto, {}),
      ).resolves.toHaveLength(0);
      await expect(
        validateDto(VerifyEconomicStatisticDto, {
          reviewNote: 'Evidence confirmed',
        }),
      ).resolves.toHaveLength(0);
      await expect(
        validateDto(VerifyEconomicStatisticDto, {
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
          validateDto(RejectEconomicStatisticDto, input),
        ).resolves.toContainEqual(
          expect.objectContaining({ property: 'reviewNote' }),
        );
      },
    );
  });
});
