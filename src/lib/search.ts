// Pure matching for the global search, kept apart from the dialog so it can be tested.
import { LAYERS, type LayerId, type StationSnapshot } from "@/lib/aquifer/app-data";
import { matchesTerms } from "@/lib/aquifer/station-search";
import { NAV, type DashboardPath } from "@/lib/nav";

const PAGE_KEYWORDS: Record<DashboardPath, string> = {
  "/command-centre": "dashboard overview home alerts network summary",
  "/aquifer-intelligence": "map stations district monitoring",
  "/forecast-lab": "models prediction horizon evaluation accuracy",
  "/stress-intelligence": "risk bands priority rainfall deficit",
  "/scenario-simulator": "what-if rainfall demand restriction",
  "/extraction-optimiser": "allocation budget pumping sectors",
  "/research-observatory": "validation holdout metrics rmse mae",
  "/assistant": "ai chatbot gemini question ask help",
};

const LAYER_KEYWORDS: Record<LayerId, string> = {
  stress: "risk score",
  forecast: "prediction projected level",
  depth: "water level groundwater below ground",
  rain: "rainfall precipitation monsoon anomaly",
  pumping: "extraction abstraction usage",
  priority: "critical high intervention",
};

export function searchPages(query: string) {
  return NAV.filter((item) => matchesTerms(`${item.label} ${PAGE_KEYWORDS[item.to]}`, query));
}

/** Monitoring measures, each shown as a layer on the station map. */
export function searchLayers(query: string) {
  if (!query.trim()) return [];
  return LAYERS.filter((layer) =>
    matchesTerms(`${layer.label} ${layer.description} ${LAYER_KEYWORDS[layer.id]}`, query),
  );
}

export function searchStates(snapshots: StationSnapshot[], query: string) {
  if (!query.trim()) return [];
  const counts = new Map<string, number>();
  for (const { region } of snapshots)
    if (matchesTerms(region.state, query))
      counts.set(region.state, (counts.get(region.state) ?? 0) + 1);
  return [...counts].map(([state, count]) => ({ state, count }));
}
