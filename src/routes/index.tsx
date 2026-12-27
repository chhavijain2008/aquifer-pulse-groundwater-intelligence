import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import BrandLogo from "@/components/BrandLogo";
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  BarChart3,
  Beaker,
  Check,
  ChevronRight,
  CloudRain,
  Droplets,
  FlaskConical,
  Gauge,
  Globe2,
  Layers3,
  Map as MapIcon,
  Menu,
  Radio,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TrendingDown,
  Waves,
} from "lucide-react";
import { IndiaMap } from "@/components/map/india-map";
import {
  allSnapshots,
  DEFAULT_MODEL,
  type LayerId,
  type StationSnapshot,
  BASELINE_DRIVERS,
} from "@/lib/aquifer/app-data";
import { forecast } from "@/lib/aquifer/models";
import { pageMeta } from "@/lib/page-meta";
import { useSignOut } from "@/components/shell/account-menu";
import { useAuth } from "@/lib/auth/auth-context";
import { usePreferences } from "@/lib/preferences";

export const Route = createFileRoute("/")({
  head: () =>
    pageMeta(
      "AQUIFER PULSE — Know the water beneath",
      "Transform groundwater data into predictive intelligence, understand emerging stress, simulate future conditions, and make smarter water decisions.",
    ),
  component: LandingPage,
});

type DashboardPath =
  | "/command-centre"
  | "/aquifer-intelligence"
  | "/forecast-lab"
  | "/stress-intelligence"
  | "/scenario-simulator"
  | "/extraction-optimiser"
  | "/research-observatory";

const FEATURES: {
  title: string;
  description: string;
  icon: typeof Waves;
  to: DashboardPath;
  visual: string;
  metric: string;
}[] = [
  {
    title: "Aquifer Intelligence",
    description: "Explore station-level groundwater signals across a living map of India.",
    icon: MapIcon,
    to: "/aquifer-intelligence",
    visual: "map",
    metric: "28 station points",
  },
  {
    title: "Forecast Lab",
    description: "Compare four models, calibrated intervals, and held-out performance.",
    icon: Activity,
    to: "/forecast-lab",
    visual: "forecast",
    metric: "4 model families",
  },
  {
    title: "Stress Intelligence",
    description: "See project-computed risk drivers, trend pressure, and rainfall signals.",
    icon: Waves,
    to: "/stress-intelligence",
    visual: "stress",
    metric: "4 risk bands",
  },
  {
    title: "Scenario Simulator",
    description: "Change rainfall, demand, or restrictions and recompute outcomes live.",
    icon: SlidersHorizontal,
    to: "/scenario-simulator",
    visual: "scenario",
    metric: "Live what-if inputs",
  },
  {
    title: "Extraction Optimiser",
    description: "Balance a resource budget across essential and productive uses.",
    icon: Droplets,
    to: "/extraction-optimiser",
    visual: "optimiser",
    metric: "Constraint-aware",
  },
  {
    title: "Research Observatory",
    description: "Inspect model quality, station completeness, and temporal holdouts.",
    icon: FlaskConical,
    to: "/research-observatory",
    visual: "research",
    metric: "Held-out metrics",
  },
];

function MiniVisual({ kind, networkRisk }: { kind: string; networkRisk: number }) {
  return (
    <div className={`feature-visual feature-visual-${kind}`} aria-hidden="true">
      {kind === "map" ? (
        <>
          <span className="visual-map-shape" />
          <i />
          <i />
          <i />
          <i />
          <i />
        </>
      ) : null}
      {kind === "forecast" ? (
        <>
          <span className="visual-grid" />
          <svg viewBox="0 0 220 70">
            <path d="M4 54 C28 44 31 52 54 36 S86 44 108 31 S135 35 151 20 S185 29 216 8" />
            <path
              className="forecast-dash"
              d="M4 58 C28 51 35 54 54 44 S88 50 108 40 S138 45 157 31 S191 35 216 24"
            />
          </svg>
        </>
      ) : null}
      {kind === "stress" ? (
        <>
          <div className="stress-rings">
            <span />
            <span />
            <span />
          </div>
          <b>{networkRisk}</b>
          <small>NETWORK MEAN · SIM</small>
        </>
      ) : null}
      {kind === "scenario" ? (
        <>
          <span className="scenario-pill">−35% rain</span>
          <span className="scenario-line" />
          <span className="scenario-knob" />
          <span className="scenario-pill scenario-pill-teal">+25% demand</span>
        </>
      ) : null}
      {kind === "optimiser" ? (
        <>
          <span className="allocation-bar">
            <i />
            <i />
            <i />
          </span>
          <span className="allocation-labels">
            <i>Domestic</i>
            <i>Agri</i>
            <i>Industry</i>
          </span>
        </>
      ) : null}
      {kind === "research" ? (
        <>
          <span className="research-bars">
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
          <span className="research-check">
            <Check />
          </span>
        </>
      ) : null}
    </div>
  );
}

