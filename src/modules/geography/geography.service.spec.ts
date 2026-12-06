import {
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { GEOCODING_PROVIDER } from '../geocoding/interfaces/geocoding.tokens';
import type { GeocodingProvider } from '../geocoding/interfaces/geocoding-provider.interface';
import { VillageResponseDto } from '../village/dto/village-response.dto';
import { VillageService } from '../village/village.service';
import { GeographyService } from './geography.service';

const VILLAGE_ID = '00000000-0000-4000-8000-000000000001';

const villageResponse = (
  overrides: Partial<VillageResponseDto> = {},
): VillageResponseDto => ({
  id: VILLAGE_ID,
  nameAr: 'برقة',
  nameEn: 'Burqa',
  nameOrigin: null,
  latitude: null,
  longitude: null,
  locationDescription: null,
  elevationM: null,
  areaKm2: null,
  governorate: {
    id: '00000000-0000-4000-8000-000000000002',
    nameAr: 'نابلس',
    nameEn: 'Nablus',
  },
  municipality: null,
  ...overrides,
});

describe('GeographyService', () => {
  let service: GeographyService;
  let villageService: {
    findOne: jest.Mock;
    update: jest.Mock;
    setCoordinatesIfNull: jest.Mock;
    findNearby: jest.Mock;
  };
  let geocodingProvider: jest.Mocked<GeocodingProvider>;
  let geocodeMock: jest.Mock;
  let geocodeCandidatesMock: jest.Mock;
  let cacheSelectedCandidateMock: jest.Mock;
  let moduleRef: TestingModule;

  beforeEach(async () => {
    villageService = {
      findOne: jest.fn(),
      update: jest.fn(),
      setCoordinatesIfNull: jest.fn().mockResolvedValue(undefined),
      findNearby: jest.fn().mockResolvedValue({ data: [] }),
    };

    geocodeMock = jest.fn();
    geocodeCandidatesMock = jest.fn();
    cacheSelectedCandidateMock = jest.fn();

    geocodingProvider = {
      geocode: geocodeMock,
      geocodeCandidates: geocodeCandidatesMock,
      cacheSelectedCandidate: cacheSelectedCandidateMock,
    };

    geocodeCandidatesMock.mockResolvedValue([]);

    moduleRef = await Test.createTestingModule({
      providers: [
        GeographyService,
        { provide: VillageService, useValue: villageService },
        { provide: GEOCODING_PROVIDER, useValue: geocodingProvider },
      ],
    }).compile();

    service = moduleRef.get(GeographyService);
  });

  afterEach(async () => {
    await moduleRef.close();
  });

  it('geocodes and persists a village using its English names', async () => {
    const village = villageResponse();
    const updatedVillage = villageResponse({
      latitude: 32.2211,
      longitude: 35.2544,
    });

    villageService.findOne
      .mockResolvedValueOnce(village)
      .mockResolvedValueOnce(updatedVillage);

    geocodingProvider.geocode.mockResolvedValue({
      latitude: 32.2211,
      longitude: 35.2544,
      displayName: 'Burqa, Nablus, Palestine',
    });

    geocodeCandidatesMock.mockResolvedValue([
      {
        latitude: 32.2211,
        longitude: 35.2544,
        displayName: 'Burqa, Nablus, Palestine',
      },
    ]);

    await expect(service.geocodeVillage(VILLAGE_ID)).resolves.toBe(
      updatedVillage,
    );

    expect(villageService.findOne).toHaveBeenNthCalledWith(1, VILLAGE_ID);
    expect(geocodeCandidatesMock).toHaveBeenCalledWith(
      'Burqa, Nablus, Palestine',
    );
    expect(villageService.setCoordinatesIfNull).toHaveBeenCalledWith(
      VILLAGE_ID,
      32.2211,
      35.2544,
    );
    expect(villageService.findOne).toHaveBeenNthCalledWith(2, VILLAGE_ID);
    expect(villageService.update).not.toHaveBeenCalled();
  });

  it('rejects when another request sets coordinates first', async () => {
    villageService.findOne.mockResolvedValue(villageResponse());

    geocodingProvider.geocode.mockResolvedValue({
      latitude: 32.2211,
      longitude: 35.2544,
      displayName: 'Burqa, Nablus, Palestine',
    });

    villageService.setCoordinatesIfNull.mockRejectedValue(
      new ConflictException(
        `Village ${VILLAGE_ID} coordinates changed while geocoding`,
      ),
    );

    await expect(service.geocodeVillage(VILLAGE_ID)).rejects.toBeInstanceOf(
      ConflictException,
    );

    expect(villageService.findOne).toHaveBeenCalledTimes(1);
    expect(villageService.update).not.toHaveBeenCalled();
  });

  it('uses the Arabic village name when the English name is null', async () => {
    villageService.findOne
      .mockResolvedValueOnce(villageResponse({ nameEn: null }))
      .mockResolvedValueOnce(
        villageResponse({
          nameEn: null,
          latitude: 32.2211,
          longitude: 35.2544,
        }),
      );

    geocodingProvider.geocode.mockResolvedValue({
      latitude: 32.2211,
      longitude: 35.2544,
      displayName: 'برقة, Nablus, Palestine',
    });

    geocodeCandidatesMock.mockResolvedValue([
      {
        latitude: 32.2211,
        longitude: 35.2544,
        displayName: 'برقة, Nablus, Palestine',
      },
    ]);

    await service.geocodeVillage(VILLAGE_ID);

    expect(geocodeCandidatesMock).toHaveBeenCalledWith(
      'برقة, Nablus, Palestine',
    );
  });

  it('matches candidates using structured Nominatim administrative data', async () => {
    villageService.findOne
      .mockResolvedValueOnce(villageResponse())
      .mockResolvedValueOnce(
        villageResponse({ latitude: 32.2211, longitude: 35.2544 }),
      );

    geocodeCandidatesMock.mockResolvedValue([
      {
        latitude: 31.9,
        longitude: 35.2,
        displayName: 'Burqa, Ramallah, Palestine',
        administrativeAddress: { state: 'Ramallah' },
      },
      {
        latitude: 32.2211,
        longitude: 35.2544,
        displayName: 'Burqa, Palestine',
        administrativeAddress: { state: 'Nablus', county: 'Nablus' },
      },
    ]);

    await expect(service.geocodeVillage(VILLAGE_ID)).resolves.toBeDefined();

    expect(villageService.setCoordinatesIfNull).toHaveBeenCalledWith(
      VILLAGE_ID,
      32.2211,
      35.2544,
    );
  });

  it('selects the first candidate when multiple candidates match the governorate', async () => {
    const firstCandidate = {
      latitude: 32.1,
      longitude: 35.2,
      displayName: 'Burqa, Nablus, Palestine',
      administrativeAddress: { state: 'Nablus' },
    };

    const secondCandidate = {
      latitude: 32.2,
      longitude: 35.3,
      displayName: 'Burqa, Nablus, Palestine',
      administrativeAddress: { county: 'Nablus Governorate' },
    };

    villageService.findOne
      .mockResolvedValueOnce(villageResponse())
      .mockResolvedValueOnce(
        villageResponse({
          latitude: firstCandidate.latitude,
          longitude: firstCandidate.longitude,
        }),
      );

    geocodeCandidatesMock.mockResolvedValue([firstCandidate, secondCandidate]);

    await service.geocodeVillage(VILLAGE_ID);

    expect(villageService.setCoordinatesIfNull).toHaveBeenCalledWith(
      VILLAGE_ID,
      firstCandidate.latitude,
      firstCandidate.longitude,
    );
    expect(cacheSelectedCandidateMock).toHaveBeenCalledWith(
      'Burqa, Nablus, Palestine',
      firstCandidate,
    );
    expect(cacheSelectedCandidateMock).not.toHaveBeenCalledWith(
      'Burqa, Nablus, Palestine',
      secondCandidate,
    );
  });

  it('rejects candidates with missing administrative data when display text does not match', async () => {
    villageService.findOne.mockResolvedValue(villageResponse());

    geocodeCandidatesMock.mockResolvedValue([
      {
        latitude: 32.1,
        longitude: 35.2,
        displayName: 'Burqa, Palestine',
      },
    ]);

    await expect(service.geocodeVillage(VILLAGE_ID)).rejects.toBeInstanceOf(
      UnprocessableEntityException,
    );
    expect(cacheSelectedCandidateMock).not.toHaveBeenCalled();
    expect(villageService.setCoordinatesIfNull).not.toHaveBeenCalled();
  });

  it('rejects villages that already have both coordinates', async () => {
    villageService.findOne.mockResolvedValue(
      villageResponse({ latitude: 32.2, longitude: 35.2 }),
    );

    await expect(service.geocodeVillage(VILLAGE_ID)).rejects.toBeInstanceOf(
      ConflictException,
    );

    expect(geocodeMock).not.toHaveBeenCalled();
    expect(villageService.setCoordinatesIfNull).not.toHaveBeenCalled();
    expect(villageService.update).not.toHaveBeenCalled();
  });

  it('rejects villages with latitude but no longitude', async () => {
    villageService.findOne.mockResolvedValue(
      villageResponse({ latitude: 32.2, longitude: null }),
    );

    await expect(service.geocodeVillage(VILLAGE_ID)).rejects.toBeInstanceOf(
      ConflictException,
    );

    expect(geocodeMock).not.toHaveBeenCalled();
    expect(villageService.setCoordinatesIfNull).not.toHaveBeenCalled();
    expect(villageService.update).not.toHaveBeenCalled();
  });

  it('rejects villages with longitude but no latitude', async () => {
    villageService.findOne.mockResolvedValue(
      villageResponse({ latitude: null, longitude: 35.2 }),
    );

    await expect(service.geocodeVillage(VILLAGE_ID)).rejects.toBeInstanceOf(
      ConflictException,
    );

    expect(geocodeMock).not.toHaveBeenCalled();
    expect(villageService.update).not.toHaveBeenCalled();
    expect(villageService.setCoordinatesIfNull).not.toHaveBeenCalled();
  });

  it('rejects when geocoding does not resolve a location', async () => {
    villageService.findOne.mockResolvedValue(villageResponse());
    geocodingProvider.geocode.mockResolvedValue(null);
    geocodeCandidatesMock.mockResolvedValue([]);

    await expect(service.geocodeVillage(VILLAGE_ID)).rejects.toBeInstanceOf(
      UnprocessableEntityException,
    );

    expect(villageService.setCoordinatesIfNull).not.toHaveBeenCalled();
    expect(villageService.update).not.toHaveBeenCalled();
  });

  it('propagates the village not-found exception without geocoding', async () => {
    const error = new NotFoundException('Village not found');
    villageService.findOne.mockRejectedValue(error);

    await expect(service.geocodeVillage(VILLAGE_ID)).rejects.toBe(error);

    expect(geocodeMock).not.toHaveBeenCalled();
    expect(villageService.setCoordinatesIfNull).not.toHaveBeenCalled();
  });

  it('propagates unexpected geocoding provider errors', async () => {
    const error = new Error('Provider failed');
    villageService.findOne.mockResolvedValue(villageResponse());
    geocodingProvider.geocode.mockRejectedValue(error);

    await expect(service.geocodeVillage(VILLAGE_ID)).rejects.toBe(error);

    expect(villageService.setCoordinatesIfNull).not.toHaveBeenCalled();
    expect(villageService.update).not.toHaveBeenCalled();
  });

  describe('findNearbyVillages', () => {
    it('uses the reference village coordinates and radius in the VillageService query', async () => {
      villageService.findOne.mockResolvedValue(
        villageResponse({ latitude: 32.2, longitude: 35.25 }),
      );
      villageService.findNearby.mockResolvedValue({ data: [] });

      await service.findNearbyVillages(VILLAGE_ID, { radius: 25 });

      expect(villageService.findOne).toHaveBeenCalledWith(VILLAGE_ID);
      expect(villageService.findNearby).toHaveBeenCalledWith(
        VILLAGE_ID,
        32.2,
        35.25,
        25,
      );
    });

    it('maps raw results in database order', async () => {
      villageService.findOne.mockResolvedValue(
        villageResponse({ latitude: 32.2, longitude: 35.25 }),
      );

      villageService.findNearby.mockResolvedValue({
        data: [
          {
            id: 'v-closer',
            nameAr: 'قرية أقرب',
            nameEn: 'Closer Village',
            latitude: 32.21,
            longitude: 35.26,
            distanceKm: 1.5,
          },
          {
            id: 'v-farther',
            nameAr: 'قرية أبعد',
            nameEn: null,
            latitude: 32.3,
            longitude: 35.35,
            distanceKm: 12.75,
          },
        ],
      });

      const result = await service.findNearbyVillages(VILLAGE_ID, {
        radius: 20,
      });

      expect(result.data).toEqual([
        {
          id: 'v-closer',
          nameAr: 'قرية أقرب',
          nameEn: 'Closer Village',
          latitude: 32.21,
          longitude: 35.26,
          distanceKm: 1.5,
        },
        {
          id: 'v-farther',
          nameAr: 'قرية أبعد',
          nameEn: null,
          latitude: 32.3,
          longitude: 35.35,
          distanceKm: 12.75,
        },
      ]);
    });

    it('returns an empty data array when no villages match', async () => {
      villageService.findOne.mockResolvedValue(
        villageResponse({ latitude: 32.2, longitude: 35.25 }),
      );
      villageService.findNearby.mockResolvedValue({ data: [] });

      await expect(
        service.findNearbyVillages(VILLAGE_ID, { radius: 10 }),
      ).resolves.toEqual({ data: [] });
    });

    it('propagates not-found errors from VillageService', async () => {
      const error = new NotFoundException('Village not found');
      villageService.findOne.mockRejectedValue(error);

      await expect(
        service.findNearbyVillages(VILLAGE_ID, { radius: 10 }),
      ).rejects.toBe(error);
    });

    it.each([
      ['latitude', { latitude: null, longitude: 35.25 }],
      ['longitude', { latitude: 32.2, longitude: null }],
    ])(
      'rejects a reference village with null %s',
      async (_coordinate, coordinates) => {
        villageService.findOne.mockResolvedValue(villageResponse(coordinates));

        await expect(
          service.findNearbyVillages(VILLAGE_ID, { radius: 10 }),
        ).rejects.toBeInstanceOf(UnprocessableEntityException);
      },
    );
  });
});
