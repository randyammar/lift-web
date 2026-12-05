import { forwardRef, useMemo } from "react";
import ReactEChartsCore from "echarts-for-react/esm/core";
import type { EChartsReactProps } from "echarts-for-react/esm/types";
import { echarts } from "./echarts";
import { echartsTheme, useChartColors } from "./chart-theme";

let registered = "";

/**
 * The one ECharts component of the design system: tree-shaken ECharts + a theme generated from the colour tokens,
 * so options only describe data — axes, text, grid lines, tooltips and the series palette follow light / dark and
 * the accent automatically. Same props and ref API as echarts-for-react.
 */
export const EChart = forwardRef<ReactEChartsCore, Omit<EChartsReactProps, "echarts" | "theme">>(function EChart(props, ref) {
  const colors = useChartColors();
  const themeName = useMemo(() => {
    const name = `ds-${hash(colors.ink + colors.grid + colors.series.join() + colors.primary + colors.surface)}`;
    if (registered !== name) {
      echarts.registerTheme(name, echartsTheme(colors));
      registered = name;
    }
    return name;
  }, [colors]);
  return <ReactEChartsCore ref={ref} {...props} echarts={echarts} theme={themeName} opts={{ renderer: "canvas", ...props.opts }} />;
});

export type EChartRef = ReactEChartsCore;

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
