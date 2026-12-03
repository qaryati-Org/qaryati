# Facilities module

## A. Overview

The Facilities module stores village facilities and services available to
residents. It is one NestJS module that contains two internal subdomains:

- **Facilities** — named places or institutions associated with a village,
  such as schools, hospitals, mosques, libraries, and parks.
- **Village Services** — resident-facing services such as water, electricity,
  sewage, waste collection, internet, and public transport.

Village Services is not a separate NestJS module. Both subdomains share the
`FacilitiesModule`, its village/source dependencies, verification conventions,
pagination behavior, and audit infrastructure.

## B. Architecture

[`FacilitiesModule`](../src/modules/facilities/facilities.module.ts) imports
`TypeOrmModule`, `SourceModule`, and `VillageModule`. It registers:

- `FacilitiesController` and `FacilitiesService`
- `VillageServicesController` and `VillageServicesService`
- `Facility` and `VillageUtility` entities

The controllers bind nested route parameters, query parameters, request DTOs,
the optional authenticated user, and JWT-derived reviewer identity. They keep
HTTP concerns in the controller and delegate persistence and domain rules to
the services.

Every record belongs to a village and cites a source. Services validate the
route village with `VillageService.ensureExists()` and validate source IDs
with `SourceService.ensureExists()` for creation. Source details are loaded
through `SourceService.findByIds()` and included in response DTOs. The
`villageId` always comes from the nested route; request DTOs do not contain
it.

Both services use `VerificationStatus` and the shared
[`assertTransition`](../src/modules/source/verification/verification-transitions.ts)
policy. Conditional updates include the record ID, village ID, and current
status so concurrent state changes are detected.

## C. Data model

### Shared review fields

Both resources inherit `id`, `createdAt`, `updatedAt`, `status`,
`reviewedAt`, `reviewedById`, and `reviewNote`.

`VerificationStatus` has:

- `PENDING`
- `VERIFIED`
- `REJECTED`

New records start `PENDING`. Review metadata is set by the server.

### Facility

The `Facility` entity stores:

| Field          | Required | Description                                   |
| -------------- | -------- | --------------------------------------------- |
| `id`           | Yes      | UUID primary key                              |
| `villageId`    | Yes      | Nested-village association                    |
| `sourceId`     | Yes      | Required source attribution                   |
| `name`         | Yes      | Non-whitespace string, maximum 150 characters |
| `type`         | Yes      | `FacilityType`                                |
| `description`  | No       | Text                                          |
| `address`      | No       | Text                                          |
| `latitude`     | No       | Number from `-90` through `90`                |
| `longitude`    | No       | Number from `-180` through `180`              |
| `status`       | Yes      | Shared verification status                    |
| `reviewedAt`   | No       | Server-generated review timestamp             |
| `reviewedById` | No       | Trusted reviewer UUID                         |
| `reviewNote`   | No       | Review or rejection note                      |
| `createdAt`    | Yes      | Creation timestamp                            |
| `updatedAt`    | Yes      | Update timestamp                              |

Facility types:

- `SCHOOL`
- `HEALTH_CENTER`
- `HOSPITAL`
- `MOSQUE`
- `CHURCH`
- `LIBRARY`
- `PARK`
- `COMMUNITY_CENTER`
- `OTHER`

### Village Service

The `VillageUtility` entity stores:

| Field          | Required | Description                                           |
| -------------- | -------- | ----------------------------------------------------- |
| `id`           | Yes      | UUID primary key                                      |
| `villageId`    | Yes      | Nested-village association                            |
| `sourceId`     | Yes      | Required source attribution; immutable after creation |
| `serviceType`  | Yes      | `VillageServiceType`                                  |
| `availability` | Yes      | `ServiceAvailability`                                 |
| `coverage`     | No       | Nullable string, maximum 100 characters               |
| `quality`      | No       | Nullable string, maximum 100 characters               |
| `description`  | No       | Nullable text                                         |
| `status`       | Yes      | Shared verification status                            |
| `reviewedAt`   | No       | Server-generated review timestamp                     |
| `reviewedById` | No       | Trusted reviewer UUID                                 |
| `reviewNote`   | No       | Review or rejection note                              |
| `createdAt`    | Yes      | Creation timestamp                                    |
| `updatedAt`    | Yes      | Update timestamp                                      |

Village service types:

- `WATER`
- `ELECTRICITY`
- `SEWAGE`
- `WASTE_COLLECTION`
- `INTERNET`
- `PUBLIC_TRANSPORT`
- `OTHER`

Availability values:

- `AVAILABLE`
- `PARTIAL`
- `UNAVAILABLE`

## D. Verification workflow

The shared transition policy is:

- `PENDING -> VERIFIED`
- `PENDING -> REJECTED`
- `VERIFIED -> REJECTED`
- `REJECTED` is terminal

Verify operations require `VERIFIER` or `ADMIN`. Reject operations use the
same roles. The controller obtains `reviewedById` from the authenticated
caller and never accepts a reviewer ID from the request body or identity
headers.

