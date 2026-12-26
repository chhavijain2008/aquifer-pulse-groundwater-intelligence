import { describe, expect, it } from "vitest";
import { validateProvenance, type ProvenanceMetadata } from "@/lib/aquifer/provenance";

describe("data provenance", () => {
  it("accepts simulator-generated records without claiming a source", () => {
    expect(() => validateProvenance({ provenance: "synthetic" })).not.toThrow();
  });
  it("requires a source reference for observed records", () => {
    expect(() => validateProvenance({ provenance: "observed" })).toThrow(/source agency/i);
    const observed: ProvenanceMetadata = { provenance: "observed", sourceAgency: "CGWB" };
    expect(() => validateProvenance(observed)).not.toThrow();
  });
  it("accepts derived records", () => {
    expect(() =>
      validateProvenance({ provenance: "derived", processingStatus: "modelled" }),
    ).not.toThrow();
  });
});
