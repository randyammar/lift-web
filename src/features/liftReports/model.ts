import { formatNumber } from "@/enso/dotnetFormat";
import { lk } from "@/lib/languages";

// Nybl.Module.Lift.Reports: the pure parts of the reports list, the Analytics report, the n.Lift Optimization
// Proposal and the VFM accuracy reports.

export type ReportRef = { key: string; name: string };
export type ReportLists = { lift: ReportRef[]; vfm: ReportRef[] };
export type WellRef = { name: string; displayName: string };
export type AreaRef = { name: string | null; displayName: string; wells: WellRef[] };
export type WellsData = { areas: AreaRef[]; wells: WellRef[] };

export type ReportTab = "Lift Reports" | "VFM Reports";

/**
 * ReportsListViewViewModel(payload): the report named in the payload ("ReportName") is opened on its tab;
 * otherwise the Lift Reports tab when it has reports, else VFM Reports.
 */
export function initialSelection(lists: ReportLists, reportName?: string | null): { tab: ReportTab; report: ReportRef | null } {
  if (reportName) {
    const lift = lists.lift.find((r) => r.name === reportName);
    if (lift) return { tab: "Lift Reports", report: lift };
    const vfm = lists.vfm.find((r) => r.name === reportName);
    if (vfm) return { tab: "VFM Reports", report: vfm };
  }
  return { tab: lists.lift.length > 0 || lists.vfm.length === 0 ? "Lift Reports" : "VFM Reports", report: null };
}

// ---------- Analytics report (LiftReportsViewmodel) ----------

export const TIME_SLICE_OPTIONS = ["1 hour", "6 hours", "12 hours", "24 hours", "1 week", "1 month", "3 months", "6 months", "1 year", "Custom"] as const;
export type TimeSliceOption = (typeof TIME_SLICE_OPTIONS)[number];

/** TimeSliceSelectionPeriod of each option, in hours (EnsoTrend's TimeSlice). */
export const TIME_SLICE_HOURS: Record<TimeSliceOption, number> = {
  "1 hour": 1,
  "6 hours": 6,
  "12 hours": 12,
  "24 hours": 24,
  "1 week": 168,
  "1 month": 720,
  "3 months": 2160,
  "6 months": 4320,
  "1 year": 8640,
  Custom: -1,
};

/**
 * LiftReportsViewmodel.UpdateInterval: the From / To shown for the slice. Only 1 h, 6 h, 24 h, 1 week, 1 month
 * and 1 year are handled there — every other option (12 hours, 3 / 6 months, Custom) enables the pickers and
 * keeps the dates they had.
 */
export function updateInterval(option: TimeSliceOption, now: Date, current: { from: Date; to: Date }): { from: Date; to: Date; customEnabled: boolean } {
  const to = new Date(now);
  const from = new Date(now);
  switch (option) {
    case "1 hour":
      from.setHours(from.getHours() - 1);
      break;
    case "6 hours":
      from.setHours(from.getHours() - 6);
      break;
    case "24 hours":
      from.setHours(from.getHours() - 24);
      break;
    case "1 week":
      from.setDate(from.getDate() - 7);
      break;
    case "1 month":
      from.setMonth(from.getMonth() - 1);
      break;
    case "1 year":
      from.setFullYear(from.getFullYear() - 1);
      break;
    default:
      return { ...current, customEnabled: true };
  }
  return { from, to, customEnabled: false };
}

/** The seven tags each well's chart shows (AddWellsCommandExecute / CreateCharts). */
export const analyticsTags = (well: string) =>
  ["FPIndicator", "CurrentPhaseA", "IntakePressure", "MotorTemperature", "DownstreamPressure", "WellHeadPressure", "MotorFrequency"].map((t) => `${well}.${t}`).join(", ");

/** "Default" (TimeSliceSelectionPeriod.Default = 0): the trend shows live values only. */
export type ChartSlice = TimeSliceOption | "Default";
export const sliceHours = (slice: ChartSlice) => (slice === "Default" ? 0 : TIME_SLICE_HOURS[slice]);

