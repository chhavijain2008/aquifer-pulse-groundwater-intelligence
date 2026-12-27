import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Beaker, Eye, EyeOff, Waves } from "lucide-react";
import { toast } from "sonner";
import { pageMeta } from "@/lib/page-meta";
import BrandLogo from "@/components/BrandLogo";
import { useAuth } from "@/lib/auth/auth-context";
import { authErrorMessage, safeRedirect } from "@/lib/auth/auth-utils";
import { setRememberDevice } from "@/lib/auth/session-storage";
import { isSupabaseConfigured, SUPABASE_NOT_CONFIGURED, supabase } from "@/lib/supabase";

export const Route = createFileRoute("/login")({
  head: () =>
    pageMeta(
      "Sign in — AQUIFER PULSE",
      "Sign in to the AQUIFER PULSE groundwater intelligence workspace.",
    ),
  validateSearch: (search: Record<string, unknown>): { redirect?: string } =>
    typeof search["redirect"] === "string" ? { redirect: search["redirect"] } : {},
  component: LoginPage,
});

function LoginPage() {
  const [visible, setVisible] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState<"signin" | "reset" | null>(null);
  const { status } = useAuth();
  const { redirect } = Route.useSearch();
  const navigate = useNavigate();

  // Covers a fresh sign-in, an already signed-in visitor and an email confirmation link.
  useEffect(() => {
    if (status === "signedIn") void navigate({ to: safeRedirect(redirect), replace: true });
  }, [status, redirect, navigate]);

  // Expired or reused email links come back with the reason in the URL.
  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.slice(1) || window.location.search);
    const description = params.get("error_description");
    if (description) setError("That link is invalid or has expired. Request a new one.");
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setNotice("");
    if (!isSupabaseConfigured) return setError(SUPABASE_NOT_CONFIGURED);
    const password = String(new FormData(event.currentTarget).get("password") ?? "");
    setBusy("signin");
    try {
      setRememberDevice(remember);
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) throw signInError;
      toast.success("Signed in.");
    } catch (failure) {
      setError(authErrorMessage(failure));
    } finally {
      setBusy(null);
    }
  };

  const handleForgotPassword = async () => {
    setError("");
    setNotice("");
    if (!isSupabaseConfigured) return setError(SUPABASE_NOT_CONFIGURED);
    if (!/^\S+@\S+\.\S+$/.test(email.trim()))
      return setError("Enter your email address above, then choose “Forgot password?” again.");
    setBusy("reset");
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (resetError) throw resetError;
      setNotice(
        "If an account exists for that address, a reset link is on its way. Open it in this browser.",
      );
    } catch (failure) {
      setError(authErrorMessage(failure));
    } finally {
      setBusy(null);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-story water-field">
        <div className="auth-topography" aria-hidden="true">
          <Waves />
          <Waves />
          <Waves />
        </div>
        <Link to="/" className="brand-lockup auth-brand">
          <BrandLogo size={42} className="brand-mark" />
          <span className="brand-copy">
            <span className="brand-name">AQUIFER PULSE</span>
            <span className="brand-caption">Groundwater intelligence</span>
          </span>
        </Link>
        <div className="auth-story-content">
          <span className="eyebrow">
            <span className="eyebrow-line" /> THE SIGNAL IS STILL THERE
          </span>
          <h1>
            Welcome back to
            <br />
            <em>water intelligence.</em>
          </h1>
          <p>
            Return to the forecasts, risk signals, and scenarios shaping a clearer view beneath the
            surface.
          </p>
          <div className="auth-story-graphic">
            <div className="auth-orbit orbit-one" />
            <div className="auth-orbit orbit-two" />
            <div className="auth-water-core">
              <Waves />
            </div>
            <span className="auth-point point-one" />
            <span className="auth-point point-two" />
            <span className="auth-point point-three" />
            <div className="auth-graphic-label">
              GROUNDWATER SIGNAL <b>LIVE DEMO</b>
            </div>
          </div>
        </div>
        <div className="auth-story-foot">
          <span>28 monitoring points</span>
          <span>Forecast · Risk · Decisions</span>
        </div>
      </section>
      <section className="auth-form-side">
        <Link to="/" className="auth-back">
          <ArrowLeft /> Back to AQUIFER PULSE
        </Link>
        <div className="auth-card-wrap">
          <div className="auth-card">
            <span className="auth-card-kicker">YOUR WORKSPACE</span>
            <h2>Sign in</h2>
            <p className="auth-lead">Continue exploring your groundwater intelligence.</p>
            {isSupabaseConfigured ? null : (
              <div className="auth-demo-note">
                <span className="demo-note-dot" />
                <div>
                  <strong>Sign-in unavailable</strong>
                  <span>
                    Supabase is not configured for this deployment. The demo workspace still works.
                  </span>
                </div>
              </div>
            )}
            <form onSubmit={handleSubmit} method="post" className="auth-form">
              <label htmlFor="login-email">Email address</label>
              <input
                id="login-email"
                type="email"
                placeholder="you@organisation.org"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                suppressHydrationWarning
              />
              <div className="auth-label-row">
                <label htmlFor="login-password">Password</label>
                <button
                  type="button"
                  className="auth-inline-link"
                  disabled={busy !== null}
                  onClick={handleForgotPassword}
                >
                  {busy === "reset" ? "Sending link…" : "Forgot password?"}
                </button>
              </div>
              <div className="password-field">
                <input
                  id="login-password"
                  name="password"
                  type={visible ? "text" : "password"}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  required
                  suppressHydrationWarning
                />
                <button
                  type="button"
                  className="password-toggle"
                  aria-label={visible ? "Hide password" : "Show password"}
                  onClick={() => setVisible((value) => !value)}
                >
                  {visible ? <EyeOff /> : <Eye />}
                </button>
              </div>
              <label className="remember-row">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(event) => setRemember(event.target.checked)}
                  suppressHydrationWarning
                />
                <span>Remember this device</span>
              </label>
              {error ? (
                <p className="auth-error" role="alert">
                  {error}
                </p>
              ) : null}
              {notice ? (
                <p className="auth-success" role="status">
                  {notice}
                </p>
              ) : null}
              <button type="submit" className="button-primary auth-submit" disabled={busy !== null}>
                {busy === "signin" ? "Signing in…" : "Sign in"} <ArrowRight />
              </button>
            </form>
            <p className="auth-switch">
              New to the platform? <Link to="/signup">Create an account</Link>
            </p>
          </div>
          <Link to="/command-centre" className="auth-demo-link">
            Continue to the demo workspace <ArrowRight />
          </Link>
        </div>
        <p className="auth-footer-note">
          Research demonstration · Synthetic groundwater data · Not an operational monitoring
          service
        </p>
      </section>
    </main>
  );
}
