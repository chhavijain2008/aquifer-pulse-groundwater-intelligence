# Aquifer Pulse backend operations

## Implemented in this repository

- Server-side Gemini `generateContent` integration. `GEMINI_API_KEY` is read only on the server; the request has a timeout and user-facing error mapping.
- Groundwater assistant context is assembled from Supabase regions, observed well measurements, and saved forecast runs. The model is instructed to distinguish observed, predicted, and simulated demo data.
- CSV parsing supports UTF-8 BOM, quoted fields, escaped quotes, and CRLF. Header, row-width, date, numeric, coordinate, percentage, temperature, and duplicate-in-file checks run before ingestion.
- Trusted ingestion and restricted reads validate the Supabase JWT and a server-side user-ID allowlist. The service-role key is never sent to the browser. Insert payload columns are allowlisted.
- Additive provenance and atomic forecast SQL migrations are present. The duplicate-protection migration adds natural-key unique indexes only when no existing duplicates are found.
- Observed forecasting uses monthly observed measurements and reports holdout MAE/RMSE, residual spread, and missing months. It requires at least 24 distinct observed months.
- Extraction allocation validates budgets, demand, and optimiser settings before calculating allocations.
- A reusable `calculateObservedStress` function accepts observed extraction stage, depth trend, depth buffer, and rainfall deficit; it validates inputs and labels its score as non-official. The current screen still needs to be wired to these verified inputs.
- Unit tests cover CSV parsing/validation, provenance, auth/preferences, routing, observed forecast, search, and optimiser behaviour.

## Required environment

| Variable | Where | Purpose |
|---|---|---|
| `VITE_SUPABASE_URL` | Browser build | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Browser build | Public/anon key only |
| `SUPABASE_URL` | Server | Supabase project URL |
| `SUPABASE_ANON_KEY` | Server | Verify user JWTs |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only | Restricted ingestion/read/persistence |
| `AQUIFER_INGESTION_USER_IDS` | Server only | Comma-separated trusted auth user UUIDs |
| `GEMINI_API_KEY` | Server only | Gemini API access |
| `GEMINI_MODEL` | Server only | Optional model override |

## Database deployment notes

The SQL is additive and assumes the existing domain schema. It does not create all application tables or replace the original schema. Inspect the actual schema with `supabase/inspect_schema.sql` and run the contract checks in `supabase/verify_backend_contract.sql`. Review RLS policies against the real user roles before production deployment. The service-role key bypasses RLS, so the allowlist and server-side JWT validation are essential.

The duplicate migration deliberately does not delete existing data. If a table already has duplicate natural keys, its unique index is skipped. Review and resolve those duplicates manually, then re-run the migration. Do not blindly delete records: groundwater observations may represent legitimate multiple readings if the schema's true key includes additional dimensions.

## Test and live verification checklist

- [ ] `npm ci` completes on the target machine.
- [ ] `npm test`, `npm run lint`, and `npm run build` pass.
- [ ] Apply migrations to a staging Supabase project and run the schema contract SQL.
- [ ] Verify auth, RLS, allowlisted ingestion user, and denied non-allowlisted user.
- [ ] Upload one valid CSV per data type and verify inserted rows/provenance.
- [ ] Re-upload the same CSV and confirm duplicate rejection.
- [ ] Test Gemini with a valid key, invalid key, rate limit, and timeout.
- [ ] Confirm assistant answers quote the correct region and latest observed date; test when no observed data exists.
- [ ] Validate observed forecast metrics against a held-out real dataset.
- [ ] Review risk and extraction recommendations with a groundwater domain expert before operational use.

## Known limitations

- The repository does not include a verified copy of the deployed Supabase schema or credentials. SQL migrations and live permissions therefore remain deployment-time checks.
- Forecasting is a transparent linear-trend baseline, not a calibrated hydrological model. Seasonal, spatial, pumping, and recharge drivers need validated source data and model evaluation.
- Existing risk/stress screens still contain simulator-based assumptions. The current risk score must not be represented as an official groundwater classification.
- Extraction Optimiser uses the demand and sustainable-yield values currently supplied by the app. The allocation is a deterministic policy heuristic, not a mathematically validated economic or hydrological optimiser; its assumptions require domain approval.
- Automated test/build/lint results must be run in an environment with dependencies installed; no successful CI result is implied by this document.
