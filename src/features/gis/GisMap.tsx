import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Map, { Layer, Marker, Source, type MapRef } from "react-map-gl/maplibre";
import Supercluster from "supercluster";
import { Focus, Minus, Plus, RefreshCw } from "lucide-react";
import { setWorkerUrl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { apiGet } from "@/lib/api";
import { useTheme } from "@ds/theme/theme";
import { resolveToken, useTokens } from "@ds/theme/tokens";
import { useEnsoShellActions } from "@/enso/context";
import { useModules } from "@/enso/hooks";
import { selection, useSelectedAssets } from "@/shell/selection";
import { useShellNavigation } from "@/shell/navigation";
import { sameGuid, MODULES } from "@/shell/modules";
import { ViewLoading } from "@/shell/ViewFrame";
import type { ViewProps } from "@/shell/viewRegistry";
import { operatorWellsState, useOperatorWells } from "@/features/overview/overviewState";
import { GIS_ACTIONS, runTrigger, TRIGGERS, type ActionContext, type HoverCard } from "./actions";
import { kindOf } from "./markerKinds";
import { MarkerView, WellDetailsCard } from "./MarkerView";
import { mapStyle, maplibreToTelerikZoom, parseCenter, PROVIDERS, telerikToMaplibreZoom } from "./tiles";
import type { GisLayer, GisLayerCollection, GisMapData, GisMarker } from "./types";
import { useTranslation } from "react-i18next";
import { ThemedIcon } from "@/components/enso/ThemedIcon";
import { tx } from "@/lib/i18n";

// maplibre-gl 6 finds its worker next to its own module (import.meta.url). Bundled, that module is a hashed
// chunk in /assets and the worker isn't there ("Worker failed to load", blank map) — point it at the copied file.
setWorkerUrl(maplibreWorkerUrl);

type ContextMenuState = { x: number; y: number; marker: GisMarker } | null;
type HoverState = { marker: GisMarker; card: HoverCard; text?: string } | null;

const pointMarker = (m: GisMarker) => m.coordinates.length === 1;

function layerVisibleAtZoom(layer: GisLayer, telerikZoom: number) {
  // EnsoMapLayer.UpdateVisibilityBasedOnZoomRange — an unset range (0..0) means always.
  if (!layer.zoomRangeMin && !layer.zoomRangeMax) return true;
  return telerikZoom >= (layer.zoomRangeMin || 0) && telerikZoom <= (layer.zoomRangeMax || 99);
}

/**
 * Enso.GIS.UI.MainGISView / Enso.GIS.Common.UI.Map.EnsoMap — the LIFT background: the audience's map
 * provider, the user's layer collections (with per-layer zoom ranges, clustering on dynamic layers,
 * selectable markers), marker triggers and context menus, Reset Zoom (right-click: Reload Map), the
 * provider / zoom bars, the mouse location readout and the "Layers:" legend.
 */
export default function GisMap(_: ViewProps) {
  const { t } = useTranslation();
  const { data, isLoading, refetch, isFetching } = useQuery<GisMapData>({ queryKey: ["gis", "map"], queryFn: () => apiGet("/api/gis/map"), staleTime: Infinity });
  const mapRef = useRef<MapRef>(null);
  const nav = useShellNavigation();
  const shell = useEnsoShellActions();
  const { data: modules } = useModules();
  const moduleAvailable = useCallback((guid: string) => !!modules?.modules.some((m) => sameGuid(m.guid, guid)), [modules]);
  const selected = useSelectedAssets();

  const props = data?.properties ?? {};
  const [provider, setProvider] = useState<string | undefined>(undefined);
  const activeProvider = provider ?? props.Provider;
  const dark = useTheme().theme === "dark";
  const { resolve, version: themeVersion } = useTokens();
  const style = useMemo(() => mapStyle(activeProvider, dark, resolve("muted")), [activeProvider, dark, themeVersion]); // eslint-disable-line react-hooks/exhaustive-deps
  const minZoom = Number(props.MinZoomLevel) || 1;
  const maxZoom = Number(props.MaxZoomLevel) || 12;
  const levelsOut = Number(props.NumberOfLevelsToZoomOutOnDefaultView) || 0;
  const multiSelect = props.SelectionMode === "Multiple";

  const [zoom, setZoom] = useState(Number(props.InitialZoomLevel) || 6);
  const [bounds, setBounds] = useState<[number, number, number, number] | null>(null);
  const [mouse, setMouse] = useState<{ lat: number; lng: number } | null>(null);
  const [hiddenCollections, setHiddenCollections] = useState<Set<number> | null>(null);
  const [menu, setMenu] = useState<ContextMenuState>(null);
  const [hover, setHover] = useState<HoverState>(null);
  const [resetMenu, setResetMenu] = useState<{ x: number; y: number } | null>(null);

  const collections = useMemo(() => data?.layerCollections ?? [], [data]);
  const hidden = hiddenCollections ?? new Set(collections.filter((c) => !c.isInitiallyVisible).map((c) => c.id));

  // LoadMapLayers(operatorAssets): after an operator is picked (Valiant), only its wells' markers.
  const operatorWells = useOperatorWells();
  const allMarkers = useMemo(
    () =>
      collections.flatMap((c) =>
        c.layers.flatMap((l) => l.markers.filter((m) => !operatorWells || (!!m.asset && operatorWells.includes(m.asset.name))).map((m) => ({ m, l, c }))),
      ),
    [collections, operatorWells],
  );

  // ---- best view (EnsoMap.SetBestView: every POI, zoomed out NumberOfLevelsToZoomOutOnDefaultView) ----
  const fitAll = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const points = allMarkers.flatMap(({ m }) => m.coordinates);
    if (!points.length) {
      const center = parseCenter(props.InitialCenter);
      if (center) map.jumpTo({ center, zoom: telerikToMaplibreZoom(Number(props.InitialZoomLevel) || 6) });
      return;
    }
    let minLat = Infinity, minLng = Infinity, maxLat = -Infinity, maxLng = -Infinity;
    for (const [lat, lng] of points) {
      minLat = Math.min(minLat, lat); maxLat = Math.max(maxLat, lat);
      minLng = Math.min(minLng, lng); maxLng = Math.max(maxLng, lng);
    }
    const pad = 0.005;
    const camera = map.cameraForBounds([[minLng - pad, minLat - pad], [maxLng + pad, maxLat + pad]], { padding: 40 });
    if (!camera) return;
    const z = Math.min(telerikToMaplibreZoom(maxZoom), (camera.zoom ?? 0) - levelsOut);
    map.jumpTo({ center: camera.center, zoom: Math.max(telerikToMaplibreZoom(minZoom), z) });
  }, [allMarkers, props.InitialCenter, props.InitialZoomLevel, maxZoom, minZoom, levelsOut]);

  const fitAllRef = useRef(fitAll);
  fitAllRef.current = fitAll;
  useEffect(() => {
    if (operatorWells && mapRef.current) fitAllRef.current();
  }, [operatorWells]);

  const fitted = useRef(false);
  useEffect(() => {
    if (!data || fitted.current || !mapRef.current) return;
    fitted.current = true;
    fitAll();
  }, [data, fitAll]);

  const bringIntoView = useCallback((m: GisMarker) => {
    const map = mapRef.current;
    if (!map || !m.coordinates.length) return;
    const [lat, lng] = m.coordinates[0];
    map.flyTo({ center: [lng, lat], zoom: Math.max(map.getZoom(), telerikToMaplibreZoom(maxZoom) - levelsOut - 1), duration: 800 });
  }, [maxZoom, levelsOut]);

  // ---- selection (EnsoMap.OnSelectionChanged: one per layer collection unless multiple) ----
  const select = useCallback(
    (m: GisMarker) => {
      const owner = allMarkers.find((x) => x.m === m);
      if (!owner || !owner.l.isSelectable || !m.asset) return;
      if (multiSelect) {
        selection.set([...selection.get().filter((n) => n !== m.asset!.name), m.asset.name]);
        return;
      }
      const sameCollection = new Set(owner.c.layers.flatMap((l) => l.markers.map((x) => x.asset?.name).filter(Boolean) as string[]));
      selection.set([...selection.get().filter((n) => !sameCollection.has(n)), m.asset.name]);
    },
    [allMarkers, multiSelect],
  );

  // SelectAssetAndBringIntoView (overlay search): EnsoMap.SelectMarkerAndBringIntoView selects the marker —
  // which replaces the previous selection in its collection — and centres it.
  useEffect(
    () =>
      selection.onBringIntoView((name) => {
        const hit = allMarkers.find(({ m }) => m.asset?.name === name);
        if (!hit) return;
        select(hit.m);
        bringIntoView(hit.m);
      }),
    [allMarkers, bringIntoView, select],
  );

  const ctxBase = useCallback(
    (marker: GisMarker): Omit<ActionContext, "actionText"> => ({
      marker,
      select,
      loadModuleView: nav.loadModuleView,
      bringIntoView,
      showHoverCard: (mk, card, text) => setHover({ marker: mk, card, text }),
      hideHoverCard: (mk) => setHover((h) => (h?.marker === mk ? null : h)),
      openAssetProperties: shell.openAssetProperties,
      openAssetAlarms: shell.openAssetAlarms,
      openTextWindow: shell.openTextWindow,
      moduleAvailable,
    }),
    [select, nav.loadModuleView, bringIntoView, shell, moduleAvailable],
  );

  // ---- clustering of dynamic layers (Telerik ClusteringEnabled, off at MaxZoomLevel) ----
  const telerikZoom = maplibreToTelerikZoom(zoom);
  const visibleLayers = useMemo(
    () => collections.filter((c) => !hidden.has(c.id)).flatMap((c) => c.layers.filter((l) => layerVisibleAtZoom(l, telerikZoom)).map((l) => ({ l, c }))),
    [collections, hidden, telerikZoom],
  );
  const clusterIndexes = useMemo(() => {
    const result: Record<number, Supercluster<{ markerId: number }>> = {};
    for (const { l } of visibleLayers) {
      if (!l.isDynamic) continue;
      const index = new Supercluster<{ markerId: number }>({ radius: 50, maxZoom: telerikToMaplibreZoom(maxZoom) - 1 });
      index.load(
        l.markers
          .filter((m) => pointMarker(m) && kindOf(m.markerType).family !== "point")
          .map((m) => ({ type: "Feature", properties: { markerId: m.id }, geometry: { type: "Point", coordinates: [m.coordinates[0][1], m.coordinates[0][0]] } })),
      );
      result[l.id] = index;
    }
    return result;
  }, [visibleLayers, maxZoom]);

  const renderedMarkers = useMemo(() => {
    const out: ({ kind: "marker"; marker: GisMarker } | { kind: "cluster"; id: string; lng: number; lat: number; count: number; layerId: number; clusterId: number })[] = [];
    for (const { l } of visibleLayers) {
      const index = clusterIndexes[l.id];
      if (index && bounds && telerikZoom < maxZoom) {
        for (const f of index.getClusters(bounds, Math.floor(zoom))) {
          const [lng, lat] = f.geometry.coordinates;
          const p = f.properties as { cluster?: boolean; cluster_id?: number; point_count?: number; markerId?: number };
          if (p.cluster) out.push({ kind: "cluster", id: `${l.id}-c${p.cluster_id}`, lng, lat, count: p.point_count ?? 0, layerId: l.id, clusterId: p.cluster_id! });
          else {
            const m = l.markers.find((x) => x.id === p.markerId);
            if (m) out.push({ kind: "marker", marker: m });
          }
        }
      } else {
        for (const m of l.markers) if (pointMarker(m) && kindOf(m.markerType).family !== "point") out.push({ kind: "marker", marker: m });
      }
    }
    return out;
  }, [visibleLayers, clusterIndexes, bounds, zoom, telerikZoom, maxZoom]);

  // ---- shapes (Point / Line / Polygon / Border markers) ----
  const shapes = useMemo(() => {
    const features: GeoJSON.Feature[] = [];
    for (const { l } of visibleLayers) {
      for (const m of l.markers) {
        const family = kindOf(m.markerType).family;
        const stroke = m.properties.Stroke?.value ?? resolveToken("neutral");
        const fill = m.properties.Fill?.value ?? "transparent";
        const width = Number(m.properties.StrokeThickness?.value ?? m.properties.Size?.value) || 2;
        const coords = m.coordinates.map(([lat, lng]) => [lng, lat]);
        if (family === "point" && coords.length)
          features.push({ type: "Feature", properties: { kind: "point", stroke: cssColor(stroke), width }, geometry: { type: "Point", coordinates: coords[0] } });
        else if ((family === "line" || family === "border") && coords.length > 1)
          features.push({ type: "Feature", properties: { kind: "line", stroke: cssColor(stroke), width }, geometry: { type: "LineString", coordinates: coords } });
        else if (family === "polygon" && coords.length > 2)
          features.push({ type: "Feature", properties: { kind: "polygon", stroke: cssColor(stroke), fill: cssColor(fill), width }, geometry: { type: "Polygon", coordinates: [[...coords, coords[0]]] } });
      }
    }
    return { type: "FeatureCollection", features } as GeoJSON.FeatureCollection;
  }, [visibleLayers]);

  const updateBounds = () => {
    const map = mapRef.current;
    if (!map) return;
    const b = map.getBounds();
    setBounds([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]);
    setZoom(map.getZoom());
  };

  if (isLoading) return <ViewLoading />;
  const center = parseCenter(props.InitialCenter) ?? [0, 0];

  return (
    <div className="pointer-events-auto absolute inset-0" data-testid="gis-map" onClick={() => setMenu(null)}>
      <Map
        ref={mapRef}
        mapStyle={style}
        initialViewState={{ longitude: center[0], latitude: center[1], zoom: telerikToMaplibreZoom(Number(props.InitialZoomLevel) || 6) }}
        minZoom={telerikToMaplibreZoom(minZoom)}
        maxZoom={telerikToMaplibreZoom(maxZoom)}
        attributionControl={{ compact: true }}
        dragRotate={false}
        onLoad={() => {
          updateBounds();
          if (data && !fitted.current) {
            fitted.current = true;
            fitAll();
          }
        }}
        onMoveEnd={updateBounds}
        onMouseMove={(e) => setMouse({ lat: e.lngLat.lat, lng: e.lngLat.lng })}
        style={{ position: "absolute", inset: 0 }}
      >
        <Source id="gis-shapes" type="geojson" data={shapes}>
          <Layer id="gis-polygons" type="fill" filter={["==", ["get", "kind"], "polygon"]} paint={{ "fill-color": ["get", "fill"], "fill-outline-color": ["get", "stroke"] }} />
          <Layer id="gis-lines" type="line" filter={["in", ["get", "kind"], ["literal", ["line", "polygon"]]]} paint={{ "line-color": ["get", "stroke"], "line-width": ["get", "width"] }} />
          <Layer id="gis-points" type="circle" filter={["==", ["get", "kind"], "point"]} paint={{ "circle-color": ["get", "stroke"], "circle-radius": ["/", ["get", "width"], 2] }} />
        </Source>

        {renderedMarkers.map((r) =>
          r.kind === "cluster" ? (
            <Marker key={r.id} longitude={r.lng} latitude={r.lat} anchor="center">
              <button
                title={`${r.count} items`}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground shadow-lg ring-4 ring-primary/30 transition-transform hover:scale-110"
                onClick={(e) => {
                  e.stopPropagation();
                  const index = clusterIndexes[r.layerId];
                  const z = index.getClusterExpansionZoom(r.clusterId);
                  mapRef.current?.flyTo({ center: [r.lng, r.lat], zoom: z, duration: 500 });
                }}
              >
                {r.count}
              </button>
            </Marker>
          ) : (
            <Marker key={r.marker.id} longitude={r.marker.coordinates[0][1]} latitude={r.marker.coordinates[0][0]} anchor="top">
              <div
                data-marker={r.marker.asset?.name ?? r.marker.name}
                onClick={(e) => {
                  e.stopPropagation();
                  setMenu(null);
                  select(r.marker);
                  runTrigger(TRIGGERS.LeftMouseClick, ctxBase(r.marker));
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  runTrigger(TRIGGERS.LeftMouseDoubleClick, ctxBase(r.marker));
                }}
                onMouseEnter={() => runTrigger(TRIGGERS.MouseHover, ctxBase(r.marker))}
                onMouseLeave={() => runTrigger(TRIGGERS.MouseHover, ctxBase(r.marker), true)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  runTrigger(TRIGGERS.RightMouseClick, ctxBase(r.marker));
                  const rect = (e.currentTarget.closest("[data-testid=gis-map]") as HTMLElement).getBoundingClientRect();
                  setMenu({ x: e.clientX - rect.left, y: e.clientY - rect.top, marker: r.marker });
                }}
              >
                <MarkerView marker={r.marker} selected={!!r.marker.asset && selected.includes(r.marker.asset.name)} />
              </div>
              {hover?.marker === r.marker && <HoverCardView hover={hover} monitoringAvailable={moduleAvailable(MODULES.ESP_MONITORING)} optimizationAvailable={moduleAvailable(MODULES.ESP_OPTIMIZATION)} />}
            </Marker>
          ),
        )}
      </Map>

      {/* Reset Zoom (right-click → Reload Map) */}
      <button
        className="ds-panel absolute left-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-xl text-primary transition-transform hover:scale-105"
        title={t("Gis_ResetZoom")}
        onClick={fitAll}
        onContextMenu={(e) => {
          e.preventDefault();
          setResetMenu({ x: e.clientX, y: e.clientY });
        }}
      >
        <Focus className="h-5 w-5" />
      </button>
      {resetMenu && (
        <div className="fixed z-[950] rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-xl animate-in fade-in-0 zoom-in-95 duration-150" style={{ left: resetMenu.x, top: resetMenu.y }} onMouseLeave={() => setResetMenu(null)}>
          <button
            className="flex w-full items-center gap-2 rounded-md px-3 py-1.5 hover:bg-accent"
            onClick={() => {
              setResetMenu(null);
              fitted.current = false;
              operatorWellsState.set(null);
              void refetch();
            }}
          >
            <RefreshCw className="h-4 w-4 text-muted-foreground" /> {t("Gis_ReloadMap")}
          </button>
        </div>
      )}

      {/* Bottom controls: provider, zoom, mouse location; Layers legend */}
      <div className="ds-panel absolute bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full py-1 pl-2 pr-1">
        {mouse && (
          <span className="pointer-events-none w-[150px] text-center font-mono text-[10px] tabular-nums text-muted-foreground">
            {mouse.lat.toFixed(6)}, {mouse.lng.toFixed(6)}
          </span>
        )}
        <select
          title={t("Gis_MapMode")}
          className="ds-input h-7 w-auto rounded-full text-[11px]"
          value={activeProvider ?? "Bing - RoadView"}
          onChange={(e) => setProvider(e.target.value)}
        >
          {[...new Set([...(props.Provider === "Offline" ? ["Offline"] : []), ...PROVIDERS])].map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <div className="flex items-center">
          <button title={t("Gis_ZoomIn")} className="ds-icon-button h-7 w-7 rounded-full" onClick={() => mapRef.current?.zoomIn()}>
            <Plus className="h-4 w-4" />
          </button>
          <button title={t("Gis_ZoomOut")} className="ds-icon-button h-7 w-7 rounded-full" onClick={() => mapRef.current?.zoomOut()}>
            <Minus className="h-4 w-4" />
          </button>
        </div>
      </div>
      <LayersLegend
        collections={collections}
        hidden={hidden}
        onToggle={(id, visible) => {
          const next = new Set(hidden);
          if (visible) next.delete(id);
          else next.add(id);
          setHiddenCollections(next);
        }}
      />
      {isFetching && !isLoading && <div className="ds-panel absolute left-1/2 top-3 -translate-x-1/2 rounded-full px-3 py-1 text-[11px]">{t("Common_Loading")}</div>}

      {menu && (
        <MarkerContextMenu
          menu={menu}
          ctx={ctxBase(menu.marker)}
          onClose={() => setMenu(null)}
          moduleAvailable={moduleAvailable}
        />
      )}
    </div>
  );
}

