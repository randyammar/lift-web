import { useMemo } from "react";
import { EChart as ReactECharts } from "@ds/charts/EChart";
import { cn } from "@ds/utils/cn";
import { useEnsoViewType, useScopedWell, configName } from "../context";
import { useControlConfigs, useRetargetedTags, useTagDescriptions, useTagValues, useUserUnits } from "../hooks";
import { splitTags } from "../tagHelper";
import { ConfigureButton } from "../ControlConfigurator";
import { paletteColor, seriesColor, toNumber, useChartInk, xAxisTitle, yAxisTitle } from "./chartKit";
import type { AxisScaleMode } from "./EnsoTrend";

type TagRef = { tagName?: string }[] | undefined;
const first = (list: TagRef) => list?.find((t) => t?.tagName)?.tagName ?? null;

type Annotations = {
  /** PointAnnotationText: shown only while IsVisible, top-left anchored on the point and moved by Margin. */
  points: { x: string | null; y: string | null; stroke: string | null; text: string; showText: boolean; margin: [number, number]; fontSize: number }[];
  vLines: { x: string | null; stroke: string | null; text: string }[];
  hLines: { y: string | null; stroke: string | null; text: string }[];
  vRanges: { x1: string | null; x2: string | null; fill: string | null; text: string }[];
  hRanges: { y1: string | null; y2: string | null; fill: string | null; text: string }[];
};

function readAnnotations(cfg: Record<string, unknown> | null, dropPointNamed?: string): Annotations {
  const list = (k: string) => ((cfg?.[k] as Record<string, unknown>[] | undefined) ?? []);
  // OptimizationReportDetailView.UpdateConfiguration: with choke optimization off, the (last) point annotation
  // whose name contains "choke" is removed from the configuration.
  const pointList = list("pointAnnotations");
  const dropAt = dropPointNamed ? pointList.map((a) => String(a.name ?? "").toLowerCase().includes(dropPointNamed)).lastIndexOf(true) : -1;
  const points = dropAt >= 0 ? pointList.filter((_, i) => i !== dropAt) : pointList;
  const text = (a: Record<string, unknown>) => String(a.text ?? a.description ?? "");
  // DescriptionTextAnnotationModel.Margin: "left, top, right, bottom" (default "3, -5, 0, 0").
  const margin = (m: unknown): [number, number] => {
    const [l, t] = String(m ?? "3, -5, 0, 0").split(",").map((v) => Number(v.trim()));
    return [Number.isFinite(l) ? l : 3, Number.isFinite(t) ? t : -5];
  };
  return {
    points: points.map((a) => ({
      x: first(a.xValueTag as TagRef),
      y: first(a.yValueTag as TagRef),
      stroke: paletteColor(a.stroke),
      text: text(a),
      showText: a.isVisible !== false,
      margin: margin(a.margin),
      fontSize: Number(a.fontSize) > 0 ? Number(a.fontSize) : 11,
    })),
    vLines: list("verticalLineAnnotations").map((a) => ({ x: first(a.xValueTag as TagRef), stroke: paletteColor(a.stroke), text: text(a) })),
    hLines: list("horizontalLineAnnotations").map((a) => ({ y: first(a.yValueTag as TagRef), stroke: paletteColor(a.stroke), text: text(a) })),
    vRanges: list("verticalRangeAnnotations").map((a) => ({ x1: first(a.x1ValueTag as TagRef), x2: first(a.x2ValueTag as TagRef), fill: paletteColor(a.fill ?? a.stroke), text: text(a) })),
    hRanges: list("horizontalRangeAnnotations").map((a) => ({ y1: first(a.y1ValueTag as TagRef), y2: first(a.y2ValueTag as TagRef), fill: paletteColor(a.fill ?? a.stroke), text: text(a) })),
  };
}

/**
 * Enso.BaseControls.Charting.EnsoArrayPlot: each tag is a double[] plotted against the BaseAxisTag's
 * double[] (pump curve, polished rod motion), refreshed whenever either array changes, with the configured
 * point / line / range annotations whose positions are tag values too.
 */
