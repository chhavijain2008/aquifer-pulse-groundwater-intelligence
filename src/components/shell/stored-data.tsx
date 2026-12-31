// Signed-in views of what is stored in Supabase. Data loads only when asked for.
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Section } from "@/components/shell/widgets";
import { fetchRegions } from "@/lib/aquifer/regions-repository";
import { fetchForecastRuns } from "@/lib/aquifer/intelligence-repository";
import {
  forecastObservedTrend,
  loadObservedMeasurementsForRegion,
  type ObservedForecastResult,
} from "@/lib/aquifer/observed-forecast";

type Station = { name: string; state: string };

async function regionId({ name, state }: Station) {
  const match = (await fetchRegions()).find((r) => r.name === name && r.state === state);
  if (!match) throw new Error(`No matching Supabase region found for ${name}, ${state}.`);
  return match.id;
}

function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    setError("");
    try {
      setData(await load());
    } catch (cause) {
      setData(null);
      setError(cause instanceof Error ? cause.message : "Could not load data.");
    } finally {
      setBusy(false);
    }
  }
  return { data, error, busy, run };
}

export function ObservedForecast({ name, state, horizon }: Station & { horizon: number }) {
  const { data, error, busy, run } = useLoad<ObservedForecastResult>(async () =>
    forecastObservedTrend(
      await loadObservedMeasurementsForRegion(await regionId({ name, state })),
      horizon,
    ),
  );
  return (
    <Section
      title="Forecast from observed data"
      description={`${name}, ${state}: a linear trend fitted only to real measurements stored in Supabase`}
      actions={
        <Button size="sm" variant="outline" onClick={run} disabled={busy}>
          {busy ? "Loading…" : "Run observed forecast"}
        </Button>
      }
    >
      {error ? (
        <p className="auth-error" role="alert">
          {error}
        </p>
      ) : data ? (
        <div className="space-y-2 text-xs">
          <p className="text-muted-foreground">
            {data.observedMonths} observed months ({data.missingMonths} missing), latest{" "}
            {data.monthlyHistory.at(-1)?.date}. Held-out MAE {data.mae.toFixed(2)} m, RMSE{" "}
            {data.rmse.toFixed(2)} m.
          </p>
          <ul className="grid gap-2 sm:grid-cols-3 xl:grid-cols-6">
            {data.points.map((p) => (
              <li key={p.date} className="rounded-xl border border-border bg-background p-2">
                <span className="block text-muted-foreground">{p.date}</span>
                <span className="block font-bold tabular-nums">{p.mean.toFixed(2)} m</span>
                <span className="block text-muted-foreground">
                  {p.band[0].toFixed(1)} – {p.band[1].toFixed(1)} m
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          Needs at least 24 distinct months of observed measurements.
        </p>
      )}
    </Section>
  );
}

export function ForecastHistory({ name, state }: Station) {
  const { data, error, busy, run } = useLoad(async () =>
    fetchForecastRuns(await regionId({ name, state })),
  );
  return (
    <Section
      title="Saved forecast history"
      description={`Latest 20 saved runs for ${name}, ${state}`}
      actions={
        <Button size="sm" variant="outline" onClick={run} disabled={busy}>
          {busy ? "Loading…" : data ? "Refresh" : "Load history"}
        </Button>
      }
    >
      {error ? (
        <p className="auth-error" role="alert">
          {error}
        </p>
      ) : !data ? null : !data.length ? (
        <p className="text-xs text-muted-foreground">No saved runs for this station yet.</p>
      ) : (
        <ul className="space-y-2 text-xs">
          {data.map((r) => {
            const points = (
              Array.isArray(r["forecast_points"]) ? r["forecast_points"] : []
            ) as Array<{ forecast_date: string; predicted_depth: number }>;
            const last = [...points]
              .sort((a, b) => a.forecast_date.localeCompare(b.forecast_date))
              .at(-1);
            return (
              <li key={String(r["id"])} className="rounded-xl border border-border p-2">
                <span className="font-medium">
                  {new Date(String(r["created_at"])).toLocaleString()}
                </span>{" "}
                · {String(r["model_id"])} · {String(r["horizon_months"])} months ·{" "}
                {String(r["data_origin"])}
                {last
                  ? ` · ${Number(last.predicted_depth).toFixed(1)} m by ${last.forecast_date.slice(0, 7)}`
                  : ""}
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}
