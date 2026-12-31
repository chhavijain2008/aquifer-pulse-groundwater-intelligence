import { fetchRestrictedRowsServer, persistIntelligenceServer } from "./persist-forecast.server";
import { provenanceColumns } from "./provenance";
import { requireAccessToken } from "./source-pipeline";
import type { ForecastPoint, ModelId, Evaluation } from "./models";
import type { RiskAssessment } from "./risk";

export interface IntelligenceInput {
  regionId: string;
  modelId: ModelId;
  modelVersion: string;
  horizonMonths: number;
  rainFactor?: number;
  draftFactor?: number;
  points: ForecastPoint[];
  evaluation: Evaluation;
  assessment: RiskAssessment;
  provenance: "synthetic" | "observed" | "derived";
}

/** Saves everything together: if any part fails, nothing is stored and a retry is safe. */
export async function persistIntelligence(input: IntelligenceInput): Promise<string> {
  if (
    !input.regionId ||
    !input.points.length ||
    !Number.isInteger(input.horizonMonths) ||
    input.horizonMonths < 1
  ) {
    throw new Error("A region, forecast points and positive forecast horizon are required.");
  }
  const accessToken = await requireAccessToken();
  const m = input.evaluation.metrics;
  const a = input.assessment;
  const { source_agency, quality_flag } = provenanceColumns({ provenance: input.provenance });
  const now = new Date().toISOString();
  return persistIntelligenceServer({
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
      evaluation: {
        evaluated_at: now,
        mae: m.mae,
        rmse: m.rmse,
        coverage: m.coverage,
        recursive_mae: m.recMae,
        recursive_rmse: m.recRmse,
        recursive_coverage: m.recCoverage,
        training_samples: input.evaluation.nTrain,
        source_agency,
        quality_flag,
        metadata: { interval_quantile: 0.9, calibration_half_width: input.evaluation.q },
      },
      stress: {
        assessment_date: now.slice(0, 10),
        stress_score: a.score,
        stress_category: a.level,
        contributing_indicators: JSON.parse(JSON.stringify(a.components)),
        source_agency,
        quality_flag,
        metadata: {
          probability: a.probability,
          current_depth_m: a.currentDepth,
          forecast_peak_depth_m: a.peakDepth,
          critical_depth_m: a.criticalDepth,
          trend_m_per_year: a.trendPerYear,
          rainfall_anomaly: a.rainAnomaly,
          methodology: "existing-project-composite-v1",
        },
      },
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

export async function fetchModelEvaluations(regionId: string, limit = 50) {
  return fetchHistory("model_evaluations", regionId, "evaluated_at", limit);
}

export async function fetchStressAssessments(regionId: string, limit = 50) {
  return fetchHistory("stress_assessments", regionId, "assessment_date", limit);
}
