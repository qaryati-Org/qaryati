# Geography Module

## A. Module overview

The Geography Module provides two operations over existing village data:

1. Geocode a village from its names and governorate, then save the resolved
   coordinates.
2. Find other villages within a requested radius of a reference village.

It does not own a separate geographic entity or table. Coordinates are stored
on the `villages` table, which is owned by the Village Module. Geography uses
the Village service for lookup and response mapping, TypeORM for conditional
coordinate writes and nearby queries, and the Geocoding provider for
address-to-coordinate resolution.

The module is part of the NestJS modular monolith and is registered by
[`AppModule`](../src/app.module.ts). Its API uses the shared `/api/v1` prefix.
The [Geocoding documentation](geocoding.md) describes the external provider;
the [Economy documentation](economy.md) describes another module that refers
to villages but does not call Geography.

## B. Architecture

```text
src/modules/geography/
├── geography.module.ts
├── geography.controller.ts
├── geography.service.ts
├── geography.service.spec.ts
├── geography.module.spec.ts
└── dto/
    ├── nearby-villages-query.dto.ts
    ├── nearby-villages-query.dto.spec.ts
    └── nearby-village-response.dto.ts

Related storage and integration:
src/modules/village/entities/village.entity.ts
src/modules/village/dto/create-village.dto.ts
src/modules/village/dto/update-village.dto.ts
src/modules/village/dto/village-response.dto.ts
src/modules/geocoding/
test/geography.e2e-spec.ts
```

| Layer                           | Responsibility                                                                                                                |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `GeographyController`           | Exposes geocode and nearby-village routes, applies route roles where needed, and delegates to `GeographyService`.             |
| `GeographyService`              | Builds the village address, calls the injected provider, delegates coordinate persistence and nearby SQL to `VillageService`. |
| DTOs                            | Validate the nearby radius and describe the nearby response. The geocode route has no request-body DTO.                       |
| Village entity / VillageService | Own the persisted coordinates, village hierarchy, village response shape, and coordinate/nearby operations.                   |
| Geocoding provider              | Supplies the `GeocodingProvider` interface used by Geography to resolve an address.                                           |
| Module                          | Registers the controller and service; imports `VillageModule` and `GeocodingModule`.                                          |

`GeographyModule` is configured in
[`geography.module.ts`](../src/modules/geography/geography.module.ts). It
imports `TypeOrmModule.forFeature([Village])`, `VillageModule`, and
`GeocodingModule`; it provides `GeographyService` and registers
`GeographyController`. The module has no Geography entity, enum, or dedicated
controller test file.

There are no Geography-owned enums or custom validators. The nearby radius
uses class-validator decorators on `NearbyVillagesQueryDto`; village
coordinate ranges are checked by the Village create/update DTOs. The
Geocoding provider separately validates provider-returned coordinates; see
[Geocoding](geocoding.md).

## C. Database design

Geography does not create its own table. Its coordinates are columns on
`villages`, added by
[`1795756251554-AddVillageCoordinates.ts`](../src/database/migrations/1795756251554-AddVillageCoordinates.ts):

| Column      | PostgreSQL type    | Nullability / default | Use                           |
| ----------- | ------------------ | --------------------- | ----------------------------- |
| `latitude`  | `double precision` | Nullable; no default  | Latitude in decimal degrees.  |
| `longitude` | `double precision` | Nullable; no default  | Longitude in decimal degrees. |

The migration adds only these columns and its `down()` method removes them.
It does not add coordinate range checks, a spatial index, a spatial column, or
a separate Geography table. The `Village` entity maps both values to
`number | null`.

The surrounding village relationships remain owned by the Village schema:

- Every village has a required `governorate_id` foreign key to
  `governorates(id)`, with deletion restricted.
- A village may have a `municipality_id`; the Village schema enforces that a
  municipality belongs to the same governorate.
- Geography uses the governorate's English name when constructing a geocoding
  query. Nearby searches do not join or filter by governorate or municipality.

No Geography migration enables PostGIS or introduces `geometry`/`geography`
types. Nearby distances are calculated in SQL from the two numeric
coordinates.

The `1796200800766-AddVillageCoordinateCheck` migration first detects existing
villages with null-coordinate pairs or out-of-range values and throws with the
affected record IDs and coordinates. It does not repair or delete data. If the
data is clean, it adds `chk_villages_coordinates`, matching the Village entity:
both coordinates must be null or both must be present within latitude `-90`
through `90` and longitude `-180` through `180`. See the
[Geocoding data flow](geocoding.md) for how coordinates are obtained and
persisted.