Review operations set `status`, `reviewedAt`, `reviewedById`, and `reviewNote`
together. The verify DTO accepts an optional, nullable `reviewNote` with a
maximum of 1,000 characters. The reject DTO requires a non-whitespace
`reviewNote` with a maximum of 1,000 characters.

Only PENDING facilities and PENDING Village Services can be updated.
VERIFIED and REJECTED records return `409` for update attempts.

## E. Database constraints

The Facilities migration is
[`1796200800765-CreateFacilitiesTables.ts`](../src/database/migrations/1796200800765-CreateFacilitiesTables.ts).

### Foreign keys

Both tables use `ON DELETE RESTRICT` for:

- Village references:
  - `facilities_village_id_fkey`
  - `village_services_village_id_fkey`
- Source references:
  - `facilities_source_id_fkey`
  - `village_services_source_id_fkey`
- Optional reviewer references:
  - `facilities_reviewed_by_id_fkey`
  - `village_services_reviewed_by_id_fkey`

Unknown villages are checked before operations. Unknown sources are handled
as `422` when creating. The named source foreign key races are mapped
accordingly.

### Facility constraints

- `chk_facilities_coordinates` requires latitude and longitude to be either
  both `NULL` or both present and within their valid ranges.
- `uq_facilities_verified_identity` is a partial unique index for verified
  facilities. It uses `(village_id, type, lower(btrim(name)))`.
- `idx_facilities_village_id` indexes the village relation.
- `idx_facilities_source_id` indexes the source relation.

### Village Service constraints

- `uq_village_services_verified_identity` is a partial unique index for
  verified services. It enforces one verified record per
  `(village_id, service_type)`.
- `idx_village_services_village_id` indexes the village relation.
- `idx_village_services_source_id` indexes the source relation.
- Coverage and quality are database `varchar(100)` fields.

Both tables have audit triggers:

- `audit_facilities`
- `audit_village_services`

They call the shared `audit_log_row()` function for inserts, updates, and
deletes.

## F. API reference

All routes use the `/api/v1` prefix. `villageId` and `id` are UUID path
parameters and are validated with `ParseUUIDPipe`.

List and find-one operations accept an optional bearer token. Protected
create, update, verify, and reject operations require a bearer token through
the global JWT and role guards.

### Facilities endpoints

| Method   | Route                                               | Access                                              | Input                | Response             |
| -------- | --------------------------------------------------- | --------------------------------------------------- | -------------------- | -------------------- |
| `GET`    | `/api/v1/villages/:villageId/facilities`            | Public with optional auth                           | Query DTO            | `200` paginated list |
| `GET`    | `/api/v1/villages/:villageId/facilities/:id`        | Public for verified; role-restricted for unverified | UUID path parameters | `200` response DTO   |
| `POST`   | `/api/v1/villages/:villageId/facilities`            | `EDITOR`, `ADMIN`                                   | `CreateFacilityDto`  | `201` response DTO   |
| `PATCH`  | `/api/v1/villages/:villageId/facilities/:id`        | `EDITOR`, `ADMIN`                                   | `UpdateFacilityDto`  | `200` response DTO   |
| `POST`   | `/api/v1/villages/:villageId/facilities/:id/verify` | `VERIFIER`, `ADMIN`                                 | `VerifyFacilityDto`  | `200` response DTO   |
| `POST`   | `/api/v1/villages/:villageId/facilities/:id/reject` | `VERIFIER`, `ADMIN`                                 | `RejectFacilityDto`  | `200` response DTO   |
| `DELETE` | `/api/v1/villages/:villageId/facilities/:id`        | `ADMIN`                                             | UUID path parameters | `204` No Content     |

Facility list query parameters:

- `page`: integer, minimum `1`, default `1`
- `limit`: integer, minimum `1`, maximum `100`, default `20`
- `sort`: `name`, `type`, or `createdAt`; default `name`
- `order`: `asc` or `desc`; default `asc`
- `type`: `FacilityType`
- `status`: `PENDING`, `VERIFIED`, or `REJECTED`
- `sourceId`: UUID
- `search`: non-whitespace string, maximum 150 characters

Create requires `sourceId`, `name`, and `type`. `description`, `address`,
`latitude`, and `longitude` are optional. A latitude/longitude pair must be
both present or both omitted/null.

For partial Facility updates, a single supplied coordinate is validated against
the stored effective state: it succeeds when the other coordinate already
exists, and fails with `VALIDATION_ERROR` field details when the final state
would contain only one coordinate. Clearing both coordinates is valid.

Update accepts only `name`, `type`, `description`, `address`, `latitude`, and
`longitude`. `sourceId`, `villageId`, `status`, and review metadata are not
client-editable.

### Village Services endpoints

