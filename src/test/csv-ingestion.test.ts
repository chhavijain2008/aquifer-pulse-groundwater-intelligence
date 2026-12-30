import { describe, expect, it } from "vitest";
import { parseCsv, validateCsvColumns, validateCsvRows } from "@/lib/aquifer/csv-ingestion";
import { provenanceColumns, validateProvenance } from "@/lib/aquifer/provenance";

describe("CSV ingestion adapters", () => {
  it("parses quoted commas, escaped quotes and CRLF", () => {
    const csv = parseCsv('well_code,well_name\r\nW-1,"North, ""Upper"" well"\r\n');
    expect(csv.rowCount).toBe(1);
    expect(csv.rows[0]?.["well_name"]).toBe('North, "Upper" well');
  });
  it("rejects malformed row widths and duplicate headers", () => {
    expect(() => parseCsv("a,b\n1\n")).toThrow(/expected 2/i);
    expect(() => parseCsv("a,a\n1,2\n")).toThrow(/duplicate/i);
  });
  it("reports row-level validation errors before an import is confirmed", () => {
    const csv = parseCsv("well_id,observation_date,depth_m_bgl\nw1,2025-02-30,-2\n");
    const issues = validateCsvRows("groundwater_observations", csv);
    expect(issues.some((issue) => /real date/i.test(issue.message))).toBe(true);
    expect(issues.some((issue) => /cannot be negative/i.test(issue.message))).toBe(true);
  });
  it("detects duplicate natural keys within every supported CSV kind", () => {
    const wells = parseCsv("well_code,region_id,latitude,longitude\nW1,R1,10,75\nw1,r1,11,76\n");
    expect(validateCsvRows("monitoring_wells", wells).some((issue) => /duplicate record key/i.test(issue.message))).toBe(true);
    const observations = parseCsv("well_id,observation_date,depth_m_bgl\nw1,2025-01-01,10\nw1,2025-01-01,11\n");
    expect(validateCsvRows("groundwater_observations", observations).some((issue) => /duplicate record key/i.test(issue.message))).toBe(true);
  });
  it("rejects invalid temperature ordering and extraction percentages", () => {
    const climate = parseCsv("region_id,observation_date,temperature_min_c,temperature_max_c\nR1,2025-01-01,30,20\n");
    expect(validateCsvRows("climate_observations", climate).some((issue) => /cannot exceed/i.test(issue.message))).toBe(true);
    const resource = parseCsv("region_id,assessment_year,extraction_stage_pct\nR1,2025,120\n");
    expect(validateCsvRows("resource_assessments", resource).some((issue) => /between 0 and 100/i.test(issue.message))).toBe(true);
  });
  it("validates schema-specific required columns", () => {
    expect(() =>
      validateCsvColumns("groundwater_observations", ["well_id", "observation_date"]),
    ).toThrow(/depth_m_bgl/i);
  });
});

describe("database provenance mapping", () => {
  it("maps only verified columns and supplies a truthful NOT NULL agency label", () => {
    expect(provenanceColumns({ provenance: "synthetic" })).toEqual({
      data_origin: "synthetic",
      source_agency: "Aquifer Pulse synthetic simulator",
      quality_flag: null,
    });
  });
  it("requires a real agency for observed data", () => {
    expect(() => validateProvenance({ provenance: "observed" })).toThrow(/source agency/i);
    expect(provenanceColumns({ provenance: "observed", sourceAgency: "CGWB" }).source_agency).toBe(
      "CGWB",
    );
  });
});