The `1796557798987-AddVillageLocationDetails` migration adds a structured
description of the village location next to the coordinates:

| Column                 | PostgreSQL type    | Use                                                                   |
| ---------------------- | ------------------ | --------------------------------------------------------------------- |
| `location_description` | `text`             | Position relative to nearby cities, villages and landforms.           |
| `elevation_m`          | `integer`          | Metres above sea level; `chk_villages_elevation` allows -500 to 2000. |
| `area_km2`             | `double precision` | Land area; `chk_villages_area` requires a positive value.             |

All three are nullable: the specification asks for elevation and land area
only "when reliable data is available", so an unknown value stays null instead
of being guessed. They are written through the normal village create and
update endpoints (EDITOR or ADMIN), are part of every village response, and
are recorded by the village audit trigger like any other column.

## D. Geographic business rules

### Coordinates

- Coordinates use decimal degrees. The Village create/update DTOs accept
  optional nullable numeric values and validate latitude from `-90` through
  `90`, and longitude from `-180` through `180`.
- The Village DTOs validate latitude and longitude together: create requests
  and effective PATCH states must contain both coordinates or neither.
  A PostgreSQL pair/range check on `villages` provides the final database
  integrity guard.
- Geocoding refuses to run if either coordinate is already non-null. It only
  saves a provider result when both database values are null.
- A nearby search requires both coordinates on its reference village.
  Candidate villages are included only when both coordinates are non-null.
- No Palestine-specific bounding box is implemented. Coordinate validation
  uses global latitude/longitude ranges; proximity search considers all
  villages in the table that have coordinates.

### Nearby calculations and filtering

`GET /api/v1/geography/villages/{id}/nearby` accepts one `radius` parameter in
kilometers. It defaults to 10 km, must be greater than zero, and may be at
most 100 km. Fractional values are accepted. There is no pagination or other
filter.

The service calculates great-circle distance using the Haversine formula in a
PostgreSQL query, with an Earth radius constant of 6,371 km. It clamps the
intermediate value to the range 0–1 to protect the square root and inverse
sine calculations from floating-point drift. A village is included when its
calculated distance is less than or equal to the radius.

The query excludes the reference village and candidates missing either
coordinate. Results are ordered by distance ascending, then village UUID
ascending for deterministic ties. The response converts the raw distance to a
JavaScript number.

There is no PostGIS distance function, spatial index, route calculation,
geographic polygon lookup, or Geography-specific hierarchy filter.

## E. API reference

The global URI versioning and `/api` prefix produce the `/api/v1` routes below.
Authentication uses the global JWT and role guards.

| Method and route                               | Purpose and access                                                                 | Parameters / body                                          | Success response                                 |
| ---------------------------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------ |
| `POST /api/v1/geography/villages/{id}/geocode` | Resolve and save coordinates for a village. Requires `EDITOR` or `ADMIN`.          | UUID path parameter; no request body.                      | `200`, full `VillageResponseDto`.                |
| `GET /api/v1/geography/villages/{id}/nearby`   | Find coordinate-bearing villages within a radius. Public; no `@Roles` restriction. | UUID path parameter and optional `radius` query parameter. | `200`, `{ "data": NearbyVillageResponseDto[] }`. |

The geocode operation builds the address from the village English name (or
Arabic name if English is null), the governorate English name, and the
literal `Palestine`, separated by commas. The operation returns the refreshed
Village response, not the provider's `displayName`.

The nearby response items contain `id`, `nameAr`, nullable `nameEn`,
`latitude`, `longitude`, and `distanceKm`. The reference village itself is
never included.

Relevant errors:

