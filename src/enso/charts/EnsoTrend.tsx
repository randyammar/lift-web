import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, Image as ImageIcon, Lock, MoveHorizontal, RefreshCw, Unlock } from "lucide-react";
import { Tooltip } from "@ds/components/tooltip";
import { TimeSeriesChart, type SeriesPoints, type TimeAxis, type TimeSeries, type TimeSeriesChartHandle, type ZoomMode } from "@ds/charts/TimeSeriesChart";
import { NativeSelect } from "@ds/components/input";
import { Spinner } from "@ds/components/feedback";
import { cn } from "@ds/utils/cn";
import { useTagDescriptions, useTagValues, useUserUnits } from "../hooks";
import { live } from "../live";
import { displayQuality } from "../quality";
import { ConfigureButton } from "../ControlConfigurator";
import { useEnsoControl, type EnsoControlOptions } from "../useEnsoControl";
import { useEnsoShellActions } from "../context";
import { downloadText, seriesColor, tagLimitRange, timeSliceHours, TIME_SLICES, toNumber, useChartInk, yAxisTitle } from "./chartKit";
import { useHistory, useQueueData } from "./useHistory";
import { isDeviceUp, useFpiThresholdLines, useRecordedEventAnnotations, useUserAnnotations, type DeviceStatusTag } from "./TrendAnnotations";
import { StatusDot } from "@ds/components/display";
import { useTranslation } from "react-i18next";

export type AxisScaleMode = "Single" | "MultipleByTag" | "MultipleByUnitType";

export type EnsoTrendProps = EnsoControlOptions & {
  name?: string;
  title?: string;
  /** Hours (TimeSliceSelectionPeriod): 0 = live only. A saved configuration overrides it. */
  timeSlice?: number;
  axisScaleMode?: AxisScaleMode;
  /** Standalone window (EnsoTrendStandalone / the Trend icon): time slice toolbar, export, legend. */
  standalone?: boolean;
  showHeader?: boolean;
  height?: number | string;
  className?: string;
  /** Called when the user changes the time slice in standalone mode. */
  onTimeSliceChange?: (hours: number) => void;
  /** HistorianStartTimeStamp / HistorianEndTimeStamp bound from outside, used for the Custom (-1) slice. */
  customRange?: { from: Date; to: Date };
  /** HistorianStartTimeStamp / HistorianEndTimeStamp set once (ShowEnsoTrendAction): the standalone From / To start there. */
  initialRange?: { from: Date; to: Date };
  /** MouseEventGroup + SyncCharts: trends of one group share the cursor and zoom. */
  group?: string;
  minHeight?: number;
  /** XAML SeriesColors (token names or colours, comma separated): the n-th colour strokes the n-th series. */
  seriesColors?: string;
  /** IsScheduledMaintenanceVisible set by the view (EspPredictionView's FPI chart); the configuration can also set it. */
  scheduledMaintenance?: boolean;
  /** SetYAxesRangesFromTags: each axis spans its tag's Min / Max and widens past values outside it. */
  setYAxesRangesFromTags?: boolean;
};

/** Live points kept per tag after the history (WPF series append DataCenter updates while not locked). */
const MAX_LIVE_POINTS = 20000;
/** Live redraws are coalesced to this interval — the chart never re-renders through React for a tick. */
const LIVE_REDRAW_MS = 500;

/**
 * Enso.BaseControls.Charting.EnsoTrend: one series per tag (configured colours, axis ranges), the history of the
 * chosen time slice plus live values as they arrive, axes per tag / unit type, rollover tooltip, zoom, quality
 * indicators, CSV / image export. Drawn by the design system's uPlot TimeSeriesChart, so month-long historian
 * ranges with millions of points stay smooth.
 */
