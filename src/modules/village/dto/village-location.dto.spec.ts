import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateVillageDto } from './create-village.dto';
import { UpdateVillageDto } from './update-village.dto';
import { VillageResponseDto } from './village-response.dto';
import { Village } from '../entities/village.entity';

const createVillageDto = (values: object = {}) =>
  plainToInstance(CreateVillageDto, {
    nameAr: 'برقة',
    governorateId: '00000000-0000-4000-8000-000000000001',
    ...values,
  });

const updateVillageDto = (values: object) =>
  plainToInstance(UpdateVillageDto, values);

const invalidFields = async (dto: object) =>
  (await validate(dto)).map((error) => error.property);

describe('Village location details', () => {
  const valid = {
    locationDescription: 'On a hilltop north-west of the city of Nablus',
    elevationM: 570,
    areaKm2: 18.5,
  };

  it('accepts valid values in create and update DTOs', async () => {
    expect(await invalidFields(createVillageDto(valid))).toEqual([]);
    expect(await invalidFields(updateVillageDto(valid))).toEqual([]);
  });

  it('accepts omitted and null values, so they can be cleared', async () => {
    const cleared = {
      locationDescription: null,
      elevationM: null,
      areaKm2: null,
    };

    expect(await invalidFields(createVillageDto())).toEqual([]);
    expect(await invalidFields(createVillageDto(cleared))).toEqual([]);
    expect(await invalidFields(updateVillageDto(cleared))).toEqual([]);
  });

  it.each([
    ['elevation below the Dead Sea limit', { elevationM: -501 }, 'elevationM'],
    ['elevation above the limit', { elevationM: 2001 }, 'elevationM'],
    ['a fractional elevation', { elevationM: 570.5 }, 'elevationM'],
    ['a zero area', { areaKm2: 0 }, 'areaKm2'],
    ['a negative area', { areaKm2: -3 }, 'areaKm2'],
    ['an implausibly large area', { areaKm2: 1000.5 }, 'areaKm2'],
    ['more than three decimals of area', { areaKm2: 1.2345 }, 'areaKm2'],
    [
      'a blank description',
      { locationDescription: '   ' },
      'locationDescription',
    ],
    [
      'a too long description',
      { locationDescription: 'x'.repeat(2001) },
      'locationDescription',
    ],
  ])('rejects %s', async (_case, values, field) => {
    expect(await invalidFields(createVillageDto(values))).toContain(field);
    expect(await invalidFields(updateVillageDto(values))).toContain(field);
  });

  it('accepts the lowest and highest allowed elevations', async () => {
    expect(await invalidFields(createVillageDto({ elevationM: -500 }))).toEqual(
      [],
    );
    expect(await invalidFields(createVillageDto({ elevationM: 2000 }))).toEqual(
      [],
    );
  });

  it('trims the description', () => {
    expect(
      createVillageDto({ locationDescription: '  North of Nablus  ' })
        .locationDescription,
    ).toBe('North of Nablus');
  });

  it('maps the location details to the village response', () => {
    const village = {
      id: 'v-1',
      nameAr: 'برقة',
      nameEn: 'Burqa',
      nameOrigin: null,
      latitude: null,
      longitude: null,
      ...valid,
      governorate: { id: 'g-1', nameAr: 'نابلس', nameEn: 'Nablus' },
      municipality: null,
    } as Village;

    expect(VillageResponseDto.from(village)).toMatchObject(valid);
    expect(
      VillageResponseDto.from({
        ...village,
        locationDescription: null,
        elevationM: null,
        areaKm2: null,
      }),
    ).toMatchObject({
      locationDescription: null,
      elevationM: null,
      areaKm2: null,
    });
  });
});
