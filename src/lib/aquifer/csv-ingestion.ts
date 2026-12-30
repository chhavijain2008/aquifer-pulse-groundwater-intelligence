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

export interface CsvRowIssue { row: number; message: string }

/** Row-level preflight used by the upload preview; no database writes occur here. */
export function validateCsvRows(kind: CsvImportKind, csv: CsvPreview): CsvRowIssue[] {
  validateCsvColumns(kind, csv.headers);
  const issues: CsvRowIssue[] = [];
  const requiredText = kind === "monitoring_wells" ? ["well_code", "region_id"]
    : kind === "groundwater_observations" ? ["well_id"] : ["region_id"];
  csv.rows.forEach((row, index) => {
    const line = index + 2;
    for (const field of requiredText) if (!row[field]?.trim()) issues.push({ row: line, message: `${field} is required.` });
    const numericFields: string[] = kind === "monitoring_wells" ? ["latitude", "longitude"]
      : kind === "groundwater_observations" ? ["depth_m_bgl"]
      : kind === "resource_assessments" ? ["assessment_year"]
      : ["rainfall_mm", "temperature_avg_c", "temperature_min_c", "temperature_max_c", "humidity_pct"];
    for (const field of numericFields) {
      const value = row[field] ?? "";
      const required = kind === "monitoring_wells" || kind === "groundwater_observations" || kind === "resource_assessments";
      if (!value.trim() && !required) continue;
      const n = Number(value);
      if (!value.trim() || !Number.isFinite(n)) issues.push({ row: line, message: `${field} must be numeric.` });
      else if ((field === "depth_m_bgl" || field === "rainfall_mm" || field === "humidity_pct" || field.endsWith("_mcm")) && n < 0) issues.push({ row: line, message: `${field} cannot be negative.` });
      else if (field === "latitude" && (n < -90 || n > 90)) issues.push({ row: line, message: "latitude must be between -90 and 90." });
      else if (field === "longitude" && (n < -180 || n > 180)) issues.push({ row: line, message: "longitude must be between -180 and 180." });
      else if (field === "humidity_pct" && n > 100) issues.push({ row: line, message: "humidity_pct must be between 0 and 100." });
      else if (field === "assessment_year" && (!Number.isInteger(n) || n < 1900)) issues.push({ row: line, message: "assessment_year must be an integer of at least 1900." });
    }
    if (["groundwater_observations", "climate_observations"].includes(kind)) {
      const value = row["observation_date"] ?? "";
      const valid = /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
      if (!valid) issues.push({ row: line, message: "observation_date must be a real date in YYYY-MM-DD format." });
    }
    if (kind === "climate_observations" && !["rainfall_mm", "temperature_avg_c", "temperature_min_c", "temperature_max_c", "humidity_pct"].some((f) => row[f]?.trim())) issues.push({ row: line, message: "At least one climate value is required." });
    if (kind === "climate_observations") {
      const min = row["temperature_min_c"]?.trim();
      const max = row["temperature_max_c"]?.trim();
      if (min && max && Number(min) > Number(max)) issues.push({ row: line, message: "temperature_min_c cannot exceed temperature_max_c." });
    }
    if (kind === "resource_assessments") {
      const pct = row["extraction_stage_pct"]?.trim();
      if (pct && (Number(pct) < 0 || Number(pct) > 100)) issues.push({ row: line, message: "extraction_stage_pct must be between 0 and 100." });
    }
  });
  // Detect duplicate natural keys inside a file before any database write.
  const seen = new Map<string, number>();
  csv.rows.forEach((row, index) => {
    const key = kind === "monitoring_wells" ? `${row["region_id"]}:${row["well_code"]}`.toLowerCase()
  : kind === "groundwater_observations" ? `${row["well_id"]}:${row["observation_date"]}`.toLowerCase()
  : kind === "climate_observations" ? `${row["region_id"]}:${row["observation_date"]}`.toLowerCase()
  : `${row["region_id"]}:${row["assessment_year"]}:${row["assessment_unit"] ?? ""}`.toLowerCase();
    const previous = seen.get(key);
    if (previous !== undefined) issues.push({ row: index + 2, message: `Duplicate record key; first appears on row ${previous}.` });
    else seen.set(key, index + 2);
  });
  return issues;
}

/** Validates the complete file before invoking insert-only ingestion functions. */
export async function importCsv(kind: CsvImportKind, text: string, provenance: ProvenanceMetadata) {
  const csv = parseCsv(text);
  const issues = validateCsvRows(kind, csv);
  if (issues.length) {
    const preview = issues.slice(0, 12).map((issue) => `row ${issue.row}: ${issue.message}`).join("; ");
    throw new Error(`CSV validation failed (${issues.length} issue(s)): ${preview}${issues.length > 12 ? "; additional issues omitted" : ""}`);
  }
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
