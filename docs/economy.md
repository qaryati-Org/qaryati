# Economy Module

## A. Module overview

The Economy Module stores village-level economic information in two resources:

- **Economic Activities** describe economic work or sectors associated with a
  village, such as olive farming.
- **Economic Statistics** store a named indicator and decimal value for a
  reference year and period, such as quarterly employment.

Both resources are linked to a village and a provenance source. New records
enter a human-review workflow and are visible publicly only after verification.
The module owns its HTTP endpoints, DTOs, services, and TypeORM entities. It is
part of the NestJS modular monolith: `EconomyModule` is imported by
[`AppModule`](../src/app.module.ts), registers its entities with TypeORM, and
imports the Village and Source modules to validate references.

## B. Architecture and file structure

```text
src/modules/economy/
├── economy.module.ts
├── economic-activity.controller.ts
├── economic-activity.controller.spec.ts
├── economic-activity.service.ts
├── economic-activity.service.spec.ts
├── economic-statistic.controller.ts
├── economic-statistic.controller.spec.ts
├── economic-statistic.service.ts
├── economic-statistic.service.spec.ts
├── dto/
│   ├── create-economic-activity.dto.ts
│   ├── update-economic-activity.dto.ts
│   ├── economic-activity-query.dto.ts
│   ├── economic-activity-response.dto.ts
│   ├── verify-economic-activity.dto.ts
│   ├── reject-economic-activity.dto.ts
│   ├── create-economic-statistic.dto.ts
│   ├── update-economic-statistic.dto.ts
│   ├── economic-statistic-query.dto.ts
│   ├── economic-statistic-response.dto.ts
│   ├── verify-economic-statistic.dto.ts
│   ├── reject-economic-statistic.dto.ts
│   ├── economic-statistic-period.validator.ts
│   ├── economic-activity.dto.spec.ts
│   └── economic-statistic.dto.spec.ts
├── entities/
│   ├── economic-activity.entity.ts
│   └── economic-statistic.entity.ts
└── enums/
    ├── economic-activity-category.enum.ts
    └── economic-statistic-period-type.enum.ts
```

The implementation layers have distinct responsibilities:

| Layer              | Responsibility                                                                                                                                               |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Controllers        | Define routes, bind path/query/body/user inputs, declare endpoint roles and HTTP response metadata, then delegate to a service.                              |
| DTOs and validator | Validate incoming values, describe request/response shapes for Swagger, and define the statistic period-number rule.                                         |
| Services           | Apply business rules, authorize access to unverified reads, validate Village and Source references, conditionally write records, and map database conflicts. |
| Entities           | Map resource fields, inherited review fields, and relationships to TypeORM/PostgreSQL.                                                                       |
| Migration          | Create the schema-level types, tables, checks, indexes, normalization function, and audit triggers.                                                          |
| Module             | Register entities, controllers, and services, import required modules, and export the services.                                                              |

This separation follows the project's NestJS module patterns and supports
single-responsibility boundaries: HTTP concerns stay in controllers, domain
rules stay in services/validators, and persistence mapping stays in entities
and migrations. Services receive repositories and collaborating services
through NestJS dependency injection. The module uses TypeORM repositories
directly rather than introducing a separate persistence abstraction.

The module configuration is in
[`economy.module.ts`](../src/modules/economy/economy.module.ts). Its entities
are registered with `TypeOrmModule.forFeature`; Village and Source modules are
imports; both Economy services are providers and exports.

## C. Database design

The tables are created by
[`1796069301487-CreateEconomyTables.ts`](../src/database/migrations/1796069301487-CreateEconomyTables.ts).
Both extend the shared review entity, which in turn extends the common base
entity. The `id`, `created_at`, and `updated_at` columns are inherited.

### `economic_activities`

