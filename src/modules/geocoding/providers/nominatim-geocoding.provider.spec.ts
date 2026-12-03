import {
  BadGatewayException,
  BadRequestException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  HttpNetworkError,
  HttpResponseError,
} from '../http/http-client.errors';
import { HttpClient, HttpResponse } from '../interfaces/http-client.interface';
import { GeocodingResult } from '../interfaces/geocoding-provider.interface';
import { GeocodingCacheService } from '../cache/geocoding-cache.service';
import { GeocodingRetryService } from '../services/geocoding-retry.service';
import type { AppConfig } from '../../../config/configuration';
import { NominatimGeocodingProvider } from './nominatim-geocoding.provider';
import { NominatimResponseParser } from './nominatim-response.parser';
import { NominatimRetryPolicy } from './nominatim-retry.policy';

describe('NominatimGeocodingProvider', () => {
  let provider: NominatimGeocodingProvider;
  let httpClient: jest.Mocked<HttpClient>;
  let responseParser: NominatimResponseParser;
  let retryService: GeocodingRetryService;
  let retryPolicy: NominatimRetryPolicy;
  let cacheService: GeocodingCacheService;
  let configService: ConfigService<AppConfig, true>;

  let httpGetMock: jest.Mock;
  let parseMock: jest.Mock;
  let executeMock: jest.Mock;
  let cacheGetMock: jest.Mock;
  let cacheSetMock: jest.Mock;
  let configGetMock: jest.Mock;

  const geocodingConfig: AppConfig['geocoding'] = {
    baseUrl: 'https://nominatim.openstreetmap.org',
    userAgent: 'Qaryati/1.0 (contact: developer@example.com)',
    timeoutMs: 3000,
    maxRetries: 2,
    cacheTtlMs: 86400000,
    cacheMaxEntries: 1000,
  };

  const mockApiResponse = [
    {
      lat: '32.2211',
      lon: '35.2544',
      display_name: 'Nablus, Palestine',
    },
  ];

  const mockGeocodingResult: GeocodingResult = {
    latitude: 32.2211,
    longitude: 35.2544,
    displayName: 'Nablus, Palestine',
  };

  const createResponse = (data: unknown): HttpResponse => ({
    status: 200,
    headers: new Headers(),
    json: jest.fn().mockResolvedValue(data),
  });

  const captureRejection = async (
    promise: Promise<unknown>,
  ): Promise<unknown> => {
    try {
      await promise;
    } catch (error) {
      return error;
    }

    throw new Error('Expected promise to reject');
  };

  beforeEach(() => {
    httpGetMock = jest.fn();

    httpClient = {
      get: httpGetMock,
    };

    parseMock = jest.fn();

    responseParser = {
      parse: parseMock,
      parseMany: jest.fn().mockImplementation((data: unknown[]) =>
        data.map((item: unknown) => {
          const record = item as Record<string, string>;
          return {
            latitude: Number(record.lat),
            longitude: Number(record.lon),
            displayName: record.display_name,
          };
        }),
      ),
    };

    executeMock = jest.fn(
      async <T>(operation: () => Promise<T>): Promise<T> => {
        return operation();
      },
    );

    retryService = {
      execute: executeMock,
    } as unknown as GeocodingRetryService;

    cacheGetMock = jest.fn().mockReturnValue(null);
    cacheSetMock = jest.fn();

    cacheService = {
      get: cacheGetMock,
      set: cacheSetMock,
      clear: jest.fn(),
    } as unknown as GeocodingCacheService;

    configGetMock = jest.fn().mockReturnValue(geocodingConfig);
    configService = {
      get: configGetMock,
    } as unknown as ConfigService<AppConfig, true>;
    retryPolicy = new NominatimRetryPolicy(configService);

    provider = new NominatimGeocodingProvider(
      httpClient,
      responseParser,
      retryService,
      retryPolicy,
      cacheService,
      configService,
    );
  });

  it('successfully geocodes an address', async () => {
    httpGetMock.mockResolvedValue(createResponse(mockApiResponse));

    parseMock.mockReturnValue(mockGeocodingResult);

    const result = await provider.geocode('Nablus, Palestine');

    expect(result).toEqual(mockGeocodingResult);
  });

  it('returns null when no results are found', async () => {
    const warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();

    httpGetMock.mockResolvedValue(createResponse([]));

    parseMock.mockReturnValue(null);

    const result = await provider.geocode('Unknown Location');

    expect(result).toBeNull();
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it('constructs the correct URL and request options', async () => {
    httpGetMock.mockResolvedValue(createResponse(mockApiResponse));

    parseMock.mockReturnValue(mockGeocodingResult);

    await provider.geocode('Nablus, Palestine');

    expect(httpGetMock).toHaveBeenCalledTimes(1);

    const [url, options] = httpGetMock.mock.calls[0];

    expect(url).toBeInstanceOf(URL);
    expect(url.origin).toBe('https://nominatim.openstreetmap.org');
    expect(url.pathname).toBe('/search');

    expect(url.searchParams.get('q')).toBe('Nablus, Palestine');
    expect(url.searchParams.get('format')).toBe('jsonv2');
    expect(url.searchParams.get('addressdetails')).toBe('1');
    expect(url.searchParams.get('limit')).toBe('5');
    expect(url.searchParams.get('countrycodes')).toBe('ps');

    expect(options).toEqual({
      headers: {
        'User-Agent': 'Qaryati/1.0 (contact: developer@example.com)',
      },
      timeoutMs: 3000,
    });
  });

  it('requests address details when searching geocoding candidates', async () => {
    httpGetMock.mockResolvedValue(createResponse(mockApiResponse));

    await provider.geocodeCandidates('Nablus, Palestine');

    const [url] = httpGetMock.mock.calls[0];
    expect(url.searchParams.get('addressdetails')).toBe('1');
  });

  it('uses the configured base URL, User-Agent, and timeout', async () => {
    configGetMock.mockReturnValue({
      ...geocodingConfig,
      baseUrl: 'https://geocoder.example.test',
      userAgent: 'TestGeocoder/2.0',
      timeoutMs: 1250,
    });
    httpGetMock.mockResolvedValue(createResponse(mockApiResponse));
    parseMock.mockReturnValue(mockGeocodingResult);

    await provider.geocode('Nablus, Palestine');

    const [url, options] = httpGetMock.mock.calls[0];

    expect(url.origin).toBe('https://geocoder.example.test');
    expect(options).toEqual({
      headers: {
        'User-Agent': 'TestGeocoder/2.0',
      },
      timeoutMs: 1250,
    });
  });

  it('passes the HTTP response data to the response parser', async () => {
    httpGetMock.mockResolvedValue(createResponse(mockApiResponse));

    parseMock.mockReturnValue(mockGeocodingResult);

    await provider.geocode('Nablus, Palestine');

    expect(parseMock).toHaveBeenCalledWith(mockApiResponse);
    expect(parseMock).toHaveBeenCalledTimes(1);
  });

  it('uses the retry service with the configured retry policy', async () => {
    httpGetMock.mockResolvedValue(createResponse(mockApiResponse));

    parseMock.mockReturnValue(mockGeocodingResult);

    await provider.geocode('Nablus, Palestine');

    expect(executeMock).toHaveBeenCalledTimes(1);

    expect(executeMock).toHaveBeenCalledWith(expect.any(Function), retryPolicy);
  });

  it('maps network and timeout errors to service unavailable', async () => {
    const warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    const error = new HttpNetworkError('Request timed out');

    httpGetMock.mockRejectedValue(error);

    const rejection = await captureRejection(
      provider.geocode('Nablus, Palestine'),
    );

    expect(rejection).toBeInstanceOf(ServiceUnavailableException);
    if (rejection instanceof ServiceUnavailableException) {
      expect(rejection.getStatus()).toBe(503);
      expect(rejection.message).toBe('Geocoding provider is unavailable');
    }
    expect(warnSpy).toHaveBeenCalled();
    expect(cacheSetMock).not.toHaveBeenCalled();
  });

  it('maps an exhausted HTTP 429 response to service unavailable', async () => {
    const warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    const error = new HttpResponseError(
      429,
      new Headers({ 'Retry-After': '1' }),
    );
    const realRetryService = new GeocodingRetryService();
    const executeSpy = jest.spyOn(realRetryService, 'execute');
    const delaySpy = jest.spyOn(retryPolicy, 'getDelay').mockReturnValue(0);
    provider = new NominatimGeocodingProvider(
      httpClient,
      responseParser,
      realRetryService,
      retryPolicy,
      cacheService,
      configService,
    );
    httpGetMock.mockRejectedValue(error);

    const rejection = await captureRejection(
      provider.geocode('Nablus, Palestine'),
    );

    expect(rejection).toBeInstanceOf(ServiceUnavailableException);
    if (rejection instanceof ServiceUnavailableException) {
      expect(rejection.getStatus()).toBe(503);
      expect(rejection.message).toBe('Geocoding provider is unavailable');
    }
    expect(executeSpy).toHaveBeenCalledTimes(1);
    expect(delaySpy).toHaveBeenCalledTimes(2);
    expect(httpGetMock).toHaveBeenCalledTimes(3);
    expect(warnSpy).toHaveBeenCalled();
    expect(cacheSetMock).not.toHaveBeenCalled();
  });

  it('maps other upstream HTTP failures to bad gateway', async () => {
    const warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    executeMock.mockRejectedValue(new HttpResponseError(500, new Headers()));

    const rejection = await captureRejection(
      provider.geocode('Nablus, Palestine'),
    );

    expect(rejection).toBeInstanceOf(BadGatewayException);
    if (rejection instanceof BadGatewayException) {
      expect(rejection.getStatus()).toBe(502);
      expect(rejection.message).toBe('Geocoding provider request failed');
    }
    expect(warnSpy).toHaveBeenCalled();
    expect(cacheSetMock).not.toHaveBeenCalled();
  });

  it('maps response parser errors to bad gateway', async () => {
    const warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    const error = new Error('Invalid response');

    httpGetMock.mockResolvedValue(createResponse(mockApiResponse));

    parseMock.mockImplementation(() => {
      throw error;
    });

    const rejection = await captureRejection(
      provider.geocode('Nablus, Palestine'),
    );

    expect(rejection).toBeInstanceOf(BadGatewayException);
    if (rejection instanceof BadGatewayException) {
      expect(rejection.getStatus()).toBe(502);
      expect(rejection.message).toBe('Geocoding provider request failed');
    }
    expect(warnSpy).toHaveBeenCalled();
    expect(cacheSetMock).not.toHaveBeenCalled();
  });

  it('returns a cached result without making an HTTP request', async () => {
    cacheGetMock.mockReturnValue(mockGeocodingResult);

    const result = await provider.geocode('Nablus, Palestine');

    expect(result).toEqual(mockGeocodingResult);
    expect(httpGetMock).not.toHaveBeenCalled();
    expect(executeMock).not.toHaveBeenCalled();
    expect(parseMock).not.toHaveBeenCalled();
  });

  it('uses a normalized address as the cache key', async () => {
    httpGetMock.mockResolvedValue(createResponse(mockApiResponse));

    parseMock.mockReturnValue(mockGeocodingResult);

    await provider.geocode('  Nablus,   Palestine  ');

    expect(cacheGetMock).toHaveBeenCalledWith('nablus, palestine');
  });

  it('caches a successful geocoding result', async () => {
    httpGetMock.mockResolvedValue(createResponse(mockApiResponse));

    parseMock.mockReturnValue(mockGeocodingResult);

    await provider.geocode('Nablus, Palestine');

    expect(cacheSetMock).toHaveBeenCalledTimes(1);
    expect(cacheSetMock).toHaveBeenCalledWith(
      'nablus, palestine',
      mockGeocodingResult,
    );
  });

  it('does not cache null results', async () => {
    httpGetMock.mockResolvedValue(createResponse([]));

    parseMock.mockReturnValue(null);

    const result = await provider.geocode('Unknown Location');

    expect(result).toBeNull();
    expect(cacheSetMock).not.toHaveBeenCalled();
  });

  it('does not cache a geocoding result when caching is disabled', async () => {
    httpGetMock.mockResolvedValue(createResponse(mockApiResponse));

    parseMock.mockReturnValue(mockGeocodingResult);

    const result = await provider.geocode('Nablus, Palestine', {
      cache: false,
    });

    expect(result).toEqual(mockGeocodingResult);
    expect(cacheSetMock).not.toHaveBeenCalled();
  });

  it('rejects an empty address', async () => {
    const result = provider.geocode('   ');

    await expect(result).rejects.toBeInstanceOf(BadRequestException);
    await expect(result).rejects.toThrow('Address must not be empty');

    expect(cacheGetMock).not.toHaveBeenCalled();
    expect(httpGetMock).not.toHaveBeenCalled();
  });

  it('rejects an empty address in candidate search', async () => {
    await expect(provider.geocodeCandidates('   ')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(cacheGetMock).not.toHaveBeenCalled();
    expect(httpGetMock).not.toHaveBeenCalled();
  });

  it('uses the normalized cache entry for candidate search', async () => {
    cacheGetMock.mockReturnValue(mockGeocodingResult);

    await expect(
      provider.geocodeCandidates('  Nablus,   Palestine  '),
    ).resolves.toEqual([mockGeocodingResult]);

    expect(cacheGetMock).toHaveBeenCalledWith('nablus, palestine');
    expect(httpGetMock).not.toHaveBeenCalled();
    expect(executeMock).not.toHaveBeenCalled();
  });

  it('does not cache candidates before they are validated', async () => {
    const candidates: GeocodingResult[] = [
      {
        latitude: 32.1,
        longitude: 35.2,
        displayName: 'Candidate A',
        administrativeAddress: { state: 'Wrong Governorate' },
      },
      {
        latitude: 32.2,
        longitude: 35.3,
        displayName: 'Candidate B',
        administrativeAddress: { state: 'Nablus' },
      },
    ];

    (responseParser.parseMany as jest.Mock).mockReturnValue(candidates);
    httpGetMock.mockResolvedValue(createResponse(mockApiResponse));

    await expect(
      provider.geocodeCandidates('Nablus, Palestine'),
    ).resolves.toEqual(candidates);

    expect(cacheSetMock).not.toHaveBeenCalled();
  });

  it('caches the selected candidate using the normalized address', () => {
    const selectedCandidate: GeocodingResult = {
      latitude: 32.2,
      longitude: 35.3,
      displayName: 'Candidate B',
      administrativeAddress: { state: 'Nablus' },
    };

    provider.cacheSelectedCandidate(
      '  Nablus,   Palestine  ',
      selectedCandidate,
    );

    expect(cacheSetMock).toHaveBeenCalledWith(
      'nablus, palestine',
      selectedCandidate,
    );
  });
});
