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
import { EconomicActivityCategory } from '../enums/economic-activity-category.enum';

export class CreateEconomicActivityDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  villageId!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  sourceId!: string;

  @ApiProperty({ maxLength: 150 })
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'name must contain a non-whitespace character' })
  @MaxLength(150)
  name!: string;

  @ApiProperty({ enum: EconomicActivityCategory })
  @IsEnum(EconomicActivityCategory)
  category!: EconomicActivityCategory;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  description?: string | null;
}
