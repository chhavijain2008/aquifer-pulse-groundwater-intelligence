export type DataProvenance = "synthetic" | "observed" | "derived";

export interface ProvenanceMetadata {
  provenance: DataProvenance;
  sourceAgency?: string;
  sourceName?: string;
  sourceUrl?: string;
  sourceFile?: string;
  sourceRecordId?: string;
  processingStatus?: "raw" | "cleaned" | "reconstructed" | "modelled";
  qualityFlag?: string;
  notes?: string;
}

export const PROVENANCE_LABEL: Record<DataProvenance, string> = {
  synthetic: "Synthetic demo data",
  observed: "Observed source data",
  derived: "Derived / model output",
};

export function validateProvenance(value: ProvenanceMetadata): void {
  if (!["synthetic", "observed", "derived"].includes(value.provenance)) {
    throw new Error("Invalid data provenance.");
  }

  if (value.provenance === "observed" && !value.sourceAgency?.trim()) {
    throw new Error("Observed records require a source agency.");
  }
}

export function provenanceColumns(value: ProvenanceMetadata) {
  validateProvenance(value);

  return {
    data_origin: value.provenance,
    source_agency:
      value.provenance === "synthetic"
        ? "Aquifer Pulse synthetic simulator"
        : (value.sourceAgency ?? null),
    quality_flag: value.qualityFlag ?? null,
  };
}
