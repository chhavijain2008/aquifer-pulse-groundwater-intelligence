import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, compareStrategies, optimise } from "@/lib/aquifer/optimiser";
import { calculateObservedStress, levelFor } from "@/lib/aquifer/risk";

const demand = { domestic: 100, agricultural: 600, industrial: 100 };

describe("extraction optimiser", () => {
  it("meets essential domestic demand before any other sector", () => {
    const r = optimise(demand, 120, { ...DEFAULT_SETTINGS, fairnessFloor: 0.5 });
    expect(r.allocation.domestic).toBe(100);
    expect(r.allocation.agricultural + r.allocation.industrial).toBeCloseTo(20);
  });

  it("never allocates more than the budget", () => {
    for (const budget of [0, 50, 120, 400, 799, 800, 2000]) {
      const r = optimise(demand, budget, DEFAULT_SETTINGS);
      expect(r.total).toBeLessThanOrEqual(budget + 1e-9);
      expect(r.compliant).toBe(true);
    }
  });

  it("gives every sector the fairness floor when the budget allows it", () => {
    const r = optimise(demand, 400, {
      domesticGuarantee: 1,
      fairnessFloor: 0.3,
      secondPriority: "agricultural",
    });
    expect(r.allocation.industrial).toBeCloseTo(30);
    expect(r.allocation.agricultural).toBeCloseTo(270);
  });

  it("rejects invalid budgets, demands and settings", () => {
    expect(() => optimise(demand, -1, DEFAULT_SETTINGS)).toThrow(/budget/i);
    expect(() => optimise({ ...demand, domestic: Number.NaN }, 100, DEFAULT_SETTINGS)).toThrow(/domestic demand/i);
    expect(() => optimise(demand, 100, { ...DEFAULT_SETTINGS, fairnessFloor: 1.2 })).toThrow(/fairness floor/i);
  });
  it("flags unrestricted pumping as over budget", () => {
    const u = compareStrategies(demand, 400, DEFAULT_SETTINGS).find((s) => s.id === "unrestricted");
    expect(u?.compliant).toBe(false);
    expect(u?.overshoot).toBeCloseTo(400);
  });
});

describe("observed stress calculation", () => {
  it("returns a bounded transparent score from supplied observed indicators", () => {
    const result = calculateObservedStress({
      extractionStagePct: 120,
      depthTrendMPerYear: 2,
      currentDepthM: 20,
      criticalDepthM: 20,
      rainfallDeficitPct: 30,
    });
    expect(result.score).toBe(100);
    expect(result.level).toBe("Critical");
    expect(result.basis).toMatch(/not an official/i);
  });
  it("rejects impossible or non-finite inputs", () => {
    expect(() => calculateObservedStress({ extractionStagePct: 120, depthTrendMPerYear: 1, currentDepthM: 10, criticalDepthM: 0, rainfallDeficitPct: 20 })).toThrow(/criticalDepthM/i);
    expect(() => calculateObservedStress({ extractionStagePct: Number.NaN, depthTrendMPerYear: 1, currentDepthM: 10, criticalDepthM: 20, rainfallDeficitPct: 20 })).toThrow(/finite/i);
  });
});

describe("risk levels", () => {
  it("maps composite risk score to project risk levels", () => {
    expect(levelFor(10)).toBe("Low");
    expect(levelFor(30)).toBe("Moderate");
    expect(levelFor(55)).toBe("High");
    expect(levelFor(75)).toBe("Critical");
  });

  it("bands the composite at the documented cut-offs", () => {
    expect(levelFor(25)).toBe("Moderate");
    expect(levelFor(50)).toBe("High");
    expect(levelFor(70)).toBe("Critical");
  });
});
