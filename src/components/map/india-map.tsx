// Interactive India groundwater map — vanilla Leaflet with CARTO dark tiles,
// loaded dynamically so server-side rendering never touches `window`.
// Stations are shown as real points at district coordinates — values are never
// spread across districts. Circle size + colour encode the active layer.
import { useEffect, useMemo, useRef, useState } from "react";
import type * as LeafletNS from "leaflet";
import "leaflet/dist/leaflet.css";
import { Layers, Search, X, Crosshair, Info } from "lucide-react";
import { REGIONS } from "@/lib/aquifer/data";
import { LAYERS, layerColor, type LayerId, type StationSnapshot } from "@/lib/aquifer/app-data";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

const INDIA_CENTER: [number, number] = [22.8, 82];
const DEFAULT_ZOOM = 5;
const COMPACT_ZOOM = 4;

export interface IndiaMapProps {
  snapshots: StationSnapshot[];
  layer: LayerId;
  onLayerChange: (id: LayerId) => void;
  selectedId: string | null;
  onSelect: (id: string) => void;
  className?: string;
  /** A station to centre on, e.g. one opened from a link. */
  focus?: { lat: number; lng: number } | null;
  /** Overview mode: markers and zoom only, without search, layer picker or legend. */
  compact?: boolean;
}

interface MarkerEntry {
  marker: LeafletNS.CircleMarker;
  region: (typeof REGIONS)[number];
  snap: StationSnapshot;
  value: number;
  t: number;
}

