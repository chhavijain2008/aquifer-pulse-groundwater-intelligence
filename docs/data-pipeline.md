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
Never put a service-role key in a Vite variable or frontend bundle. For privileged
bulk imports, run a trusted server/edge function with server-side credentials.

Apply `supabase/migrations/202612260001_add_data_provenance.sql` only after
checking the actual remote schema and taking a backup. It is additive and does
not create the ten existing domain tables. It conditionally adds provenance
columns and indexes. Existing RLS policies are not changed because the supplied
repository contains no schema or policy definitions.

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

Monitoring wells: `well_code,region_id,latitude,longitude,aquifer`
Groundwater: `well_id,observation_date,groundwater_depth_m`
Climate: `region_id,observation_date,rainfall_mm,temperature_c`
Resource assessment: `region_id,assessment_year,annual_recharge_mcm,annual_extraction_mcm,annual_extractable_resource_mcm,extraction_stage_percent,extraction_category`

Dates use ISO `YYYY-MM-DD`. Groundwater depth is metres below ground level;
rainfall is millimetres; resource volumes are MCM/year. Preserve additional
source columns in the `parameters` or `metadata` JSON object.

## Intelligence persistence

`src/lib/aquifer/intelligence-repository.ts` reuses the existing TypeScript
forecast, evaluation and stress engines. It persists:
- Forecast run metadata and forecast points (median plus lower/upper bounds).
- MAE, RMSE, empirical coverage and existing recursive metrics.
- Existing composite stress score, category and contributing indicators.

Forecasts from the existing demo simulator are stored as `synthetic`, not as
observed forecasts. Stress categories are project-defined and are not official
CGWB categories.

## Schema compatibility gate

The uploaded repository has no SQL migrations, schema dump, Supabase types or
database policy definitions. Before deploying, compare the repository payload
column names and foreign-key columns with the actual Supabase schema. In
particular verify whether forecast run primary keys are `id`, and whether the
existing forecast, evaluation and assessment timestamp/metric columns use the
names expected by the repository. Do not run ingestion until this check passes.

## Setup

1. Confirm existing tables and foreign keys in Supabase.
2. Back up the project database.
3. Review and apply the additive migration.
4. Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
5. Ensure RLS grants authenticated users only the required select/insert access.
6. Import verified source records using a trusted import process.
7. Run the app's tests and build; test database writes against a non-production
   Supabase project first.