| Column           | PostgreSQL type              | Nullability / default                    | Notes                                                             |
| ---------------- | ---------------------------- | ---------------------------------------- | ----------------------------------------------------------------- |
| `id`             | `uuid`                       | Primary key; default `gen_random_uuid()` | Resource identifier.                                              |
| `village_id`     | `uuid`                       | Not null                                 | Foreign key to `villages(id)`; `ON DELETE RESTRICT`.              |
| `source_id`      | `uuid`                       | Not null                                 | Foreign key to `sources(id)`; `ON DELETE RESTRICT`.               |
| `name`           | `varchar(150)`               | Not null                                 | Original submitted name; uniqueness uses a normalized expression. |
| `category`       | `economic_activity_category` | Not null                                 | Activity category enum.                                           |
| `description`    | `text`                       | Nullable                                 | Optional descriptive text.                                        |
| `status`         | `verification_status`        | Not null; default `PENDING`              | Shared verification state.                                        |
| `reviewed_at`    | `timestamptz`                | Nullable                                 | Timestamp set by the review operation.                            |
| `reviewed_by_id` | `uuid`                       | Nullable                                 | Foreign key to `users(id)`; `ON DELETE RESTRICT`.                 |
| `review_note`    | `text`                       | Nullable                                 | Review or rejection note.                                         |
| `created_at`     | `timestamptz`                | Not null; default `now()`                | Creation timestamp.                                               |
| `updated_at`     | `timestamptz`                | Not null; default `now()`                | TypeORM update timestamp.                                         |

Indexes and constraints:

- `idx_economic_activities_village_id` indexes `village_id`.
- `idx_economic_activities_source_id` indexes `source_id`.
- `uq_economic_activities_verified_village_category_norm_name` is a
  **partial unique index**, active only where `status = 'VERIFIED'`. Its key is
  `(village_id, category, economy_normalize_activity_name(name))`.
- Foreign keys to villages, sources, and the optional reviewer user restrict
  deletion of referenced rows.
- `audit_economic_activities` invokes the shared `audit_log_row()` trigger
  function after inserts, updates, and deletes.

### `economic_statistics`

| Column           | PostgreSQL type                  | Nullability / default                    | Notes                                                                          |
| ---------------- | -------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------ |
| `id`             | `uuid`                           | Primary key; default `gen_random_uuid()` | Resource identifier.                                                           |
| `village_id`     | `uuid`                           | Not null                                 | Foreign key to `villages(id)`; `ON DELETE RESTRICT`.                           |
| `source_id`      | `uuid`                           | Not null                                 | Foreign key to `sources(id)`; `ON DELETE RESTRICT`.                            |
| `indicator`      | `varchar(100)`                   | Not null                                 | Indicator name.                                                                |
| `value`          | `numeric(18,4)`                  | Not null                                 | Decimal value; the API represents it as a string.                              |
| `unit`           | `varchar(50)`                    | Not null                                 | Unit for the value.                                                            |
| `reference_year` | `integer`                        | Not null                                 | Restricted to 1 through 2100.                                                  |
| `period_type`    | `economic_statistic_period_type` | Not null                                 | Annual, quarterly, or monthly.                                                 |
| `period_number`  | `integer`                        | Nullable                                 | Must be null for annual records, otherwise within the selected period's range. |
| `description`    | `text`                           | Nullable                                 | Optional descriptive text.                                                     |
| `status`         | `verification_status`            | Not null; default `PENDING`              | Shared verification state.                                                     |
| `reviewed_at`    | `timestamptz`                    | Nullable                                 | Timestamp set by the review operation.                                         |
| `reviewed_by_id` | `uuid`                           | Nullable                                 | Foreign key to `users(id)`; `ON DELETE RESTRICT`.                              |
| `review_note`    | `text`                           | Nullable                                 | Review or rejection note.                                                      |
| `created_at`     | `timestamptz`                    | Not null; default `now()`                | Creation timestamp.                                                            |
| `updated_at`     | `timestamptz`                    | Not null; default `now()`                | TypeORM update timestamp.                                                      |

Indexes and constraints:

- `idx_economic_statistics_village_id` indexes `village_id`.
- `idx_economic_statistics_source_id` indexes `source_id`.
- `chk_economic_statistics_reference_year_range` enforces
  `reference_year BETWEEN 1 AND 2100`.
- `chk_economic_statistics_period_number` enforces the period/number
  combinations described below.
- `uq_economic_statistics_verified_village_indicator_period` is a partial
  unique index on
  `(village_id, indicator, reference_year, period_type, period_number)` for
  verified rows. It uses `NULLS NOT DISTINCT`, so two annual records with a
  null `period_number` still collide when the other key fields match.
