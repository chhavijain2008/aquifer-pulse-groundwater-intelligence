import {
  ingestClimateObservations,
  ingestGroundwaterObservations,
  ingestMonitoringWells,
  ingestResourceAssessments,
  type ClimateObservationInput,
  type GroundwaterObservationInput,
  type MonitoringWellInput,
  type ResourceAssessmentInput,
} from "./source-pipeline";
import type { ProvenanceMetadata } from "./provenance";

export type CsvImportKind =
  "monitoring_wells" | "groundwater_observations" | "climate_observations" | "resource_assessments";
export interface CsvPreview {
  headers: string[];
  rows: Record<string, string>[];
  rowCount: number;
}

/** Small RFC-4180-style parser supporting quoted commas, escaped quotes and CRLF. */
export function parseCsv(input: string): CsvPreview {
  // Spreadsheet exports often start with a byte-order mark, which would break a quoted header.
  const text = input.replace(/^\uFEFF/, "");
  const matrix: string[][] = [];
  let row: string[] = [],
    cell = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell.length === 0) quoted = true;
    else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell.trim());
      cell = "";
      if (row.some((v) => v !== "")) matrix.push(row);
      row = [];
    } else cell += ch;
  }
  if (quoted) throw new Error("CSV contains an unterminated quoted field.");
  if (cell.length || row.length) {
    row.push(cell.trim());
    if (row.some((v) => v !== "")) matrix.push(row);
  }
  if (matrix.length < 2) throw new Error("CSV must contain a header and at least one data row.");
  const headers = matrix[0]!.map((h) => h.trim());
  if (headers.some((h) => !h)) throw new Error("CSV contains a blank column heading.");
  if (new Set(headers).size !== headers.length)
    throw new Error("CSV contains duplicate column headings.");
  const rows = matrix.slice(1).map((values, i) => {
    if (values.length !== headers.length)
      throw new Error(`CSV row ${i + 2} has ${values.length} fields; expected ${headers.length}.`);
    return Object.fromEntries(headers.map((h, j) => [h, values[j] ?? ""]));
  });
  return { headers, rows, rowCount: rows.length };
}

const requiredColumns: Record<CsvImportKind, string[]> = {
  monitoring_wells: ["well_code", "region_id", "latitude", "longitude"],
  groundwater_observations: ["well_id", "observation_date", "depth_m_bgl"],
  climate_observations: ["region_id", "observation_date"],
  resource_assessments: ["region_id", "assessment_year"],
};
const number = (v: string, label: string, row: number, optional = false): number | null => {
  if (v === "" && optional) return null;
  const n = Number(v);
  // Number("") is 0, which would silently store a blank cell as a real measurement.
  if (v.trim() === "" || !Number.isFinite(n))
    throw new Error(`Row ${row}: ${label} must be numeric.`);
  return n;
};

export function validateCsvColumns(kind: CsvImportKind, headers: string[]) {
  const missing = requiredColumns[kind].filter((h) => !headers.includes(h));
  if (missing.length) throw new Error(`Missing required CSV columns: ${missing.join(", ")}.`);
}

/** Validates the complete file before invoking insert-only ingestion functions. */
export async function importCsv(kind: CsvImportKind, text: string, provenance: ProvenanceMetadata) {
  const csv = parseCsv(text);
  validateCsvColumns(kind, csv.headers);
  const rows = csv.rows;
  switch (kind) {
    case "monitoring_wells":
      return ingestMonitoringWells(
        rows.map((r, i): MonitoringWellInput => ({
          well_code: r["well_code"]!,
          region_id: r["region_id"]!,
          latitude: number(r["latitude"]!, "latitude", i + 2)!,
          longitude: number(r["longitude"]!, "longitude", i + 2)!,
          well_name: r["well_name"] || null,
          aquifer: r["aquifer"] || null,
          provenance,
        })),
      );
    case "groundwater_observations":
      return ingestGroundwaterObservations(
        rows.map((r, i): GroundwaterObservationInput => ({
          well_id: r["well_id"]!,
          observation_date: r["observation_date"]!,
          depth_m_bgl: number(r["depth_m_bgl"]!, "depth_m_bgl", i + 2)!,
          measurement_method: r["measurement_method"] || null,
          provenance,
        })),
      );
    case "climate_observations":
      return ingestClimateObservations(
        rows.map((r, i): ClimateObservationInput => ({
          region_id: r["region_id"]!,
          observation_date: r["observation_date"]!,
          rainfall_mm: number(r["rainfall_mm"] ?? "", "rainfall_mm", i + 2, true),
          temperature_avg_c: number(r["temperature_avg_c"] ?? "", "temperature_avg_c", i + 2, true),
          temperature_min_c: number(r["temperature_min_c"] ?? "", "temperature_min_c", i + 2, true),
          temperature_max_c: number(r["temperature_max_c"] ?? "", "temperature_max_c", i + 2, true),
          humidity_pct: number(r["humidity_pct"] ?? "", "humidity_pct", i + 2, true),
          provenance,
        })),
      );
    case "resource_assessments":
      return ingestResourceAssessments(
        rows.map((r, i): ResourceAssessmentInput => ({
          region_id: r["region_id"]!,
          assessment_unit: r["assessment_unit"] || null,
          assessment_year: number(r["assessment_year"]!, "assessment_year", i + 2)!,
          annual_extractable_resource_mcm: number(
            r["annual_extractable_resource_mcm"] ?? "",
            "annual_extractable_resource_mcm",
            i + 2,
            true,
          ),
          total_extraction_mcm: number(
            r["total_extraction_mcm"] ?? "",
            "total_extraction_mcm",
            i + 2,
            true,
          ),
          extraction_stage_pct: number(
            r["extraction_stage_pct"] ?? "",
            "extraction_stage_pct",
            i + 2,
            true,
          ),
          official_category: r["official_category"] || null,
          provenance,
        })),
      );
  }
}
