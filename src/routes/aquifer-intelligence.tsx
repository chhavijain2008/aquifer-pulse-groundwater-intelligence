import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/page-meta";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Droplets,
  HeartPulse,
  Map as MapIcon,
  MapPin,
  RadioTower,
  TrendingDown,
} from "lucide-react";
import { IndiaMap } from "@/components/map/india-map";
import { StationPanel } from "@/components/shell/station-panel";
import {
  PageHeader,
  Section,
  SimulatedNote,
  RiskLegend,
  StatCard,
} from "@/components/shell/widgets";
import {
  allSnapshots,
  regionalRollup,
  RISK_COLOR,
  LAYERS,
  type LayerId,
} from "@/lib/aquifer/app-data";
import { getRegion, REGIONS } from "@/lib/aquifer/data";
import { matchStation, stationParam } from "@/lib/aquifer/station-search";
import { RISK_LEVELS } from "@/lib/aquifer/risk";
import { usePreferences } from "@/lib/preferences";

export const Route = createFileRoute("/aquifer-intelligence")({
  head: () =>
    pageMeta(
      "Aquifer Intelligence — AQUIFER PULSE",
      "Explore simulated station-level groundwater risk, forecast, depth, rainfall, and extraction indicators on the India map.",
    ),
  validateSearch: (
    search: Record<string, unknown>,
  ): { station?: string; layer?: LayerId; q?: string } => {
    const layer = LAYERS.find((l) => l.id === search["layer"])?.id;
    const q = typeof search["q"] === "string" ? search["q"].slice(0, 60) : "";
    return { ...stationParam(search), ...(layer ? { layer } : {}), ...(q ? { q } : {}) };
  },
  component: AquiferIntelligence,
});

