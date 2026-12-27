import { describe, expect, it } from "vitest";
import { allSnapshots } from "@/lib/aquifer/app-data";
import { matchStation, stationParam } from "@/lib/aquifer/station-search";
import { searchLayers, searchPages, searchStates } from "@/lib/search";

const snapshots = allSnapshots();
const first = snapshots[0]!;

describe("global search", () => {
  it("finds pages by name and by topic", () => {
    expect(searchPages("forecast lab").map((p) => p.to)).toEqual(["/forecast-lab"]);
    expect(searchPages("allocation").map((p) => p.to)).toEqual(["/extraction-optimiser"]);
    expect(searchPages("")).toHaveLength(7);
    expect(searchPages("zzzz")).toEqual([]);
  });

  it("finds monitoring measures as map layers", () => {
    expect(searchLayers("rainfall").map((l) => l.id)).toContain("rain");
    expect(searchLayers("water level").map((l) => l.id)).toContain("depth");
    expect(searchLayers("  ")).toEqual([]);
  });

  it("groups matching states with a station count", () => {
    const [match] = searchStates(snapshots, first.region.state);
    expect(match).toEqual({
      state: first.region.state,
      count: snapshots.filter((s) => s.region.state === first.region.state).length,
    });
    expect(searchStates(snapshots, "")).toEqual([]);
  });

  it("matches stations on every term", () => {
    expect(matchStation(first, `${first.region.name} ${first.region.state}`)).toBe(true);
    expect(matchStation(first, `${first.region.name} zzzz`)).toBe(false);
  });

  it("drops unknown station ids from the URL", () => {
    expect(stationParam({ station: first.region.id })).toEqual({ station: first.region.id });
    expect(stationParam({ station: "nope" })).toEqual({});
  });
});
