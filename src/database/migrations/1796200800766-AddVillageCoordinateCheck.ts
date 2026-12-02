import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddVillageCoordinateCheck1796200800766 implements MigrationInterface {
  name = 'AddVillageCoordinateCheck1796200800766';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Check existing records before adding the constraint.
    const invalidRows = (await queryRunner.query(`
      SELECT "id", "latitude", "longitude"
      FROM "villages"
      WHERE
        ("latitude" IS NULL AND "longitude" IS NOT NULL)
        OR ("latitude" IS NOT NULL AND "longitude" IS NULL)
        OR (
          "latitude" IS NOT NULL
          AND ("latitude" < -90 OR "latitude" > 90)
        )
        OR (
          "longitude" IS NOT NULL
          AND ("longitude" < -180 OR "longitude" > 180)
        )
      LIMIT 20
    `)) as unknown as Array<{
      id: string;
      latitude: number | null;
      longitude: number | null;
    }>;

    if (invalidRows.length > 0) {
      const countRows = (await queryRunner.query(`
        SELECT COUNT(*)::integer AS count
        FROM "villages"
        WHERE
          ("latitude" IS NULL AND "longitude" IS NOT NULL)
          OR ("latitude" IS NOT NULL AND "longitude" IS NULL)
          OR (
            "latitude" IS NOT NULL
            AND ("latitude" < -90 OR "latitude" > 90)
          )
          OR (
            "longitude" IS NOT NULL
            AND ("longitude" < -180 OR "longitude" > 180)
          )
      `)) as unknown as Array<{ count: number }>;
      const [{ count: invalidCount }] = countRows;
      const affected = invalidRows
        .map(
          (row) =>
            `{id=${row.id}, latitude=${row.latitude ?? 'NULL'}, longitude=${row.longitude ?? 'NULL'}}`,
        )
        .join(', ');

      throw new Error(
        `Cannot add chk_villages_coordinates: existing villages contain invalid coordinates. ` +
          `Review and repair these records before retrying the migration. ` +
          `Affected record count: ${invalidCount}. ` +
          `Affected records (up to 20): ${affected}`,
      );
    }

    await queryRunner.query(`
      ALTER TABLE "villages"
        ADD CONSTRAINT "chk_villages_coordinates"
        CHECK (
          ("latitude" IS NULL AND "longitude" IS NULL)
          OR (
            "latitude" IS NOT NULL
            AND "longitude" IS NOT NULL
            AND "latitude" BETWEEN -90 AND 90
            AND "longitude" BETWEEN -180 AND 180
          )
        )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "villages"
        DROP CONSTRAINT "chk_villages_coordinates"
    `);
  }
}
