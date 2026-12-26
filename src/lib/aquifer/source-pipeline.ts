import { supabase } from "@/lib/supabase";
import { validateProvenance, type ProvenanceMetadata } from "./provenance";

type Json = Record<string, unknown>;
export interface MonitoringWellInput {
  id?: string;
  well_code: string;
  region_id: string;
  latitude: number;
  longitude: number;
  aquifer?: string | null;
  metadata?: Json;
  provenance: ProvenanceMetadata;
}
export interface GroundwaterObservationInput {
  well_id: string;
  observation_date: string;
  groundwater_depth_m: number;
  parameters?: Json;
  provenance: ProvenanceMetadata;
}
export interface ClimateObservationInput {
  region_id: string;
  observation_date: string;
  rainfall_mm?: number | null;
  temperature_c?: number | null;
  parameters?: Json;
  provenance: ProvenanceMetadata;
}
export interface ResourceAssessmentInput {
  region_id: string;
  assessment_year: number;
  annual_recharge_mcm?: number | null;
  annual_extraction_mcm?: number | null;
  annual_extractable_resource_mcm?: number | null;
  extraction_stage_percent?: number | null;
  extraction_category?: string | null;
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
const provenanceFields = (p: ProvenanceMetadata) => {
  validateProvenance(p);
  return {
    data_origin: p.provenance,
    source_agency: p.sourceAgency ?? null,
    source_name: p.sourceName ?? null,
    source_url: p.sourceUrl ?? null,
    source_file: p.sourceFile ?? null,
    source_record_id: p.sourceRecordId ?? null,
    processing_status:
      p.processingStatus ??
      (p.provenance === "observed" ? "raw" : p.provenance === "derived" ? "modelled" : "raw"),
    quality_flag: p.qualityFlag ?? null,
    provenance_notes: p.notes ?? null,
  };
};

async function insertRows(table: string, rows: Json[]) {
  if (!rows.length) return [];
  const { data, error } = await supabase.from(table).insert(rows).select();
  if (error) throw new Error(`Could not ingest ${table}: ${error.message}`);
  return data ?? [];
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
      aquifer: w.aquifer ?? null,
      metadata: w.metadata ?? {},
      ...provenanceFields(w.provenance),
    };
  });
  return insertRows("monitoring_wells", rows);
}

export async function ingestGroundwaterObservations(input: GroundwaterObservationInput[]) {
  const rows = input.map((o) => {
    date(o.observation_date);
    finite(o.groundwater_depth_m, "Groundwater depth", 0);
    if (!o.well_id.trim()) throw new Error("A monitoring well reference is required.");
    return {
      well_id: o.well_id,
      observation_date: o.observation_date,
      groundwater_depth_m: o.groundwater_depth_m,
      parameters: o.parameters ?? {},
      ...provenanceFields(o.provenance),
    };
  });
  return insertRows("groundwater_observations", rows);
}

export async function ingestClimateObservations(input: ClimateObservationInput[]) {
  const rows = input.map((o) => {
    date(o.observation_date);
    if (!o.region_id.trim()) throw new Error("A region reference is required.");
    if (o.rainfall_mm != null) finite(o.rainfall_mm, "Rainfall", 0);
    if (o.temperature_c != null) finite(o.temperature_c, "Temperature");
    if (
      o.rainfall_mm == null &&
      o.temperature_c == null &&
      !Object.keys(o.parameters ?? {}).length
    ) {
      throw new Error("At least one climate parameter is required.");
    }
    return {
      region_id: o.region_id,
      observation_date: o.observation_date,
      rainfall_mm: o.rainfall_mm ?? null,
      temperature_c: o.temperature_c ?? null,
      parameters: o.parameters ?? {},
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
    for (const [key, value] of Object.entries({
      annual_recharge_mcm: a.annual_recharge_mcm,
      annual_extraction_mcm: a.annual_extraction_mcm,
      annual_extractable_resource_mcm: a.annual_extractable_resource_mcm,
      extraction_stage_percent: a.extraction_stage_percent,
    }))
      if (value != null) finite(value, key, 0);
    return {
      region_id: a.region_id,
      assessment_year: a.assessment_year,
      annual_recharge_mcm: a.annual_recharge_mcm ?? null,
      annual_extraction_mcm: a.annual_extraction_mcm ?? null,
      annual_extractable_resource_mcm: a.annual_extractable_resource_mcm ?? null,
      extraction_stage_percent: a.extraction_stage_percent ?? null,
      extraction_category: a.extraction_category ?? null,
      metadata: a.metadata ?? {},
      ...provenanceFields(a.provenance),
    };
  });
  return insertRows("resource_assessments", rows);
}

export async function fetchWells(regionId?: string) {
  let query = supabase.from("monitoring_wells").select("*").order("well_code");
  if (regionId) query = query.eq("region_id", regionId);
  const { data, error } = await query;
  if (error) throw new Error(`Failed to fetch monitoring wells: ${error.message}`);
  return data ?? [];
}
export async function fetchGroundwaterObservations(wellId: string) {
  const { data, error } = await supabase
    .from("groundwater_observations")
    .select("*")
    .eq("well_id", wellId)
    .order("observation_date", { ascending: true });
  if (error) throw new Error(`Failed to fetch groundwater history: ${error.message}`);
  return data ?? [];
}
export async function fetchClimateObservations(regionId: string) {
  const { data, error } = await supabase
    .from("climate_observations")
    .select("*")
    .eq("region_id", regionId)
    .order("observation_date", { ascending: true });
  if (error) throw new Error(`Failed to fetch climate history: ${error.message}`);
  return data ?? [];
}
export async function fetchResourceAssessments(regionId: string) {
  const { data, error } = await supabase
    .from("resource_assessments")
    .select("*")
    .eq("region_id", regionId)
    .order("assessment_year", { ascending: false });
  if (error) throw new Error(`Failed to fetch resource assessments: ${error.message}`);
  return data ?? [];
}
