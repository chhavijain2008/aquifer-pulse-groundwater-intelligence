import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { RISK_COLOR } from "@/lib/aquifer/app-data";
import type { RiskLevel } from "@/lib/aquifer/risk";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useState, type ReactNode } from "react";

export function PageHeader({
  title,
  subtitle,
  icon: Icon,
  actions,
}: {
  title: string;
  subtitle: string;
  icon: LucideIcon;
  actions?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-4">
        <span className="page-heading-icon">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-[14rem] flex-1">
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/** Small trend line drawn from real series values; scales to its container. */
export function Sparkline({
  values,
  color = "var(--color-chart-1)",
  className,
}: {
  values: number[];
  color?: string;
  className?: string;
}) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const span = Math.max(...values) - min || 1;
  const points = values
    .map(
      (v, i) =>
        `${((i / (values.length - 1)) * 100).toFixed(1)},${(28 - ((v - min) / span) * 24).toFixed(1)}`,
    )
    .join(" ");
  return (
    <svg
      viewBox="0 0 100 30"
      preserveAspectRatio="none"
      aria-hidden="true"
      className={cn("h-7 w-full", className)}
    >
      <polygon points={`0,30 ${points} 100,30`} fill={color} opacity="0.12" />
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth="1.5"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export function StatCard({
  label,
  value,
  unit,
  icon: Icon,
  tone = "default",
  hint,
  loading,
  spark,
  share,
}: {
  label: string;
  value: string | number;
  unit?: string;
  icon: LucideIcon;
  tone?: "default" | "warn" | "danger" | "good";
  hint?: string;
  loading?: boolean;
  /** A real time series to draw under the value. */
  spark?: number[];
  /** Fraction (0-1) of the network this value represents. */
  share?: number;
}) {
  return (
    <div className="metric-card" data-tone={tone}>
      <div className="flex items-center gap-2">
        <span className="metric-icon">
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <span className="text-[11px] font-semibold leading-tight text-muted-foreground">
          {label}
        </span>
      </div>
      {loading ? (
        <Skeleton className="mt-2 h-8 w-20" />
      ) : (
        <div className="mt-1 text-[26px] font-bold leading-tight tracking-tight tabular-nums">
          {value}
          {unit ? (
            <span className="ml-1 text-sm font-medium text-muted-foreground">{unit}</span>
          ) : null}
        </div>
      )}
      {hint ? <p className="text-[11px] leading-snug text-muted-foreground">{hint}</p> : null}
      {spark ? <Sparkline values={spark} color="var(--tone)" className="mt-auto pt-1" /> : null}
      {share !== undefined ? (
        <div className="mt-auto pt-2" aria-hidden="true">
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full"
              style={{ width: `${Math.round(share * 100)}%`, background: "var(--tone)" }}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function Section({
  title,
  description,
  children,
  actions,
  className,
  id,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  actions?: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section id={id} className={cn("section-surface space-y-3", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2>{title}</h2>
          {description ? (
            <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

const levelBg: Record<RiskLevel, string> = {
  Low: "bg-stress-low/15 border-stress-low/40",
  Moderate: "bg-stress-moderate/20 border-stress-moderate/50",
  High: "bg-stress-high/18 border-stress-high/50",
  Critical: "bg-stress-critical/14 border-stress-critical/45",
};

export function RiskBadge({ level, className }: { level: RiskLevel; className?: string }) {
  return (
    <Badge variant="outline" className={cn("gap-1.5 font-semibold", levelBg[level], className)}>
      <span className="size-2 rounded-full" style={{ background: RISK_COLOR[level] }} />
      {level}
    </Badge>
  );
}

export function SimulatedNote({ children }: { children?: ReactNode }) {
  return (
    <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
      <span className="mt-[5px] size-1.5 shrink-0 rounded-full bg-primary/60" />
      {children ??
        "All values on this screen are computed from the simulated demo dataset — not observed measurements."}
    </p>
  );
}

/** Discrete legend for the four project risk bands. */
export function RiskLegend() {
  return (
    <div className="flex flex-wrap items-center gap-3">
      {(Object.keys(RISK_COLOR) as RiskLevel[]).map((lv) => (
        <span key={lv} className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <span className="size-2.5 rounded-sm" style={{ background: RISK_COLOR[lv] }} />
          {lv}
        </span>
      ))}
    </div>
  );
}

/** Small disclosure that shows its children when expanded. */
export function Reveal({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button
        onClick={() => setOpen((v) => !v)}
        className="text-[11px] font-medium text-primary underline-offset-2 hover:underline"
      >
        {open ? "Hide" : label}
      </button>
      {open ? (
        <div className="mt-2 rounded-lg border border-border/60 bg-muted/40 p-3">{children}</div>
      ) : null}
    </div>
  );
}

export const tooltipStyle = {
  background: "var(--color-popover)",
  border: "1px solid var(--color-border)",
  borderRadius: 8,
  fontSize: 12,
  color: "var(--color-foreground)",
};
