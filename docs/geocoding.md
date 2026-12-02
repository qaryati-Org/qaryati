# Geocoding Integration

## A. Overview

Geocoding converts a textual address into geographic coordinates. Qaryati
uses it to populate a village's nullable latitude and longitude through the
Geography endpoint. The implementation performs **forward geocoding only**:
it submits an address to Nominatim and consumes latitude/longitude results.
Reverse geocoding (coordinates to an address) is **not implemented**.

The only application feature found calling the provider is
[`GeographyService`](../src/modules/geography/geography.service.ts), through
`POST /api/v1/geography/villages/{id}/geocode`. There is no separate public
Geocoding controller or endpoint. The Geography flow is described in
[Geography Module](geography.md); the Economy module's Village relationship
does not call Geocoding ([Economy Module](economy.md)).

## B. Architecture

Geocoding is implemented as its own NestJS module at
[`src/modules/geocoding/`](../src/modules/geocoding/), registered by
[`AppModule`](../src/app.module.ts) and imported by `GeographyModule`.
`GeocodingModule` exports the `GEOCODING_PROVIDER` token; Geography depends
on that interface rather than the concrete Nominatim class.

| Component                               | Responsibility                                                                                                                                                  |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GeocodingProvider` / `GeocodingResult` | Provider contract: `geocode(address)` returns one result or `null`; `geocodeCandidates(address)` returns multiple parsed candidates.                            |
| `GEOCODING_PROVIDER`                    | Nest injection token bound to `NominatimGeocodingProvider`.                                                                                                     |
| `HttpClient` / `HTTP_CLIENT`            | HTTP GET abstraction and token; the module binds it to `FetchHttpClient`.                                                                                       |
| `NominatimGeocodingProvider`            | Trims input, checks cache, constructs the Nominatim search request, delegates retries, parses the response, and maps provider failures to HTTP exceptions.      |
| `NominatimResponseParser`               | Validates Nominatim responses, parses structured administrative address fields, converts coordinate strings to bounded numbers, and skips malformed candidates. |
| `GeocodingRetryService`                 | Executes a request and its policy-approved retries with delays.                                                                                                 |
| `NominatimRetryPolicy`                  | Defines retryable errors, retry count, delays, `Retry-After` handling, and retry logging.                                                                       |
| `FetchHttpClient`                       | Uses Node's `fetch`, a per-instance rate limiter, and `AbortSignal.timeout`; wraps HTTP and network errors.                                                     |
| `RateLimiter`                           | Serializes calls and enforces a minimum interval between them.                                                                                                  |
| `GeocodingCacheService`                 | Stores successful results in a bounded in-memory TTL cache.                                                                                                     |

`GeocodingModule` provides these components and exports only
`GEOCODING_PROVIDER`. It has no controller or database entity. The main
implementation files are:

- [`geocoding.module.ts`](../src/modules/geocoding/geocoding.module.ts)
- [`nominatim-geocoding.provider.ts`](../src/modules/geocoding/providers/nominatim-geocoding.provider.ts)
- [`nominatim-response.parser.ts`](../src/modules/geocoding/providers/nominatim-response.parser.ts)
- [`nominatim-retry.policy.ts`](../src/modules/geocoding/providers/nominatim-retry.policy.ts)
- [`geocoding-retry.service.ts`](../src/modules/geocoding/services/geocoding-retry.service.ts)
- [`fetch-http-client.ts`](../src/modules/geocoding/http/fetch-http-client.ts)
- [`geocoding-cache.service.ts`](../src/modules/geocoding/cache/geocoding-cache.service.ts)
- [`rate-limiter.ts`](../src/modules/geocoding/utils/rate-limiter.ts)

## C. External provider integration

### Provider and request

The configured provider is OpenStreetMap Nominatim. With the default base URL,
the implementation sends an HTTP `GET` request to:

```text
https://nominatim.openstreetmap.org/search
```

`GEOCODING_BASE_URL` can override the base URL; the provider resolves a root
`/search` path against it. Query parameters are:

| Parameter      | Value                                                       |
| -------------- | ----------------------------------------------------------- |
| `q`            | The trimmed address string.                                 |
| `format`       | `jsonv2`.                                                   |
| `limit`        | `5`; up to five candidate results are requested and parsed. |
| `countrycodes` | `ps`; restrict candidate results to Palestine.              |

The request includes the configured `User-Agent` header. The implementation
does not send an API key or other authentication credential.

Nominatim is expected to return a JSON array. The parser requires string fields
`lat`, `lon`, and `display_name`. It trims them, converts `lat` and `lon` to
numbers, and accepts only finite coordinates within the valid ranges. Valid
ranges are latitude `-90` through `90` and
longitude `-180` through `180`. The provider result has the shape:

```json
{
  "latitude": 32.2211,
  "longitude": 35.2544,
  "displayName": "Nablus, Palestine"
}
```

An empty result array is represented as `null`. The Geography flow persists
only the coordinates; it ignores the provider `displayName`.

### Configuration

Configuration is declared in
[`configuration.ts`](../src/config/configuration.ts) and validated at startup
by [`env.validation.ts`](../src/config/env.validation.ts).

| Environment key               | Default / requirement                                                                                                      | Effect                                                      |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `GEOCODING_BASE_URL`          | Valid URI; defaults to `https://nominatim.openstreetmap.org`.                                                              | Base URL used to construct `/search`.                       |
| `GEOCODING_USER_AGENT`        | Required; must be non-empty and include a suffix ` (contact: <valid email>)`. Use an application identifier as the prefix. | Sent as the HTTP `User-Agent`.                              |
| `GEOCODING_TIMEOUT_MS`        | Positive integer; default `3000`.                                                                                          | Timeout passed to the HTTP client for each request attempt. |
| `GEOCODING_MAX_RETRIES`       | Integer at least zero; default `2`.                                                                                        | Number of retries after the initial request.                |
| `GEOCODING_CACHE_TTL_MS`      | Positive integer; default `86400000` (24 hours).                                                                           | Cache entry lifetime.                                       |
| `GEOCODING_CACHE_MAX_ENTRIES` | Positive integer; default `1000`.                                                                                          | Maximum number of cached results.                           |

