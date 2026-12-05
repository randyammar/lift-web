import { useMemo, useState, type ReactNode } from "react";
import { EChart as ReactECharts } from "@ds/charts/EChart";
import { useQuery } from "@tanstack/react-query";
import { Bell, List, TrendingDown, WifiOff, X, type LucideIcon } from "lucide-react";
import { LegendItem } from "@ds/components/display";
import { tokenColor, useTokens, type TokenName } from "@ds/theme/tokens";
import { apiGet } from "@/lib/api";
import { useMappings, useTagDescriptions, useTagValues } from "@/enso/hooks";
import { useEnsoShellActions } from "@/enso/context";
import { replaceDeviceNameInTag } from "@/enso/tagHelper";
import { splineSeries } from "@/enso/charts/cubicSpline";
import { toNumber, tooltipElement } from "@/enso/charts/chartKit";
import type { TagValue } from "@/enso/types";
import { DataGrid, type DataGridColumn } from "@ds/components/data-grid";
import { StatusDot } from "@ds/components/display";
import { AssetTypes } from "../../common/assets";
import { useAreaWells, useDashboardAreas } from "../areaWells";
import { OVERVIEW_VARS, OVERVIEW_VARS_GUID } from "../overviewVariables";
import { overviewState } from "../overviewState";
import { defineDashboard, type DashboardProps } from "../dashboards";
import { MonitoringSummary } from "../summary/MonitoringSummary";
import { dashboardWellStatus, ellipseBrush, n0, wellList } from "../wellStatus";
import { parseFpiAlarmsByMonth, type FpiWell } from "./fpiAlarms";
import { AreaHeader, pickArea } from "./AreaHeader";
import { useTranslation } from "react-i18next";
import { ExpandableCard } from "@ds/components/expandable-card";

const V = OVERVIEW_VARS;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

type WellRow = { name: string; displayName: string; vfdTag: string; statusTag: string; fpiTag: string; dataIntegrityTag: string };

/**
 * Enso.Sole.Lift.Overview.UI.DashboardV2.DashboardView ("Ensosoft SoleLIFT Dashboard"): FPI over time,
 * remaining runlife and data integrity per area, the FPI / well-down / no-comm counters, production
 * opportunity (VFD / choke) with its dollar value, and the area's well status grid. Each "list" button
 * opens the Monitoring & Optimization summary over it, sorted by that column.
 */
