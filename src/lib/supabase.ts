import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { sessionStorageAdapter } from "./auth/session-storage";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const SUPABASE_NOT_CONFIGURED =
  "Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.";

function create(): SupabaseClient {
  if (!supabaseUrl || !supabaseAnonKey) {
    // Fail when used rather than on import, so the synthetic demo screens still load.
    return new Proxy({} as SupabaseClient, {
      get() {
        throw new Error(SUPABASE_NOT_CONFIGURED);
      },
    });
  }
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      flowType: "pkce",
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storage: sessionStorageAdapter,
    },
  });
}

export const supabase = create();

export async function testSupabaseConnection() {
  const { data, error } = await supabase.from("regions").select("id, name, state").limit(5);

  if (error) {
    console.error("Supabase connection failed:", error.message);
    return false;
  }

  console.log("Supabase connected successfully:", data);
  return true;
}