The User-Agent is required; an absent or invalid value fails startup
configuration validation. No API key setting exists in this integration.
Values are supplied through environment configuration; this document does
not include actual credentials or contact addresses.

### Timeout, retry, rate limit, and cache

- The Nominatim provider passes the configured timeout (3,000 ms by default)
  to `FetchHttpClient`. The HTTP client uses `AbortSignal.timeout`; its own
  generic fallback is 5,000 ms when a caller does not supply a timeout.
- The retry service permits the initial request plus up to the configured
  retries. With the default of two, that is at most three attempts.
- Network errors and upstream HTTP `500`, `502`, `503`, and `504` are
  retryable. Retry delays use exponential backoff: 1 second for the first
  retry, 2 seconds for the second, then doubling for later configured retries.
- HTTP `429` is retried only when the parsed `Retry-After` delay is no more
  than 10 seconds. A missing, invalid, past, zero, or sub-second value uses a
  minimum one-second delay. A `Retry-After` value above 10 seconds is not
  retried. The retry policy supports either seconds or an HTTP date.
- The HTTP client serializes outgoing requests and enforces at least one
  second between their start times. This rate limiter is process-local; it is
  not a distributed limiter shared between application instances.
- Successful, non-null results are cached by a key formed by trimming the
  address, collapsing consecutive whitespace, and lowercasing it. The
  trimmed address (without collapsing internal spaces or changing case) is
  sent to Nominatim. Null results and failures are not cached.
- Candidate searches use the same cache key and may return the cached primary
  result as a one-item candidate list. A cache miss parses all valid candidate
  rows, skips malformed rows, and caches the first valid candidate.
- The cache is in-memory, expires entries after the configured TTL, and evicts
  the oldest inserted entry when full (FIFO). It is per application process,
  lost on restart, and does not deduplicate simultaneous requests for the
  same uncached address.

