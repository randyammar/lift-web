import { tokenColor } from "@ds/theme/tokens";
import { toNumber } from "@/enso/charts/chartKit";

/** The overview views' status brushes (CriticalAlarmBrush, WarningAlarmBrush, NoAlarmBrush, FailedAlarmBrush) as theme tokens. */
export const STATUS_BRUSH = {
  critical: tokenColor("status-down"),
  warning: tokenColor("status-comm"),
  ok: tokenColor("status-up"),
  failed: tokenColor("status-failed"),
} as const;

/** DashboardV2.WellModel.UpdateStatusValue: 1 Up, -3 Failed, 0 Down, anything else Communication Down. */
export function dashboardWellStatus(value: unknown): "Up" | "Failed" | "Down" | "Communication Down" | null {
  const v = toNumber(value);
  if (v === null) return null;
  return v === 1 ? "Up" : v === -3 ? "Failed" : v === 0 ? "Down" : "Communication Down";
}

/** MonitoringAndOptimizationSummaryView.GetAlarmValue: 1 Up, -3 Failed, -2 Down, anything else Communication Down. */
export function summaryAlarmValue(value: number): string {
  if (value === 1) return "Up";
  if (value === -3) return "Failed";
  if (value === -2) return "Down";
  return "Communication Down";
}

export const fpiValue = (value: number) => (value === 0 ? "Normal" : "Warning");
export const dataIntegrityValue = (value: number) => (value > 85 ? "High" : value > 65 ? "Medium" : "Low");
export const vsdValue = (value: number) => (value === 1 ? "Yes" : "No");

/** AlarmCellTemplateSelector / FPI / DataIntegrity / VSD cell template selectors → ellipse fill (null = blank cell). */
export function statusCellBrush(text: string): string | null {
  switch (text) {
    case "Up":
    case "Normal":
    case "High":
    case "Yes":
      return STATUS_BRUSH.ok;
    case "Communication Down":
    case "Warning":
    case "Medium":
      return STATUS_BRUSH.warning;
    case "Down":
    case "Low":
      return STATUS_BRUSH.critical;
    case "Failed":
    case "No":
      return STATUS_BRUSH.failed;
    default:
      return null;
  }
}

/** DashboardV2.BindableEllipse subclasses (VfdEllipse, ProductionAlarmEllipse, FpiEllipse, DataIntegrityEllipse). */
export const ellipseBrush = {
  vfd(v: number) {
    return v === 0 ? STATUS_BRUSH.failed : v === 1 ? STATUS_BRUSH.ok : tokenColor("foreground", 0.35);
  },
  status(v: number) {
    return v === -3 ? STATUS_BRUSH.failed : v === 0 ? STATUS_BRUSH.critical : v === 1 ? STATUS_BRUSH.ok : STATUS_BRUSH.warning;
  },
  fpi(v: number) {
    return v === 0 ? STATUS_BRUSH.ok : STATUS_BRUSH.warning;
  },
  dataIntegrity(v: number) {
    return v > 85 ? STATUS_BRUSH.ok : v > 65 ? STATUS_BRUSH.warning : STATUS_BRUSH.critical;
  },
};

/** Comma-separated well list data point → names (DataIntegrityModel / RlpModel On*Updated: only when it contains a comma). */
export function wellList(value: unknown): string[] {
  if (typeof value !== "string" || !value.includes(",")) return [];
  return value.split(",").map((w) => w.trim());
}

/** String.Format("{0:N0}") in en-US. */
export const n0 = (v: unknown) => {
  const n = toNumber(v);
  return n === null ? "" : n.toLocaleString("en-US", { maximumFractionDigits: 0 });
};
