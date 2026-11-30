import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { VerifiableEntity } from '../../source';
import { EconomicStatisticPeriodType } from '../enums/economic-statistic-period-type.enum';

@Entity('economic_statistics')
@Index('idx_economic_statistics_village_id', ['villageId'])
@Index('idx_economic_statistics_source_id', ['sourceId'])
export class EconomicStatistic extends VerifiableEntity {
  @ManyToOne('Village', { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'village_id',
    foreignKeyConstraintName: 'economic_statistics_village_id_fkey',
  })
  village?: unknown;

  @Column({ name: 'village_id', type: 'uuid' })
  villageId!: string;

  @ManyToOne('Source', { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'source_id',
    foreignKeyConstraintName: 'economic_statistics_source_id_fkey',
  })
  source?: unknown;

  @Column({ name: 'source_id', type: 'uuid' })
  sourceId!: string;

  @Column({ type: 'varchar', length: 100 })
  indicator!: string;

  @Column({ type: 'numeric', precision: 18, scale: 4 })
  value!: string;

  @Column({ type: 'varchar', length: 50 })
  unit!: string;

  @Column({ name: 'reference_year', type: 'integer' })
  referenceYear!: number;

  @Column({
    name: 'period_type',
    type: 'enum',
    enum: EconomicStatisticPeriodType,
    enumName: 'economic_statistic_period_type',
  })
  periodType!: EconomicStatisticPeriodType;

  @Column({ name: 'period_number', type: 'integer', nullable: true })
  periodNumber!: number | null;

  @Column({ type: 'text', nullable: true })
  description!: string | null;

  @ManyToOne('User', { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'reviewed_by_id',
    foreignKeyConstraintName: 'economic_statistics_reviewed_by_id_fkey',
  })
  reviewedBy?: unknown;
}
