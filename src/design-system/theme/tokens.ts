import { useMemo, useSyncExternalStore } from "react";

/**
 * Runtime access to the colour tokens of styles/tokens.css — the only place colours are defined.
 *
 * - DOM / SVG / inline styles: `tokenColor("status-up")` → `hsl(var(--status-up))`, which follows theme changes by itself.
 * - Canvas (ECharts, uPlot, MapLibre) cannot resolve CSS variables: use `useTokens()` and call `resolve("chart-1")`,
 *   which returns a concrete colour and re-renders the caller when the theme or accent changes.
 */
export type TokenName =
  | "background" | "foreground" | "card" | "card-foreground" | "popover" | "muted" | "muted-foreground" | "border" | "input"
  | "overlay" | "primary" | "primary-foreground" | "accent" | "ring" | "brand-2"
  | "success" | "danger" | "warning" | "caution" | "info" | "neutral" | "value-flash"
  | "status-up" | "status-down" | "status-comm" | "status-failed"
  | "severity-very-critical" | "severity-critical" | "severity-urgent" | "severity-information" | "severity-none"
  | "risk-low" | "risk-normal" | "risk-significant" | "risk-high" | "risk-severe"
  | "oil" | "water" | "gas" | "total" | "opportunity" | "optimum" | "region" | "field"
  | "chart-1" | "chart-2" | "chart-3" | "chart-4" | "chart-5" | "chart-6" | "chart-7" | "chart-8"
  | "chart-ink" | "chart-grid" | "chart-crosshair";

/** CSS colour that tracks the token (for style={{ color }} / SVG fill). */
export function tokenColor(name: TokenName, alpha?: number): string {
  return alpha === undefined ? `hsl(var(--${name}))` : `hsl(var(--${name}) / ${alpha})`;
}

/** Concrete colour of a token right now (canvas). Triplets may carry their own alpha ("0 0% 100% / 0.08"). */
export function resolveToken(name: TokenName, alpha?: number): string {
  if (typeof document === "undefined") return "transparent";
  const raw = getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
  if (!raw) return "transparent";
  // Comma syntax: ECharts' colour parser (zrender) cannot read "hsl(h s% l% / a)", so hover colours came out empty.
  const [hsl, own] = raw.split("/").map((s) => s.trim());
  const [h, s, l] = hsl.split(/[\s,]+/);
  const a = own ?? alpha;
  return a === undefined ? `hsl(${h}, ${s}, ${l})` : `hsla(${h}, ${s}, ${l}, ${a})`;
}

// ---- theme version: bumps whenever <html>'s class (light/dark) or data-color-theme changes ----------------
let version = 0;
const listeners = new Set<() => void>();
let observer: MutationObserver | null = null;

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!observer && typeof MutationObserver !== "undefined" && typeof document !== "undefined") {
    observer = new MutationObserver(() => {
      version++;
      listeners.forEach((l) => l());
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-color-theme", "style"] });
  }
  return () => {
    listeners.delete(listener);
  };
}

/** Changes whenever the resolved token values may have changed. */
export function useThemeVersion() {
  return useSyncExternalStore(subscribe, () => version, () => 0);
}

/** `resolve(name)` gives concrete colours for canvases; the hook re-renders on theme / accent changes. */
export function useTokens() {
  const v = useThemeVersion();
  return useMemo(() => {
    const cache = new Map<string, string>();
    const resolve = (name: TokenName, alpha?: number) => {
      const key = `${name}|${alpha ?? ""}`;
      let c = cache.get(key);
      if (c === undefined) cache.set(key, (c = resolveToken(name, alpha)));
      return c;
    };
    return { resolve, version: v, series: (i: number) => seriesColorAt(i, resolve) };
  }, [v]);
}

const SERIES: TokenName[] = ["chart-1", "chart-2", "chart-3", "chart-4", "chart-5", "chart-6", "chart-7", "chart-8"];

/** n-th default series colour: the chart palette tokens, then golden-angle hues so a series keeps its colour. */
export function seriesColorAt(i: number, resolve: (n: TokenName) => string = resolveToken): string {
  if (i < SERIES.length) return resolve(SERIES[i]);
  return `hsl(${((i * 137.508) % 360).toFixed(0)}, 70%, 55%)`;
}

/**
 * Colour *names* the Director sends (alarm severity colours, CircularBar stops, WPF brushes in configs) mapped to the
 * semantic tokens, so even server-driven colours follow the theme. Unknown names fall back to the name itself.
 */
const NAMED: Record<string, TokenName> = {
  red: "danger",
  orangered: "danger",
  darkred: "danger",
  orange: "warning",
  darkorange: "warning",
  yellow: "caution",
  gold: "caution",
  green: "success",
  lime: "success",
  limegreen: "success",
  darkseagreen: "success",
  seagreen: "success",
  blue: "info",
  lightblue: "info",
  cornflowerblue: "info",
  deepskyblue: "info",
  royalblue: "info",
  gray: "neutral",
  grey: "neutral",
  darkgray: "neutral",
  silver: "neutral",
};

export function namedColorToken(name: string | null | undefined): TokenName | null {
  return NAMED[(name ?? "").trim().toLowerCase()] ?? null;
}
