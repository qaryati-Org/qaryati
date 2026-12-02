import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { PaginationQueryDto } from '../../../../common/pagination/pagination-query.dto';
import { VerificationStatus } from '../../../source';
import { FacilityType } from '../enums/facility-type.enum';

export const FACILITY_SORT_FIELDS = ['name', 'type', 'createdAt'] as const;
export type FacilitySortField = (typeof FACILITY_SORT_FIELDS)[number];

export class QueryFacilitiesDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: FacilityType })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(FacilityType)
  type?: FacilityType;

  @ApiPropertyOptional({ enum: VerificationStatus })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(VerificationStatus)
  status?: VerificationStatus;

  @ApiPropertyOptional({
    format: 'uuid',
    example: '00000000-0000-4000-8000-000000000002',
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  sourceId?: string;

  @ApiPropertyOptional({
    maxLength: 150,
    description: 'Search by facility name.',
    example: 'school',
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, {
    message: 'search must contain a non-whitespace character',
  })
  @MaxLength(150)
  search?: string;

  @ApiPropertyOptional({
    enum: FACILITY_SORT_FIELDS,
    default: 'name',
    description: 'Field to sort facilities by.',
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsIn(FACILITY_SORT_FIELDS)
  declare sort?: FacilitySortField;
}
