import { useCallback, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiPost, apiSend } from "@/lib/api";
import { DataGrid, type DataGridColumn } from "@ds/components/data-grid";
import { AlertDialog, PromptDialog } from "@ds/components/dialogs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@ds/components/dialog";
import { Button } from "@ds/components/button";
import { useViewTitle } from "@/shell/frameContext";
import { AssetTypes, useSelectedWellOfType } from "../common/assets";
import {
  COMMENT_TOO_LONG,
  EVENT_CATEGORIES,
  MAX_COMMENT,
  endDateLabel,
  formatDateTime,
  recordEventsTitle,
  startDateLabel,
  toLocalInput,
  toWire,
  validateCycle,
  validateFailure,
  type EventType,
  type RecordedEvent,
} from "./model";
import { useTranslation } from "react-i18next";

const ESP = [AssetTypes.ESP_WELL];
const INPUT = "h-[30px] border border-border bg-card px-1.5 text-foreground";
const BUTTON = "h-[30px] border border-border bg-accent px-3 text-foreground hover:bg-border disabled:opacity-50";
const TABS = ["Add New Maintenance Cycle", "Add Reported Failure", "View saved Events"];

type Info = { canDelete: boolean; canAddEventType: boolean; username: string };

/** A Comments cell (CellEditTemplate: a text box, saved when the row edit ends). */
function CommentCell({ row, onSave }: { row: RecordedEvent; onSave: (row: RecordedEvent, comments: string) => void }) {
  const { t: tr } = useTranslation();
  const [text, setText] = useState(row.comments ?? "");
  const commit = () => {
    if (text !== (row.comments ?? "")) onSave(row, text);
  };
  return (
    <input
      className="ds-input h-7 text-xs w-full min-w-[160px]"
      aria-label={tr("RecordEvents_Comments")}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        if (e.key === "Escape") setText(row.comments ?? "");
      }}
    />
  );
}

/** One of the three RadGridViews: the same columns, with Actions (delete) only for administrators. */
function EventsGrid({
  rows,
  kind,
  canDelete,
  onDelete,
  onComment,
  testId,
}: {
  rows: RecordedEvent[];
  kind: "cycle" | "failure" | "saved";
  canDelete: boolean;
  onDelete: (row: RecordedEvent) => void;
  onComment: (row: RecordedEvent, comments: string) => void;
  testId: string;
}) {
  const { t: tr } = useTranslation();
  const columns: DataGridColumn<RecordedEvent>[] = useMemo(() => {
    const dt = (v: unknown) => formatDateTime(v as string | null);
    const added = kind === "saved" ? "Event Date Added" : "Date Added";
    const cols: DataGridColumn<RecordedEvent>[] = [
      { key: "added", header: added, value: (r) => r.cycleAddTimestamp, format: dt },
      { key: "asset", header: tr("RecordEvents_AssetName"), value: (r) => r.assetDisplayName },
      { key: "user", header: tr("RecordEvents_AddedBy"), value: (r) => r.username },
    ];
    if (kind === "failure") cols.push({ key: "date", header: tr("RecordEvents_EventDate"), value: (r) => r.startTimestamp, format: dt });
    else {
      cols.push({ key: "start", header: kind === "saved" ? "Event Start Time" : "Cycle Start Time", value: (r) => r.startTimestamp, format: dt });
      cols.push({ key: "end", header: kind === "saved" ? "Event End Time" : "Cycle End Time", value: (r) => r.endTimestamp, format: dt, groupable: false });
    }
    cols.push({ key: "type", header: tr("Common_EventType"), value: (r) => r.externalEventType });
    cols.push({
      key: "comments",
      header: tr("RecordEvents_Comments"),
      value: (r) => r.comments,
      groupable: false,
      render: (r) => <CommentCell key={`${r.id}:${r.comments ?? ""}`} row={r} onSave={onComment} />,
    });
    if (canDelete)
      cols.push({
        key: "actions",
        header: tr("Common_Actions"),
        sortable: false,
        filterable: false,
        groupable: false,
        align: "center",
        value: () => null,
        render: (r) => (
          <button type="button" title={tr("Common_Delete")} aria-label={tr("Common_Delete")} className="cursor-pointer hover:opacity-80" onClick={() => onDelete(r)}>
            <img src="/lift/vector/RemoveIcon.svg" alt="" width={14} height={14} />
          </button>
        ),
      });
    return cols;
  }, [kind, canDelete, onDelete, onComment, tr]);
  return <DataGrid search rows={rows} columns={columns} rowKey={(r) => String(r.id)} className="min-h-0 flex-1" emptyText="" testId={testId} defaultMinWidth={110} />;
}

