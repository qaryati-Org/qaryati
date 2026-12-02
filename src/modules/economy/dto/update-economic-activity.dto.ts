import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { EconomicActivityCategory } from '../enums/economic-activity-category.enum';

export class UpdateEconomicActivityDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  villageId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  sourceId?: string;

  @ApiPropertyOptional({ maxLength: 150 })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'name must contain a non-whitespace character' })
  @MaxLength(150)
  name?: string;

  @ApiPropertyOptional({ enum: EconomicActivityCategory })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(EconomicActivityCategory)
  category?: EconomicActivityCategory;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  description?: string | null;
}
