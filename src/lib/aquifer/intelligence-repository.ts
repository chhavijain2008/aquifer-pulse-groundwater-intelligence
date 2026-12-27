import { supabase } from "@/lib/supabase";
import type { ForecastPoint, ModelId, Evaluation } from "./models";
import type { RiskAssessment } from "./risk";

export interface ForecastRunInput {
  regionId: string;
  modelId: ModelId;
  modelVersion: string;
  issueDate: string;
  horizonMonths: number;
  points: ForecastPoint[];
  provenance: "synthetic" | "observed" | "derived";
  metadata?: Record<string, unknown>;
}

export async function persistForecastRun(input: ForecastRunInput): Promise<string> {
  if (
    !input.regionId ||
    !input.points.length ||
    !Number.isInteger(input.horizonMonths) ||
    input.horizonMonths < 1
  ) {
    throw new Error("A region, forecast points and positive forecast horizon are required.");
  }
  const { data: run, error } = await supabase
    .from("forecast_runs")
    .insert({
      region_id: input.regionId,
      model_id: input.modelId,
      model_version: input.modelVersion,
      generated_at: input.issueDate,
      forecast_horizon: input.horizonMonths,
      data_origin: input.provenance,
      metadata: input.metadata ?? {},
    })
    .select("id")
    .single();
  if (error) throw new Error(`Could not save forecast run: ${error.message}`);
  const runId = String(run.id);
  const rows = input.points.map((p, index) => ({
    forecast_run_id: runId,
    target_timestamp: `${p.date}-01`,
    horizon_step: index + 1,
    prediction: p.mean,
    lower_bound: p.band[0],
    upper_bound: p.band[1],
    data_origin: input.provenance,
    metadata: { standard_deviation: p.sd, provenance: input.provenance },
  }));
  const { error: pointsError } = await supabase.from("forecast_points").insert(rows);
  if (pointsError)
    throw new Error(
      `Forecast run ${runId} was created but its points failed: ${pointsError.message}`,
    );
  return runId;
}

export async function fetchForecastRuns(regionId: string, limit = 20) {
  const { data, error } = await supabase
    .from("forecast_runs")
    .select("*, forecast_points(*)")
    .eq("region_id", regionId)
    .order("generated_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Could not retrieve forecast history: ${error.message}`);
  return data ?? [];
}

export async function persistModelEvaluation(args: {
  regionId: string;
  modelId: ModelId;
  modelVersion: string;
  evaluation: Evaluation;
  evaluatedAt?: string;
  dataOrigin: "synthetic" | "observed" | "derived";
  metadata?: Record<string, unknown>;
}) {
  const m = args.evaluation.metrics;
  const { data, error } = await supabase
    .from("model_evaluations")
    .insert({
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
      training_samples: args.evaluation.nTrain,
      data_origin: args.dataOrigin,
      metadata: {
        ...(args.metadata ?? {}),
        interval_quantile: 0.9,
        calibration_half_width: args.evaluation.q,
      },
    })
    .select()
    .single();
  if (error) throw new Error(`Could not save model evaluation: ${error.message}`);
  return data;
}

export async function persistStressAssessment(args: {
  regionId: string;
  assessment: RiskAssessment;
  assessedAt?: string;
  provenance: "synthetic" | "observed" | "derived";
  metadata?: Record<string, unknown>;
}) {
  const { data, error } = await supabase
    .from("stress_assessments")
    .insert({
      region_id: args.regionId,
      assessment_date: (args.assessedAt ?? new Date().toISOString()).slice(0, 10),
      stress_score: args.assessment.score,
      stress_category: args.assessment.level,
      contributing_indicators: args.assessment.components,
      data_origin: args.provenance,
      metadata: {
        probability: args.assessment.probability,
        current_depth_m: args.assessment.currentDepth,
        forecast_peak_depth_m: args.assessment.peakDepth,
        critical_depth_m: args.assessment.criticalDepth,
        trend_m_per_year: args.assessment.trendPerYear,
        rainfall_anomaly: args.assessment.rainAnomaly,
        methodology: "existing-project-composite-v1",
        ...(args.metadata ?? {}),
      },
    })
    .select()
    .single();
  if (error) throw new Error(`Could not save stress assessment: ${error.message}`);
  return data;
}

export async function fetchModelEvaluations(regionId: string, limit = 50) {
  const { data, error } = await supabase
    .from("model_evaluations")
    .select("*")
    .eq("region_id", regionId)
    .order("evaluated_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Could not retrieve model evaluations: ${error.message}`);
  return data ?? [];
}

export async function fetchStressAssessments(regionId: string, limit = 50) {
  const { data, error } = await supabase
    .from("stress_assessments")
    .select("*")
    .eq("region_id", regionId)
    .order("assessment_date", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Could not retrieve stress assessments: ${error.message}`);
  return data ?? [];
}
