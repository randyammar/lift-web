import type { HistoryPoint } from "@/enso/charts/useHistory";
import { lk } from "@/lib/languages";

/** GET /api/well-diagnostics/config: the module's "User Tags" for the well and its column headers. */
export type DiagnosticsConfig = {
  wellName: string;
  displayName: string | null;
  userTags: string[] | null;
  /** False when a tag is missing from the user's DataCenter (WPF: "Failed to fetch tag's history"). */
  available: boolean;
  columns: { tag: string; header: string }[];
  summariseVisible: boolean;
  isAdministrator: boolean;
};

/** A row of WellDiagnosticsViewModel.ArchivedDataTable: [Timestamp, one value per tag]. */
export type DiagnosticsRow = { timestamp: number; values: unknown[] };

/** WellDiagnosticsViewModel.mTimeSliceSelectionPeriodDictionary (the combo's options, in order). */
export const TIME_SLICE_OPTIONS = ["1 hour", "6 hours", "12 hours", "24 hours", "1 week", "1 month", "3 months", "6 months", "1 year", "Custom"] as const;
export type TimeSliceOption = (typeof TIME_SLICE_OPTIONS)[number];

/** ChangeTimeSliceSelectionCommandExecuted: [now − slice, now]; "Custom" keeps the range. */
export function sliceRange(option: TimeSliceOption, now: Date): { from: Date; to: Date } | null {
  const to = new Date(now);
  const from = new Date(now);
  switch (option) {
    case "1 hour":
      from.setHours(from.getHours() - 1);
      break;
    case "6 hours":
      from.setHours(from.getHours() - 6);
      break;
    case "12 hours":
      from.setHours(from.getHours() - 12);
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
    case "3 months":
      from.setMonth(from.getMonth() - 3);
      break;
    case "6 months":
      from.setMonth(from.getMonth() - 6);
      break;
    case "1 year":
      from.setFullYear(from.getFullYear() - 1);
      break;
    default:
      return null;
  }
  return { from, to };
}

/**
 * The view model's constructor: EndTime = alarm + 5 minutes; StartTime = EndTime − 10 minutes for a CTRL + click on an
 * FPI point (HasCustomRange), else EndTime − 7 days.
 */
export function initialRange(alarm: Date, hasCustomRange: boolean): { from: Date; to: Date } {
  const to = new Date(alarm.getTime() + 5 * 60000);
  const from = hasCustomRange ? new Date(to.getTime() - 10 * 60000) : new Date(new Date(to).setDate(to.getDate() - 7));
  return { from, to };
}

/**
 * WellDiagnosticsViewModel.AddDataToDataTable: one row per timestamp. A timestamp whose first value is an FPIndicator
 * of 0 never becomes a row (haveZeroFPIndicatorRows), and later values at that time are dropped with it.
 */
export function buildArchivedTable(tags: string[], history: Record<string, HistoryPoint[]>): DiagnosticsRow[] {
  const rows: DiagnosticsRow[] = [];
  const indexed = new Map<number, DiagnosticsRow>();
  const zeroFpi = new Set<number>();
  tags.forEach((tag, i) => {
    for (const [ts, value] of history[tag] ?? []) {
      const existing = indexed.get(ts);
      if (existing) {
        existing.values[i] = value;
        continue;
      }
      if (zeroFpi.has(ts)) continue;
      const row: DiagnosticsRow = { timestamp: ts, values: new Array(tags.length).fill(null) };
      row.values[i] = value;
      if (tag.includes("FPIndicator") && Number(value) === 0) {
        zeroFpi.add(ts);
        continue;
      }
      indexed.set(ts, row);
      rows.push(row);
    }
  });
  return rows;
}

const asDouble = (v: unknown): number | null => {
  if (v === null || v === undefined || typeof v === "boolean") return null;
  const n = typeof v === "number" ? v : Number(String(v).trim());
  return Number.isFinite(n) && String(v).trim() !== "" ? n : null;
};

/**
 * GetTopContributorColumns: for non-administrators, the three of columns 2–7 (the diagnostic confidences) with the
 * highest average of their positive values. Returns value indexes (column − 1).
 */
export function topContributors(rows: DiagnosticsRow[], columnCount: number): number[] {
  const averages: { index: number; avg: number }[] = [];
  for (let col = 2; col <= 7; col++) {
    if (columnCount <= col) continue;
    let sum = 0;
    let count = 0;
    for (const r of rows) {
      const v = asDouble(r.values[col - 1]);
      if (v !== null && v > 0) {
        sum += v;
        count++;
      }
    }
    if (count > 0) averages.push({ index: col - 1, avg: sum / count });
  }
  // OrderByDescending is stable: ties keep column order.
  return averages
    .map((a, order) => ({ ...a, order }))
    .sort((a, b) => b.avg - a.avg || a.order - b.order)
    .slice(0, 3)
    .map((a) => a.index);
}

export type DiagnosticsDisplay =
  | { kind: "rows"; columns: { tag: string; header: string; index: number }[]; rows: DiagnosticsRow[] }
  | { kind: "noContributors" };

