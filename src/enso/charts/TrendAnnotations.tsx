import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { ChevronUp, MessageSquare, Plus, Trash2, X } from "lucide-react";
import type { ChartLine, ChartOverlay } from "@ds/charts/TimeSeriesChart";
import { AlertDialog, ConfirmDialog, PromptDialog } from "@ds/components/dialogs";
import { useTokens } from "@ds/theme/tokens";
import { cn } from "@ds/utils/cn";
import { apiGet, apiPost, getUsername } from "@/lib/api";
import { formatDate } from "../dotnetFormat";

// ---------------------------------------------------------------------------------------------------------------
// Recorded events (EnsoTrend.IsScheduledMaintenanceVisible): cycle start / end and failure lines with their labels.
// ---------------------------------------------------------------------------------------------------------------

type RecordedEvent = {
  id: number;
  asset: string | null;
  startTimestamp: string;
  endTimestamp: string | null;
  externalEventType: string | null;
  internalEventType: string | null;
  comments: string | null;
};

const SCHEDULED_MAINTENANCE = "SCHEDULED MAINTENANCE";
const MISC = "MISCELLANEOUS EVENT";

/** The devices of a trend's tags (TagName.Split('.')[0]). */
export const devicesOf = (tags: string[]) => Array.from(new Set(tags.map((t) => t.split(".")[0]).filter(Boolean)));

/**
 * AddMaintenanceCycleAnnoataion / AddRecordedFailureAnnoataion: maintenance and miscellaneous events get a green start
 * and (when ended) a red end line, failures a red line; each line carries its label at the top.
 */
export function useRecordedEventAnnotations(enabled: boolean, tags: string[], range: { from: Date; to: Date } | null) {
  const { t } = useTranslation();
  const { resolve } = useTokens();
  const devices = devicesOf(tags);
  const { data } = useQuery<RecordedEvent[]>({
    queryKey: ["trend-events", devices.join(","), range?.from.getTime(), range?.to.getTime()],
    queryFn: () =>
      apiGet(`/api/recorded-events/trend?devices=${encodeURIComponent(devices.join(","))}&start=${encodeURIComponent(range!.from.toISOString())}&end=${encodeURIComponent(range!.to.toISOString())}`),
    enabled: enabled && !!range && devices.length > 0,
    staleTime: 60_000,
  });

  return useMemo(() => {
    const lines: ChartLine[] = [];
    const overlays: ChartOverlay[] = [];
    if (!enabled || !data) return { lines, overlays };
    const label = (id: string, x: number, text: string[]) =>
      overlays.push({
        id,
        x,
        node: (
          <div className="-translate-x-1/2 whitespace-pre-line rounded-sm bg-neutral/70 px-1 py-0.5 text-[11px] font-semibold leading-tight text-white shadow-sm" style={{ width: 150 }}>
            {text.join("\n")}
          </div>
        ),
      });
    const type = (e: RecordedEvent) => (e.externalEventType ? [t("Charts_EventType", { type: e.externalEventType })] : []);
    for (const e of data) {
      const start = Date.parse(e.startTimestamp);
      if (!Number.isFinite(start)) continue;
      if (e.internalEventType === SCHEDULED_MAINTENANCE || e.internalEventType === MISC) {
        lines.push({ kind: "x", x: start, color: resolve("success") });
        label(`ev-${e.id}-start`, start, [
          t("Charts_CycleId", { id: e.id }),
          t("Charts_EventWell", { well: e.asset ?? "" }),
          t("Charts_EventStart", { time: formatDate(new Date(start), "MM/dd/yyyy HH:mm:ss") }),
          ...type(e),
          t("Charts_EventComments", { comments: e.comments ?? "" }),
        ]);
        const end = e.endTimestamp ? Date.parse(e.endTimestamp) : NaN;
        if (Number.isFinite(end)) {
          lines.push({ kind: "x", x: end, color: resolve("danger") });
          label(`ev-${e.id}-end`, end, [
            t("Charts_CycleId", { id: e.id }),
            t("Charts_EventWell", { well: e.asset ?? "" }),
            t("Charts_EventEnd", { time: formatDate(new Date(end), "MM/dd/yyyy  HH:mm:ss") }),
            ...type(e),
            t("Charts_EventComments", { comments: e.comments ?? "" }),
          ]);
        }
      } else {
        lines.push({ kind: "x", x: start, color: resolve("danger") });
        label(`ev-${e.id}-failure`, start, [t("Charts_EventWell", { well: e.asset ?? "" }), t("Charts_FailureDate", { date: formatDate(new Date(start), "MM/dd/yyyy") }), ...type(e)]);
      }
    }
    return { lines, overlays };
  }, [enabled, data, resolve, t]);
}