export function IndiaMap({
  snapshots,
  layer,
  onLayerChange,
  selectedId,
  onSelect,
  className,
  focus,
  compact = false,
}: IndiaMapProps) {
  const def = LAYERS.find((l) => l.id === layer) ?? LAYERS[0]!;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletNS.Map | null>(null);
  const LRef = useRef<typeof LeafletNS | null>(null);
  const markersRef = useRef<MarkerEntry[]>([]);
  const layerGroupRef = useRef<LeafletNS.LayerGroup | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;

  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [showLayers, setShowLayers] = useState(false);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return REGIONS.filter(
      (r) => r.name.toLowerCase().includes(q) || r.state.toLowerCase().includes(q),
    ).slice(0, 6);
  }, [query]);

  const byId = useMemo(() => {
    const m = new Map<string, StationSnapshot>();
    for (const s of snapshots) m.set(s.region.id, s);
    return m;
  }, [snapshots]);

  const marks = useMemo(
    () =>
      REGIONS.flatMap((r) => {
        const snap = byId.get(r.id);
        if (!snap) return [];
        const value = def.value(snap);
        const [lo, hi] = def.domain;
        const t = def.id === "rain" ? (value + 20) / 40 : (value - lo) / (hi - lo);
        return [{ region: r, snap, value, t: Math.max(0, Math.min(1, t)) }];
      }),
    [byId, def],
  );

  // create map once, in the browser only
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = await import("leaflet").then(
        (module) => module.default,
        () => null,
      );
      if (!L) {
        if (!cancelled) setLoadError(true);
        return;
      }
      if (cancelled || !containerRef.current || mapRef.current) return;
      LRef.current = L;
      const map = L.map(containerRef.current, {
        center: INDIA_CENTER,
        zoom: compact ? COMPACT_ZOOM : DEFAULT_ZOOM,
        scrollWheelZoom: !compact,
        minZoom: 4,
        maxZoom: 12,
        zoomControl: false,
        attributionControl: true,
      });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 12,
      }).addTo(map);
      if (compact) {
        // The overview opens framed on every station.
        map.options.zoomSnap = 0.25;
        map.fitBounds(
          REGIONS.map((r) => [r.lat, r.lng] as [number, number]),
          { padding: [14, 14], animate: false },
        );
      } else {
        L.control.zoom({ position: "bottomright" }).addTo(map);
      }
      layerGroupRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
      setReady(true);
    })();
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      markersRef.current = [];
    };
  }, [attempt]);

  // redraw markers when data / layer / readiness change
  useEffect(() => {
    const L = LRef.current;
    const group = layerGroupRef.current;
    if (!ready || !L || !group) return;
    group.clearLayers();
    markersRef.current = [];
    for (const { region, snap, value, t } of marks) {
      const color = layerColor(def, snap);
      const selected = selectedRef.current === region.id;
      const marker = L.circleMarker([region.lat, region.lng], {
        radius: (compact ? 3 + t * 4 : 7 + t * 7) + (selected ? 3 : 0),
        color: selected ? "#20394D" : color,
        weight: selected ? 2.5 : 1.2,
        fillColor: color,
        fillOpacity: 0.82,
      });
      marker.bindTooltip(
        `<div style="line-height:1.35"><strong>${region.name}, ${region.state}</strong><br/>` +
          `${def.label}: ${Math.round(value * 10) / 10} ${def.unit}<br/>` +
          `<span style="opacity:.7">Risk: ${snap.risk.level} (${snap.risk.score})</span></div>`,
        { direction: "top", offset: L.point(0, -6), opacity: 1 },
      );
      marker.on("click", () => onSelectRef.current(region.id));
      marker.addTo(group);
      markersRef.current.push({ marker, region, snap, value, t });
    }
  }, [marks, def, ready, compact]);

  // selection ring without full redraw
  useEffect(() => {
    if (!ready) return;
    for (const { marker, region, snap, t } of markersRef.current) {
      const selected = selectedId === region.id;
      marker.setStyle({
        radius: 7 + t * 7 + (selected ? 3 : 0),
        color: selected ? "#20394D" : layerColor(def, snap),
        weight: selected ? 2.5 : 1.2,
      });
    }
  }, [selectedId, def, ready]);

  const moveTo = (center: [number, number], zoom: number) => {
    const animate = document.documentElement.dataset["reduceMotion"] !== "true";
    if (animate) mapRef.current?.flyTo(center, zoom, { duration: 0.8 });
    else mapRef.current?.setView(center, zoom, { animate: false });
  };

  const flyTo = (lat: number, lng: number) => {
    if (mapRef.current) moveTo([lat, lng], Math.max(mapRef.current.getZoom(), 7));
  };

  const resetView = () => moveTo(INDIA_CENTER, DEFAULT_ZOOM);

  useEffect(() => {
    if (ready && focus) flyTo(focus.lat, focus.lng);
  }, [ready, focus]);

  const choose = (r: (typeof REGIONS)[number]) => {
    onSelect(r.id);
    flyTo(r.lat, r.lng);
    setQuery("");
  };

  return (
    <div className={cn("relative overflow-hidden rounded-xl border border-border/70", className)}>
      <div ref={containerRef} className="h-full w-full" />
      {!ready ? (
        <div className="route-loading absolute inset-0 z-[900]" role="status">
          {loadError ? (
            <>
              The map could not load.
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setLoadError(false);
                  setAttempt((n) => n + 1);
                }}
              >
                Retry
              </Button>
            </>
          ) : (
            "Loading map…"
          )}
        </div>
      ) : null}

      {/* search */}
      {compact ? null : (
        <div className="map-search-control absolute left-3 top-3 z-[1000] w-56 sm:w-64">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && matches[0]) choose(matches[0]);
                if (e.key === "Escape") setQuery("");
              }}
              aria-label="Search stations by district or state"
              suppressHydrationWarning
              style={{}}
              placeholder="Search district or state…"
              className="bg-popover/95 pl-8 pr-12 text-sm shadow-md"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="map-clear-search absolute right-0.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label="Clear search"
              >
                <X className="size-3.5" />
              </button>
            ) : null}
          </div>
          {matches.length > 0 ? (
            <div className="mt-1 overflow-hidden rounded-lg border border-border bg-popover/95 shadow-lg">
              {matches.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => choose(r)}
                  className="flex min-h-11 w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-accent"
                >
                  <span>
                    <span className="font-medium">{r.name}</span>
                    <span className="ml-1 text-muted-foreground">· {r.state}</span>
                  </span>
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {r.lat.toFixed(1)}°N
                  </span>
                </button>
              ))}
            </div>
          ) : query.trim() ? (
            <p
              className="mt-1 rounded-lg border border-border bg-popover/95 px-3 py-2 text-xs text-muted-foreground shadow-lg"
              role="status"
            >
              No district or state matches “{query.trim()}”.
            </p>
          ) : null}
        </div>
      )}

      {/* layer control */}
      {compact ? null : (
        <div className="map-layer-control absolute right-3 top-3 z-[1000] w-52 sm:w-60">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11 w-full justify-between bg-popover/95 shadow-md"
            onClick={() => setShowLayers((v) => !v)}
          >
            <span className="flex items-center gap-2">
              <Layers className="size-3.5" /> {def.label}
            </span>
            <span className="text-[10px] text-muted-foreground">{showLayers ? "▲" : "▼"}</span>
          </Button>
          {showLayers ? (
            <div className="mt-1 overflow-hidden rounded-lg border border-border bg-popover/95 shadow-lg">
              {LAYERS.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => {
                    onLayerChange(l.id);
                    setShowLayers(false);
                  }}
                  className={cn(
                    "flex min-h-11 w-full flex-col gap-0.5 px-3 py-2 text-left text-xs hover:bg-accent",
                    l.id === layer && "bg-accent/80",
                  )}
                >
                  <span className="font-medium">{l.label}</span>
                  <span className="text-[10px] leading-snug text-muted-foreground">
                    {l.description}
                  </span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      )}

      {/* legend + reset */}
      {compact ? null : (
        <div className="absolute bottom-3 left-3 z-[1000] max-w-[230px] rounded-lg border border-border/70 bg-popover/90 p-2.5 shadow-md backdrop-blur">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-foreground/80">
              {def.label}
            </span>
            <button
              type="button"
              onClick={resetView}
              className="flex min-h-11 items-center gap-1 px-2 text-[10px] text-primary hover:underline"
            >
              <Crosshair className="size-3" /> Reset view
            </button>
          </div>
          <div
            className="h-1.5 w-full rounded-full"
            style={{
              background: `linear-gradient(to right, ${def.stops.map(([t, c]) => `${c} ${t * 100}%`).join(", ")})`,
            }}
          />
          <div className="mt-0.5 flex justify-between text-[9px] text-muted-foreground">
            <span>
              {def.domain[0]} {def.unit}
            </span>
            <span>
              {def.domain[1]} {def.unit}
            </span>
          </div>
          <p className="mt-1.5 flex items-start gap-1 text-[9px] leading-snug text-muted-foreground">
            <Info className="mt-px size-2.5 shrink-0" />
            {def.note}
          </p>
        </div>
      )}
    </div>
  );
}