- Foreign keys to villages, sources, and the optional reviewer user restrict
  deletion of referenced rows.
- `audit_economic_statistics` invokes `audit_log_row()` after inserts,
  updates, and deletes.

The Village and Source relations are required. The User relation is optional
and records the reviewer. Audit actor identity is recorded separately by the
shared audit infrastructure; it is not an additional Economy table column.
See [Audit logging](audit.md) for the audit record format and request context.

### Enums

| Enum                          | Values                                                                                |
| ----------------------------- | ------------------------------------------------------------------------------------- |
| `EconomicActivityCategory`    | `AGRICULTURE`, `LIVESTOCK`, `INDUSTRY`, `COMMERCE`, `TOURISM`, `HANDICRAFTS`, `OTHER` |
| `EconomicStatisticPeriodType` | `ANNUAL`, `QUARTERLY`, `MONTHLY`                                                      |
| `VerificationStatus` (shared) | `PENDING`, `VERIFIED`, `REJECTED`                                                     |
| `Role` (shared authorization) | `VIEWER`, `EDITOR`, `VERIFIER`, `ADMIN`                                               |

## D. Business rules and validation

### Economic Activities

- `name` must be a non-empty string containing at least one non-whitespace
  character and be at most 150 characters. The submitted name is stored as
  supplied; the application does not rewrite it to its normalized form.
- `category` must be one of the `EconomicActivityCategory` values.
- A record's verified logical identity is its village, category, and
  normalized name.
- The database function `economy_normalize_activity_name(text)` applies NFC
  Unicode normalization, maps runs of a defined set of whitespace characters
  to a single space, trims surrounding spaces, lowercases, and applies NFC
  normalization again. The partial unique index applies this function to the
  name.
- The unique index only applies to `VERIFIED` rows. Multiple pending or
  rejected submissions with the same logical identity are permitted. Creating
  a record starts it as `PENDING`; a collision is relevant when a record is
  verified.
- A collision on the verified unique index is translated to HTTP 409 by the
  service when the error comes from that specific constraint.

### Economic Statistics

- `value` must be sent as a JSON decimal **string**, not a JSON number,
  matching
  `^-?\d{1,14}(?:\.\d{1,4})?$`: up to 14 integer digits and up to four
  fractional digits, optionally negative. Sending a floating-point JSON
  number is invalid. Neither DTO nor service converts the string to a
  JavaScript `number`, preserving exact precision for PostgreSQL `NUMERIC(18,4)`.
- `referenceYear` must be an integer from 1 through the current calendar year.
  The DTO also retains its 2100 upper bound, and the database check constraint
  enforces the static range from 1 through 2100.
- `periodType` is `ANNUAL`, `QUARTERLY`, or `MONTHLY`:
  - `ANNUAL`: `periodNumber` must be omitted or `null` at creation and is
    stored as `null`.
  - `QUARTERLY`: `periodNumber` must be an integer from 1 through 4.
  - `MONTHLY`: `periodNumber` must be an integer from 1 through 12.
- On update, the service validates the **merged state**: each supplied period
  field is combined with the persisted value of an omitted field before the
  rule is checked. For example, changing a quarterly record to annual requires
  sending `periodNumber: null` if it currently has a number. Changing an
  annual record to quarterly requires a valid number.
- A verified logical identity is
  `(village, indicator, referenceYear, periodType, periodNumber)`. It is not
  normalized in the service or migration. The partial unique index applies
  only to verified rows and uses `NULLS NOT DISTINCT` for annual null periods.
  Multiple pending or rejected records with the same key are allowed.
- A collision on the verified unique index is translated to HTTP 409 when it
  comes from that specific constraint.

### Application checks and database constraints

DTO validation runs through the global NestJS `ValidationPipe`, configured
with transformation, whitelist enforcement, and rejection of unknown
properties. It checks request formats, lengths, enums, UUIDs, and period
rules. Services check that referenced villages and sources exist before
writing. PostgreSQL remains the final authority for foreign keys, native
enums, statistic checks, and verified-record uniqueness, including races
between concurrent requests.

The database has no unique constraint on pending or rejected records. The
activity name normalization function is used by the activity verified-only
unique index; it does not change the stored name or affect search results.

## E. API reference

