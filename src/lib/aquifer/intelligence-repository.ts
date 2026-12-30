import { fetchRestrictedRowsServer, persistForecastRunServer } from "./persist-forecast.server";
import { provenanceColumns } from "./provenance";
import { insertRows, requireAccessToken } from "./source-pipeline";
import type { ForecastPoint, ModelId, Evaluation } from "./models";
import type { RiskAssessment } from "./risk";

export interface ForecastRunInput {
  regionId: string;
  modelId: ModelId;
  modelVersion: string;
  /** Not stored: persist_forecast_run_atomic leaves timestamps to the database. */
  issueDate?: string;
  horizonMonths: number;
  rainFactor?: number;
  draftFactor?: number;
  points: ForecastPoint[];
  provenance: "synthetic" | "observed" | "derived";
}

/** Saves a run and its points in one server-side transaction. */
export async function persistForecastRun(input: ForecastRunInput): Promise<string> {
  if (
    !input.regionId ||
    !input.points.length ||
    !Number.isInteger(input.horizonMonths) ||
    input.horizonMonths < 1
  ) {
    throw new Error("A region, forecast points and positive forecast horizon are required.");
  }
  const accessToken = await requireAccessToken();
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
      points: input.points.map((p) => ({
        forecast_date: `${p.date}-01`,
        predicted_depth: p.mean,
        lower_bound: p.band[0],
        upper_bound: p.band[1],
        standard_deviation: p.sd,
      })),
    },
  });
}

async function fetchHistory(
  table: "forecast_runs" | "model_evaluations" | "stress_assessments",
  regionId: string,
  orderColumn: string,
  limit: number,
) {
  const accessToken = await requireAccessToken();
  return fetchRestrictedRowsServer({
    data: {
      accessToken,
      table,
      filterColumn: "region_id",
      filterValue: regionId,
      orderColumn,
      limit,
      ...(table === "forecast_runs" ? { includeForecastPoints: true } : {}),
    },
  });
}

export async function fetchForecastRuns(regionId: string, limit = 20) {
  return fetchHistory("forecast_runs", regionId, "created_at", limit);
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
  return insertRows("model_evaluations", [
    {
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
      ...provenanceColumns({ provenance: args.dataOrigin }),
      metadata: {
        ...(args.metadata ?? {}),
        interval_quantile: 0.9,
        calibration_half_width: args.evaluation.q,
      },
    },
  ]);
}

export async function persistStressAssessment(args: {
  regionId: string;
  assessment: RiskAssessment;
  assessedAt?: string;
  provenance: "synthetic" | "observed" | "derived";
  metadata?: Record<string, unknown>;
}) {
  return insertRows("stress_assessments", [
    {
      region_id: args.regionId,
      assessment_date: (args.assessedAt ?? new Date().toISOString()).slice(0, 10),
      stress_score: args.assessment.score,
      stress_category: args.assessment.level,
      contributing_indicators: args.assessment.components,
      ...provenanceColumns({ provenance: args.provenance }),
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
    },
  ]);
}

export async function fetchModelEvaluations(regionId: string, limit = 50) {
  return fetchHistory("model_evaluations", regionId, "evaluated_at", limit);
}

export async function fetchStressAssessments(regionId: string, limit = 50) {
  return fetchHistory("stress_assessments", regionId, "assessment_date", limit);
}
