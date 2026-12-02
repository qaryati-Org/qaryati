import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { ServiceAvailability } from '../enums/service-availability.enum';
import { VillageServiceType } from '../enums/village-service-type.enum';

export class CreateVillageServiceDto {
  @ApiProperty({
    format: 'uuid',
    example: '00000000-0000-4000-8000-000000000001',
    description: 'Source supporting this village service record.',
  })
  @IsUUID()
  sourceId!: string;

  @ApiProperty({
    enum: VillageServiceType,
    example: VillageServiceType.WATER,
  })
  @IsEnum(VillageServiceType)
  serviceType!: VillageServiceType;

  @ApiProperty({
    enum: ServiceAvailability,
    example: ServiceAvailability.AVAILABLE,
  })
  @IsEnum(ServiceAvailability)
  availability!: ServiceAvailability;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: 100,
    example: 'Available in central and eastern areas',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, {
    message: 'coverage must contain a non-whitespace character',
  })
  @MaxLength(100)
  coverage?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: 100,
    example: 'Intermittent during summer',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, {
    message: 'quality must contain a non-whitespace character',
  })
  @MaxLength(100)
  quality?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: 'Municipal water network',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, {
    message: 'description must contain a non-whitespace character',
  })
  description?: string | null;
}
