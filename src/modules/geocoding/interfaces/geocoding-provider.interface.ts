export interface GeocodingResult {
  latitude: number;
  longitude: number;
  displayName: string;
  administrativeAddress?: {
    state?: string;
    province?: string;
    county?: string;
    stateDistrict?: string;
  };
}

export interface GeocodingProvider {
  geocode(
    address: string,
    options?: { cache?: boolean },
  ): Promise<GeocodingResult | null>;

  geocodeCandidates?(address: string): Promise<GeocodingResult[]>;

  cacheSelectedCandidate?(address: string, result: GeocodingResult): void;
}
