import { createFileRoute, Link } from "@tanstack/react-router";
import { pageMeta } from "@/lib/page-meta";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Droplets,
  Gauge,
  Lightbulb,
  RadioTower,
  TrendingDown,
  Waves,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip as ReTooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  StatCard,
  Section,
  RiskBadge,
  SimulatedNote,
  tooltipStyle,
  Sparkline,
  RiskLegend,
} from "@/components/shell/widgets";
import { allSnapshots, regionalRollup, RISK_COLOR } from "@/lib/aquifer/app-data";
import { RISK_LEVELS } from "@/lib/aquifer/risk";
import { getSeries, monthLabel, N_MONTHS } from "@/lib/aquifer/data";
import { HeroArt } from "@/components/shell/hero-art";
import { IndiaMap } from "@/components/map/india-map";

export const Route = createFileRoute("/command-centre")({
  head: () =>
    pageMeta(
      "Command Centre — AQUIFER PULSE",
      "Network-wide groundwater intelligence from the supplied 28-station simulated dataset.",
    ),
  component: CommandCentre,
});

const RANGES = [1, 5, 10] as const;

function CommandCentre() {
  const snaps = useMemo(() => allSnapshots(), []);
  const rollup = useMemo(() => regionalRollup(), []);
  const navigate = Route.useNavigate();
  const [groupBy, setGroupBy] = useState<"state" | "district">("state");
  const [years, setYears] = useState<(typeof RANGES)[number]>(5);

  const total = snaps.length;
  const critical = snaps.filter((s) => s.risk.level === "Critical").length;
  const high = snaps.filter((s) => s.risk.level === "High").length;
  const avgDepth = snaps.reduce((a, s) => a + s.risk.currentDepth, 0) / total;
  const declining = snaps.filter((s) => s.risk.trendPerYear > 0.5).length;
  const overExtraction = snaps.filter((s) => s.demandTotal / s.region.sustainableYield > 1).length;
  const ranked = [...snaps].sort((a, b) => b.risk.score - a.risk.score);
  const alerts = ranked
    .filter((s) => s.risk.level === "Critical" || s.risk.level === "High")
    .slice(0, 5);

  const distData = RISK_LEVELS.map((lv) => ({
    level: lv,
    stations: snaps.filter((s) => s.risk.level === lv).length,
  }));

  // network-mean depth, monthly, across the whole simulated record
  const fullTrend = useMemo(() => {
    const dates = getSeries(snaps[0]!.region.id).dates;
    return dates.map((date, i) => {
      let sum = 0;
      for (const s of snaps) sum += getSeries(s.region.id).depth[i] ?? 0;
      return { date, depth: Math.round((sum / snaps.length) * 100) / 100 };
    });
  }, [snaps]);
  const trendData = fullTrend.slice(-years * 12);
  const yearChange = (fullTrend.at(-1)?.depth ?? 0) - (fullTrend.at(-13)?.depth ?? 0);
  const latestMonth = monthLabel(N_MONTHS - 1);

  const riskBars =
    groupBy === "state"
      ? rollup.slice(0, 9).map((r) => ({ name: r.state, score: r.avgScore }))
      : ranked.slice(0, 9).map((s) => ({ name: s.region.name, score: s.risk.score }));

  return (
    <div className="mx-auto max-w-[1500px] space-y-4 p-4 lg:p-6">
      <header className="hero-banner">
        <HeroArt />
        <span className="hero-chip">
          <span className="status-dot" /> Simulated series · to {latestMonth}
        </span>
        <h1>Command Centre</h1>
        <p>
          Groundwater intelligence across {total} simulated monitoring stations on real Indian
          districts. Generated demo values, not observed measurements.
        </p>
        <Link to="/stress-intelligence" className="hero-cta">
          Explore insights <ArrowRight className="size-3.5" />
        </Link>
      </header>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label="Stations"
          value={total}
          icon={RadioTower}
          hint="simulated monitoring network"
          share={1}
        />
        <StatCard
          label="Avg depth"
          value={avgDepth.toFixed(1)}
          unit="m bgl"
          icon={Droplets}
          hint={`${yearChange >= 0 ? "+" : ""}${yearChange.toFixed(2)} m vs a year earlier`}
          spark={fullTrend.slice(-36).map((d) => d.depth)}
        />
        <StatCard
          label="Critical"
          value={critical}
          icon={AlertTriangle}
          tone="danger"
          hint="stations in this risk band"
          share={critical / total}
        />
        <StatCard
          label="High stress"
          value={high}
          icon={Waves}
          tone="warn"
          hint="stations in this risk band"
          share={high / total}
        />
        <StatCard
          label="Declining >0.5 m/yr"
          value={declining}
          icon={TrendingDown}
          tone="warn"
          hint="5-year simulated trend"
          share={declining / total}
        />
        <StatCard
          label="Over-extracting"
          value={overExtraction}
          icon={Gauge}
          tone="danger"
          hint="demand > demo sustainable yield"
          share={overExtraction / total}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Section
          title="Forecast Risk Alerts"
          description="Highest composite risk from the 24-month forecast"
          actions={
            <Link to="/stress-intelligence" className="text-xs font-semibold text-primary">
              View all →
            </Link>
          }
        >
          <div className="divide-y divide-border">
            {alerts.map((s) => (
              <Link
                key={s.region.id}
                to="/aquifer-intelligence"
                search={{ station: s.region.id }}
                className="flex items-center gap-3 rounded-lg px-1 py-2.5 transition-colors hover:bg-muted/60"
              >
                <span className="w-[88px] shrink-0">
                  <RiskBadge level={s.risk.level} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">
                    {s.region.name}, {s.region.state}
                  </span>
                  <span className="block truncate text-[11px] text-muted-foreground">
                    Score {s.risk.score} ·{" "}
                    {s.risk.monthsToThreshold === 0
                      ? "already beyond demo threshold"
                      : `trend ${s.risk.trendPerYear.toFixed(2)} m/yr`}
                  </span>
                </span>
                <span className="hidden w-24 shrink-0 sm:block" title="Depth, last 36 months">
                  <Sparkline
                    values={getSeries(s.region.id).depth.slice(-36)}
                    color={RISK_COLOR[s.risk.level]}
                  />
                </span>
                <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
              </Link>
            ))}
          </div>
        </Section>

        <Section
          title="Regional Risk Distribution"
          description={
            groupBy === "state"
              ? "Mean composite score by state"
              : "Composite score by station district (top 9)"
          }
          actions={
            <div className="seg" role="group" aria-label="Group regional risk by">
              {(["state", "district"] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  aria-pressed={groupBy === g}
                  onClick={() => setGroupBy(g)}
                >
                  By {g}
                </button>
              ))}
            </div>
          }
        >
          <div className="grid gap-3 md:grid-cols-[2fr_3fr]">
            <IndiaMap
              compact
              snapshots={snaps}
              layer="stress"
              onLayerChange={() => {}}
              selectedId={null}
              onSelect={(id) =>
                void navigate({ to: "/aquifer-intelligence", search: { station: id } })
              }
              className="isolate h-72"
            />
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={riskBars} layout="vertical" margin={{ right: 28 }}>
                  <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 10 }} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    tick={{ fontSize: 10 }}
                    width={96}
                    interval={0}
                    axisLine={false}
                    tickLine={false}
                  />
                  <ReTooltip
                    contentStyle={tooltipStyle}
                    formatter={(v: number) => [`${v}`, "score"]}
                  />
                  <Bar
                    isAnimationActive={false}
                    dataKey="score"
                    radius={[0, 6, 6, 0]}
                    barSize={15}
                    label={{ position: "right", fontSize: 10 }}
                  >
                    {riskBars.map((r, i) => (
                      <Cell
                        key={r.name}
                        fill={`color-mix(in srgb, #07566b ${100 - i * 8}%, #5fd6d8)`}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <RiskLegend />
        </Section>
      </div>

      <div className="grid gap-4 xl:grid-cols-5">
        <Section
          title="Network Depth Trend"
          description={`Mean simulated depth across all stations, last ${years === 1 ? "year" : `${years} years`}`}
          className="xl:col-span-3"
          actions={
            <div className="seg" role="group" aria-label="Trend range">
              {RANGES.map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={years === r}
                  onClick={() => setYears(r)}
                >
                  {r}Y
                </button>
              ))}
            </div>
          }
        >
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="depth-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#17b4bd" stopOpacity={0.45} />
                    <stop offset="1" stopColor="#17b4bd" stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} minTickGap={32} />
                <YAxis tick={{ fontSize: 10 }} width={42} unit=" m" />
                <ReTooltip
                  contentStyle={tooltipStyle}
                  formatter={(v: number) => [`${v.toFixed(1)} m`, "network mean"]}
                />
                <Area
                  isAnimationActive={false}
                  type="monotone"
                  dataKey="depth"
                  stroke="var(--color-chart-1)"
                  strokeWidth={2.5}
                  fill="url(#depth-fill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Section>

        <Section
          title="Key Insights"
          description="Calculated from the demo dataset"
          className="xl:col-span-2"
        >
          <ul className="space-y-2.5 text-[13px] leading-relaxed">
            {[
              `${declining} of ${total} stations are declining faster than 0.5 m/yr; ${critical} are in the Critical band.`,
              `${rollup[0]!.state} has the highest mean regional risk score (${rollup[0]!.avgScore}).`,
              `The network-mean water level is ${Math.abs(yearChange).toFixed(2)} m ${yearChange >= 0 ? "deeper" : "shallower"} than a year earlier.`,
              `${overExtraction} stations show simulated demand above their demo sustainable yield. These are project calculations, not official CGWB assessments.`,
            ].map((text) => (
              <li key={text} className="flex gap-2.5">
                <Lightbulb className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                <span>{text}</span>
              </li>
            ))}
          </ul>
          <div>
            <p className="mb-2 text-xs font-semibold text-muted-foreground">
              Risk categories, {total} stations
            </p>
            <div className="flex h-2.5 overflow-hidden rounded-full">
              {distData.map((d) => (
                <span
                  key={d.level}
                  style={{
                    width: `${(d.stations / total) * 100}%`,
                    background: RISK_COLOR[d.level],
                  }}
                />
              ))}
            </div>
            <dl className="mt-2 grid grid-cols-4 gap-2 text-center">
              {distData.map((d) => (
                <div key={d.level}>
                  <dt className="text-[10px] text-muted-foreground">{d.level}</dt>
                  <dd className="text-lg font-bold tabular-nums">{d.stations}</dd>
                </div>
              ))}
            </dl>
          </div>
        </Section>
      </div>

      <SimulatedNote />
    </div>
  );
}
