import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Eye, EyeOff, Waves } from "lucide-react";
import { toast } from "sonner";
import { pageMeta } from "@/lib/page-meta";
import BrandLogo from "@/components/BrandLogo";
import { useAuth } from "@/lib/auth/auth-context";
import { authErrorMessage, MIN_PASSWORD_LENGTH } from "@/lib/auth/auth-utils";
import { setRememberDevice } from "@/lib/auth/session-storage";
import { isSupabaseConfigured, SUPABASE_NOT_CONFIGURED, supabase } from "@/lib/supabase";

// Server-only: creates an already-confirmed account, so no email is sent.
// Demo only: anyone can sign up with any email address.
const inputSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(72),
});

const createConfirmedAccount = createServerFn({ method: "POST" })
  .validator((data: z.input<typeof inputSchema>) => inputSchema.parse(data))
  .handler(async ({ data }) => {
    const url = process.env["SUPABASE_URL"] ?? process.env["VITE_SUPABASE_URL"];
    const serviceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
    if (!url || !serviceKey)
      throw new Error("Sign-up is not configured. Set SUPABASE_SERVICE_ROLE_KEY on the server.");

    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await admin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { full_name: data.name },
    });
    if (error) {
      console.error("Sign-up failed", error.code, error.message);
      if (error.code === "email_exists" || error.code === "user_already_exists")
        throw new Error("An account with this email already exists. Sign in instead.");
      throw new Error(error.message);
    }
    return { ok: true };
  });

export const Route = createFileRoute("/signup")({
  head: () =>
    pageMeta(
      "Create an account — AQUIFER PULSE",
      "Create an account for the AQUIFER PULSE groundwater intelligence workspace.",
    ),
  component: SignupPage,
});

function SignupPage() {
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { status } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (status === "signedIn") void navigate({ to: "/command-centre", replace: true });
  }, [status, navigate]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    if (!name) return setError("Enter your name.");
    if (password.length < MIN_PASSWORD_LENGTH)
      return setError(`Use at least ${MIN_PASSWORD_LENGTH} characters for your password.`);
    if (password !== form.get("confirm-password"))
      return setError("Those passwords do not match. Please check both fields.");
    if (!isSupabaseConfigured) return setError(SUPABASE_NOT_CONFIGURED);
    setBusy(true);
    try {
      setRememberDevice(true);
      await createConfirmedAccount({ data: { name, email, password } });
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      if (signInError) throw signInError;
      toast.success("Account created. Welcome to AQUIFER PULSE.");
    } catch (failure) {
      setError(authErrorMessage(failure));
    } finally {
      setBusy(false);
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
            <span className="eyebrow-line" /> A NEW WAY TO SEE WATER
          </span>
          <h1>
            Start exploring
            <br />
            <em>what’s beneath the surface.</em>
          </h1>
          <p>
            Bring together the signals, models, and decisions that shape a more resilient
            groundwater future.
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
          <span>Predictive insight</span>
          <span>Evidence-led decisions</span>
        </div>
      </section>
      <section className="auth-form-side">
        <Link to="/" className="auth-back">
          <ArrowLeft /> Back to AQUIFER PULSE
        </Link>
        <div className="auth-card-wrap">
          <div className="auth-card signup-card">
            <span className="auth-card-kicker">GET STARTED</span>
            <h2>Create your account</h2>
            <p className="auth-lead">Set up a workspace for groundwater intelligence.</p>
            {isSupabaseConfigured ? null : (
              <div className="auth-demo-note">
                <span className="demo-note-dot" />
                <div>
                  <strong>Sign-up unavailable</strong>
                  <span>
                    Supabase is not configured for this deployment. The demo workspace still works.
                  </span>
                </div>
              </div>
            )}
            <form onSubmit={handleSubmit} method="post" className="auth-form">
              <label htmlFor="signup-name">Full name</label>
              <input
                id="signup-name"
                name="name"
                type="text"
                placeholder="Your name"
                autoComplete="name"
                required
                suppressHydrationWarning
              />
              <label htmlFor="signup-email">Email address</label>
              <input
                id="signup-email"
                name="email"
                type="email"
                placeholder="you@organisation.org"
                autoComplete="email"
                required
                suppressHydrationWarning
              />
              <label htmlFor="signup-password">Password</label>
              <div className="password-field">
                <input
                  id="signup-password"
                  name="password"
                  type={visible ? "text" : "password"}
                  placeholder="At least 8 characters"
                  autoComplete="new-password"
                  minLength={8}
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
              <label htmlFor="confirm-password">Confirm password</label>
              <input
                id="confirm-password"
                name="confirm-password"
                type={visible ? "text" : "password"}
                placeholder="Enter your password again"
                autoComplete="new-password"
                minLength={8}
                required
                suppressHydrationWarning
              />
              {error ? (
                <p className="auth-error" role="alert">
                  {error}
                </p>
              ) : null}
              <button type="submit" className="button-primary auth-submit" disabled={busy}>
                {busy ? "Creating account…" : "Create account"} <ArrowRight />
              </button>
            </form>
            <p className="auth-switch">
              Already have an account? <Link to="/login">Sign in</Link>
            </p>
          </div>
          <Link to="/command-centre" className="auth-demo-link">
            Explore the demo workspace <ArrowRight />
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
