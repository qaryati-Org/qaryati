import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateEconomyTables1796069301487 implements MigrationInterface {
  name = 'CreateEconomyTables1796069301487';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "economic_activity_category" AS ENUM (
        'AGRICULTURE',
        'LIVESTOCK',
        'INDUSTRY',
        'COMMERCE',
        'TOURISM',
        'HANDICRAFTS',
        'OTHER'
      )
    `);

    await queryRunner.query(`
      CREATE TYPE "economic_statistic_period_type" AS ENUM (
        'ANNUAL',
        'QUARTERLY',
        'MONTHLY'
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "economic_activities" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "village_id" uuid NOT NULL,
        "source_id" uuid NOT NULL,
        "name" varchar(150) NOT NULL,
        "category" "economic_activity_category" NOT NULL,
        "description" text,
        "status" "verification_status" NOT NULL DEFAULT 'PENDING',
        "reviewed_at" timestamptz,
        "reviewed_by_id" uuid,
        "review_note" text,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "economic_activities_village_id_fkey"
          FOREIGN KEY ("village_id") REFERENCES "villages" ("id")
          ON DELETE RESTRICT,
        CONSTRAINT "economic_activities_source_id_fkey"
          FOREIGN KEY ("source_id") REFERENCES "sources" ("id")
          ON DELETE RESTRICT,
        CONSTRAINT "economic_activities_reviewed_by_id_fkey"
          FOREIGN KEY ("reviewed_by_id") REFERENCES "users" ("id")
          ON DELETE RESTRICT
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "economic_statistics" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "village_id" uuid NOT NULL,
        "source_id" uuid NOT NULL,
        "indicator" varchar(100) NOT NULL,
        "value" numeric(18,4) NOT NULL,
        "unit" varchar(50) NOT NULL,
        "reference_year" integer NOT NULL,
        "period_type" "economic_statistic_period_type" NOT NULL,
        "period_number" integer,
        "description" text,
        "status" "verification_status" NOT NULL DEFAULT 'PENDING',
        "reviewed_at" timestamptz,
        "reviewed_by_id" uuid,
        "review_note" text,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "chk_economic_statistics_reference_year_range"
          CHECK ("reference_year" BETWEEN 1 AND 2100),
        CONSTRAINT "chk_economic_statistics_period_number"
          CHECK (
            ("period_type" = 'ANNUAL' AND "period_number" IS NULL) OR
            ("period_type" = 'QUARTERLY' AND "period_number" IS NOT NULL AND "period_number" BETWEEN 1 AND 4) OR
            ("period_type" = 'MONTHLY' AND "period_number" IS NOT NULL AND "period_number" BETWEEN 1 AND 12)
          ),
        CONSTRAINT "economic_statistics_village_id_fkey"
          FOREIGN KEY ("village_id") REFERENCES "villages" ("id")
          ON DELETE RESTRICT,
        CONSTRAINT "economic_statistics_source_id_fkey"
          FOREIGN KEY ("source_id") REFERENCES "sources" ("id")
          ON DELETE RESTRICT,
        CONSTRAINT "economic_statistics_reviewed_by_id_fkey"
          FOREIGN KEY ("reviewed_by_id") REFERENCES "users" ("id")
          ON DELETE RESTRICT
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "idx_economic_activities_village_id"
        ON "economic_activities" ("village_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_economic_activities_source_id"
        ON "economic_activities" ("source_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_economic_statistics_village_id"
        ON "economic_statistics" ("village_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_economic_statistics_source_id"
        ON "economic_statistics" ("source_id")
    `);

    // This is the database identity function; services should call it rather
    // than independently reproducing PostgreSQL's locale-sensitive lower().
    await queryRunner.query(`
      CREATE FUNCTION "economy_normalize_activity_name"(input_name text)
      RETURNS text
      LANGUAGE sql
      IMMUTABLE
      STRICT
      PARALLEL SAFE
      AS $function$
        SELECT normalize(
          lower(
            btrim(
              regexp_replace(
                normalize(input_name, NFC),
                '['
                  || chr(9) || chr(10) || chr(11) || chr(12) || chr(13)
                  || chr(32) || chr(133) || chr(160) || chr(5760)
                  || chr(8192) || chr(8193) || chr(8194) || chr(8195)
                  || chr(8196) || chr(8197) || chr(8198) || chr(8199)
                  || chr(8200) || chr(8201) || chr(8202) || chr(8232)
                  || chr(8233) || chr(8239) || chr(8287) || chr(12288)
                  || ']+',
                ' ',
                'g'
              )
            )
          ),
          NFC
        )
      $function$
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_economic_activities_verified_village_category_normalized_name"
        ON "economic_activities" (
          "village_id",
          "category",
          "economy_normalize_activity_name"("name")
        )
        WHERE "status" = 'VERIFIED'
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_economic_statistics_verified_village_indicator_period"
        ON "economic_statistics" (
          "village_id",
          "indicator",
          "reference_year",
          "period_type",
          "period_number"
        ) NULLS NOT DISTINCT
        WHERE "status" = 'VERIFIED'
    `);

    await queryRunner.query(`
      CREATE TRIGGER "audit_economic_activities"
        AFTER INSERT OR UPDATE OR DELETE ON "economic_activities"
        FOR EACH ROW EXECUTE FUNCTION audit_log_row()
    `);
    await queryRunner.query(`
      CREATE TRIGGER "audit_economic_statistics"
        AFTER INSERT OR UPDATE OR DELETE ON "economic_statistics"
        FOR EACH ROW EXECUTE FUNCTION audit_log_row()
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP TRIGGER "audit_economic_statistics" ON "economic_statistics"`,
    );
    await queryRunner.query(
      `DROP TRIGGER "audit_economic_activities" ON "economic_activities"`,
    );
    await queryRunner.query(`DROP TABLE "economic_statistics"`);
    await queryRunner.query(`DROP TABLE "economic_activities"`);
    await queryRunner.query(
      `DROP FUNCTION "economy_normalize_activity_name"(text)`,
    );
    await queryRunner.query(`DROP TYPE "economic_statistic_period_type"`);
    await queryRunner.query(`DROP TYPE "economic_activity_category"`);
  }
}
