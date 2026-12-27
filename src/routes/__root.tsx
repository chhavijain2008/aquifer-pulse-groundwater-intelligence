import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import BrandLogo from "@/components/BrandLogo";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  useRouterState,
  useNavigate,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import {
  Check,
  ChevronDown,
  LogIn,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings2,
} from "lucide-react";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Toaster } from "@/components/ui/sonner";
import { AccountMenu } from "@/components/shell/account-menu";
import { GlobalSearch } from "@/components/shell/global-search";
import { SettingsDialog } from "@/components/shell/settings-dialog";
import { AuthProvider, useAuth } from "@/lib/auth/auth-context";
import { REQUIRE_AUTH } from "@/lib/auth/auth-utils";
import { DASHBOARD_PATHS, NAV } from "@/lib/nav";
import { PreferencesProvider, usePreferences } from "@/lib/preferences";
import { cn } from "@/lib/utils";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/command-centre" className={cn("brand-lockup", compact && "brand-lockup-compact")}>
      <BrandLogo size={42} className="brand-mark" />
      <span className="brand-copy">
        <span className="brand-name">AQUIFER PULSE</span>
        <span className="brand-caption">Groundwater intelligence</span>
      </span>
    </Link>
  );
}

function NavLinks({
  onNavigate,
  collapsed = false,
}: {
  onNavigate?: (() => void) | undefined;
  collapsed?: boolean | undefined;
}) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  return (
    <nav className="sidebar-nav" aria-label="Platform screens">
      <p className={cn("sidebar-overline", collapsed && "sr-only")}>Workspace</p>
      {NAV.map((item) => {
        const Icon = item.icon;
        const active = pathname === item.to;
        return (
          <Link
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            title={collapsed ? item.label : undefined}
            aria-label={item.label}
            aria-current={active ? "page" : undefined}
            className={cn(
              "sidebar-link",
              active && "sidebar-link-active",
              collapsed && "sidebar-link-collapsed",
            )}
          >
            <Icon aria-hidden="true" />
            <span className={collapsed ? "sr-only" : undefined}>{item.label}</span>
            {active ? <span className="sidebar-active-dot" aria-hidden="true" /> : null}
          </Link>
        );
      })}
    </nav>
  );
}

function SidebarBody({
  collapsed,
  onNavigate,
  onSettings,
}: {
  collapsed?: boolean | undefined;
  onNavigate?: (() => void) | undefined;
  onSettings?: (() => void) | undefined;
}) {
  return (
    <>
      <div className="sidebar-links-wrap">
        <NavLinks collapsed={collapsed} onNavigate={onNavigate} />
        <button
          type="button"
          className={cn("sidebar-link sidebar-settings", collapsed && "sidebar-link-collapsed")}
          title={collapsed ? "Settings" : undefined}
          aria-label="Settings"
          onClick={() => {
            onSettings?.();
            onNavigate?.();
          }}
        >
          <Settings2 aria-hidden="true" />
          <span className={collapsed ? "sr-only" : undefined}>Settings</span>
        </button>
      </div>
      {!collapsed ? (
        <div className="sidebar-bottom">
          <div className="dataset-tag">
            <span className="status-dot" /> Simulated demo network
          </div>
          <p>28 station points · generated measurements, not observed CGWB data.</p>
          <SidebarAccount onSettings={onSettings} onNavigate={onNavigate} />
        </div>
      ) : (
        <CollapsedAccount onSettings={onSettings} />
      )}
    </>
  );
}

function SidebarAccount({
  onSettings,
  onNavigate,
}: {
  onSettings?: (() => void) | undefined;
  onNavigate?: (() => void) | undefined;
}) {
  const { status, displayName, initials } = useAuth();
  const signedIn = status === "signedIn";
  return (
    <div className="sidebar-account">
      <span className="account-avatar">{initials}</span>
      <span className="account-copy">
        <strong>{signedIn ? displayName : "Demo workspace"}</strong>
        <small>
          {status === "loading" ? "Checking session…" : signedIn ? "Signed in" : "Not signed in"}
        </small>
      </span>
      {signedIn ? (
        <AccountMenu
          onSettings={() => {
            onSettings?.();
            onNavigate?.();
          }}
        >
          <button type="button" className="account-login" aria-label="Open account menu">
            <ChevronDown size={14} />
          </button>
        </AccountMenu>
      ) : (
        <Link to="/login" className="account-login" aria-label="Open sign in">
          <LogIn />
        </Link>
      )}
    </div>
  );
}

function CollapsedAccount({ onSettings }: { onSettings?: (() => void) | undefined }) {
  const { status, displayName, initials } = useAuth();
  if (status === "signedIn")
    return (
      <AccountMenu onSettings={() => onSettings?.()}>
        <button
          type="button"
          title={displayName}
          aria-label="Open account menu"
          className="collapsed-account border-0 bg-transparent"
        >
          <span>{initials}</span>
        </button>
      </AccountMenu>
    );
  return (
    <Link to="/login" title="Demo workspace · Sign in" className="collapsed-account">
      <span>AP</span>
    </Link>
  );
}

function TopbarAccount({ onSettings }: { onSettings: () => void }) {
  const { status, displayName, initials } = useAuth();
  if (status === "signedIn")
    return (
      <AccountMenu onSettings={onSettings}>
        <button type="button" className="topbar-account" aria-label="Account menu">
          <span className="account-avatar">{initials}</span>
          <span className="max-w-32 truncate">{displayName}</span>
        </button>
      </AccountMenu>
    );
  return (
    <Link to="/login" className="topbar-account">
      <span className="account-avatar">AP</span>
      <span>Sign in</span>
    </Link>
  );
}

