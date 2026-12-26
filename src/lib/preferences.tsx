import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { REGIONS } from "@/lib/aquifer/data";
import { useAuth } from "@/lib/auth/auth-context";
import { supabase } from "@/lib/supabase";

export const MODEL_IDS = ["seasonal", "ridge", "rf", "gbt"] as const;
export const LAYER_IDS = ["stress", "forecast", "depth", "rain", "pumping", "priority"] as const;
export const HORIZONS = [6, 12, 18, 24, 30, 36] as const;

export interface Preferences {
  reduceMotion: boolean;
  compactMetrics: boolean;
  defaultStation: string;
  defaultModel: (typeof MODEL_IDS)[number];
  defaultHorizon: number;
  defaultMapLayer: (typeof LAYER_IDS)[number];
}

export const DEFAULT_PREFERENCES: Preferences = {
  reduceMotion: false,
  compactMetrics: false,
  defaultStation: REGIONS[0]!.id,
  defaultModel: "gbt",
  defaultHorizon: 24,
  defaultMapLayer: "stress",
};

const STORAGE_KEY = "aquifer-pulse.preferences";

/** Stored values are untrusted (user-editable), so anything unknown falls back to the default. */
export function sanitizePreferences(raw: unknown): Preferences {
  const value = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const pick = <T,>(candidate: unknown, allowed: readonly T[], fallback: T): T =>
    allowed.includes(candidate as T) ? (candidate as T) : fallback;
  const bool = (candidate: unknown, fallback: boolean) =>
    typeof candidate === "boolean" ? candidate : fallback;
  const d = DEFAULT_PREFERENCES;
  return {
    reduceMotion: bool(value["reduceMotion"], d.reduceMotion),
    compactMetrics: bool(value["compactMetrics"], d.compactMetrics),
    defaultStation: pick(
      value["defaultStation"],
      REGIONS.map((r) => r.id),
      d.defaultStation,
    ),
    defaultModel: pick(value["defaultModel"], MODEL_IDS, d.defaultModel),
    defaultHorizon: pick<number>(value["defaultHorizon"], HORIZONS, d.defaultHorizon),
    defaultMapLayer: pick(value["defaultMapLayer"], LAYER_IDS, d.defaultMapLayer),
  };
}

function readLocal(): Preferences {
  try {
    return sanitizePreferences(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null"));
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

interface PreferencesState {
  preferences: Preferences;
  /** Signed in: saved to the account. Signed out: saved in this browser. */
  savePreferences: (next: Preferences) => Promise<void>;
}

const PreferencesContext = createContext<PreferencesState | null>(null);

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [local, setLocal] = useState<Preferences>(DEFAULT_PREFERENCES);

  // Read after mount so server and first client render match.
  useEffect(() => setLocal(readLocal()), []);

  // Supabase hands back a new user object on every token refresh and profile update, so compare
  // the saved preferences by content. Otherwise unsaved edits in Settings get thrown away.
  const account = JSON.stringify(user?.user_metadata?.["preferences"] ?? null);
  const preferences = useMemo(() => {
    const saved: unknown = JSON.parse(account);
    return saved ? sanitizePreferences(saved) : local;
  }, [account, local]);

  useEffect(() => {
    document.documentElement.dataset["reduceMotion"] = String(preferences.reduceMotion);
  }, [preferences.reduceMotion]);

  const value = useMemo<PreferencesState>(
    () => ({
      preferences,
      async savePreferences(next) {
        const clean = sanitizePreferences(next);
        if (user) {
          const { error } = await supabase.auth.updateUser({ data: { preferences: clean } });
          if (error) throw error;
          return;
        }
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
        setLocal(clean);
      },
    }),
    [preferences, user],
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences(): PreferencesState {
  const value = useContext(PreferencesContext);
  if (!value) throw new Error("usePreferences must be used inside PreferencesProvider");
  return value;
}
