import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateFacilitiesTables1796200800765 implements MigrationInterface {
  name = 'CreateFacilitiesTables1796200800765';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "facility_type" AS ENUM (
        'SCHOOL',
        'HEALTH_CENTER',
        'HOSPITAL',
        'MOSQUE',
        'CHURCH',
        'LIBRARY',
        'PARK',
        'COMMUNITY_CENTER',
        'OTHER'
      )
    `);

    await queryRunner.query(`
      CREATE TYPE "village_service_type" AS ENUM (
        'WATER',
        'ELECTRICITY',
        'SEWAGE',
        'WASTE_COLLECTION',
        'INTERNET',
        'PUBLIC_TRANSPORT',
        'OTHER'
      )
    `);

    await queryRunner.query(`
      CREATE TYPE "service_availability" AS ENUM (
        'AVAILABLE',
        'PARTIAL',
        'UNAVAILABLE'
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "facilities" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "village_id" uuid NOT NULL,
        "source_id" uuid NOT NULL,
        "name" varchar(150) NOT NULL,
        "type" "facility_type" NOT NULL,
        "description" text,
        "address" text,
        "latitude" double precision,
        "longitude" double precision,
        "status" "verification_status" NOT NULL DEFAULT 'PENDING',
        "reviewed_at" timestamptz,
        "reviewed_by_id" uuid,
        "review_note" text,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "chk_facilities_coordinates"
          CHECK (
            ("latitude" IS NULL AND "longitude" IS NULL)
            OR (
              "latitude" IS NOT NULL
              AND "longitude" IS NOT NULL
              AND "latitude" BETWEEN -90 AND 90
              AND "longitude" BETWEEN -180 AND 180
            )
          ),
        CONSTRAINT "facilities_village_id_fkey"
          FOREIGN KEY ("village_id") REFERENCES "villages" ("id")
          ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT "facilities_source_id_fkey"
          FOREIGN KEY ("source_id") REFERENCES "sources" ("id")
          ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT "facilities_reviewed_by_id_fkey"
          FOREIGN KEY ("reviewed_by_id") REFERENCES "users" ("id")
          ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "village_services" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "village_id" uuid NOT NULL,
        "source_id" uuid NOT NULL,
        "service_type" "village_service_type" NOT NULL,
        "availability" "service_availability" NOT NULL,
        "coverage" varchar(100),
        "quality" varchar(100),
        "description" text,
        "status" "verification_status" NOT NULL DEFAULT 'PENDING',
        "reviewed_at" timestamptz,
        "reviewed_by_id" uuid,
        "review_note" text,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "village_services_village_id_fkey"
          FOREIGN KEY ("village_id") REFERENCES "villages" ("id")
          ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT "village_services_source_id_fkey"
          FOREIGN KEY ("source_id") REFERENCES "sources" ("id")
          ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT "village_services_reviewed_by_id_fkey"
          FOREIGN KEY ("reviewed_by_id") REFERENCES "users" ("id")
          ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "idx_facilities_village_id"
        ON "facilities" ("village_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_facilities_source_id"
        ON "facilities" ("source_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_village_services_village_id"
        ON "village_services" ("village_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_village_services_source_id"
        ON "village_services" ("source_id")
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_facilities_verified_identity"
        ON "facilities" (
          "village_id",
          "type",
          lower(btrim("name"))
        )
        WHERE "status" = 'VERIFIED'
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_village_services_verified_identity"
        ON "village_services" ("village_id", "service_type")
        WHERE "status" = 'VERIFIED'
    `);

    await queryRunner.query(`
      CREATE TRIGGER "audit_facilities"
        AFTER INSERT OR UPDATE OR DELETE ON "facilities"
        FOR EACH ROW EXECUTE FUNCTION audit_log_row()
    `);
    await queryRunner.query(`
      CREATE TRIGGER "audit_village_services"
        AFTER INSERT OR UPDATE OR DELETE ON "village_services"
        FOR EACH ROW EXECUTE FUNCTION audit_log_row()
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TRIGGER "audit_facilities" ON "facilities"`);
    await queryRunner.query(
      `DROP TRIGGER "audit_village_services" ON "village_services"`,
    );
    await queryRunner.query(`DROP TABLE "facilities"`);
    await queryRunner.query(`DROP TABLE "village_services"`);
    await queryRunner.query(`DROP TYPE "facility_type"`);
    await queryRunner.query(`DROP TYPE "village_service_type"`);
    await queryRunner.query(`DROP TYPE "service_availability"`);
  }
}
