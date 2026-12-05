import { useMemo } from "react";
import { EChart as ReactECharts } from "@ds/charts/EChart";
import { cn } from "@ds/utils/cn";
import { ConfigureButton } from "../ControlConfigurator";
import { useRetargetedTags, useTagDescriptions } from "../hooks";
import { useEnsoControl, type EnsoControlOptions } from "../useEnsoControl";
import { seriesColor, timeSliceHours, toNumber, useChartInk } from "./chartKit";
import { useHistory, type HistoryPoint } from "./useHistory";
import { useScopedWell } from "../context";
import { splitTags } from "../tagHelper";
import { useTranslation } from "react-i18next";

/**
 * EnsoPlotSeries.OnHistorianDataChunkReceived: an X / Y point wherever the base-axis tag and the tag have a value
 * with the same timestamp (merge join over both histories, oldest first).
 */
export function pairByTimestamp(base: HistoryPoint[], ys: HistoryPoint[]): [number, number, number][] {
  const out: [number, number, number][] = [];
  let i = 0;
  let j = 0;
  while (i < base.length && j < ys.length) {
    const tb = base[i][0];
    const ty = ys[j][0];
    if (tb === ty) {
      const x = toNumber(base[i][1]);
      const y = toNumber(ys[j][1]);
      if (x !== null && y !== null) out.push([x, y, ty]);
      i++;
      j++;
    } else if (tb < ty) i++;
    else j++;
  }
  return out;
}

/**
 * Enso.BaseControls.Charting.EnsoPlot ("Plot (X vs Y)"): each tag against its base-axis tag (BaseAxisTags[i], or
 * the first), over the configured time slice or the given custom range.
 */
export function EnsoPlot({
  name,
  tag,
  tagOf,
  retarget,
  timeSlice,
  customRange,
  standalone,
  height = "100%",
  className,
}: EnsoControlOptions & { name?: string; timeSlice?: number; customRange?: { from: Date; to: Date }; standalone?: boolean; height?: number | string; className?: string }) {
  const { t: tr } = useTranslation();
  const { config, tags, fullName } = useEnsoControl(name, { tag, tagOf, retarget });
  const { ink, grid } = useChartInk();
  const configuredBase = useMemo(
    () => ((config?.baseAxisTags as { tagName?: string }[] | undefined) ?? []).map((t) => t?.tagName).filter((t): t is string => !!t),
    [config],
  );
  const well = useScopedWell();
  const { map } = useRetargetedTags(retarget !== false && well ? well : null, retarget !== false && well ? configuredBase : []);
  const baseTags = well && retarget !== false ? configuredBase.map((t) => splitTags(map[t] ?? "")[0]).filter((t): t is string => !!t) : configuredBase;

  const hours = config ? timeSliceHours(config.timeSlice) : (timeSlice ?? 24);
  const range = useMemo(() => {
    if (customRange && (timeSlice === -1 || hours === -1)) return customRange;
    const to = new Date();
    return { from: new Date(to.getTime() - (hours > 0 ? hours : 24) * 3600000), to };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hours, timeSlice, customRange?.from.getTime(), customRange?.to.getTime()]);
  const history = useHistory([...tags, ...baseTags], range.from, range.to, { ascending: true });
  const { data: desc } = useTagDescriptions([...tags, ...baseTags]);

  const option = useMemo(() => {
    const tagCfgs = (config?.tags as Record<string, unknown>[] | undefined) ?? [];
    const series = tags.map((t, i) => {
      const base = baseTags[i] ?? baseTags[0];
      const points = base ? pairByTimestamp(history.data[base] ?? [], history.data[t] ?? []) : [];
      return {
        type: "scatter" as const,
        name: t,
        symbolSize: 4,
        itemStyle: { color: seriesColor(tagCfgs[i]?.seriesColor, i) },
        data: points.map(([x, y]) => [x, y]),
      };
    });
    return {
      animation: false,
      title: config?.title ? { text: String(config.title), left: "center", textStyle: { color: ink, fontSize: 12 } } : undefined,
      grid: { left: 50, right: 20, top: config?.title ? 30 : 15, bottom: 45 },
      legend: { bottom: 0, textStyle: { color: ink, fontSize: 10 } },
      tooltip: { trigger: "item" },
      xAxis: { type: "value", scale: true, name: baseTags[0] ? `${baseTags[0]}${desc[baseTags[0]]?.unit ? ` (${desc[baseTags[0]]?.unit})` : ""}` : "", nameLocation: "middle", nameGap: 22, axisLabel: { color: ink }, nameTextStyle: { color: ink }, splitLine: { lineStyle: { color: grid } } },
      yAxis: { type: "value", scale: true, axisLabel: { color: ink }, splitLine: { lineStyle: { color: grid } } },
      series,
    };
  }, [config, tags, baseTags, history.data, ink, grid, desc]);

  return (
    <div className={cn("group relative w-full", className)} style={{ height, color: ink }} data-enso-plot={name}>
      <ConfigureButton name={fullName} kind="EnsoPlotConfiguration" standalone={standalone} />
      {history.loading && <div className="absolute left-2 top-1 z-10 text-[11px] text-muted-foreground">{tr("Common_Loading")}</div>}
      {!baseTags.length && !history.loading && <div className="absolute inset-0 flex items-center justify-center text-[11px] text-muted-foreground">{tr("Common_NoBaseAxisTagConfigured")}</div>}
      <ReactECharts option={option} notMerge style={{ height: "100%", width: "100%" }} />
    </div>
  );
}