| Method   | Route                                             | Access                                              | Input                     | Response             |
| -------- | ------------------------------------------------- | --------------------------------------------------- | ------------------------- | -------------------- |
| `GET`    | `/api/v1/villages/:villageId/services`            | Public with optional auth                           | Query DTO                 | `200` paginated list |
| `GET`    | `/api/v1/villages/:villageId/services/:id`        | Public for verified; role-restricted for unverified | UUID path parameters      | `200` response DTO   |
| `POST`   | `/api/v1/villages/:villageId/services`            | `EDITOR`, `ADMIN`                                   | `CreateVillageServiceDto` | `201` response DTO   |
| `PATCH`  | `/api/v1/villages/:villageId/services/:id`        | `EDITOR`, `ADMIN`                                   | `UpdateVillageServiceDto` | `200` response DTO   |
| `POST`   | `/api/v1/villages/:villageId/services/:id/verify` | `VERIFIER`, `ADMIN`                                 | `VerifyVillageServiceDto` | `200` response DTO   |
| `POST`   | `/api/v1/villages/:villageId/services/:id/reject` | `VERIFIER`, `ADMIN`                                 | `RejectVillageServiceDto` | `200` response DTO   |
| `DELETE` | `/api/v1/villages/:villageId/services/:id`        | `ADMIN`                                             | UUID path parameters      | `204` No Content     |

Village Service list query parameters:

- `page`: integer, minimum `1`, default `1`
- `limit`: integer, minimum `1`, maximum `100`, default `20`
- `sort`: `serviceType`, `availability`, or `createdAt`; default `serviceType`
- `order`: `asc` or `desc`; default `asc`
- `serviceType`: `VillageServiceType`
- `availability`: `ServiceAvailability`
- `status`: `PENDING`, `VERIFIED`, or `REJECTED`
- `sourceId`: UUID

Create requires `sourceId`, `serviceType`, and `availability`. Optional fields
are `coverage`, `quality`, and `description`. `sourceId` is immutable during
updates.

Update accepts `serviceType`, `availability`, `coverage`, `quality`, and
`description`. Nullable text fields can be set to `null`; omitted fields
remain unchanged.

### Pagination response

List endpoints return:

```json
{
  "data": [],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 0,
    "totalPages": 0
  }
}
```

Every response item contains the resource fields, verification metadata,
timestamps, `sourceId`, and a nested source summary:

- `id`
- `title`
- `type`
- `author`
- `url`
- `year`

## G. Authorization and visibility

- VERIFIED Facilities and Village Services are publicly visible.
- PENDING or REJECTED records require `EDITOR`, `VERIFIER`, or `ADMIN` for
  unverified list/find-one access.
- `VIEWER` cannot access unverified records.
- Anonymous unverified list/find-one requests follow the service's `401`
  behavior.
- `EDITOR` and `ADMIN` can create and update PENDING records.
- `VERIFIER` and `ADMIN` can verify and reject records.
- Roles are not hierarchical; the allowed roles are listed explicitly.
- Reviewer identity comes from the authenticated JWT, not from request fields
  or headers.

Malformed or invalid bearer tokens are rejected when supplied.

## H. Error handling

| Status | Meaning                                                                        |
| ------ | ------------------------------------------------------------------------------ |
| `400`  | Invalid UUID, query parameter, or request DTO                                  |
| `401`  | Missing or invalid bearer token where authentication is required               |
| `403`  | Authenticated role is not allowed                                              |
| `404`  | Unknown village or missing/wrong-village record                                |
| `409`  | Forbidden state change, concurrent state change, or verified identity conflict |
| `422`  | Unknown source during creation or source foreign-key race                      |

Unknown source handling is limited to source validation and the exact source
foreign-key constraints.

## I. Testing and quality checks

Existing unit suites cover DTO validation, services, controllers, and
verification behavior:

```bash
npm test -- --runInBand modules/facilities
```

Focused Facilities checks can also use:

```bash
npm test -- --runInBand modules/facilities/facilities/facilities.service.spec.ts
npm test -- --runInBand modules/facilities/village-services/village-services.service.spec.ts
```

Database-independent quality checks:

```bash
npm run typecheck
npm run build
npm run lint:check
npx prettier --check README.md docs/architecture.md docs/facilities.md
```

The latest focused unit test run during the final API review passed 268 tests
across 10 suites, including the Facilities and Village Services controller and
service suites. Unit tests do not require PostgreSQL.

Behavioral PostgreSQL E2E tests have been authored for:

- `test/facilities.e2e-spec.ts`
- `test/village-services.e2e-spec.ts`

They cover real HTTP, database constraints, fixtures, role visibility, and
verification behavior. They use the normal `DB_HOST`, `DB_PORT`, `DB_USER`,
`DB_PASSWORD`, and `DB_NAME` settings; the test setup does not verify that the
selected database is isolated. The example configuration defaults to
`DB_NAME=qaryati`, so configure a dedicated disposable PostgreSQL test database
and prepare it before running E2E tests. Run these tests only against that
dedicated database; never run them against the normal development database.
Start PostgreSQL with `docker compose up -d db`;
application startup runs migrations when `DB_RUN_MIGRATIONS=true`. These tests
write fixture rows and attempt to clean them up afterward.

The PostgreSQL E2E tests were not executed during the latest final API review.
To run the Facilities E2E suites after configuring the test database:

```bash
npm run test:e2e -- --runInBand test/facilities.e2e-spec.ts test/village-services.e2e-spec.ts
```

Run all PostgreSQL E2E suites with `npm run test:e2e`.
