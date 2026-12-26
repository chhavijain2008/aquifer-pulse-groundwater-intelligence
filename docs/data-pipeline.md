# Aquifer Pulse data and intelligence pipeline

## Database contract

The deployed Supabase schema is authoritative. The application maps to the existing ten tables; it does not create replacement domain tables. Supported provenance fields on ingestion tables are `source_agency`, `data_origin`, and `quality_flag`. `data_origin` is one of `synthetic`, `observed`, or `derived`. Synthetic records use `Aquifer Pulse Simulator` as the source agency unless explicitly supplied. Observed records require a nonblank source agency. Do not promote reconstructed or simulator values to observed.

## Supported CSV formats

All dates use ISO `YYYY-MM-DD`. Numeric values must be finite; groundwater depth, rainfall, and resource volumes cannot be negative. The importer validates the whole file before inserting and uses insert-only operations (never upsert/overwrite).

- `monitoring_wells`: required `well_code,region_id,latitude,longitude`; optional `well_name,aquifer`.
- `groundwater_observations`: required `well_id,observation_date,depth_m_bgl`; optional `measurement_method`.
- `climate_observations`: required `region_id,observation_date`; optional `rainfall_mm,temperature_avg_c,temperature_min_c,temperature_max_c,humidity_pct,quality_flag`. At least one measurement is required.
- `resource_assessments`: required `region_id,assessment_year`; optional `assessment_unit,annual_extractable_resource_mcm,total_extraction_mcm,extraction_stage_pct,official_category`.

`source_agency` is supplied through the import provenance argument, not as an arbitrary extra CSV field. Duplicate keys within a batch are rejected. Database uniqueness constraints, if configured, provide cross-import duplicate protection; imports fail rather than overwrite existing rows.

## Forecast persistence

Forecast runs and points are written through `persist_forecast_run_atomic(jsonb,jsonb)`. The PostgreSQL function validates the payload and inserts the run and every point in one transaction, so any point failure rolls back the run. It uses the actual schema fields: `horizon_months`, `created_at` default, `forecast_date`, `predicted_depth`, and `standard_deviation`. The RPC is executable only by `service_role`.

The browser Supabase client uses only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Never put `SUPABASE_SERVICE_ROLE_KEY` in a Vite variable or browser bundle. `src/lib/aquifer/persist-forecast.server.ts` provides trusted TanStack Start server functions for atomic forecast persistence and insert-only source ingestion. They verify the caller JWT with the anon client, check the authenticated user ID against the server-only `AQUIFER_INGESTION_USER_IDS` allowlist, and use the server-only service-role client. Source imports are limited to the four ingestion tables and 5,000 rows per request. Set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `AQUIFER_INGESTION_USER_IDS` in the server runtime. The repository archive does not contain the service-role secret or an allowlisted user ID, so live persistence remains disabled until deployment configuration is supplied.

## Security and migrations

- RLS stays enabled on all ten tables.
- `anon` and `authenticated` retain SELECT only on `regions` and `region_sector_demand`.
- Browser roles lose all table privileges on the other eight tables and explicitly lose `TRUNCATE`, `TRIGGER`, and `REFERENCES` on all ten.
- `service_role` receives table DML privileges and sequence access; its key remains server-only.
- No public INSERT/UPDATE/DELETE policy is created. Raw observations remain restricted.
- Migration `202612260001_add_data_provenance.sql` adds indexes only; the actual schema already supplies provenance columns.
- Migration `202612260002_permissions_and_atomic_forecasts.sql` applies least-privilege grants and creates the atomic forecast RPC. Review the SQL against the target project's grants and policies, take a backup, and apply via Supabase migrations.

The permission migration intentionally removes existing direct browser reads from the eight non-reference tables. If the dashboard needs selected historical views, expose them through authenticated, narrowly scoped RLS policies or safe server endpoints rather than granting broad public access.

## Synthetic and observed modes

The existing simulator remains the demo source and must be labelled synthetic. The observed trend helper aggregates actual well observations to monthly means, sorts chronologically, reports missing months, and refuses to forecast with fewer than 24 distinct months. It does not silently fall back to synthetic values. The existing multi-model comparison page remains a synthetic demo page; it is not evidence of observed-data model performance.

## Configuration and verification

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for the browser. Configure `SUPABASE_SERVICE_ROLE_KEY` only in the trusted server runtime when that endpoint is implemented. Run `npm test` and `npm run build`. For live verification, test with a non-production Supabase project: inspect effective grants and RLS as `anon`, `authenticated`, and `service_role`; import valid and invalid CSVs; verify row counts and provenance; submit an invalid forecast point and confirm the RPC leaves no run; then submit a valid forecast and verify run/point history. Verify the existing 28-region dashboard separately.

## Current integration boundaries

The reusable CSV parser/import adapter and trusted server insert endpoint are implemented, but no CSV upload screen is wired into the existing dashboard yet. The observed-data loader (`loadObservedMeasurementsForRegion`) reads region wells and only `data_origin = observed` measurements; the transparent 24-month-minimum trend baseline is implemented as a service helper, but the Forecast Lab UI still presents the existing synthetic model comparison. Do not interpret its demo charts as observed forecasts. Restricted history retrieval helpers use the same authenticated server allowlist; existing page-level history presentation still needs to be connected where not already present.
