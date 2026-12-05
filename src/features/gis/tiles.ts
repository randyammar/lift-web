import type { StyleSpecification } from "maplibre-gl";
import { API_BASE, getSessionId } from "@/lib/api";

/**
 * EnsoMap.GetMapProvider for the web: the audience's "Provider" property chooses the base tiles.
 * Telerik's providers map onto the same public tile services (Bing quadkey tiles, ArcGIS Online services,
 * OpenStreetMap); "Offline" tiles come through the gateway (GisController.Tile), which knows the Director's
 * tile path. Anything unknown falls back to Bing road view, like WPF's default.
 */
export function tileUrls(provider: string | undefined): { tiles: string[]; attribution: string; maxzoom: number } {
  const arcgis = (service: string) => ({
    tiles: [`https://server.arcgisonline.com/ArcGIS/rest/services/${service}/MapServer/tile/{z}/{y}/{x}`],
    attribution: "Tiles © Esri",
    maxzoom: 19,
  });
  const bing = (kind: "r" | "a") => ({
    tiles: [0, 1, 2, 3].map((n) =>
      kind === "a"
        ? `https://ecn.t${n}.tiles.virtualearth.net/tiles/a{quadkey}.jpeg?g=1`
        : `https://ecn.t${n}.tiles.virtualearth.net/tiles/r{quadkey}.jpeg?g=1&mkt=en-US&shading=hill`,
    ),
    attribution: "© Microsoft",
    maxzoom: 19,
  });
  switch (provider) {
    case "Bing - AerialView":
      return bing("a");
    case "ArcGIS - Aerial":
      return arcgis("World_Imagery");
    case "ArcGIS - Physical":
      return arcgis("World_Physical_Map");
    case "ArcGIS - Shaded Relief":
      return arcgis("World_Shaded_Relief");
    case "ArcGIS - Street":
      return arcgis("World_Street_Map");
    case "ArcGIS - Terrain":
      return arcgis("World_Terrain_Base");
    case "ArcGIS - Topographic":
      return arcgis("World_Topo_Map");
    case "OpenStreetMap":
      return { tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"], attribution: "© OpenStreetMap contributors", maxzoom: 19 };
    case "Offline":
      return {
        tiles: [`${API_BASE}/api/gis/tile/{z}/{x}/{y}?sessionId=${encodeURIComponent(getSessionId())}`],
        attribution: "",
        maxzoom: 22,
      };
    case "Bing - RoadView":
    default:
      return bing("r");
  }
}

/** The providers MapCommandBar lets the user switch between. */
export const PROVIDERS = [
  "Bing - RoadView",
  "Bing - AerialView",
  "ArcGIS - Aerial",
  "ArcGIS - Physical",
  "ArcGIS - Shaded Relief",
  "ArcGIS - Street",
  "ArcGIS - Terrain",
  "ArcGIS - Topographic",
  "OpenStreetMap",
] as const;

const AERIAL = new Set(["Bing - AerialView", "ArcGIS - Aerial"]);

/**
 * Raster paint for the theme. In dark mode street-style tiles are inverted (brightness min / max swapped) and their
 * hues rotated back, which turns a light road map into a dark one with the same colours; aerial imagery is only dimmed.
 */
export function basePaint(provider: string | undefined, dark: boolean) {
  if (!dark) return {};
  if (provider && AERIAL.has(provider)) return { "raster-brightness-max": 0.8 };
  return { "raster-brightness-min": 1, "raster-brightness-max": 0.08, "raster-hue-rotate": 180, "raster-saturation": -0.35, "raster-contrast": 0.05 };
}

/** `background` (a resolved theme colour) shows wherever no tile is available (e.g. offline tiles missing). */
export function mapStyle(provider: string | undefined, dark = false, background?: string): StyleSpecification {
  const { tiles, attribution, maxzoom } = tileUrls(provider);
  return {
    version: 8,
    sources: { base: { type: "raster", tiles, tileSize: 256, attribution, maxzoom } },
    layers: [
      ...(background ? [{ id: "background", type: "background" as const, paint: { "background-color": background } }] : []),
      { id: "base", type: "raster", source: "base", paint: basePaint(provider, dark) },
    ],
  };
}

/** Telerik RadMap zoom level N shows 256px tile level N; MapLibre's zoom is one lower for the same view. */
export const telerikToMaplibreZoom = (z: number) => Math.max(0, z - 1);
export const maplibreToTelerikZoom = (z: number) => z + 1;

/** "lat, lng" (EnsoMap.CenterChanged) → [lng, lat], or null. */
export function parseCenter(text: string | undefined): [number, number] | null {
  if (!text) return null;
  const [a, b] = text.split(",").map((s) => Number(s.trim()));
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return [b, a];
}
