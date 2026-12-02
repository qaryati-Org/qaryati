import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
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

export class CreateEconomicStatisticDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  villageId!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  sourceId!: string;

  @ApiProperty({ maxLength: 100 })
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, {
    message: 'indicator must contain a non-whitespace character',
  })
  @MaxLength(100)
  indicator!: string;

  @ApiProperty({
    type: String,
    pattern: '^-?\\d{1,14}(?:\\.\\d{1,4})?$',
    example: '12500.5',
    description:
      'Send as a JSON string, not a JSON number, to preserve exact decimal precision. Decimal string with up to 14 integer digits and 4 fractional digits.',
  })
  @IsString()
  @Matches(/^-?\d{1,14}(?:\.\d{1,4})?$/, {
    message:
      'value must be a decimal string with up to 14 integer digits and up to 4 fractional digits',
  })
  value!: string;

  @ApiProperty({ maxLength: 50 })
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'unit must contain a non-whitespace character' })
  @MaxLength(50)
  unit!: string;

  @ApiProperty({
    minimum: 1,
    maximum: 2100,
    description:
      'Must not be later than the current calendar year; checked by the service.',
  })
  @IsInt()
  @Min(1)
  @Max(2100)
  referenceYear!: number;

  @ApiProperty({ enum: EconomicStatisticPeriodType })
  @IsEnum(EconomicStatisticPeriodType)
  @Validate(EconomicStatisticPeriodNumberConstraint)
  periodType!: EconomicStatisticPeriodType;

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
