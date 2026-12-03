import { Injectable } from '@nestjs/common';
import { GeocodingResult } from '../interfaces/geocoding-provider.interface';

function parseAdministrativeAddress(
  value: unknown,
): GeocodingResult['administrativeAddress'] {
  if (typeof value !== 'object' || value === null) return undefined;
  const address = value as Record<string, unknown>;
  const read = (key: string): string | undefined => {
    const candidate = address[key];
    return typeof candidate === 'string' && candidate.trim().length > 0
      ? candidate.trim()
      : undefined;
  };
  const result = {
    state: read('state'),
    province: read('province'),
    county: read('county'),
    stateDistrict: read('state_district'),
  };
  return Object.values(result).some((value) => value !== undefined)
    ? result
    : undefined;
}

@Injectable()
export class NominatimResponseParser {
  parseMany(data: unknown): GeocodingResult[] {
    if (!Array.isArray(data)) {
      throw new Error('Invalid Nominatim response: expected an array');
    }

    return data.flatMap((result) => {
      if (typeof result !== 'object' || result === null) {
        return [];
      }
      const record = result as Record<string, unknown>;
      if (
        typeof record.lat !== 'string' ||
        typeof record.lon !== 'string' ||
        typeof record.display_name !== 'string'
      ) {
        return [];
      }
      const latitudeString = record.lat.trim();
      const longitudeString = record.lon.trim();
      const displayName = record.display_name.trim();
      if (
        latitudeString.length === 0 ||
        longitudeString.length === 0 ||
        displayName.length === 0
      ) {
        return [];
      }
      const latitude = Number(latitudeString);
      const longitude = Number(longitudeString);
      if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
      ) {
        return [];
      }
      return [
        {
          latitude,
          longitude,
          displayName,
          administrativeAddress: parseAdministrativeAddress(record.address),
        },
      ];
    });
  }

  parse(data: unknown): GeocodingResult | null {
    if (!Array.isArray(data)) {
      throw new Error('Invalid Nominatim response: expected an array');
    }

    if (data.length === 0) {
      return null;
    }

    const result: unknown = data[0];

    if (typeof result !== 'object' || result === null) {
      throw new Error('Invalid Nominatim response: invalid result structure');
    }

    const record = result as Record<string, unknown>;

    if (
      typeof record.lat !== 'string' ||
      typeof record.lon !== 'string' ||
      typeof record.display_name !== 'string'
    ) {
      throw new Error('Invalid Nominatim response: invalid result structure');
    }

    const latitudeString = record.lat.trim();
    const longitudeString = record.lon.trim();
    const displayName = record.display_name.trim();

    if (
      latitudeString.length === 0 ||
      longitudeString.length === 0 ||
      displayName.length === 0
    ) {
      throw new Error('Invalid Nominatim response: empty required fields');
    }

    const latitude = Number(latitudeString);
    const longitude = Number(longitudeString);

    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      throw new Error('Invalid Nominatim response: invalid coordinates');
    }

    return {
      latitude,
      longitude,
      displayName,
      administrativeAddress: parseAdministrativeAddress(record.address),
    };
  }
}
