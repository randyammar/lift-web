import { useTokens } from "@ds/theme/tokens";
import { LegendItem } from "@ds/components/display";
import { PRODUCTION_SERIES } from "../productionPalette";
import { useMemo, useRef, useState } from "react";
import { EChart as ReactECharts, type EChartRef } from "@ds/charts/EChart";
import type { EChartsType } from "@ds/charts/echarts";
import { useMappings, useModuleAvailable, useTagDescriptions, useTagValues } from "@/enso/hooks";
import { replaceDeviceNameInTag } from "@/enso/tagHelper";
import { toNumber } from "@/enso/charts/chartKit";
import { formatNumber } from "@/enso/dotnetFormat";
import type { Asset } from "@/enso/types";
import { DataGrid, type DataGridColumn } from "@ds/components/data-grid";
import { StatusDot } from "@ds/components/display";
import { LaunchButton } from "@/components/enso/LaunchButton";
import { selection } from "@/shell/selection";
import { useShellNavigation } from "@/shell/navigation";
import { MODULES } from "@/shell/modules";
import { AssetTypes } from "../../common/assets";
import { useFieldOrAllWells } from "../areaWells";
import { OVERVIEW_VARS, OVERVIEW_VARS_GUID } from "../overviewVariables";
import { useSelectedFieldName } from "../overviewState";
import { dataIntegrityValue, fpiValue, statusCellBrush, summaryAlarmValue, vsdValue } from "../wellStatus";
import { useTranslation } from "react-i18next";
import { tx } from "@/lib/i18n";

const V = OVERVIEW_VARS;

/** mSummaryMappings — the grid's mapped columns, in order. */
const SUMMARY_COLUMNS = [
  V.ProducingMethod,
  V.WellStation,
  V.DoesPumpHaveVFD,
  V.Alarm,
  V.FPIndicator,
  V.DataIntegrity,
  V.PredictedRunlife,
  V.OilRate,
  V.WaterRate,
  V.WaterCut,
  V.GasRate,
  V.OilProductionOpportunity,
  V.VfdOptimizedAdditionalWater,
  V.PIP,
  V.VfdAdditionalGas,
  V.CurrentPI,
  V.GasLiquidRatio,
  V.ChokeOptimizedOpportunity,
  V.ChokeOptimizedAdditionalWater,
];

const STRING_COLUMNS = new Set<string>([V.ProducingMethod, V.WellStation]);
const STATUS_COLUMNS: Record<string, (v: number) => string> = {
  [V.Alarm]: summaryAlarmValue,
  [V.FPIndicator]: fpiValue,
  [V.DataIntegrity]: dataIntegrityValue,
  [V.DoesPumpHaveVFD]: vsdValue,
};

type Column = { variable: string; tag: string; header: string };
type Row = { name: string; displayName: string; asset: Asset; tags: Record<string, string> };

/**
 * Enso.Sole.Lift.Overview.UI.Summary.MonitoringAndOptimizationSummaryView — every well of the selected
 * field (or all wells) with its live status / production columns, the per-well launch buttons, and the
 * current / VFD-optimized / choke-optimized production chart in grid order.
 *
 * `fieldName` is SetField (the dashboard's area); without it the overlay's selected field is used.
 * `sortVariable` is SortColumn (descending); the default is Oil Rate.
 */
