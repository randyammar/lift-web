// Enso.UI.ApplicationBase.Diagnostics: the pure parts of the System Status, Logs and Data Center tabs.

export type DirectorStatus = {
  id: number;
  name: string;
  isActive: boolean;
  statusMessage: string | null;
  statusTimeStamp: string | null;
  lastException: string | null;
  lastExceptionTimeStamp: string | null;
};

export type DiagnosticPoint = {
  tag: string;
  value: unknown;
  displayValue: string | null;
  unit: string | null;
  timeStamp: string | null;
} | null;

export type SystemStatus = {
  user: string;
  connectionType: string;
  passwordChangeAllowed: boolean;
  cpu: DiagnosticPoint;
  memory: DiagnosticPoint;
  directors: DirectorStatus[];
};

export type LogEntry = {
  seq: number;
  timeStamp: string;
  level: string;
  loggerName: string;
  renderedMessage: string;
  threadName: string | null;
  exception: string | null;
};

export type DataCenterRow = {
  key: string;
  displayKey: string | null;
  value: unknown;
  displayValue: string | null;
  timeStamp: string | null;
  quality: string | null;
  unitType: string | null;
  unit: string | null;
  description: string | null;
  maxValue: unknown;
  ioType: string | null;
  visibility: string | null;
  source: string | null;
  directorId: number;
  isInternalToAudience: boolean;
  alarms: number;
  canLoadStatusMessage: boolean;
};

export const MAX_LOG_COUNT = 1000;

/** UpdateLogsView: new entries go on top (newest first), the list keeps at most 1000. */
export function mergeLogs(current: LogEntry[], incoming: LogEntry[]): LogEntry[] {
  if (incoming.length === 0) return current;
  const next = [...[...incoming].reverse(), ...current];
  return next.length > MAX_LOG_COUNT ? next.slice(0, MAX_LOG_COUNT) : next;
}

/**
 * EventTypeToBackgroundColorConverter: ERROR rows are OrangeRed, CRITICAL / EMERGENCY / FATAL Red, ALERT / WARN Yellow,
 * the rest plain — the same log4net level names, mapped to the severity tones the web draws them in.
 */
export type LogTone = "fatal" | "error" | "warn" | null;
export function logTone(level: string | null | undefined): LogTone {
  if (level === "ERROR") return "error";
  if (level === "CRITICAL" || level === "EMERGENCY" || level === "FATAL") return "fatal";
  if (level === "ALERT" || level === "WARN") return "warn";
  return null;
}

const RULES = "Password must be a minimum of 8 characters and must contain an uppercase letter, a lowercase letter and a number.";
export const PASSWORD_HINT = RULES;

/** SystemStatusViewModel.LocallyValidatePassword: null = valid, else the message WPF shows ("" = silently refused). */
export function validatePassword(oldPassword: string, newPassword: string, newPassword2: string): string | null {
  if (!oldPassword || !newPassword || !newPassword2) return "Please enter your old password once and your new password twice.";
  if (!oldPassword.trim() || !newPassword.trim() || !newPassword2.trim()) return "";
  if (newPassword !== newPassword2) return "Your new passwords do not match. Please enter the new password and try again.";
  if (oldPassword === newPassword) return "Please enter a new different password.";
  if (newPassword.length < 8 || !/\p{Lu}/u.test(newPassword) || !/\p{Ll}/u.test(newPassword) || !/\p{N}/u.test(newPassword)) return `Invalid Password. ${RULES}`;
  return null;
}

/**
 * A Data Center row as it stands now: the loaded row, then the live point's value / display value / timestamp, then a
 * loaded calculation status message — the newest of the last two wins, as both write the same WPF DataPoint.
 */
export function liveDataCenterRow(
  row: DataCenterRow,
  current: { v: unknown; d?: string | null; ts?: string | null } | undefined,
  override?: { value: unknown; timeStamp: string },
): DataCenterRow {
  let next = row;
  if (current) next = { ...next, value: current.v, displayValue: current.d ?? null, timeStamp: current.ts ?? next.timeStamp };
  if (override && (!current?.ts || Date.parse(override.timeStamp) >= Date.parse(current.ts)))
    next = { ...next, value: override.value, displayValue: String(override.value ?? ""), timeStamp: override.timeStamp };
  return next;
}
