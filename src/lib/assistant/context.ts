// Turns database rows into the facts given to Gemini. Pure functions: no I/O.
// All figures are computed here so the model only has to explain them.
import { forecastObservedTrend, type ObservedMeasurement } from "@/lib/aquifer/observed-forecast";

export interface RegionRef {
  id: string;
  name: string;
  state: string;
}

const round = (v: number) => Math.round(v * 100) / 100;
const MAX_DETAIL_REGIONS = 4;

/** Regions named in the text, by region or state name. */
export function mentionedRegions(text: string, regions: RegionRef[]): RegionRef[] {
  const has = (term: string) => {
    const escaped = term.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return Boolean(escaped) && new RegExp(`(^|\\W)${escaped}($|\\W)`, "i").test(text);
  };
  const byName = regions.filter((r) => has(r.name));
  const byState = regions.filter((r) => !byName.includes(r) && has(r.state));
  return [...byName, ...byState].slice(0, MAX_DETAIL_REGIONS);
}

/** Metres per year over the last five years of one well. Positive means a deeper water table. */
function wellSlope(rows: ObservedMeasurement[]): number | null {
  const points = rows.map((r) => ({
    x: Date.parse(`${r.date}T00:00:00Z`) / (365.25 * 86_400_000),
    y: r.depth,
  }));
  const end = Math.max(...points.map((p) => p.x));
  const recent = points.filter((p) => p.x >= end - 5);
  if (end - Math.min(...recent.map((p) => p.x)) < 0.9) return null;
  const mx = recent.reduce((s, p) => s + p.x, 0) / recent.length;
  const my = recent.reduce((s, p) => s + p.y, 0) / recent.length;
  const den = recent.reduce((s, p) => s + (p.x - mx) ** 2, 0);
  return den ? recent.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0) / den : null;
}

const median = (values: number[]) => {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
};

export function summariseObservations(rows: ObservedMeasurement[]) {
  if (!rows.length) return null;
  const wells = new Map<string, ObservedMeasurement[]>();
  for (const row of rows) wells.set(row.wellId, [...(wells.get(row.wellId) ?? []), row]);
  const latest: ObservedMeasurement[] = [];
  const slopes: number[] = [];
  for (const series of wells.values()) {
    series.sort((a, b) => a.date.localeCompare(b.date));
    latest.push(series[series.length - 1]!);
    const slope = wellSlope(series);
    if (slope !== null) slopes.push(slope);
  }
  const dates = rows.map((r) => r.date).sort();
  const latestDates = latest.map((r) => r.date).sort();
  return {
    measurements: rows.length,
    wells: wells.size,
    firstDate: dates[0]!,
    lastDate: dates[dates.length - 1]!,
    meanLatestDepthM: round(latest.reduce((s, r) => s + r.depth, 0) / latest.length),
    latestReadingsBetween: [latestDates[0]!, latestDates[latestDates.length - 1]!],
    medianDepthChangeMPerYear: slopes.length ? round(median(slopes)) : null,
    wellsWithTrend: slopes.length,
  };
}

/** Monthly means plus the existing observed-only trend forecast, when there is enough data. */
export function observedDetail(rows: ObservedMeasurement[], horizonMonths = 12) {
  const byMonth = new Map<string, number[]>();
  for (const r of rows) {
    const month = r.date.slice(0, 7);
    byMonth.set(month, [...(byMonth.get(month) ?? []), r.depth]);
  }
  const monthly = [...byMonth.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-36)
    .map(([month, v]) => ({
      month,
      meanDepthM: round(v.reduce((s, x) => s + x, 0) / v.length),
      readings: v.length,
    }));
  if (byMonth.size < 24)
    return {
      monthly,
      forecast: null,
      forecastUnavailable: `Needs 24 distinct observed months; found ${byMonth.size}.`,
    };
  const f = forecastObservedTrend(rows, horizonMonths);
  return {
    monthly,
    forecast: {
      kind: "PREDICTED: linear trend fitted to observed measurements",
      holdoutMaeM: round(f.mae),
      missingMonthsInHistory: f.missingMonths,
      points: f.points.map((p) => ({
        month: p.date,
        depthM: round(p.mean),
        range90M: [round(p.band[0]), round(p.band[1])],
      })),
    },
  };
}
