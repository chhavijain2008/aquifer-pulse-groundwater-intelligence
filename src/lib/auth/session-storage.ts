/**
 * Storage for the Supabase session that honours "Remember this device":
 * remembered sessions live in localStorage, others end with the browser tab.
 */
const REMEMBER_KEY = "aquifer-pulse.remember-device";

function store(kind: "localStorage" | "sessionStorage"): Storage | null {
  try {
    return typeof window === "undefined" ? null : window[kind];
  } catch {
    return null;
  }
}

export function setRememberDevice(remember: boolean): void {
  store("localStorage")?.setItem(REMEMBER_KEY, String(remember));
}

export const sessionStorageAdapter = {
  getItem(key: string): string | null {
    return store("sessionStorage")?.getItem(key) ?? store("localStorage")?.getItem(key) ?? null;
  },
  setItem(key: string, value: string): void {
    // The PKCE verifier must survive opening an emailed link in a new tab.
    const remember =
      key.endsWith("-code-verifier") || store("localStorage")?.getItem(REMEMBER_KEY) !== "false";
    store(remember ? "sessionStorage" : "localStorage")?.removeItem(key);
    store(remember ? "localStorage" : "sessionStorage")?.setItem(key, value);
  },
  removeItem(key: string): void {
    store("localStorage")?.removeItem(key);
    store("sessionStorage")?.removeItem(key);
  },
};