// ---------------------------------------------------------------------------------------------------------------
// FPI thresholds (EnsoTrend.IsFPIThresholdsVisible): 0.6 (yellow) and 1 (red) on the FPI tag's axis.
// ---------------------------------------------------------------------------------------------------------------

export function useFpiThresholdLines(enabled: boolean, configTags: { tagName?: string }[], axisOfTag: (tag: string) => number | undefined): ChartLine[] {
  const { resolve } = useTokens();
  return useMemo(() => {
    if (!enabled) return [];
    // AddFailurePredictionAnnotations: the last configured tag whose name contains "fpi".
    const fpi = [...configTags].reverse().find((c) => c.tagName?.toLowerCase().includes("fpi"))?.tagName;
    if (!fpi) return [];
    const axis = axisOfTag(fpi);
    if (axis === undefined) return [];
    return [
      { kind: "y", y: 0.6, axis, color: resolve("caution"), label: "0.6", labelColor: "#000" },
      { kind: "y", y: 1, axis, color: resolve("danger"), label: "1", labelColor: "#fff" },
    ];
  }, [enabled, configTags, axisOfTag, resolve]);
}

// ---------------------------------------------------------------------------------------------------------------
// Device status (EnsoTrend.IsUp): the first device status tag's value against its condition.
// ---------------------------------------------------------------------------------------------------------------

export type DeviceStatusTag = { tagName?: string; conditionalOperator?: string; conditionalValue?: string };

export function isDeviceUp(status: DeviceStatusTag | undefined, value: unknown, dataType: string | null | undefined): boolean {
  if (!status) return false;
  const op = status.conditionalOperator ?? "Equals";
  const compare = (current: number, target: number) =>
    (op === "Equals" && (dataType === "Decimal" ? Math.abs(current - target) < 1e-9 : current === target)) ||
    (op === "LessThan" && current < target) ||
    (op === "LessThanOrEqualTo" && current <= target) ||
    (op === "GreaterThan" && current > target) ||
    (op === "GreaterThanOrEqualTo" && current >= target);
  if (dataType === "Decimal" && typeof value === "number") {
    const target = Number.parseFloat(status.conditionalValue ?? "");
    return Number.isFinite(target) && compare(value, target);
  }
  if (dataType === "Numeric" && typeof value === "number" && Number.isInteger(value)) {
    const target = Number.parseInt(status.conditionalValue ?? "", 10);
    return Number.isFinite(target) && compare(value, target);
  }
  if (dataType === "Boolean" && typeof value === "boolean") {
    const target = (status.conditionalValue ?? "").trim().toLowerCase();
    return (target === "true" || target === "false") && value === (target === "true");
  }
  return false;
}

// ---------------------------------------------------------------------------------------------------------------
// User annotations (comments on points): EnsoTrendSeries.LoadHistoricalAnnotationsAsync, UserGeneratedAnnotation.
// ---------------------------------------------------------------------------------------------------------------

export type AnnotationDto = {
  tagName: string;
  value: number;
  unit?: string | null;
  unitType?: string | null;
  message?: string | null;
  user?: string | null;
  timeStampMs: number;
  timeStampTicks?: number | null;
  timeStampKind?: number;
  createdTicks?: number | null;
  createdKind?: number;
};

/** One marker: the comments on one point of one tag (AddNewAnnotations groups them by timestamp and value). */
type Marker = { id: string; tagName: string; x: number; y: number; comments: AnnotationDto[]; pending: boolean };

export function groupAnnotations(list: AnnotationDto[]): Marker[] {
  const byPoint = new Map<string, Marker>();
  for (const a of list) {
    const id = `${a.tagName}|${a.timeStampMs}|${a.value}`;
    const m = byPoint.get(id) ?? { id, tagName: a.tagName, x: a.timeStampMs, y: a.value, comments: [], pending: false };
    m.comments.push(a);
    byPoint.set(id, m);
  }
  return [...byPoint.values()];
}

