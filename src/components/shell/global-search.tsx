import { useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  Droplets,
  Home,
  Layers,
  LogIn,
  LogOut,
  Map as MapIcon,
  MapPin,
  Search,
  Settings2,
  SlidersHorizontal,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import { useSignOut } from "@/components/shell/account-menu";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { allSnapshots } from "@/lib/aquifer/app-data";
import { matchesTerms, matchStation } from "@/lib/aquifer/station-search";
import { useAuth } from "@/lib/auth/auth-context";
import { searchLayers, searchPages, searchStates } from "@/lib/search";

const STATION_TOOLS = [
  { to: "/forecast-lab", label: "Forecast", icon: Activity },
  { to: "/scenario-simulator", label: "Scenario", icon: SlidersHorizontal },
  { to: "/extraction-optimiser", label: "Optimise", icon: Droplets },
] as const;

/** Topbar search across stations, monitoring data and pages. Opens with "/" or Ctrl/Cmd+K. */
export function GlobalSearch({ onSettings }: { onSettings: () => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const navigate = useNavigate();
  const { status } = useAuth();
  const signOut = useSignOut();
  const snapshots = useMemo(() => (open ? allSnapshots() : []), [open]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = !!target?.closest("input, textarea, select, [contenteditable=true]");
      const shortcut =
        ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") ||
        (event.key === "/" && !typing);
      // Never stack the search on top of another dialog such as Settings.
      if (!shortcut || document.querySelector("[role=dialog]")) return;
      event.preventDefault();
      setOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const change = (next: boolean) => {
    setOpen(next);
    if (!next) setQuery("");
  };

  const q = query.trim();
  const stations = snapshots
    .filter((snap) => matchStation(snap, q))
    .sort((a, b) => b.risk.score - a.risk.score);
  // Shortcuts into the per-station tools, once the query is specific enough to mean a station.
  const toolStations = q && stations.length <= 3 ? stations : [];
  const pages = searchPages(q);
  const layers = searchLayers(q);
  const states = searchStates(snapshots, q);

  const go = (run: () => unknown) => () => {
    change(false);
    void run();
  };

  const actions: { label: string; keywords: string; icon: LucideIcon; run: () => unknown }[] = [
    {
      label: "Settings",
      keywords: "preferences account profile password email",
      icon: Settings2,
      run: onSettings,
    },
    {
      label: "Home page",
      keywords: "landing about",
      icon: Home,
      run: () => navigate({ to: "/" }),
    },
    ...(status === "signedIn"
      ? [{ label: "Sign out", keywords: "log out account", icon: LogOut, run: signOut }]
      : status === "signedOut"
        ? [
            {
              label: "Sign in",
              keywords: "log in account",
              icon: LogIn,
              run: () => navigate({ to: "/login" }),
            },
            {
              label: "Create an account",
              keywords: "sign up register",
              icon: UserPlus,
              run: () => navigate({ to: "/signup" }),
            },
          ]
        : []),
  ].filter((action) => matchesTerms(`${action.label} ${action.keywords}`, q));

  return (
    <>
      <button
        type="button"
        className="topbar-search"
        onClick={() => setOpen(true)}
        aria-label="Search stations, data and pages"
        aria-keyshortcuts="/ Control+K Meta+K"
      >
        <Search />
        <span>Explore stations</span>
        <kbd>/</kbd>
      </button>
      <Dialog open={open} onOpenChange={change}>
        <DialogContent className="overflow-hidden p-0">
          <DialogTitle className="sr-only">Search stations, data and pages</DialogTitle>
          <DialogDescription className="sr-only">
            Search by district, state, aquifer, risk band, measurement or page name.
          </DialogDescription>
          <Command shouldFilter={false}>
            <CommandInput
              value={query}
              onValueChange={setQuery}
              placeholder="District, state, aquifer, measurement or page…"
            />
            <CommandList>
              <CommandEmpty>Nothing matches “{query}”.</CommandEmpty>
              {stations.length ? (
                <CommandGroup heading={`Stations (${stations.length})`}>
                  {stations.map((snap) => (
                    <CommandItem
                      key={snap.region.id}
                      value={snap.region.id}
                      onSelect={go(() =>
                        navigate({
                          to: "/aquifer-intelligence",
                          search: { station: snap.region.id },
                        }),
                      )}
                    >
                      <MapPin />
                      <span>
                        {snap.region.name}, {snap.region.state}
                      </span>
                      <span className="ml-auto text-xs text-muted-foreground">
                        {snap.risk.level} · {snap.risk.score}
                      </span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              ) : null}
              {toolStations.length ? (
                <CommandGroup heading="Station tools">
                  {toolStations.flatMap((snap) =>
                    STATION_TOOLS.map((tool) => (
                      <CommandItem
                        key={`${tool.to}:${snap.region.id}`}
                        value={`${tool.to}:${snap.region.id}`}
                        onSelect={go(() =>
                          navigate({ to: tool.to, search: { station: snap.region.id } }),
                        )}
                      >
                        <tool.icon />
                        {tool.label}: {snap.region.name}
                      </CommandItem>
                    )),
                  )}
                </CommandGroup>
              ) : null}
              {pages.length ? (
                <CommandGroup heading="Pages">
                  {pages.map((item) => (
                    <CommandItem
                      key={item.to}
                      value={item.to}
                      onSelect={go(() => navigate({ to: item.to }))}
                    >
                      <item.icon />
                      {item.label}
                    </CommandItem>
                  ))}
                </CommandGroup>
              ) : null}
              {layers.length ? (
                <CommandGroup heading="Monitoring data">
                  {layers.map((layer) => (
                    <CommandItem
                      key={layer.id}
                      value={`layer:${layer.id}`}
                      onSelect={go(() =>
                        navigate({ to: "/aquifer-intelligence", search: { layer: layer.id } }),
                      )}
                    >
                      <Layers />
                      {layer.label} on the map
                    </CommandItem>
                  ))}
                </CommandGroup>
              ) : null}
              {states.length ? (
                <CommandGroup heading="Regions">
                  {states.map(({ state, count }) => (
                    <CommandItem
                      key={state}
                      value={`state:${state}`}
                      onSelect={go(() =>
                        navigate({ to: "/aquifer-intelligence", search: { q: state } }),
                      )}
                    >
                      <MapIcon />
                      {state}
                      <span className="ml-auto text-xs text-muted-foreground">
                        {count} {count === 1 ? "station" : "stations"}
                      </span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              ) : null}
              {actions.length ? (
                <CommandGroup heading="Account and app">
                  {actions.map((action) => (
                    <CommandItem
                      key={action.label}
                      value={`action:${action.label}`}
                      onSelect={go(action.run)}
                    >
                      <action.icon />
                      {action.label}
                    </CommandItem>
                  ))}
                </CommandGroup>
              ) : null}
            </CommandList>
          </Command>
        </DialogContent>
      </Dialog>
    </>
  );
}