export function MonitoringSummary({ fieldName, sortVariable }: { fieldName?: string; sortVariable?: string }) {
  const { t: tr } = useTranslation();
  const selectedField = useSelectedFieldName();
  const field = fieldName ?? selectedField;
  const { data: mappings } = useMappings(OVERVIEW_VARS_GUID);
  const optimizationAvailable = useModuleAvailable(MODULES.ESP_OPTIMIZATION);
  const nav = useShellNavigation();
  const { wells, busy } = useFieldOrAllWells(field);

  // GetMappings → mColumnsDictionary (only mapped tags; Oil Production Opportunity needs the optimization module).
  const columns: Column[] = useMemo(() => {
    if (!mappings) return [];
    const list: Column[] = [];
    for (const variable of SUMMARY_COLUMNS) {
      const m = mappings.find((x) => x.variableName === variable);
      if (!m?.tagName) continue;
      if (!optimizationAvailable && variable === V.OilProductionOpportunity) continue;
      let header = m.defaultValue?.trim() ? m.defaultValue : m.tagName;
      if (variable === V.Alarm) header = "Well Status";
      if (variable === V.DoesPumpHaveVFD) header = "Is VFD Installed";
      list.push({ variable, tag: m.tagName, header });
    }
    return list;
  }, [mappings, optimizationAvailable]);

  const tagOf = (variable: string) => mappings?.find((m) => m.variableName === variable && m.tagName?.includes("."))?.tagName ?? null;
  const chartTags = useMemo(
    () => ({
      oil: tagOf(V.OilRate),
      water: tagOf(V.WaterRate),
      vfdOil: tagOf(V.OilProductionOpportunity),
      vfdWater: tagOf(V.VfdOptimizedAdditionalWater),
      chokeOil: tagOf(V.ChokeOptimizedOpportunity),
      chokeWater: tagOf(V.ChokeOptimizedAdditionalWater),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mappings],
  );

  const rows: Row[] = useMemo(
    () =>
      (wells ?? []).map((w) => {
        const tags: Record<string, string> = {};
        for (const c of columns) tags[c.variable] = replaceDeviceNameInTag(c.tag, w.name);
        for (const [k, t] of Object.entries(chartTags)) if (t) tags[`chart:${k}`] = replaceDeviceNameInTag(t, w.name);
        return { name: w.name, displayName: w.displayName ?? w.name, asset: w, tags };
      }),
    [wells, columns, chartTags],
  );

  const values = useTagValues(rows.flatMap((r) => Object.values(r.tags)));
  const { data: descriptions } = useTagDescriptions(rows.length ? columns.map((c) => rows[0].tags[c.variable]) : []);

  const cellValue = (row: Row, variable: string): unknown => {
    const v = values[row.tags[variable]]?.v;
    const status = STATUS_COLUMNS[variable];
    if (status) {
      const n = typeof v === "number" ? v : null;
      return n === null ? "" : status(n);
    }
    if (STRING_COLUMNS.has(variable)) return typeof v === "string" ? v : "";
    return typeof v === "number" ? v : 0;
  };

  // SelectWell + LoadModuleViewCommand / FrameContentManager.LoadView for the "Well Details" buttons.
  const selectWell = (name: string) => {
    if (!selection.get().includes(name)) selection.set([...selection.get(), name]);
  };
  const launch = {
    monitoring(r: Row) {
      selectWell(r.name);
      if (r.asset.assetTypeId === AssetTypes.ESP_WELL) nav.loadModuleView(MODULES.ESP_MONITORING, 0);
      else if (r.asset.assetTypeId === AssetTypes.SRP_WELL) nav.loadModuleView(MODULES.SRP_MONITORING, 0);
    },
    optimization(r: Row) {
      selectWell(r.name);
      if (r.asset.assetTypeId === AssetTypes.ESP_WELL) nav.loadModuleView(MODULES.ESP_OPTIMIZATION, 0);
    },
    prediction(r: Row) {
      selectWell(r.name);
      if (r.asset.assetTypeId === AssetTypes.ESP_WELL) nav.openView("overview-esp-prediction");
    },
    report(r: Row) {
      selectWell(r.name);
      nav.loadModuleView(MODULES.LIFT_REPORTS, 0, { IsParameterizedConstructorNeeded: "true", ReportName: "Optimization Report", WellName: r.name });
    },
  };

  const gridColumns: DataGridColumn<Row>[] = [
    {
      key: "details",
      header: tr("Overview_WellDetails"),
      sortable: false,
      filterable: false,
      value: () => "",
      render: (r) => (
        <div className="flex items-center justify-center gap-0.5 px-2.5">
          <LaunchButton title={tr("Overview_LaunchMonitoringView")} icon="monitoring.png" onClick={() => launch.monitoring(r)} />
          {optimizationAvailable && <LaunchButton title={tr("Overview_LaunchOptimizationView")} icon="optimization.png" onClick={() => launch.optimization(r)} />}
          <LaunchButton title={tr("Overview_LaunchFailurePredictionView")} icon="summary.png" onClick={() => launch.prediction(r)} />
          <LaunchButton title={tr("Overview_LaunchOptimizationReport")} icon="documents.png" onClick={() => launch.report(r)} />
        </div>
      ),
    },
    { key: "name", header: tr("Common_WellName"), value: (r) => r.displayName },
    ...columns.map<DataGridColumn<Row>>((c) => {
      const unit = rows.length ? descriptions[rows[0].tags[c.variable]]?.unit : null;
      const isStatus = !!STATUS_COLUMNS[c.variable];
      return {
        key: c.variable,
        header: c.header,
        subHeader: unit ? `(${unit})` : undefined,
        width: isStatus ? 130 : c.variable === V.WellStation ? 100 : undefined,
        value: (r) => cellValue(r, c.variable),
        format: isStatus || STRING_COLUMNS.has(c.variable) ? undefined : (v) => formatNumber(toNumber(v) ?? 0, "N0") ?? "",
        render: isStatus ? (r) => <StatusDot size={14} glow color={statusCellBrush(String(cellValue(r, c.variable)))} /> : undefined,
      };
    }),
  ];

  const sort = { key: sortVariable && columns.some((c) => c.variable === sortVariable) ? sortVariable : V.OilRate, direction: "desc" as const };
  const [ordered, setOrdered] = useState<Row[]>([]);
  const chartRef = useRef<EChartRef>(null);

  // GenerateChart: three stacks per well (current / VFD / choke) of oil, opportunity, water, additional water.
  const chart = useMemo(() => {
    const n = (r: Row, k: string) => toNumber(values[r.tags[`chart:${k}`]]?.v) ?? 0;
    const data = ordered.map((r) => {
      const cur = n(r, "oil"), water = n(r, "water");
      const vfdOil = n(r, "vfdOil"), vfdWater = n(r, "vfdWater"), chokeOil = n(r, "chokeOil"), chokeWater = n(r, "chokeWater");
      return {
        label: r.displayName,
        oil: [cur, vfdOil < 0 ? cur + vfdOil : cur, chokeOil < 0 ? cur + chokeOil : cur],
        opportunity: [0, Math.abs(vfdOil), Math.abs(chokeOil)],
        water: [water, vfdWater < 0 ? water + vfdWater : water, chokeWater < 0 ? water + chokeWater : water],
        additionalWater: [0, Math.abs(vfdWater), Math.abs(chokeWater)],
      };
    });
    return data;
  }, [ordered, values]);

  const { resolve, version } = useTokens();
  const option = useMemo(() => {
    const label = { show: true, fontSize: 11.5, formatter: (p: { value: number }) => formatNumber(p.value, "#,###") ?? "" };
    return {
      animation: false,
      grid: { left: 70, right: 15, top: 10, bottom: 70, show: true, backgroundColor: resolve("muted", 0.35), borderColor: resolve("border"), borderWidth: 0.5 },
      xAxis: {
        type: "category",
        data: chart.map((c) => c.label),
        axisLabel: { fontSize: 11, fontWeight: 600, interval: 0, rotate: chart.length > 20 ? 45 : 0 },
        axisTick: { show: false },
      },
      yAxis: {
        type: "value",
        min: 0,
        name: "Production Rate (bpd)",
        nameLocation: "middle",
        nameGap: 55,
        max: (e: { max: number }) => (e.max > 0 ? e.max * 1.1 : 1),
        minInterval: 1,
        axisLabel: { showMaxLabel: false, formatter: (v: number) => formatNumber(v, "#,##0") ?? "" },
      },
      dataZoom: [
        { type: "inside", xAxisIndex: 0, zoomOnMouseWheel: true, moveOnMouseMove: true },
        { type: "slider", xAxisIndex: 0, height: 15, bottom: 5, left: "center", width: 300, showDetail: false },
      ],
      series: [0, 1, 2].flatMap((group) =>
        PRODUCTION_SERIES.map((k) => ({
          type: "bar",
          stack: `group${group}`,
          name: k.key,
          data: chart.map((c) => c[k.key][group]),
          itemStyle: { color: resolve(k.token, 0.85) },
          label,
        })),
      ),
    };
  }, [chart, version]); // eslint-disable-line react-hooks/exhaustive-deps

  // ZoomChartToSelectedValue: keep the window size, centre it on the first selected well.
  const zoomTo = (selected: Row[]) => {
    const instance = chartRef.current?.getEchartsInstance() as EChartsType | undefined;
    if (!instance || !selected.length) return;
    const index = ordered.findIndex((r) => r.name === selected[0].name);
    if (index < 0 || !ordered.length) return;
    const zoom = (instance.getOption() as { dataZoom?: { start?: number; end?: number }[] }).dataZoom?.[0];
    const span = Math.max(1, (((zoom?.end ?? 100) - (zoom?.start ?? 0)) / 100) * ordered.length);
    let min = index - span / 2;
    let max = index + span / 2;
    if (min < 0) [min, max] = [0, span];
    if (max > ordered.length) [min, max] = [ordered.length - span, ordered.length];
    instance.dispatchAction({ type: "dataZoom", start: (min / ordered.length) * 100, end: (max / ordered.length) * 100 });
  };

  return (
    <div className="relative grid h-full grid-rows-[1.5fr_1fr] gap-2 bg-background p-2 text-foreground" data-testid="monitoring-summary">
      <DataGrid search
        rows={rows}
        columns={gridColumns}
        rowKey={(r) => r.name}
        sort={sort}
        onViewChange={setOrdered}
        selectable
        onSelectionChange={zoomTo}
        className="min-h-0"
        testId="monitoring-summary-grid"
      />
      <div className="relative flex min-h-0 flex-col overflow-hidden rounded-lg border border-border bg-card shadow-sm">
        <div className="flex items-end justify-between px-[5px] pt-[5px]">
          <div className="mx-2.5 flex h-7 items-center rounded-md border border-border/70 bg-popover/80 px-2 text-[11px]">
            <span className="mb-0.5 flex items-end">
              <span className="h-2.5 w-1 bg-muted-foreground" />
              <span className="mx-px h-[5px] w-1 bg-muted-foreground" />
              <span className="h-2 w-1 bg-muted-foreground" />
            </span>
            <b className="ml-2.5 mr-[5px]">1</b>{tr("Overview_CurrentRates")}
            <b className="ml-2.5 mr-[5px]">2</b>{tr("Overview_VFDOptimizedRates")}
            <b className="ml-2.5 mr-[5px]">3</b>{tr("Overview_ChokeOptimizedRates")}
          </div>
          <div className="mx-2.5 flex h-7 items-center gap-3 rounded-md border border-border/70 bg-popover/80 px-2">
            {PRODUCTION_SERIES.map((s) => (
              <LegendItem key={s.key} token={s.token} label={tx(s.label)} />
            ))}
          </div>
        </div>
        <div className="mb-[5px] ml-[5px] mr-2.5 min-h-0 flex-1">
          <ReactECharts ref={chartRef} option={option} notMerge style={{ height: "100%", width: "100%" }} onEvents={{ dblclick: () => chartRef.current?.getEchartsInstance().dispatchAction({ type: "dataZoom", start: 0, end: 100 }) }} />
        </div>
      </div>
      {busy && (
        <div className="absolute inset-0 flex items-center justify-center bg-card/60">
          <div className="border border-border bg-card px-4 py-3 text-[12px] shadow">{tr("Overview_GeneratingSummary")}</div>
        </div>
      )}
    </div>
  );
}
