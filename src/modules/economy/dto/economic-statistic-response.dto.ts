import { ApiProperty } from '@nestjs/swagger';
import { VerificationStatus } from '../../source';
import { EconomicStatistic } from '../entities/economic-statistic.entity';
import { EconomicStatisticPeriodType } from '../enums/economic-statistic-period-type.enum';

function formatNumericValue(value: string): string {
  const [rawInteger, fraction = ''] = value.split('.');
  const negative = rawInteger.startsWith('-');
  const integerDigits = negative ? rawInteger.slice(1) : rawInteger;
  const integer = integerDigits.replace(/^0+(?=\d)/, '');
  const normalizedFraction = fraction.padEnd(4, '0');
  const sign =
    negative && (integer !== '0' || /[1-9]/.test(normalizedFraction))
      ? '-'
      : '';

  return `${sign}${integer}.${normalizedFraction}`;
}

export class EconomicStatisticResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  villageId!: string;

  @ApiProperty({ format: 'uuid' })
  sourceId!: string;

  @ApiProperty({ maxLength: 100 })
  indicator!: string;

  @ApiProperty({
    type: String,
    description: 'Decimal string preserving NUMERIC(18,4) precision.',
  })
  value!: string;

  @ApiProperty({ maxLength: 50 })
  unit!: string;

  @ApiProperty({ minimum: 1, maximum: 2100 })
  referenceYear!: number;

  @ApiProperty({ enum: EconomicStatisticPeriodType })
  periodType!: EconomicStatisticPeriodType;

  @ApiProperty({ nullable: true, type: Number })
  periodNumber!: number | null;

  @ApiProperty({ nullable: true, type: String })
  description!: string | null;

  @ApiProperty({ enum: VerificationStatus })
  status!: VerificationStatus;

  @ApiProperty({ nullable: true, type: Date })
  reviewedAt!: Date | null;

  @ApiProperty({ nullable: true, type: String, format: 'uuid' })
  reviewedById!: string | null;

  @ApiProperty({ nullable: true, type: String })
  reviewNote!: string | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;

  static from(statistic: EconomicStatistic): EconomicStatisticResponseDto {
    return {
      id: statistic.id,
      villageId: statistic.villageId,
      sourceId: statistic.sourceId,
      indicator: statistic.indicator,
      value: formatNumericValue(statistic.value),
      unit: statistic.unit,
      referenceYear: statistic.referenceYear,
      periodType: statistic.periodType,
      periodNumber: statistic.periodNumber,
      description: statistic.description,
      status: statistic.status,
      reviewedAt: statistic.reviewedAt,
      reviewedById: statistic.reviewedById,
      reviewNote: statistic.reviewNote,
      createdAt: statistic.createdAt,
      updatedAt: statistic.updatedAt,
    };
  }
}
