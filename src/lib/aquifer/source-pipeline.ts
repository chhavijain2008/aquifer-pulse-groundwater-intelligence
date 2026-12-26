import { supabase } from "@/lib/supabase";
import { fetchRestrictedRowsServer, insertIngestionRowsServer } from "./persist-forecast.server";
import { provenanceColumns, type ProvenanceMetadata } from "./provenance";

type Row = Record<string, unknown>;
type ReadRow = Record<
  string,
  string | number | boolean | null | ReadRow[] | { [key: string]: string | number | boolean | null }
>;
export interface MonitoringWellInput {
  id?: string;
  well_code: string;
  well_name?: string | null;
  region_id: string;
  latitude: number;
  longitude: number;
  aquifer?: string | null;
  provenance: ProvenanceMetadata;
}
export interface GroundwaterObservationInput {
  well_id: string;
  observation_date: string;
  depth_m_bgl: number;
  measurement_method?: string | null;
  provenance: ProvenanceMetadata;
}
export interface ClimateObservationInput {
  region_id: string;
  observation_date: string;
  rainfall_mm?: number | null;
  temperature_avg_c?: number | null;
  temperature_min_c?: number | null;
  temperature_max_c?: number | null;
  humidity_pct?: number | null;
  quality_flag?: string | null;
  provenance: ProvenanceMetadata;
}
export interface ResourceAssessmentInput {
  region_id: string;
  assessment_unit?: string | null;
  assessment_year: number;
  annual_extractable_resource_mcm?: number | null;
  total_extraction_mcm?: number | null;
  extraction_stage_pct?: number | null;
  official_category?: string | null;
  provenance: ProvenanceMetadata;
}

const finite = (v: number, label: string, min = -Infinity, max = Infinity) => {
  if (!Number.isFinite(v) || v < min || v > max)
    throw new Error(
      `${label} must be a valid number${Number.isFinite(min) ? ` ≥ ${min}` : ""}${Number.isFinite(max) ? ` and ≤ ${max}` : ""}.`,
    );
};
const date = (v: string) => {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(v) ||
    Number.isNaN(Date.parse(`${v}T00:00:00Z`)) ||
    new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) !== v
  )
    throw new Error("Dates must use YYYY-MM-DD format.");
};
const provenanceFields = (p: ProvenanceMetadata) => provenanceColumns(p);
async function insertRows(
  table:
    | "monitoring_wells"
    | "groundwater_observations"
    | "climate_observations"
    | "resource_assessments",
  rows: Row[],
) {
  if (!rows.length) return [];
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw new Error(`Could not verify Supabase session: ${sessionError.message}`);
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) throw new Error("Sign in before importing source data.");
  const result = await insertIngestionRowsServer({ data: { accessToken, table, rows } });
  return { inserted: result.inserted };
}

/** Insert-only: this never updates or replaces an existing database record. */
export async function ingestMonitoringWells(input: MonitoringWellInput[]) {
  const seen = new Set<string>();
  const rows = input.map((w) => {
    const code = w.well_code.trim();
    const key = `${w.region_id}:${code.toLowerCase()}`;
    if (!code || !w.region_id.trim()) throw new Error("Well code and region are required.");
    if (seen.has(key)) throw new Error(`Duplicate well code in batch: ${code}`);
    seen.add(key);
    finite(w.latitude, "Latitude", -90, 90);
    finite(w.longitude, "Longitude", -180, 180);
    return {
      ...(w.id ? { id: w.id } : {}),
      well_code: code,
      well_name: w.well_name?.trim() || null,
      region_id: w.region_id,
      latitude: w.latitude,
      longitude: w.longitude,
      aquifer: w.aquifer ?? null,
      ...(({ quality_flag: _qualityFlag, ...supported }) => supported)(
        provenanceFields(w.provenance),
      ),
    };
  });
  return insertRows("monitoring_wells", rows);
}

export async function ingestGroundwaterObservations(input: GroundwaterObservationInput[]) {
  const seen = new Set<string>();
  const rows = input.map((o) => {
    date(o.observation_date);
    finite(o.depth_m_bgl, "Groundwater depth", 0);
    if (!o.well_id.trim()) throw new Error("A monitoring well reference is required.");
    const key = `${o.well_id}:${o.observation_date}`;
    if (seen.has(key)) throw new Error(`Duplicate groundwater observation in batch: ${key}`);
    seen.add(key);
    return {
      well_id: o.well_id,
      observation_date: o.observation_date,
      depth_m_bgl: o.depth_m_bgl,
      measurement_method: o.measurement_method ?? null,
      ...provenanceFields(o.provenance),
    };
  });
  return insertRows("groundwater_observations", rows);
}

