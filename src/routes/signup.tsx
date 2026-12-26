import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Beaker, Eye, EyeOff, Waves } from "lucide-react";
import { toast } from "sonner";
import { pageMeta } from "@/lib/page-meta";
import BrandLogo from "@/components/BrandLogo";

export const Route = createFileRoute("/signup")({
  head: () => pageMeta("Create an account — AQUIFER PULSE", "Create-account preview for the AQUIFER PULSE groundwater intelligence workspace."),
  component: SignupPage,
});

function SignupPage() {
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (form.get("password") !== form.get("confirm-password")) {
      setError("Those passwords do not match. Please check both fields.");
      return;
    }
    setError("");
    toast.info("Account creation is not connected in this frontend preview. Open the demo workspace to continue.");
  };

  return (
    <main className="auth-page">
      <section className="auth-story water-field">
        <div className="auth-topography" aria-hidden="true"><Waves /><Waves /><Waves /></div>
        <Link to="/" className="brand-lockup auth-brand"><BrandLogo size={42} className="brand-mark" /><span className="brand-copy"><span className="brand-name">AQUIFER PULSE</span><span className="brand-caption">Groundwater intelligence</span></span></Link>
        <div className="auth-story-content"><span className="eyebrow"><span className="eyebrow-line" /> A NEW WAY TO SEE WATER</span><h1>Start exploring<br /><em>what’s beneath the surface.</em></h1><p>Bring together the signals, models, and decisions that shape a more resilient groundwater future.</p><div className="auth-story-graphic"><div className="auth-orbit orbit-one" /><div className="auth-orbit orbit-two" /><div className="auth-water-core"><Waves /></div><span className="auth-point point-one" /><span className="auth-point point-two" /><span className="auth-point point-three" /><div className="auth-graphic-label">GROUNDWATER SIGNAL <b>LIVE DEMO</b></div></div></div>
        <div className="auth-story-foot"><span>Predictive insight</span><span>Evidence-led decisions</span></div>
      </section>
      <section className="auth-form-side"><Link to="/" className="auth-back"><ArrowLeft /> Back to AQUIFER PULSE</Link><div className="auth-card-wrap"><div className="auth-card signup-card"><span className="auth-card-kicker">GET STARTED</span><h2>Create your account</h2><p className="auth-lead">Set up a workspace for groundwater intelligence.</p><div className="auth-demo-note"><span className="demo-note-dot" /><div><strong>Preview mode</strong><span>Account creation is not connected yet. Your details are not sent or saved.</span></div></div>
          <form onSubmit={handleSubmit} className="auth-form">
            <label htmlFor="signup-name">Full name</label><input id="signup-name" name="name" type="text" placeholder="Your name" autoComplete="name" required suppressHydrationWarning />
            <label htmlFor="signup-email">Email address</label><input id="signup-email" name="email" type="email" placeholder="you@organisation.org" autoComplete="email" required suppressHydrationWarning />
            <label htmlFor="signup-password">Password</label><div className="password-field"><input id="signup-password" name="password" type={visible ? "text" : "password"} placeholder="At least 8 characters" autoComplete="new-password" minLength={8} required suppressHydrationWarning /><button type="button" className="password-toggle" aria-label={visible ? "Hide password" : "Show password"} onClick={() => setVisible((value) => !value)}>{visible ? <EyeOff /> : <Eye />}</button></div>
            <label htmlFor="confirm-password">Confirm password</label><input id="confirm-password" name="confirm-password" type={visible ? "text" : "password"} placeholder="Enter your password again" autoComplete="new-password" minLength={8} required suppressHydrationWarning />
            {error ? <p className="auth-error" role="alert">{error}</p> : null}
            <button type="submit" className="button-primary auth-submit">Create account <ArrowRight /></button>
          </form>
          <p className="auth-switch">Already have an account? <Link to="/login">Sign in</Link></p>
        </div><Link to="/command-centre" className="auth-demo-link">Explore the demo workspace <ArrowRight /></Link></div><p className="auth-footer-note">Research demonstration · Synthetic groundwater data · Not an operational monitoring service</p></section>
    </main>
  );
}
