# Qaryati – Palestinian Villages Knowledge Platform

Backend API that stores structured, sourced information about Palestinian
villages: identity and names, administrative affiliation, geography,
population history, history and heritage, local economy and facilities.

Stack: **NestJS (TypeScript) · PostgreSQL 16 · TypeORM · Docker**.

**Public API documentation (API-Dog): <https://5r4b2l6mhx.apidog.io>**:
all 84 endpoints with request bodies, auth and example responses, including
errors.

## Features

- **Villages**: Arabic and English names, alternative spellings and
  historical names, governorate and municipality, coordinates, location
  description, elevation and land area.
- **Search**: one query over Arabic, English and alternative names, ranked by
  relevance and tolerant of spelling differences (PostgreSQL trigram indexes).
- **Village knowledge**: population records, history, landmarks, cultural
  traits, economic activities and statistics, facilities and village
  services, each linked to the **sources** it comes from.
- **Verification workflow**: contributed facts start as `PENDING` and are
  verified or rejected by a `VERIFIER`. Conflicting values from different
  sources are kept side by side, never overwritten.
- **Geography**: geocode a village through OpenStreetMap Nominatim (with
  timeout, retry, rate limit and cache) and find villages within a radius.
- **Security**: JWT access and refresh tokens, roles (`VIEWER`, `EDITOR`,
  `VERIFIER`, `ADMIN`), login rate limiting and one error format for every
  endpoint.
- **Audit log**: database triggers record every insert, update and delete,
  with who made it and the values before and after.

### Beyond the original proposal

- Relevance-ranked, typo-tolerant search with trigram indexes, measured with
  k6 load tests (about 22× faster at p95 on 50,000 villages).
- Database-trigger audit log that also covers raw SQL writes.
- Verification workflow with side-by-side conflicting records and population
  conflict reports.
- Nearby-villages search by radius.
- Village location details: description, elevation and land area, checked by
  database constraints.
- Performance test suite (k6) for search, heritage lists and authenticated
  writes, with before/after results.
- CI pipeline that runs lint, type checks, the build, unit and e2e tests
  against a real PostgreSQL, and a Docker image build on every push and pull request.

## Quick start

```bash
cp .env.example .env          # then set DB_PASSWORD, ADMIN_EMAIL and ADMIN_PASSWORD
docker compose up -d --build  # API on :3000, Postgres on :5433
npm ci && npm run seed        # load the 116 real villages (safe to re-run)
```

- In `.env`, uncomment `ADMIN_EMAIL` and `ADMIN_PASSWORD` (at least 12
  characters) before starting. The API creates this admin on startup, so you
  can log in and use every endpoint.
- A new database has the 16 governorates but no villages until
  `npm run seed` runs. Run it once the health check below answers `ok` (the
  API creates the tables on startup). The seed reads the same `.env` and
  connects to Postgres on `localhost:5433`.
- To use another host port for the API, change `PORT` in `.env`; inside
  Docker the API always listens on 3000.

- Health: <http://localhost:3000/api/v1/health>
- Swagger UI: <http://localhost:3000/api/docs>
- OpenAPI JSON (import into API-Dog): <http://localhost:3000/api/docs-json>

Endpoints with a lock icon need an access token. Get one from
`POST /api/v1/auth/login`, click **Authorize** in Swagger UI and paste the
`accessToken`. Swagger UI then sends it to every locked endpoint. In API-Dog,
set the auth type to Bearer Token.

### Local development (API outside Docker)

```bash
npm ci
docker compose up -d db
npm run start:dev
```

### Tests

```bash
npm test            # unit tests
npm run test:e2e    # e2e tests (needs `docker compose up -d db`)
npm run lint:check
npm run typecheck   # type-checks src and test, including *.spec.ts
```

### Migrations

The schema changes only through migrations (`synchronize` is off).
They run automatically on startup (`DB_RUN_MIGRATIONS=true`).

```bash
npm run migration:generate src/database/migrations/AddPopulationRecords  # from entity changes
npm run migration:create src/database/migrations/AddSearchIndexes        # empty, hand-written
npm run migration:run
npm run migration:revert
```

### Seed data

```bash
npm run seed                          # real villages + alternative names (safe to re-run)
npm run seed:perf                     # 50,000 synthetic villages for k6 load tests
npm run seed:perf -- --count 20000    # a chosen number instead
npm run seed:perf -- --clear          # remove all synthetic rows
```

