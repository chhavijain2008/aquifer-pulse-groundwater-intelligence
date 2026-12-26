import { describe, expect, it, beforeEach } from "vitest";
import { authErrorMessage, safeRedirect } from "@/lib/auth/auth-utils";
import { sessionStorageAdapter, setRememberDevice } from "@/lib/auth/session-storage";
import { DEFAULT_PREFERENCES, sanitizePreferences } from "@/lib/preferences";
import { matchStation } from "@/lib/aquifer/station-search";
import { toSimulatorRegions } from "@/lib/aquifer/simulator-regions";
import { allSnapshots } from "@/lib/aquifer/app-data";

describe("safeRedirect", () => {
  it("keeps known screens and rejects everything else", () => {
    expect(safeRedirect("/forecast-lab")).toBe("/forecast-lab");
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil", "javascript:1", 7])
      expect(safeRedirect(bad)).toBe("/command-centre");
  });
});

describe("authErrorMessage", () => {
  it("maps Supabase errors to plain messages", () => {
    expect(authErrorMessage({ code: "invalid_credentials" })).toMatch(/do not match/);
    expect(authErrorMessage({ status: 429 })).toMatch(/Too many/);
    expect(authErrorMessage(new TypeError("Failed to fetch"))).toMatch(/could not reach/);
  });
});

describe("session storage", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  it("keeps remembered sessions across browser restarts", () => {
    setRememberDevice(true);
    sessionStorageAdapter.setItem("sb-token", "a");
    expect(localStorage.getItem("sb-token")).toBe("a");
    expect(sessionStorage.getItem("sb-token")).toBeNull();
  });
  it("limits other sessions to the tab, except the PKCE verifier", () => {
    setRememberDevice(false);
    sessionStorageAdapter.setItem("sb-token", "a");
    sessionStorageAdapter.setItem("sb-token-code-verifier", "v");
    expect(sessionStorage.getItem("sb-token")).toBe("a");
    expect(localStorage.getItem("sb-token")).toBeNull();
    expect(localStorage.getItem("sb-token-code-verifier")).toBe("v");
    sessionStorageAdapter.removeItem("sb-token");
    expect(sessionStorageAdapter.getItem("sb-token")).toBeNull();
  });
});

describe("sanitizePreferences", () => {
  it("falls back for unknown or malformed values", () => {
    expect(sanitizePreferences(null)).toEqual(DEFAULT_PREFERENCES);
    const result = sanitizePreferences({
      reduceMotion: "yes",
      defaultStation: "nowhere",
      defaultHorizon: 7,
      defaultModel: "rf",
    });
    expect(result).toEqual({ ...DEFAULT_PREFERENCES, defaultModel: "rf" });
  });
});

describe("station search", () => {
  const snaps = allSnapshots();
  const find = (q: string) => snaps.filter((s) => matchStation(s, q)).map((s) => s.region.name);
  it("matches name, state and aquifer, requiring every term", () => {
    expect(find("chennai")).toEqual(["Chennai"]);
    expect(find("punjab").sort()).toEqual(["Ludhiana", "Sangrur"]);
    expect(find("maharashtra basalt").length).toBe(3);
    expect(find("zzz")).toEqual([]);
    expect(find("")).toHaveLength(snaps.length);
  });
});

describe("database regions", () => {
  it("resolves to simulator ids rather than database UUIDs", () => {
    const rows = [
      { id: "6b1f", name: "Chennai", state: "Tamil Nadu" },
      { id: "9a2c", name: "Atlantis", state: "Nowhere" },
    ];
    expect(toSimulatorRegions(rows).map((r) => r.id)).toEqual(["chennai"]);
  });
});
