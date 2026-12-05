import { useMemo } from "react";
import { EChart as ReactECharts } from "@ds/charts/EChart";
import { cn } from "@ds/utils/cn";
import { useEnsoControl, type EnsoControlOptions } from "../useEnsoControl";
import { paletteColor, seriesColor, toNumber, useChartInk } from "./chartKit";
import { useHistory } from "./useHistory";
import { useTranslation } from "react-i18next";

/**
 * Enso.BaseControls.Charting.EnsoHistorianPolarChart (the overlay's "Amps Curve"): the tag's history over
 * [start, end] around a circle — angle = elapsed share of the period × 360°, radius = value
 * (EnsoHistorianPolarSeries), no angle labels.
 */
export function EnsoHistorianPolarChart({
  name,
  tag,
  tagOf,
  retarget,
  start,
  end,
  resolutionMinutes,
  seriesColors,
  title,
  height = 200,
  className,
  reloadKey,
}: EnsoControlOptions & {
  name?: string;
  start: Date;
  end: Date;
  resolutionMinutes?: number;
  seriesColors?: string;
  title?: string;
  height?: number | string;
  className?: string;
  reloadKey?: unknown;
}) {
  const { t: tr } = useTranslation();
  const { config, tags } = useEnsoControl(name, { tag, tagOf, retarget });
  const { ink, grid } = useChartInk();
  const history = useHistory(tags, start, end, { resolutionMinutes, reloadKey });
  const colors = (seriesColors ?? "").split(",").map((s) => paletteColor(s.trim()) ?? "").filter(Boolean);
  const tagCfgs = (config?.tags ?? []) as Record<string, unknown>[];

  const option = useMemo(() => {
    const span = end.getTime() - start.getTime();
    return {
      backgroundColor: "transparent",
      animation: false,
      polar: { radius: ["0%", "78%"], center: ["50%", "52%"] },
      angleAxis: { type: "value", min: 0, max: 360, startAngle: 90, clockwise: true, axisLabel: { show: false }, axisTick: { show: false }, axisLine: { lineStyle: { color: ink } }, splitLine: { lineStyle: { color: grid } } },
      radiusAxis: { type: "value", scale: false, axisLabel: { color: ink, fontSize: 9 }, axisLine: { lineStyle: { color: ink } }, splitLine: { lineStyle: { color: grid } } },
      tooltip: { trigger: "item", confine: true, formatter: (p: { value: [number, number] }) => `${p.value[0] === undefined ? "" : p.value[1]}` },
      series: tags.map((t, i) => ({
        type: "line",
        coordinateSystem: "polar",
        name: t,
        showSymbol: false,
        animation: false,
        itemStyle: { color: colors[i] ?? seriesColor(tagCfgs[i]?.seriesColor, i) },
        lineStyle: { width: 1.2 },
        data: (history.data[t] ?? [])
          .map(([x, v]) => [toNumber(v), ((x - start.getTime()) / span) * 360] as [number | null, number])
          .filter(([r]) => r !== null)
          .map(([r, a]) => [r, a]),
      })),
      title: title ? { show: false, text: title } : undefined,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [history.data, tags.join("|"), start.getTime(), end.getTime(), ink, grid, seriesColors, config]);

  return (
    <div className={cn("relative w-full", className)} style={{ height }} data-enso-polar={name}>
      <ReactECharts option={option} notMerge style={{ height: "100%", width: "100%" }} />
      {history.loading && <div className="absolute right-2 top-1 text-[10px] opacity-70">{tr("Common_Loading")}</div>}
    </div>
  );
}
