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
  geocode(address: string): Promise<GeocodingResult | null>;
  geocodeCandidates?(address: string): Promise<GeocodingResult[]>;
}
