import {
  ConflictException,
  Inject,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import { GEOCODING_PROVIDER } from '../geocoding/interfaces/geocoding.tokens';
import type {
  GeocodingProvider,
  GeocodingResult,
} from '../geocoding/interfaces/geocoding-provider.interface';
import { NearbyVillagesQueryDto } from './dto/nearby-villages-query.dto';
import { NearbyVillagesResponseDto } from './dto/nearby-village-response.dto';
import { VillageResponseDto } from '../village/dto/village-response.dto';
import { VillageService } from '../village/village.service';

@Injectable()
export class GeographyService {
  constructor(
    private readonly villageService: VillageService,
    @Inject(GEOCODING_PROVIDER)
    private readonly geocodingProvider: GeocodingProvider,
  ) {}

  async geocodeVillage(id: string): Promise<VillageResponseDto> {
    const village = await this.villageService.findOne(id);

    if (village.latitude !== null || village.longitude !== null) {
      throw new ConflictException(`Village ${id} already has coordinates`);
    }

    const address = `${village.nameEn ?? village.nameAr}, ${village.governorate.nameEn}, Palestine`;
    const governorateName = village.governorate.nameEn;

    let candidates = this.geocodingProvider.geocodeCandidates
      ? await this.geocodingProvider.geocodeCandidates(address)
      : [];

    if (!Array.isArray(candidates)) {
      candidates = [];
    }

    if (candidates.length === 0) {
      const result = await this.geocodingProvider.geocode(address, {
        cache: false,
      });
      candidates = result === null ? [] : [result];
    }

    if (candidates.length === 0) {
      throw new UnprocessableEntityException(
        `No location could be resolved for village ${id}`,
      );
    }

    const governorateResult = this.findConsistentGovernorateCandidate(
      candidates,
      governorateName,
      village.governorate.nameAr,
    );

    if (!governorateResult) {
      throw new UnprocessableEntityException(
        `Resolved location is not consistent with governorate ${governorateName}`,
      );
    }

    this.geocodingProvider.cacheSelectedCandidate?.(address, governorateResult);

    await this.villageService.setCoordinatesIfNull(
      id,
      governorateResult.latitude,
      governorateResult.longitude,
    );

    return this.villageService.findOne(id);
  }

  async findNearbyVillages(
    id: string,
    query: NearbyVillagesQueryDto,
  ): Promise<NearbyVillagesResponseDto> {
    const referenceVillage = await this.villageService.findOne(id);

    if (
      referenceVillage.latitude === null ||
      referenceVillage.longitude === null
    ) {
      throw new UnprocessableEntityException(
        `Village ${id} does not have stored coordinates`,
      );
    }

    return this.villageService.findNearby(
      id,
      referenceVillage.latitude,
      referenceVillage.longitude,
      query.radius,
    );
  }

  private findConsistentGovernorateCandidate(
    candidates: GeocodingResult[],
    governorateNameEn: string,
    governorateNameAr: string,
  ): GeocodingResult | undefined {
    const normalize = (value: string): string =>
      value
        .normalize('NFKC')
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim()
        .toLocaleLowerCase();

    const acceptedNames = new Set(
      [governorateNameEn, governorateNameAr]
        .filter((name) => name.trim().length > 0)
        .map(normalize),
    );

    const matches = candidates.filter((candidate) => {
      const address = candidate.administrativeAddress;

      if (!address) {
        const displayName = normalize(candidate.displayName);

        return [...acceptedNames].some((name) => displayName.includes(name));
      }

      const structuredNames = [
        address.state,
        address.province,
        address.county,
        address.stateDistrict,
      ].filter((name): name is string => name !== undefined);

      return structuredNames.some((name) => {
        const normalizedName = normalize(name);

        return [...acceptedNames].some(
          (acceptedName) =>
            normalizedName === acceptedName ||
            normalizedName.startsWith(`${acceptedName} `),
        );
      });
    });

    // Nominatim sorts candidates by relevance.
    // Return the first candidate matching the expected governorate.
    return matches[0];
  }
}
