import { createFileRoute, Link } from "@tanstack/react-router";
import { pageMeta } from "@/lib/page-meta";
import { useAuth } from "@/lib/auth/auth-context";
import { usePreferences } from "@/lib/preferences";
import { stationParam } from "@/lib/aquifer/station-search";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Activity } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip as ReTooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  PageHeader,
  StatCard,
  Section,
  SimulatedNote,
  Reveal,
  tooltipStyle,
} from "@/components/shell/widgets";
import { MODELS, evaluate, forecast, type ModelId } from "@/lib/aquifer/models";
import { REGIONS, getSeries } from "@/lib/aquifer/data";
import { BASELINE_DRIVERS } from "@/lib/aquifer/app-data";
import { fetchRegions } from "@/lib/aquifer/regions-repository";
import { persistIntelligence } from "@/lib/aquifer/intelligence-repository";
import { ForecastHistory, ObservedForecast } from "@/components/shell/stored-data";
import { assessRisk } from "@/lib/aquifer/risk";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";

export const Route = createFileRoute("/forecast-lab")({
  head: () =>
    pageMeta(
      "Forecast Lab — AQUIFER PULSE",
      "Compare the supplied groundwater forecasting models, prediction intervals, and held-out evaluation metrics.",
    ),
  validateSearch: stationParam,
  component: ForecastLab,
});

const MODEL_COLORS: Record<ModelId, string> = {
  seasonal: "oklch(0.6 0.1 250)",
  ridge: "oklch(0.72 0.14 140)",
  rf: "oklch(0.82 0.15 95)",
  gbt: "oklch(0.78 0.12 195)",
};