/**
 * The grid after a fetch: newest first. Administrators see every column; others Timestamp, the first measure and
 * the top contributors — or "No contributors available" (with the same alert) when there are none.
 */
export function displayTable(rows: DiagnosticsRow[], columns: { tag: string; header: string }[], isAdmin: boolean): DiagnosticsDisplay {
  const sorted = [...rows].sort((a, b) => b.timestamp - a.timestamp);
  const all = columns.map((c, index) => ({ ...c, index }));
  if (isAdmin) return { kind: "rows", columns: all, rows: sorted };
  const top = topContributors(rows, columns.length + 1);
  if (top.length === 0) return { kind: "noContributors" };
  const keep = [...new Set([0, ...top])].filter((i) => i < all.length);
  return { kind: "rows", columns: keep.map((i) => all[i]), rows: sorted };
}

/** NormalizeColumnName: the header's last line (the tag — or "(unit)" when the point has one). */
export const normalizeColumnName = (header: string) => (header.includes("\n") ? header.split("\n").at(-1)! : header);

/** "{0:MM/dd/yyyy hh:mm:ss tt}" (the Timestamp column's DataFormatString). */
export function gridTime(ms: number) {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  const h = d.getHours() % 12 || 12;
  return `${p(d.getMonth() + 1)}/${p(d.getDate())}/${d.getFullYear()} ${p(h)}:${p(d.getMinutes())}:${p(d.getSeconds())} ${d.getHours() < 12 ? "AM" : "PM"}`;
}