/** A UI toggle remembered in this browser. Read after mount so server and client markup match. */
function useStoredFlag(key: string) {
  const [value, setValue] = useState(false);
  useEffect(() => {
    try {
      setValue(window.localStorage.getItem(key) === "true");
    } catch {
      // Storage can be blocked; the default still works.
    }
  }, [key]);
  const update = (next: boolean) => {
    setValue(next);
    try {
      window.localStorage.setItem(key, String(next));
    } catch {
      // Not remembered, but the toggle still applies.
    }
  };
  return [value, update] as const;
}

function DashboardShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useStoredFlag("aquifer-pulse.sidebar-collapsed");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { preferences } = usePreferences();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const current = NAV.find((item) => item.to === pathname) ?? NAV[0]!;
  const Icon = current.icon;
  const navigate = useNavigate();

  return (
    <div className="dashboard-shell">
      <aside
        className={cn(
          "dashboard-sidebar topo-texture",
          collapsed ? "dashboard-sidebar-collapsed" : "",
        )}
      >
        <div className="sidebar-head">
          <Brand compact={collapsed} />
          <button
            type="button"
            className="sidebar-collapse"
            onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
            title={collapsed ? "Expand navigation" : "Collapse navigation"}
          >
            {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
          </button>
        </div>
        <SidebarBody collapsed={collapsed} onSettings={() => setSettingsOpen(true)} />
      </aside>

      <div className="dashboard-main">
        <header className="dashboard-topbar">
          <div className="topbar-mobile-brand">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Open navigation">
                  <Menu />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="mobile-sidebar-sheet">
                <SheetTitle className="sr-only">AQUIFER PULSE navigation</SheetTitle>
                <Brand />
                <SidebarBody
                  onNavigate={() => setMobileOpen(false)}
                  onSettings={() => setSettingsOpen(true)}
                />
              </SheetContent>
            </Sheet>
            <Brand />
          </div>
          <div className="topbar-heading">
            <div className="breadcrumbs">
              <Link to="/">AQUIFER PULSE</Link>
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger aria-label="Switch screen">
                  <ChevronDown aria-hidden="true" />
                  <span>Workspace</span>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  {NAV.map((item) => (
                    <DropdownMenuItem key={item.to} onSelect={() => void navigate({ to: item.to })}>
                      <item.icon /> {item.label}
                      {item.to === pathname ? <Check className="ml-auto" /> : null}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            <p className="topbar-page-title" aria-hidden="true">
              <Icon />
              {current.label}
            </p>
          </div>
          <div className="topbar-actions">
            <GlobalSearch onSettings={() => setSettingsOpen(true)} />
            <Badge variant="outline" className="topbar-status">
              <span className="status-dot" /> Demo data
            </Badge>
            <TopbarAccount onSettings={() => setSettingsOpen(true)} />
          </div>
        </header>
        <main
          className="dashboard-content"
          data-density={preferences.compactMetrics ? "compact" : "comfortable"}
        >
          {children}
        </main>
      </div>
      <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
    </div>
  );
}

/** Client-side gate used when VITE_REQUIRE_AUTH=true. Data access is still enforced server-side. */
function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const navigate = useNavigate();

  useEffect(() => {
    if (status === "signedOut" && DASHBOARD_PATHS.has(pathname))
      void navigate({ to: "/login", search: { redirect: pathname }, replace: true });
  }, [status, pathname, navigate]);

  if (status !== "signedIn")
    return (
      <div className="route-loading" role="status">
        {status === "loading" ? "Checking your session…" : "Redirecting to sign in…"}
      </div>
    );
  return <>{children}</>;
}

function NotFoundComponent() {
  return (
    <div className="error-screen">
      <div className="error-card">
        <span className="eyebrow">AQUIFER PULSE · 404</span>
        <h1>We can’t find that view.</h1>
        <p>The page may have moved. The intelligence workspace is still right here.</p>
        <Link to="/" className="button-primary">
          Return to the landing page
        </Link>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="error-screen">
      <div className="error-card">
        <span className="eyebrow">AQUIFER PULSE · TEMPORARY INTERRUPTION</span>
        <h1>This view didn’t load.</h1>
        <p>Try again, or return to the landing page to continue exploring the demo.</p>
        <div className="error-actions">
          <button
            className="button-primary"
            onClick={() => {
              router.invalidate();
              reset();
            }}
          >
            Try again
          </button>
          <Link to="/" className="button-secondary">
            Go to landing page
          </Link>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "AQUIFER PULSE — Groundwater Intelligence" },
      {
        name: "description",
        content:
          "Know the water beneath. Predictive groundwater intelligence for clearer water decisions.",
      },
      { property: "og:title", content: "AQUIFER PULSE — Groundwater Intelligence" },
      {
        property: "og:description",
        content:
          "Know the water beneath. Predictive groundwater intelligence for clearer water decisions.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=Instrument+Serif:ital@0;1&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  return (
    <QueryClientProvider client={queryClient}>
      <Toaster position="top-right" richColors />
      <AuthProvider>
        <PreferencesProvider>
          {!DASHBOARD_PATHS.has(pathname) ? (
            <Outlet />
          ) : REQUIRE_AUTH ? (
            <RequireAuth>
              <DashboardShell>
                <Outlet />
              </DashboardShell>
            </RequireAuth>
          ) : (
            <DashboardShell>
              <Outlet />
            </DashboardShell>
          )}
        </PreferencesProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
