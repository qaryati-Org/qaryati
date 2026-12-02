import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { ServiceAvailability } from '../enums/service-availability.enum';
import { VillageServiceType } from '../enums/village-service-type.enum';

export class UpdateVillageServiceDto {
  @ApiPropertyOptional({
    enum: VillageServiceType,
    example: VillageServiceType.WATER,
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(VillageServiceType)
  serviceType?: VillageServiceType;

  @ApiPropertyOptional({
    enum: ServiceAvailability,
    example: ServiceAvailability.AVAILABLE,
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(ServiceAvailability)
  availability?: ServiceAvailability;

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