/**
 * Nybl.Module.MaintenanceScheduler.UI.MaintenanceSchedulerView ("Record Events"): a tab for new scheduled
 * maintenance cycles, one for reported failures and one that searches the saved events. The start / end,
 * comment and event type fields are shared between the tabs, as in the view model.
 */
export default function RecordEventsView() {
  const { t: tr } = useTranslation();
  const qc = useQueryClient();
  const well = useSelectedWellOfType(ESP);
  const wellName = well?.name ?? "";
  useViewTitle(recordEventsTitle(well?.displayName, wellName));

  const { data: info } = useQuery<Info>({ queryKey: ["recorded-events", "info"], queryFn: () => apiGet("/api/recorded-events/info"), staleTime: 60_000 });
  const { data: types = [] } = useQuery<EventType[]>({ queryKey: ["recorded-events", "types"], queryFn: () => apiGet("/api/recorded-events/types") });
  const canDelete = !!info?.canDelete;
  const canAddEventType = !!info?.canAddEventType;

  const [tab, setTab] = useState(0);
  const [start, setStart] = useState(() => toLocalInput(new Date(Date.now() - 30 * 86_400_000)));
  const [end, setEnd] = useState(() => toLocalInput(new Date()));
  const [comments, setComments] = useState("");
  const [typeName, setTypeName] = useState("");
  const [byAddDate, setByAddDate] = useState(false);
  const [allAssets, setAllAssets] = useState(false);
  const [category, setCategory] = useState(EVENT_CATEGORIES[0]);

  const [newCycles, setNewCycles] = useState<RecordedEvent[]>([]);
  const [failures, setFailures] = useState<RecordedEvent[]>([]);
  const [saved, setSaved] = useState<RecordedEvent[]>([]);

  const [busy, setBusy] = useState(false);
  const [alert, setAlert] = useState<string | null>(null);
  const [addingType, setAddingType] = useState(false);
  const [typeError, setTypeError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<RecordedEvent | null>(null);

  const fail = (e: unknown) => setAlert(e instanceof Error ? e.message : String(e));

  const selectTab = (i: number) => {
    setTab(i);
    setComments(""); // SelectedTab clears the comment
  };

  const addCycle = async () => {
    if (!wellName) return setAlert("No ESP well selected.");
    const invalid = validateCycle(start, end, comments);
    if (invalid) return setAlert(invalid);
    setBusy(true);
    try {
      const row = (await apiPost("/api/recorded-events/cycle", { well: wellName, start: toWire(start), end: toWire(end), comments, eventType: typeName || null })) as RecordedEvent;
      setNewCycles((r) => [...r, row]);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const addFailure = async () => {
    if (!wellName) return setAlert("No ESP well selected.");
    const invalid = validateFailure(start, comments);
    if (invalid) return setAlert(invalid);
    setBusy(true);
    try {
      const row = (await apiPost("/api/recorded-events/failure", { well: wellName, date: toWire(start), comments, eventType: typeName || null })) as RecordedEvent;
      setFailures((r) => [...r, row]);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const fetchSaved = async () => {
    if (!allAssets && !wellName) return setAlert("No ESP well selected.");
    setBusy(true);
    try {
      const q = new URLSearchParams({ start: toWire(start), end: toWire(end), byAddDate: String(byAddDate), allAssets: String(allAssets), category });
      if (!allAssets) q.set("well", wellName);
      setSaved((await apiGet(`/api/recorded-events?${q}`)) as RecordedEvent[]);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  /** OnGridViewRowEditEnded: the 200-character check, then AddRecordedEventComment. */
  const saveComment = useCallback(async (row: RecordedEvent, text: string) => {
    if (text.length > MAX_COMMENT) return setAlert(COMMENT_TOO_LONG);
    try {
      await apiSend("PUT", `/api/recorded-events/${row.id}/comments`, { comments: text });
      const patch = (rs: RecordedEvent[]) => rs.map((r) => (r.id === row.id ? { ...r, comments: text } : r));
      setNewCycles(patch);
      setFailures(patch);
      setSaved(patch);
    } catch (e) {
      setAlert(e instanceof Error ? e.message : String(e));
    }
  }, []);

  /** ActionSelectedCommandExcuted: removes the event from all three grids. */
  const confirmDelete = async () => {
    const row = toDelete;
    if (!row) return;
    setBusy(true);
    try {
      await apiSend("DELETE", `/api/recorded-events/${row.id}`);
      const drop = (rs: RecordedEvent[]) => rs.filter((r) => r.id !== row.id);
      setNewCycles(drop);
      setFailures(drop);
      setSaved(drop);
      setToDelete(null);
    } catch (e) {
      setToDelete(null);
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const addType = async (name: string) => {
    setBusy(true);
    setTypeError(null);
    try {
      await apiPost("/api/recorded-events/types", { typeName: name.trim() });
      await qc.invalidateQueries({ queryKey: ["recorded-events", "types"] });
      setAddingType(false);
    } catch (e) {
      setTypeError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const dateField = (label: string, value: string, set: (v: string) => void) => (
    <label className="m-2.5 flex items-center gap-2.5">
      <span className="font-semibold text-foreground">{label}</span>
      <input type="datetime-local" aria-label={label.trim().replace(/:$/, "")} className={`${INPUT} w-[200px]`} value={value} onChange={(e) => set(e.target.value)} />
    </label>
  );

  const typeField = (width: string) => (
    <div className="m-2.5 flex items-center gap-2.5">
      <label className="flex items-center gap-2.5">
        <span className="font-semibold text-foreground">{tr("Common_EventType")}</span>
        <select aria-label={tr("Common_EventType")} className={`${INPUT} ${width}`} value={typeName} onChange={(e) => setTypeName(e.target.value)}>
          <option value="" />
          {types.map((t) => (
            <option key={t.id} value={t.typeName}>
              {t.typeName}
            </option>
          ))}
        </select>
      </label>
      {canAddEventType && (
        <button type="button" className={BUTTON} onClick={() => setAddingType(true)}>
          {tr("RecordEvents_AddNewType")}
        </button>
      )}
    </div>
  );

  const commentRow = (onAdd: () => void) => (
    <div className="grid grid-cols-2 items-center gap-2.5 pb-2.5 pl-2.5">
      <input aria-label={tr("RecordEvents_AddComment")} placeholder={tr("RecordEvents_AddComment")} className="ds-input h-7 text-xs" value={comments} onChange={(e) => setComments(e.target.value)} />
      <div>
        <button type="button" className={`${BUTTON} w-[100px] p-[5px]`} disabled={busy} onClick={onAdd}>
          {tr("Common_Add")}
        </button>
      </div>
    </div>
  );

  return (
    <div className="relative flex h-full min-h-[420px] flex-col bg-card text-foreground" data-testid="record-events">
      <div role="tablist" className="flex border-b border-border bg-muted">
        {TABS.map((t, i) => (
          <button key={t} role="tab" aria-selected={tab === i} className={`border-r border-border px-4 py-1.5 ${tab === i ? "bg-card font-semibold" : "hover:bg-primary/10"}`} onClick={() => selectTab(i)}>
            {t}
          </button>
        ))}
      </div>

      {tab === 0 && (
        <div className="flex min-h-0 flex-1 flex-col" role="tabpanel">
          <div className="grid grid-cols-3 items-center">
            {dateField(startDateLabel(false), start, setStart)}
            {dateField(endDateLabel(false), end, setEnd)}
            {typeField("w-[120px]")}
          </div>
          {commentRow(addCycle)}
          <EventsGrid rows={newCycles} kind="cycle" canDelete={canDelete} onDelete={setToDelete} onComment={saveComment} testId="new-cycles-grid" />
        </div>
      )}

      {tab === 1 && (
        <div className="flex min-h-0 flex-1 flex-col" role="tabpanel">
          <div className="grid grid-cols-3 items-center">
            {dateField("Event DateTime", start, setStart)}
            {typeField("w-[200px]")}
          </div>
          {commentRow(addFailure)}
          <EventsGrid rows={failures} kind="failure" canDelete={canDelete} onDelete={setToDelete} onComment={saveComment} testId="failures-grid" />
        </div>
      )}

      {tab === 2 && (
        <div className="flex min-h-0 flex-1 flex-col" role="tabpanel">
          <div className="grid grid-cols-3 items-center">
            {dateField(startDateLabel(byAddDate), start, setStart)}
            {dateField(endDateLabel(byAddDate), end, setEnd)}
            <label className="m-2.5 flex items-center gap-2.5">
              <span className="font-semibold text-foreground">{tr("RecordEvents_EventCategory")}</span>
              <select aria-label={tr("RecordEvents_EventCategory")} className={`${INPUT} w-[200px]`} value={category} onChange={(e) => setCategory(e.target.value)}>
                {EVENT_CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="grid grid-cols-3 items-center pb-2.5 pl-2.5">
            <label className="flex items-center gap-1.5">
              <input type="checkbox" className="accent-primary" checked={byAddDate} onChange={(e) => setByAddDate(e.target.checked)} />
              {tr("RecordEvents_SearchByDateAdded")}
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" className="accent-primary" checked={allAssets} onChange={(e) => setAllAssets(e.target.checked)} />
              {tr("RecordEvents_SearchForAllAssets")}
            </label>
            <div>
              <button type="button" className={`${BUTTON} w-[100px] p-[5px]`} disabled={busy} onClick={fetchSaved}>
                {tr("RecordEvents_Fetch")}
              </button>
            </div>
          </div>
          <EventsGrid rows={saved} kind="saved" canDelete={canDelete} onDelete={setToDelete} onComment={saveComment} testId="saved-events-grid" />
        </div>
      )}

      {busy && <div className="absolute inset-0 z-10 flex items-center justify-center bg-card/60">{tr("RecordEvents_Working")}</div>}

      <PromptDialog open={addingType} header={tr("RecordEvents_AddEventType")} label={tr("RecordEvents_EventType")} busy={busy} error={typeError} onOk={addType} onCancel={() => setAddingType(false)} />
      <AlertDialog message={alert} onClose={() => setAlert(null)} />
      <Dialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{tr("RecordEvents_DeleteEvent")}</DialogTitle>
            <DialogDescription className="text-foreground">
              {tr("RecordEvents_DeleteEventConfirm", { type: toDelete?.externalEventType ? `"${toDelete.externalEventType}" ` : "", asset: toDelete?.assetDisplayName ?? toDelete?.asset, time: formatDateTime(toDelete?.startTimestamp) })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setToDelete(null)}>
              {tr("Cancel")}
            </Button>
            <Button disabled={busy} onClick={confirmDelete}>
              {tr("Common_Delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