- `npm run seed` adds about 116 real villages in all 16 governorates and some
  well-known alternative and historical names. Existing rows are never
  overwritten. Population figures and source citations are not seeded: they
  should be entered with their real provenance.
- `npm run seed:perf` is only for performance testing. Synthetic villages have
  an English name starting with `PERF `, and the same names are generated on
  every run, so before/after measurements compare the same data. It refuses
  to run with `NODE_ENV=production`.

### Load tests (k6)

```bash
npm run seed:perf                        # the data set the tests are measured on
npm run build && node dist/main          # run the API from the production build
k6 run k6/search-read-heavy.js           # read-heavy: GET /villages/search
k6 run -e ADMIN_EMAIL=… -e ADMIN_PASSWORD=… k6/authenticated-write.js
                                         # authenticated writes + logins
```

Results and analysis: [docs/performance/search.md](docs/performance/search.md).
Trigram indexes made search about 22× faster at p95 (470 ms → 22 ms) with 50
concurrent users on 50,000 villages.

Heritage list benchmark: [docs/performance/heritage.md](docs/performance/heritage.md).

Authenticated write test: [docs/performance/write.md](docs/performance/write.md).
Replacing full village loads in existence checks with one indexed query gave
about 9% more throughput and 14% lower p95 (170 ms → 147 ms) with 50
concurrent editors. The write test needs an EDITOR or ADMIN account and a
high `AUTH_RATE_LIMIT` (all virtual users share one IP).

## Architecture

A **modular monolith**: one NestJS application and one PostgreSQL database,
split into feature modules that each team member owns
([ADR-001](docs/adr/001-modular-monolith.md)).

```mermaid
flowchart LR
    C[Clients<br/>API-Dog · k6] -- "HTTP /api/v1" --> API
    subgraph API["Qaryati API (NestJS)"]
        direction TB
        MW[middleware · global guard · validation · error filter]
        M[feature modules<br/>village · source · population · history · heritage<br/>auth · users · geocoding · geography · economy · facilities]
        MW --> M
    end
    API -- "TypeORM + native SQL" --> DB[(PostgreSQL 16)]
    API -- "timeout · retry · rate limit · cache" --> N[Nominatim]
```

- Inside a module: **controller → service → repository**, with DTOs for input
  validation and response shaping.
- Modules talk only through **exported services**, never through another
  module's tables. Shared code lives in `src/common/`.
- Data rules (unique names, valid years, foreign keys) are enforced by
  **database constraints** and mapped to clear `409`/`422` errors.
- Conflicting facts from different sources are stored as **separate
  records** (`PENDING → VERIFIED / REJECTED`) and never silently overwritten.

Full description with module, request-flow and CI diagrams:
**[docs/architecture.md](docs/architecture.md)**.

Database schema and modeling decisions:
**[Database ERD and data modeling decisions](docs/erd.md)**.

## Project structure

```
src/
  main.ts, setup-app.ts     bootstrap: /api/v1 prefix, validation, error filter, Swagger
  config/                   typed config + startup validation of env vars
  database/                 TypeORM options, CLI data source, migrations/
  common/                   shared building blocks (errors, pagination, logging, base entity)
  health/                   GET /api/v1/health
  modules/<feature>/        one folder per feature module (controller, service, dto, entities)
```

## API conventions

- All endpoints are under `/api/v1/...`.
- List endpoints accept `page`, `limit` (max 100), `sort`, `order`, and return
  `{ data: [...], meta: { page, limit, total, totalPages } }`.
- Every error has the same shape:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [
      { "field": "page", "messages": ["page must not be less than 1"] }
    ],
    "path": "/api/v1/villages?page=0",
    "timestamp": "2026-10-27T12:08:16.885Z",
    "correlationId": "88c9b01e-…"
  }
}
```

- Send `x-correlation-id` to trace a request; it is echoed in the response,
  the logs, and error bodies.

## Authentication

- `GET` endpoints are public. Write endpoints need
  `Authorization: Bearer <accessToken>` and a role: create/update `EDITOR`
  or `ADMIN`, verify/reject `VERIFIER` or `ADMIN`, delete `ADMIN` (the one
  exception is listed in [docs/auth.md](docs/auth.md#roles)).
- Get tokens from `POST /api/v1/auth/register` (always `VIEWER`) or
  `POST /api/v1/auth/login`; renew them with `POST /api/v1/auth/refresh`.
- No token on a protected endpoint returns `401`, a role that is not allowed
  returns `403`, too many login attempts return `429`.
- Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env` to create the first admin
  at startup. In production `JWT_ACCESS_SECRET` is required.
