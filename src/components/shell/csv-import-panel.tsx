import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { importCsv, parseCsv, validateCsvRows, type CsvImportKind, type CsvPreview } from "@/lib/aquifer/csv-ingestion";
import type { CsvRowIssue } from "@/lib/aquifer/csv-ingestion";
import { toast } from "sonner";

const kinds: { value: CsvImportKind; label: string }[] = [
  { value: "monitoring_wells", label: "Monitoring wells" },
  { value: "groundwater_observations", label: "Groundwater observations" },
  { value: "climate_observations", label: "Climate observations" },
  { value: "resource_assessments", label: "Resource assessments" },
];

export function CsvImportPanel() {
  const [kind, setKind] = useState<CsvImportKind>("groundwater_observations");
  const [agency, setAgency] = useState("CGWB");
  const [fileName, setFileName] = useState("");
  const [csvText, setCsvText] = useState("");
  const [preview, setPreview] = useState<CsvPreview | null>(null);
  const [parseError, setParseError] = useState("");
  const [issues, setIssues] = useState<CsvRowIssue[]>([]);
  const [busy, setBusy] = useState(false);
  const errors = useMemo(() => issues.slice(0, 30), [issues]);

  async function selectFile(file?: File) {
    if (!file) return;
    setFileName(file.name);
    setParseError("");
    setPreview(null);
    setIssues([]);
    if (file.size > 5 * 1024 * 1024) { setParseError("CSV must be 5 MB or smaller."); return; }
    try {
      const text = await file.text();
      const parsed = parseCsv(text);
      if (parsed.rowCount > 5000) throw new Error("CSV exceeds the 5,000 row import limit.");
      const validation = validateCsvRows(kind, parsed);
      setCsvText(text);
      setPreview(parsed);
      setIssues(validation);
    } catch (error) {
      setParseError(error instanceof Error ? error.message : "Could not read this CSV file.");
    }
  }

  async function confirmImport() {
    if (!preview || issues.length || !agency.trim()) return;
    setBusy(true);
    try {
      const result = await importCsv(kind, csvText, {
        provenance: "observed", sourceAgency: agency.trim(), sourceFile: fileName,
        processingStatus: "raw", notes: "Imported through Aquifer Pulse CSV preview.",
      });
      toast.success(`Imported ${result.inserted} records.`);
      setPreview(null); setCsvText(""); setFileName(""); setIssues([]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "CSV import failed.");
    } finally { setBusy(false); }
  }

  return <section className="rounded-2xl border border-border/70 bg-card/70 p-4 space-y-3">
    <div><h2 className="text-sm font-semibold">Source data CSV import</h2><p className="text-xs text-muted-foreground">Preview and validate up to 5,000 source rows before inserting observed records. Requires an authorized signed-in importer.</p></div>
    <div className="grid gap-3 sm:grid-cols-3">
      <label className="space-y-1 text-xs"><span className="text-muted-foreground">Data type</span><select className="w-full rounded-md border bg-background p-2" value={kind} onChange={e => { setKind(e.target.value as CsvImportKind); setPreview(null); setIssues([]); }}>
        {kinds.map(k => <option key={k.value} value={k.value}>{k.label}</option>)}
      </select></label>
      <label className="space-y-1 text-xs"><span className="text-muted-foreground">Source agency</span><input className="w-full rounded-md border bg-background p-2" value={agency} onChange={e => setAgency(e.target.value)} placeholder="e.g. CGWB" /></label>
      <label className="space-y-1 text-xs"><span className="text-muted-foreground">CSV file</span><input className="w-full text-xs" type="file" accept=".csv,text/csv" onChange={e => void selectFile(e.target.files?.[0])} /></label>
    </div>
    {fileName && <p className="text-xs text-muted-foreground">Selected: {fileName}</p>}
    {parseError && <p role="alert" className="text-xs text-destructive">{parseError}</p>}
    {preview && <>
      <p className="text-xs">{preview.rowCount} rows · {preview.headers.length} columns · {issues.length} validation issue(s)</p>
      <div className="max-h-52 overflow-auto rounded-lg border"><table className="w-full text-left text-xs"><thead className="sticky top-0 bg-muted"><tr>{preview.headers.map(h => <th key={h} className="px-2 py-2">{h}</th>)}</tr></thead><tbody>{preview.rows.slice(0, 8).map((row, i) => <tr key={i} className="border-t">{preview.headers.map(h => <td key={h} className="px-2 py-1.5">{row[h]}</td>)}</tr>)}</tbody></table></div>
      {issues.length > 0 && <div className="max-h-32 overflow-auto rounded-lg border border-destructive/30 p-2 text-xs text-destructive"><strong>Row validation errors</strong>{errors.map((issue, i) => <p key={`${issue.row}-${i}`}>Row {issue.row}: {issue.message}</p>)}{issues.length > errors.length && <p>…and {issues.length - errors.length} more.</p>}</div>}
      <Button size="sm" disabled={busy || issues.length > 0 || !agency.trim()} onClick={() => void confirmImport()}>{busy ? "Importing…" : `Confirm import (${preview.rowCount} rows)`}</Button>
    </>}
  </section>;
}
