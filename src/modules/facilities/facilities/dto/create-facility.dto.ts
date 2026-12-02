import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  Validate,
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { FacilityType } from '../enums/facility-type.enum';

export const FACILITY_NAME_MAX_LENGTH = 150;

export const trimFacilityName = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

@ValidatorConstraint({ name: 'facilityCoordinatesPair', async: false })
export class FacilityCoordinatesPairConstraint
  implements ValidatorConstraintInterface
{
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

export class CreateFacilityDto {
  @ApiProperty({
    format: 'uuid',
    example: '00000000-0000-4000-8000-000000000001',
    description: 'Source supporting this facility record.',
  })
  @IsUUID()
  sourceId!: string;

  @ApiProperty({
    maxLength: FACILITY_NAME_MAX_LENGTH,
    example: 'Burqa Primary School',
  })
  @Transform(trimFacilityName)
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'name must contain a non-whitespace character' })
  @MaxLength(FACILITY_NAME_MAX_LENGTH)
  name!: string;

  @ApiProperty({ enum: FacilityType, example: FacilityType.SCHOOL })
  @IsEnum(FacilityType)
  type!: FacilityType;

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
  @Validate(FacilityCoordinatesPairConstraint)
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
  @Validate(FacilityCoordinatesPairConstraint)
  longitude?: number | null;
}