| Status                     | Geocode route                                                                                                                                              | Nearby route                                                       |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `400 Bad Request`          | Invalid village UUID.                                                                                                                                      | Invalid village UUID or invalid `radius`.                          |
| `401 Unauthorized`         | Missing token, or malformed/invalid/expired bearer token.                                                                                                  | An invalid bearer token, if one is supplied; no token is required. |
| `403 Forbidden`            | Authenticated role is not `EDITOR` or `ADMIN`.                                                                                                             | Not returned for role restrictions; route is public.               |
| `404 Not Found`            | Village does not exist.                                                                                                                                    | Reference village does not exist.                                  |
| `409 Conflict`             | Either coordinate is already set, or coordinates changed while geocoding.                                                                                  | Not a normal domain result of this operation.                      |
| `422 Unprocessable Entity` | Provider returned no location. Provider/network failures may instead be `502` or `503`; see [Geocoding failure handling](geocoding.md#e-failure-handling). | Reference village has a null latitude or longitude.                |

Validation errors and HTTP exceptions use the project's shared error envelope
from the global exception filter; see
[`setup-app.ts`](../src/setup-app.ts).

### Geocode example

```http
POST /api/v1/geography/villages/00000000-0000-4000-8000-000000000001/geocode
Authorization: Bearer <access-token>
```

There is no body. A successful response is the full village representation:

```json
{
  "id": "00000000-0000-4000-8000-000000000001",
  "nameAr": "برقة",
  "nameEn": "Burqa",
  "nameOrigin": null,
  "latitude": 32.2211,
  "longitude": 35.2544,
  "governorate": {
    "id": "00000000-0000-4000-8000-000000000002",
    "nameAr": "نابلس",
    "nameEn": "Nablus"
  },
  "municipality": null
}
```

### Nearby example

```http
GET /api/v1/geography/villages/00000000-0000-4000-8000-000000000001/nearby?radius=5
```

Omitting `radius` uses 10 km. A successful response has this structure:

```json
{
  "data": [
    {
      "id": "00000000-0000-4000-8000-000000000003",
      "nameAr": "قرية قريبة",
      "nameEn": "Nearby Village",
      "latitude": 32.2211,
      "longitude": 35.2544,
      "distanceKm": 2.0015
    }
  ]
}
```

An empty result is returned as `{ "data": [] }`.

## F. Integration

### Village Module

Geography imports `VillageModule` and calls `VillageService.findOne()` to
resolve the reference village, its names, governorate, and response. It also
uses `VillageService.setCoordinatesIfNull()` for conditional coordinate
persistence and `VillageService.findNearby()` for nearby SQL. Geography does
not inject a `Village` repository directly.

Village create/update requests can supply coordinates directly under the
Village DTO range checks. Geography's geocode operation is a separate
coordinate-assignment path that only runs when both stored coordinates are
null.

### Geocoding Module

`GeographyModule` imports `GeocodingModule` and injects its exported
`GEOCODING_PROVIDER` token. This decouples address construction and
coordinate persistence from the concrete Nominatim HTTP client. The
`GeocodingModule` is also imported directly by `AppModule`.

### Other modules

Repository search shows no other feature module injecting `GeographyService`.
Other modules may refer to villages through the Village module, but no
Geography service is called by the Economy, Population, History, or Source
modules in the inspected code. For Economy's Village/Source relationships,
see [Economy Module](economy.md).

## G. Testing and limitations

| Test file                                                                                             | Coverage                                                                                                                                                                                                                                                                                                      |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`geography.service.spec.ts`](../src/modules/geography/geography.service.spec.ts)                     | Address construction and English/Arabic name choice, conditional coordinate persistence, existing/partial coordinate conflicts, unresolved/provider failures, nearby SQL parameters and distance expression, result mapping/order, empty results, and missing reference coordinates. Dependencies are mocked. |
| [`geography.module.spec.ts`](../src/modules/geography/geography.module.spec.ts)                       | Nest module wiring and resolution of controller/service with test substitutes for external modules and database.                                                                                                                                                                                              |
| [`nearby-villages-query.dto.spec.ts`](../src/modules/geography/dto/nearby-villages-query.dto.spec.ts) | Default radius, numeric query transformation, accepted bounds, and invalid radius values.                                                                                                                                                                                                                     |
| [`geography.e2e-spec.ts`](../test/geography.e2e-spec.ts)                                              | HTTP routes, auth, persistence, invalid IDs, missing villages/coordinates, radius filtering, result ordering, and PostgreSQL distance results. It overrides the provider with a mock.                                                                                                                         |

The e2e test app requires a running PostgreSQL database and runs migrations
when it starts, as documented in
[`create-test-app.ts`](../test/utils/create-test-app.ts). Its provider is
mocked, so it does not exercise Nominatim over the network. The Geography
service and module unit tests also mock persistence/provider dependencies.

Commands from `package.json`:

```bash
npm test -- --runInBand modules/geography
npm run test:e2e -- test/geography.e2e-spec.ts
```

The e2e command requires the project's test PostgreSQL service. The existence
of these tests is documented here; they were not run as part of this
documentation task.

Limitations confirmed by the implementation:

- Database columns are protected by `chk_villages_coordinates`, which requires
  both coordinates to be null or both to be present and within range.
  Village DTOs validate create and effective PATCH pairs before writes.
- The nearby query has no pagination, administrative-area filter, or
  Palestine-specific boundary.
- The nearest-village query uses numeric coordinates and Haversine SQL, not a
  spatial database extension or spatial index.
- Real external-provider integration is not covered by the Geography e2e
  test because it injects a mock provider.