function AquiferIntelligence() {
  const snaps = useMemo(() => allSnapshots(), []);
  const { station, layer: linkedLayer, q: linkedQuery } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { preferences } = usePreferences();
  const layer = linkedLayer ?? preferences.defaultMapLayer;
  const setLayer = (next: LayerId) =>
    void navigate({
      search: (prev) => ({ ...prev, layer: next }),
      replace: true,
      resetScroll: false,
    });
  const [query, setQuery] = useState(linkedQuery ?? "");
  // A state picked in global search arrives as ?q= and fills the list filter.
  useEffect(() => {
    if (linkedQuery) setQuery(linkedQuery);
  }, [linkedQuery]);
  const changeQuery = (next: string) => {
    setQuery(next);
    if (linkedQuery)
      void navigate({
        search: ({ q: _q, ...rest }) => rest,
        replace: true,
        resetScroll: false,
      });
  };
  const [band, setBand] = useState("All");

  const byDepth = [...snaps].sort((a, b) => a.risk.currentDepth - b.risk.currentDepth);
  const shallowest = byDepth[0]!;
  const deepest = byDepth[byDepth.length - 1]!;
  const stable = snaps.filter((s) => s.risk.level === "Low" || s.risk.level === "Moderate").length;
  const rollup = useMemo(() => regionalRollup(), []);

  // The selection lives in the URL, so search results and alerts can link straight to it.
  const selected = station ?? null;
  const pickedHere = useRef<string | null>(null);
  const setSelected = (id: string) => {
    pickedHere.current = id;
    void navigate({
      search: (prev) => ({ ...prev, station: id }),
      replace: true,
      resetScroll: false,
    });
  };

  const selectedSnap = snaps.find((s) => s.region.id === selected) ?? null;
  const sorted = [...snaps].sort((a, b) => b.risk.score - a.risk.score);
  const listed = sorted.filter(
    (s) => (band === "All" || s.risk.level === band) && matchStation(s, query),
  );
  // The priority layer only plots the stations that need intervention.
  const mapped = useMemo(
    () =>
      layer === "priority"
        ? snaps.filter((s) => s.risk.level === "Critical" || s.risk.level === "High")
        : snaps,
    [snaps, layer],
  );
  // Only recentre for stations arriving from a link or search, not clicks on this page.
  const focus = useMemo(
    () => (station && station !== pickedHere.current ? getRegion(station) : null),
    [station],
  );

  return (
    <div className="mx-auto max-w-[1600px] space-y-5 p-4 lg:p-6">
      <PageHeader
        icon={MapIcon}
        title="Aquifer Intelligence"
        subtitle="Interactive station map over real Indian districts. Colours encode project-computed indicators from the simulated dataset — never district-level measurements. Project risk categories are not official CGWB classifications."
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard
          label="Monitoring stations"
          value={snaps.length}
          icon={RadioTower}
          hint={`across ${rollup.length} states`}
        />
        <StatCard
          label="Station health: Low or Moderate"
          value={stable}
          unit={`of ${snaps.length}`}
          icon={HeartPulse}
          tone="good"
          share={stable / snaps.length}
        />
        <StatCard
          label="Shallowest water level"
          value={shallowest.risk.currentDepth.toFixed(1)}
          unit="m bgl"
          icon={Droplets}
          hint={`${shallowest.region.name}, ${shallowest.region.state}`}
        />
        <StatCard
          label="Deepest water level"
          value={deepest.risk.currentDepth.toFixed(1)}
          unit="m bgl"
          icon={TrendingDown}
          tone="warn"
          hint={`${deepest.region.name}, ${deepest.region.state}`}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <IndiaMap
            snapshots={mapped}
            focus={focus}
            layer={layer}
            onLayerChange={setLayer}
            selectedId={selected}
            onSelect={setSelected}
            className="isolate h-[520px] lg:h-[640px]"
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <RiskLegend />
            <SimulatedNote>
              Markers are station points at real district coordinates; values are simulated. No
              district averaging is implied.
            </SimulatedNote>
          </div>
        </div>

        <div className="space-y-4">
          {selectedSnap ? (
            <Section
              title="Station intelligence"
              description="Computed on selection from the risk and forecast engines"
            >
              <div className="rounded-xl border border-border/70 bg-card/70 p-4">
                <StationPanel regionId={selectedSnap.region.id} />
              </div>
            </Section>
          ) : (
            <Section
              title="Station intelligence"
              description="Select a marker or search to open the detail panel"
            >
              <div className="flex h-64 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border/70 bg-card/40 text-center">
                <MapPin className="size-6 text-muted-foreground" />
                <p className="max-w-56 text-xs text-muted-foreground">
                  Click any station marker on the map, or use search, to see depth, trend, forecast
                  and model skill.
                </p>
              </div>
            </Section>
          )}

          <Section title="All stations" description="Ranked by composite risk score">
            <div className="flex gap-2">
              <input
                type="search"
                value={query}
                onChange={(e) => changeQuery(e.target.value)}
                placeholder="Filter by district, state or aquifer"
                aria-label="Filter station list"
                suppressHydrationWarning
                className="min-w-0 flex-1 rounded-md border border-input bg-background px-2.5 py-1.5 text-xs"
              />
              <select
                value={band}
                onChange={(e) => setBand(e.target.value)}
                aria-label="Filter station list by risk level"
                suppressHydrationWarning
                className="rounded-md border border-input bg-background px-2 py-1 text-xs"
              >
                <option value="All">All levels</option>
                {RISK_LEVELS.map((lv) => (
                  <option key={lv} value={lv}>
                    {lv}
                  </option>
                ))}
              </select>
            </div>
            <div className="max-h-80 space-y-1 overflow-y-auto rounded-xl border border-border/70 bg-card/70 p-2">
              {listed.length === 0 ? (
                <div className="px-2 py-4 text-center text-xs text-muted-foreground">
                  No stations match these filters.{" "}
                  <button
                    type="button"
                    className="text-primary underline"
                    onClick={() => {
                      changeQuery("");
                      setBand("All");
                    }}
                  >
                    Clear filters
                  </button>
                </div>
              ) : null}
              {listed.map((s) => (
                <button
                  key={s.region.id}
                  onClick={() => setSelected(s.region.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs transition-colors ${
                    selected === s.region.id ? "bg-accent" : "hover:bg-accent/50"
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-foreground">
                      {s.region.name}
                    </span>
                    <span className="block truncate text-[10px] text-muted-foreground">
                      {s.region.state}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono tabular-nums text-muted-foreground">
                    {s.risk.score}
                  </span>
                </button>
              ))}
            </div>
          </Section>
        </div>
      </div>

      <Section title="Regional insights" description="Select a state to filter the station list">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {rollup.map((r) => {
            const inState = snaps.filter((s) => s.region.state === r.state);
            const depth = inState.reduce((a, s) => a + s.risk.currentDepth, 0) / inState.length;
            return (
              <button
                key={r.state}
                type="button"
                onClick={() => changeQuery(r.state)}
                aria-pressed={query === r.state}
                className="rounded-xl border border-border bg-background p-3 text-left transition-colors hover:border-primary aria-pressed:border-primary aria-pressed:bg-accent"
              >
                <span className="flex items-center justify-between gap-2 text-sm font-semibold">
                  {r.state}
                  <span className="tabular-nums">{r.avgScore}</span>
                </span>
                <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-muted">
                  <span
                    className="block h-full rounded-full"
                    style={{ width: `${r.avgScore}%`, background: RISK_COLOR[r.worst] }}
                  />
                </span>
                <span className="mt-1.5 block text-[11px] text-muted-foreground">
                  {r.stations} station{r.stations > 1 ? "s" : ""} · mean depth {depth.toFixed(1)} m
                </span>
              </button>
            );
          })}
        </div>
      </Section>
    </div>
  );
}
