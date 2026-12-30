# Aquifer Pulse baseline inspection

Inspected the supplied archive before changes. The archive contains the existing TanStack Start/React application (145 files; 119 files under `src`) and four Supabase SQL files (schema inspection, two migrations, backend contract verification).

## Baseline findings

- The Gemini assistant already lived in a server function and used server-only `GEMINI_API_KEY`, but dynamically imported `@google/genai` even though the package was absent from `package.json` and the lockfile. Its default model string was `gemini-3.5-flash-lite`.
- CSV parsing and typed server ingestion adapters existed, including trusted server writes and provenance metadata. The Research Observatory had no upload/preview/confirm UI; documentation explicitly called this a remaining integration task.
- Observed-data trend forecasting existed as a service and had tests, but Forecast Lab always plotted the synthetic simulator and saved all forecast outputs as synthetic.
- Existing auth, account pages, preferences/settings, search, dashboard routes, intelligence calculations, and persistence services were already present. These were preserved rather than rebuilt.
- Two additive Supabase migrations existed. They assume the domain tables already exist and intentionally do not create them or define RLS policies. The SQL contract scripts require execution against the actual Supabase project.

## Baseline test execution

The supplied archive did not contain usable installed dependencies. `npm ci` first failed because the extracted upload directory was not writable for dependency installation; retrying in a writable temporary copy timed out while accessing the npm registry. The resulting partial `node_modules` had no `vitest`, `eslint`, or `vite` executables. Baseline tests, lint and build therefore could not be run in this environment; this is an environment/dependency-install limitation, not a passing result.