The application uses a global `/api` prefix and URI versioning with default
version `1`; the routes below therefore start with `/api/v1`. List endpoints
return the shared pagination shape:

```json
{
  "data": [],
  "meta": { "page": 1, "limit": 20, "total": 0, "totalPages": 0 }
}
```

The default query pagination is `page=1`, `limit=20`, `order=asc`; the maximum
limit is 100. Each list has a resource-specific default sort and allowlist
described below. Query strings are validated and transformed by the global
validation pipeline.

### Economic Activities

| Method and route                               | Purpose and access                                                                                              | Request                                                      | Success response                                  |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------- |
| `GET /api/v1/economic-activities`              | List records. Public for `VERIFIED`; `PENDING` or `REJECTED` requires an `EDITOR`, `VERIFIER`, or `ADMIN` user. | Query parameters below.                                      | `200`, paginated `EconomicActivityResponseDto[]`. |
| `GET /api/v1/economic-activities/{id}`         | Find by UUID. Public for `VERIFIED`; same restriction for unverified records.                                   | UUID path parameter.                                         | `200`, one `EconomicActivityResponseDto`.         |
| `POST /api/v1/economic-activities`             | Create a pending record. `EDITOR` or `ADMIN`.                                                                   | `CreateEconomicActivityDto`.                                 | `201`, one `EconomicActivityResponseDto`.         |
| `PATCH /api/v1/economic-activities/{id}`       | Update a pending record. `EDITOR` or `ADMIN`.                                                                   | UUID path parameter and partial `UpdateEconomicActivityDto`. | `200`, updated `EconomicActivityResponseDto`.     |
| `DELETE /api/v1/economic-activities/{id}`      | Delete a pending or rejected record. `ADMIN`.                                                                   | UUID path parameter.                                         | `204`, no response body.                          |
| `POST /api/v1/economic-activities/{id}/verify` | Verify a record. `VERIFIER` or `ADMIN`.                                                                         | UUID path parameter and `VerifyEconomicActivityDto`.         | `200`, reviewed `EconomicActivityResponseDto`.    |
| `POST /api/v1/economic-activities/{id}/reject` | Reject a record. `VERIFIER` or `ADMIN`.                                                                         | UUID path parameter and `RejectEconomicActivityDto`.         | `200`, reviewed `EconomicActivityResponseDto`.    |

Activity list query parameters:

| Parameter               | Validation / behavior                                                                                                                 |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `page`, `limit`         | Integers; page at least 1, limit 1–100. Defaults are 1 and 20.                                                                        |
| `order`                 | `asc` or `desc`; default `asc`.                                                                                                       |
| `sort`                  | `name`, `category`, or `createdAt`; default `name`.                                                                                   |
| `villageId`, `sourceId` | Optional UUID filters.                                                                                                                |
| `category`              | Optional `EconomicActivityCategory`.                                                                                                  |
| `status`                | Optional `PENDING`, `VERIFIED`, or `REJECTED`; omitted means `VERIFIED`. Requesting an unverified status requires an authorized user. |
| `q`                     | Optional name search, up to 150 characters; `%` and `_` are escaped as literal search characters.                                     |

`CreateEconomicActivityDto` requires `villageId`, `sourceId`, `name`, and
`category`; `description` is optional and nullable. The update DTO makes the
same resource fields optional. The verify note is optional (up to 1,000
characters); a reject note is required, non-empty, non-whitespace, and at
most 1,000 characters.

Example create request:

```http
POST /api/v1/economic-activities
Authorization: Bearer <access-token>
Content-Type: application/json
```

```json
{
  "villageId": "00000000-0000-4000-8000-000000000001",
  "sourceId": "00000000-0000-4000-8000-000000000002",
  "name": "Olive farming",
  "category": "AGRICULTURE",
  "description": "Olive production"
}
```

Example response (server-generated IDs and timestamps shown as examples):

```json
{
  "id": "00000000-0000-4000-8000-000000000003",
  "villageId": "00000000-0000-4000-8000-000000000001",
  "sourceId": "00000000-0000-4000-8000-000000000002",
  "name": "Olive farming",
  "category": "AGRICULTURE",
  "description": "Olive production",
  "status": "PENDING",
  "reviewedAt": null,
  "reviewedById": null,
  "reviewNote": null,
  "createdAt": "2026-12-01T05:00:00.000Z",
  "updatedAt": "2026-12-01T05:00:00.000Z"
}
```