function ForecastLine({ snapshot }: { snapshot: StationSnapshot }) {
  const points = forecast(snapshot.region.id, DEFAULT_MODEL, 12, BASELINE_DRIVERS);
  const values = points.map((point) => point.mean);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const range = hi - lo || 1;
  const path = values
    .map((value, index) => {
      const x = (index / Math.max(1, values.length - 1)) * 100;
      const y = 52 - ((value - lo) / range) * 44;
      return `${index === 0 ? "M" : "L"}${x},${y}`;
    })
    .join(" ");
  return (
    <svg viewBox="0 0 100 58" preserveAspectRatio="none" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

function LandingPage() {
  const snapshots = useMemo(() => allSnapshots(), []);
  const pageRef = useRef<HTMLDivElement>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [layerChoice, setMapLayer] = useState<LayerId | null>(null);
  const { preferences } = usePreferences();
  const mapLayer = layerChoice ?? preferences.defaultMapLayer;
  const signedIn = useAuth().status === "signedIn";
  const signOut = useSignOut();
  const [mobileMenu, setMobileMenu] = useState(false);
  const selected = snapshots.find((item) => item.region.id === selectedId) ?? snapshots[0];
  const critical = snapshots.filter((item) => item.risk.level === "Critical").length;
  const high = snapshots.filter((item) => item.risk.level === "High").length;
  const networkRisk = Math.round(
    snapshots.reduce((sum, item) => sum + item.risk.score, 0) / snapshots.length,
  );
  const averageDemandYield = Math.round(
    (snapshots.reduce((sum, item) => sum + item.demandTotal / item.region.sustainableYield, 0) /
      snapshots.length) *
      100,
  );

  useEffect(() => {
    const page = pageRef.current;
    if (!page) return;
    const sections = page.querySelectorAll<HTMLElement>(".scroll-reveal");
    if (
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !("IntersectionObserver" in window)
    ) {
      sections.forEach((section) => section.classList.add("is-visible"));
      return;
    }
    page.dataset["revealsReady"] = "true";
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.14, rootMargin: "0px 0px -7% 0px" },
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="public-site" ref={pageRef}>
      <header className="public-header">
        <Link to="/" className="brand-lockup public-brand">
          <BrandLogo size={42} className="brand-mark" />
          <span className="brand-copy">
            <span className="brand-name">AQUIFER PULSE</span>
            <span className="brand-caption">Groundwater intelligence</span>
          </span>
        </Link>
        <button
          className="public-mobile-menu"
          type="button"
          aria-label={mobileMenu ? "Close navigation" : "Open navigation"}
          onClick={() => setMobileMenu((open) => !open)}
        >
          {mobileMenu ? <span aria-hidden="true">×</span> : <Menu />}
        </button>
        <nav
          className={mobileMenu ? "public-nav public-nav-open" : "public-nav"}
          aria-label="Main navigation"
        >
          <Link to="/command-centre" onClick={() => setMobileMenu(false)}>
            Platform
          </Link>
          <a href="#intelligence" onClick={() => setMobileMenu(false)}>
            Intelligence
          </a>
          <a href="#pipeline" onClick={() => setMobileMenu(false)}>
            How it works
          </a>
          <Link to="/research-observatory" onClick={() => setMobileMenu(false)}>
            Research
          </Link>
        </nav>
        <div className="public-header-actions">
          {signedIn ? (
            <>
              <button
                type="button"
                className="header-signin header-signout"
                onClick={() => void signOut()}
              >
                Sign out
              </button>
              <Link className="button-primary header-cta" to="/command-centre">
                Open workspace <ArrowRight />
              </Link>
            </>
          ) : (
            <>
              <Link className="header-signin" to="/login">
                Sign in
              </Link>
              <Link className="button-primary header-cta" to="/signup">
                Get started <ArrowRight />
              </Link>
            </>
          )}
        </div>
      </header>

      <main>
        <section className="landing-hero water-field">
          <div className="hero-topography" aria-hidden="true">
            <svg viewBox="0 0 1200 800" preserveAspectRatio="none">
              <path d="M-30 255 C120 115 205 376 349 235 S573 96 698 228 940 350 1090 178 1250 134 1280 200" />
              <path d="M-30 280 C120 140 205 401 349 260 S573 121 698 253 940 375 1090 203 1250 159 1280 225" />
              <path d="M-30 305 C120 165 205 426 349 285 S573 146 698 278 940 400 1090 228 1250 184 1280 250" />
              <path d="M-30 330 C120 190 205 451 349 310 S573 171 698 303 940 425 1090 253 1250 209 1280 275" />
            </svg>
          </div>
          <div className="hero-particles" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
          </div>
          <div className="landing-container hero-layout">
            <div className="hero-copy">
              <div className="eyebrow">
                <span className="eyebrow-line" /> Groundwater intelligence, in motion
              </div>
              <h1>
                Know the water beneath.
                <br />
                <em>Before the crisis above.</em>
              </h1>
              <p className="hero-description">
                Transform groundwater data into predictive intelligence. Understand emerging
                environmental stress, simulate future conditions and optimise water extraction
                through one intelligent platform.
              </p>
              <div className="hero-actions">
                <Link to="/command-centre" className="button-primary button-large">
                  Explore Intelligence <ArrowRight />
                </Link>
                <a href="#pipeline" className="button-glass button-large">
                  Discover how it works <ArrowDownRight />
                </a>
              </div>
              <div className="hero-proof">
                <div className="proof-avatars">
                  <span>28</span>
                  <span>
                    <Waves />
                  </span>
                  <span>
                    <Activity />
                  </span>
                </div>
                <p>
                  <strong>A connected view of the aquifer.</strong>
                  <br />
                  Forecasts, risk, and decisions in one place.
                </p>
              </div>
            </div>
            <div className="hero-visual" id="intelligence">
              <div className="hero-visual-heading">
                <span>
                  <span className="status-dot" /> INDIA · DEMO NETWORK
                </span>
                <span className="mono-label">LIVE VIEW</span>
              </div>
              <div className="hero-map-frame">
                <IndiaMap
                  snapshots={snapshots}
                  layer={mapLayer}
                  onLayerChange={setMapLayer}
                  selectedId={selected?.region.id ?? null}
                  onSelect={setSelectedId}
                  className="hero-map"
                />
                <div className="floating-station-card">
                  <span className="floating-card-kicker">SELECTED STATION</span>
                  <strong>{selected?.region.name ?? "Network view"}</strong>
                  <span>{selected?.region.state ?? "India"} · Simulated point</span>
                  <div className="floating-station-data">
                    <span>
                      <small>Depth</small>
                      <b>
                        {selected?.risk.currentDepth.toFixed(1) ?? "—"}
                        <i> m</i>
                      </b>
                    </span>
                    <span>
                      <small>Risk score</small>
                      <b>
                        {selected?.risk.score ?? "—"}
                        <i>/100</i>
                      </b>
                    </span>
                  </div>
                </div>
                <div className="floating-forecast-card">
                  <div>
                    <span className="floating-card-kicker">12-MONTH OUTLOOK</span>
                    <strong>Forecast signal</strong>
                  </div>
                  <div className="forecast-mini-line">
                    <ForecastLine snapshot={selected ?? snapshots[0]!} />
                  </div>
                  <span className="forecast-risk">
                    <i className="status-dot" /> {selected?.risk.level ?? "—"} ·{" "}
                    {Math.round((selected?.risk.probability ?? 0) * 100)}% threshold probability
                  </span>
                </div>
              </div>
              <div className="hero-map-footer">
                <span>
                  <span className="footer-map-dot" /> {snapshots.length} station points
                </span>
                <span className="footer-disclaimer">
                  Synthetic demo data · not observed measurements
                </span>
              </div>
            </div>
          </div>
          <div className="hero-bottom-rule">
            <span>01 / AQUIFER PULSE</span>
            <span>MONITOR · FORECAST · DECIDE</span>
            <span>SCROLL TO EXPLORE ↓</span>
          </div>
        </section>

        <section className="landing-container challenge-section scroll-reveal">
          <div className="section-intro">
            <span className="eyebrow">THE CHALLENGE</span>
            <h2>
              Water risk rarely arrives
              <br />
              <em>all at once.</em>
            </h2>
            <p>
              Signals appear across depth, demand, and climate. The difficult part is seeing how
              they connect—and what to do next.
            </p>
          </div>
          <div className="challenge-grid">
            <article tabIndex={0} className="challenge-card challenge-blue">
              <span className="challenge-index">01 — LEVELS</span>
              <div className="challenge-icon">
                <TrendingDown />
              </div>
              <h3>Declining groundwater</h3>
              <p>Longer-term water-level trends can hide in thousands of monthly observations.</p>
              <div className="challenge-trace">
                <svg viewBox="0 0 240 48">
                  <path d="M0 13 C26 18 42 10 66 23 S100 17 124 29 160 21 183 37 215 27 240 42" />
                </svg>
                <span>Long-horizon signals</span>
              </div>
            </article>
            <article tabIndex={0} className="challenge-card challenge-teal">
              <span className="challenge-index">02 — PRESSURE</span>
              <div className="challenge-icon">
                <Gauge />
              </div>
              <h3>Increasing extraction pressure</h3>
              <p>
                Resource limits, sector needs, and extraction priorities must be understood
                together.
              </p>
              <div className="pressure-gauge">
                <span />
                <b>{averageDemandYield}</b>
                <small>AVG DEMAND / YIELD · SIM</small>
              </div>
            </article>
            <article tabIndex={0} className="challenge-card challenge-slate">
              <span className="challenge-index">03 — UNCERTAINTY</span>
              <div className="challenge-icon">
                <CloudRain />
              </div>
              <h3>Uncertain conditions</h3>
              <p>Rainfall, demand, and model uncertainty shape the range of possible outcomes.</p>
              <div className="uncertainty-bars">
                <i />
                <i />
                <i />
                <i />
                <i />
                <i />
                <i />
                <i />
                <i />
              </div>
            </article>
          </div>
        </section>

        <section className="pipeline-section scroll-reveal" id="pipeline">
          <div className="landing-container">
            <div className="section-intro section-intro-centered">
              <span className="eyebrow">THE INTELLIGENCE PIPELINE</span>
              <h2>
                From signal to <em>smarter decisions.</em>
              </h2>
              <p>A clear path through a complex water system—built to keep every step connected.</p>
            </div>
            <div className="pipeline-steps">
              {[
                { label: "Monitor", icon: Radio },
                { label: "Forecast", icon: Activity },
                { label: "Assess", icon: ShieldCheck },
                { label: "Simulate", icon: SlidersHorizontal },
                { label: "Optimise", icon: Droplets },
              ].map((step, index) => {
                const Icon = step.icon;
                return (
                  <div tabIndex={0} className="pipeline-step" key={step.label}>
                    <span className="pipeline-node">
                      <Icon />
                    </span>
                    <span className="pipeline-number">0{index + 1}</span>
                    <strong>{step.label}</strong>
                    {index < 4 ? (
                      <span className="pipeline-connector">
                        <i />
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="landing-container platform-section scroll-reveal" id="platform">
          <div className="section-intro">
            <span className="eyebrow">EXPLORE THE PLATFORM</span>
            <h2>
              Every lens.
              <br />
              <em>One water picture.</em>
            </h2>
            <p>
              Move from network-wide patterns to station-level detail without losing the thread.
            </p>
            <Link to="/command-centre" className="text-link">
              Enter the command centre <ArrowRight />
            </Link>
          </div>
          <div className="feature-grid">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <Link to={feature.to} className="feature-card" key={feature.title}>
                  <div className="feature-card-top">
                    <span className="feature-icon">
                      <Icon />
                    </span>
                    <span className="feature-metric">{feature.metric}</span>
                  </div>
                  <MiniVisual kind={feature.visual} networkRisk={networkRisk} />
                  <div className="feature-card-copy">
                    <h3>{feature.title}</h3>
                    <p>{feature.description}</p>
                  </div>
                  <span className="feature-arrow">
                    <ArrowRight />
                  </span>
                </Link>
              );
            })}
          </div>
        </section>

        <section className="map-preview-section scroll-reveal">
          <div className="landing-container map-preview-layout">
            <div className="map-preview-copy">
              <span className="eyebrow">A CLOSER LOOK</span>
              <h2>
                See the network.
                <br />
                <em>Read the signal.</em>
              </h2>
              <p>
                Explore station points on the India map, switch between modelled layers, and open
                the real forecast and risk context for each location.
              </p>
              <div className="map-preview-stats">
                <span>
                  <b>{snapshots.length}</b>
                  <small>station points</small>
                </span>
                <span>
                  <b>{critical + high}</b>
                  <small>high / critical demo bands</small>
                </span>
              </div>
              <p className="map-disclaimer">
                <ShieldCheck /> Values shown are generated demo outputs at station coordinates—not
                district averages or official CGWB classifications.
              </p>
              <Link to="/aquifer-intelligence" className="button-primary">
                Open Aquifer Intelligence <ArrowRight />
              </Link>
            </div>
            <div tabIndex={0} className="map-preview-panel">
              <div className="map-preview-panel-head">
                <span>
                  <Globe2 /> REGIONAL INTELLIGENCE
                </span>
                <span className="mono-label">28 LOCATIONS</span>
              </div>
              <IndiaMap
                snapshots={snapshots}
                layer={mapLayer}
                onLayerChange={setMapLayer}
                selectedId={selected?.region.id ?? null}
                onSelect={setSelectedId}
                className="preview-map"
              />
            </div>
          </div>
        </section>

        <section className="landing-container why-section scroll-reveal">
          <div className="section-intro">
            <span className="eyebrow">WHY AQUIFER PULSE</span>
            <h2>
              See the future
              <br />
              <em>with the limits in view.</em>
            </h2>
            <p>
              Useful intelligence is not just a forecast. It is an honest account of uncertainty,
              evidence, and trade-offs.
            </p>
          </div>
          <div className="why-list">
            {[
              {
                icon: Sparkles,
                title: "Predictive by design",
                text: "Explore 6–36 month forecasts using the supplied model engine.",
              },
              {
                icon: Layers3,
                title: "Uncertainty-aware",
                text: "Read calibrated prediction intervals alongside the forecast path.",
              },
              {
                icon: Beaker,
                title: "Explainable signals",
                text: "Inspect risk contributors, model notes, and held-out comparisons.",
              },
              {
                icon: BarChart3,
                title: "Decisions with constraints",
                text: "Compare a budget-aware allocation with proportional and unrestricted strategies.",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <article tabIndex={0} className="why-item" key={item.title}>
                  <span>
                    <Icon />
                  </span>
                  <div>
                    <h3>{item.title}</h3>
                    <p>{item.text}</p>
                  </div>
                  <Check className="why-check" />
                </article>
              );
            })}
          </div>
        </section>

        <section className="final-cta-section water-field scroll-reveal">
          <div className="cta-contours" aria-hidden="true" />
          <div className="landing-container final-cta">
            <span className="eyebrow">A CLEARER VIEW STARTS HERE</span>
            <h2>
              Better intelligence.
              <br />
              <em>Smarter water decisions.</em>
            </h2>
            <p>Step into the connected groundwater workspace.</p>
            <Link to="/command-centre" className="button-primary button-large">
              Enter AQUIFER PULSE <ArrowRight />
            </Link>
            <span className="final-cta-note">
              <span className="status-dot" /> Demonstration workspace · generated sample data
            </span>
          </div>
        </section>
      </main>

      <footer className="public-footer">
        <div className="landing-container footer-top">
          <Link to="/" className="brand-lockup public-brand">
            <span className="brand-mark">
              <Beaker />
            </span>
            <span className="brand-copy">
              <span className="brand-name">AQUIFER PULSE</span>
              <span className="brand-caption">Groundwater intelligence</span>
            </span>
          </Link>
          <p>
            Know the water beneath.
            <br />
            Decide with greater clarity.
          </p>
          <div className="footer-links">
            <Link to="/command-centre">Platform</Link>
            <Link to="/aquifer-intelligence">Intelligence</Link>
            <Link to="/research-observatory">Research</Link>
            {signedIn ? (
              <Link to="/command-centre">Workspace</Link>
            ) : (
              <Link to="/login">Sign in</Link>
            )}
          </div>
        </div>
        <div className="landing-container footer-bottom">
          <span>© 2026 AQUIFER PULSE · FRONTEND DEMONSTRATION</span>
          <span>
            All measurements, model outputs, and risk bands are generated from synthetic demo data.
            Not official groundwater observations or assessments.
          </span>
        </div>
      </footer>
    </div>
  );
}
