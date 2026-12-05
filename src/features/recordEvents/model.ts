/** Nybl.Module.MaintenanceScheduler.UI.MaintenanceSchedulerViewModel — the pieces that are not UI. */

export type RecordedEvent = {
  id: number;
  asset: string | null;
  assetDisplayName: string | null;
  cycleAddTimestamp: string;
  username: string | null;
  startTimestamp: string;
  endTimestamp: string | null;
  externalEventType: string | null;
  internalEventType: string | null;
  comments: string | null;
};

export type EventType = { id: number; typeName: string };

/** RecordedEventTypes. */
export const SCHEDULED_MAINTENANCE = "SCHEDULED MAINTENANCE";
export const FAILURE = "REPORTED FAILURE";

/** EVENTS_TYPES_FILTER. */
export const EVENT_CATEGORIES = ["ALL", SCHEDULED_MAINTENANCE, FAILURE];

export const MAX_COMMENT = 200;
export const COMMENT_TOO_LONG = "Comment length should not exceed 200 characters";

/** MaintenanceSchedulerViewModel.Title. */
export function recordEventsTitle(displayName: string | null | undefined, wellName: string) {
  if (displayName && displayName.trim() && displayName !== wellName) return `${displayName}   |   ${wellName}   |  Record Events`;
  return wellName ? `${wellName}   |   Record Events` : "Record Events";
}

/** START_DATE_LABELS / END_DATE_LABELS, picked by IsUsingAddDate. */
export const startDateLabel = (usingAddDate: boolean) => (usingAddDate ? "From: " : "Cycle Start Date: ");
export const endDateLabel = (usingAddDate: boolean) => (usingAddDate ? "To: " : "Cycle End Date: ");

const pad = (n: number) => String(n).padStart(2, "0");

/** A Date → the datetime-local input value (local wall clock). */
export const toLocalInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** The picker's wall-clock value as the gateway's unzoned date-time (what RadDateTimePicker.SelectedValue holds). */
export const toWire = (local: string) => `${local}:00`;

/** A RadGridView's default DateTime cell (the current culture, en-US). */
export function formatDateTime(v: string | null | undefined) {
  if (!v) return "";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-US");
}

/** AddNewCycleExecute's / AddNewEventExecute's client checks, in WPF's order. */
export function validateCycle(startLocal: string, endLocal: string, comments: string): string | null {
  if (!startLocal || !endLocal) return "Select the start and end time.";
  if (new Date(startLocal) > new Date(endLocal)) return "Start Time stamp Can't be after the End Time stamp";
  if (comments.length > MAX_COMMENT) return COMMENT_TOO_LONG;
  return null;
}

export function validateFailure(startLocal: string, comments: string): string | null {
  if (!startLocal) return "Select the event date and time.";
  if (comments.length > MAX_COMMENT) return COMMENT_TOO_LONG;
  return null;
}
