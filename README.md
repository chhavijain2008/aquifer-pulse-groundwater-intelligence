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
SQL editor before reviewing/applying the additive migration in
[`supabase/migrations/`](supabase/migrations/).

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