Example review request bodies:

```json
{ "reviewNote": "Evidence confirmed" }
```

```json
{ "reviewNote": "The submitted category is incorrect" }
```

The first body is for `verify`; it can also be `{}`. The second is for
`reject`.

### Economic Statistics

| Method and route                               | Purpose and access                                                                                              | Request                                                       | Success response                                   |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | -------------------------------------------------- |
| `GET /api/v1/economic-statistics`              | List records. Public for `VERIFIED`; `PENDING` or `REJECTED` requires an `EDITOR`, `VERIFIER`, or `ADMIN` user. | Query parameters below.                                       | `200`, paginated `EconomicStatisticResponseDto[]`. |
| `GET /api/v1/economic-statistics/{id}`         | Find by UUID. Public for `VERIFIED`; same restriction for unverified records.                                   | UUID path parameter.                                          | `200`, one `EconomicStatisticResponseDto`.         |
| `POST /api/v1/economic-statistics`             | Create a pending record. `EDITOR` or `ADMIN`.                                                                   | `CreateEconomicStatisticDto`.                                 | `201`, one `EconomicStatisticResponseDto`.         |
| `PATCH /api/v1/economic-statistics/{id}`       | Update a pending record. `EDITOR` or `ADMIN`.                                                                   | UUID path parameter and partial `UpdateEconomicStatisticDto`. | `200`, updated `EconomicStatisticResponseDto`.     |
| `DELETE /api/v1/economic-statistics/{id}`      | Delete a pending or rejected record. `ADMIN`.                                                                   | UUID path parameter.                                          | `204`, no response body.                           |
| `POST /api/v1/economic-statistics/{id}/verify` | Verify a record. `VERIFIER` or `ADMIN`.                                                                         | UUID path parameter and `VerifyEconomicStatisticDto`.         | `200`, reviewed `EconomicStatisticResponseDto`.    |
| `POST /api/v1/economic-statistics/{id}/reject` | Reject a record. `VERIFIER` or `ADMIN`.                                                                         | UUID path parameter and `RejectEconomicStatisticDto`.         | `200`, reviewed `EconomicStatisticResponseDto`.    |

Statistic list query parameters:

| Parameter               | Validation / behavior                                                                                                                 |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `page`, `limit`         | Integers; page at least 1, limit 1–100. Defaults are 1 and 20.                                                                        |
| `order`                 | `asc` or `desc`; default `asc`.                                                                                                       |
| `sort`                  | `indicator`, `value`, `referenceYear`, or `createdAt`; default `referenceYear`.                                                       |
| `villageId`, `sourceId` | Optional UUID filters.                                                                                                                |
| `status`                | Optional `PENDING`, `VERIFIED`, or `REJECTED`; omitted means `VERIFIED`. Requesting an unverified status requires an authorized user. |
| `periodType`            | Optional `ANNUAL`, `QUARTERLY`, or `MONTHLY`.                                                                                         |
| `referenceYear`         | Optional integer from 1 through 2100; a query-string value is transformed to a number.                                                |
| `periodNumber`          | Optional integer from 1 through 12; this query filter is range-checked independently and is not cross-validated against `periodType`. |
| `q`                     | Optional indicator search, up to 100 characters; `%` and `_` are escaped as literal search characters.                                |
| `unit`                  | Optional exact-match filter, up to 50 characters.                                                                                     |

The create DTO requires `villageId`, `sourceId`, `indicator`, `value`, `unit`,
`referenceYear`, and `periodType`. `description` is optional and nullable.
`periodNumber` may be omitted or null only for annual data. The update DTO
accepts partial fields and checks the merged period state in the service.
For both DTOs, `value` must be a JSON string containing a decimal; a JSON
number is invalid. Keeping the quoted string preserves all decimal digits
through PostgreSQL `NUMERIC(18,4)` without floating-point conversion. Verify
and reject note rules are the same as for activities.

Example create request (the decimal is intentionally a JSON string):

```http
POST /api/v1/economic-statistics
Authorization: Bearer <access-token>
Content-Type: application/json
```

