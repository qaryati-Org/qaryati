import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';

export class RejectEconomicStatisticDto {
  @ApiProperty({
    maxLength: 1000,
    description: 'Required explanation for rejecting the economic statistic.',
  })
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, {
    message: 'reviewNote must contain a non-whitespace character',
  })
  @MaxLength(1000)
  reviewNote!: string;
}
