import { useChartColors } from "@ds/charts/chart-theme";
import { namedColorToken, resolveToken, seriesColorAt, type TokenName } from "@ds/theme/tokens";
import { wpfColor } from "../color";
import { lk } from "@/lib/languages";
import type { TagDescription } from "../types";

const TOKEN_NAME = /^[a-z][a-z0-9-]*$/;

/**
 * A colour from a configuration / XAML value: a design token name ("chart-2", "oil", "danger"), a colour name the
 * Director sends ("Orange" → warning), or a saved WPF "#AARRGGBB". Null when there is none.
 */
export function paletteColor(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const v = value.trim();
  if (v.startsWith("#")) return wpfColor(v);
  const named = namedColorToken(v);
  if (named) return resolveToken(named);
  if (TOKEN_NAME.test(v)) {
    const c = resolveToken(v as TokenName);
    return c === "transparent" ? null : c;
  }
  return null;
}

/**
 * EnsoNumericAxis with getAxisRangesFromTagLimits (SetYAxesRangesFromTags): the axis spans the tag's Min / Max, and a
 * value outside it pushes that end a quarter past the value (newMin = v - 0.25v, newMax = v + 0.25v) — never back.
 * undefined while the tag has no numeric Min and Max (the axis then auto-ranges).
 */
export function tagLimitRange(min: unknown, max: unknown, value: unknown, current?: [number, number]): [number, number] | undefined {
  let range = current;
  if (!range) {
    const lo = toNumber(min);
    const hi = toNumber(max);
    if (lo === null || hi === null) return undefined;
    range = [lo, hi];
  }
  const v = typeof value === "number" && Number.isFinite(value) ? value : null;
  if (v === null) return range;
  const next: [number, number] = [v < range[0] ? v - 0.25 * v : range[0], v > range[1] ? v + 0.25 * v : range[1]];
  return next[0] === range[0] && next[1] === range[1] ? range : next;
}

/** The user's unit for the tag's unit type (DataCenter.UserUnits), else the unit the point carries. */
function userUnit(d: TagDescription, userUnits: Record<string, string>): string {
  return (d.unitType ? userUnits[d.unitType] : undefined) || d.unit || "";
}

/**
 * EnsoNumericAxis.GetYAxisTitle: the tag configuration's AxisTitle (else the tag's unit type) and the user's unit,
 * e.g. "Head (ft)". Just the configured title while the tag is unknown (description missing or still loading).
 */
export function yAxisTitle(configured: unknown, d: TagDescription | null | undefined, userUnits: Record<string, string>): string {
  const name = typeof configured === "string" && configured.trim() ? configured : "";
  if (!d) return name;
  const unit = userUnit(d, userUnits);
  const title = name || d.unitType || "";
  return unit ? `${title} (${unit})` : title;
}

/**
 * EnsoPlot.GetXAxisTitle: the chart configuration's AxisTitle (else the base tag's unit type) and the user's unit
 * when the point has one, e.g. "Rate (bpd)". An unknown tag shows its name, or nothing when a title is configured.
 */
export function xAxisTitle(tag: string | null, configured: unknown, d: TagDescription | null | undefined, userUnits: Record<string, string>): string {
  const name = typeof configured === "string" && configured.trim() ? configured : "";
  if (d === undefined) return ""; // still loading
  if (!d) return name ? "" : tag ?? "";
  const unit = d.unit ? userUnit(d, userUnits) : "";
  const title = name || d.unitType || "";
  return unit ? `${title} (${unit})` : title;
}

/** A configured series colour, else the n-th colour of the chart palette (Enso AutoColorGenerator order). */
export function seriesColor(configured: unknown, index: number): string {
  return paletteColor(configured) ?? seriesColorAt(index);
}

/** Axis ink / grid colours of the current theme (re-renders the chart when the theme or accent changes). */
export function useChartInk() {
  const colors = useChartColors();
  return { ink: colors.ink, grid: colors.grid, colors };
}

/** Converts a tag value to a finite number (bools as 0/1, like SciChart's double conversion), or null. */
export function toNumber(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** Minutes for an Enso TimeSliceSelectionPeriod (the enum value is hours). */
export const TIME_SLICES: { value: number; label: string }[] = [
  { value: 0, label: lk("Common_Live") },
  { value: 1, label: lk("Common_N1Hour") },
  { value: 6, label: lk("Common_N6Hours") },
  { value: 12, label: lk("Common_N12Hours") },
  { value: 24, label: lk("Common_N24Hours") },
  { value: 168, label: lk("Common_N1Week") },
  { value: 720, label: lk("Common_N1Month") },
  { value: 2160, label: lk("Common_N3Months") },
  { value: 4320, label: lk("Common_N6Months") },
  { value: 8640, label: lk("Common_N1Year") },
  { value: -1, label: lk("Common_Custom") },
];

const TIME_SLICE_NAMES: Record<string, number> = {
  Default: 0, OneHour: 1, SixHours: 6, TwelveHours: 12, TwentyFourHours: 24, OneWeek: 168, OneMonth: 720,
  ThreeMonths: 2160, SixMonths: 4320, OneYear: 8640, Custom: -1,
};

/** Configuration's TimeSlice (serialized as the enum name) → hours (0 = live, -1 = custom). */
export function timeSliceHours(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value === "string" && value in TIME_SLICE_NAMES) return TIME_SLICE_NAMES[value];
  return 0;
}

/** HistorianResolutionPeriod names → minutes. */
export const RESOLUTIONS: Record<string, number> = {
  All: 0, OneMinute: 1, FifteenMinutes: 15, ThirtyMinutes: 30, OneHour: 60, SixHours: 360, TwelveHours: 720, TwentyFourHours: 1440,
};

/** HistorianSelectionPeriod names → hours. */
export const SELECTION_PERIODS: Record<string, number> = {
  Twohours: 2, Fourhours: 4, Sixhours: 6, Eighthours: 8, Tenhours: 10, TwentyfourHours: 24, Custom: -1,
};

/** Granularity WPF aggregates a loaded slice to (EnsoTrendSeries.GetHistorianData). */
export function sliceGranularityMs(sliceHours: number): number {
  const ms = sliceHours * 3600000;
  if (ms < 24 * 3600000) return 1000;
  if (ms <= 31 * 24 * 3600000) return 60000;
  return 3600000;
}

export function downloadText(fileName: string, text: string, mime = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** One tooltip line as text runs. */
export type TooltipRun = { text: string; bold?: boolean; color?: string; width?: number };

/**
 * An ECharts tooltip body built from DOM nodes with textContent, so Director data (well names, tag text)
 * never goes through the HTML string path. Return it from a tooltip `formatter`.
 */
export function tooltipElement(blocks: TooltipRun[][][], opts: { fontSize?: number; divider?: string } = {}): HTMLElement {
  const root = document.createElement("div");
  root.style.fontSize = `${opts.fontSize ?? 11}px`;
  for (const block of blocks) {
    const box = document.createElement("div");
    if (opts.divider) {
      box.style.borderBottom = `0.5px solid ${opts.divider}`;
      box.style.margin = "3px 0";
    }
    for (const line of block) {
      const row = document.createElement("div");
      for (const run of line) {
        const span = document.createElement("span");
        span.textContent = run.text;
        if (run.bold) span.style.fontWeight = "600";
        if (run.color) span.style.color = run.color;
        if (run.width) {
          span.style.display = "inline-block";
          span.style.width = `${run.width}px`;
        }
        row.appendChild(span);
      }
      box.appendChild(row);
    }
    root.appendChild(box);
  }
  return root;
}