/**
 * The annotations of the trend's tags in its history window (reloaded with the history), Shift+click to start one
 * on a point (it disappears again when its first comment is cancelled), comments added / deleted on the card.
 */
export function useUserAnnotations(tags: string[], range: { from: Date; to: Date } | null, reloadKey: unknown, axisOfTag: (tag: string) => number | undefined) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const queryKey = ["trend-annotations", tags.join("|"), range?.from.getTime(), range?.to.getTime(), reloadKey];
  const { data } = useQuery<AnnotationDto[]>({
    queryKey,
    queryFn: () => apiPost("/api/historian/annotations", { tags, from: range!.from.toISOString(), to: range!.to.toISOString() }),
    enabled: !!range && tags.length > 0,
    staleTime: 60_000,
  });
  const [pending, setPending] = useState<Marker | null>(null);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [prompt, setPrompt] = useState<Marker | null>(null);
  const [confirm, setConfirm] = useState<{ kind: "comment" | "all"; marker: Marker; comment?: AnnotationDto } | null>(null);
  const [alert, setAlert] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const me = getUsername();

  const markers = useMemo(() => {
    const list = groupAnnotations(data ?? []);
    return pending && !list.some((m) => m.id === pending.id) ? [...list, pending] : list;
  }, [data, pending]);

  const refresh = () => qc.invalidateQueries({ queryKey: ["trend-annotations"] });
  const toggle = (id: string, show?: boolean) =>
    setOpen((s) => {
      const next = new Set(s);
      if (show ?? !next.has(id)) next.add(id);
      else next.delete(id);
      return next;
    });

  /** EnsoBaseChartA.OnMouseDown with Shift: a new annotation on the clicked point, its card open. */
  const startAt = (tagName: string, x: number, y: number) => {
    const id = `${tagName}|${x}|${y}`;
    const existing = markers.find((m) => m.id === id);
    if (existing) return toggle(existing.id, true);
    const m: Marker = { id, tagName, x, y, comments: [], pending: true };
    setPending(m);
    toggle(id, true);
  };

  const save = async (marker: Marker, message: string) => {
    setBusy(true);
    try {
      // A new point sends its time / value; an existing one copies its first comment's point exactly.
      const base = marker.comments[0];
      const body: Partial<AnnotationDto>[] = [
        base
          ? { tagName: base.tagName, value: base.value, timeStampMs: base.timeStampMs, timeStampTicks: base.timeStampTicks, timeStampKind: base.timeStampKind, message }
          : { tagName: marker.tagName, value: marker.y, timeStampMs: marker.x, message },
      ];
      const res = (await apiPost("/api/historian/annotations/save", body)) as { success: boolean };
      if (!res?.success) throw new Error();
      setPrompt(null);
      if (marker.pending) setPending(null);
      await refresh();
    } catch {
      setAlert(t("Charts_UnableToSaveComment"));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (marker: Marker, comments: AnnotationDto[]) => {
    setConfirm(null);
    try {
      const res = (await apiPost("/api/historian/annotations/delete", comments)) as { success: boolean };
      if (!res?.success) throw new Error();
      await refresh();
    } catch {
      setAlert(t("Charts_CouldNotDeleteComment"));
    }
    if (marker.pending) setPending(null);
  };

  const overlays: ChartOverlay[] = markers
    .filter((m) => axisOfTag(m.tagName) !== undefined)
    .map((m) => ({
      id: `ann-${m.id}`,
      x: m.x,
      y: m.y,
      axis: axisOfTag(m.tagName),
      node: (
        <AnnotationMarker
          marker={m}
          open={open.has(m.id)}
          me={me}
          onToggle={() => toggle(m.id)}
          onAdd={() => setPrompt(m)}
          onDeleteComment={(c) => setConfirm({ kind: "comment", marker: m, comment: c })}
          onDeleteAll={() => setConfirm({ kind: "all", marker: m })}
        />
      ),
    }));

  const dialogs = (
    <>
      <PromptDialog
        open={!!prompt}
        header={t("Charts_AddAnnotation")}
        label=""
        placeholder={t("Charts_EnterYourComment")}
        busy={busy}
        onOk={(text) => prompt && void save(prompt, text)}
        onCancel={() => {
          // AddCommentCommandExecuted: cancelling the first comment of a new annotation removes it.
          if (prompt?.pending) setPending(null);
          setPrompt(null);
        }}
      />
      <ConfirmDialog
        open={confirm?.kind === "comment"}
        header={t("Charts_Confirmation")}
        content={t("Charts_DeleteThisComment")}
        okText={t("Shell_Yes")}
        cancelText={t("Shell_No")}
        onConfirm={() => confirm?.comment && void remove(confirm.marker, [confirm.comment])}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm?.kind === "all"}
        header={t("Charts_Confirm")}
        content={t("Charts_AreYouSureYouWantToDelete")}
        okText={t("Shell_Yes")}
        cancelText={t("Shell_No")}
        onConfirm={() => confirm && void remove(confirm.marker, confirm.marker.comments)}
        onCancel={() => setConfirm(null)}
      />
      <AlertDialog message={alert} onClose={() => setAlert(null)} />
    </>
  );

  return { overlays, startAt, dialogs };
}

