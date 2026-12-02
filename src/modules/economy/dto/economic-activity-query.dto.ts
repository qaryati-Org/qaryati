import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto';
import { VerificationStatus } from '../../source';
import { EconomicActivityCategory } from '../enums/economic-activity-category.enum';

export const ECONOMIC_ACTIVITY_SORT_FIELDS = [
  'name',
  'category',
  'createdAt',
] as const;
export type EconomicActivitySortField =
  (typeof ECONOMIC_ACTIVITY_SORT_FIELDS)[number];

export class EconomicActivityQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  villageId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  sourceId?: string;

  @ApiPropertyOptional({ enum: EconomicActivityCategory })
  @IsOptional()
  @IsEnum(EconomicActivityCategory)
  category?: EconomicActivityCategory;

  @ApiPropertyOptional({ enum: VerificationStatus })
  @IsOptional()
  @IsEnum(VerificationStatus)
  status?: VerificationStatus;

  @ApiPropertyOptional({ description: 'Search by activity name' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  q?: string;

  @ApiPropertyOptional({
    enum: ECONOMIC_ACTIVITY_SORT_FIELDS,
    default: 'name',
  })
  @IsOptional()
  @IsIn(ECONOMIC_ACTIVITY_SORT_FIELDS)
  declare sort?: EconomicActivitySortField;
}
