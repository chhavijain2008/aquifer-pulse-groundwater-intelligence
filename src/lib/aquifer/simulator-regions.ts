import { REGIONS, type Region } from "./data";

/** Matches database regions to simulator stations by name and state. Unmatched rows are dropped. */
export function toSimulatorRegions(rows: ReadonlyArray<{ name: string; state: string }>): Region[] {
  return rows.flatMap((row) => {
    const match = REGIONS.find((r) => r.name === row.name && r.state === row.state);
    return match ? [match] : [];
  });
}
