import { supabase } from "@/lib/supabase";
import { fetchRestrictedRowsServer, insertIngestionRowsServer } from "./persist-forecast.server";
import { provenanceColumns, type ProvenanceMetadata } from "./provenance";

type Json = Record<string, unknown>;
export interface MonitoringWellInput {
  id?: string;
  well_code: string;
  region_id: string;
  latitude: number;
  longitude: number;
  well_name?: string | null;
  aquifer?: string | null;
  metadata?: Json;
  provenance: ProvenanceMetadata;
}
export interface GroundwaterObservationInput {
  well_id: string;
  observation_date: string;
  depth_m_bgl: number;
  measurement_method?: string | null;
  parameters?: Json;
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
  parameters?: Json;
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
  metadata?: Json;
  provenance: ProvenanceMetadata;
}

const finite = (v: number, label: string, min = -Infinity) => {
  if (!Number.isFinite(v) || v < min)
    throw new Error(`${label} must be a valid number${Number.isFinite(min) ? ` ≥ ${min}` : ""}.`);
};
const date = (v: string) => {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(v) ||
    Number.isNaN(Date.parse(`${v}T00:00:00Z`)) ||
    new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) !== v
  ) {
    throw new Error("Dates must use YYYY-MM-DD format.");
  }
};
// Optional provenance columns (added by migration 202612260001) are sent only when supplied.
const provenanceFields = (p: ProvenanceMetadata) => ({
  ...provenanceColumns(p),
  ...(p.sourceName ? { source_name: p.sourceName } : {}),
  ...(p.sourceUrl ? { source_url: p.sourceUrl } : {}),
  ...(p.sourceFile ? { source_file: p.sourceFile } : {}),
  ...(p.sourceRecordId ? { source_record_id: p.sourceRecordId } : {}),
  ...(p.processingStatus ? { processing_status: p.processingStatus } : {}),
  ...(p.notes ? { provenance_notes: p.notes } : {}),
});

/** Restricted tables are closed to browser roles, so reads and writes go through the server. */
export async function requireAccessToken(): Promise<string> {
  const { data, error } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (error || !token) throw new Error("Sign in to access groundwater data.");
  return token;
}

type IngestionTable = Parameters<typeof insertIngestionRowsServer>[0]["data"]["table"];

export async function insertRows(table: IngestionTable, rows: Json[]) {
  if (!rows.length) return { inserted: 0 };
  const accessToken = await requireAccessToken();
  return insertIngestionRowsServer({ data: { accessToken, table, rows } });
}

/** Validates and inserts wells. Existing records are not overwritten. */
export async function ingestMonitoringWells(input: MonitoringWellInput[]) {
  const seen = new Set<string>();
  const rows = input.map((w) => {
    const key = `${w.region_id}:${w.well_code.trim().toLowerCase()}`;
    if (seen.has(key)) throw new Error(`Duplicate well code in batch: ${w.well_code}`);
    seen.add(key);
    if (!w.well_code.trim() || !w.region_id.trim())
      throw new Error("Well code and region are required.");
    finite(w.latitude, "Latitude", -90);
    finite(w.longitude, "Longitude", -180);
    if (w.latitude > 90 || w.longitude > 180)
      throw new Error("Well coordinates are outside valid bounds.");
    return {
      ...(w.id ? { id: w.id } : {}),
      well_code: w.well_code.trim(),
      region_id: w.region_id,
      latitude: w.latitude,
      longitude: w.longitude,
      ...(w.well_name ? { well_name: w.well_name } : {}),
      ...(w.aquifer ? { aquifer: w.aquifer } : {}),
      ...(w.metadata ? { metadata: w.metadata } : {}),
      ...provenanceFields(w.provenance),
    };
  });
  return insertRows("monitoring_wells", rows);
}

export async function ingestGroundwaterObservations(input: GroundwaterObservationInput[]) {
  const rows = input.map((o) => {
    date(o.observation_date);
    finite(o.depth_m_bgl, "Groundwater depth", 0);
    if (!o.well_id.trim()) throw new Error("A monitoring well reference is required.");
    return {
      well_id: o.well_id,
      observation_date: o.observation_date,
      depth_m_bgl: o.depth_m_bgl,
      ...(o.measurement_method ? { measurement_method: o.measurement_method } : {}),
      ...(o.parameters ? { parameters: o.parameters } : {}),
      ...provenanceFields(o.provenance),
    };
  });
  return insertRows("groundwater_observations", rows);
}