export type WellChart = { well: WellRef; slice: ChartSlice; from: Date; to: Date; key: number };

/**
 * AddWellsCommandExecute: "Append to report" off clears the charts first; then the selected area's wells and the
 * picked wells are added, each once (by well).
 */
export function addWells(charts: WellChart[], add: { area: AreaRef | null; picked: WellRef[]; append: boolean; slice: TimeSliceOption; from: Date; to: Date }): WellChart[] {
  const next = add.append ? [...charts] : [];
  const has = (w: WellRef) => next.some((c) => c.well.name === w.name);
  // An area's wells are CreateCharts' models, which carry no time settings: TimeSlice Default (live only).
  for (const w of add.area?.wells ?? []) if (!has(w)) next.push({ well: w, slice: "Default", from: add.from, to: add.to, key: 0 });
  for (const w of add.picked) if (!has(w)) next.push({ well: w, slice: add.slice, from: add.from, to: add.to, key: 0 });
  return next;
}

/** SearchCommandExecute ("Apply"): every chart takes the selected slice and From / To (and reloads). */
export const applyToCharts = (charts: WellChart[], slice: TimeSliceOption, from: Date, to: Date): WellChart[] =>
  charts.map((c) => ({ ...c, slice, from, to, key: c.key + 1 }));

// ---------- n.Lift Optimization Proposal (OptimizationReportView / -DetailView) ----------

/** OptimizationReportViewViewModel.IsWellFilterSet. */
export const isWellFilterSet = (area: AreaRef | null, picked: WellRef[]) => area !== null || picked.length > 0;

/** GenerateReport: the picked wells, or (none picked) the selected area's ESP wells. */
export const proposalWells = (area: AreaRef | null, picked: WellRef[]): WellRef[] => (picked.length > 0 ? picked : (area?.wells ?? []));

/** OptimizationReportDetailViewViewModel, as the gateway returns it (camelCase), plus the date string. */
export type ProposalValues = Record<string, number | boolean | string> & { latestWellTestDate: string };

export const num = (v: ProposalValues | undefined, key: string) => (typeof v?.[key] === "number" ? (v[key] as number) : 0);
export const flag = (v: ProposalValues | undefined, key: string) => v?.[key] === true;

/** A value as the XAML StringFormat shows it ('{}{0:#,##0}' etc.). */
export const fmt = (v: ProposalValues | undefined, key: string, format: string) => formatNumber(num(v, key), format) ?? "";

export type ProposalRow = { label: string; current: [string, string]; choke?: [string, string]; vfd?: [string, string]; chokeNeedsEnabled?: boolean };

/** Section B tables of the proposal: [label, [key, format] per column]. */
export const INFLOW_ROWS: ProposalRow[] = [
  { label: lk("LiftReports_PwfPsi"), current: ["calculatedWellFlowPressure", "#,##0"], choke: ["chokeOptimizedPwf", "#,##0"], vfd: ["vfdOptimizedPwf", "#,##0"] },
  {
    label: lk("LiftReports_QliquidsStbd"),
    current: ["currentTotalLiquidRate", "#,##0"],
    choke: ["chokeOptimizedTotalLiquidRate", "#,##0"],
    vfd: ["vfdOptimizedTotalLiquidRate", "#,##0"],
    chokeNeedsEnabled: true,
  },
];