- CORS is off by default. To call the API from a browser app on another
  origin, list it in `CORS_ORIGINS`, e.g. `http://localhost:5173`.

Details, configuration and test helpers: [docs/auth.md](docs/auth.md).
Design decisions: [ADR-002](docs/adr/002-auth-and-token-strategy.md).

## Audit log

- Every insert, update and delete of village data and users is recorded in
  `audit_logs`: who (`actorId`), which record, values before and after,
  changed columns, when, and the request's correlation id.
- Recorded by database triggers, so it covers every write path, including
  raw SQL. Password hashes are never stored.
- `GET /api/v1/audit-logs` (`ADMIN` only) with filters `tableName`,
  `recordId`, `actorId`, `action`, `from`, `to`; newest first.

Details: [docs/audit.md](docs/audit.md). Design decision:
[ADR-005](docs/adr/005-audit-log-with-database-triggers.md). Cost:
[docs/performance/audit.md](docs/performance/audit.md).

## Population data rules

- A population value of `0` is valid and represents a documented depopulated
  village; negative values are invalid.
- Population records retain the reviewer through `reviewed_by_id`, which
  restricts deleting a referenced user. Deactivate reviewers with
  `is_active = false` instead of deleting their accounts, so the review
  history remains attributable.

## Facilities

Facilities and Village Services are documented together in
[docs/facilities.md](docs/facilities.md). Both subdomains are owned by the
single Facilities NestJS module.

## Documentation

| Topic                       | Document                                                                                                                                                   |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Architecture                | [docs/architecture.md](docs/architecture.md)                                                                                                               |
| Database ERD                | [docs/erd.md](docs/erd.md)                                                                                                                                 |
| Authentication and security | [docs/auth.md](docs/auth.md)                                                                                                                               |
| Audit log                   | [docs/audit.md](docs/audit.md)                                                                                                                             |
| Sources and provenance      | [docs/sources.md](docs/sources.md)                                                                                                                         |
| Population                  | [docs/population.md](docs/population.md)                                                                                                                   |
| History                     | [docs/history.md](docs/history.md)                                                                                                                         |
| Landmarks                   | [docs/landmarks.md](docs/landmarks.md)                                                                                                                     |
| Cultural traits             | [docs/cultural-traits.md](docs/cultural-traits.md)                                                                                                         |
| Geography                   | [docs/geography.md](docs/geography.md)                                                                                                                     |
| External API (geocoding)    | [docs/geocoding.md](docs/geocoding.md)                                                                                                                     |
| Economy                     | [docs/economy.md](docs/economy.md)                                                                                                                         |
| Facilities and services     | [docs/facilities.md](docs/facilities.md)                                                                                                                   |
| Performance results         | [search](docs/performance/search.md) · [heritage](docs/performance/heritage.md) · [writes](docs/performance/write.md) · [audit](docs/performance/audit.md) |

Architecture decision records:

- [ADR-001: Modular monolith](docs/adr/001-modular-monolith.md)
- [ADR-002: Authentication and token strategy](docs/adr/002-auth-and-token-strategy.md)
- [ADR-003: Conflict handling and data provenance](docs/adr/003-conflict-handling-and-provenance.md)
- [ADR-004: Geocoding caching strategy](docs/adr/004-geocoding-caching-strategy.md)
- [ADR-005: Audit log with database triggers](docs/adr/005-audit-log-with-database-triggers.md)

## Team

| Member | Area                                                   |
| ------ | ------------------------------------------------------ |
| Rashad | Village core, search, project infrastructure           |
| Lina   | Auth, users, roles, audit log, security config         |
| Ahmad  | Sources/provenance, population, history, heritage      |
| Yahya  | Geography, external geocoding API, economy, facilities |

See [CONTRIBUTING.md](CONTRIBUTING.md) for the Git workflow,
[docs/architecture.md](docs/architecture.md) for the architecture and
[docs/adr](docs/adr) for architecture decisions.