```json
{
  "villageId": "00000000-0000-4000-8000-000000000001",
  "sourceId": "00000000-0000-4000-8000-000000000002",
  "indicator": "employment",
  "value": "12500.5",
  "unit": "people",
  "referenceYear": 2025,
  "periodType": "QUARTERLY",
  "periodNumber": 2,
  "description": "Employment data"
}
```

For example, `"value": 12500.5` (without JSON quotes) is invalid. Send the
decimal as `"value": "12500.5"` so exact decimal precision is preserved.

Example response:

```json
{
  "id": "00000000-0000-4000-8000-000000000003",
  "villageId": "00000000-0000-4000-8000-000000000001",
  "sourceId": "00000000-0000-4000-8000-000000000002",
  "indicator": "employment",
  "value": "12345678901234.1200",
  "unit": "people",
  "referenceYear": 2025,
  "periodType": "QUARTERLY",
  "periodNumber": 2,
  "description": "Employment data",
  "status": "PENDING",
  "reviewedAt": null,
  "reviewedById": null,
  "reviewNote": null,
  "createdAt": "2026-12-01T05:00:00.000Z",
  "updatedAt": "2026-12-01T05:00:00.000Z"
}
```

To change an existing quarterly record to annual, the update must clear its
period number:

```json
{
  "periodType": "ANNUAL",
  "periodNumber": null
}
```

### Shared endpoint errors and response shape

Path IDs are parsed as UUIDs; malformed IDs produce `400 Bad Request`, and a
valid path UUID for a missing Economy resource produces `404 Not Found`.
Request validation errors produce `400 Bad Request`. The global exception
filter returns the project's standard error envelope; for example:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [
      {
        "field": "value",
        "messages": [
          "value must be a decimal string with up to 14 integer digits and up to 4 fractional digits"
        ]
      }
    ],
    "path": "/api/v1/economic-statistics",
    "timestamp": "2026-12-01T05:00:00.000Z",
    "correlationId": "request-correlation-id"
  }
}
```

`correlationId` is optional. Other errors use the same envelope with a status
code-derived `code` and the actual exception message; unknown server errors
are returned as a generic 500 response without internal details.

| Status                     | Economy-specific cases                                                                                                                                                |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `400 Bad Request`          | Invalid path UUID or DTO/query validation failure, including invalid statistic period data.                                                                           |
| `401 Unauthorized`         | Missing authentication for unverified data or a role-protected operation; also a malformed, invalid, or expired bearer token.                                         |
| `403 Forbidden`            | Authenticated user has a role not allowed for an operation or for reading an unverified record.                                                                       |
| `404 Not Found`            | Economy resource requested by its path ID does not exist.                                                                                                             |
| `409 Conflict`             | Disallowed review transition, verified identity collision, update/delete/review race, attempt to update a non-pending record, or attempt to delete a verified record. |
| `422 Unprocessable Entity` | Body `villageId` or `sourceId` reference does not exist.                                                                                                              |

Malformed path UUIDs return 400, while a well-formed path UUID for a missing
Economy resource returns 404. Missing body `villageId` and `sourceId`
references both return 422: Economy translates the Village service's missing
reference exception, and Source validates its reference directly. PostgreSQL
foreign keys still protect the relationships.

## F. Authentication and authorization

The global JWT guard permits requests without an authorization header to
continue as anonymous. A missing token is therefore not itself an error for
the public read endpoints. If a bearer token is supplied but is malformed,
invalid, or expired, the guard returns 401 rather than treating the request as
anonymous.

| Operation / data                               | Allowed access                                                                             |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Read `VERIFIED` rows (`GET` list and find-one) | Public, including `VIEWER`; no token is required.                                          |
| Read `PENDING` or `REJECTED` rows              | `EDITOR`, `VERIFIER`, or `ADMIN`; anonymous callers receive 401 and `VIEWER` receives 403. |
| Create                                         | `EDITOR`, `ADMIN`.                                                                         |
| Update a pending record                        | `EDITOR`, `ADMIN`.                                                                         |
| Delete a pending or rejected record            | `ADMIN`.                                                                                   |
| Verify or reject                               | `VERIFIER`, `ADMIN`.                                                                       |

The create/update/delete/review role restrictions are declared with `@Roles`
on the controllers and enforced by the global `RolesGuard`. Roles are explicit,
not hierarchical: each route lists every accepted role. Unverified-read access
is also checked in each service, which distinguishes no authenticated user
(401) from an authenticated but disallowed `VIEWER` (403).

On verify/reject routes, the controller gets the authenticated user through
`@CurrentUser()` and passes `user.id` to the service as `reviewerId`. The client
cannot choose the stored reviewer identity through the review DTO.

## G. Verification workflow

New records are created with `PENDING` status and null review metadata.
Review operations record the reviewer ID, current timestamp, and note (null
when omitted for verification). The allowed transitions come from the shared
verification transition helper:

```mermaid
stateDiagram-v2
    [*] --> PENDING: create
    PENDING --> VERIFIED: verify
    PENDING --> REJECTED: reject
    VERIFIED --> REJECTED: reject
    REJECTED --> [*]: final
