import { DASHBOARD_PATHS, type DashboardPath } from "@/lib/nav";

/** Opt-in lock for the seven workspace screens. Off by default: the demo stays open. */
export const REQUIRE_AUTH = import.meta.env.VITE_REQUIRE_AUTH === "true";

export const MIN_PASSWORD_LENGTH = 8;

/** Only known in-app paths are accepted, which rules out open redirects. */
export function safeRedirect(value: unknown): DashboardPath {
  return typeof value === "string" && DASHBOARD_PATHS.has(value)
    ? (value as DashboardPath)
    : "/command-centre";
}

export function authErrorMessage(error: unknown): string {
  const code = (error as { code?: string } | null)?.code;
  const status = (error as { status?: number } | null)?.status;
  const message = error instanceof Error ? error.message : "";
  if (code === "invalid_credentials") return "That email and password do not match an account.";
  if (code === "email_not_confirmed")
    return "Confirm your email address first. Check your inbox for the confirmation link.";
  if (code === "user_already_exists" || code === "email_exists")
    return "An account with this email already exists.";
  if (code === "weak_password") return message || "Choose a stronger password.";
  if (code === "same_password") return "Choose a password different from your current one.";
  if (code === "over_email_send_rate_limit")
    return "Email sending limit reached. Please try again later, or continue to the demo workspace.";
  if (status === 429) return "Too many attempts. Wait a minute, then try again.";
  if (/failed to fetch|network/i.test(message))
    return "We could not reach the sign-in service. Check your connection and try again.";
  return message || "Something went wrong. Please try again.";
}