export function EnsoArrayPlot({
  name,
  title,
  showHeader = false,
  isSplineEnabled = true,
  seriesColors,
  height = 250,
  className,
  vertical,
  dropPointAnnotationNamed,
}: {
  name: string;
  /** Lower-case text: the last point annotation whose name contains it is left out. */
  dropPointAnnotationNamed?: string;
  /** EnsoVerticalArrayPlot: the base axis runs down the left side (FlipCoordinates), values along the top. */
  vertical?: boolean;
  title?: string;
  /** EnsoBaseChartA.ShowHeader (default false): the Title is drawn only when it is on. */
  showHeader?: boolean;
  isSplineEnabled?: boolean;
  /** XAML SeriesColors (e.g. "#66CCFF") used before the configured colours. */
  seriesColors?: string;
  height?: number | string;
  className?: string;
}) {
  const viewType = useEnsoViewType();
  const fullName = configName(viewType, name);
  const { data } = useControlConfigs([fullName]);
  const config = (data[fullName] ?? null) as Record<string, unknown> | null;
  const { ink, grid, colors } = useChartInk();
  const header = showHeader ? title : undefined;

  // The configured tags with their own configuration (AxisTitle, scale, colour), in configuration order.
  const tagCfgs = useMemo(
    () => ((config?.tags as Record<string, unknown>[] | undefined) ?? []).filter((t) => typeof t?.tagName === "string" && !!(t.tagName as string).trim()),
    [config],
  );
  const yTags = useMemo(() => tagCfgs.map((t) => t.tagName as string), [tagCfgs]);
  const userUnits = useUserUnits();
  const baseTag = first(config?.baseAxisTags as TagRef);
  const ann = useMemo(() => readAnnotations(config, dropPointAnnotationNamed), [config, dropPointAnnotationNamed]);
  const annotationTags = useMemo(
    () =>
      [
        ...ann.points.flatMap((p) => [p.x, p.y]),
        ...ann.vLines.map((v) => v.x),
        ...ann.hLines.map((h) => h.y),
        ...ann.vRanges.flatMap((r) => [r.x1, r.x2]),
        ...ann.hRanges.flatMap((r) => [r.y1, r.y2]),
      ].filter((t): t is string => !!t),
    [ann],
  );

  // Rewrite every tag for the selected well (EspTags[51..57] / SrpTags[14..15] in the view models).
  const well = useScopedWell();
  const allConfigured = useMemo(() => [...yTags, ...(baseTag ? [baseTag] : []), ...annotationTags], [yTags, baseTag, annotationTags]);
  const { map } = useRetargetedTags(well, allConfigured);
  const resolve = (t: string | null) => (t ? (well ? splitTags(map[t] ?? "")[0] ?? null : t) : null);

  // Each resolved tag with its configuration index (a tag the well has no device for is left out).
  const entries = yTags.map((t, i) => ({ tag: resolve(t), i })).filter((e): e is { tag: string; i: number } => !!e.tag);
  const ys = entries.map((e) => e.tag);
  const base = resolve(baseTag);
  const annResolved = useMemo(() => annotationTags.map((t) => [t, resolve(t)] as const), [annotationTags, map, well]); // eslint-disable-line react-hooks/exhaustive-deps
  const values = useTagValues([...ys, base, ...annResolved.map(([, r]) => r)]);
  const { data: desc } = useTagDescriptions([base, ...ys]);
  const valueOf = (configured: string | null) => {
    const r = annResolved.find(([c]) => c === configured)?.[1];
    return r ? toNumber(values[r]?.v) : null;
  };

  const option = useMemo(() => {
    const xs = (base && Array.isArray(values[base]?.v) ? (values[base]!.v as unknown[]) : []).map(toNumber);
    const xsColors = (seriesColors ?? "").split(",").map((s) => paletteColor(s.trim()) ?? "").filter(Boolean); // XAML "#AARRGGBB"
    const colorOf = (i: number) => xsColors[i] ?? seriesColor(tagCfgs[i]?.seriesColor, i);

    // Y axes by the configuration's AxisScaleMode (EnsoBaseChartA, default MultipleByTag): one per tag (first left,
    // the rest right, each in its series colour), one per unit type, or one shared axis titled by the first tag's
    // AxisTitle alone. Titles follow EnsoNumericAxis.GetYAxisTitle ("Head (ft)", "Power (hp)").
    const mode = (config?.axisScaleMode as AxisScaleMode | undefined) ?? "MultipleByTag";
    type ValueAxis = { label: string; color?: string; cfg: Record<string, unknown> | undefined };
    const axes: ValueAxis[] = [];
    const axisOf: number[] = [];
    const unitTypes: string[] = [];
    entries.forEach(({ tag, i }, k) => {
      const cfg = tagCfgs[i];
      if (mode === "Single") {
        if (!axes.length) axes.push({ label: typeof cfg?.axisTitle === "string" ? cfg.axisTitle : "", cfg });
        axisOf[k] = 0;
      } else if (mode === "MultipleByUnitType") {
        const ut = desc[tag]?.unitType ?? "None";
        let a = unitTypes.indexOf(ut);
        if (a < 0) {
          a = unitTypes.push(ut) - 1;
          axes.push({ label: yAxisTitle(cfg?.axisTitle, desc[tag], userUnits), cfg });
        }
        axisOf[k] = a;
      } else {
        axisOf[k] = axes.push({ label: yAxisTitle(cfg?.axisTitle, desc[tag], userUnits), color: colorOf(i), cfg }) - 1;
      }
    });
    if (!axes.length) axes.push({ label: "", cfg: undefined }); // AddPlaceholderAxis

    const series: Record<string, unknown>[] = entries.map(({ tag: t, i }, k) => {
      const yv = Array.isArray(values[t]?.v) ? (values[t]!.v as unknown[]).map(toNumber) : [];
      const points: [number, number][] = [];
      if (yv.length >= xs.length)
        for (let k = 0; k < xs.length && k < yv.length; k++) {
          const x = xs[k];
          const y = yv[k];
          if (x !== null && y !== null) points.push([x, y]);
        }
      return {
        type: "line",
        name: t,
        smooth: isSplineEnabled,
        showSymbol: false,
        animation: false,
        [vertical ? "xAxisIndex" : "yAxisIndex"]: axisOf[k],
        itemStyle: { color: colorOf(i) },
        lineStyle: { width: 1.5 },
        data: points,
      };
    });

    // Annotations ride on an invisible series' markLine / markArea / markPoint.
    const markLines: Record<string, unknown>[] = [];
    for (const v of ann.vLines) {
      const x = valueOf(v.x);
      if (x !== null) markLines.push({ xAxis: x, lineStyle: { color: v.stroke ?? ink, type: "dashed" } });
    }
    for (const h of ann.hLines) {
      const y = valueOf(h.y);
      if (y !== null) markLines.push({ yAxis: y, lineStyle: { color: h.stroke ?? ink, type: "dashed" } });
    }
    const markAreas: unknown[] = [];
    for (const r of ann.vRanges) {
      const a = valueOf(r.x1), b = valueOf(r.x2);
      if (a !== null && b !== null) markAreas.push([{ xAxis: a, itemStyle: { color: r.fill ?? colors.resolve("success", 0.2) }, name: r.text }, { xAxis: b }]);
    }
    for (const r of ann.hRanges) {
      const a = valueOf(r.y1), b = valueOf(r.y2);
      if (a !== null && b !== null) markAreas.push([{ yAxis: a, itemStyle: { color: r.fill ?? colors.resolve("success", 0.2) }, name: r.text }, { yAxis: b }]);
    }
    const markPoints: Record<string, unknown>[] = [];
    // Texts of points on the same spot (e.g. every operating point at 0 before the curves arrive) are stacked
    // upward from just above the point, one row per text, instead of being drawn over each other.
    const placed = ann.points.map((p) => ({ p, x: valueOf(p.x), y: valueOf(p.y) })).filter((e): e is { p: (typeof ann.points)[number]; x: number; y: number } => e.x !== null && e.y !== null);
    const spot = (x: number, y: number) => `${x}|${y}`;
    const rowHeight = new Map<string, number>();
    for (const e of placed) if (e.p.showText && e.p.text) rowHeight.set(spot(e.x, e.y), Math.max(rowHeight.get(spot(e.x, e.y)) ?? 0, e.p.fontSize + 4));
    const rowsUsed = new Map<string, number>();
    for (const { p, x, y } of placed) {
      const show = p.showText && !!p.text;
      const key = spot(x, y);
      const row = show ? (rowsUsed.get(key) ?? 0) : 0;
      if (show) rowsUsed.set(key, row + 1);
      const lh = rowHeight.get(key) ?? p.fontSize + 4;
      markPoints.push({
        coord: [x, y],
        symbol: "circle",
        symbolSize: 9,
        itemStyle: { color: p.stroke ?? colors.resolve("danger") },
        label: { show, formatter: p.text, color: ink, fontSize: p.fontSize, position: "right", distance: Math.max(0, p.margin[0]), offset: [0, -(row + 0.5) * lh] },
      });
    }
    series.push({
      type: "line",
      name: "__annotations",
      data: [],
      silent: true,
      markLine: markLines.length ? { symbol: "none", data: markLines, silent: true, label: { show: false } } : undefined,
      markArea: markAreas.length ? { data: markAreas, silent: true, label: { show: false } } : undefined,
      markPoint: markPoints.length ? { data: markPoints } : undefined,
    });

    // The base axis: the chart configuration's AxisTitle with the base tag's unit ("Rate (bpd)").
    const baseTitle = xAxisTitle(base, config?.axisTitle, base ? desc[base] : undefined, userUnits);
    const baseAxisDef = { type: "value", scale: true, name: baseTitle, nameLocation: "middle", nameGap: 22, nameTextStyle: { color: ink, fontSize: 10 }, axisLabel: { color: ink, fontSize: 10 }, axisLine: { lineStyle: { color: ink } }, splitLine: { lineStyle: { color: grid } } };
    // IsScaleFixed with AxisMinimum < AxisMaximum (EnsoNumericAxis.FixScale) pins the axis.
    const fixed = (cfg: Record<string, unknown> | undefined) => {
      const lo = Number(cfg?.axisMinimum);
      const hi = Number(cfg?.axisMaximum);
      return cfg?.isScaleFixed === true && cfg.axisMinimum !== "" && cfg.axisMaximum !== "" && Number.isFinite(lo) && Number.isFinite(hi) && lo < hi ? { min: lo, max: hi } : {};
    };
    // The first value axis sits on the left (top when vertical), the others side by side on the right (bottom).
    const SIDE_STEP = vertical ? 36 : 48;
    const valueAxes = axes.map((a, k) => {
      const c = a.color ?? ink;
      return {
        type: "value",
        scale: true,
        name: a.label,
        nameLocation: "middle",
        nameGap: vertical ? 20 : k === 0 ? 40 : 32,
        ...(vertical ? {} : { nameRotate: 90 }),
        nameTextStyle: { color: c, fontSize: 10 },
        axisLabel: { color: c, fontSize: 10 },
        axisLine: { show: true, lineStyle: { color: c } },
        splitLine: { show: k === 0, lineStyle: { color: grid } },
        position: k === 0 ? (vertical ? "top" : "left") : vertical ? "bottom" : "right",
        offset: k === 0 ? 0 : (k - 1) * SIDE_STEP,
        ...fixed(a.cfg),
      };
    });
    const extra = Math.max(0, axes.length - 2) * SIDE_STEP;
    if (vertical) {
      // Swap every coordinate: base values on the (inverted) vertical axis, tag values across the top.
      const swap = (o: Record<string, unknown>) => {
        const out: Record<string, unknown> = { ...o };
        if ("xAxis" in o || "yAxis" in o) {
          delete out.xAxis;
          delete out.yAxis;
          if ("xAxis" in o) out.yAxis = o.xAxis;
          if ("yAxis" in o) out.xAxis = o.yAxis;
        }
        if (Array.isArray(o.coord)) out.coord = [o.coord[1], o.coord[0]];
        return out;
      };
      for (const se of series) {
        se.data = ((se.data as [number, number][]) ?? []).map(([a, b]) => [b, a]);
        const ml = se.markLine as { data: Record<string, unknown>[] } | undefined;
        if (ml) ml.data = ml.data.map(swap);
        const ma = se.markArea as { data: Record<string, unknown>[][] } | undefined;
        if (ma) ma.data = ma.data.map((pair) => pair.map(swap));
        const mp = se.markPoint as { data: Record<string, unknown>[] } | undefined;
        if (mp) mp.data = mp.data.map(swap);
      }
      return {
        backgroundColor: "transparent",
        animation: false,
        title: header ? { text: header, left: 6, top: 2, textStyle: { color: ink, fontSize: 12, fontWeight: "normal" } } : undefined,
        grid: { left: 60, right: 16, top: header ? 52 : 36, bottom: axes.length > 1 ? extra + 40 : 14 },
        tooltip: { trigger: "axis", axisPointer: { axis: "y" }, confine: true },
        xAxis: valueAxes,
        yAxis: { ...baseAxisDef, inverse: true, nameGap: 40, nameRotate: 90 },
        series,
      };
    }
    return {
      backgroundColor: "transparent",
      animation: false,
      title: header ? { text: header, left: 6, top: 2, textStyle: { color: ink, fontSize: 12, fontWeight: "normal" } } : undefined,
      grid: { left: 60, right: axes.length > 1 ? extra + 46 : 16, top: header ? 30 : 14, bottom: 36 },
      tooltip: { trigger: "axis", confine: true },
      xAxis: baseAxisDef,
      yAxis: valueAxes,
      series,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values, ys.join("|"), base, ann, desc, ink, grid, header, isSplineEnabled, seriesColors, config, vertical, userUnits]);

  return (
    <div className={cn("group relative w-full", className)} style={{ height }} data-enso-arrayplot={name}>
      <ConfigureButton name={fullName} kind="EnsoArrayPlotConfiguration" />
      <ReactECharts option={option} notMerge style={{ height: "100%", width: "100%" }} />
    </div>
  );
}
