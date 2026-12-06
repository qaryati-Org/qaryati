# Database ERD

The diagram documents the application schema. Its migrations are in
`src/database/migrations/`.

```mermaid
erDiagram
    governorates {
        uuid id PK
        varchar(100) name_ar
        varchar(100) name_en
    }

    municipalities {
        uuid id PK
        varchar(150) name_ar
        varchar(150) name_en
        municipality_type type
        uuid governorate_id FK
    }

    villages {
        uuid id PK
        varchar(150) name_ar
        varchar(150) name_en
        uuid governorate_id FK
        uuid municipality_id FK
        text name_origin
        float8 latitude
        float8 longitude
        text location_description
        integer elevation_m
        float8 area_km2
    }

    village_names {
        uuid id PK
        uuid village_id FK
        varchar(150) name
        village_name_type type
        varchar(2) language
        varchar(100) period
        text note
        uuid source_id FK
    }

    sources {
        uuid id PK
        varchar(255) title
        source_type type
        varchar(255) author
        text url
        integer year
    }

    users {
        uuid id PK
        varchar(255) email
        varchar(255) password_hash
        varchar(100) display_name
        user_role role
        boolean is_active
    }

    economic_activities {
        uuid id PK
        uuid village_id FK
        uuid source_id FK
        varchar(150) name
        economic_activity_category category
        text description
        verification_status status
        timestamptz reviewed_at
        uuid reviewed_by_id FK
        text review_note
    }

    economic_statistics {
        uuid id PK
        uuid village_id FK
        uuid source_id FK
        varchar(100) indicator
        numeric(18,4) value
        varchar(50) unit
        integer reference_year
        economic_statistic_period_type period_type
        integer period_number
        text description
        verification_status status
        timestamptz reviewed_at
        uuid reviewed_by_id FK
        text review_note
    }

    facilities {
        uuid id PK
        uuid village_id FK
        uuid source_id FK
        varchar(150) name
        facility_type type
        text description
        text address
        float8 latitude
        float8 longitude
        verification_status status
        timestamptz reviewed_at
        uuid reviewed_by_id FK
        text review_note
    }

    village_services {
        uuid id PK
        uuid village_id FK
        uuid source_id FK
        village_service_type service_type
        service_availability availability
        varchar(100) coverage
        varchar(100) quality
        text description
        verification_status status
        timestamptz reviewed_at
        uuid reviewed_by_id FK
        text review_note
    }

    refresh_tokens {
        uuid id PK
        uuid user_id FK
        char(64) token_hash
        uuid family_id
        timestamptz expires_at
        timestamptz revoked_at
    }

    audit_logs {
        uuid id PK
        varchar(63) table_name
        uuid record_id
        audit_action action
        uuid actor_id
        varchar(64) correlation_id
        jsonb old_data
        jsonb new_data
        text[] changed_columns
    }

    population_records {
        uuid id PK
        uuid village_id FK
        uuid source_id FK
        integer value
        integer reference_year
        verification_status status
        timestamptz reviewed_at
        uuid reviewed_by_id FK
        text review_note
    }

    history_records {
        uuid id PK
        uuid village_id FK
        uuid source_id FK
        history_record_type type
        varchar(255) title
        text description
        integer start_year
        integer end_year
        verification_status status
        timestamptz reviewed_at
        uuid reviewed_by_id FK
        text review_note
    }

    landmarks {
        uuid id PK
        uuid village_id FK
        uuid source_id FK
        varchar(255) name
        landmark_type type
        text description
        verification_status status
        timestamptz reviewed_at
        uuid reviewed_by_id FK
        text review_note
    }

    cultural_traits {
        uuid id PK
        uuid village_id FK
        uuid source_id FK
        cultural_trait_type type
        varchar(255) name
        text description
        verification_status status
        timestamptz reviewed_at
        uuid reviewed_by_id FK
        text review_note
    }

    villages ||--o{ economic_activities : has
    villages ||--o{ economic_statistics : has
    villages ||--o{ facilities : has
    villages ||--o{ village_services : has
    sources ||--o{ economic_activities : supports
    sources ||--o{ economic_statistics : supports
    sources ||--o{ facilities : supports
    sources ||--o{ village_services : supports
    users o|--o{ economic_activities : reviews
    users o|--o{ economic_statistics : reviews
    users o|--o{ facilities : reviews
    users o|--o{ village_services : reviews
    users ||--o{ refresh_tokens : owns
    governorates ||--o{ municipalities : governs
    governorates ||--o{ villages : governs
    municipalities o|--o{ villages : groups
    villages ||--o{ village_names : has
    villages ||--o{ population_records : has
    villages ||--o{ history_records : has
    villages ||--o{ landmarks : has
    villages ||--o{ cultural_traits : has
    sources o|--o{ village_names : documents
    sources ||--o{ population_records : supports
    sources ||--o{ history_records : supports
    sources ||--o{ landmarks : supports
    sources ||--o{ cultural_traits : supports
    users o|--o{ population_records : reviews
    users o|--o{ history_records : reviews
    users o|--o{ landmarks : reviews
    users o|--o{ cultural_traits : reviews
```