/** UserGeneratedAnnotation: the chat icon on the point; expanded, the tag, X / Y and the comments with Add Comment. */
function AnnotationMarker({
  marker,
  open,
  me,
  onToggle,
  onAdd,
  onDeleteComment,
  onDeleteAll,
}: {
  marker: Marker;
  open: boolean;
  me: string;
  onToggle: () => void;
  onAdd: () => void;
  onDeleteComment: (c: AnnotationDto) => void;
  onDeleteAll: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="-translate-x-1/2 -translate-y-full">
      {!open ? (
        <button
          type="button"
          className="flex h-6 w-6 items-center justify-center rounded-full border border-primary/40 bg-card text-primary shadow-md transition-transform hover:scale-110"
          title={marker.tagName}
          aria-label={t("Charts_ShowComments", { tag: marker.tagName })}
          onClick={onToggle}
        >
          <MessageSquare className="h-3.5 w-3.5" />
        </button>
      ) : (
        <div className="w-[240px] rounded-lg border border-border bg-popover p-2 text-[11px] text-popover-foreground shadow-xl animate-in fade-in-0 zoom-in-95" role="dialog" aria-label={marker.tagName}>
          <div className="flex items-center gap-1 border-b border-border pb-1">
            <button type="button" className="text-primary" title={t("Common_Close")} aria-label={t("Common_Close")} onClick={onToggle}>
              <ChevronUp className="h-3.5 w-3.5" />
            </button>
            <span className="min-w-0 flex-1 truncate font-semibold">{marker.tagName}</span>
            {!marker.pending && (
              <button type="button" className="text-danger" title={t("Common_Delete")} aria-label={t("Common_Delete")} onClick={onDeleteAll}>
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <div className="py-1 text-muted-foreground">
            <div>
              {t("Charts_XValue")} <span className="text-foreground">{formatDate(new Date(marker.x), "M/d/yyyy h:mm:ss tt")}</span>
            </div>
            <div>
              {t("Charts_YValue")} <span className="text-foreground">{marker.y.toFixed(3)}</span>
            </div>
          </div>
          <div className="max-h-[140px] space-y-1 overflow-auto">
            {marker.comments.map((c) => (
              <div key={`${c.user}|${c.createdTicks}`} className="flex items-start gap-1 rounded bg-muted/60 px-1.5 py-1">
                <span className="min-w-0 flex-1 break-words">
                  <b>{c.user}</b>: {c.message}
                </span>
                {c.user === me && (
                  <button type="button" className={cn("shrink-0 text-muted-foreground hover:text-danger")} title={t("Common_Delete")} aria-label={t("Common_Delete")} onClick={() => onDeleteComment(c)}>
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            ))}
          </div>
          <button
            type="button"
            className="mt-1.5 flex w-full items-center justify-center gap-1 rounded-md border border-border bg-card py-1 font-medium hover:border-primary hover:text-primary"
            title={t("Charts_AddAnnotation")}
            onClick={onAdd}
          >
            <Plus className="h-3.5 w-3.5" /> {t("Charts_AddComment")}
          </button>
        </div>
      )}
    </div>
  );
}