export const PUMP_ROWS: ProposalRow[] = [
  // The XAML shows the current frequency in the Choke Optimized column too.
  { label: lk("LiftReports_OperatingFrequencyHz"), current: ["motorFrequency", "0.00"], choke: ["motorFrequency", "0.00"], vfd: ["optimizedFrequency", "0.00"] },
  { label: lk("LiftReports_IntakePressurePsi"), current: ["intakePressure", "#,##0"], choke: ["chokeOptimizedPip", "#,##0"], vfd: ["vfdOptimizedPip", "#,##0"] },
  { label: lk("LiftReports_DischargePressurePsi"), current: ["calculatedDischargePressure", "#,##0"], choke: ["chokeOptimizedDischargePressure", "#,##0"], vfd: ["vfdOptimizedDischargePressure", "#,##0"] },
  { label: lk("LiftReports_OperatingLiftFt"), current: ["pumpLift", "#,##0"], choke: ["chokeOptimizedPumpLift", "#,##0"], vfd: ["vfdOptimizedPumpLift", "#,##0"] },
  {
    label: lk("LiftReports_ThroughPumpLiquidsRateBpd"),
    current: ["averageLiquidsThroughPump", "#,##0"],
    choke: ["chokeOptimizedTotalLiquidRateIntoPump", "#,##0"],
    vfd: ["vfdOptimizedTotalLiquidRateIntoPump", "#,##0"],
  },
  { label: lk("LiftReports_OperatingBHP"), current: ["calculatedMotorPower", "#,##0"], choke: ["chokeOptimizedBhp", "#,##0"], vfd: ["vfdOptimizedBhp", "#,##0"] },
  { label: lk("LiftReports_GasRateScfd"), current: ["gasRate", "#,##0"], choke: ["chokeOptimizedGasRate", "#,##0"], vfd: ["vfdOptimizedGasRate", "#,##0"] },
];

export const GAS_LOCK_ROWS: ProposalRow[] = [
  { label: lk("LiftReports_GVFAtIntake"), current: ["gvfAtIntake", "0.###"], choke: ["chokeOptimizedGVFAtIntake", "0.###"], vfd: ["vfdOptimizedGVFAtIntake", "0.###"] },
  { label: lk("LiftReports_MotorTemperatureF"), current: ["motorTemperature", "0.00"], choke: ["chokeOptimizedMotorTemperature", "0.00"], vfd: ["vfdOptimizedMotorTemperature", "0.00"] },
  {
    label: lk("LiftReports_FluidsVelocityAroundMotorFtSec"),
    current: ["currentFluidsVelocityAroundMotor", "#,##0.0"],
    choke: ["chokeOptimizedFluidsVelocityAroundMotor", "#,##0.0"],
    vfd: ["vfdOptimizedFluidsVelocityAroundMotor", "#,##0.0"],
  },
  {
    label: lk("LiftReports_EnergyEfficiencyBopdHp"),
    current: ["currentBarrelsPerHorsepower", "#,##0"],
    choke: ["chokeOptimizedBarrelsPerHorsepower", "#,##0"],
    vfd: ["vfdOptimizedBarrelsPerHorsepower", "#,##0"],
  },
];

/** MM-dd-yyyy (the Proposal Date's StringFormat). */
export function proposalDateText(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getMonth() + 1)}-${p(d.getDate())}-${d.getFullYear()}`;
}

// ---------- VFM accuracy reports ----------

export type VfmKind = "settings" | "output" | "consolidated";

export const VFM_KIND: Record<string, VfmKind> = {
  SettingsAccuracyReport: "settings",
  OutputAccuracyReport: "output",
  ConsolidatedAccuracyReport: "consolidated",
};

/** Settings / OutputReportViewModel.InitializeTimestamps: the last 7 days. */
export function lastWeek(now: Date) {
  const from = new Date(now);
  from.setDate(from.getDate() - 7);
  return { from, to: new Date(now) };
}

/** ConsolidatedReportViewModel.UpdateSearchEnabled. */
export const consolidatedSearchEnabled = (from: Date | null, to: Date | null) => !!from && !!to && to.getTime() >= from.getTime();

/** The generated files' zip name: the folder WPF writes them into. */
export const VFM_FOLDER: Record<VfmKind, string> = {
  settings: "Settings Accuracy",
  output: "Outputs Accuracy",
  consolidated: "Consolidated Accuracy",
};

// ---------- generated files (gateway job) ----------

export type ReportJob = {
  id: string;
  status: "running" | "done" | "error";
  message: string | null;
  summary: { saved: string[]; noData: string[]; failed: string[] } | null;
  files: { index: number; name: string; contentType: string }[];
  zip: boolean;
};