/** DateTime.ToString() (en-US "G"): what the prompt's "Timestamp:" lines carry. */
function dotnetDateTime(ms: number) {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  const h = d.getHours() % 12 || 12;
  return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()} ${h}:${p(d.getMinutes())}:${p(d.getSeconds())} ${d.getHours() < 12 ? "AM" : "PM"}`;
}

const percent = (v: unknown) => {
  const n = asDouble(v);
  return n === null ? "0%" : `${Math.round(n * 100)}%`;
};

const CONFIDENCES: [number, string][] = [
  [2, "Gas Interference"],
  [3, "Tubing Obstruction"],
  [4, "Tubing Leak"],
  [5, "Intake Obstruction"],
  [6, "Motor Stress"],
  [7, "Cable Stress"],
];

/** AnalyseCommandExecute: one event block per row of the archived table, then the fixed instructions. */
export function summarisePrompt(rows: DiagnosticsRow[], displayWellName: string | null): string {
  const events = rows.map((r) => {
    const fp = asDouble(r.values[0]) ?? 0;
    const message = fp >= 0.8 ? "Failure is imminent or may have already occurred" : fp >= 0.65 ? "Recurrent FPI alarm requires supervisory level acknowledgment" : "Field verification is required";
    const details = CONFIDENCES.map(([col, name]) => [percent(r.values[col - 1]), name] as const)
      .filter(([p]) => p !== "0%")
      .map(([p, name]) => `${p} confidence for ${name}`);
    const detailsStr = details.length ? details.join(", ") : "No significant failure modes detected";
    return `Well: ${displayWellName ?? ""}\r\nTimestamp: ${dotnetDateTime(r.timestamp)}\r\nMessage: ${message}\r\nDetails: ${detailsStr}`;
  });
  const indent = "\r\n                ";
  return (
    "Imagine a model that spits out a natural language interpretation of the following FPI (Failure prediction) events:" +
    indent +
    events.join("\r\n\r\n") +
    indent +
    "Display obstruction confidences, but exclude them from the analysis as the well operator has indicated that they are not a recurring problem for this client." +
    indent +
    "Give me a detailed system report that has the following sections:a text summarizing the history of FPI alerts for this well"
  );
}

export type DdtActionGroup = { title: string; steps: string[]; monitoring: string[] };
export type DdtRecommendation = { scenario: string; actions: DdtActionGroup[]; observations: string[] };

/** GetDdtRecommendations: the "Show optimization actions" dialogs, by column (tag) name. */
export const DDT_RECOMMENDATIONS: Record<string, DdtRecommendation> = {
  TubingLeakConfidence: {
    scenario: "Tubing Leak",
    actions: [
      { title: lk("WellDiagnostics_ACTION1SurfaceShutInCommunication"), steps: ["Close TWV, keep TMV open", "Keep annulus valve closed", "Isolate tubing at surface"], monitoring: ["Tubing pressure build-up", "Annulus pressure response"] },
      { title: lk("WellDiagnostics_ACTION2AnnulusBleedAndRebuild"), steps: ["Bleed annulus pressure to low value", "Close annulus valve"], monitoring: ["Annulus pressure rebuild", "Tubing pressure behavior"] },
      { title: lk("WellDiagnostics_ACTION3TubingPressureIntegrityTest"), steps: ["Shut-in well, stop ESP", "Apply controlled tubing pressure", "Isolate test source"], monitoring: ["Tubing pressure decay", "Annulus pressure change"] },
      {
        title: lk("WellDiagnostics_ACTION4ConfirmIsolationOfSurface"),
        steps: ["Verify annulus valve integrity", "Check tubing & annulus gauge calibration", "Ensure no surface cross-connections", "Check no control line leaks"],
        monitoring: [],
      },
    ],
    observations: ["Annulus follows tubing → communication", "Annulus rebuild without source → leak", "Tubing decay + annulus rise → confirmed leak", "No pressure response → leak unlikely"],
  },
  GasInterferenceConfidence: {
    scenario: "Gas Interference",
    actions: [
      { title: lk("WellDiagnostics_ACTION1StabilityAssessment"), steps: ["Run at steady frequency", "Observe system behavior"], monitoring: ["Amps fluctuation", "Discharge pressure oscillation", "Intake pressure oscillation"] },
      { title: lk("WellDiagnostics_ACTION2FrequencyReductionTest"), steps: ["Reduce frequency (5–10 Hz)", "Keep choke unchanged"], monitoring: ["Stability of amps", "Pressure stability", "Rate"] },
      { title: lk("WellDiagnostics_ACTION3BackpressureTest"), steps: ["Slightly close choke", "Maintain frequency"], monitoring: ["Stability improvement", "Pressure behavior", "Rate"] },
      { title: lk("WellDiagnostics_ACTION4ControlledRestart"), steps: ["Restart at low frequency", "Increase gradually"], monitoring: ["Frequency where instability begins", "Amps behavior"] },
    ],
    observations: [
      "Oscillatory amps/pressure → gas interference",
      "Stabilizes at lower freq → reduced gas fraction",
      "Improves with backpressure → gas handling improvement",
      "Instability above threshold → pump gas limit",
    ],
  },
  IntakeObstructionConfidence: {
    scenario: "Plugged Intake",
    actions: [
      { title: lk("WellDiagnostics_ACTION1IntakePressureAssessment"), steps: ["Compare intake pressure vs historical", "Run at steady state"], monitoring: ["Intake pressure", "Discharge pressure"] },
      { title: lk("WellDiagnostics_ACTION2FrequencyReductionShutIn"), steps: ["Reduce frequency (5–10 Hz)", "Shut-in well (close TWV, stop ESP)"], monitoring: ["Intake pressure response", "Build-up toward reservoir pressure"] },
      { title: lk("WellDiagnostics_ACTION3RestartTest"), steps: ["Restart at low frequency", "Increase gradually"], monitoring: ["Intake pressure drop", "Amps response"] },
      { title: lk("WellDiagnostics_ACTION4AnnulusPressureConfirmation"), steps: ["Monitor annulus pressure during flowing and shut-in"], monitoring: [] },
    ],
    observations: [
      "Low intake vs historical → restriction",
      "Improves at lower freq → supply limitation",
      "Strong shut-in build-up → intake plugging",
      "Weak build-up → reservoir issue",
      "No annulus response → not tubing leak",
    ],
  },
  TubingObstructionConfidence: {
    scenario: "Tubing Flow Restriction",
    actions: [
      { title: lk("WellDiagnostics_ACTION1DifferentialPressureCheck"), steps: ["Calculate Discharge – THP", "Compare with historical"], monitoring: ["Pressure differential", "Flow rate"] },
      { title: lk("WellDiagnostics_ACTION2FrequencyStepTest"), steps: ["Increase frequency (+5 Hz)", "Keep choke unchanged"], monitoring: ["Pressure change", "Rate response", "Amps"] },
      { title: lk("WellDiagnostics_ACTION3ChokeSensitivity"), steps: ["Slightly open choke", "Observe system"], monitoring: ["THP response", "Rate response"] },
      { title: lk("WellDiagnostics_ACTION4ShutInTest"), steps: ["Close TWV", "Stop ESP"], monitoring: ["Tubing pressure behavior", "Annulus independence"] },
    ],
    observations: [
      "High discharge–THP diff → tubing friction",
      "Pressure rise with weak rate → restriction",
      "No choke response → tubing restriction",
      "Rate improves with choke → surface restriction",
      "No annulus interaction → not leak",
    ],
  },
  MotorOverheatingConditionIndex: {
    scenario: "ESP Pump Wear",
    actions: [
      { title: lk("WellDiagnostics_ACTION1DifferentialHeadComparison"), steps: ["Calculate Discharge – Intake", "Compare with historical"], monitoring: ["Differential pressure", "Rate"] },
      { title: lk("WellDiagnostics_ACTION2FrequencyStepTest"), steps: ["Increase frequency (+5 Hz)", "Observe response"], monitoring: ["Differential response", "Amps", "Rate"] },
      { title: lk("WellDiagnostics_ACTION3BackpressureTest"), steps: ["Slightly close choke", "Keep frequency constant"], monitoring: ["Rate drop", "Discharge pressure response"] },
    ],
    observations: [
      "Lower differential vs historical → efficiency loss",
      "Weak response to frequency → pump wear",
      "Rate drops with small backpressure → internal wear",
      "Stable but degraded → pump wear confirmed",
    ],
  },
};
