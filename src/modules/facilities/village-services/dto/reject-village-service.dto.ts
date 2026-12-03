import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';

export class RejectVillageServiceDto {
  @ApiProperty({
    maxLength: 1000,
    example: 'The submitted service information could not be verified.',
    description: 'Required explanation for rejecting the village service.',
  })
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, {
    message: 'reviewNote must contain a non-whitespace character',
  })
  @MaxLength(1000)
  reviewNote!: string;
}
