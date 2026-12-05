import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useReducer, useRef, type ReactNode } from "react";
import uPlot from "uplot";
import "uplot/dist/uPlot.min.css";
import "./uplot-theme.css";
import { useChartColors, type ChartColors } from "./chart-theme";
import { cn } from "@ds/utils/cn";

/**
 * Time-series chart for large data (historian trends, live tags): uPlot on canvas draws millions of points by
 * reducing each pixel column to its min / max, and live values are pushed in with `ref.setData()` / `ref.append()`
 * — no React re-render per tick. Colours come from the design tokens.
 *
 * Features: several left / right y axes, per-series colour / width / points, drag-to-zoom on x, wheel zoom, double
 * click to reset, cursor + zoom sync between charts sharing `syncKey`, a hover tooltip, legend, PNG export, and a
 * modifier-click hit test (`onSeriesClick`).
 */
export type TimeSeries = {
  id: string;
  label: string;
  /** Concrete CSS colour (resolve tokens first); default = the chart palette. */
  color?: string;
  /** Index into `axes` (default 0). */
  axis?: number;
  width?: number;
  points?: boolean;
  pointSize?: number;
  /** false = markers only. */
  line?: boolean;
};

export type TimeAxis = {
  label?: string;
  side?: "left" | "right";
  /** Axis colour (multi-axis charts colour each axis like its first series). */
  color?: string;
  min?: number;
  max?: number;
};

/** One series' points: [timestamps in ms, values]. */
export type SeriesPoints = [number[], (number | null)[]];

/**
 * How the x axis follows new data: "normal" (not zoomed — it shows everything), "lock" (zoomed — new points don't
 * move the window) or "scroll" (a live chart zoomed past its newest point — the window keeps its width and stays
 * centred on the newest point as it advances).
 */
export type ZoomMode = "normal" | "lock" | "scroll";

/** A line over the plot: "x" = vertical at a time (ms), "y" = horizontal at a value of axis `axis` (label on the axis). */
export type ChartLine =
  | { kind: "x"; x: number; color: string; dash?: number[]; width?: number }
  | { kind: "y"; y: number; axis?: number; color: string; dash?: number[]; width?: number; label?: string; labelColor?: string };

/** React content pinned to a chart position: x in ms, y on `axis` (no y = the plot's top edge). */
export type ChartOverlay = { id: string; x: number; y?: number; axis?: number; node: ReactNode };

/** A modifier-click on (or near) a series point. */
export type SeriesHit = { seriesIndex: number; seriesId: string; x: number; y: number; ctrlKey: boolean; shiftKey: boolean };

export type TimeSeriesChartHandle = {
  /** Replaces all data (one [xs, ys] pair per series, in `series` order). */
  setData: (points: SeriesPoints[], resetZoom?: boolean) => void;
  resetZoom: () => void;
  /** PNG data URL of the plot (axes and series) on the theme background. */
  toPng: () => string | null;
  /** Data currently drawn (aligned, x in ms) — for CSV export. */
  getData: () => { x: number[]; series: (number | null | undefined)[][] };
};

type Props = {
  series: TimeSeries[];
  axes?: TimeAxis[];
  /** Initial data (also re-applied when it changes identity). */
  data?: SeriesPoints[];
  /** Fixed x window in ms; zoom resets to it. */
  xRange?: { min: number; max: number } | null;
  /** Live data past `xRange.max` stretches the window to the newest point (a time slice that keeps receiving values). */
  follow?: boolean;
  title?: string;
  legend?: boolean;
  syncKey?: string;
  className?: string;
  /** Value formatter for the tooltip / legend. */
  formatValue?: (v: number) => string;
  /** Click with Ctrl / ⌘ or Shift near a series point: that series, the point and the modifier. */
  onSeriesClick?: (hit: SeriesHit) => void;
  /** Lines drawn over the plot (annotations, thresholds). */
  lines?: ChartLine[];
  /** React content pinned to chart positions, moved with zoom / pan / resize. */
  overlays?: ChartOverlay[];
  /** Called when the zoom mode changes (zoom / wheel / double-click reset). */
  onZoomModeChange?: (mode: ZoomMode) => void;
};

const zoomGroups = new Map<string, Set<uPlot>>();

