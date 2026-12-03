import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsIn, IsUUID, ValidateIf } from 'class-validator';
import { PaginationQueryDto } from '../../../../common/pagination/pagination-query.dto';
import { VerificationStatus } from '../../../source';
import { ServiceAvailability } from '../enums/service-availability.enum';
import { VillageServiceType } from '../enums/village-service-type.enum';

export const VILLAGE_SERVICE_SORT_FIELDS = [
  'serviceType',
  'availability',
  'createdAt',
] as const;
export type VillageServiceSortField =
  (typeof VILLAGE_SERVICE_SORT_FIELDS)[number];

export class QueryVillageServicesDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: VillageServiceType })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(VillageServiceType)
  serviceType?: VillageServiceType;

  @ApiPropertyOptional({ enum: ServiceAvailability })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(ServiceAvailability)
  availability?: ServiceAvailability;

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
    enum: VILLAGE_SERVICE_SORT_FIELDS,
    default: 'serviceType',
    description: 'Field to sort village services by.',
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsIn(VILLAGE_SERVICE_SORT_FIELDS)
  declare sort?: VillageServiceSortField;
}