export function MainDashboard(_: DashboardProps) {
  const { t: tr } = useTranslation();
  const { areas, loading } = useDashboardAreas();
  const { data: mappings } = useMappings(OVERVIEW_VARS_GUID);
  const shell = useEnsoShellActions();

  // LoadSelectedArea: the overlay's selected field, else the first area.
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const effectiveName = pickArea(areas, selectedName, overviewState.getSelectedField());
  const area = areas.find((a) => a.name === effectiveName) ?? null;
  const isRegion = area?.assetTypeId === AssetTypes.REGION;

  const mappingTag = (variable: string) => mappings?.find((m) => m.variableName === variable)?.tagName ?? null;
  const at = (variable: string, device: string | undefined) => {
    const t = mappingTag(variable);
    return t && device ? replaceDeviceNameInTag(t, device) : null;
  };

  const tags = useMemo(() => {
    const d = area?.name;
    return {
      oilRate: at(V.TotalFieldOilRate, d),
      vfdOpportunity: at(V.TotalFieldOilProductionOpportunity, d),
      vfdOptimum: at(V.OptimumOilProductionRate, d),
      chokeOpportunity: at(V.FieldOilProductionChokeOptimizedOpportunity, d),
      chokeOptimum: at(V.ChokeOptimizedOptimumFieldProductionRate, d),
      diLow: at(V.LowDataIntegrity, d),
      diMedium: at(V.MediumDataIntegrity, d),
      diHigh: at(V.HighDataIntegrity, d),
      diLowWells: at(V.WellsWithLowDataIntegrity, d),
      diMediumWells: at(V.WellsWithMediumDataIntegrity, d),
      diHighWells: at(V.WellsWithHighDataIntegrity, d),
      rlpZero: at(V.WellCountWithZeroPredictedRunlife, d),
      rlpLow: at(V.WellCountWithLowPredictedRunlife, d),
      rlpHigh: at(V.WellCountWithHighPredictedRunlife, d),
      rlpZeroWells: at(V.WellsWithZeroPredictedRunlife, d),
      rlpLowWells: at(V.WellsWithLowPredictedRunlife, d),
      rlpHighWells: at(V.WellsWithHighPredictedRunlife, d),
      fpiTotal: at(isRegion ? V.FpiTotalAlarmCountByRegion : V.FpiTotalAlarmCountByField, d),
      wellDown: at(isRegion ? V.TotalWellDownEventsCountByRegion : V.TotalWellDownEventsCountByField, d),
      noComm: at(isRegion ? V.TotalWellNoCommEventsCountByRegion : V.TotalWellNoCommEventsCountByField, d),
      fpiByMonth: at(isRegion ? V.FpiAlarmCountByRegion : V.FpiAlarmCountByField, d),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [area?.name, isRegion, mappings]);

  const { data: areaWells } = useAreaWells(area);
  const wells: WellRow[] = useMemo(
    () =>
      (areaWells ?? []).map((w) => ({
        name: w.name,
        displayName: w.displayName ?? w.name,
        vfdTag: at(V.DoesPumpHaveVFD, w.name) ?? "",
        statusTag: at(V.Alarm, w.name) ?? "",
        fpiTag: at(V.FPIndicator, w.name) ?? "",
        dataIntegrityTag: at(V.DataIntegrity, w.name) ?? "",
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [areaWells, mappings],
  );

  const values = useTagValues([...Object.values(tags), ...wells.flatMap((w) => [w.vfdTag, w.statusTag, w.fpiTag, w.dataIntegrityTag])]);
  const val = (t: string | null) => (t ? values[t] : undefined);
  const num = (t: string | null) => toNumber(val(t)?.v) ?? 0;
  const { data: units } = useTagDescriptions([tags.vfdOpportunity, tags.chokeOpportunity]);

  // LoadOpportunityData: live crude price, else the "OilPricePerBarrelinDollars" mapping default.
  const { data: oil } = useQuery<{ price: number | null }>({ queryKey: ["overview", "oil-price"], queryFn: () => apiGet("/api/overview/oil-price"), staleTime: 10 * 60 * 1000 });
  const oilPrice = oil?.price || Number(mappings?.find((m) => m.variableName === V.OilPricePerBarrelinDollars)?.defaultValue) || 0;

  // AreaModel.CalculateStatusTotals
  const totals = useMemo(() => {
    const t = { up: 0, down: 0, nocomm: 0, failed: 0 };
    for (const w of wells) {
      const s = dashboardWellStatus(values[w.statusTag]?.v);
      if (s === "Up") t.up++;
      else if (s === "Down") t.down++;
      else if (s === "Communication Down") t.nocomm++;
      else if (s === "Failed") t.failed++;
    }
    return t;
  }, [wells, values]);

  // Summary preview (ShowSummaryView / LoadSummaryViewByParameter)
  const [summarySort, setSummarySort] = useState<string | null>(null);
  const launchSummary = (param: "DataIntegrity" | "OilRate" | "Fpi" | "Rlp" | "Status") =>
    setSummarySort({ DataIntegrity: V.DataIntegrity, OilRate: V.OilRate, Fpi: V.FPIndicator, Rlp: V.PredictedRunlife, Status: V.Alarm }[param]);

  const fpi = parseFpiAlarmsByMonth(val(tags.fpiByMonth)?.v);

  const openBeaconHistory = (well: FpiWell) => {
    // OpenHistory_On_MouseDoubleClick: activated beacon history for that alarm's month.
    const date = well.alarmTimeStamp ? new Date(well.alarmTimeStamp) : null;
    if (!date || isNaN(date.getTime()) || !shell.openBeaconHistory) return;
    const from = new Date(date.getFullYear(), date.getMonth(), 1);
    const to = new Date(new Date(date.getFullYear(), date.getMonth() + 1, 1).getTime() - 1);
    shell.openBeaconHistory({ from, to });
  };

  const gridColumns: DataGridColumn<WellRow>[] = [
    { key: "name", header: tr("Common_WellName"), width: 140, value: (w) => w.displayName },
    { key: "vfd", header: tr("Common_VFD"), width: 140, value: (w) => vfdText(values[w.vfdTag]), render: (w) => <Ellipse value={values[w.vfdTag]} brush={ellipseBrush.vfd} /> },
    { key: "status", header: tr("Overview_WellStatus"), width: 140, value: (w) => dashboardWellStatus(values[w.statusTag]?.v) ?? "", render: (w) => <Ellipse value={values[w.statusTag]} brush={ellipseBrush.status} /> },
    { key: "fpi", header: tr("Overview_FailureProbability"), width: 140, value: (w) => fpiText(values[w.fpiTag]), render: (w) => <Ellipse value={values[w.fpiTag]} brush={ellipseBrush.fpi} /> },
    { key: "di", header: tr("Overview_DataIntegrity"), width: 140, value: (w) => diText(values[w.dataIntegrityTag]), render: (w) => <Ellipse value={values[w.dataIntegrityTag]} brush={ellipseBrush.dataIntegrity} /> },
  ];

  const vfdOpp = val(tags.vfdOpportunity)?.v;
  const chokeOpp = val(tags.chokeOpportunity)?.v;

  return (
    <div className="relative grid h-full grid-cols-2 grid-rows-[auto_1fr] gap-x-3 text-[12px] text-foreground" data-testid="main-dashboard">
      <div className="col-span-2 mb-1">
        <AreaHeader areas={areas} selected={area} onSelect={setSelectedName} loading={loading} />
      </div>

      {/* Left column */}
      <div className="mt-1 grid min-h-0 grid-rows-[1.65fr_1fr_1fr_0.75fr] gap-3">
        <Card title={tr("Overview_FPIOVERTIME")}>
          <SectionHeader title={tr("Overview_FPIOVERTIME")} note="over the past 6 months." onList={() => launchSummary("Fpi")}>
            <Legend items={[["severity-information", "Information"], ["severity-urgent", "Urgent"], ["severity-critical", "Critical"], ["severity-very-critical", "Very Critical"]]} />
          </SectionHeader>
          <div className="min-h-0 flex-1 p-2.5">{fpi && <FpiChart fpi={fpi} onOpenHistory={openBeaconHistory} />}</div>
        </Card>

        <Card title={tr("Overview_REMAININGRUNLIFE")}>
          <SectionHeader title={tr("Overview_REMAININGRUNLIFE")} note="latest." onList={() => launchSummary("Rlp")} />
          <div className="min-h-0 flex-1 pb-[5px] pr-2.5 pt-2.5">
            <FlippedBars
              bars={[
                { value: num(tags.rlpZero), token: "chart-5", label: tr("Overview_RRL0Days"), wells: wellList(val(tags.rlpZeroWells)?.v) },
                { value: num(tags.rlpLow), token: "warning", label: tr("Overview_RRL100Days"), wells: wellList(val(tags.rlpLowWells)?.v) },
                { value: num(tags.rlpHigh), token: "info", label: tr("Overview_RRL100Days2"), wells: wellList(val(tags.rlpHighWells)?.v) },
              ]}
              barWidth="15%"
              rawCounts={[val(tags.rlpZero)?.v, val(tags.rlpLow)?.v, val(tags.rlpHigh)?.v]}
            />
          </div>
        </Card>

        <Card title={tr("Overview_DATAINTEGRITY")}>
          <SectionHeader title={tr("Overview_DATAINTEGRITY")} note="latest." onList={() => launchSummary("DataIntegrity")}>
            <Legend items={[["danger", "0-65%"], ["warning", "65-85%"], ["success", "85-100%"]]} />
          </SectionHeader>
          <div className="min-h-0 flex-1 py-2.5 pr-2.5">
            <FlippedBars
              bars={[
                { value: num(tags.diLow), token: "danger", wells: wellList(val(tags.diLowWells)?.v) },
                { value: num(tags.diMedium), token: "warning", wells: wellList(val(tags.diMediumWells)?.v) },
                { value: num(tags.diHigh), token: "success", wells: wellList(val(tags.diHighWells)?.v) },
              ]}
              barWidth="30%"
              rawCounts={[val(tags.diLow)?.v, val(tags.diMedium)?.v, val(tags.diHigh)?.v]}
            />
          </div>
        </Card>

        <div className="mt-1 grid grid-cols-3 gap-3">
          <Counter value={val(tags.fpiTotal)?.v} token="chart-5" icon={Bell} label={tr("Overview_TOTALOFFPIALARMS")} />
          <Counter value={val(tags.wellDown)?.v} token="danger" icon={TrendingDown} label={tr("Overview_TOTALOFWELLDOWNEVENTS")} title={tr("Overview_FunctionallyDownAsDefinedByConditions")} />
          <Counter value={val(tags.noComm)?.v} token="warning" icon={WifiOff} label={tr("Overview_TOTALOFNOCOMMEVENTS")} />
        </div>
      </div>

      {/* Right column */}
      <div className="mt-1 grid min-h-0 grid-rows-[1.5fr_1.95fr] gap-3">
        <Card title={tr("Overview_PRODUCTIONOPPORTUNITY")}>
          <div className="grid min-h-0 flex-1 grid-cols-[1.6fr_1fr] p-[5px]">
            <div className="flex min-h-0 flex-col">
              <SectionHeader title={tr("Overview_PRODUCTIONOPPORTUNITY")} note="latest." onList={() => launchSummary("OilRate")} />
              <div className="min-h-0 flex-1 p-2.5">
                <OpportunityChart
                  oil={[num(tags.oilRate), num(tags.oilRate)]}
                  opportunity={[num(tags.vfdOpportunity), num(tags.chokeOpportunity)]}
                  optimum={[num(tags.vfdOptimum), num(tags.chokeOptimum)]}
                />
              </div>
            </div>
            <div className="mr-2.5 flex flex-col items-center justify-center">
              <OpportunityTotal label={tr("Overview_VFDOPPORTUNITY")} value={vfdOpp} unit={units[tags.vfdOpportunity ?? ""]?.unit} price={oilPrice} />
              <div className="mt-10">
                <OpportunityTotal label={tr("Overview_CHOKEOPPORTUNITY")} value={chokeOpp} unit={units[tags.chokeOpportunity ?? ""]?.unit} price={oilPrice} />
              </div>
            </div>
          </div>
        </Card>

        <Card title={tr("Overview_WELLSTATUS")} className="min-h-0">
          <div className="flex min-h-0 flex-1 flex-col">
            <SectionHeader title={tr("Overview_WELLSTATUS")} note="latest." onList={() => launchSummary("Status")} />
            <div className="mx-3 mt-3 grid grid-cols-4 gap-2" onMouseDown={() => launchSummary("Status")}>
              <StatusCount value={totals.failed} token="status-failed" label={tr("Overview_FAILED")} />
              <StatusCount value={totals.nocomm} token="status-comm" label={tr("Overview_NOCOMMUNICATION")} />
              <StatusCount value={totals.down} token="status-down" label={tr("Overview_FUNCTIONALLYDOWN")} />
              <StatusCount value={totals.up} token="status-up" label={tr("Overview_OPERATIONAL")} />
            </div>
            <DataGrid search className="m-3 min-h-0 flex-1" rows={wells} rowKey={(w) => w.name} columns={gridColumns} testId="dashboard-well-grid" />
          </div>
        </Card>
      </div>

      {/* Monitoring & Optimization summary preview */}
      {summarySort && area && (
        <div className="absolute inset-0 top-[55px] z-10 overflow-hidden rounded-xl border border-border shadow-2xl animate-in fade-in-0 zoom-in-95 duration-200" data-testid="dashboard-summary">
          <MonitoringSummary fieldName={area.name} sortVariable={summarySort} />
          <button title={tr("Overview_CloseSummaryPreview")} className="ds-icon-button absolute right-2 top-2 z-10 h-8 w-8 border border-border bg-card shadow-sm hover:bg-danger/15 hover:text-danger" onClick={() => setSummarySort(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------

const vfdText = (v: TagValue | undefined) => {
  const n = toNumber(v?.v);
  return n === null ? "" : n === 1 ? "Yes" : "No";
};
const fpiText = (v: TagValue | undefined) => {
  const n = toNumber(v?.v);
  return n === null ? "" : n === 0 ? "Normal" : "Warning";
};
const diText = (v: TagValue | undefined) => {
  const n = toNumber(v?.v);
  return n === null ? "" : n > 85 ? "High" : n > 65 ? "Medium" : "Low";
};

/** A BindableEllipse cell: 20×20 dot coloured from the live value (blank until it arrives). */
function Ellipse({ value, brush }: { value: TagValue | undefined; brush: (v: number) => string }) {
  const n = toNumber(value?.v);
  return <StatusDot size={14} glow color={n === null ? null : brush(n)} />;
}

/** The ShadowBorder card: an ExpandableCard (expand icon centred on the 40 px section header). */
function Card({ className, children, title, expandable = true }: { className?: string; children: ReactNode; title?: string; expandable?: boolean }) {
  return (
    <ExpandableCard title={title} expandable={expandable} expandButtonClassName="top-2" className={`flex min-h-0 flex-col ${className ?? ""}`}>
      {children}
    </ExpandableCard>
  );
}

function ListButton({ onClick }: { onClick: () => void }) {
  const { t: tr } = useTranslation();
  return (
    <button title={tr("Overview_ViewWellSummary")} className="ds-icon-button h-6 w-6" onClick={onClick}>
      <List className="h-3.5 w-3.5" />
    </button>
  );
}

function SectionHeader({ title, note, onList, children }: { title: string; note: string; onList: () => void; children?: ReactNode }) {
  return (
    <div className="flex min-h-[40px] items-center gap-1.5 border-b border-border py-1.5 pl-3 pr-11">
      <span className="text-[12px] font-semibold tracking-wide">{title}</span>
      <ListButton onClick={onList} />
      <span className="text-[11px] italic text-muted-foreground">{note}</span>
      {children && <div className="ml-auto">{children}</div>}
    </div>
  );
}

function Legend({ items }: { items: [TokenName, string][] }) {
  return (
    <div className="flex items-center gap-3">
      {items.map(([token, label]) => (
        <LegendItem key={label} token={token} label={label} />
      ))}
    </div>
  );
}

function Counter({ value, token, icon: Icon, label, title }: { value: unknown; token: TokenName; icon: LucideIcon; label: string; title?: string }) {
  const { t: tr } = useTranslation();
  return (
    <Card expandable={false} className="items-center justify-center gap-1.5 p-4 text-center">
      <span className="flex h-9 w-9 items-center justify-center rounded-full" style={{ background: tokenColor(token, 0.15), color: tokenColor(token) }}>
        <Icon className="h-4 w-4" />
      </span>
      <span className="text-[28px] font-semibold leading-none tabular-nums" style={{ color: tokenColor(token) }}>
        {n0(value)}
      </span>
      <span className="text-[11px] font-medium tracking-wide text-muted-foreground" title={title}>
        {label}
      </span>
      <span className="text-[11px] italic text-muted-foreground/80">{tr("Overview_OverThePast6Months")}</span>
    </Card>
  );
}

function StatusCount({ value, token, label }: { value: number; token: TokenName; label: string }) {
  return (
    <div className="flex cursor-pointer flex-col items-center gap-1 rounded-lg border border-border/60 py-3 transition-colors hover:bg-accent/40" style={{ background: tokenColor(token, 0.06) }}>
      <span className="text-[30px] font-semibold leading-none tabular-nums" style={{ color: tokenColor(token) }}>
        {value}
      </span>
      <span className="text-center text-[11px] font-medium tracking-wide text-muted-foreground">{label}</span>
    </div>
  );
}

function OpportunityTotal({ label, value, unit, price }: { label: string; value: unknown; unit?: string | null; price: number }) {
  const n = toNumber(value) ?? 0;
  return (
    <div className="flex flex-col items-center">
      <div className="flex items-end">
        <span className="ml-2.5 text-[28px] leading-none text-success">{n0(value)}</span>
        <span className="mb-[5px] ml-1.5 text-[16px] text-success">{unit ?? ""}</span>
      </div>
      <div className="my-[5px] flex cursor-pointer items-start border-t-[0.5px] border-border" title={`At the oil price of US $${n0(price)} per barrel`}>
        <span className="mt-2.5 whitespace-pre text-[13px] text-muted-foreground">{label}</span>
        <span className="mt-2.5 text-[18px] font-semibold text-info">${n0(n * price)}</span>
        <span className="ml-px mt-[5px] self-center font-semibold text-info">*</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------
// Charts (SciChart surfaces → ECharts)
// ---------------------------------------------------------------------------------------------------

const grow = (max: number, by: number) => (max > 0 ? max * (1 + by) : 1);

/** FPI severity bands, top to bottom (Information, Urgent, Critical, Very Critical). */
const FPI_LEVELS: TokenName[] = ["severity-information", "severity-urgent", "severity-critical", "severity-very-critical"];

function FpiChart({ fpi, onOpenHistory }: { fpi: NonNullable<ReturnType<typeof parseFpiAlarmsByMonth>>; onOpenHistory: (w: FpiWell) => void }) {
  const { resolve, version } = useTokens();
  const option = useMemo(() => {
    const x = [0, 1, 2, 3, 4, 5];
    // Four stacked panels (YAxesPanel rows), level 1 on top.
    const grids = FPI_LEVELS.map((_, i) => ({ left: 8, right: 5, top: `${2 + i * 23}%`, height: "19%", show: true, backgroundColor: resolve("muted", 0.35), borderColor: resolve("border"), borderWidth: 0.5 }));
    return {
      animation: false,
      grid: grids,
      tooltip: {
        trigger: "item",
        textStyle: { fontSize: 11 },
        formatter: (p: { seriesIndex: number; dataIndex: number }) => {
          const wells = fpi.levels[p.seriesIndex - 4]?.wells[p.dataIndex] ?? [];
          if (!wells.length) return "";
          // FpiAnnotationToolTip
          return tooltipElement(
            wells.map((w) => [
              [{ text: "Well: ", width: 40 }, { text: w.wellName, bold: true }],
              [{ text: "Time: ", width: 40 }, { text: w.alarmTimeStamp ?? "", bold: true }],
            ]),
            { divider: resolve("border") },
          );
        },
      },
      xAxis: FPI_LEVELS.map((_, i) => ({
        type: "value",
        gridIndex: i,
        min: 0,
        max: 5,
        interval: 1,
        axisLine: { show: false },
        axisTick: { show: false },
        splitLine: { show: false },
        axisLabel: {
          show: i === 3,
          formatter: (v: number) => {
            const m = fpi.months[v];
            return Number.isInteger(v) && m > 0 && m < 13 ? MONTHS[m - 1] : "";
          },
        },
      })),
      yAxis: FPI_LEVELS.map((_, i) => ({
        type: "value",
        gridIndex: i,
        min: 0,
        max: (e: { max: number }) => grow(e.max, 0.5),
        axisLabel: { show: false },
        axisLine: { show: false },
        axisTick: { show: false },
        splitLine: { show: false },
      })),
      series: [
        ...FPI_LEVELS.map((l, i) => ({
          type: "line",
          xAxisIndex: i,
          yAxisIndex: i,
          data: splineSeries(x, fpi.levels[i].counts, 10),
          showSymbol: false,
          silent: true,
          lineStyle: { color: resolve(l), width: 1.5 },
          areaStyle: { color: resolve(l, 0.15), origin: "start" },
        })),
        ...FPI_LEVELS.map((l, i) => ({
          type: "scatter",
          xAxisIndex: i,
          yAxisIndex: i,
          symbol: "rect",
          symbolSize: [60, 14],
          symbolOffset: [0, -7],
          itemStyle: { color: "transparent" },
          cursor: "pointer",
          // The first / last annotations are nudged inward (Margin 10 / -10) so they stay on the chart.
          data: fpi.levels[i].counts.map((c, j) => ({ value: [j, c], label: { align: j === 0 ? "left" : j === 5 ? "right" : "center" } })),
          label: {
            show: true,
            position: "inside",
            color: resolve(l),
            fontSize: 10,
            fontWeight: 600,
            formatter: (p: { value: [number, number] }) => `${p.value[1].toLocaleString("en-US")} ${p.value[1] === 1 ? "alarm" : "alarms"}`,
          },
        })),
      ],
    };
  }, [fpi, version]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <ReactECharts
      option={option}
      notMerge
      style={{ height: "100%", width: "100%" }}
      onEvents={{
        dblclick: (p: { seriesIndex: number; dataIndex: number }) => {
          const w = fpi.levels[p.seriesIndex - 4]?.wells[p.dataIndex]?.[0];
          if (w) onOpenHistory(w);
        },
      }}
    />
  );
}

type Bar = { value: number; token: TokenName; label?: string; wells: string[] };

/** The rotated column charts (XAxis left, YAxis bottom, flipped): one bar per band, "N wells" with the well list as tooltip. */
function FlippedBars({ bars, barWidth, rawCounts }: { bars: Bar[]; barWidth: string; rawCounts: unknown[] }) {
  const { resolve, version } = useTokens();
  const option = useMemo(
    () => ({
      animation: false,
      grid: { left: 0, right: 10, top: 6, bottom: 6, show: true, backgroundColor: resolve("muted", 0.35), borderColor: resolve("border"), borderWidth: 0.5 },
      tooltip: {
        trigger: "item",
        formatter: (p: { dataIndex: number }) => {
          const b = bars[p.dataIndex];
          return b?.wells.length ? tooltipElement([b.wells.map((w) => [{ text: w, bold: true, color: resolve(b.token) }])]) : "";
        },
      },
      yAxis: { type: "category", inverse: true, data: bars.map((_, i) => i), axisLabel: { show: false }, axisTick: { show: false }, axisLine: { show: false } },
      xAxis: { type: "value", min: 0, max: (e: { max: number }) => grow(e.max, 0.5), axisLabel: { show: false }, splitLine: { show: false } },
      series: [
        {
          type: "bar",
          barWidth,
          data: bars.map((b) => ({ value: b.value, itemStyle: { color: resolve(b.token, 0.85), borderRadius: [0, 4, 4, 0] } })),
          cursor: "pointer",
          label: {
            show: true,
            position: "right",
            fontSize: 11,
            fontWeight: 600,
            formatter: (p: { dataIndex: number }) => `{c${p.dataIndex}|${rawCounts[p.dataIndex] ?? ""} wells}`,
            rich: Object.fromEntries(bars.map((b, i) => [`c${i}`, { color: resolve(b.token), fontSize: 11, fontWeight: 600 }])),
          },
        },
        ...(bars.some((b) => b.label)
          ? [
              {
                type: "scatter",
                silent: true,
                symbolSize: 0,
                data: bars.map((_, i) => [0, i]),
                // The band name sits above its bar, clear of the "N wells" count beside the bar, left-aligned with it.
                label: {
                  show: true,
                  position: [5, -12],
                  verticalAlign: "bottom",
                  fontSize: 12,
                  fontWeight: 600,
                  formatter: (p: { dataIndex: number }) => bars[p.dataIndex].label ?? "",
                },
              },
            ]
          : []),
      ],
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(bars), JSON.stringify(rawCounts), barWidth, version],
  );
  return <ReactECharts option={option} notMerge style={{ height: "100%", width: "100%" }} />;
}

/** OpportunityBarChartSurface: stacked oil + opportunity for VFD / choke optimization, with value annotations. */
function OpportunityChart({ oil, opportunity, optimum }: { oil: number[]; opportunity: number[]; optimum: number[] }) {
  const { resolve, version } = useTokens();
  const option = useMemo(
    () => ({
      animation: false,
      grid: { left: 70, right: 10, top: 34, bottom: 24, show: true, backgroundColor: resolve("muted", 0.35), borderColor: resolve("border"), borderWidth: 0.5 },
      legend: {
        left: 5,
        top: 0,
        itemWidth: 10,
        itemHeight: 10,
        textStyle: { fontSize: 11 },
        data: [
          { name: "Oil", itemStyle: { color: resolve("neutral") } },
          { name: "Opportunity", itemStyle: { color: resolve("opportunity") } },
        ],
      },
      xAxis: { type: "category", data: ["VFD Optimization", "Choke Optimization"], axisTick: { show: false }, axisLine: { show: false } },
      yAxis: {
        type: "value",
        min: 0,
        max: (e: { max: number }) => grow(e.max, 0.5),
        name: "Rate (bpd)",
        nameLocation: "middle",
        nameGap: 55,
        // Whole-number ticks: fractional steps rounded to the same label ("1, 1, 0, 0").
        minInterval: 1,
        axisLabel: { showMaxLabel: false, formatter: (v: number) => (v ? v.toLocaleString("en-US", { maximumFractionDigits: 0 }) : "") },
        splitLine: { show: false },
      },
      series: [
        {
          name: "Oil",
          type: "bar",
          stack: "total",
          barWidth: "30%",
          data: oil,
          itemStyle: { color: resolve("neutral", 0.7) },
          // A zero bar has no inside to hold its value: the label would sit on the category name below.
          label: { show: true, position: "insideTop", fontSize: 11, fontWeight: 600, formatter: (p: { value: number }) => (p.value ? n0(p.value) : "") },
        },
        {
          name: "Opportunity",
          type: "bar",
          stack: "total",
          data: opportunity,
          itemStyle: { color: resolve("opportunity", 0.85), borderRadius: [4, 4, 0, 0] },
        },
        {
          // Opportunity values drawn at each optimum rate (TextAnnotation Y1 = OptimizedOilRate).
          type: "scatter",
          silent: true,
          symbolSize: 0,
          data: optimum.map((y, i) => [i, y]),
          label: { show: true, position: "top", color: resolve("opportunity"), fontSize: 11, fontWeight: 600, formatter: (p: { dataIndex: number }) => n0(opportunity[p.dataIndex]) },
        },
      ],
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [oil.join(), opportunity.join(), optimum.join(), version],
  );
  return <ReactECharts option={option} notMerge style={{ height: "100%", width: "100%" }} />;
}

defineDashboard("main", MainDashboard);