export function EnsoTrend({
  name,
  tag,
  tagOf,
  retarget,
  title,
  timeSlice: timeSliceProp,
  axisScaleMode: axisModeProp,
  standalone,
  showHeader,
  height = "100%",
  className,
  onTimeSliceChange,
  customRange,
  group,
  minHeight,
  seriesColors,
  initialRange,
  scheduledMaintenance,
  setYAxesRangesFromTags,
}: EnsoTrendProps) {
  const { t: tr } = useTranslation();
  const { config, tags, fullName } = useEnsoControl(name, { tag, tagOf, retarget });
  const { ink } = useChartInk();
  const chartRef = useRef<TimeSeriesChartHandle>(null);
  const shell = useEnsoShellActions();
  const xamlColors = useMemo(() => (seriesColors ?? "").split(",").map((c) => c.trim()).filter(Boolean), [seriesColors]);
  const tagConfigs = (config?.tags ?? []) as Record<string, unknown>[];
  const colorOf = (configured: unknown, i: number) => (i < xamlColors.length ? seriesColor(xamlColors[i], i) : seriesColor(configured, i));

  const configuredSlice = config ? timeSliceHours(config.timeSlice) : undefined;
  const [slice, setSlice] = useState<number>(configuredSlice ?? timeSliceProp ?? 0);
  useEffect(() => {
    if (configuredSlice !== undefined) setSlice(configuredSlice);
    else if (timeSliceProp !== undefined) setSlice(timeSliceProp);
  }, [configuredSlice, timeSliceProp]);
  const [custom, setCustom] = useState<{ from: string; to: string }>(() => {
    if (initialRange) return { from: toLocalInput(initialRange.from), to: toLocalInput(initialRange.to) };
    const to = new Date();
    const from = new Date(to.getTime() - 24 * 3600000);
    return { from: toLocalInput(from), to: toLocalInput(to) };
  });
  const [locked, setLocked] = useState(false); // LockControl: stop following live values
  // LockControl's Mode: zoomed in, live updates are hidden (Lock) or the view follows the newest point (Scroll).
  const [zoomMode, setZoomMode] = useState<ZoomMode>("normal");
  const [reload, setReload] = useState(0);

  const axisMode: AxisScaleMode = (config?.axisScaleMode as AxisScaleMode) ?? axisModeProp ?? "Single";
  const chartTitle = (config?.title as string) || title || "";
  const showLegend = standalone || config?.showLegend !== false;
  const qualityVisible = config?.isQualityIndicatorVisible === true;
  // The configuration's overlays: recorded events, FPI thresholds and the device status indicator.
  const maintenanceVisible = scheduledMaintenance === true || config?.isScheduledMaintenanceVisible === true;
  const fpiThresholdsVisible = config?.isFPIThresholdsVisible === true;
  const deviceStatusVisible = config?.isDeviceStatusIndicatorVisible === true;
  const deviceStatus = ((config?.deviceStatusTags ?? []) as DeviceStatusTag[])[0];
  const statusTag = deviceStatusVisible && deviceStatus?.tagName ? deviceStatus.tagName : null;
  const statusValues = useTagValues(statusTag ? [statusTag] : []);
  const { data: statusDescriptions } = useTagDescriptions(statusTag ? [statusTag] : []);
  const deviceUp = statusTag ? isDeviceUp(deviceStatus, statusValues[statusTag]?.v, statusDescriptions[statusTag]?.dataType) : false;

  // Window [from, to] of the slice — recomputed on slice change / refresh.
  const range = useMemo(() => {
    if (slice === 0) return null;
    if (slice === -1) return customRange ?? { from: new Date(custom.from), to: new Date(custom.to) };
    const to = new Date();
    return { from: new Date(to.getTime() - slice * 3600000), to };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slice, custom.from, custom.to, reload, customRange?.from.getTime(), customRange?.to.getTime()]);

  const historian = useHistory(tags, range?.from ?? null, range?.to ?? null, { ascending: true, reloadKey: reload });
  // EnsoTrendSeries.Run: the Default slice starts from the Directors' queued values, any other from the historian.
  const queued = useQueueData(tags, { enabled: slice === 0, reloadKey: reload });
  const history = slice === 0 ? queued : historian;
  const qualityValues = useTagValues(qualityVisible ? tags : []);
  const { data: descriptions } = useTagDescriptions(tags);
  const userUnits = useUserUnits();
  const limitValues = useTagValues(setYAxesRangesFromTags ? tags : []);
  const [limitRanges, setLimitRanges] = useState<Record<string, [number, number]>>({});
  useEffect(() => {
    if (!setYAxesRangesFromTags) return;
    setLimitRanges((prev) => {
      let next = prev;
      for (const t of tags) {
        const r = tagLimitRange(descriptions[t]?.min, descriptions[t]?.max, limitValues[t]?.v, prev[t]);
        if (r && r !== prev[t]) next = { ...next, [t]: r };
      }
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setYAxesRangesFromTags, tags.join("|"), descriptions, limitValues]);

  // ---- series and axes (structure) ----
  const { series, axes } = useMemo(() => {
    const unitTypes: string[] = [];
    const axisOf = (t: string, i: number) => {
      if (axisMode === "MultipleByTag") return i;
      if (axisMode === "MultipleByUnitType") {
        const ut = descriptions[t]?.unitType ?? "None";
        let idx = unitTypes.indexOf(ut);
        if (idx < 0) idx = unitTypes.push(ut) - 1;
        return idx;
      }
      return 0;
    };
    const series: TimeSeries[] = tags.map((t, i) => {
      const cfg = tagConfigs[i] ?? {};
      return {
        id: t,
        label: t,
        axis: axisOf(t, i),
        color: colorOf(cfg.seriesColor, i),
        points: cfg.showPoints === true,
        pointSize: typeof cfg.pointMarkerSizeInPixels === "number" ? cfg.pointMarkerSizeInPixels : 4,
        line: cfg.showLine !== false,
      };
    });
    const axisCount = Math.max(1, axisMode === "MultipleByTag" ? tags.length : axisMode === "MultipleByUnitType" ? unitTypes.length : 1);
    const axes: TimeAxis[] = Array.from({ length: axisCount }, (_, a) => {
      const first = series.findIndex((s) => s.axis === a);
      const t = tags[first];
      const cfg = tagConfigs[first] ?? {};
      // Single: SwitchToSingleAxisMode titles the axis with the first tag's AxisTitle alone; per tag / unit type,
      // EnsoNumericAxis.GetYAxisTitle — AxisTitle (else unit type) and the user's unit, e.g. "Pressure (psi)".
      const label = axisMode === "Single" ? (typeof cfg.axisTitle === "string" ? cfg.axisTitle : "") : yAxisTitle(cfg.axisTitle, t ? descriptions[t] : undefined, userUnits);
      // SetAxisRanges: the tag limits first, a fixed scale from the configuration over them.
      const limits = t && setYAxesRangesFromTags ? limitRanges[t] : undefined;
      const min = cfg.isScaleFixed && cfg.axisMinimum !== "" ? Number(cfg.axisMinimum) : limits?.[0];
      const max = cfg.isScaleFixed && cfg.axisMaximum !== "" ? Number(cfg.axisMaximum) : limits?.[1];
      return {
        label,
        side: a % 2 === 0 ? "left" : "right",
        color: axisCount > 1 ? series[first]?.color : undefined,
        min: Number.isFinite(min) ? min : undefined,
        max: Number.isFinite(max) ? max : undefined,
      };
    });
    return { series, axes };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tags, descriptions, config, axisMode, xamlColors, ink, limitRanges, userUnits]);

  // ---- data: history (state) + live points (pushed to the chart directly) ----
  const historyPoints = useMemo<SeriesPoints[]>(
    () =>
      tags.map((t) => {
        const pts = history.data[t] ?? [];
        const xs = new Array<number>(pts.length);
        const ys = new Array<number | null>(pts.length);
        for (let k = 0; k < pts.length; k++) {
          xs[k] = pts[k][0];
          ys[k] = toNumber(pts[k][1]);
        }
        return [xs, ys];
      }),
    [tags, history.data],
  );
  const liveBuffer = useRef<Record<string, SeriesPoints>>({});
  const bufferKey = `${tags.join("|")}#${slice}#${reload}`;
  const lastBufferKey = useRef(bufferKey);
  if (lastBufferKey.current !== bufferKey) {
    lastBufferKey.current = bufferKey;
    liveBuffer.current = {};
  }

  const combine = (): SeriesPoints[] =>
    tags.map((t, i) => {
      const [hx, hy] = historyPoints[i] ?? [[], []];
      const lb = liveBuffer.current[t];
      if (!lb || !lb[0].length) return [hx, hy];
      const lastHist = hx.length ? hx[hx.length - 1] : -Infinity;
      let start = 0;
      while (start < lb[0].length && lb[0][start] <= lastHist) start++;
      return start >= lb[0].length ? [hx, hy] : [hx.concat(lb[0].slice(start)), hy.concat(lb[1].slice(start))];
    });
  const combineRef = useRef(combine);
  combineRef.current = combine;
  const data = useMemo(() => combine(), [historyPoints]); // eslint-disable-line react-hooks/exhaustive-deps

  // Live updates: subscribe to the live client directly and redraw the canvas at most every LIVE_REDRAW_MS.
  useEffect(() => {
    if (!tags.length || locked) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const flush = () => {
      timer = null;
      chartRef.current?.setData(combineRef.current());
    };
    const onValue = (t: string) => () => {
      const v = live.get(t);
      if (!v) return;
      const y = toNumber(v.v);
      if (y === null) return;
      const x = v.ts ? Date.parse(v.ts) : Date.now();
      const buf = (liveBuffer.current[t] ??= [[], []]);
      if (buf[0].length && buf[0][buf[0].length - 1] >= x) return;
      buf[0].push(x);
      buf[1].push(y);
      if (buf[0].length > MAX_LIVE_POINTS) {
        buf[0].splice(0, buf[0].length - MAX_LIVE_POINTS);
        buf[1].splice(0, buf[1].length - MAX_LIVE_POINTS);
      }
      if (!timer) timer = setTimeout(flush, LIVE_REDRAW_MS);
    };
    const offs = tags.map((t) => live.subscribe(t, onValue(t)));
    const release = live.acquire(tags);
    // the current value counts as the first live point
    tags.forEach((t) => onValue(t)());
    return () => {
      if (timer) clearTimeout(timer);
      offs.forEach((o) => o());
      release();
    };
  }, [tags.join("|"), locked]); // eslint-disable-line react-hooks/exhaustive-deps

  const exportCsv = () => {
    const d = chartRef.current?.getData();
    if (!d) return;
    const rows = ["Tag,Timestamp,Value"];
    series.forEach((s, i) => {
      const ys = d.series[i] ?? [];
      for (let k = 0; k < d.x.length; k++) if (ys[k] !== undefined) rows.push(`"${s.label}",${new Date(d.x[k]).toISOString()},${ys[k] ?? ""}`);
    });
    downloadText(`${chartTitle || "Trend"}.csv`, rows.join("\n"));
  };
  const exportPng = () => {
    const url = chartRef.current?.toPng();
    if (!url) return;
    const a = document.createElement("a");
    a.href = url;
    a.download = `${chartTitle || "Trend"}.png`;
    a.click();
  };

  const xRange = useMemo(() => (range ? { min: range.from.getTime(), max: range.to.getTime() } : null), [range]);

  const axisOfTag = useCallback((tag: string) => series.find((s) => s.id === tag)?.axis, [series]);
  const events = useRecordedEventAnnotations(maintenanceVisible, tags, range);
  const fpiLines = useFpiThresholdLines(fpiThresholdsVisible, tagConfigs as { tagName?: string }[], axisOfTag);
  const annotations = useUserAnnotations(tags, range, reload, axisOfTag);
  const lines = useMemo(() => [...events.lines, ...fpiLines], [events.lines, fpiLines]);
  const overlays = [...events.overlays, ...annotations.overlays];

  return (
    <div className={cn("group relative flex h-full w-full flex-col text-foreground", className)} style={{ height, minHeight }} data-enso-trend={name}>
      <ConfigureButton name={fullName} kind="EnsoTrendConfiguration" standalone={standalone} />
      {standalone && (
        <div className="flex flex-wrap items-center gap-2 border-b border-border bg-card px-2 py-1.5">
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span>{tr("Common_TimeSlice")}</span>
            <NativeSelect
              inputSize="sm"
              className="w-auto"
              value={slice}
              onChange={(e) => {
                const v = Number(e.target.value);
                setSlice(v);
                onTimeSliceChange?.(v);
              }}
            >
              {TIME_SLICES.map((s) => (
                <option key={s.value} value={s.value}>
                  {tr(s.label)}
                </option>
              ))}
            </NativeSelect>
          </label>
          {slice === -1 && (
            <>
              <input type="datetime-local" className="ds-input h-7 w-auto text-xs" value={custom.from} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} />
              <span className="text-xs text-muted-foreground">{tr("Common_To2")}</span>
              <input type="datetime-local" className="ds-input h-7 w-auto text-xs" value={custom.to} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} />
            </>
          )}
          <button className="ds-icon-button h-7 w-7" title={tr("Common_Refresh")} onClick={() => setReload((r) => r + 1)}>
            <RefreshCw className="h-4 w-4" />
          </button>
          <button className="ds-icon-button h-7 w-7" title={locked ? "Resume live updates" : "Pause live updates"} onClick={() => setLocked((l) => !l)}>
            {locked ? <Lock className="h-4 w-4 text-warning" /> : <Unlock className="h-4 w-4" />}
          </button>
          <span className="flex-1" />
          <button className="ds-icon-button h-7 w-7" title={tr("Common_ExportCSV")} onClick={exportCsv}>
            <Download className="h-4 w-4" />
          </button>
          <button className="ds-icon-button h-7 w-7" title={tr("Common_ExportImage")} onClick={exportPng}>
            <ImageIcon className="h-4 w-4" />
          </button>
        </div>
      )}
      {(qualityVisible || deviceStatusVisible) && (
        <div className="flex h-6 items-center gap-2 bg-muted/60 px-3 text-[11px]">
          {deviceStatusVisible && (
            <>
              <span className="font-light text-muted-foreground">{tr("Charts_Status")}</span>
              <StatusDot token={deviceUp ? "status-up" : "status-down"} size={12} glow />
            </>
          )}
          {qualityVisible && (
            <>
              <span className={cn("font-light text-muted-foreground", deviceStatusVisible && "ml-3")}>{tr("Common_Quality")} </span>
              {tags.map((t, i) => (
                <span key={t} className="font-semibold" style={{ color: series[i]?.color }}>
                  {displayQuality(qualityValues[t]?.q)}
                </span>
              ))}
            </>
          )}
        </div>
      )}
      <div className="relative min-h-0 flex-1">
        {tags.length > 0 && (
          <TimeSeriesChart
            ref={chartRef}
            series={series}
            axes={axes}
            data={data}
            xRange={xRange}
            follow={slice > 0}
            title={chartTitle && showHeader !== false && !standalone ? chartTitle : undefined}
            legend={showLegend}
            syncKey={group}
            onZoomModeChange={setZoomMode}
            lines={lines}
            overlays={overlays}
            onSeriesClick={(hit) => {
              // EnsoBaseChartA.OnMouseDown: Shift + click on a series point starts an annotation there.
              if (hit.shiftKey) {
                const tag = series[hit.seriesIndex]?.id;
                if (tag) annotations.startAt(tag, hit.x, hit.y);
                return;
              }
              // EnsoTrend_MouseLeftButtonDown: CTRL + click on an FPIndicator series opens Well Diagnostics at that point.
              if (!hit.ctrlKey || !hit.seriesId.includes("FPIndicator") || !shell.openWellDiagnostics) return;
              shell.openWellDiagnostics({ assetName: hit.seriesId.split(".")[0], timestamp: new Date(hit.x), displayName: null, hasCustomRange: true });
            }}
          />
        )}
        {history.loading && <Spinner className="absolute right-2 top-1" label={tr("Common_LoadingHistory")} />}
        {zoomMode !== "normal" && (
          <Tooltip content={tr(zoomMode === "lock" ? "Charts_RealTimeUpdatesHidden" : "Charts_LimitedRealTimeView")} side="left">
            <span
              className="absolute bottom-1.5 right-1.5 z-[2] inline-flex h-6 w-6 items-center justify-center rounded-md border border-border bg-card/90 text-warning shadow-sm animate-in fade-in-0 zoom-in-90"
              role="status"
              aria-label={tr(zoomMode === "lock" ? "Charts_RealTimeUpdatesHidden" : "Charts_LimitedRealTimeView")}
              data-testid="trend-zoom-mode"
            >
              {zoomMode === "lock" ? <Lock className="h-3.5 w-3.5" /> : <MoveHorizontal className="h-3.5 w-3.5" />}
            </span>
          </Tooltip>
        )}
        {history.error && <div className="absolute left-2 top-1 text-[11px] text-danger">{history.error}</div>}
        {!tags.length && <div className="absolute inset-0 flex items-center justify-center text-[11px] text-muted-foreground">{tr("Common_NoTags")}</div>}
      </div>
      {annotations.dialogs}
    </div>
  );
}

function toLocalInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