## D. Data flow

The Geography route constructs an address; it does not accept a free-form
address from the caller. The provider handles cache and HTTP concerns. The
provider itself does not write database records.

```mermaid
sequenceDiagram
    participant Client
    participant Guards as Global JWT/Roles guards
    participant Controller as GeographyController
    participant Geography as GeographyService
    participant Village as VillageService
    participant Provider as GEOCODING_PROVIDER
    participant Cache as GeocodingCacheService
    participant HTTP as FetchHttpClient
    participant Nominatim
    participant DB as PostgreSQL

    Client->>Guards: POST /api/v1/geography/villages/{id}/geocode + token
    Guards->>Controller: authorize EDITOR or ADMIN
    Controller->>Geography: geocodeVillage(id)
    Geography->>Village: findOne(id)
    Village-->>Geography: village names, governorate, coordinates
    Geography->>Provider: geocode("village name, governorate, Palestine")
    Provider->>Cache: get(normalized address key)
    alt cache hit
        Cache-->>Provider: cached coordinates
    else cache miss
        Provider->>HTTP: GET /search with q, format=jsonv2, limit=5, countrycodes=ps
        HTTP->>Nominatim: rate-limited request with User-Agent and timeout
        Nominatim-->>HTTP: JSON result array
        HTTP-->>Provider: response or provider error
        Provider->>Cache: set successful non-null result
    end
    Provider-->>Geography: coordinates or null
    Geography->>DB: conditional UPDATE where both coordinates are NULL
    Geography->>Village: findOne(id)
    Village-->>Controller: refreshed VillageResponseDto
    Controller-->>Client: 200 VillageResponseDto
```

Address assembly is exactly
`${village.nameEn ?? village.nameAr}, ${village.governorate.nameEn}, Palestine`.
The provider trims the resulting string before its cache lookup and request.
The parser returns the first matching result only. When the result is non-null,
Geography updates `villages.latitude` and `villages.longitude` only if both
are still null, then reloads and returns the village. If no result is found,
no database update occurs.

## E. Failure handling

| Condition                                                                          | Provider / Geography behavior                                                                                              |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Empty/whitespace address passed directly to the provider                           | `BadRequestException` (400); no cache or network request. Geography normally constructs the address from a stored village. |
| Nominatim returns an empty array                                                   | Parser returns `null`; Geography returns `422 Unprocessable Entity` and leaves coordinates unchanged.                      |
| Village not found                                                                  | Geography propagates the Village service's `404`; provider is not called.                                                  |
| Reference village has one or both coordinates null for nearby search               | Geography returns `422`; no nearby SQL query is executed.                                                                  |
| Existing partial or complete coordinates on geocode                                | Geography returns `409 Conflict`; provider is not called.                                                                  |
| Coordinates change while geocoding is in flight                                    | Conditional update affects no row; Geography returns `409 Conflict`.                                                       |
| Invalid/malformed Nominatim payload or out-of-range coordinates                    | Parser throws; provider maps the failure to `502 Bad Gateway`. The result is not cached.                                   |
| Network failure or timeout after retry attempts                                    | Provider maps it to `503 Service Unavailable`; the result is not cached.                                                   |
| HTTP `429` after any permitted retries, or when `Retry-After` is too long to retry | Provider maps it to `503 Service Unavailable`; the result is not cached.                                                   |
| Other upstream HTTP failures, including exhausted retryable 5xx statuses           | Provider maps them to `502 Bad Gateway`; the result is not cached.                                                         |
| Missing or invalid required environment configuration                              | Startup validation fails; there is no runtime fallback provider.                                                           |

The provider logs a warning on exhausted/request failure and retry attempts;
the HTTP exception filter serializes thrown exceptions using the shared API
error envelope. There is no fallback provider and no reverse-geocoding path.

## F. Security and operations

- No API key is used or configured. The provider sends the required
  `GEOCODING_USER_AGENT`; validation requires a non-empty prefix and a valid
  contact email in parentheses. Use the prefix to identify the application.
