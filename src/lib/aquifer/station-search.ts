import type { StationSnapshot } from "./app-data";

/** Every whitespace-separated term must match the name, state, aquifer or risk band. */
export function matchStation(snap: StationSnapshot, query: string): boolean {
  const haystack = [snap.region.name, snap.region.state, snap.region.aquifer, snap.risk.level]
    .join(" ")
    .toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => haystack.includes(term));
}
