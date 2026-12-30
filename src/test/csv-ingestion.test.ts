import { describe, expect, it } from "vitest";
import { parseCsv, validateCsvColumns } from "@/lib/aquifer/csv-ingestion";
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
