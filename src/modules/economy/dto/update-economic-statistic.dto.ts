import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  Validate,
  ValidateIf,
} from 'class-validator';
import { EconomicStatisticPeriodType } from '../enums/economic-statistic-period-type.enum';
import { EconomicStatisticPeriodNumberConstraint } from './economic-statistic-period.validator';

export class UpdateEconomicStatisticDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  villageId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  sourceId?: string;

  @ApiPropertyOptional({ maxLength: 100 })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, {
    message: 'indicator must contain a non-whitespace character',
  })
  @MaxLength(100)
  indicator?: string;

  @ApiPropertyOptional({
    type: String,
    pattern: '^-?\\d{1,14}(?:\\.\\d{1,4})?$',
    example: '12500.5',
    description:
      'Send as a JSON string, not a JSON number, to preserve exact decimal precision.',
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @Matches(/^-?\d{1,14}(?:\.\d{1,4})?$/, {
    message:
      'value must be a decimal string with up to 14 integer digits and up to 4 fractional digits',
  })
  value?: string;

  @ApiPropertyOptional({ maxLength: 50 })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'unit must contain a non-whitespace character' })
  @MaxLength(50)
  unit?: string;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: 2100,
    description:
      'Must not be later than the current calendar year; checked by the service.',
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsInt()
  @Min(1)
  @Max(2100)
  referenceYear?: number;

  @ApiPropertyOptional({ enum: EconomicStatisticPeriodType })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(EconomicStatisticPeriodType)
  @Validate(EconomicStatisticPeriodNumberConstraint, [false])
  periodType?: EconomicStatisticPeriodType;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    minimum: 1,
    maximum: 12,
  })
  @ValidateIf((_object, value) => value !== undefined && value !== null)
  @IsInt()
  @Min(1)
  @Max(12)
  periodNumber?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  description?: string | null;
}