export async function ingestClimateObservations(input: ClimateObservationInput[]) {
  const seen = new Set<string>();
  const rows = input.map((o) => {
    date(o.observation_date);
    if (!o.region_id.trim()) throw new Error("A region reference is required.");
    const key = `${o.region_id}:${o.observation_date}`;
    if (seen.has(key)) throw new Error(`Duplicate climate observation in batch: ${key}`);
    seen.add(key);
    if (o.rainfall_mm != null) finite(o.rainfall_mm, "Rainfall", 0);
    for (const [k, v] of Object.entries({
      temperature_avg_c: o.temperature_avg_c,
      temperature_min_c: o.temperature_min_c,
      temperature_max_c: o.temperature_max_c,
    }))
      if (v != null) finite(v, k);
    if (o.humidity_pct != null) finite(o.humidity_pct, "Humidity", 0, 100);
    if (
      [
        o.rainfall_mm,
        o.temperature_avg_c,
        o.temperature_min_c,
        o.temperature_max_c,
        o.humidity_pct,
      ].every((v) => v == null)
    )
      throw new Error("At least one climate measurement is required.");
    return {
      region_id: o.region_id,
      observation_date: o.observation_date,
      rainfall_mm: o.rainfall_mm ?? null,
      temperature_avg_c: o.temperature_avg_c ?? null,
      temperature_min_c: o.temperature_min_c ?? null,
      temperature_max_c: o.temperature_max_c ?? null,
      humidity_pct: o.humidity_pct ?? null,
      ...provenanceFields({
        ...o.provenance,
        ...((o.quality_flag ?? o.provenance.qualityFlag)
          ? { qualityFlag: o.quality_flag ?? o.provenance.qualityFlag }
          : {}),
      }),
    };
  });
  return insertRows("climate_observations", rows);
}

export async function ingestResourceAssessments(input: ResourceAssessmentInput[]) {
  const seen = new Set<string>();
  const rows = input.map((a) => {
    if (!a.region_id.trim() || !Number.isInteger(a.assessment_year) || a.assessment_year < 1900)
      throw new Error("A valid region and assessment year are required.");
    const key = `${a.region_id}:${a.assessment_unit ?? ""}:${a.assessment_year}`;
    if (seen.has(key)) throw new Error(`Duplicate resource assessment in batch: ${key}`);
    seen.add(key);
    for (const [k, v] of Object.entries({
      annual_extractable_resource_mcm: a.annual_extractable_resource_mcm,
      total_extraction_mcm: a.total_extraction_mcm,
      extraction_stage_pct: a.extraction_stage_pct,
    }))
      if (v != null) finite(v, k, 0);
    return {
      region_id: a.region_id,
      assessment_unit: a.assessment_unit ?? null,
      assessment_year: a.assessment_year,
      annual_extractable_resource_mcm: a.annual_extractable_resource_mcm ?? null,
      total_extraction_mcm: a.total_extraction_mcm ?? null,
      extraction_stage_pct: a.extraction_stage_pct ?? null,
      official_category: a.official_category ?? null,
      ...provenanceFields(a.provenance),
    };
  });
  return insertRows("resource_assessments", rows);
}

async function readRestrictedRows(
  table:
    | "monitoring_wells"
    | "groundwater_observations"
    | "climate_observations"
    | "resource_assessments",
  orderColumn: string,
  filterColumn?: string,
  filterValue?: string,
  ascending = true,
): Promise<ReadRow[]> {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw new Error(`Could not verify Supabase session: ${sessionError.message}`);
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) throw new Error("Sign in to view restricted groundwater records.");
  return (await fetchRestrictedRowsServer({
    data: {
      accessToken,
      table,
      orderColumn,
      ascending,
      ...(filterColumn && filterValue !== undefined ? { filterColumn, filterValue } : {}),
    },
  })) as unknown as ReadRow[];
}

export async function fetchWells(regionId?: string) {
  return readRestrictedRows(
    "monitoring_wells",
    "well_code",
    regionId ? "region_id" : undefined,
    regionId,
    true,
  );
}
export async function fetchGroundwaterObservations(wellId: string) {
  return readRestrictedRows(
    "groundwater_observations",
    "observation_date",
    "well_id",
    wellId,
    true,
  );
}
export async function fetchClimateObservations(regionId: string) {
  return readRestrictedRows(
    "climate_observations",
    "observation_date",
    "region_id",
    regionId,
    true,
  );
}
export async function fetchResourceAssessments(regionId: string) {
  return readRestrictedRows(
    "resource_assessments",
    "assessment_year",
    "region_id",
    regionId,
    false,
  );
}
