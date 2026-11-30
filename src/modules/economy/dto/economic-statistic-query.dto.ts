import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto';
import { VerificationStatus } from '../../source';
import { EconomicStatisticPeriodType } from '../enums/economic-statistic-period-type.enum';

export const ECONOMIC_STATISTIC_SORT_FIELDS = [
  'indicator',
  'value',
  'referenceYear',
  'createdAt',
] as const;
export type EconomicStatisticSortField =
  (typeof ECONOMIC_STATISTIC_SORT_FIELDS)[number];

export class EconomicStatisticQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  villageId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  sourceId?: string;

  @ApiPropertyOptional({ enum: VerificationStatus })
  @IsOptional()
  @IsEnum(VerificationStatus)
  status?: VerificationStatus;

  @ApiPropertyOptional({ enum: EconomicStatisticPeriodType })
  @IsOptional()
  @IsEnum(EconomicStatisticPeriodType)
  periodType?: EconomicStatisticPeriodType;

  @ApiPropertyOptional({ minimum: 1, maximum: 2100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2100)
  referenceYear?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 12 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  periodNumber?: number;

  @ApiPropertyOptional({ description: 'Search by indicator', maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ maxLength: 50 })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  unit?: string;

  @ApiPropertyOptional({
    enum: ECONOMIC_STATISTIC_SORT_FIELDS,
    default: 'referenceYear',
  })
  @IsOptional()
  @IsIn(ECONOMIC_STATISTIC_SORT_FIELDS)
  declare sort?: EconomicStatisticSortField;
}
