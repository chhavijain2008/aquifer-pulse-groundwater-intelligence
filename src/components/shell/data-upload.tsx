// CSV import screen. Validation and authorisation happen again on the server.
import { useState, type ChangeEvent, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Section } from "@/components/shell/widgets";
import { useAuth } from "@/lib/auth/auth-context";
import { importCsv, parseCsv, validateCsvColumns } from "@/lib/aquifer/csv-ingestion";
import type { CsvImportKind } from "@/lib/aquifer/csv-ingestion";
import type { DataProvenance } from "@/lib/aquifer/provenance";
import { fetchRegions } from "@/lib/aquifer/regions-repository";
import { fetchWells } from "@/lib/aquifer/source-pipeline";

const KINDS: Record<CsvImportKind, { label: string; columns: string }> = {
  monitoring_wells: {
    label: "Monitoring wells",
    columns: "well_code, region_id, latitude, longitude (optional: well_name, aquifer)",
  },
  groundwater_observations: {
    label: "Groundwater observations",
    columns: "well_id, observation_date, depth_m_bgl (optional: measurement_method)",
  },
  climate_observations: {
    label: "Climate observations",
    columns:
      "region_id, observation_date and at least one of rainfall_mm, temperature_avg_c, temperature_min_c, temperature_max_c, humidity_pct",
  },
  resource_assessments: {
    label: "Resource assessments",
    columns:
      "region_id, assessment_year (optional: assessment_unit, annual_extractable_resource_mcm, total_extraction_mcm, extraction_stage_pct, official_category)",
  },
};

const message = (cause: unknown) => (cause instanceof Error ? cause.message : "Import failed.");

export function DataUpload() {
  const { status } = useAuth();
  const [kind, setKind] = useState<CsvImportKind>("monitoring_wells");
  const [origin, setOrigin] = useState<DataProvenance>("observed");
  const [agency, setAgency] = useState("");
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [notice, setNotice] = useState<{ error: boolean; text: string } | null>(null);
  const [ids, setIds] = useState("");
  const [busy, setBusy] = useState(false);

  // Reads the whole file up front so column problems show before anything is sent.
  function check(next: { name: string; text: string }, as: CsvImportKind) {
    try {
      const csv = parseCsv(next.text);
      validateCsvColumns(as, csv.headers);
      setNotice({ error: false, text: `${next.name}: ${csv.rowCount} rows ready to import.` });
      setFile(next);
    } catch (cause) {
      setNotice({ error: true, text: message(cause) });
      setFile(null);
    }
  }

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0];
    if (!chosen) return;
    check({ name: chosen.name, text: await chosen.text() }, kind);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!file || busy) return;
    setBusy(true);
    try {
      const result = await importCsv(kind, file.text, {
        provenance: origin,
        sourceAgency: agency.trim(),
        sourceFile: file.name,
      });
      setNotice({ error: false, text: `Imported ${result.inserted} rows.` });
      // Clearing the file stops a second click from inserting the same rows again.
      setFile(null);
    } catch (cause) {
      setNotice({ error: true, text: message(cause) });
    } finally {
      setBusy(false);
    }
  }

  async function showIds() {
    try {
      const rows =
        kind === "groundwater_observations"
          ? (await fetchWells()).map((w) => `${String(w["well_code"])}: ${String(w["id"])}`)
          : (await fetchRegions()).map((r) => `${r.name}, ${r.state}: ${r.id}`);
      setIds(rows.join("\n") || "Nothing found yet.");
    } catch (cause) {
      setIds(message(cause));
    }
  }

  const select = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm";
  return (
    <Section
      title="Import source data"
      description="Upload a CSV of up to 5,000 rows. Only authorised accounts can import."
    >
      {status !== "signedIn" ? (
        <p className="text-sm text-muted-foreground">
          <Link to="/login" search={{ redirect: "/research-observatory" }} className="underline">
            Sign in
          </Link>{" "}
          to import data.
        </p>
      ) : (
        <form onSubmit={submit} className="grid gap-3 md:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="upload-kind">Data type</Label>
            <select
              id="upload-kind"
              className={select}
              value={kind}
              onChange={(e) => {
                const next = e.target.value as CsvImportKind;
                setKind(next);
                setIds("");
                if (file) check(file, next);
                else setNotice(null);
              }}
            >
              {Object.entries(KINDS).map(([value, k]) => (
                <option key={value} value={value}>
                  {k.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="upload-origin">Data origin</Label>
            <select
              id="upload-origin"
              className={select}
              value={origin}
              onChange={(e) => setOrigin(e.target.value as DataProvenance)}
            >
              <option value="observed">Observed</option>
              <option value="derived">Derived</option>
              <option value="synthetic">Synthetic</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="upload-agency">Source agency</Label>
            <Input
              id="upload-agency"
              value={agency}
              onChange={(e) => setAgency(e.target.value)}
              placeholder="e.g. CGWB"
              required={origin !== "synthetic"}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="upload-file">CSV file</Label>
            <Input id="upload-file" type="file" accept=".csv,text/csv" onChange={choose} />
          </div>
          <p className="text-xs text-muted-foreground md:col-span-2">
            Columns: {KINDS[kind].columns}
          </p>
          {notice ? (
            <p
              className={`md:col-span-2 ${notice.error ? "auth-error" : "auth-success"}`}
              role={notice.error ? "alert" : "status"}
            >
              {notice.text}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2 md:col-span-2">
            <Button type="submit" size="sm" disabled={!file || busy}>
              {busy ? "Importing…" : "Import CSV"}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={showIds}>
              {kind === "groundwater_observations" ? "Show well IDs" : "Show region IDs"}
            </Button>
          </div>
          {ids ? (
            <pre className="max-h-48 overflow-auto rounded-md border border-border p-2 text-xs md:col-span-2">
              {ids}
            </pre>
          ) : null}
        </form>
      )}
    </Section>
  );
}
