import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/page-meta";
import { useEffect, useMemo, useState } from "react";
import { fetchRegions, type SupabaseRegion } from "@/lib/aquifer/regions-repository";
import { FlaskConical, Database, Timer, Trophy } from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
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
import { MODELS, evaluate } from "@/lib/aquifer/models";
import { REGIONS, getSeries, N_YEARS } from "@/lib/aquifer/data";
import { MODEL_COLOR } from "@/lib/research-colors";
import { toSimulatorRegions } from "@/lib/aquifer/simulator-regions";
import { Button } from "@/components/ui/button";
import { CsvImportPanel } from "@/components/shell/csv-import-panel";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/research-observatory")({
  head: () =>
    pageMeta(
      "Research Observatory — AQUIFER PULSE",
      "Review the model evaluation and temporal holdout metrics computed on the synthetic demo series.",
    ),
  component: ResearchObservatory,
});

function ResearchObservatory() {
  const [regionId, setRegionId] = useState<string>("network");

  const [dbRegions, setDbRegions] = useState<SupabaseRegion[]>([]);
  const [dbLoading, setDbLoading] = useState(true);
  const [dbError, setDbError] = useState<string | null>(null);

  // Prevent server/client hydration differences in calculated model metrics.
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  const [reload, setReload] = useState(0);

  // Fetch region metadata and sector demand from Supabase.
  useEffect(() => {
    let active = true;
    setDbLoading(true);
    setDbError(null);

    fetchRegions()
      .then((data) => {
        if (active) {
          setDbRegions(data);
        }
      })
      .catch((error) => {
        if (active) {
          setDbError(error instanceof Error ? error.message : "Failed to load database regions");
        }
      })
      .finally(() => {
        if (active) {
          setDbLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [reload]);

  // Database rows use their own ids; the simulator is keyed by station id.
  const regions = useMemo(() => {
    const mapped = toSimulatorRegions(dbRegions);
    return mapped.length > 0 ? mapped : REGIONS;
  }, [dbRegions]);

  // Network-wide model comparison: mean of per-station metrics.
  const networkComparison = useMemo(
    () =>
      MODELS.map((m) => {
        let mae = 0;
        let rmse = 0;
        let cov = 0;
        let recMae = 0;

        for (const r of REGIONS) {
          const metrics = evaluate(r.id, m.id).metrics;
          mae += metrics.mae;
          rmse += metrics.rmse;
          cov += metrics.coverage;
          recMae += metrics.recMae;
        }

        const n = REGIONS.length;

        return {
          id: m.id,
          name: m.name,
          kind: m.kind,
          mae: mae / n,
          rmse: rmse / n,
          coverage: cov / n,
          recMae: recMae / n,
        };
      }),
    [],
  );

  const best = [...networkComparison].sort((a, b) => a.rmse - b.rmse)[0]!;

  // Use Supabase region metadata when available.
  // Model calculations still use the existing synthetic simulator.
  const stationRows = useMemo(() => {
    const rows = regions.map((r) => {
      const evals = MODELS.map((m) => ({
        modelId: m.id,
        metrics: evaluate(r.id, m.id).metrics,
      }));

      const bestM = [...evals].sort((a, b) => a.metrics.rmse - b.metrics.rmse)[0]!;

      const s = getSeries(r.id);
      const missing = s.depth.filter((v) => v == null || Number.isNaN(v)).length;

      return {
        region: r,
        best: bestM.modelId,
        rmse: bestM.metrics.rmse,
        mae: bestM.metrics.mae,
        coverage: bestM.metrics.coverage,
        completeness: ((s.depth.length - missing) / s.depth.length) * 100,
        months: s.depth.length,
      };
    });

    return rows.sort((a, b) => b.rmse - a.rmse);
  }, [regions]);

  // Temporal holdout: recursive error growth.
  const holdoutChart = useMemo(() => {
    const selectedRegion = stationRows.find(
      (r) => r.region.id === (regionId === "network" ? stationRows[0]?.region.id : regionId),
    );

    if (!selectedRegion) return [];

    const evs = MODELS.map((m) => ({
      id: m.id,
      ev: evaluate(selectedRegion.region.id, m.id),
    }));

    const months = evs[0]!.ev.holdout.length;

    return Array.from({ length: months }, (_, i) => {
      const point: Record<string, number | string> = {
        date: evs[0]!.ev.holdout[i]!.date,
      };

      for (const { id, ev } of evs) {
        const h = ev.holdout[i]!;
        point[id] = Math.round(Math.abs(h.actual - h.recursive) * 100) / 100;
      }

      return point;
    });
  }, [regionId, stationRows]);

  const totalMonths = REGIONS.length * N_YEARS * 12;

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 lg:p-6">
      <PageHeader
        icon={FlaskConical}
        title="Research Observatory"
        subtitle="Model validation workspace. Every number is computed live from held-out months of the simulated demo dataset — these are not real-world validation results."
      />

      {!isClient ? (
        <div className="rounded-xl border border-border/70 bg-card/70 p-8 text-center text-sm text-muted-foreground">
          Preparing model evaluation...
        </div>
      ) : (
        <>
          {dbError ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-card/70 p-3 text-xs text-muted-foreground"
            >
              <span>
                Database regions could not be loaded, so the local simulator list is shown.
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setReload((n) => n + 1)}
              >
                Retry
              </Button>
            </div>
          ) : null}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
            <StatCard
              label="Stations"
              value={regions.length}
              icon={Database}
              hint={
                dbLoading
                  ? "Loading database..."
                  : dbError
                    ? "Local fallback data"
                    : dbRegions.length > 0
                      ? "Supabase region records"
                      : "Local fallback data"
              }
            />

            <StatCard
              label="Months per series"
              value={N_YEARS * 12}
              icon={Timer}
              hint={`${N_YEARS} years`}
            />

            <StatCard
              label="Data completeness"
              value="100"
              unit="%"
              icon={Database}
              hint="generated series, no gaps"
            />

            <StatCard
              label="Best network RMSE"
              value={best.rmse.toFixed(2)}
              unit="m"
              icon={Trophy}
              hint={best.name}
            />

            <StatCard
              label="Test split"
              value="24"
              icon={Timer}
              hint="held-out months per station"
            />
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <Section title="Research findings" description="Computed from the held-out evaluation">
              <ul className="list-disc space-y-1.5 pl-4 text-[13px] leading-relaxed marker:text-primary">
                <li>
                  {best.name} has the lowest network-mean one-step RMSE ({best.rmse.toFixed(2)} m).
                </li>
                <li>
                  Its 90% prediction interval covers {Math.round(best.coverage * 100)}% of held-out
                  months.
                </li>
                <li>
                  Recursive MAE for that model is {best.recMae.toFixed(2)} m, compared with a
                  one-step MAE of {best.mae.toFixed(2)} m.
                </li>
                {stationRows[0] ? (
                  <li>
                    Hardest station to predict: {stationRows[0].region.name} (best-model RMSE{" "}
                    {stationRows[0].rmse.toFixed(2)} m).
                  </li>
                ) : null}
              </ul>
            </Section>
            <Section title="Dataset and observations" description="What the evaluation runs on">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
                {[
                  ["Origin", "Synthetic, generated in the browser"],
                  ["Station series", `${REGIONS.length} stations`],
                  ["Total station-months", totalMonths.toLocaleString("en-IN")],
                  ["Monthly variables", "Depth, rainfall, pumping draft"],
                ].map(([term, value]) => (
                  <div key={term} className="border-b border-border pb-2">
                    <dt className="text-muted-foreground">{term}</dt>
                    <dd className="mt-0.5 font-semibold">{value}</dd>
                  </div>
                ))}
              </dl>
            </Section>
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <Section
              title="Model comparison (network mean)"
              description="Mean metric across all 28 stations, computed per station"
            >
              <div className="overflow-x-auto rounded-xl border border-border/70">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border/70 bg-muted/40 text-left text-[10px] uppercase tracking-wider text-muted-foreground">
                      <th className="px-3 py-2 font-medium">Model</th>
                      <th className="px-3 py-2 text-right font-medium">MAE (m)</th>
                      <th className="px-3 py-2 text-right font-medium">RMSE (m)</th>
                      <th className="px-3 py-2 text-right font-medium">90% cov.</th>
                      <th className="px-3 py-2 text-right font-medium">Rec. MAE</th>
                    </tr>
                  </thead>

                  <tbody>
                    {networkComparison.map((c) => (
                      <tr
                        key={c.id}
                        className={`border-b border-border/50 last:border-0 ${
                          c.id === best.id ? "bg-primary/5" : ""
                        }`}
                      >
                        <td className="px-3 py-2">
                          <span
                            className="font-medium"
                            style={{
                              color: MODEL_COLOR[c.id],
                            }}
                          >
                            ●
                          </span>{" "}
                          <span className="text-foreground">{c.name}</span>
                          {c.id === best.id ? (
                            <span className="ml-1.5 rounded bg-primary/15 px-1 text-[9px] text-primary">
                              best RMSE
                            </span>
                          ) : null}
                        </td>

                        <td className="px-3 py-2 text-right font-mono">{c.mae.toFixed(2)}</td>

                        <td className="px-3 py-2 text-right font-mono">{c.rmse.toFixed(2)}</td>

                        <td className="px-3 py-2 text-right font-mono">
                          {Math.round(c.coverage * 100)}%
                        </td>

                        <td className="px-3 py-2 text-right font-mono">{c.recMae.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Coverage close to 90% means the conformal prediction intervals are well calibrated
                on the simulated series.
              </p>
            </Section>

            <Section
              title="Temporal holdout: recursive error growth"
              description="Absolute error by forecast month on the held-out year"
              actions={
                <Select value={regionId} onValueChange={setRegionId}>
                  <SelectTrigger className="w-44">
                    <SelectValue />
                  </SelectTrigger>

                  <SelectContent>
                    <SelectItem value="network">Highest-error station</SelectItem>

                    {regions.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.name}, {r.state}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              }
            >
              <div className="rounded-xl border border-border/70 bg-card/70 p-3">
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={holdoutChart}
                      margin={{
                        top: 4,
                        right: 8,
                        left: 0,
                        bottom: 0,
                      }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />

                      <XAxis
                        dataKey="date"
                        tick={{ fontSize: 9 }}
                        tickFormatter={(v: string) => v.slice(2)}
                        interval={3}
                      />

                      <YAxis tick={{ fontSize: 10 }} width={46} unit=" m" />

                      <ReTooltip
                        contentStyle={tooltipStyle}
                        formatter={(v: number | string) => [`${Number(v).toFixed(2)} m`, ""]}
                      />

                      <Legend wrapperStyle={{ fontSize: 10 }} />

                      {MODELS.map((m) => (
                        <Line
                          isAnimationActive={false}
                          key={m.id}
                          dataKey={m.id}
                          name={m.name}
                          stroke={MODEL_COLOR[m.id]}
                          strokeWidth={1.6}
                          dot={false}
                        />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </Section>
          </div>

          <Section
            title="Station-wise performance"
            description="Best model per station by RMSE, with data quality"
          >
            <div className="max-h-96 overflow-y-auto rounded-xl border border-border/70">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-muted/95 text-left text-[10px] uppercase tracking-wider text-muted-foreground backdrop-blur">
                  <tr className="border-b border-border/70">
                    <th className="px-3 py-2 font-medium">Station</th>
                    <th className="px-3 py-2 font-medium">Best model</th>
                    <th className="px-3 py-2 text-right font-medium">RMSE</th>
                    <th className="px-3 py-2 text-right font-medium">MAE</th>
                    <th className="px-3 py-2 text-right font-medium">Coverage</th>
                    <th className="px-3 py-2 text-right font-medium">Months</th>
                  </tr>
                </thead>

                <tbody>
                  {stationRows.map((r) => (
                    <tr key={r.region.id} className="border-b border-border/50 last:border-0">
                      <td className="px-3 py-2">
                        <span className="font-medium text-foreground">{r.region.name}</span>

                        <span className="ml-1 text-[10px] text-muted-foreground">
                          {r.region.state}
                        </span>
                      </td>

                      <td className="px-3 py-2">
                        <span
                          style={{
                            color: MODEL_COLOR[r.best],
                          }}
                        >
                          ●
                        </span>{" "}
                        {MODELS.find((m) => m.id === r.best)?.name}
                      </td>

                      <td className="px-3 py-2 text-right font-mono">{r.rmse.toFixed(2)}</td>

                      <td className="px-3 py-2 text-right font-mono">{r.mae.toFixed(2)}</td>

                      <td className="px-3 py-2 text-right font-mono">
                        {Math.round(r.coverage * 100)}%
                      </td>

                      <td className="px-3 py-2 text-right font-mono">{r.months}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>

          <Reveal label="Evaluation methodology">
            <div className="space-y-1.5 text-xs leading-relaxed text-muted-foreground">
              <p>
                • Each model is trained on the earliest months of each station's series, then
                calibrated and tested on later months (a strict temporal holdout — no future data
                leaks into training).
              </p>

              <p>
                • One-step metrics use observed history at each test month; recursive metrics roll
                the model forward 24 months on its own predictions.
              </p>

              <p>
                • 90% prediction intervals come from split-conformal calibration; coverage is the
                share of test months the interval captures.
              </p>

              <p>
                • Permutation importance (Forecast Lab) measures how much test RMSE degrades when a
                feature group is shuffled.
              </p>

              <p>
                • {totalMonths.toLocaleString()} simulated station-months in total; completeness is
                100% because the series are generated without gaps.
              </p>
            </div>
          </Reveal>
        </>
      )}

      <CsvImportPanel />

      <SimulatedNote>
        All models, metrics and intervals here are computed from the synthetic demo dataset. Nothing
        on this screen constitutes real-world validation or official results.
      </SimulatedNote>
    </div>
  );
}
import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/page-meta";
import { useEffect, useMemo, useState } from "react";
import { fetchRegions, type SupabaseRegion } from "@/lib/aquifer/regions-repository";
import { FlaskConical, Database, Timer, Trophy } from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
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
import { MODELS, evaluate } from "@/lib/aquifer/models";
import { REGIONS, getSeries, N_YEARS } from "@/lib/aquifer/data";
import { MODEL_COLOR } from "@/lib/research-colors";
import { toSimulatorRegions } from "@/lib/aquifer/simulator-regions";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/research-observatory")({
  head: () =>
    pageMeta(
      "Research Observatory — AQUIFER PULSE",
      "Review the model evaluation and temporal holdout metrics computed on the synthetic demo series.",
    ),
  component: ResearchObservatory,
});

function ResearchObservatory() {
  const [regionId, setRegionId] = useState<string>("network");

  const [dbRegions, setDbRegions] = useState<SupabaseRegion[]>([]);
  const [dbLoading, setDbLoading] = useState(true);
  const [dbError, setDbError] = useState<string | null>(null);

  // Prevent server/client hydration differences in calculated model metrics.
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  const [reload, setReload] = useState(0);

  // Fetch region metadata and sector demand from Supabase.
  useEffect(() => {
    let active = true;
    setDbLoading(true);
    setDbError(null);

    fetchRegions()
      .then((data) => {
        if (active) {
          setDbRegions(data);
        }
      })
      .catch((error) => {
        if (active) {
          setDbError(error instanceof Error ? error.message : "Failed to load database regions");
        }
      })
      .finally(() => {
        if (active) {
          setDbLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [reload]);

  // Database rows use their own ids; the simulator is keyed by station id.
  const regions = useMemo(() => {
    const mapped = toSimulatorRegions(dbRegions);
    return mapped.length > 0 ? mapped : REGIONS;
  }, [dbRegions]);

  // Network-wide model comparison: mean of per-station metrics.
  const networkComparison = useMemo(
    () =>
      MODELS.map((m) => {
        let mae = 0;
        let rmse = 0;
        let cov = 0;
        let recMae = 0;

        for (const r of REGIONS) {
          const metrics = evaluate(r.id, m.id).metrics;
          mae += metrics.mae;
          rmse += metrics.rmse;
          cov += metrics.coverage;
          recMae += metrics.recMae;
        }

        const n = REGIONS.length;

        return {
          id: m.id,
          name: m.name,
          kind: m.kind,
          mae: mae / n,
          rmse: rmse / n,
          coverage: cov / n,
          recMae: recMae / n,
        };
      }),
    [],
  );

  const best = [...networkComparison].sort((a, b) => a.rmse - b.rmse)[0]!;

  // Use Supabase region metadata when available.
  // Model calculations still use the existing synthetic simulator.
  const stationRows = useMemo(() => {
    const rows = regions.map((r) => {
      const evals = MODELS.map((m) => ({
        modelId: m.id,
        metrics: evaluate(r.id, m.id).metrics,
      }));

      const bestM = [...evals].sort((a, b) => a.metrics.rmse - b.metrics.rmse)[0]!;

      const s = getSeries(r.id);
      const missing = s.depth.filter((v) => v == null || Number.isNaN(v)).length;

      return {
        region: r,
        best: bestM.modelId,
        rmse: bestM.metrics.rmse,
        mae: bestM.metrics.mae,
        coverage: bestM.metrics.coverage,
        completeness: ((s.depth.length - missing) / s.depth.length) * 100,
        months: s.depth.length,
      };
    });

    return rows.sort((a, b) => b.rmse - a.rmse);
  }, [regions]);

  // Temporal holdout: recursive error growth.
  const holdoutChart = useMemo(() => {
    const selectedRegion = stationRows.find(
      (r) => r.region.id === (regionId === "network" ? stationRows[0]?.region.id : regionId),
    );

    if (!selectedRegion) return [];

    const evs = MODELS.map((m) => ({
      id: m.id,
      ev: evaluate(selectedRegion.region.id, m.id),
    }));

    const months = evs[0]!.ev.holdout.length;

    return Array.from({ length: months }, (_, i) => {
      const point: Record<string, number | string> = {
        date: evs[0]!.ev.holdout[i]!.date,
      };

      for (const { id, ev } of evs) {
        const h = ev.holdout[i]!;
        point[id] = Math.round(Math.abs(h.actual - h.recursive) * 100) / 100;
      }

      return point;
    });
  }, [regionId, stationRows]);

  const totalMonths = REGIONS.length * N_YEARS * 12;

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 lg:p-6">
      <PageHeader
        icon={FlaskConical}
        title="Research Observatory"
        subtitle="Model validation workspace. Every number is computed live from held-out months of the simulated demo dataset — these are not real-world validation results."
      />

      {!isClient ? (
        <div className="rounded-xl border border-border/70 bg-card/70 p-8 text-center text-sm text-muted-foreground">
          Preparing model evaluation...
        </div>
      ) : (
        <>
          {dbError ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-card/70 p-3 text-xs text-muted-foreground"
            >
              <span>
                Database regions could not be loaded, so the local simulator list is shown.
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setReload((n) => n + 1)}
              >
                Retry
              </Button>
            </div>
          ) : null}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
            <StatCard
              label="Stations"
              value={regions.length}
              icon={Database}
              hint={
                dbLoading
                  ? "Loading database..."
                  : dbError
                    ? "Local fallback data"
                    : dbRegions.length > 0
                      ? "Supabase region records"
                      : "Local fallback data"
              }
            />

            <StatCard
              label="Months per series"
              value={N_YEARS * 12}
              icon={Timer}
              hint={`${N_YEARS} years`}
            />

            <StatCard
              label="Data completeness"
              value="100"
              unit="%"
              icon={Database}
              hint="generated series, no gaps"
            />

            <StatCard
              label="Best network RMSE"
              value={best.rmse.toFixed(2)}
              unit="m"
              icon={Trophy}
              hint={best.name}
            />

            <StatCard
              label="Test split"
              value="24"
              icon={Timer}
              hint="held-out months per station"
            />
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <Section title="Research findings" description="Computed from the held-out evaluation">
              <ul className="list-disc space-y-1.5 pl-4 text-[13px] leading-relaxed marker:text-primary">
                <li>
                  {best.name} has the lowest network-mean one-step RMSE ({best.rmse.toFixed(2)} m).
                </li>
                <li>
                  Its 90% prediction interval covers {Math.round(best.coverage * 100)}% of held-out
                  months.
                </li>
                <li>
                  Recursive MAE for that model is {best.recMae.toFixed(2)} m, compared with a
                  one-step MAE of {best.mae.toFixed(2)} m.
                </li>
                {stationRows[0] ? (
                  <li>
                    Hardest station to predict: {stationRows[0].region.name} (best-model RMSE{" "}
                    {stationRows[0].rmse.toFixed(2)} m).
                  </li>
                ) : null}
              </ul>
            </Section>
            <Section title="Dataset and observations" description="What the evaluation runs on">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
                {[
                  ["Origin", "Synthetic, generated in the browser"],
                  ["Station series", `${REGIONS.length} stations`],
                  ["Total station-months", totalMonths.toLocaleString("en-IN")],
                  ["Monthly variables", "Depth, rainfall, pumping draft"],
                ].map(([term, value]) => (
                  <div key={term} className="border-b border-border pb-2">
                    <dt className="text-muted-foreground">{term}</dt>
                    <dd className="mt-0.5 font-semibold">{value}</dd>
                  </div>
                ))}
              </dl>
            </Section>
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <Section
              title="Model comparison (network mean)"
              description="Mean metric across all 28 stations, computed per station"
            >
              <div className="overflow-x-auto rounded-xl border border-border/70">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border/70 bg-muted/40 text-left text-[10px] uppercase tracking-wider text-muted-foreground">
                      <th className="px-3 py-2 font-medium">Model</th>
                      <th className="px-3 py-2 text-right font-medium">MAE (m)</th>
                      <th className="px-3 py-2 text-right font-medium">RMSE (m)</th>
                      <th className="px-3 py-2 text-right font-medium">90% cov.</th>
                      <th className="px-3 py-2 text-right font-medium">Rec. MAE</th>
                    </tr>
                  </thead>

                  <tbody>
                    {networkComparison.map((c) => (
                      <tr
                        key={c.id}
                        className={`border-b border-border/50 last:border-0 ${
                          c.id === best.id ? "bg-primary/5" : ""
                        }`}
                      >
                        <td className="px-3 py-2">
                          <span
                            className="font-medium"
                            style={{
                              color: MODEL_COLOR[c.id],
                            }}
                          >
                            ●
                          </span>{" "}
                          <span className="text-foreground">{c.name}</span>
                          {c.id === best.id ? (
                            <span className="ml-1.5 rounded bg-primary/15 px-1 text-[9px] text-primary">
                              best RMSE
                            </span>
                          ) : null}
                        </td>

                        <td className="px-3 py-2 text-right font-mono">{c.mae.toFixed(2)}</td>

                        <td className="px-3 py-2 text-right font-mono">{c.rmse.toFixed(2)}</td>

                        <td className="px-3 py-2 text-right font-mono">
                          {Math.round(c.coverage * 100)}%
                        </td>

                        <td className="px-3 py-2 text-right font-mono">{c.recMae.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Coverage close to 90% means the conformal prediction intervals are well calibrated
                on the simulated series.
              </p>
            </Section>

            <Section
              title="Temporal holdout: recursive error growth"
              description="Absolute error by forecast month on the held-out year"
              actions={
                <Select value={regionId} onValueChange={setRegionId}>
                  <SelectTrigger className="w-44">
                    <SelectValue />
                  </SelectTrigger>

                  <SelectContent>
                    <SelectItem value="network">Highest-error station</SelectItem>

                    {regions.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.name}, {r.state}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              }
            >
              <div className="rounded-xl border border-border/70 bg-card/70 p-3">
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={holdoutChart}
                      margin={{
                        top: 4,
                        right: 8,
                        left: 0,
                        bottom: 0,
                      }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />

                      <XAxis
                        dataKey="date"
                        tick={{ fontSize: 9 }}
                        tickFormatter={(v: string) => v.slice(2)}
                        interval={3}
                      />

                      <YAxis tick={{ fontSize: 10 }} width={46} unit=" m" />

                      <ReTooltip
                        contentStyle={tooltipStyle}
                        formatter={(v: number | string) => [`${Number(v).toFixed(2)} m`, ""]}
                      />

                      <Legend wrapperStyle={{ fontSize: 10 }} />

                      {MODELS.map((m) => (
                        <Line
                          isAnimationActive={false}
                          key={m.id}
                          dataKey={m.id}
                          name={m.name}
                          stroke={MODEL_COLOR[m.id]}
                          strokeWidth={1.6}
                          dot={false}
                        />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </Section>
          </div>

          <Section
            title="Station-wise performance"
            description="Best model per station by RMSE, with data quality"
          >
            <div className="max-h-96 overflow-y-auto rounded-xl border border-border/70">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-muted/95 text-left text-[10px] uppercase tracking-wider text-muted-foreground backdrop-blur">
                  <tr className="border-b border-border/70">
                    <th className="px-3 py-2 font-medium">Station</th>
                    <th className="px-3 py-2 font-medium">Best model</th>
                    <th className="px-3 py-2 text-right font-medium">RMSE</th>
                    <th className="px-3 py-2 text-right font-medium">MAE</th>
                    <th className="px-3 py-2 text-right font-medium">Coverage</th>
                    <th className="px-3 py-2 text-right font-medium">Months</th>
                  </tr>
                </thead>

                <tbody>
                  {stationRows.map((r) => (
                    <tr key={r.region.id} className="border-b border-border/50 last:border-0">
                      <td className="px-3 py-2">
                        <span className="font-medium text-foreground">{r.region.name}</span>

                        <span className="ml-1 text-[10px] text-muted-foreground">
                          {r.region.state}
                        </span>
                      </td>

                      <td className="px-3 py-2">
                        <span
                          style={{
                            color: MODEL_COLOR[r.best],
                          }}
                        >
                          ●
                        </span>{" "}
                        {MODELS.find((m) => m.id === r.best)?.name}
                      </td>

                      <td className="px-3 py-2 text-right font-mono">{r.rmse.toFixed(2)}</td>

                      <td className="px-3 py-2 text-right font-mono">{r.mae.toFixed(2)}</td>

                      <td className="px-3 py-2 text-right font-mono">
                        {Math.round(r.coverage * 100)}%
                      </td>

                      <td className="px-3 py-2 text-right font-mono">{r.months}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>

          <Reveal label="Evaluation methodology">
            <div className="space-y-1.5 text-xs leading-relaxed text-muted-foreground">
              <p>
                • Each model is trained on the earliest months of each station's series, then
                calibrated and tested on later months (a strict temporal holdout — no future data
                leaks into training).
              </p>

              <p>
                • One-step metrics use observed history at each test month; recursive metrics roll
                the model forward 24 months on its own predictions.
              </p>

              <p>
                • 90% prediction intervals come from split-conformal calibration; coverage is the
                share of test months the interval captures.
              </p>

              <p>
                • Permutation importance (Forecast Lab) measures how much test RMSE degrades when a
                feature group is shuffled.
              </p>

              <p>
                • {totalMonths.toLocaleString()} simulated station-months in total; completeness is
                100% because the series are generated without gaps.
              </p>
            </div>
          </Reveal>
        </>
      )}

      <SimulatedNote>
        All models, metrics and intervals here are computed from the synthetic demo dataset. Nothing
        on this screen constitutes real-world validation or official results.
      </SimulatedNote>
    </div>
  );
}
