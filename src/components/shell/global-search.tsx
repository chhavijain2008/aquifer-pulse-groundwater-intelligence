import { useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { MapPin, Search } from "lucide-react";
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
import { matchStation } from "@/lib/aquifer/station-search";
import { NAV } from "@/lib/nav";

/** Topbar search across stations and workspace screens. Opens with "/" or Ctrl/Cmd+K. */
export function GlobalSearch() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const navigate = useNavigate();
  const snapshots = useMemo(() => (open ? allSnapshots() : []), [open]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = !!target?.closest("input, textarea, select, [contenteditable=true]");
      const shortcut =
        ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") ||
        (event.key === "/" && !typing);
      if (!shortcut) return;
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

  const q = query.trim().toLowerCase();
  const screens = q ? NAV.filter((item) => item.label.toLowerCase().includes(q)) : NAV;
  const stations = snapshots
    .filter((snap) => matchStation(snap, q))
    .sort((a, b) => b.risk.score - a.risk.score);

  return (
    <>
      <button
        type="button"
        className="topbar-search"
        onClick={() => setOpen(true)}
        aria-label="Search stations and screens"
        aria-keyshortcuts="/ Control+K Meta+K"
      >
        <Search />
        <span>Explore stations</span>
        <kbd>/</kbd>
      </button>
      <Dialog open={open} onOpenChange={change}>
        <DialogContent className="overflow-hidden p-0">
          <DialogTitle className="sr-only">Search stations and screens</DialogTitle>
          <DialogDescription className="sr-only">
            Search by district, state, aquifer, risk band or screen name.
          </DialogDescription>
          <Command shouldFilter={false}>
            <CommandInput
              value={query}
              onValueChange={setQuery}
              placeholder="District, state, aquifer, risk band or screen…"
            />
            <CommandList>
              <CommandEmpty>No stations or screens match “{query}”.</CommandEmpty>
              {stations.length ? (
                <CommandGroup heading={`Stations (${stations.length})`}>
                  {stations.map((snap) => (
                    <CommandItem
                      key={snap.region.id}
                      value={snap.region.id}
                      onSelect={() => {
                        change(false);
                        void navigate({
                          to: "/aquifer-intelligence",
                          search: { station: snap.region.id },
                        });
                      }}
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
              {screens.length ? (
                <CommandGroup heading="Screens">
                  {screens.map((item) => (
                    <CommandItem
                      key={item.to}
                      value={item.to}
                      onSelect={() => {
                        change(false);
                        void navigate({ to: item.to });
                      }}
                    >
                      <item.icon />
                      {item.label}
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
