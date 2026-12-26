import type { StationSnapshot } from "./app-data";
import { REGIONS } from "./data";

/** Every whitespace-separated term must match the name, state, aquifer or risk band. */
export function matchStation(snap: StationSnapshot, query: string): boolean {
  return matchesTerms(
    [snap.region.name, snap.region.state, snap.region.aquifer, snap.risk.level].join(" "),
    query,
  );
}

export function matchesTerms(text: string, query: string): boolean {
  const haystack = text.toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => haystack.includes(term));
}

/** `?station=` search param. Unknown ids are dropped. */
export function stationParam(search: Record<string, unknown>): { station?: string } {
  return REGIONS.some((r) => r.id === search["station"])
    ? { station: String(search["station"]) }
    : {};
}