```

Thus, `VERIFIED` records may be rejected later, but cannot be verified again;
`REJECTED` records cannot transition further. The review endpoint uses a
conditional update matching the record's observed status. If the record
changed concurrently and the update affects no row, the service returns 409.
Trying a transition not allowed by the helper also returns 409.

Verification may collide with the partial unique index for verified logical
identities. The matching database unique-constraint error is converted to 409.
Other database errors are not mislabeled as duplicate conflicts.

Review DTO rules:

- Verify accepts an optional string note, up to 1,000 characters. An omitted
  note is stored as null. The DTO does not require nonblank content.
- Reject requires a string with at least one non-whitespace character, up to
  1,000 characters.

## H. Error handling

The API uses the global validation pipe and exception filter configured in
[`setup-app.ts`](../src/setup-app.ts). Validation exceptions include a
field-oriented `details` array; other HTTP exceptions are mapped to the common
error envelope. The Economy services use these exceptions:

- `NotFoundException` for a missing activity/statistic requested by its path
  ID.
- `UnprocessableEntityException` for a missing body `villageId` or `sourceId`
  reference.
- `UnauthorizedException` when a caller without an authenticated user tries
  to read a non-verified record.
- `ForbiddenException` when an authenticated user's role cannot read an
  unverified record; the global role guard also returns this for a
  role-protected route.
- `ConflictException` for disallowed state transitions, verified-identity
  unique-index collisions, update/delete/review operations that lose a race,
  updates to non-pending records, and attempts to delete verified records.
- `ValidationException` for a statistic update whose merged period state is
  invalid; the global pipeline also uses this exception for DTO validation.

Path UUID parsing is handled by Nest's `ParseUUIDPipe` and returns 400 for an
invalid UUID. These status codes are serialized by the shared
[`HttpExceptionFilter`](../src/common/errors/http-exception.filter.ts); the
filter returns a generic 500 message for unexpected server errors.

## I. Database migration and audit

The Economy schema migration is
[`1796069301487-CreateEconomyTables.ts`](../src/database/migrations/1796069301487-CreateEconomyTables.ts).
It creates:

- PostgreSQL enums `economic_activity_category` and
  `economic_statistic_period_type`.
- Tables `economic_activities` and `economic_statistics`.
- Village, Source, and reviewer User foreign keys with `ON DELETE RESTRICT`.
- Statistic year and period checks.
- Village/source lookup indexes and verified-only unique indexes.
- The immutable `economy_normalize_activity_name(text)` database function
  and the activity normalized-identity index.
- One `audit_log_row()` trigger for each Economy table.

The migration depends on the shared `verification_status` type and the
existing `audit_log_row()` function, as well as the referenced Village,
Source, and User tables. Those are created by earlier project migrations.
Economy writes are therefore included in the existing database-trigger audit
mechanism; read operations do not invoke these row triggers. See
[`docs/audit.md`](audit.md) for audit actor/correlation context and the audit
record fields.

The `down()` method drops the Economy triggers, tables, normalization
function, and Economy-specific enum types. It does not drop the shared
verification enum or audit function. Rolling it back drops the Economy tables
and their data.

The project uses a migration-only schema strategy: TypeORM loads migrations
from `src/database/migrations`, has `synchronize: false`, and can run
migrations through the configured migration mechanism. The migration source
was inspected for this documentation; this task did not execute it against
PostgreSQL.

## J. Testing

Economy tests live alongside the module source:

| Test file                                                                                               | Coverage                                                                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`economic-activity.service.spec.ts`](../src/modules/economy/economic-activity.service.spec.ts)         | Activity create/reference validation, list filters and access, public verified reads, review transitions and conflicts, conditional updates/deletes, and verified identity conflicts.                     |
| [`economic-statistic.service.spec.ts`](../src/modules/economy/economic-statistic.service.spec.ts)       | Statistic create/reference validation, decimal-string preservation, list filtering/access, review transitions/conflicts, merged period update rules, conditional writes, and verified identity conflicts. |
| [`economic-activity.controller.spec.ts`](../src/modules/economy/economic-activity.controller.spec.ts)   | Delegation, argument/user forwarding, reviewer identity, and HTTP response metadata using mocked services.                                                                                                |
| [`economic-statistic.controller.spec.ts`](../src/modules/economy/economic-statistic.controller.spec.ts) | Delegation, argument/user forwarding, reviewer identity, and HTTP response metadata using mocked services.                                                                                                |
| [`dto/economic-activity.dto.spec.ts`](../src/modules/economy/dto/economic-activity.dto.spec.ts)         | Activity DTO required/optional fields, UUID/category/name validation, query filters, and review-note rules.                                                                                               |
| [`dto/economic-statistic.dto.spec.ts`](../src/modules/economy/dto/economic-statistic.dto.spec.ts)       | Decimal strings, year and period rules, partial period updates, query validation, length/enum/UUID checks, and review-note rules.                                                                         |
| [`economic-activities.e2e-spec.ts`](../test/economic-activities.e2e-spec.ts)                            | HTTP create/default visibility, role-gated unverified access, review transitions/metadata, normalized identity conflicts, body references, and path ID errors.                                            |
| [`economic-statistics.e2e-spec.ts`](../test/economic-statistics.e2e-spec.ts)                            | HTTP decimal precision, visibility/access, review transitions, identity conflicts, period create/update validation, future years, body references, and path ID errors.                                    |

The controller tests use service mocks; the DTO tests use `class-validator`;
the service tests mock repositories and external module services. These are
unit tests and do not require a live PostgreSQL server. The E2E tests use the
shared application fixture and require a PostgreSQL database with the existing
schema.

Run the Economy tests:

```bash
npm test -- --runInBand modules/economy
```

Run the full Jest suite:

```bash
npm test -- --runInBand
```

Build and typecheck:

```bash
npm run build
npm run typecheck
```

These commands correspond to the scripts in `package.json`.

## K. Known limitations and operational notes

- **Implemented and unit-tested:** the service rules, controller delegation,
  DTO validation, public/authorized reads, pending-record review operations,
  and conditional-write conflicts have corresponding Jest tests.
- **Implemented but not directly asserted by an Economy service test:** the
  shared transition helper permits `VERIFIED` to `REJECTED`; the Economy tests
  cover pending review and invalid transitions, but do not directly exercise
  rejecting an already verified record.
- **Implemented but not database-integration-verified here:** PostgreSQL
  migration execution, checks, foreign keys, partial unique indexes,
  normalization behavior in the PostgreSQL runtime, and trigger-generated
  audit rows. No live PostgreSQL migration or integration test was run for
  this documentation task.
- The statistic unique index uses PostgreSQL's `NULLS NOT DISTINCT` syntax;
  the target database must support that syntax.
- **Verified-only uniqueness:** pending and rejected duplicates are allowed;
  uniqueness is enforced only when the status is `VERIFIED`.
- **Name normalization:** the normalized activity name is an index key, not a
  separately stored or returned field.
- **Statistic query period filter:** the list DTO validates
  `periodNumber` from 1 to 12 but does not check it against the supplied
  `periodType`; the period-pair invariant applies to persisted records and is
  enforced on create/update and by the database check.
- **Scope of endpoints:** the controllers expose CRUD/list/find and review
  operations for the two resources. They do not expose aggregate economic
  reports or export endpoints.
- The Economy module does not own Village, Source, User, shared authentication,
  or audit-log storage; those remain in their respective modules and shared
  infrastructure.
