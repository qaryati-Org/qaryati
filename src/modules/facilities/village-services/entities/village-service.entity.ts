import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { VerifiableEntity } from '../../../source';
import { ServiceAvailability } from '../enums/service-availability.enum';
import { VillageServiceType } from '../enums/village-service-type.enum';

@Entity('village_services')
@Index('idx_village_services_village_id', ['villageId'])
@Index('idx_village_services_source_id', ['sourceId'])
@Index('uq_village_services_verified_identity', ['villageId', 'serviceType'], {
  unique: true,
  where: `"status" = 'VERIFIED'`,
})
export class VillageService extends VerifiableEntity {
  @ManyToOne('Village', { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'village_id',
    foreignKeyConstraintName: 'village_services_village_id_fkey',
  })
  village?: unknown;

  @Column({ name: 'village_id', type: 'uuid' })
  villageId!: string;

  @ManyToOne('Source', { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'source_id',
    foreignKeyConstraintName: 'village_services_source_id_fkey',
  })
  source?: unknown;

  @Column({ name: 'source_id', type: 'uuid' })
  sourceId!: string;

  @Column({
    name: 'service_type',
    type: 'enum',
    enum: VillageServiceType,
    enumName: 'village_service_type',
  })
  serviceType!: VillageServiceType;

  @Column({
    type: 'enum',
    enum: ServiceAvailability,
    enumName: 'service_availability',
  })
  availability!: ServiceAvailability;

  @Column({ type: 'varchar', length: 100, nullable: true })
  coverage!: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  quality!: string | null;

  @Column({ type: 'text', nullable: true })
  description!: string | null;

  @ManyToOne('User', { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'reviewed_by_id',
    foreignKeyConstraintName: 'village_services_reviewed_by_id_fkey',
  })
  reviewedBy?: unknown;
}
