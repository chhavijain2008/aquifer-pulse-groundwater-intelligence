import { fetchGroundwaterObservations, fetchWells } from "./source-pipeline";
import type { ForecastPoint } from "./models";

export interface ObservedMeasurement {
  date: string;
  depth: number;
  wellId: string;
  wellCode: string;
}
export interface ObservedForecastResult {
  monthlyHistory: { date: string; depth: number; samples: number }[];
  points: ForecastPoint[];
  mae: number;
  rmse: number;
  trainingMonths: number;
  observedMonths: number;
  residualSd: number;
  missingMonths: number;
}

function fitLinear(values: number[], xs = values.map((_, i) => i)) {
  const n = values.length;
  const meanX = xs.reduce((sum, x) => sum + x, 0) / n;
  const meanY = values.reduce((sum, v) => sum + v, 0) / n;
  const denom = xs.reduce((sum, x) => sum + (x - meanX) ** 2, 0);
  const slope = denom
    ? values.reduce((sum, v, i) => sum + ((xs[i] ?? 0) - meanX) * (v - meanY), 0) / denom
    : 0;
  return {
    intercept: meanY - slope * meanX,
    slope,
    predict: (x: number) => meanY + slope * (x - meanX),
  };
}
function nextMonth(value: string) {
  const [year, month] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year!, month!, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Loads only Supabase-observed measurements for wells belonging to this region. */
export async function loadObservedMeasurementsForRegion(
  regionId: string,
): Promise<ObservedMeasurement[]> {
  if (!regionId.trim()) throw new Error("A region is required to load observed groundwater data.");
  const wells = await fetchWells(regionId);
  if (!wells.length) throw new Error("No monitoring wells are registered for this region.");
  const batches = await Promise.all(
    wells.map(async (well) => {
      const rows = await fetchGroundwaterObservations(String(well["id"]));
      return rows
        .filter((row) => row["data_origin"] === "observed" && row["depth_m_bgl"] != null)
        .map((row) => ({
          date: String(row["observation_date"]),
          depth: Number(row["depth_m_bgl"]),
          wellId: String(well["id"]),
          wellCode: String(well["well_code"]),
        }));
    }),
  );
  const measurements = batches.flat().sort((a, b) => a.date.localeCompare(b.date));
  if (!measurements.length)
    throw new Error("No observed groundwater measurements are available for this region.");
  return measurements;
}

/** Transparent trend baseline trained and evaluated only on observed groundwater measurements. */
export function forecastObservedTrend(
  observations: ObservedMeasurement[],
  horizonMonths: number,
): ObservedForecastResult {
  if (!Number.isInteger(horizonMonths) || horizonMonths < 1 || horizonMonths > 120)
    throw new Error("Forecast horizon must be 1–120 months.");
  const byMonth = new Map<string, number[]>();
  for (const item of observations) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(item.date) || !Number.isFinite(item.depth) || item.depth < 0)
      continue;
    const key = item.date.slice(0, 7);
    const values = byMonth.get(key) ?? [];
    values.push(item.depth);
    byMonth.set(key, values);
  }
  const monthlyHistory = [...byMonth.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, values]) => ({
      date,
      depth: values.reduce((sum, v) => sum + v, 0) / values.length,
      samples: values.length,
    }));
  if (monthlyHistory.length < 24)
    throw new Error(
      `Observed mode requires at least 24 distinct months; found ${monthlyHistory.length}.`,
    );
  const values = monthlyHistory.map((v) => v.depth);
  const monthIndexes = monthlyHistory.map((v) => {
    const [y, m] = v.date.split("-").map(Number);
    return y! * 12 + m! - 1;
  });
  const missingMonths =
    monthIndexes[monthIndexes.length - 1]! - monthIndexes[0]! + 1 - monthIndexes.length;
  const holdout = Math.min(6, Math.max(3, Math.floor(values.length * 0.2)));
  const train = values.slice(0, -holdout);
  const evaluationModel = fitLinear(train, monthIndexes.slice(0, -holdout));
  const errors = values
    .slice(-holdout)
    .map((actual, i) => actual - evaluationModel.predict(monthIndexes[train.length + i]!));
  const mae = errors.reduce((sum, e) => sum + Math.abs(e), 0) / errors.length;
  const rmse = Math.sqrt(errors.reduce((sum, e) => sum + e * e, 0) / errors.length);
  const model = fitLinear(values, monthIndexes);
  const residuals = values.map((v, i) => v - model.predict(monthIndexes[i]!));
  const residualSd = Math.sqrt(
    residuals.reduce((sum, e) => sum + e * e, 0) / Math.max(1, residuals.length - 2),
  );
  const lastDate = monthlyHistory[monthlyHistory.length - 1]!.date;
  const lastMonthIndex = monthIndexes[monthIndexes.length - 1]!;
  let forecastDate = lastDate;
  const points = Array.from({ length: horizonMonths }, (_, i) => {
    forecastDate = nextMonth(forecastDate);
    const mean = Math.max(0, model.predict(lastMonthIndex + i + 1));
    const sd = residualSd * Math.sqrt(i + 1);
    const half = 1.645 * sd;
    return {
      date: forecastDate,
      mean,
      band: [Math.max(0, mean - half), mean + half] as [number, number],
      sd,
    };
  });
  return {
    monthlyHistory,
    points,
    mae,
    rmse,
    trainingMonths: train.length,
    observedMonths: values.length,
    residualSd,
    missingMonths,
  };
}
