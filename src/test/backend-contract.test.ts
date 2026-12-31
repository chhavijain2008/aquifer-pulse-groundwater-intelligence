import { beforeEach, describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({ insert: vi.fn(), read: vi.fn(), persist: vi.fn() }));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { access_token: "t" } }, error: null }) },
  },
}));
vi.mock("@/lib/aquifer/persist-forecast.server", () => ({
  insertIngestionRowsServer: server.insert,
  fetchRestrictedRowsServer: server.read,
  persistIntelligenceServer: server.persist,
}));

import { importCsv } from "@/lib/aquifer/csv-ingestion";
import { persistIntelligence } from "@/lib/aquifer/intelligence-repository";
import { loadObservedMeasurementsForRegion } from "@/lib/aquifer/observed-forecast";

beforeEach(() => vi.resetAllMocks());

describe("trusted ingestion contract", () => {
  it("sends CSV rows to the server using the database column names", async () => {
    await importCsv(
      "groundwater_observations",
      '\uFEFF"well_id",observation_date,depth_m_bgl\nw1,2025-01-15,12.5\n',
      { provenance: "observed", sourceAgency: "CGWB" },
    );
    expect(server.insert).toHaveBeenCalledWith({
      data: {
        accessToken: "t",
        table: "groundwater_observations",
        rows: [
          {
            well_id: "w1",
            observation_date: "2025-01-15",
            depth_m_bgl: 12.5,
            data_origin: "observed",
            source_agency: "CGWB",
            quality_flag: null,
          },
        ],
      },
    });
  });

  it("rejects a blank required number instead of storing zero", async () => {
    await expect(
      importCsv(
        "groundwater_observations",
        "well_id,observation_date,depth_m_bgl\nw1,2025-01-15,",
        {
          provenance: "synthetic",
        },
      ),
    ).rejects.toThrow(/depth_m_bgl must be numeric/);
    expect(server.insert).not.toHaveBeenCalled();
  });
});

describe("forecast persistence contract", () => {
  it("maps forecast points to the atomic function payload", async () => {
    server.persist.mockResolvedValue("run-1");
    await persistIntelligence({
      regionId: "r1",
      modelId: "gbt",
      modelVersion: "v1",
      horizonMonths: 1,
      points: [{ date: "2026-01", mean: 10, band: [9, 11], sd: 0.6 }],
      provenance: "synthetic",
      evaluation: {
        metrics: { mae: 1, rmse: 1, coverage: 0.9, recMae: 1, recRmse: 1, recCoverage: 0.9 },
        nTrain: 10,
        q: 1,
      } as never,
      assessment: { score: 40, level: "Moderate", components: [] } as never,
    });
    expect(server.persist.mock.calls[0]?.[0].data.points).toEqual([
      {
        forecast_date: "2026-01-01",
        predicted_depth: 10,
        lower_bound: 9,
        upper_bound: 11,
        standard_deviation: 0.6,
      },
    ]);
  });
});

describe("observed history retrieval", () => {
  it("pages through results and skips rows without a depth", async () => {
    const row = (date: string, depth: number | null) => ({
      observation_date: date,
      depth_m_bgl: depth,
      data_origin: "observed",
    });
    server.read.mockImplementation(async ({ data }) => {
      const all =
        data.table === "monitoring_wells"
          ? [{ id: "w1", well_code: "W-1" }]
          : [row("2025-01-01", 5), row("2025-02-01", null), row("2025-03-01", 7)];
      return all.slice(data.offset, data.offset + 2);
    });
    const result = await loadObservedMeasurementsForRegion("r1");
    expect(result.map((m) => m.depth)).toEqual([5, 7]);
  });
});