Where present, repetitive `created_at` and `updated_at` columns are omitted.
`refresh_tokens` and `audit_logs` have `created_at` but no `updated_at`.
Optional scalar columns are `municipalities.name_en`;
`villages.name_en`, `name_origin`, `latitude`, `longitude`,
`location_description`, `elevation_m`, and `area_km2`;
`village_names.period` and `note`;
`economic_activities.description`; `economic_statistics.period_number` and
`description`; `facilities.description`, `address`, `latitude`, and
`longitude`; `village_services.coverage`, `quality`, and `description`;
`sources.author`, `url`, and `year`; `history_records.start_year` and
`end_year`; `refresh_tokens.revoked_at`; `audit_logs.actor_id`,
`correlation_id`, `old_data`, `new_data`, and `changed_columns`; and
`reviewed_at` and `review_note` on the verifiable record tables. Optional
foreign keys are shown by the zero-or-one ends of their relationships. All
foreign keys use `ON DELETE RESTRICT` except
`village_names.village_id` and `refresh_tokens.user_id`, which cascade when
their referenced row is deleted. `audit_logs` has no foreign keys; database
triggers populate it.

## Important constraints

### Governorates and Villages

- `governorates.name_ar` and `governorates.name_en` are each unique.
- Villages are unique by `(governorate_id, name_ar)`. Municipalities are
  unique by `(governorate_id, name_ar)`.
- A Village requires a Governorate. Its Municipality is optional; when set,
  the composite foreign key `(municipality_id, governorate_id)` requires that
  Municipality to belong to the same Governorate. Municipalities also have a
  unique `(id, governorate_id)` key referenced by this foreign key.
- Village coordinates are both null or both set and within latitude/longitude
  bounds (`chk_villages_coordinates`).
- Location details are optional because reliable values are not known for
  every village. When set, `elevation_m` is between -500 and 2000 metres (the
  Dead Sea shore is about -430 m) and `area_km2` is positive
  (`chk_villages_elevation`, `chk_villages_area`). The API also rejects an
  area above 1000 km² and an elevation that is not a whole number of metres.

### Sources and Users

- `sources.year`, when present, must be between 1 and 2100.
- `users.email` is unique and must be lowercase.

### Village Names

- `(village_id, name)` is unique, and `language` must contain exactly two
  lowercase letters.
- `source_id` is nullable. Deleting a Village cascades to its Village Names;
  deleting a referenced Source is restricted.

### Economy

- Economic Activities and Economic Statistics require a Village and Source;
  `reviewed_by_id` is optional and its foreign key uses `ON DELETE RESTRICT`.
- Economic Statistics reference years are between 1 and 2100. Annual periods
  have no `period_number`; quarterly periods use 1-4 and monthly periods use
  1-12.
- Partial unique indexes apply only to VERIFIED rows: normalized activity name
  per `(village_id, category)`, and statistic indicator per
  `(village_id, reference_year, period_type, period_number)`.

### Facilities and Village Services

- Both tables require a Village and Source; `reviewed_by_id` is optional.
- Facility coordinates must both be null or both be present and within
  latitude/longitude bounds.
- Partial unique indexes apply only to VERIFIED rows: facilities by Village,
  type, and normalized name; services by `(village_id, service_type)`.

### Population

- `value` cannot be negative, and `reference_year` must be between 1 and 2100.
- `(village_id, reference_year, value, source_id)` is unique.
- A partial unique index allows at most one VERIFIED record per
  `(village_id, reference_year)`.

### History

- `type` is `OVERVIEW` or `EVENT`. A partial unique index allows at most one
  `OVERVIEW` per Village, regardless of verification status.
- An `end_year` requires a `start_year`; year zero is prohibited, each year
  must be at most 2100, and `start_year` must not exceed `end_year` when both
  are set. Negative years are not prohibited by these checks.

### Landmarks and Cultural Traits

- Each record requires a Village and a Source; `reviewed_by_id` is an
  optional foreign key to Users.
- `status` uses the `verification_status` enum (`PENDING`, `VERIFIED`,
  `REJECTED`) and defaults to `PENDING`.

The migrations also add GIN trigram indexes for normalized Village and
Village Name searches.

## Data modeling decisions

- **Conflicting information:** Different sourced factual claims are retained
  as separate records rather than overwriting earlier evidence. The backend
  does not automatically detect contradictions between sources.
- **Data provenance:** Population, History, Landmarks, Cultural Traits,
  Economic Activities, Economic Statistics, Facilities, and Village Services
  require a reference to the shared Source table. This supports traceability
  without duplicating source metadata. A Village Name may also reference a
  Source, but its `source_id` is optional.
- **Verification fields:** Each verifiable fact record stores its own status,
  reviewer ID, review timestamp, and review note because review decisions
  apply to individual records. These fields do not provide a complete audit
  history.

See [ADR-003: Conflict Handling and Data Provenance](adr/003-conflict-handling-and-provenance.md).
