import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  AREA_MAX_KM2,
  ELEVATION_MAX_M,
  ELEVATION_MIN_M,
  LOCATION_DESCRIPTION_MAX_LENGTH,
  NAME_MAX_LENGTH,
  NAME_ORIGIN_MAX_LENGTH,
  trim,
} from './create-village.dto';

// Every field is optional. nameAr and governorateId reject null (they are
// required columns); nameEn, nameOrigin, the location details and
// municipalityId can be cleared with null.
//
// Coordinates are validated individually in this DTO.
// The effective latitude/longitude pair is validated in VillageService,
// after merging the supplied values with the existing village values.
export class UpdateVillageDto {
  @ApiPropertyOptional({ maxLength: NAME_MAX_LENGTH })
  @ValidateIf((_object, value) => value !== undefined)
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(NAME_MAX_LENGTH)
  nameAr?: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: NAME_MAX_LENGTH,
    description: 'Send null to clear the English name',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(NAME_MAX_LENGTH)
  nameEn?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: NAME_ORIGIN_MAX_LENGTH,
    description: 'Send null to clear the name origin',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(NAME_ORIGIN_MAX_LENGTH)
  nameOrigin?: string | null;

  @ApiPropertyOptional({
    type: Number,
    minimum: -90,
    maximum: 90,
    nullable: true,
  })
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number | null;

  @ApiPropertyOptional({
    type: Number,
    minimum: -180,
    maximum: 180,
    nullable: true,
  })
  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: LOCATION_DESCRIPTION_MAX_LENGTH,
    description: 'Send null to clear the location description',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(LOCATION_DESCRIPTION_MAX_LENGTH)
  locationDescription?: string | null;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    minimum: ELEVATION_MIN_M,
    maximum: ELEVATION_MAX_M,
    description: 'Elevation in metres; send null to clear it',
  })
  @IsOptional()
  @IsInt()
  @Min(ELEVATION_MIN_M)
  @Max(ELEVATION_MAX_M)
  elevationM?: number | null;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    exclusiveMinimum: true,
    minimum: 0,
    maximum: AREA_MAX_KM2,
    description: 'Land area in km²; send null to clear it',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @IsPositive()
  @Max(AREA_MAX_KM2)
  areaKm2?: number | null;

  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'Moving a village that has a municipality also needs municipalityId (a municipality in the new governorate, or null)',
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  governorateId?: string;

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'Send null to detach the village from its municipality',
  })
  @IsOptional()
  @IsUUID()
  municipalityId?: string | null;
}