export async function ingestClimateObservations(input: ClimateObservationInput[]) {
  const rows = input.map((o) => {
    date(o.observation_date);
    if (!o.region_id.trim()) throw new Error("A region reference is required.");
    const values = {
      rainfall_mm: o.rainfall_mm ?? null,
      temperature_avg_c: o.temperature_avg_c ?? null,
      temperature_min_c: o.temperature_min_c ?? null,
      temperature_max_c: o.temperature_max_c ?? null,
      humidity_pct: o.humidity_pct ?? null,
    };
    for (const [key, value] of Object.entries(values))
      if (value != null) finite(value, key, key.startsWith("temperature") ? -Infinity : 0);
    if (values.humidity_pct != null && values.humidity_pct > 100)
      throw new Error("humidity_pct must be between 0 and 100.");
    if (
      values.temperature_min_c != null &&
      values.temperature_max_c != null &&
      values.temperature_min_c > values.temperature_max_c
    )
      throw new Error("temperature_min_c cannot exceed temperature_max_c.");
    if (Object.values(values).every((v) => v == null) && !Object.keys(o.parameters ?? {}).length) {
      throw new Error("At least one climate parameter is required.");
    }
    return {
      region_id: o.region_id,
      observation_date: o.observation_date,
      ...values,
      ...(o.parameters ? { parameters: o.parameters } : {}),
      ...provenanceFields(o.provenance),
    };
  });
  return insertRows("climate_observations", rows);
}

export async function ingestResourceAssessments(input: ResourceAssessmentInput[]) {
  const rows = input.map((a) => {
    if (!a.region_id.trim() || !Number.isInteger(a.assessment_year) || a.assessment_year < 1900) {
      throw new Error("A valid region and assessment year are required.");
    }
    const values = {
      annual_extractable_resource_mcm: a.annual_extractable_resource_mcm ?? null,
      total_extraction_mcm: a.total_extraction_mcm ?? null,
      extraction_stage_pct: a.extraction_stage_pct ?? null,
    };
    for (const [key, value] of Object.entries(values)) if (value != null) finite(value, key, 0);
    return {
      region_id: a.region_id,
      ...(a.assessment_unit ? { assessment_unit: a.assessment_unit } : {}),
      assessment_year: a.assessment_year,
      ...values,
      ...(a.official_category ? { official_category: a.official_category } : {}),
      ...(a.metadata ? { metadata: a.metadata } : {}),
      ...provenanceFields(a.provenance),
    };
  });
  return insertRows("resource_assessments", rows);
}

type ReadRequest = Omit<
  Parameters<typeof fetchRestrictedRowsServer>[0]["data"],
  "accessToken" | "limit" | "offset"
>;

/** The server caps each response, so page until it returns nothing more. */
async function fetchAllRows(request: ReadRequest) {
  const accessToken = await requireAccessToken();
  const rows: Awaited<ReturnType<typeof fetchRestrictedRowsServer>> = [];
  for (;;) {
    const page = await fetchRestrictedRowsServer({
      data: { ...request, accessToken, limit: 500, offset: rows.length },
    });
    if (!page.length) return rows;
    rows.push(...page);
  }
}

export async function fetchWells(regionId?: string) {
  return fetchAllRows({
    table: "monitoring_wells",
    ...(regionId ? { filterColumn: "region_id", filterValue: regionId } : {}),
    orderColumn: "well_code",
    ascending: true,
  });
}
export async function fetchGroundwaterObservations(wellId: string) {
  return fetchAllRows({
    table: "groundwater_observations",
    filterColumn: "well_id",
    filterValue: wellId,
    orderColumn: "observation_date",
    ascending: true,
  });
}
export async function fetchClimateObservations(regionId: string) {
  return fetchAllRows({
    table: "climate_observations",
    filterColumn: "region_id",
    filterValue: regionId,
    orderColumn: "observation_date",
    ascending: true,
  });
}
export async function fetchResourceAssessments(regionId: string) {
  return fetchAllRows({
    table: "resource_assessments",
    filterColumn: "region_id",
    filterValue: regionId,
    orderColumn: "assessment_year",
    ascending: false,
  });
}
