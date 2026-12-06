import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  Unique,
} from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { Governorate } from './governorate.entity';
import { Municipality } from './municipality.entity';

// Village identity. Other modules (population, geography, heritage…)
// reference a village by `village_id` and own their tables.
// Constraint names match the migrations so `migration:generate` sees no drift.
@Entity('villages')
@Unique('uq_villages_governorate_name_ar', ['governorate', 'nameAr'])
@Check(
  'chk_villages_coordinates',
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
@Check(
  'chk_villages_elevation',
  `"elevation_m" IS NULL OR "elevation_m" BETWEEN -500 AND 2000`,
)
@Check('chk_villages_area', `"area_km2" IS NULL OR "area_km2" > 0`)
export class Village extends BaseEntity {
  @Column({ name: 'name_ar', length: 150 })
  nameAr!: string;

  @Column({ name: 'name_en', type: 'varchar', length: 150, nullable: true })
  nameEn!: string | null;

  // Documented meaning or origin of the village name, when known.
  @Column({ name: 'name_origin', type: 'text', nullable: true })
  nameOrigin!: string | null;

  @Column({ name: 'latitude', type: 'double precision', nullable: true })
  latitude!: number | null;

  @Column({ name: 'longitude', type: 'double precision', nullable: true })
  longitude!: number | null;

  // Structured location details, filled in when a reliable source has them.
  // Free text for the position relative to nearby places and landforms.
  @Column({ name: 'location_description', type: 'text', nullable: true })
  locationDescription!: string | null;

  // Metres above sea level. Negative near the Dead Sea (lowest point on land
  // is about -430 m); the range check only rejects impossible values.
  @Column({ name: 'elevation_m', type: 'integer', nullable: true })
  elevationM!: number | null;

  // Land area in square kilometres. double precision so the API returns a
  // number (numeric would come back from the driver as a string).
  @Column({ name: 'area_km2', type: 'double precision', nullable: true })
  areaKm2!: number | null;

  @ManyToOne(() => Governorate, (g) => g.villages, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'governorate_id',
    foreignKeyConstraintName: 'villages_governorate_id_fkey',
  })
  governorate!: Governorate;

  @Column({ name: 'governorate_id' })
  governorateId!: string;

  // Composite FK (municipality_id, governorate_id): the database itself
  // guarantees a village's municipality is in the village's governorate.
  // Write through `municipalityId` / `governorateId`, never by assigning
  // `municipality = null`, which would also null the shared governorate_id.
  @ManyToOne(() => Municipality, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn([
    {
      name: 'municipality_id',
      referencedColumnName: 'id',
      foreignKeyConstraintName: 'villages_municipality_same_governorate_fkey',
    },
    { name: 'governorate_id', referencedColumnName: 'governorateId' },
  ])
  municipality!: Municipality | null;

  @Index('idx_villages_municipality_id')
  @Column({ name: 'municipality_id', type: 'uuid', nullable: true })
  municipalityId!: string | null;
}