- Configuration is validated during application startup. Keep deployment
  values in the environment/configuration system; do not place contact
  addresses or credentials in source-controlled examples.
- Calls depend on network access to the configured Nominatim-compatible
  service. Provider unavailability is surfaced as 503 or 502 rather than
  silently returning coordinates.
- The configured per-request timeout, bounded retries, one-request-per-second
  local limiter, and successful-result cache reduce the impact and frequency
  of external calls. The limiter/cache are in-memory and per process, so
  separate application instances do not share their state or rate budget.
- Changing `GEOCODING_BASE_URL` changes the host used for `/search`; the
  response parser remains Nominatim-compatible.
- The provider's `displayName` is not persisted. Geography stores only
  latitude and longitude in the Village row.

## G. Testing

| Test file                                                                                                                           | Coverage                                                                                                                                                    |
| ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`nominatim-geocoding.provider.spec.ts`](../src/modules/geocoding/providers/nominatim-geocoding.provider.spec.ts)                   | Request URL/headers/timeout, parser integration, cache hits/misses, null results, empty input, and exception mapping. Uses mocked HTTP/parser/dependencies. |
| [`nominatim-response.parser.spec.ts`](../src/modules/geocoding/providers/nominatim-response.parser.spec.ts)                         | Result shape, empty response, missing fields, invalid numeric values, and latitude/longitude bounds.                                                        |
| [`nominatim-retry.policy.spec.ts`](../src/modules/geocoding/providers/nominatim-retry.policy.spec.ts)                               | Retryable errors/statuses, retry count, exponential backoff, `Retry-After` values/dates, and retry logging.                                                 |
| [`geocoding-retry.service.spec.ts`](../src/modules/geocoding/services/geocoding-retry.service.spec.ts)                              | Successful requests, retry/exhaustion behavior, delays, and zero-retry configuration.                                                                       |
| [`fetch-http-client.spec.ts`](../src/modules/geocoding/http/fetch-http-client.spec.ts)                                              | GET options, timeout, unsuccessful responses, network/timeout conversion, and JSON errors. Stubs global `fetch`; it does not contact Nominatim.             |
| [`rate-limiter.spec.ts`](../src/modules/geocoding/utils/rate-limiter.spec.ts)                                                       | Minimum interval, queued order, and continued processing after a failed request.                                                                            |
| [`geocoding-cache.service.spec.ts`](../src/modules/geocoding/cache/geocoding-cache.service.spec.ts)                                 | Cache hits, TTL, capacity, FIFO eviction, key updates, and clearing.                                                                                        |
| [`env.validation.spec.ts`](../src/config/env.validation.spec.ts) and [`configuration.spec.ts`](../src/config/configuration.spec.ts) | Geocoding environment defaults, required User-Agent/contact validation, and configured timeout/retry values.                                                |
| [`geography.service.spec.ts`](../src/modules/geography/geography.service.spec.ts)                                                   | Geography-to-provider interactions and coordinate save behavior with mocked dependencies.                                                                   |
| [`geography.e2e-spec.ts`](../test/geography.e2e-spec.ts)                                                                            | Geography HTTP/database integration using PostgreSQL, but replaces the geocoder with a mock provider.                                                       |

The unit tests use mocked HTTP/dependencies; there is no test that calls the
live Nominatim service. The Geography e2e test uses PostgreSQL and a mocked
provider, so it verifies route and persistence integration but not the
external API. The e2e test app requires PostgreSQL and runs migrations on
startup; see [`create-test-app.ts`](../test/utils/create-test-app.ts).

Commands from `package.json`:

```bash
npm test -- --runInBand modules/geocoding
npm test -- --runInBand modules/geography
npm test -- --runInBand config/env.validation.spec.ts config/configuration.spec.ts
npm run test:e2e -- test/geography.e2e-spec.ts
```

The first three run Jest unit suites. The last command requires the project's
test database. These suites were inspected for this documentation; they were
not run as part of this documentation task.
