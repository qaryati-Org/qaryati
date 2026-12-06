import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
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
  Validate,
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';

// Names are trimmed so " برقة" and "برقة" count as the same village
// for the unique (governorate, name_ar) rule.
export const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

@ValidatorConstraint({ name: 'villageCoordinatesPair', async: false })
export class VillageCoordinatesPairConstraint implements ValidatorConstraintInterface {
  validate(_value: unknown, args: ValidationArguments): boolean {
    const object = args.object as {
      latitude?: number | null;
      longitude?: number | null;
    };
    const latitudeMissing =
      object.latitude === undefined || object.latitude === null;
    const longitudeMissing =
      object.longitude === undefined || object.longitude === null;
    return latitudeMissing === longitudeMissing;
  }

  defaultMessage(): string {
    return 'latitude and longitude must both be provided or both be null';
  }
}

export const NAME_MAX_LENGTH = 150;
export const NAME_ORIGIN_MAX_LENGTH = 2000;
export const LOCATION_DESCRIPTION_MAX_LENGTH = 2000;
// Elevation uses the same range as chk_villages_elevation. The database only
// requires a positive area; the API also rejects implausibly large values.
export const ELEVATION_MIN_M = -500;
export const ELEVATION_MAX_M = 2000;
export const AREA_MAX_KM2 = 1000;

export class CreateVillageDto {
  @ApiProperty({ maxLength: NAME_MAX_LENGTH, example: 'برقة' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(NAME_MAX_LENGTH)
  nameAr!: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: NAME_MAX_LENGTH,
    example: 'Burqa',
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
    description: 'Documented meaning or origin of the village name',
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
  @Validate(VillageCoordinatesPairConstraint)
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
  @Validate(VillageCoordinatesPairConstraint)
  longitude?: number | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: LOCATION_DESCRIPTION_MAX_LENGTH,
    description:
      'Where the village lies relative to nearby cities, villages and landforms',
    example: 'On a hilltop north-west of the city of Nablus',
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
    description: 'Elevation in metres above sea level (negative below it)',
    example: 570,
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
    description: 'Land area in square kilometres',
    example: 18.5,
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @IsPositive()
  @Max(AREA_MAX_KM2)
  areaKm2?: number | null;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  governorateId!: string;

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'Must belong to the same governorate as the village',
  })
  @IsOptional()
  @IsUUID()
  municipalityId?: string | null;
}
