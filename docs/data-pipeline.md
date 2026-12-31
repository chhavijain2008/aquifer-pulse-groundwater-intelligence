# Aquifer Pulse data and intelligence pipeline

## Provenance contract

Every ingested or persisted record must use `data_origin`:
- `synthetic`: simulator-generated demo values only.
- `observed`: source measurements. Include a source agency/name/file.
- `derived`: model output, reconstructed values or calculated indicators.

`processing_status` distinguishes `raw`, `cleaned`, `reconstructed` and `modelled`.
Do not promote reconstructed monthly values to original observations. The report
requires original CGWB observations for primary evaluation wherever possible.

## Supabase integration

The browser uses only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
Never put a service-role key in a Vite variable or frontend bundle.

Migration `202612260002` leaves browser roles with `SELECT` on `regions` and
`region_sector_demand` only. All other reads and writes go through the server
functions in `src/lib/aquifer/persist-forecast.server.ts`, which verify the
user's token and the `AQUIFER_INGESTION_USER_IDS` allowlist. The server needs
`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` and
`AQUIFER_INGESTION_USER_IDS`.

No migration creates the ten domain tables. Apply `202612260001`, `202612260002`, then
`202612310003` after checking the remote schema and taking a backup. The last
one enables RLS and adds read policies for the two public reference tables.

## Ingestion interfaces

`src/lib/aquifer/source-pipeline.ts` exposes validated ingestion and history
retrieval functions for:
- `monitoring_wells`
- `groundwater_observations`
- `climate_observations`
- `resource_assessments`

CSV import adapters should map source files into these typed inputs. Keep the
original file unchanged and retain source agency, file, station identifier,
measurement date, units and quality flags. Do not seed observed records from
simulator values.

### Expected CSV fields

| File | Required | Optional |
| --- | --- | --- |
| Monitoring wells | `well_code,region_id,latitude,longitude` | `well_name,aquifer` |
| Groundwater | `well_id,observation_date,depth_m_bgl` | `measurement_method` |
| Climate | `region_id,observation_date` and at least one value | `rainfall_mm,temperature_avg_c,temperature_min_c,temperature_max_c,humidity_pct` |
| Resource assessment | `region_id,assessment_year` | `assessment_unit,annual_extractable_resource_mcm,total_extraction_mcm,extraction_stage_pct,official_category` |

Other CSV columns are ignored. One import is limited to 5,000 rows.

Dates use ISO `YYYY-MM-DD`. Groundwater depth is metres below ground level;
rainfall is millimetres; resource volumes are MCM/year.

## Intelligence persistence

`src/lib/aquifer/intelligence-repository.ts` reuses the existing TypeScript
forecast, evaluation and stress engines. Forecast runs and their points are saved
together with the evaluation and stress rows in one transaction. It persists:
- Forecast run metadata and forecast points (median plus lower/upper bounds).
- MAE, RMSE, empirical coverage and existing recursive metrics.
- Existing composite stress score, category and contributing indicators.

Forecasts from the existing demo simulator are stored as `synthetic`, not as
observed forecasts. Stress categories are project-defined and are not official
CGWB categories.

## Schema compatibility gate

The repository has no `CREATE TABLE` statements or generated Supabase types, so
the column names used by the code cannot be proven locally. Run
`supabase/verify_backend_contract.sql` against the live project before deploying
or ingesting data.

## Setup

1. Confirm existing tables and foreign keys in Supabase.
2. Back up the project database.
3. Review and apply the additive migration.
4. Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
5. Set the server-side variables listed above and run
   `supabase/verify_backend_contract.sql`.
6. Import verified source records using a trusted import process.
7. Run the app's tests and build; test database writes against a non-production
   Supabase project first.
