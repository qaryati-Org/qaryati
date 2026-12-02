import { getMetadataArgsStorage } from 'typeorm';
import { EconomicActivity } from './economic-activity.entity';

const VERIFIED_ACTIVITY_INDEX_NAME =
  'uq_economic_activities_verified_village_category_norm_name';

describe('EconomicActivity entity metadata', () => {
  it('uses a PostgreSQL-safe name for the migration-managed verified index', () => {
    const index = getMetadataArgsStorage().indices.find(
      (metadata) =>
        metadata.target === EconomicActivity &&
        metadata.name === VERIFIED_ACTIVITY_INDEX_NAME,
    );

    expect(index).toBeDefined();
    expect(index?.name).toBe(VERIFIED_ACTIVITY_INDEX_NAME);
    expect(index?.synchronize).toBe(false);
    expect(
      Buffer.byteLength(VERIFIED_ACTIVITY_INDEX_NAME, 'utf8'),
    ).toBeLessThan(63);
  });
});
