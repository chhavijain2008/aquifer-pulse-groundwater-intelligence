import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Beaker, Eye, EyeOff, Waves } from "lucide-react";
import { toast } from "sonner";
import { pageMeta } from "@/lib/page-meta";
import BrandLogo from "@/components/BrandLogo";

export const Route = createFileRoute("/login")({
  head: () => pageMeta("Sign in — AQUIFER PULSE", "Sign-in preview for the AQUIFER PULSE groundwater intelligence workspace."),
  component: LoginPage,
});

function LoginPage() {
  const [visible, setVisible] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState("");

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    toast.info("Sign-in is not connected in this frontend preview. Open the demo workspace to continue.");
  };

  return (
    <main className="auth-page">
      <section className="auth-story water-field">
        <div className="auth-topography" aria-hidden="true"><Waves /><Waves /><Waves /></div>
        <Link to="/" className="brand-lockup auth-brand"><BrandLogo size={42} className="brand-mark" /><span className="brand-copy"><span className="brand-name">AQUIFER PULSE</span><span className="brand-caption">Groundwater intelligence</span></span></Link>
        <div className="auth-story-content"><span className="eyebrow"><span className="eyebrow-line" /> THE SIGNAL IS STILL THERE</span><h1>Welcome back to<br /><em>water intelligence.</em></h1><p>Return to the forecasts, risk signals, and scenarios shaping a clearer view beneath the surface.</p><div className="auth-story-graphic"><div className="auth-orbit orbit-one" /><div className="auth-orbit orbit-two" /><div className="auth-water-core"><Waves /></div><span className="auth-point point-one" /><span className="auth-point point-two" /><span className="auth-point point-three" /><div className="auth-graphic-label">GROUNDWATER SIGNAL <b>LIVE DEMO</b></div></div></div>
        <div className="auth-story-foot"><span>28 monitoring points</span><span>Forecast · Risk · Decisions</span></div>
      </section>
      <section className="auth-form-side"><Link to="/" className="auth-back"><ArrowLeft /> Back to AQUIFER PULSE</Link><div className="auth-card-wrap"><div className="auth-card"><span className="auth-card-kicker">YOUR WORKSPACE</span><h2>Sign in</h2><p className="auth-lead">Continue exploring your groundwater intelligence.</p><div className="auth-demo-note"><span className="demo-note-dot" /><div><strong>Preview mode</strong><span>Account sign-in is not connected yet. No credentials are sent or saved.</span></div></div>
          <form onSubmit={handleSubmit} className="auth-form">
            <label htmlFor="login-email">Email address</label><input id="login-email" type="email" placeholder="you@organisation.org" autoComplete="email" required suppressHydrationWarning />
            <div className="auth-label-row"><label htmlFor="login-password">Password</label><button type="button" className="auth-inline-link" onClick={() => toast.info("Password recovery is not connected in this preview.")}>Forgot password?</button></div>
            <div className="password-field"><input id="login-password" type={visible ? "text" : "password"} placeholder="Enter your password" autoComplete="current-password" required suppressHydrationWarning /><button type="button" className="password-toggle" aria-label={visible ? "Hide password" : "Show password"} onClick={() => setVisible((value) => !value)}>{visible ? <EyeOff /> : <Eye />}</button></div>
            <label className="remember-row"><input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} suppressHydrationWarning /><span>Remember this device</span></label>
            {error ? <p className="auth-error" role="alert">{error}</p> : null}
            <button type="submit" className="button-primary auth-submit">Sign in <ArrowRight /></button>
          </form>
          <p className="auth-switch">New to the platform? <Link to="/signup">Create an account</Link></p>
        </div><Link to="/command-centre" className="auth-demo-link">Continue to the demo workspace <ArrowRight /></Link></div><p className="auth-footer-note">Research demonstration · Synthetic groundwater data · Not an operational monitoring service</p></section>
    </main>
  );
}
