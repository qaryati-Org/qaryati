import { MigrationInterface, QueryRunner } from 'typeorm';

// Structured location details for villages: a description of the position,
// elevation (m) and land area (km²). All nullable, because reliable values
// are not known for every village; the checks only reject impossible values.
export class AddVillageLocationDetails1796557798987 implements MigrationInterface {
  name = 'AddVillageLocationDetails1796557798987';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "villages" ADD "location_description" text`,
    );
    await queryRunner.query(`ALTER TABLE "villages" ADD "elevation_m" integer`);
    await queryRunner.query(
      `ALTER TABLE "villages" ADD "area_km2" double precision`,
    );
    await queryRunner.query(
      `ALTER TABLE "villages" ADD CONSTRAINT "chk_villages_area" CHECK ("area_km2" IS NULL OR "area_km2" > 0)`,
    );
    await queryRunner.query(
      `ALTER TABLE "villages" ADD CONSTRAINT "chk_villages_elevation" CHECK ("elevation_m" IS NULL OR "elevation_m" BETWEEN -500 AND 2000)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "villages" DROP CONSTRAINT "chk_villages_elevation"`,
    );
    await queryRunner.query(
      `ALTER TABLE "villages" DROP CONSTRAINT "chk_villages_area"`,
    );
    await queryRunner.query(`ALTER TABLE "villages" DROP COLUMN "area_km2"`);
    await queryRunner.query(`ALTER TABLE "villages" DROP COLUMN "elevation_m"`);
    await queryRunner.query(
      `ALTER TABLE "villages" DROP COLUMN "location_description"`,
    );
  }
}
