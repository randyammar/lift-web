import { useMemo } from "react";
import { useTokens, type TokenName } from "@ds/theme/tokens";

/** Concrete chart colours for the current theme / accent — for any canvas chart (ECharts, uPlot). */
export type ChartColors = {
  ink: string;
  muted: string;
  grid: string;
  axis: string;
  crosshair: string;
  background: string;
  surface: string;
  border: string;
  primary: string;
  series: string[];
  resolve: (name: TokenName, alpha?: number) => string;
};

/** Chart colours from the design tokens; re-computed when the theme or accent changes. */
export function useChartColors(): ChartColors {
  const { resolve, version } = useTokens();
  return useMemo(
    () => ({
      ink: resolve("chart-ink"),
      muted: resolve("muted-foreground"),
      grid: resolve("chart-grid"),
      axis: resolve("border"),
      crosshair: resolve("chart-crosshair"),
      background: resolve("background"),
      surface: resolve("card"),
      border: resolve("border"),
      primary: resolve("primary"),
      series: (["chart-1", "chart-2", "chart-3", "chart-4", "chart-5", "chart-6", "chart-7", "chart-8"] as TokenName[]).map((n) => resolve(n)),
      resolve,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [version],
  );
}

const FONT = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** An ECharts theme object built from the tokens (text, axes, grid lines, tooltip, legend, palette). */
export function echartsTheme(c: ChartColors) {
  const axis = {
    axisLine: { lineStyle: { color: c.axis } },
    axisTick: { lineStyle: { color: c.axis } },
    // Every chart: tick labels that would collide are skipped, and the axis name moves clear of the tick labels.
    axisLabel: { color: c.ink, hideOverlap: true },
    nameMoveOverlap: true,
    nameTextStyle: { color: c.ink },
    splitLine: { lineStyle: { color: c.grid } },
    splitArea: { areaStyle: { color: ["transparent"] } },
  };
  return {
    color: c.series,
    backgroundColor: "transparent",
    textStyle: { color: c.ink, fontFamily: FONT },
    title: { textStyle: { color: c.ink, fontWeight: 600 }, subtextStyle: { color: c.muted } },
    legend: { textStyle: { color: c.ink }, pageTextStyle: { color: c.ink }, pageIconColor: c.primary, pageIconInactiveColor: c.muted },
    tooltip: {
      backgroundColor: c.surface,
      borderColor: c.border,
      textStyle: { color: c.ink, fontFamily: FONT },
      extraCssText: "border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.18);",
      axisPointer: { lineStyle: { color: c.crosshair }, crossStyle: { color: c.crosshair }, label: { backgroundColor: c.primary } },
    },
    categoryAxis: axis,
    valueAxis: axis,
    timeAxis: axis,
    logAxis: axis,
    angleAxis: axis,
    radiusAxis: axis,
    dataZoom: {
      borderColor: c.border,
      textStyle: { color: c.muted },
      handleStyle: { color: c.surface, borderColor: c.primary },
      moveHandleStyle: { color: c.primary },
      fillerColor: c.resolve("primary", 0.15),
      dataBackground: { lineStyle: { color: c.muted }, areaStyle: { color: c.resolve("muted-foreground", 0.15) } },
    },
    gauge: { axisLabel: { color: c.ink }, title: { color: c.ink }, detail: { color: c.ink } },
    // Value labels in the theme ink without ECharts' default text outline (which doubled the glyphs).
    bar: { label: { color: c.ink, textBorderWidth: 0 } },
    line: { label: { color: c.ink, textBorderWidth: 0 } },
    scatter: { label: { color: c.ink, textBorderWidth: 0 } },
  };
}