function cssColor(value: string) {
  const hex = value.trim().replace(/^#/, "");
  if (hex.length === 8) {
    const a = parseInt(hex.slice(0, 2), 16) / 255;
    return `rgba(${parseInt(hex.slice(2, 4), 16)}, ${parseInt(hex.slice(4, 6), 16)}, ${parseInt(hex.slice(6, 8), 16)}, ${a.toFixed(3)})`;
  }
  return value.startsWith("#") || /^[a-z]+$/i.test(value) ? value : `#${hex}`;
}

/** The "Layers:" legend: one checkbox per layer collection with its marker icon. */
function LayersLegend({ collections, hidden, onToggle }: { collections: GisLayerCollection[]; hidden: Set<number>; onToggle: (id: number, visible: boolean) => void }) {
  const { t } = useTranslation();
  if (!collections.length) return null;
  return (
    <div className="ds-panel absolute bottom-6 right-2 flex items-center gap-2 rounded-full px-3 py-1 text-[11px] text-foreground">
      <span className="text-muted-foreground">{t("Gis_Layers")}</span>
      <div className="flex flex-wrap items-center gap-2">
        {collections.map((c) => {
          const first = c.layers.flatMap((l) => l.markers)[0];
          const icon = first ? kindOf(first.markerType).icon : undefined;
          return (
            <label key={c.id} className="flex cursor-pointer items-center gap-1">
              <input type="checkbox" className="accent-primary" checked={!hidden.has(c.id)} onChange={(e) => onToggle(c.id, e.target.checked)} />
              {icon && <img src={icon} alt="" className="max-h-4 max-w-4 dark:invert" />}
              <span>{c.displayName ?? c.name}</span>
            </label>
          );
        })}
      </div>
    </div>
  );
}

/** MapMarkerContextMenu: View Properties / View Documents / View Alarms, then the marker type's items. */
function MarkerContextMenu({
  menu,
  ctx,
  onClose,
  moduleAvailable,
}: {
  menu: NonNullable<ContextMenuState>;
  ctx: Omit<ActionContext, "actionText">;
  onClose: () => void;
  moduleAvailable: (guid: string) => boolean;
}) {
  const { t } = useTranslation();
  const kind = kindOf(menu.marker.markerType);
  const items: { label: string; icon: string; enabled: boolean; run: () => void }[] = [];
  if (kind.systemMenu && menu.marker.asset) {
    const name = menu.marker.asset.name;
    items.push({ label: t("Gis_ViewProperties"), icon: "/lift/gis/properties.png", enabled: true, run: () => { ctx.select(menu.marker); ctx.openAssetProperties?.(name); } });
    items.push({ label: t("Gis_ViewDocuments"), icon: "/lift/gis/document.png", enabled: moduleAvailable(MODULES.KNOWLEDGE_MANAGEMENT), run: () => ctx.loadModuleView(MODULES.KNOWLEDGE_MANAGEMENT, 0, { asset: name }) });
    items.push({ label: t("Gis_ViewAlarms"), icon: "/lift/overview/alarm.png", enabled: true, run: () => { ctx.select(menu.marker); ctx.openAssetAlarms?.(name); } });
  }
  for (const item of kind.menu ?? []) {
    items.push({
      label: tx(item.label),
      icon: item.icon,
      enabled: !item.module || moduleAvailable(item.module),
      run: () => runAction(item.action, ctx),
    });
  }
  if (!items.length) return null;
  return (
    <div
      role="menu"
      className="absolute z-[950] min-w-[210px] rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-xl animate-in fade-in-0 zoom-in-95 duration-150"
      style={{ left: menu.x, top: menu.y }}
      onClick={(e) => e.stopPropagation()}
    >
      {items.map((it) => (
        <button
          key={it.label}
          role="menuitem"
          disabled={!it.enabled}
          className="flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-left hover:bg-accent disabled:opacity-40"
          onClick={() => {
            onClose();
            it.run();
          }}
        >
          <ThemedIcon src={it.icon} className="text-muted-foreground" />
          {it.label}
        </button>
      ))}
    </div>
  );
}

function runAction(actionName: string, ctx: Omit<ActionContext, "actionText">) {
  GIS_ACTIONS[actionName]?.execute(ctx); // the same implementations the configured triggers use
}

/** ShowWellInfo / ShowFacilityInfo / ShowMeasurementWindowAction overlays under the marker. */
function HoverCardView({ hover, monitoringAvailable, optimizationAvailable }: { hover: NonNullable<HoverState>; monitoringAvailable: boolean; optimizationAvailable: boolean }) {
  const { t } = useTranslation();
  if (hover.card === "well")
    return (
      <div className="absolute left-[-70px] top-full z-20 mt-1">
        <WellDetailsCard marker={hover.marker} monitoringAvailable={monitoringAvailable} optimizationAvailable={optimizationAvailable} />
      </div>
    );
  if (hover.card === "facility") {
    // FacilityDetailsComponent: the marker's XCoordinate / YCoordinate (the gateway's [x, y]).
    const [x, y] = hover.marker.coordinates[0] ?? [0, 0];
    return (
      <div className="absolute left-[-70px] top-full z-20 mt-1 w-[210px] rounded-lg border border-border bg-popover/95 p-1.5 text-[11px] text-popover-foreground shadow-lg backdrop-blur animate-in fade-in-0 slide-in-from-top-1 duration-200">
        <div className="font-semibold text-primary">{hover.marker.asset?.displayName ?? hover.marker.name}</div>
        <div>
          <span className="font-semibold">{t("Gis_XCoordinate")}</span> {x}
        </div>
        <div>
          <span className="font-semibold">{t("Gis_YCoordinate")}</span> {y}
        </div>
      </div>
    );
  }
  return (
    <div className="absolute left-1/2 top-full z-20 mt-1 -translate-x-1/2 whitespace-pre rounded-lg border border-border bg-popover/95 px-2 py-1 text-[11px] text-popover-foreground shadow-lg backdrop-blur animate-in fade-in-0 slide-in-from-top-1 duration-200">
      {hover.text ?? ""}
    </div>
  );
}