export const TimeSeriesChart = forwardRef<TimeSeriesChartHandle, Props>(function TimeSeriesChart(
  { series, axes = [{}], data, xRange, follow = false, title, legend = true, syncKey, className, formatValue = defaultFormat, onSeriesClick, onZoomModeChange, lines, overlays },
  ref,
) {
  const host = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const plot = useRef<uPlot | null>(null);
  const latest = useRef<SeriesPoints[]>(data ?? []);
  const xRangeRef = useRef(xRange);
  xRangeRef.current = xRange;
  const followRef = useRef(follow);
  followRef.current = follow;
  const clickRef = useRef(onSeriesClick);
  clickRef.current = onSeriesClick;
  const modeRef = useRef<{ mode: ZoomMode; onChange?: (m: ZoomMode) => void }>({ mode: "normal" });
  modeRef.current.onChange = onZoomModeChange;
  // Lines are drawn on the canvas; overlays are positioned from the same scales after every draw.
  const linesRef = useRef<ChartLine[]>(lines ?? []);
  linesRef.current = lines ?? [];
  const overlaysRef = useRef<ChartOverlay[]>(overlays ?? []);
  overlaysRef.current = overlays ?? [];
  const positions = useRef<Record<string, { left: number; top: number; visible: boolean }>>({});
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const placeRef = useRef<(u: uPlot) => void>(() => {});
  placeRef.current = (u: uPlot) => {
    const next: Record<string, { left: number; top: number; visible: boolean }> = {};
    const ox = u.over.offsetLeft, oy = u.over.offsetTop, w = u.over.clientWidth, h = u.over.clientHeight;
    for (const o of overlaysRef.current) {
      const px = u.valToPos(o.x / 1000, "x");
      const py = o.y == null ? 0 : u.valToPos(o.y, `y${Math.min(o.axis ?? 0, axes.length - 1)}`);
      next[o.id] = { left: ox + px, top: oy + py, visible: Number.isFinite(px) && Number.isFinite(py) && px >= 0 && px <= w && py >= 0 && py <= h };
    }
    const prev = positions.current;
    const changed = Object.keys(next).length !== Object.keys(prev).length || Object.entries(next).some(([k, p]) => !prev[k] || Math.abs(prev[k].left - p.left) > 0.5 || Math.abs(prev[k].top - p.top) > 0.5 || prev[k].visible !== p.visible);
    positions.current = next;
    if (changed) rerender();
  };
  const colors = useChartColors();

  const structureKey = JSON.stringify([series, axes, legend, title, syncKey, colors.ink, colors.grid, colors.series, colors.surface]);

  // (Re)build the plot when its structure or the theme changes.
  useLayoutEffect(() => {
    const el = host.current;
    const box = frame.current;
    if (!el || !box) return;
    const width = Math.max(100, box.clientWidth);
    const height = Math.max(80, box.clientHeight - (legend ? legendHeight(series.length) : 0));
    const opts = buildOptions({ series, axes, title, legend, syncKey, colors, width, height, formatValue, xRangeRef, clickRef, modeRef, linesRef, placeRef });
    const u = new uPlot(opts, align(latest.current, series.length), el);
    plot.current = u;
    homes.set(u, { home: null, anim: null, glide: null, self: false, range: () => xRangeRef.current, follow: () => followRef.current });
    reveals.set(u, { x: [], anim: null, at: 0 });
    goHome(u, { fresh: true });
    if (syncKey) {
      const group = zoomGroups.get(syncKey) ?? new Set<uPlot>();
      group.add(u);
      zoomGroups.set(syncKey, group);
    }
    // The frame's size never depends on the plot (the host is absolutely positioned inside it), so resizing
    // the plot cannot feed back into the observer.
    const ro = new ResizeObserver(() => {
      const w = Math.max(100, box.clientWidth);
      const h = Math.max(80, box.clientHeight - (legend ? (el.querySelector(".u-legend") as HTMLElement | null)?.offsetHeight ?? 0 : 0));
      if (Math.abs(w - u.width) > 1 || Math.abs(h - u.height) > 1) u.setSize({ width: w, height: h });
    });
    ro.observe(box);
    return () => {
      ro.disconnect();
      const anim = homes.get(u)?.anim;
      if (anim != null) cancelAnimationFrame(anim);
      const grow = reveals.get(u)?.anim;
      if (grow != null) cancelAnimationFrame(grow);
      if (syncKey) zoomGroups.get(syncKey)?.delete(u);
      u.destroy();
      plot.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [structureKey]);

  useEffect(() => {
    if (!data) return;
    latest.current = data;
    const u = plot.current;
    if (!u) return;
    u.setData(align(data, series.length), false);
    goHome(u, { fresh: true });
    // New lines draw on from their first point.
    grow(u, edgeXs(u, "first"), DRAW_ON_MS, { fresh: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  useEffect(() => {
    const u = plot.current;
    if (u) goHome(u, { fresh: true });
  }, [xRange?.min, xRange?.max, follow]); // eslint-disable-line react-hooks/exhaustive-deps

  // New lines / overlays: redraw (the draw hook paints the lines and re-places the overlays).
  const decorKey = JSON.stringify([lines ?? [], (overlays ?? []).map((o) => [o.id, o.x, o.y, o.axis])]);
  useEffect(() => {
    plot.current?.redraw(false, false);
  }, [decorKey]);

  useImperativeHandle(
    ref,
    () => ({
      setData: (points, resetZoom) => {
        latest.current = points;
        const u = plot.current;
        if (!u) return;
        const zoomed = isZoomed(u);
        const before = { min: u.scales.x.min, max: u.scales.x.max };
        const lasts = edgeXs(u, "last");
        u.setData(align(points, series.length), false);
        // New points: each line grows from its previous end to them over about the time between updates.
        const r = reveals.get(u);
        const now = performance.now();
        if (r && !resetZoom) grow(u, lasts, Math.min(GROW_MAX_MS, Math.max(GROW_MIN_MS, now - (r.at || now))), { linear: true });
        if (r) r.at = now;
        if (resetZoom) goHome(u, { fresh: true });
        // New live points: the window glides to them (RefreshAxes → AnimateZoomExtentsX).
        else if (!zoomed) goHome(u, { animate: true });
        else if (modeRef.current.mode === "scroll" && before.min != null && before.max != null) {
          // EnsoTrend.ScrollXAxis: keep the window's width, centred on the newest point.
          const xs = u.data[0];
          const last = xs[xs.length - 1];
          const half = (before.max - before.min) / 2;
          const s = homes.get(u);
          if (last != null && s) glide(u, s, { min: last - half, max: last + half }, "scroll");
        }
      },
      resetZoom: () => {
        const u = plot.current;
        if (u) goHome(u, { fresh: true });
      },
      toPng: () => {
        const u = plot.current;
        if (!u) return null;
        const src = u.ctx.canvas;
        const out = document.createElement("canvas");
        out.width = src.width;
        out.height = src.height;
        const ctx = out.getContext("2d")!;
        ctx.fillStyle = colors.surface;
        ctx.fillRect(0, 0, out.width, out.height);
        ctx.drawImage(src, 0, 0);
        return out.toDataURL("image/png");
      },
      getData: () => {
        const d = plot.current?.data ?? align(latest.current, series.length);
        return { x: (d[0] as number[]).map((s) => s * 1000), series: d.slice(1) as (number | null | undefined)[][] };
      },
    }),
    [series.length, colors.surface],
  );

  return (
    <div ref={frame} className={cn("relative h-full min-h-[120px] w-full min-w-0", className)}>
      <div ref={host} className="ds-timeseries absolute inset-0 overflow-hidden" />
      {(overlays ?? []).map((o) => {
        const p = positions.current[o.id];
        if (!p?.visible) return null;
        return (
          <div key={o.id} className="absolute z-[2]" style={{ left: p.left, top: p.top }}>
            {o.node}
          </div>
        );
      })}
    </div>
  );
});

// ---------------------------------------------------------------------------------------------------------------

function defaultFormat(v: number) {
  const a = Math.abs(v);
  return a !== 0 && (a < 0.01 || a >= 1e7) ? v.toExponential(2) : v.toLocaleString(undefined, { maximumFractionDigits: a < 10 ? 3 : 2 });
}

function legendHeight(n: number) {
  return Math.min(64, 22 + Math.ceil(n / 4) * 18);
}

/** Outer-joins the series on time (seconds for uPlot); alignment gaps are `undefined` (bridged), real nulls stay gaps. */
function align(points: SeriesPoints[], count: number): uPlot.AlignedData {
  const tables: uPlot.AlignedData[] = [];
  for (let i = 0; i < count; i++) {
    const [xs, ys] = points[i] ?? [[], []];
    const sx = new Array<number>(xs.length);
    for (let k = 0; k < xs.length; k++) sx[k] = xs[k] / 1000;
    tables.push([sx, ys] as uPlot.AlignedData);
  }
  if (!tables.length) return [[]];
  if (tables.length === 1) return tables[0];
  return uPlot.join(tables, tables.map(() => [1 as uPlot.JoinNullMode]));
}

/** EnsoTrend's live XAxisGrowBy (0, 0.5): without a fixed window, half the data span stays free past the newest point. */
const LIVE_GROW = 0.5;
/**
 * RefreshAxes → AnimateZoomExtentsX: the window glides to new live data instead of jumping. A damped spring with
 * this smoothing time (s): a new target redirects the running glide and keeps its speed, so a steady feed scrolls
 * at an even pace instead of lurching and braking on every update.
 */
const GLIDE_S = 0.35;

type XWindow = { min: number; max: number };
/**
 * The x window the chart chose itself ("home"; anything else is a user zoom), the running glide (towards home, or
 * a scroll-mode window), and `self` while the chart moves its own axis (not a zoom: no cancel, no sync to other charts).
 */
type Glide = { kind: "home" | "scroll"; target: XWindow; min: number; max: number; vmin: number; vmax: number; t: number };
type HomeState = {
  home: XWindow | null;
  anim: number | null;
  glide: Glide | null;
  self: boolean;
  range: () => XWindow | null | undefined;
  follow: () => boolean;
};
const homes = new WeakMap<uPlot, HomeState>();

function setX(u: uPlot, w: XWindow) {
  const s = homes.get(u);
  if (s) s.self = true;
  try {
    u.setScale("x", { min: w.min, max: w.max });
  } finally {
    if (s) s.self = false;
  }
}

/** Home window in seconds: the fixed range (stretched to the newest point when following), else the data plus LIVE_GROW. */
function homeWindow(u: uPlot, s: HomeState, prev: XWindow | null): XWindow | null {
  const xs = u.data[0];
  const last = xs.length ? xs[xs.length - 1] : null;
  const range = s.range();
  if (range) {
    const max = range.max / 1000;
    return { min: range.min / 1000, max: s.follow() && last != null && last > max ? last : max };
  }
  if (last == null) return null;
  const first = xs[0];
  // XAxisRangeCheck: the axis only moves once a point leaves the visible range.
  if (prev && prev.min === first && last <= prev.max) return prev;
  return { min: first, max: last + (last - first || 60) * LIVE_GROW };
}

/** Moves x to its home window, gliding (`animate`, live data) or at once; `fresh` drops the current home (reset / new data). */
function goHome(u: uPlot, { animate = false, fresh = false }: { animate?: boolean; fresh?: boolean } = {}) {
  const s = homes.get(u);
  if (!s) return;
  const target = homeWindow(u, s, fresh ? null : s.home);
  s.home = target;
  if (!target) return stopGlide(s);
  if (animate) return glide(u, s, target, "home");
  stopGlide(s);
  setX(u, target); // also re-ranges the auto y axes over the new points
}

function stopGlide(s: HomeState) {
  if (s.anim != null) cancelAnimationFrame(s.anim);
  s.anim = null;
  s.glide = null;
}

/** Critically damped spring (SmoothDamp): the next position and velocity after `dt` s. */
function smoothDamp(cur: number, target: number, vel: number, dt: number): [number, number] {
  const omega = 2 / GLIDE_S;
  const x = omega * dt;
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = cur - target;
  const temp = (vel + omega * change) * dt;
  return [target + (change + temp) * decay, (vel - omega * temp) * decay];
}

/** Glides x to `target`; a glide already running just takes the new target (and keeps its speed). */
function glide(u: uPlot, s: HomeState, target: XWindow, kind: Glide["kind"]) {
  const { min, max } = u.scales.x;
  const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (s.glide && s.anim != null) {
    s.glide.target = target;
    s.glide.kind = kind;
    return;
  }
  if (reduce || min == null || max == null || (min === target.min && max === target.max)) {
    stopGlide(s);
    setX(u, target);
    return;
  }
  s.glide = { kind, target, min, max, vmin: 0, vmax: 0, t: performance.now() };
  const step = (now: number) => {
    const g = s.glide;
    if (!g) return;
    // A frame gap (hidden tab) does not fling the spring.
    const dt = Math.min(0.1, (now - g.t) / 1000);
    g.t = now;
    [g.min, g.vmin] = smoothDamp(g.min, g.target.min, g.vmin, dt);
    [g.max, g.vmax] = smoothDamp(g.max, g.target.max, g.vmax, dt);
    const eps = Math.max(1e-6, (g.target.max - g.target.min) * 1e-4);
    const done =
      Math.abs(g.min - g.target.min) < eps && Math.abs(g.max - g.target.max) < eps && Math.abs(g.vmin) < eps * 10 && Math.abs(g.vmax) < eps * 10;
    if (done) {
      s.anim = null;
      s.glide = null;
      setX(u, g.target);
      return;
    }
    s.anim = requestAnimationFrame(step);
    setX(u, { min: g.min, max: g.max });
  };
  s.anim = requestAnimationFrame(step);
}

/** A user zoom / pan: the window is not the chart's home (a glide towards home counts as home). */
function isZoomed(u: uPlot) {
  const s = homes.get(u);
  const sx = u.scales.x;
  if (!s?.home || s.glide?.kind === "home" || sx.min == null || sx.max == null) return false;
  return Math.abs(sx.min - s.home.min) > 1 || Math.abs(sx.max - s.home.max) > 1;
}

/** A new line draws on from its first point over this long. */
const DRAW_ON_MS = 600;
/** Live growth lasts about the time between updates, so a steady feed reads as one continuous line. */
const GROW_MIN_MS = 250;
const GROW_MAX_MS = 1000;

/** Each series is drawn up to x[i] (s) while it grows towards its newest point; null = drawn in full. `at` = last live update. */
type Reveal = { x: (number | null)[]; anim: number | null; at: number };
const reveals = new WeakMap<uPlot, Reveal>();

/** Each series' first / last x (s) with a value. */
function edgeXs(u: uPlot, edge: "first" | "last"): (number | null)[] {
  const xs = u.data[0];
  const out: (number | null)[] = [];
  for (let i = 1; i < u.data.length; i++) {
    const ys = u.data[i];
    let k = edge === "first" ? 0 : ys.length - 1;
    const d = edge === "first" ? 1 : -1;
    while (k >= 0 && k < ys.length && ys[k] == null) k += d;
    out.push(k >= 0 && k < ys.length ? (xs[k] as number) : null);
  }
  return out;
}

/**
 * Moves each line's end from `from[i]` (or, unless `fresh`, from where it is still growing) to its newest point; the
 * paths are clipped there. `linear` (live data): an even pace that runs straight into the next update's growth, so
 * the tip never stops between points; otherwise it eases out.
 */
function grow(u: uPlot, from: (number | null)[], ms: number, { fresh = false, linear = false }: { fresh?: boolean; linear?: boolean } = {}) {
  const r = reveals.get(u);
  if (!r) return;
  if (r.anim != null) cancelAnimationFrame(r.anim);
  r.anim = null;
  const to = edgeXs(u, "last");
  const start = to.map((t, i) => {
    const f = (fresh ? null : r.x[i]) ?? from[i] ?? null;
    return t != null && f != null && t > f ? f : null;
  });
  const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (reduce || start.every((s) => s == null)) {
    if (r.x.some((x) => x != null)) u.redraw(true, false);
    r.x = [];
    return;
  }
  // Set before uPlot's queued commit, so the first frame already ends at the old points.
  r.x = start;
  const t0 = performance.now();
  const step = (now: number) => {
    const k = Math.min(1, (now - t0) / ms);
    const e = linear ? k : 1 - (1 - k) ** 2;
    r.x = k < 1 ? start.map((s, i) => (s == null ? null : s + (to[i]! - s) * e)) : [];
    r.anim = k < 1 ? requestAnimationFrame(step) : null;
    u.redraw(true, false);
  };
  r.anim = requestAnimationFrame(step);
}

/** Last index in [lo, hi] whose x is <= x (lo - 1 when none). */
function lastAtOrBefore(xs: ArrayLike<number>, x: number, lo: number, hi: number) {
  let a = lo, b = hi, k = lo - 1;
  while (a <= b) {
    const m = (a + b) >> 1;
    if (xs[m] <= x) {
      k = m;
      a = m + 1;
    } else b = m - 1;
  }
  return k;
}

/** The linear line, cut at the series' reveal x with the segment to its next point drawn up to there. */
function growingLine(): uPlot.Series.PathBuilder {
  const linear = uPlot.paths.linear!();
  return (u, si, i0, i1) => {
    const rx = reveals.get(u)?.x[si - 1];
    if (rx == null) return linear(u, si, i0, i1);
    const xs = u.data[0] as number[];
    const ys = u.data[si];
    const k = lastAtOrBefore(xs, rx, i0, i1);
    if (k < i0) return null;
    const p = linear(u, si, i0, k);
    // Alignment gaps (undefined) are bridged; a real null stays a gap.
    let a = k;
    while (a >= i0 && ys[a] === undefined) a--;
    let b = k + 1;
    while (b <= i1 && ys[b] === undefined) b++;
    const ya = ys[a], yb = ys[b];
    if (p?.stroke instanceof Path2D && a >= i0 && b <= i1 && ya != null && yb != null && xs[b] > xs[a]) {
      const y = ya + ((yb - ya) * (rx - xs[a])) / (xs[b] - xs[a]);
      p.stroke.lineTo(u.valToPos(rx, "x", true), u.valToPos(y, u.series[si].scale!, true));
    }
    return p;
  };
}

/** Point markers stop at the reveal x too. */
function growingPoints(): uPlot.Series.Points.PathBuilder {
  const points = uPlot.paths.points!();
  return (u, si, i0, i1, filtIdxs) => {
    const rx = reveals.get(u)?.x[si - 1];
    if (rx == null) return points(u, si, i0, i1, filtIdxs);
    const k = lastAtOrBefore(u.data[0] as number[], rx, i0, i1);
    return points(u, si, i0, k, filtIdxs?.filter((i) => i <= k) ?? null);
  };
}

function buildOptions({
  series,
  axes,
  title,
  legend,
  syncKey,
  colors,
  width,
  height,
  formatValue,
  xRangeRef,
  clickRef,
  modeRef,
  linesRef,
  placeRef,
}: {
  series: TimeSeries[];
  axes: TimeAxis[];
  title?: string;
  legend: boolean;
  syncKey?: string;
  colors: ChartColors;
  width: number;
  height: number;
  formatValue: (v: number) => string;
  xRangeRef: { current: { min: number; max: number } | null | undefined };
  clickRef: { current: Props["onSeriesClick"] };
  modeRef: { current: { mode: ZoomMode; onChange?: (m: ZoomMode) => void } };
  linesRef: { current: ChartLine[] };
  placeRef: { current: (u: uPlot) => void };
}): uPlot.Options {
  const font = '11px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
  const scaleKey = (i: number) => `y${i}`;
  const multi = axes.length > 1;
  return {
    width,
    height,
    title,
    pxAlign: 0,
    legend: { show: legend, live: true },
    cursor: {
      drag: { x: true, y: false, setScale: true },
      bind: { dblclick: () => null },
      sync: syncKey ? { key: syncKey, setSeries: false } : undefined,
      points: { size: 7, width: 2 },
      focus: { prox: 24 },
    },
    focus: { alpha: 0.35 },
    scales: {
      x: { time: true },
      ...Object.fromEntries(
        axes.map((a, i) => [
          scaleKey(i),
          {
            auto: a.min === undefined || a.max === undefined,
            range: a.min !== undefined && a.max !== undefined ? ([a.min, a.max] as uPlot.Range.MinMax) : undefined,
          },
        ]),
      ),
    },
    axes: [
      {
        stroke: colors.ink,
        font,
        grid: { stroke: colors.grid, width: 1 },
        ticks: { stroke: colors.axis, width: 1, size: 4 },
        // Min px between time ticks: wider than the widest label of the step uPlot picks ("1:45:30pm", or
        // "1:45:30.250pm" when zoomed under ~10 s), so neighbouring labels never touch.
        space: (_u, _i, min, max) => (max - min < 10 ? 110 : 84),
      },
      ...axes.map<uPlot.Axis>((a, i) => ({
        scale: scaleKey(i),
        side: a.side === "right" ? 1 : 3,
        label: a.label,
        labelFont: font,
        labelSize: a.label ? 16 : 0,
        font,
        stroke: multi && a.color ? a.color : colors.ink,
        grid: { show: i === 0, stroke: colors.grid, width: 1 },
        ticks: { stroke: multi && a.color ? a.color : colors.axis, width: 1, size: 4 },
        size: (u, values) => axisSize(u, values, font),
        values: (_u, splits) => splits.map((v) => (v == null ? "" : formatValue(v))),
      })),
    ],
    series: [
      { value: "{YYYY}-{MM}-{DD} {HH}:{mm}:{ss}" },
      ...series.map<uPlot.Series>((s, i) => {
        const color = s.color ?? colors.series[i % colors.series.length];
        return {
          label: s.label,
          scale: scaleKey(Math.min(s.axis ?? 0, axes.length - 1)),
          stroke: color,
          width: s.line === false ? 0 : (s.width ?? 1.5),
          paths: growingLine(),
          points: { show: s.points ?? false, size: s.pointSize ?? 4, fill: color, stroke: color, paths: growingPoints() },
          spanGaps: false,
          value: (_u, v) => (v == null ? "—" : formatValue(v)),
        };
      }),
    ],
    plugins: [wheelZoomPlugin(syncKey),tooltipPlugin(colors, formatValue), clickPlugin(clickRef), zoomModePlugin(xRangeRef, modeRef), decorPlugin(linesRef, placeRef, axes.length, font), ...(syncKey ? [zoomSyncPlugin(syncKey)] : [])],
  };
}

function axisSize(u: uPlot, values: string[] | null, font: string) {
  if (!values?.length) return 40;
  const ctx = u.ctx;
  ctx.save();
  ctx.font = font;
  const w = Math.max(...values.map((v) => ctx.measureText(v ?? "").width));
  ctx.restore();
  // `font` is the unscaled CSS font, so the width is already in CSS px (dividing by pxRatio under-sized the axis on
  // 125 % / 150 % displays and the values ran into the axis title or the next axis).
  return Math.ceil(w) + 16;
}

/** Reports the zoom mode after every x scale change (EnsoTrend.SetMode: Normal / Lock / Scroll). */
function zoomModePlugin(
  xRangeRef: { current: { min: number; max: number } | null | undefined },
  modeRef: { current: { mode: ZoomMode; onChange?: (m: ZoomMode) => void } },
): uPlot.Plugin {
  return {
    hooks: {
      setScale: (u, key) => {
        if (key !== "x") return;
        const s = homes.get(u);
        // The user zooms / pans while the window eases to new data: the user wins.
        if (s && !s.self && s.anim != null) stopGlide(s);
        const range = xRangeRef.current;
        let mode: ZoomMode = "normal";
        if (isZoomed(u)) {
          const xs = u.data[0];
          const last = xs[xs.length - 1];
          // Scroll mode exists only on a live chart (no fixed window) whose view reaches past the newest point.
          mode = !range && last != null && u.scales.x.max != null && last < u.scales.x.max ? "scroll" : "lock";
        }
        if (mode !== modeRef.current.mode) {
          modeRef.current.mode = mode;
          modeRef.current.onChange?.(mode);
        }
      },
    },
  };
}

/** Wheel zooms x around the cursor; double click resets to the home window. */
function wheelZoomPlugin(syncKey: string | undefined): uPlot.Plugin {
  return {
    hooks: {
      ready: (u) => {
        const over = u.over;
        over.addEventListener(
          "wheel",
          (e) => {
            e.preventDefault();
            const { left } = u.cursor;
            if (left == null || left < 0) return;
            const xVal = u.posToVal(left, "x");
            const min = u.scales.x.min!;
            const max = u.scales.x.max!;
            const factor = e.deltaY < 0 ? 0.8 : 1.25;
            const nMin = xVal - (xVal - min) * factor;
            const nMax = xVal + (max - xVal) * factor;
            u.setScale("x", { min: nMin, max: nMax });
          },
          { passive: false },
        );
        // Replaces uPlot's reset (cursor.bind.dblclick is off): back to the home window, on every chart of the sync group.
        over.addEventListener("dblclick", () => {
          const group = syncKey ? zoomGroups.get(syncKey) : undefined;
          for (const c of group?.has(u) ? group : [u]) goHome(c, { fresh: true });
        });
      },
    },
  };
}

/** Propagates x zoom between charts with the same sync key (MouseEventGroup + SyncCharts). */
function zoomSyncPlugin(key: string): uPlot.Plugin {
  let syncing = false;
  return {
    hooks: {
      setScale: (u, scaleKey) => {
        // Each chart moves its own home window; only user zooms are shared.
        if (scaleKey !== "x" || syncing || homes.get(u)?.self) return;
        const { min, max } = u.scales.x;
        for (const other of zoomGroups.get(key) ?? []) {
          if (other === u) continue;
          syncing = true;
          other.setScale("x", { min: min!, max: max! });
          syncing = false;
        }
      },
    },
  };
}

/** Floating tooltip: time + each series' value at the cursor, coloured like the series. */
function tooltipPlugin(colors: ChartColors, formatValue: (v: number) => string): uPlot.Plugin {
  let tip: HTMLDivElement;
  const fmtTime = uPlot.fmtDate("{YYYY}-{MM}-{DD} {HH}:{mm}:{ss}");
  return {
    hooks: {
      init: (u) => {
        tip = document.createElement("div");
        tip.className = "ds-timeseries-tooltip";
        tip.style.cssText = `display:none;position:absolute;pointer-events:none;z-index:10;background:${colors.surface};color:${colors.ink};border:1px solid ${colors.border};`;
        u.over.appendChild(tip);
        u.over.addEventListener("mouseleave", () => (tip.style.display = "none"));
      },
      setCursor: (u) => {
        const { left, top, idx } = u.cursor;
        if (idx == null || left == null || left < 0 || top == null) {
          tip.style.display = "none";
          return;
        }
        tip.replaceChildren();
        const head = document.createElement("div");
        head.className = "ds-timeseries-tooltip-time";
        head.textContent = fmtTime(new Date((u.data[0][idx] as number) * 1000));
        tip.appendChild(head);
        let rows = 0;
        for (let i = 1; i < u.series.length; i++) {
          const s = u.series[i];
          if (!s.show) continue;
          const v = u.data[i][idx];
          if (v == null) continue;
          const row = document.createElement("div");
          row.className = "ds-timeseries-tooltip-row";
          const sw = document.createElement("span");
          sw.style.background = String(s.stroke && typeof s.stroke === "function" ? s.stroke(u, i) : s.stroke);
          const name = document.createElement("span");
          name.textContent = String(s.label ?? "");
          const val = document.createElement("b");
          val.textContent = formatValue(v);
          row.append(sw, name, val);
          tip.appendChild(row);
          rows++;
        }
        if (!rows) {
          tip.style.display = "none";
          return;
        }
        tip.style.display = "block";
        const pad = 12;
        const w = tip.offsetWidth;
        const h = tip.offsetHeight;
        const x = left + pad + w > u.over.clientWidth ? left - w - pad : left + pad;
        const y = Math.min(Math.max(0, top - h / 2), Math.max(0, u.over.clientHeight - h));
        tip.style.transform = `translate(${x}px, ${y}px)`;
      },
    },
  };
}

/** Paints `lines` over the series and re-places the overlays after every draw. */
function decorPlugin(linesRef: { current: ChartLine[] }, placeRef: { current: (u: uPlot) => void }, axisCount: number, font: string): uPlot.Plugin {
  return {
    hooks: {
      draw: (u) => {
        const lines = linesRef.current;
        if (lines.length) {
          const { ctx } = u;
          const { left, top, width, height } = u.bbox;
          const r = uPlot.pxRatio;
          ctx.save();
          ctx.beginPath();
          ctx.rect(left, top, width, height);
          ctx.clip();
          for (const l of lines) {
            ctx.strokeStyle = l.color;
            ctx.lineWidth = (l.width ?? 1) * r;
            ctx.setLineDash((l.dash ?? [10, 5]).map((d) => d * r));
            ctx.beginPath();
            if (l.kind === "x") {
              const x = u.valToPos(l.x / 1000, "x", true);
              if (!Number.isFinite(x)) continue;
              ctx.moveTo(x, top);
              ctx.lineTo(x, top + height);
            } else {
              const y = u.valToPos(l.y, `y${Math.min(l.axis ?? 0, axisCount - 1)}`, true);
              if (!Number.isFinite(y)) continue;
              ctx.moveTo(left, y);
              ctx.lineTo(left + width, y);
            }
            ctx.stroke();
          }
          ctx.setLineDash([]);
          // "y" lines' labels sit on the axis edge (AnnotationLabel LabelPlacement.Axis).
          ctx.font = font.replace(/^(\d+)px/, (_m, px) => `${Number(px) * r}px`);
          ctx.textBaseline = "middle";
          for (const l of lines) {
            if (l.kind !== "y" || !l.label) continue;
            const y = u.valToPos(l.y, `y${Math.min(l.axis ?? 0, axisCount - 1)}`, true);
            if (!Number.isFinite(y) || y < top || y > top + height) continue;
            const tw = ctx.measureText(l.label).width + 8 * r;
            const th = 14 * r;
            ctx.fillStyle = l.color;
            ctx.fillRect(left, y - th / 2, tw, th);
            ctx.fillStyle = l.labelColor ?? "#000";
            ctx.fillText(l.label, left + 4 * r, y);
          }
          ctx.restore();
        }
        placeRef.current(u);
      },
    },
  };
}

/** Ctrl / ⌘ or Shift + click near a drawn point reports that series, the point and the modifier (SciChart HitTest). */
function clickPlugin(clickRef: { current: Props["onSeriesClick"] }): uPlot.Plugin {
  return {
    hooks: {
      ready: (u) => {
        u.over.addEventListener("click", (e) => {
          if (!(e.ctrlKey || e.metaKey || e.shiftKey) || !clickRef.current) return;
          const idx = u.cursor.idx;
          const top = u.cursor.top;
          if (idx == null || top == null) return;
          let best: { i: number; d: number } | null = null;
          for (let i = 1; i < u.series.length; i++) {
            const v = u.data[i][idx];
            if (v == null || !u.series[i].show) continue;
            const d = Math.abs(u.valToPos(v, u.series[i].scale!) - top);
            if (d <= 8 && (!best || d < best.d)) best = { i, d };
          }
          if (best)
            clickRef.current({
              seriesIndex: best.i - 1,
              seriesId: String(u.series[best.i].label ?? ""),
              x: (u.data[0][idx] as number) * 1000,
              y: u.data[best.i][idx] as number,
              ctrlKey: e.ctrlKey || e.metaKey,
              shiftKey: e.shiftKey,
            });
        });
      },
    },
  };
}
