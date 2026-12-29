import { describe, expect, it } from "vitest";
import { mentionedRegions, observedDetail, summariseObservations } from "@/lib/assistant/context";

const month = (i: number) => new Date(Date.UTC(2022, i, 1)).toISOString().slice(0, 10);
const series = (wellId: string, count: number, start: number) =>
  Array.from({ length: count }, (_, i) => ({
    wellId,
    wellCode: wellId,
    date: month(i),
    depth: start + i / 12,
  }));

describe("assistant context", () => {
  it("finds regions by name or state and ignores partial words", () => {
    const regions = [
      { id: "1", name: "Ludhiana", state: "Punjab" },
      { id: "2", name: "Pune", state: "Maharashtra" },
    ];
    expect(mentionedRegions("compare PUNE with punjab", regions).map((r) => r.id)).toEqual([
      "2",
      "1",
    ]);
    expect(mentionedRegions("punetics", regions)).toEqual([]);
  });

  it("computes trends per well so different well depths do not distort them", () => {
    const summary = summariseObservations([...series("a", 36, 5), ...series("b", 36, 50)]);
    expect(summary?.wells).toBe(2);
    expect(summary?.medianDepthChangeMPerYear).toBeCloseTo(1, 1);
  });

  it("reports no data instead of inventing a summary", () => {
    expect(summariseObservations([])).toBeNull();
  });

  it("forecasts only with 24 observed months", () => {
    expect(observedDetail(series("a", 23, 5)).forecast).toBeNull();
    expect(observedDetail(series("a", 30, 5)).forecast?.points).toHaveLength(12);
  });
});
