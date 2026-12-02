import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class VerifyVillageServiceDto {
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: 1000,
    description: 'Optional note from the reviewer.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reviewNote?: string | null;
}
