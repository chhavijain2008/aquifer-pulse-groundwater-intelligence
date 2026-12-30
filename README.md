# Aquifer Pulse

Implement this redesign in full: landing page, login, signup and all seven screens.

Use Lovable Cloud for real sign-in. The attached image is a style reference only (an alpine spa site). Take its glassy, frosted, soft-depth look and airy blue-mist palette, not its content.

Important requirements:

- Preserve all existing Aquifer Pulse functionality and forecasting logic.
- Do not replace real project data structures or optimiser calculations with dummy implementations.
- Ensure all seven screens are redesigned consistently.
- Make the landing page, login and signup fully functional.
- Run the existing optimiser tests after implementation and fix any issues.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/05aef240-5741-4bab-bd98-07d715c30f77).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Data ingestion and Supabase intelligence persistence

See [`docs/data-pipeline.md`](docs/data-pipeline.md) for the provenance contract,
expected source-file fields, setup steps and schema compatibility requirements.
Run [`supabase/inspect_schema.sql`](supabase/inspect_schema.sql) in the Supabase
SQL editor before reviewing/applying the additive migrations in
[`supabase/migrations/`](supabase/migrations/). Apply
`202612260001_add_data_provenance.sql` before
`202612260002_permissions_and_atomic_forecasts.sql`, and only after confirming
the existing domain tables/columns and taking a database backup. Then run
[`supabase/verify_backend_contract.sql`](supabase/verify_backend_contract.sql).
These checks must be executed against your own Supabase project; local inspection
does not verify the deployed schema or RLS policies.

The existing in-browser simulator remains synthetic. The Forecast Lab's
"Save forecast, evaluation & stress to Supabase" action persists its outputs
with `data_origin = synthetic`; it does not convert simulator values into
observations. Real CGWB/IMD ingestion is exposed through typed repository
functions and requires a verified source file/API adapter plus matching
Supabase columns and RLS permissions.

## Data pipeline

See [docs/data-pipeline.md](docs/data-pipeline.md) for the deployed Supabase schema contract, CSV formats, provenance rules, trusted server ingestion, atomic forecast persistence, permissions, and verification steps. The CSV adapter and observed-data forecast service are reusable foundations; dashboard upload/history UI integration and live Supabase verification remain deployment work.

## Accounts and settings

Sign-in uses Supabase Auth with the anon (publishable) key only.

1. Copy `.env.example` to `.env` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
2. In Supabase, open Authentication → URL Configuration. Set the Site URL and allow `<site>/login` and `<site>/reset-password` as redirect URLs.
3. Keep the email provider enabled and set the minimum password length to 8 or more.
4. Set `VITE_REQUIRE_AUTH=true` to require sign-in for the workspace screens. It is off by default so the synthetic demo stays open.

The route guard runs in the browser and is not a data security boundary; row level security and the server functions enforce access to data.

Preferences are saved in the browser for guests and in the user's Auth metadata when signed in, so no database migration is needed.

## Gemini assistant configuration

The groundwater assistant calls the Gemini REST API from a TanStack Start server function.
Set `GEMINI_API_KEY` and optionally `GEMINI_MODEL` on the server runtime only; do not
use a `VITE_` prefix. The default model is `gemini-2.5-flash-lite`. The key is sent
in the server-side `x-goog-api-key` request header and is never included in browser
configuration. The assistant also needs server-side Supabase credentials and the
`AQUIFER_INGESTION_USER_IDS` allowlist described above.

## CSV source ingestion

Research Observatory includes a CSV preview/import panel for monitoring wells,
groundwater observations, climate observations and resource assessments. Choose the
record type, provide the real source agency, select a CSV, review the preview and
row-level validation errors, then confirm. Imports are limited to 5 MB and 5,000
records. Only valid source records can be imported; duplicate/constraint failures
are reported by Supabase and existing records are not updated. The signed-in user
must be included in the server-side `AQUIFER_INGESTION_USER_IDS` allowlist.

## Backend setup and verification

1. Copy `.env.example` to `.env` and configure the browser-safe `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` values. Configure `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `AQUIFER_INGESTION_USER_IDS`, and `GEMINI_API_KEY` as server-only environment variables. Never expose the service-role or Gemini key with a `VITE_` prefix.
2. Apply the SQL migrations in `supabase/migrations` in filename order. The migrations are additive and expect the existing Aquifer Pulse domain tables; they are not a replacement for the original database schema.
3. Review existing duplicates before applying `202612300001_prevent_duplicate_source_rows.sql`. It preserves existing rows and creates each unique index only when that table has no duplicate natural keys.
4. Add the UUIDs of trusted ingestion/forecast users to `AQUIFER_INGESTION_USER_IDS`. Keep this list small; service-role operations are restricted to these users.
5. Run `npm ci`, `npm test`, `npm run lint`, and `npm run build` locally. Configure valid Supabase and Gemini credentials before performing live integration checks.

### Data import keys

- `monitoring_wells`: `well_code`, `region_id`, `latitude`, `longitude` (optional: `well_name`, `aquifer`).
- `groundwater_observations`: `well_id`, `observation_date`, `depth_m_bgl` (optional: `measurement_method`).
- `climate_observations`: `region_id`, `observation_date`, and at least one of `rainfall_mm`, `temperature_avg_c`, `temperature_min_c`, `temperature_max_c`, `humidity_pct`.
- `resource_assessments`: `region_id`, `assessment_year` (optional resource/extraction values and `official_category`).

Imports are validated before writes. Duplicate natural keys within a file are rejected; database unique indexes provide a concurrency-safe duplicate guard when the migration can create them. Existing duplicate rows are not automatically deleted or merged.

See `docs/backend-operations.md` for the setup checklist, test coverage, and live-verification tasks.
