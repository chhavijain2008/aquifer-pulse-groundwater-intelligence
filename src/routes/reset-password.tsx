import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Waves } from "lucide-react";
import { toast } from "sonner";
import BrandLogo from "@/components/BrandLogo";
import { useAuth } from "@/lib/auth/auth-context";
import { authErrorMessage, MIN_PASSWORD_LENGTH } from "@/lib/auth/auth-utils";
import { pageMeta } from "@/lib/page-meta";
import { supabase } from "@/lib/supabase";

export const Route = createFileRoute("/reset-password")({
  head: () =>
    pageMeta(
      "Reset password — AQUIFER PULSE",
      "Choose a new password for your AQUIFER PULSE account.",
    ),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const { status } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    if (password.length < MIN_PASSWORD_LENGTH)
      return setError(`Use at least ${MIN_PASSWORD_LENGTH} characters for your password.`);
    if (password !== form.get("confirm-password"))
      return setError("Those passwords do not match. Please check both fields.");
    setBusy(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      toast.success("Password updated.");
      await navigate({ to: "/command-centre", replace: true });
    } catch (failure) {
      setError(authErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-story water-field">
        <Link to="/" className="brand-lockup auth-brand">
          <BrandLogo size={42} className="brand-mark" />
          <span className="brand-copy">
            <span className="brand-name">AQUIFER PULSE</span>
            <span className="brand-caption">Groundwater intelligence</span>
          </span>
        </Link>
        <div className="auth-story-content">
          <span className="eyebrow">
            <span className="eyebrow-line" /> ACCOUNT RECOVERY
          </span>
          <h1>
            A fresh key to
            <br />
            <em>water intelligence.</em>
          </h1>
          <p>Choose a new password to get back to your workspace.</p>
          <div className="auth-story-graphic">
            <div className="auth-orbit orbit-one" />
            <div className="auth-orbit orbit-two" />
            <div className="auth-water-core">
              <Waves />
            </div>
          </div>
        </div>
      </section>
      <section className="auth-form-side">
        <Link to="/" className="auth-back">
          <ArrowLeft /> Back to AQUIFER PULSE
        </Link>
        <div className="auth-card-wrap">
          <div className="auth-card">
            <span className="auth-card-kicker">YOUR ACCOUNT</span>
            <h2>Reset password</h2>
            {status === "loading" ? (
              <p className="auth-lead" role="status">
                Checking your reset link…
              </p>
            ) : status === "signedOut" ? (
              <>
                <p className="auth-error" role="alert">
                  This reset link is invalid, has expired, or was opened in a different browser.
                </p>
                <p className="auth-switch">
                  <Link to="/login">Request a new link from the sign-in page</Link>
                </p>
              </>
            ) : (
              <form onSubmit={handleSubmit} method="post" className="auth-form">
                <label htmlFor="new-password">New password</label>
                <input
                  id="new-password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={MIN_PASSWORD_LENGTH}
                  required
                />
                <label htmlFor="new-password-confirm">Confirm new password</label>
                <input
                  id="new-password-confirm"
                  name="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={MIN_PASSWORD_LENGTH}
                  required
                />
                {error ? (
                  <p className="auth-error" role="alert">
                    {error}
                  </p>
                ) : null}
                <button type="submit" className="button-primary auth-submit" disabled={busy}>
                  {busy ? "Saving…" : "Save new password"} <ArrowRight />
                </button>
              </form>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
