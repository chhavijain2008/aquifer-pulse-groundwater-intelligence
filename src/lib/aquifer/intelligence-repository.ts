import { supabase } from "@/lib/supabase";
import type { ForecastPoint, ModelId, Evaluation } from "./models";
import type { RiskAssessment } from "./risk";
import {
  fetchRestrictedRowsServer,
  insertIngestionRowsServer,
  persistForecastRunServer,
} from "./persist-forecast.server";

export interface ForecastRunInput {
  regionId: string;
  modelId: ModelId;
  modelVersion: string;
  issueDate?: string;
  horizonMonths: number;
  rainFactor?: number;
  draftFactor?: number;
  points: ForecastPoint[];
  provenance: "synthetic" | "observed" | "derived";
}

/** Calls a single PostgreSQL function so run + point inserts commit or roll back together. */
export async function persistForecastRun(input: ForecastRunInput): Promise<string> {
  if (
    !input.regionId ||
    !input.modelVersion?.trim() ||
    !input.points.length ||
    !Number.isInteger(input.horizonMonths) ||
    input.horizonMonths < 1 ||
    input.points.length > 120
  ) {
    throw new Error(
      "A region, model version, forecast points and positive forecast horizon are required.",
    );
  }
  if (!["synthetic", "observed", "derived"].includes(input.provenance))
    throw new Error("Invalid forecast data origin.");
  const dates = new Set<string>();
  const points = input.points.map((p) => {
    if (
      !/^\d{4}-\d{2}$/.test(p.date) ||
      ![p.mean, p.band[0], p.band[1], p.sd].every(Number.isFinite) ||
      p.sd < 0 ||
      p.band[0] > p.mean ||
      p.mean > p.band[1]
    ) {
      throw new Error(`Invalid forecast point for ${p.date}.`);
    }
    const forecast_date = `${p.date}-01`;
    if (dates.has(forecast_date)) throw new Error(`Duplicate forecast date: ${forecast_date}`);
    dates.add(forecast_date);
    return {
      forecast_date,
      predicted_depth: p.mean,
      lower_bound: p.band[0],
      upper_bound: p.band[1],
      standard_deviation: p.sd,
    };
  });
  if (points.length > input.horizonMonths)
    throw new Error("Forecast point count cannot exceed horizon_months.");
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw new Error(`Could not verify Supabase session: ${sessionError.message}`);
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) throw new Error("Sign in before saving forecast history.");
  return persistForecastRunServer({
    data: {
      accessToken,
      run: {
        region_id: input.regionId,
        model_id: input.modelId,
        horizon_months: input.horizonMonths,
        rain_factor: input.rainFactor ?? 1,
        draft_factor: input.draftFactor ?? 1,
        model_version: input.modelVersion,
        data_origin: input.provenance,
      },
      points,
    },
  });
}

async function readIntelligenceHistory(
  table: "forecast_runs" | "model_evaluations" | "stress_assessments",
  regionId: string,
  orderColumn: string,
  limit: number,
): Promise<Array<Record<string, string | number | boolean | null | unknown[]>>> {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw new Error(`Could not verify Supabase session: ${sessionError.message}`);
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) throw new Error("Sign in to view restricted intelligence history.");
  return (await fetchRestrictedRowsServer({
    data: {
      accessToken,
      table,
      filterColumn: "region_id",
      filterValue: regionId,
      orderColumn,
      ascending: false,
      limit,
      ...(table === "forecast_runs" ? { includeForecastPoints: true } : {}),
    },
  })) as Array<Record<string, string | number | boolean | null | unknown[]>>;
}
export async function fetchForecastRuns(regionId: string, limit = 20) {
  return readIntelligenceHistory("forecast_runs", regionId, "created_at", limit);
}

async function insertTrustedIntelligenceRow(
  table: "model_evaluations" | "stress_assessments",
  row: Record<string, unknown>,
) {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw new Error(`Could not verify Supabase session: ${sessionError.message}`);
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) throw new Error("Sign in before saving intelligence history.");
  return insertIngestionRowsServer({ data: { accessToken, table, rows: [row] } });
}

export async function persistModelEvaluation(args: {
  regionId: string;
  modelId: ModelId;
  modelVersion: string;
  evaluation: Evaluation;
  evaluatedAt?: string;
  dataOrigin: "synthetic" | "observed" | "derived";
}) {
  const m = args.evaluation.metrics;
  const row = {
    region_id: args.regionId,
    model_id: args.modelId,
    model_version: args.modelVersion,
    evaluated_at: args.evaluatedAt ?? new Date().toISOString(),
    mae: m.mae,
    rmse: m.rmse,
    coverage: m.coverage,
    recursive_mae: m.recMae,
    recursive_rmse: m.recRmse,
    recursive_coverage: m.recCoverage,
    calibration_quantile: args.evaluation.q,
    training_samples: args.evaluation.nTrain,
    data_origin: args.dataOrigin,
  };
  await insertTrustedIntelligenceRow("model_evaluations", row);
  return row;
}

export async function persistStressAssessment(args: {
  regionId: string;
  assessment: RiskAssessment;
  assessedAt?: string;
  provenance: "synthetic" | "observed" | "derived";
  modelVersion?: string;
}) {
  const row = {
    region_id: args.regionId,
    assessment_date: (args.assessedAt ?? new Date().toISOString()).slice(0, 10),
    stress_score: args.assessment.score,
    stress_level: args.assessment.level,
    extraction_stage_score: args.assessment.components.stage,
    decline_urgency_score: args.assessment.components.urgency,
    depth_buffer_score: args.assessment.components.buffer,
    rainfall_deficit_score: args.assessment.components.rain,
    current_depth: args.assessment.currentDepth,
    peak_depth: args.assessment.peakDepth,
    end_depth: args.assessment.endDepth,
    months_to_threshold: args.assessment.monthsToThreshold,
    trend_per_year: args.assessment.trendPerYear,
    rain_anomaly: args.assessment.rainAnomaly,
    model_version: args.modelVersion ?? "aquifer-pulse-composite-v1",
    data_origin: args.provenance,
  };
  await insertTrustedIntelligenceRow("stress_assessments", row);
  return row;
}

export async function fetchModelEvaluations(regionId: string, limit = 50) {
  return readIntelligenceHistory("model_evaluations", regionId, "evaluated_at", limit);
}
export async function fetchStressAssessments(regionId: string, limit = 50) {
  return readIntelligenceHistory("stress_assessments", regionId, "assessment_date", limit);
}
