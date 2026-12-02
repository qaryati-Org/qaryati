import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { FacilityType } from '../enums/facility-type.enum';
import {
  FACILITY_NAME_MAX_LENGTH,
  trimFacilityName,
} from './create-facility.dto';

export class UpdateFacilityDto {
  @ApiPropertyOptional({
    maxLength: FACILITY_NAME_MAX_LENGTH,
    example: 'Burqa Primary School',
  })
  @ValidateIf((_object, value) => value !== undefined)
  @Transform(trimFacilityName)
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'name must contain a non-whitespace character' })
  @MaxLength(FACILITY_NAME_MAX_LENGTH)
  name?: string;

  @ApiPropertyOptional({ enum: FacilityType, example: FacilityType.SCHOOL })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(FacilityType)
  type?: FacilityType;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: 'Primary education for village residents',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, {
    message: 'description must contain a non-whitespace character',
  })
  description?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: 'Main Road',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, {
    message: 'address must contain a non-whitespace character',
  })
  address?: string | null;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    minimum: -90,
    maximum: 90,
    example: 32.2211,
  })
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number | null;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    minimum: -180,
    maximum: 180,
    example: 35.2544,
  })
  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number | null;
}
