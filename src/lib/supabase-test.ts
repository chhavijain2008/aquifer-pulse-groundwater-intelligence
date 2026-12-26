
import { fetchRegions } from "./aquifer/regions-repository";

export async function testSupabaseConnection() {
  try {
    const regions = await fetchRegions();

    console.log("Supabase repository connected successfully!");
    console.log("Total regions:", regions.length);
    console.log("First region:", regions[0]);
    console.log("Sector demand:", regions[0]?.demand);
    console.log("Data origin:", regions[0]?.dataOrigin);

    return regions;
  } catch (error) {
    console.error("Repository test failed:", error);
    return null;
  }
}
