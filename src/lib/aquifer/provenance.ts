export type DataProvenance = "synthetic" | "observed" | "derived";
export interface ProvenanceMetadata {
  provenance: DataProvenance;
  sourceAgency?: string;
  qualityFlag?: string;
  /** Accepted for upstream compatibility but never persisted: not in the deployed schema. */
  sourceName?: string;
  sourceUrl?: string;
  sourceFile?: string;
  sourceRecordId?: string;
  processingStatus?: "raw" | "cleaned" | "reconstructed" | "modelled";
  notes?: string;
}
export const PROVENANCE_LABEL: Record<DataProvenance, string> = {
  synthetic: "Synthetic demo data",
  observed: "Observed source data",
  derived: "Derived / model output",
};
export function validateProvenance(value: ProvenanceMetadata): void {
  if (!value || !["synthetic", "observed", "derived"].includes(value.provenance))
    throw new Error("Invalid data provenance.");
  if (value.provenance === "observed" && !value.sourceAgency?.trim())
    throw new Error("Observed records require a source agency.");
  if (value.sourceAgency !== undefined && !value.sourceAgency.trim())
    throw new Error("Source agency cannot be blank.");
}
/** Strict allow-list for the actual deployed schema; unsupported provenance fields are dropped. */
export function provenanceColumns(value: ProvenanceMetadata) {
  validateProvenance(value);
  const source_agency =
    value.sourceAgency?.trim() ||
    (value.provenance === "synthetic" ? "Aquifer Pulse synthetic simulator" : "");
  if (!source_agency) throw new Error("A source agency is required for observed records.");
  return { data_origin: value.provenance, source_agency, quality_flag: value.qualityFlag ?? null };
}