function ForecastLab() {
  const { preferences } = usePreferences();
  const { status } = useAuth();
  const [modelChoice, setModelId] = useState<ModelId | null>(null);
  const [horizonChoice, setHorizon] = useState<number | null>(null);
  // The chosen station lives in the URL, so it survives a refresh and search can link to it.
  const { station } = Route.useSearch();
  const navigate = Route.useNavigate();
  const regionId = station ?? preferences.defaultStation;
  const setRegionId = (id: string) =>
    void navigate({ search: { station: id }, replace: true, resetScroll: false });
  const modelId: ModelId = modelChoice ?? preferences.defaultModel;
  const horizon = horizonChoice ?? preferences.defaultHorizon;
  const [save, setSave] = useState<{
    state: "idle" | "saving" | "saved" | "error";
    message?: string;
  }>({ state: "idle" });

  // Forecast figures can round differently on the server, so print them after mount only.
  const [isClient, setIsClient] = useState(false);
  useEffect(() => setIsClient(true), []);

  const region = REGIONS.find((r) => r.id === regionId)!;
  const series = getSeries(regionId);
  const ev = evaluate(regionId, modelId);
  const fc = forecast(regionId, modelId, horizon, BASELINE_DRIVERS);

  // history (last 60 months) + forecast with the selected model's intervals
  const n = series.dates.length;
  const hist = series.dates.slice(-60).map((d, i) => ({
    date: d,
    actual: series.depth[n - 60 + i] ?? 0,
  }));
  const chart = [
    ...hist,
    ...fc.map((p) => ({
      date: p.date,
      actual: null as number | null,
      forecast: p.mean,
      lo: p.band[0],
      hi: p.band[1],
    })),
  ];

  // model comparison on this station (all four, actual evaluated metrics)
  const comparisons = useMemo(
    () => MODELS.map((m) => ({ ...m, metrics: evaluate(regionId, m.id).metrics })),
    [regionId],
  );

  // held-out one-step predictions from the evaluation
  const holdoutChart = ev.holdout.map((h) => ({
    date: h.date,
    actual: h.actual,
    predicted: h.oneStep,
    lo: h.band[0],
    hi: h.band[1],
  }));

  const m = ev.metrics;

  useEffect(() => setSave({ state: "idle" }), [regionId, modelId, horizon]);

  async function saveIntelligenceResults() {
    setSave({ state: "saving" });
    try {
      const dbRegions = await fetchRegions();
      const dbRegion = dbRegions.find((r) => r.name === region.name && r.state === region.state);
      if (!dbRegion)
        throw new Error(`No matching Supabase region found for ${region.name}, ${region.state}.`);
      const runId = await persistIntelligence({
      const provenance = "synthetic" as const;
      const runId = await persistForecastRun({
        regionId: dbRegion.id,
        modelId,
        modelVersion: "aquifer-pulse-browser-model-v1",
        horizonMonths: horizon,
        points: fc,
        provenance,
      });
      savedRun = runId;
      await persistModelEvaluation({
        regionId: dbRegion.id,
        modelId,
        modelVersion: "aquifer-pulse-browser-model-v1",
        evaluation: ev,
        assessment: assessRisk(regionId, modelId, horizon, BASELINE_DRIVERS),
        provenance: "synthetic",
      });
      const message = `Saved forecast run ${runId} and associated evaluation and stress assessment as synthetic demo outputs.`;
      setSave({ state: "saved", message });
      toast.success(message);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not persist intelligence results.";
      setSave({ state: "error", message });
      toast.error(message);
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 lg:p-6">
      <PageHeader
        icon={Activity}
        title="Forecast Lab"
        subtitle="Train, evaluate and compare the four forecasting models on the simulated station series. All metrics are computed on held-out months of the demo dataset — not real-world validation."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select value={regionId} onValueChange={setRegionId}>
              <SelectTrigger className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {REGIONS.map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {r.name}, {r.state}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        }
      />

      <div className="flex flex-wrap items-center justify-end gap-3">
        {save.message ? (
          <p
            className={save.state === "error" ? "auth-error" : "auth-success"}
            role={save.state === "error" ? "alert" : "status"}
          >
            {save.message}
          </p>
        ) : status === "signedOut" ? (
          <p className="text-xs text-muted-foreground">
            <Link to="/login" search={{ redirect: "/forecast-lab" }} className="underline">
              Sign in
            </Link>{" "}
            to save results.
          </p>
        ) : null}
        <Button
          onClick={saveIntelligenceResults}
          size="sm"
          disabled={status !== "signedIn" || save.state === "saving"}
        >
          {save.state === "saving" ? "Saving…" : "Save forecast, evaluation & stress to Supabase"}
        </Button>
      </div>

      <Section
        title="Forecast vs history"
        description={`${region.name}, ${region.state} — solid: observed (simulated); dashed: ${horizon}-month forecast with 90% prediction interval`}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <Select value={modelId} onValueChange={(v) => setModelId(v as ModelId)}>
              <SelectTrigger className="w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MODELS.map((mm) => (
                  <SelectItem key={mm.id} value={mm.id}>
                    {mm.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="flex w-40 items-center gap-2">
              <Slider
                value={[horizon]}
                min={6}
                max={36}
                step={6}
                onValueChange={(v) => setHorizon(v[0] ?? 24)}
              />
              <span className="w-14 shrink-0 font-mono text-xs text-muted-foreground">
                {horizon} mo
              </span>
            </div>
          </div>
        }
      >
        <div className="rounded-xl border border-border/70 bg-card/70 p-3">
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chart} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 9 }}
                  tickFormatter={(v: string) => v.slice(2)}
                  interval={11}
                />
                <YAxis tick={{ fontSize: 10 }} width={38} unit=" m" />
                <ReTooltip
                  contentStyle={tooltipStyle}
                  formatter={(v: unknown, name: string) => [
                    v == null
                      ? "—"
                      : Array.isArray(v)
                        ? `${v.map((x) => Number(x).toFixed(1)).join(" – ")} m`
                        : `${Number(v).toFixed(1)} m`,
                    name,
                  ]}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Area
                  isAnimationActive={false}
                  dataKey={(d: { lo?: number; hi?: number }) =>
                    d.lo === undefined ? null : [d.lo, d.hi]
                  }
                  name="90% interval"
                  stroke="none"
                  fill={MODEL_COLORS[modelId]}
                  fillOpacity={0.18}
                />
                <Area
                  isAnimationActive={false}
                  dataKey="actual"
                  name="Observed (sim)"
                  stroke="var(--color-chart-1)"
                  strokeWidth={2}
                  fill="none"
                  connectNulls
                />
                <Area
                  isAnimationActive={false}
                  dataKey="forecast"
                  name="Forecast"
                  stroke={MODEL_COLORS[modelId]}
                  strokeWidth={2}
                  strokeDasharray="5 3"
                  fill="none"
                  connectNulls
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">
            Vertical divide: the left of the chart is history; everything after the last observed
            month is the model's recursive forecast driven by climatological rainfall and the recent
            extraction index.
          </p>
        </div>
      </Section>

      {status === "signedIn" ? (
        <>
          <ObservedForecast
            key={`observed-${regionId}`}
            name={region.name}
            state={region.state}
            horizon={horizon}
          />
          <ForecastHistory
            key={`history-${regionId}-${save.state === "saved" ? save.message : ""}`}
            name={region.name}
            state={region.state}
          />
        </>
      ) : null}

      <Section
        title="Risk projection timeline"
        description={`Central forecast against the ${region.criticalDepth} m demo critical depth, with the same calendar month in the latest observed year for comparison`}
      >
        <ol className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
          {(isClient ? fc : [])
            .filter((_, i) => (i + 1) % 6 === 0)
            .map((point, i) => {
              const months = (i + 1) * 6;
              const lastYear = series.depth[n - 12 + ((months - 1) % 12)] ?? 0;
              const beyond = point.mean >= region.criticalDepth;
              return (
                <li
                  key={point.date}
                  className={`rounded-xl border border-t-4 border-border bg-background p-3 ${beyond ? "border-t-stress-critical" : "border-t-stress-low"}`}
                >
                  <span className="text-[11px] font-semibold text-muted-foreground">
                    +{months} months · {point.date}
                  </span>
                  <span className="mt-1 block text-xl font-bold tabular-nums">
                    {point.mean.toFixed(1)} m
                  </span>
                  <span className="block text-[11px] text-muted-foreground">
                    {point.mean - lastYear >= 0 ? "+" : ""}
                    {(point.mean - lastYear).toFixed(1)} m vs same month observed
                  </span>
                  <span className="mt-1 block text-[11px] font-semibold">
                    {beyond ? "Beyond critical depth" : "Within critical depth"}
                  </span>
                </li>
              );
            })}
        </ol>
      </Section>

      <h2 className="pt-2 text-sm font-bold">Model skill on held-out months</h2>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label="One-step MAE"
          value={m.mae.toFixed(2)}
          unit="m"
          icon={Activity}
          hint="held-out test months"
        />
        <StatCard
          label="One-step RMSE"
          value={m.rmse.toFixed(2)}
          unit="m"
          icon={Activity}
          hint="held-out test months"
        />
        <StatCard
          label="90% coverage"
          value={`${Math.round(m.coverage * 100)}%`}
          icon={Activity}
          hint="conformal interval"
        />
        <StatCard
          label="24-mo recur. MAE"
          value={m.recMae.toFixed(2)}
          unit="m"
          icon={Activity}
          hint="recursive trajectory"
        />
        <StatCard
          label="24-mo recur. RMSE"
          value={m.recRmse.toFixed(2)}
          unit="m"
          icon={Activity}
          hint="recursive trajectory"
        />
        <StatCard label="Train months" value={ev.nTrain} icon={Activity} hint="of 204 total" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Section
          title="Held-out test months"
          description="Actual vs one-step predicted level with the calibrated 90% interval"
        >
          <div className="rounded-xl border border-border/70 bg-card/70 p-3">
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={holdoutChart} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 9 }}
                    tickFormatter={(v: string) => v.slice(2)}
                    interval={5}
                  />
                  <YAxis tick={{ fontSize: 10 }} width={38} unit=" m" />
                  <ReTooltip
                    contentStyle={tooltipStyle}
                    formatter={(v: unknown, name: string) => [
                      v == null
                        ? "—"
                        : Array.isArray(v)
                          ? `${v.map((x) => Number(x).toFixed(1)).join(" – ")} m`
                          : `${Number(v).toFixed(1)} m`,
                      name,
                    ]}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Area
                    isAnimationActive={false}
                    dataKey={(d: { lo?: number; hi?: number }) =>
                      d.lo === undefined ? null : [d.lo, d.hi]
                    }
                    name="90% interval"
                    stroke="none"
                    fill={MODEL_COLORS[modelId]}
                    fillOpacity={0.18}
                  />
                  <Area
                    isAnimationActive={false}
                    dataKey="actual"
                    name="Actual (sim)"
                    stroke="var(--color-chart-1)"
                    strokeWidth={2}
                    fill="none"
                  />
                  <Area
                    isAnimationActive={false}
                    dataKey="predicted"
                    name="One-step predicted"
                    stroke={MODEL_COLORS[modelId]}
                    strokeWidth={2}
                    strokeDasharray="4 3"
                    fill="none"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </Section>

        <Section
          title="Model comparison"
          description="Same station, same split — every metric actually computed by evaluate()"
        >
          <div className="overflow-x-auto rounded-xl border border-border/70">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border/70 bg-muted/40 text-left text-[10px] uppercase tracking-wider text-muted-foreground">
                  <th className="px-3 py-2 font-medium">Model</th>
                  <th className="px-3 py-2 text-right font-medium">MAE</th>
                  <th className="px-3 py-2 text-right font-medium">RMSE</th>
                  <th className="px-3 py-2 text-right font-medium">Cov 90%</th>
                  <th className="px-3 py-2 text-right font-medium">Rec MAE</th>
                </tr>
              </thead>
              <tbody>
                {comparisons.map((c) => (
                  <tr
                    key={c.id}
                    className={`border-b border-border/50 last:border-0 ${c.id === modelId ? "bg-primary/5" : ""}`}
                  >
                    <td className="px-3 py-2">
                      <span className="font-medium" style={{ color: MODEL_COLORS[c.id] }}>
                        ●
                      </span>{" "}
                      <button
                        type="button"
                        aria-pressed={c.id === modelId}
                        className="min-h-11 border-0 bg-transparent p-0 text-left font-medium text-foreground hover:text-primary"
                        onClick={() => setModelId(c.id)}
                      >
                        {c.name}
                      </button>
                      <span className="ml-1.5 text-[10px] text-muted-foreground">{c.kind}</span>
                    </td>
                    <td className="px-3 py-2 text-right font-mono">{c.metrics.mae.toFixed(2)}</td>
                    <td className="px-3 py-2 text-right font-mono">{c.metrics.rmse.toFixed(2)}</td>
                    <td className="px-3 py-2 text-right font-mono">
                      {Math.round(c.metrics.coverage * 100)}%
                    </td>
                    <td className="px-3 py-2 text-right font-mono">
                      {c.metrics.recMae.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Reveal label="Model notes & feature importance">
            <ul className="space-y-1.5 text-xs text-muted-foreground">
              {MODELS.map((mm) => (
                <li key={mm.id}>
                  <span className="font-medium text-foreground">{mm.name}:</span> {mm.note}
                </li>
              ))}
            </ul>
            <div className="mt-3 space-y-1">
              <p className="text-xs font-medium text-foreground">
                Permutation importance (selected model, test months)
              </p>
              {ev.importance.map((imp) => (
                <div key={imp.group} className="flex items-center gap-2">
                  <span className="w-36 shrink-0 text-[11px] text-muted-foreground">
                    {imp.group}
                  </span>
                  <div className="h-1.5 flex-1 rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${Math.min(100, imp.share * 100)}%` }}
                    />
                  </div>
                  <span className="w-10 text-right font-mono text-[10px]">
                    {Math.round(imp.share * 100)}%
                  </span>
                </div>
              ))}
            </div>
          </Reveal>
          <SimulatedNote>
            The "gradient boosting (XGBoost-style)" model is an in-app implementation inspired by
            gradient boosting — it is not the official XGBoost library. Metrics are on the simulated
            demo series only.
          </SimulatedNote>
        </Section>
      </div>
    </div>
  );
}
