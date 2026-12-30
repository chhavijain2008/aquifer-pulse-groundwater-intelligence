# Aquifer Pulse — backend work report

## Work completed in this ZIP

1. **Backend validation and safety:** tightened the trusted ingestion server boundary with table-specific column allowlists, existing JWT verification, server-side user allowlist checks, row-count limits, and clearer duplicate-key errors.
2. **Supabase SQL:** retained the existing provenance and atomic forecast migrations and added `202612300001_prevent_duplicate_source_rows.sql` for race-safe natural-key uniqueness where existing data permits it.
3. **CSV upload/validation:** `importCsv` now runs full row validation before attempting database writes. It validates dates, numeric values, coordinates, humidity, extraction-stage percentage, and minimum/maximum temperature ordering.
4. **Duplicate detection:** added natural-key duplicate checks within all four CSV types. Added database unique indexes for well codes, groundwater well/date, climate region/date, and resource region/year/unit. Existing duplicates are preserved; indexes are skipped for affected tables until duplicates are manually reviewed.
5. **Gemini integration:** kept the server-side Gemini REST integration with server-only API key, timeout, and user-facing error mapping. Existing live integration is not verified because no real key was supplied.
6. **Database-grounded assistant:** existing assistant reads region and observed-measurement data plus saved forecast runs, and labels observed/predicted/simulated data. Live Supabase behaviour is not verified.
7. **Forecasting:** existing observed-only monthly trend baseline and holdout metrics remain available; minimum data requirements are explicit. This is not a calibrated hydrological model.
8. **Stress calculation:** added a reusable observed-input stress scorer with finite/range validation and explicit non-official classification labelling. The existing stress screen still uses simulator assumptions until wired to verified source data.
9. **Extraction Optimiser:** added finite/non-negative demand and budget checks plus 0–1 settings validation. The allocation policy remains a transparent deterministic heuristic.
10. **API error handling:** preserved and documented server-side configuration, authentication, authorization, duplicate, timeout, and Gemini error paths.
11. **Tests:** added cases for duplicate CSV rows, invalid climate/resource values, and invalid optimiser inputs. Existing tests cover CSV, auth/preferences, routing, assistant context, provenance, forecasting, search, and optimiser logic.
12. **Documentation:** updated `README.md` and added `docs/backend-operations.md` with setup, environment variables, migration notes, CSV columns, and live verification checklist.

## What you need to do

- Add your real Supabase URL and anon key to the frontend environment and the server URL/anon/service-role values to server secrets.
- Add Gemini API key as the server-only `GEMINI_API_KEY` and confirm the configured model is enabled for your account.
- Add the trusted team member's Supabase Auth UUID(s) to `AQUIFER_INGESTION_USER_IDS`.
- Review the actual database schema and RLS policies. Apply migrations in order on staging first. Check existing duplicate rows before the new unique-index migration.
- Install dependencies and run `npm ci`, `npm test`, `npm run lint`, and `npm run build`.
- Upload real, source-attributed CSVs and verify inserted rows and duplicate rejection.
- Validate forecasting, stress scores, and extraction recommendations with domain-appropriate real data and a groundwater expert.

## Verification status

- ZIP packaging and source-file edits completed.
- Dependency installation did not finish in this environment (timed out). Consequently the automated test suite, lint, and production build were **not run successfully**.
- No live Supabase or Gemini credentials were available, so database migrations, RLS, CSV writes, Gemini requests, and live assistant answers remain unverified.

## Important limits

This package is a code update, not a claim that the production backend is deployed. The existing Supabase domain schema is assumed, not recreated. Stress Intelligence and Extraction Optimiser still use demo inputs in their current screens; replacing those inputs with verified real-world data remains a follow-up integration task. Forecast outputs are trend baselines and should not be used as official water-resource decisions without validation.
