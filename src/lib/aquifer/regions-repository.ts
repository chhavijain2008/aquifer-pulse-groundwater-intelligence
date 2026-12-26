
import { supabase } from "@/lib/supabase";
import type { Region, Sector } from "./data";

type DataOrigin = "synthetic" | "observed";

interface DbRegion {
  id: string;
  name: string;
  state: string;
  latitude: number;
  longitude: number;
  aquifer: string;
  annual_rain_mm: number;
  initial_depth: number;
  drift: number;
  critical_depth: number;
  sustainable_yield_mcm: number;
  rooftop_km2: number;
  monsoon: "sw" | "ne";
  data_origin: DataOrigin;
}

interface DbSectorDemand {
  region_id: string;
  sector: Sector;
  demand_mcm_year: number;
}

export interface SupabaseRegion extends Region {
  dataOrigin: DataOrigin;
}

export async function fetchRegions(): Promise<SupabaseRegion[]> {
  const [regionsResult, demandResult] = await Promise.all([
    supabase.from("regions").select("*").order("name"),
    supabase
      .from("region_sector_demand")
      .select("region_id, sector, demand_mcm_year"),
  ]);

  if (regionsResult.error) {
    throw new Error(`Failed to fetch regions: ${regionsResult.error.message}`);
  }

  if (demandResult.error) {
    throw new Error(`Failed to fetch sector demand: ${demandResult.error.message}`);
  }

  const regions = regionsResult.data as DbRegion[];
  const demands = demandResult.data as DbSectorDemand[];

  return regions.map((row) => {
    const regionDemands = demands.filter(
      (item) => item.region_id === row.id
    );

    const demand: Record<Sector, number> = {
      domestic: 0,
      agricultural: 0,
      industrial: 0,
    };

    for (const item of regionDemands) {
      demand[item.sector] = Number(item.demand_mcm_year);
    }

    return {
      id: row.id,
      name: row.name,
      state: row.state,
      lat: Number(row.latitude),
      lng: Number(row.longitude),
      aquifer: row.aquifer,
      annualRainMm: Number(row.annual_rain_mm),
      initialDepth: Number(row.initial_depth),
      drift: Number(row.drift),
      criticalDepth: Number(row.critical_depth),
      demand,
      sustainableYield: Number(row.sustainable_yield_mcm),
      rooftopKm2: Number(row.rooftop_km2),
      monsoon: row.monsoon,
      dataOrigin: row.data_origin,
    };
  });
}
