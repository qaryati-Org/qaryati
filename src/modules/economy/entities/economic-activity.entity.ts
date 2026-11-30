import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { VerifiableEntity } from '../../source';
import { EconomicActivityCategory } from '../enums/economic-activity-category.enum';

@Entity('economic_activities')
@Index('idx_economic_activities_village_id', ['villageId'])
@Index('idx_economic_activities_source_id', ['sourceId'])
@Index('uq_economic_activities_verified_village_category_normalized_name', {
  synchronize: false,
})
export class EconomicActivity extends VerifiableEntity {
  @ManyToOne('Village', { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'village_id',
    foreignKeyConstraintName: 'economic_activities_village_id_fkey',
  })
  village?: unknown;

  @Column({ name: 'village_id', type: 'uuid' })
  villageId!: string;

  @ManyToOne('Source', { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'source_id',
    foreignKeyConstraintName: 'economic_activities_source_id_fkey',
  })
  source?: unknown;

  @Column({ name: 'source_id', type: 'uuid' })
  sourceId!: string;

  @Column({ type: 'varchar', length: 150 })
  name!: string;

  @Column({
    type: 'enum',
    enum: EconomicActivityCategory,
    enumName: 'economic_activity_category',
  })
  category!: EconomicActivityCategory;

  @Column({ type: 'text', nullable: true })
  description!: string | null;

  @ManyToOne('User', { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'reviewed_by_id',
    foreignKeyConstraintName: 'economic_activities_reviewed_by_id_fkey',
  })
  reviewedBy?: unknown;
}
