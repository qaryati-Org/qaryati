import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { VerifiableEntity } from '../../../source';
import { FacilityType } from '../enums/facility-type.enum';

@Entity('facilities')
@Index('idx_facilities_village_id', ['villageId'])
@Index('idx_facilities_source_id', ['sourceId'])
@Index('uq_facilities_verified_identity', {
  synchronize: false,
})
@Check(
  'chk_facilities_coordinates',
  `(
    ("latitude" IS NULL AND "longitude" IS NULL)
    OR
    (
      "latitude" IS NOT NULL
      AND "longitude" IS NOT NULL
      AND "latitude" BETWEEN -90 AND 90
      AND "longitude" BETWEEN -180 AND 180
    )
  )`,
)
export class Facility extends VerifiableEntity {
  @ManyToOne('Village', { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'village_id',
    foreignKeyConstraintName: 'facilities_village_id_fkey',
  })
  village?: unknown;

  @Column({ name: 'village_id', type: 'uuid' })
  villageId!: string;

  @ManyToOne('Source', { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'source_id',
    foreignKeyConstraintName: 'facilities_source_id_fkey',
  })
  source?: unknown;

  @Column({ name: 'source_id', type: 'uuid' })
  sourceId!: string;

  @Column({ type: 'varchar', length: 150 })
  name!: string;

  @Column({
    type: 'enum',
    enum: FacilityType,
    enumName: 'facility_type',
  })
  type!: FacilityType;

  @Column({ type: 'text', nullable: true })
  description!: string | null;

  @Column({ type: 'text', nullable: true })
  address!: string | null;

  @Column({ type: 'double precision', nullable: true })
  latitude!: number | null;

  @Column({ type: 'double precision', nullable: true })
  longitude!: number | null;

  @ManyToOne('User', { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'reviewed_by_id',
    foreignKeyConstraintName: 'facilities_reviewed_by_id_fkey',
  })
  reviewedBy?: unknown;
}
