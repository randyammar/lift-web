import { useLivePoll } from "@/enso/hooks";
import { tokenColor, type TokenName } from "@ds/theme/tokens";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api";
import { formatDate } from "@/enso/dotnetFormat";

export type SeverityLevel = { level: number; name: string; alarmColor: string | null; textColor: string | null; description: string | null; isEnabled: boolean };

export type TriggeredAlarm = {
  alarmGuid: string;
  detectorGuid: string;
  detectorName: string | null;
  alarmMessage: string | null;
  alarmDisplayMessage: string | null;
  currentState: string | null;
  triggerTimeStamp: string | null;
  returnedToNormalTimeStamp: string | null;
  severity: number;
  isAcknowledged: boolean;
  tagName: string;
  wellName: string | null;
};

export type CurrentAlarms = { alarms: TriggeredAlarm[]; canAcknowledge: boolean; canEditDetectors: boolean; isReadOnly: boolean };

export type AlarmEvent = {
  eventTimeStamp: string | null;
  detectorId: string | null;
  detectorType: string | null;
  detectorName: string | null;
  tagName: string | null;
  eventId: string | null;
  eventType: string | null;
  eventMessage: string | null;
  alarmId: string | null;
  alarmDisplayMessage: string | null;
  alarmSeverity: number;
  acknowledgedBy: string | null;
  acknowledgementComment: string | null;
};

export type Detector = {
  id: number;
  detectorGuid: string;
  detectorName: string | null;
  detectorDescription: string | null;
  detectorType: string | null;
  severity: number;
  isEnabled: boolean;
  watchingTags: string[];
};

/** AudienceA.AlarmSeverityLevels. */
export function useSeverities() {
  return useQuery<SeverityLevel[]>({ queryKey: ["alarms", "severities"], queryFn: () => apiGet("/api/alarms/severities"), staleTime: Infinity });
}

/** The triggered alarms, re-synced like AudienceAlarmCenter.AlarmEventsSynchronized (each alarm poll). */
export function useCurrentAlarms() {
  const refetchInterval = useLivePoll(3000);
  return useQuery<CurrentAlarms>({ queryKey: ["alarms", "current"], queryFn: () => apiGet("/api/alarms/current"), refetchInterval });
}

export function severityModel(levels: SeverityLevel[] | undefined, level: number) {
  return levels?.find((l) => l.level === level);
}

/** SeverityLevelToSeverityNameConverter. */
export const severityName = (levels: SeverityLevel[] | undefined, level: number) => severityModel(levels, level)?.name ?? "Undefined";

/** A level's AlarmColor (Director setting: Blue / Yellow / Orange / Red) → its severity token. */
const SEVERITY_TOKENS: Record<string, TokenName> = {
  blue: "severity-information",
  yellow: "severity-urgent",
  orange: "severity-critical",
  red: "severity-very-critical",
};

export function severityToken(levels: SeverityLevel[] | undefined, level: number): TokenName | null {
  const s = severityModel(levels, level);
  return s ? SEVERITY_TOKENS[(s.alarmColor ?? "").toLowerCase()] ?? null : null;
}

/** AlarmSeverityToBackgroundColorConverter: none once returned to normal or for level 0; else a tint of the level's colour. */
export function severityBackground(levels: SeverityLevel[] | undefined, level: number, returnedToNormal: string | null): string {
  const t = severityToken(levels, level);
  if (!t || returnedToNormal || level === 0) return "transparent";
  return tokenColor(t, 0.16);
}

/** AlarmSeverityToForegroundColorConverter: the level's colour while active, the normal text colour once returned to normal. */
export function severityForeground(levels: SeverityLevel[] | undefined, level: number, returnedToNormal: string | null): string {
  const t = severityToken(levels, level);
  if (!t || returnedToNormal || level === 0) return tokenColor("foreground");
  return tokenColor(t);
}

/** AlarmSeverityToTextForgroundColorSingleValueConverter (the counters' level names). */
export function severityTextColor(levels: SeverityLevel[] | undefined, level: number): string {
  const t = severityToken(levels, level);
  return t ? tokenColor(t) : tokenColor("muted-foreground");
}

/** DataFormatString "{0:MM/dd/yyyy hh:mm:ss tt}" for the Director's (user-local) timestamps. */
export function alarmTime(value: string | null | undefined): string {
  if (!value) return "";
  const d = new Date(value);
  return isNaN(d.getTime()) ? "" : formatDate(d, "MM/dd/yyyy hh:mm:ss tt");
}

/** DateTime.ToString() (what the PDF export writes for a date cell). */
export function alarmTimeDefault(value: string | null | undefined): string {
  if (!value) return "";
  const d = new Date(value);
  return isNaN(d.getTime()) ? "" : formatDate(d, "M/d/yyyy h:mm:ss tt");
}

/** RadGridView CSV export: headers, then each row's formatted values, quoted when needed. */
export function toCsv(headers: string[], rows: string[][]): string {
  const q = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return [headers, ...rows].map((r) => r.map(q).join(",")).join("\r\n");
}

export function downloadText(fileName: string, text: string, type = "text/csv") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
