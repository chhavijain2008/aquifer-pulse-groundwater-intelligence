import { describe, expect, it } from "vitest";
import { forecastObservedTrend, type ObservedMeasurement } from "@/lib/aquifer/observed-forecast";

function makeObservations(months: number): ObservedMeasurement[] {
  return Array.from({ length: months }, (_, i) => {
    const date = new Date(Date.UTC(2022, i, 15)).toISOString().slice(0, 10);
    return { date, depth: 10 + i * 0.08, wellId: "well-1", wellCode: "W-1" };
  });
}

describe("observed groundwater trend baseline", () => {
  it("requires 24 distinct observed months", () => {
    expect(() => forecastObservedTrend(makeObservations(23), 6)).toThrow(/24 distinct months/i);
  });
  it("uses chronological observed months and returns future monthly points", () => {
    const result = forecastObservedTrend(makeObservations(30), 6);
    expect(result.observedMonths).toBe(30);
    expect(result.trainingMonths).toBe(24);
    expect(result.points).toHaveLength(6);
    expect(result.points[0]?.date).toBe("2024-07");
    expect(result.points[0]?.mean).toBeGreaterThan(10);
    expect(result.monthlyHistory[0]?.depth).toBe(10);
  });
});
