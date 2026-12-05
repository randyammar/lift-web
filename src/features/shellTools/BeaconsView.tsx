import { useLivePoll } from "@/enso/hooks";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCheck, FileSpreadsheet, FileText, Plus, RefreshCw, Search, Trash2, Bell } from "lucide-react";
import { apiGet, apiPost, apiSend, downloadAuthedPost } from "@/lib/api";
import { cn } from "@ds/utils/cn";
import { DataGrid, type DataGridColumn } from "@ds/components/data-grid";
import { useColumnChooser } from "@ds/components/column-chooser";
import { AlertDialog, ConfirmDialog, PromptDialog } from "@ds/components/dialogs";
import { DetectorSettingsEditor, NewDetectorForm } from "./DetectorEditor";
import { EventActionButtons, EventActionExpander, useEventActions } from "./beaconActions";
import type { ViewProps } from "@/shell/viewRegistry";
import {
  alarmTime,
  alarmTimeDefault,
  downloadText,
  severityBackground,
  severityForeground,
  severityName,
  severityTextColor,
  toCsv,
  useSeverities,
  type SeverityLevel,
} from "../alarms/alarmsApi";
import { newAlarmCount, nextPage, previousPage, severityCounts, showingMessage, type Beacon, type BeaconDetector, type BeaconHistory, type CurrentBeacons } from "./model";
import { useTranslation } from "react-i18next";

const BTN = "flex items-center gap-1 border border-border bg-card px-2.5 py-1 text-foreground disabled:opacity-40";
const INPUT = "h-[24px] border border-border bg-card px-1 text-foreground";

const toLocalInput = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

function SeverityCell({ levels, level, acknowledged }: { levels?: SeverityLevel[]; level: number; acknowledged: boolean }) {
  // AlarmSeverityToBackgroundColorConverter gets the beacon itself (not a date) — only level 0 is transparent.
  return (
    <span
      className="inline-flex min-w-[84px] items-center justify-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold"
      style={{ background: severityBackground(levels, level, null), color: severityForeground(levels, level, null) }}
      data-acknowledged={acknowledged}
    >
      <Bell className="h-3.5 w-3.5" />
      {severityName(levels, level)}
    </span>
  );
}

type Col = DataGridColumn<Beacon> & { exportValue: (b: Beacon) => string; csvValue?: (b: Beacon) => string };

/** The beacon columns of ActivatedBeaconView's Alarms and History grids (the commented-out ones are left out, as in WPF). */
const dataColumns = (levels: SeverityLevel[] | undefined): Col[] => [
  { key: "Timestamp", header: "Timestamp", value: (b) => b.timestamp, format: (v) => alarmTime(v as string), exportValue: (b) => alarmTimeDefault(b.timestamp), csvValue: (b) => alarmTime(b.timestamp) },
  { key: "Severity", header: "Severity", width: 180, value: (b) => severityName(levels, b.severity), exportValue: (b) => severityName(levels, b.severity), render: (b) => <SeverityCell levels={levels} level={b.severity} acknowledged={b.isAcknowledged} /> },
  { key: "TagName", header: "TagName", value: (b) => b.tagName, exportValue: (b) => b.tagName },
  { key: "Display Name", header: "Display Name", value: (b) => b.displayName ?? "", exportValue: (b) => b.displayName ?? "" },
  { key: "Message", header: "Message", align: "left", minWidth: 240, value: (b) => b.message ?? "", exportValue: (b) => b.message ?? "" },
  { key: "Acknowledged By", header: "Acknowledged By", value: (b) => b.acknowledgedBy ?? "", exportValue: (b) => b.acknowledgedBy ?? "" },
  { key: "Acknowledged Timestamp", header: "Acknowledged Timestamp", value: (b) => b.acknowledgedTimestamp ?? "", format: (v) => alarmTime(v as string), exportValue: (b) => alarmTimeDefault(b.acknowledgedTimestamp), csvValue: (b) => alarmTime(b.acknowledgedTimestamp) },
  { key: "Acknowledged Comment", header: "Acknowledged Comment", value: (b) => b.acknowledgementComment ?? "", exportValue: (b) => b.acknowledgementComment ?? "" },
];

function useAck(canAck: boolean, readOnly: boolean, invalidate: () => void, extra?: () => Record<string, unknown>) {
  const [prompt, setPrompt] = useState<{ header: string; ids: number[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [alert, setAlert] = useState<string | null>(null);
  return {
    prompt,
    busy,
    error,
    alert,
    setAlert,
    cancel: () => setPrompt(null),
    start(ids: number[], header: string) {
      if (readOnly) return setAlert("Application Audience is read only");
      if (!canAck) return setAlert("You don't have the permission to acknowledge alarms");
      setError(null);
      setPrompt({ header, ids });
    },
    async ok(comment: string) {
      if (!prompt) return;
      if (!comment.trim()) {
        setPrompt(null);
        return setAlert("Comments are required for alarm acknowledgement. Please enter a comment and try again.");
      }
      setBusy(true);
      try {
        await apiPost("/api/beacons/acknowledge", { ids: prompt.ids, comment, ...(extra?.() ?? {}) });
        invalidate();
        setPrompt(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to acknowledge alarm(s)");
      } finally {
        setBusy(false);
      }
    },
  };
}

type Actions = ReturnType<typeof useEventActions>;

const AckButton = ({ onClick, disabled }: { onClick: () => void; disabled: boolean }) => {
  const { t: tr } = useTranslation();
  return (
(
  <button
    title={tr("Common_Acknowledge")}
    disabled={disabled}
    className="invisible m-[3px] border border-border bg-card p-0.5 group-hover:visible disabled:opacity-40"
    onClick={(e) => {
      e.stopPropagation();
      onClick();
    }}
  >
    <CheckCheck className="h-[18px] w-[18px] text-success" />
  </button>
)
  );
};

/**
 * Enso.UI.ApplicationBase.Beacons.ActivatedBeaconView (the shell's Alarms icon): "Alarms" (live beacons with
 * their cached earlier occurrences, acknowledge one / selected with a required comment, counts, CSV / PDF export),
 * "History" (paged search) and "Detectors" (create / delete with System.EditAlarmDetectorSettings). Each Alarms / History
 * row has the detector's event-action buttons; the expander on the right shows an action's view (FPI feedback).
 */
export default function BeaconsView({ payload }: ViewProps) {
  const { t: tr } = useTranslation();
  const both = payload.both === "1";
  const initial = (payload.tab ?? "").toLowerCase() === "history" ? 1 : 0;
  const [tab, setTab] = useState(initial);
  const { data: levels } = useSeverities();
  // One view model: the selected event action and its expander are shared by Alarms and History.
  const actions = useEventActions();
  const tabs = [
    { label: tr("Common_Alarms"), index: 0 },
    { label: tr("ShellTools_History"), index: 1 },
    { label: tr("ShellTools_Detectors"), index: 2 },
  ].filter((t) => {
    // SelectTab(tab, showBothTabs): when a tab is forced, the other of Alarms / History is hidden unless both are shown.
    if (payload.tab && !both) return t.index === 2 || t.index === initial;
    return true;
  });
  return (
    <div className="flex h-full min-h-0 flex-col bg-card text-[12px] text-foreground" style={{ colorScheme: "light" }} data-testid="beacons-view">
      <div className="min-h-0 flex-1">
        {tab === 0 && <Triggered levels={levels} asset={payload.asset} actions={actions} />}
        {tab === 1 && <History levels={levels} payload={payload} actions={actions} />}
        {tab === 2 && <Detectors levels={levels} />}
      </div>
      <div role="tablist" className="flex border-t border-border">
        {tabs.map((t) => (
          <button
            key={t.label}
            role="tab"
            aria-selected={tab === t.index}
            className={cn("px-4 py-2 text-[14px] font-semibold", tab === t.index ? "border-t-2 border-primary text-foreground" : "text-muted-foreground hover:text-foreground")}
            onClick={() => setTab(t.index)}
          >
            {t.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** The Actions cell: Acknowledge (does nothing for an acknowledged alarm, as AcknowledgeAlarmCommandExecute) and the event actions. */
function ActionsCell({ beacon, canAck, onAck, actions }: { beacon: Beacon; canAck: boolean; onAck: () => void; actions: Actions }) {
  return (
    <span className="inline-flex items-center">
      <AckButton disabled={!canAck} onClick={() => !beacon.isAcknowledged && onAck()} />
      <EventActionButtons beacon={beacon} onRun={actions.run} />
    </span>
  );
}

function Triggered({ levels, asset, actions }: { levels?: SeverityLevel[]; asset?: string; actions: Actions }) {
  const { t: tr } = useTranslation();
  const qc = useQueryClient();
  const refetchInterval = useLivePoll(3000);
  const { data } = useQuery<CurrentBeacons>({ queryKey: ["beacons", "current"], queryFn: () => apiGet("/api/beacons/current"), refetchInterval });
  const [assetFilter, setAssetFilter] = useState(asset);
  const latest = useMemo(() => data?.beacons ?? [], [data]);
  const ack = useAck(!!data?.canAcknowledge, data?.isReadOnly ?? true, () => qc.invalidateQueries({ queryKey: ["beacons", "current"] }));
  const [view, setView] = useState<Beacon[]>([]);

  // OnBeaconCenterDataChanged: without a grid filter the list reloads (LoadNewBeacons); with one it stays and the
  // changed beacons it doesn't hold count as "New Alarms Received!" until that button reloads and clears the filters.
  const [shown, setShown] = useState<Beacon[]>([]);
  const [filterApplied, setFilterApplied] = useState(false);
  const [notViewed, setNotViewed] = useState(0);
  const [filterResetKey, setFilterResetKey] = useState(0);
  const previous = useRef(new Map<string, string>());
  useEffect(() => {
    if (!data) return;
    if (!filterApplied) {
      setShown(latest);
      setNotViewed(0);
    } else {
      const added = newAlarmCount(previous.current, latest, shown);
      if (added > 0) setNotViewed((n) => n + added);
    }
    previous.current = new Map(latest.map((b) => [b.tagName, b.timestamp]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);
  const loadNewBeacons = () => {
    setShown(latest);
    setNotViewed(0);
    setAssetFilter(undefined);
    setFilterResetKey((k) => k + 1);
    setFilterApplied(false);
  };

  const beacons = useMemo(() => shown.filter((b) => !assetFilter || b.tagName.toLowerCase().includes(assetFilter.toLowerCase())), [shown, assetFilter]);
  const cols = dataColumns(levels);
  const canAck = !!data?.canAcknowledge;
  const actionsColumn: DataGridColumn<Beacon> = {
    key: "Actions",
    header: tr("Common_Actions"),
    sortable: false,
    filterable: false,
    groupable: false,
    value: () => "",
    render: (b) => <ActionsCell beacon={b} canAck={canAck} onAck={() => ack.start([b.id], `Acknowledge alarm event`)} actions={actions} />,
  };
  // The Actions column sits after Severity (column order of the XAML); hidden while the application is read-only.
  const allColumns = [cols[1], actionsColumn, cols[0], ...cols.slice(2)].filter((c) => !(data?.isReadOnly && c.key === "Actions")) as DataGridColumn<Beacon>[];
  const chooser = useColumnChooser(allColumns);
  const counts = severityCounts(latest);

  const exportCsv = () =>
    downloadText("Alarms.csv", toCsv(cols.map((c) => String(c.header)), view.map((r) => cols.map((c) => (c.csvValue ?? c.exportValue)(r)))));
  const exportPdf = () =>
    downloadAuthedPost("/api/alarms/export/pdf", { columns: cols.map((c) => String(c.header)), rows: view.map((r) => cols.map((c) => c.exportValue(r))) }, "Alarms Report.pdf").catch(() =>
      ack.setAlert("Failed to save exported file"),
    );

  // The inner grid per beacon (InnerActivatedBeaconGridView): its cached occurrences, newest first, in italics.
  const innerColumns = allColumns.filter((c) => c.key !== "Actions" || !data?.isReadOnly);

  return (
    <div className="flex h-full min-h-0">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-border p-2.5">
          <div className="flex items-center gap-3" data-testid="beacon-summary">
            <b className="text-foreground">{counts.total}</b>
            <span className="mr-3 font-semibold text-foreground">{tr("Common_Total")}</span>
            {counts.byLevel.map((c) => (
              <span key={c.level} className="flex items-baseline gap-1">
                <b className="text-foreground">{c.count}</b>
                <span className="font-semibold" style={{ color: severityTextColor(levels, c.level) }}>
                  {severityName(levels, c.level)}
                </span>
              </span>
            ))}
          </div>
          {notViewed > 0 && (
            <button title={tr("ShellTools_LoadNewAlarms")} className="px-2.5 py-[5px] font-semibold text-foreground hover:bg-muted" onClick={loadNewBeacons}>
              {notViewed} New Alarms Received!
            </button>
          )}
        </div>
        <div className="relative min-h-0 flex-1">
          {chooser.chooser}
          <DataGrid search
            rows={beacons}
            columns={chooser.columns}
            rowKey={(b) => String(b.id)}
            sort={{ key: "Timestamp", direction: "desc" }}
            selectable
            onViewChange={setView}
            onFilterChange={setFilterApplied}
            filterResetKey={filterResetKey}
            groupPanel
            rowDetailsTitle="View Cached Alarms"
            rowDetails={(b) => (
              <div className="bg-muted-foreground p-px" data-testid="beacon-cached">
                <DataGrid
                  rows={b.cached ?? []}
                  columns={innerColumns}
                  rowKey={(c) => String(c.id)}
                  sort={{ key: "Timestamp", direction: "desc" }}
                  selectable
                  className="m-2.5 max-h-[300px] bg-card italic"
                  emptyText={tr("ShellTools_NoItemsToDisplay")}
                />
              </div>
            )}
            className="h-full"
            emptyText={tr("ShellTools_NoAlarms")}
            testId="beacons-grid"
          />
        </div>
        <div className="flex justify-end gap-2.5 border-t border-border p-2.5">
          {/* ActivatedBeaconView has no "Acknowledge Selected" (AlarmsViewerView does): alarms are acknowledged per row. */}
          <ExportButtons onCsv={exportCsv} onPdf={exportPdf} />
        </div>
      </div>
      <EventActionExpander panel={actions.panel} onToggle={() => actions.setPanel((p) => ({ ...p, expanded: !p.expanded }))} />
      <PromptDialog open={!!ack.prompt} header={ack.prompt?.header ?? ""} label={tr("Common_Comment")} onOk={ack.ok} onCancel={ack.cancel} busy={ack.busy} error={ack.error} />
      <AlertDialog message={ack.alert} onClose={() => ack.setAlert(null)} />
    </div>
  );
}

function ExportButtons({ onCsv, onPdf }: { onCsv: () => void; onPdf: () => void }) {
  const { t: tr } = useTranslation();
  return (
    <>
      <button title={tr("Common_ExportAlarmsListAsCSV")} className={BTN} onClick={onCsv}>
        <FileSpreadsheet className="h-[18px] w-[18px] text-success" /> {tr("Common_Export")}
      </button>
      <button title={tr("Common_ExportAlarmsListAsPDF")} className={BTN} onClick={onPdf}>
        <FileText className="h-[18px] w-[18px] text-danger" /> {tr("Common_Export")}
      </button>
    </>
  );
}

function History({ levels, payload, actions }: { levels?: SeverityLevel[]; payload: Record<string, string>; actions: Actions }) {
  const { t: tr } = useTranslation();
  const [form, setForm] = useState(() => {
    const to = payload.to ? new Date(payload.to) : new Date();
    // FilterByAsset on History: the last day; otherwise the view model's FromDate = Now − 3 months.
    const from = payload.from ? new Date(payload.from) : payload.asset ? new Date(to.getTime() - 24 * 3600 * 1000) : new Date(new Date(to).setMonth(to.getMonth() - 3));
    return {
      from: toLocalInput(from),
      to: toLocalInput(to),
      levels: [0, 1, 2, 3, 4] as number[],
      assetName: payload.asset ?? "",
      message: "",
      beaconName: "",
      tagName: "",
      acknowledgeBy: "",
      comments: "",
      pageSize: 50,
    };
  });
  const [result, setResult] = useState<BeaconHistory | null>(null);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<Beacon[]>([]);
  const pollMs = useLivePoll(3000);
  const { data: current } = useQuery<CurrentBeacons>({ queryKey: ["beacons", "current"], queryFn: () => apiGet("/api/beacons/current"), refetchInterval: pollMs });
  // The search the shown rows came from: the gateway runs it again to find the beacons to acknowledge / give feedback on.
  const [lastRequest, setLastRequest] = useState<Record<string, unknown> | null>(null);
  const ack = useAck(!!current?.canAcknowledge, current?.isReadOnly ?? true, () => void search(page), () => ({ history: lastRequest }));

  async function search(pageIndex: number) {
    setBusy(true);
    try {
      const request = { ...form, from: form.from + ":00", to: form.to + ":00", pageIndex, pageSize: form.pageSize };
      const res: BeaconHistory = await apiPost("/api/beacons/history", request);
      setLastRequest({ ...request, pageIndex: res.pageIndex });
      setResult(res);
      setPage(res.pageIndex);
    } catch {
      ack.setAlert("Failed to find alarm events");
    } finally {
      setBusy(false);
    }
  }
  // The dashboard hands the month to search and the view searches at once (vm2.SearchHistoricalBeacons(false)).
  useEffect(() => {
    if (payload.levels === "all" || payload.asset) void search(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cols = dataColumns(levels);
  const columns: DataGridColumn<Beacon>[] = [
    { key: "row", header: "", width: 40, sortable: false, filterable: false, value: () => "", render: (b) => <span>{(result?.beacons.indexOf(b) ?? 0) + 1}</span> },
    cols[0],
    cols[1],
    { key: "Asset", header: tr("ShellTools_Asset"), align: "right", value: (b) => b.asset },
    ...(current?.isReadOnly
      ? []
      : [
          {
            key: "Actions",
            header: tr("Common_Actions"),
            sortable: false,
            filterable: false,
            groupable: false,
            value: () => "",
            render: (b: Beacon) => <ActionsCell beacon={b} canAck={!!current?.canAcknowledge} onAck={() => ack.start([b.id], "Acknowledge alarm event")} actions={actions} />,
          } as DataGridColumn<Beacon>,
        ]),
    cols[4],
    cols[5],
    cols[6],
    cols[7],
    { key: "Tag Name", header: tr("Common_TagName"), value: (b) => b.tagName },
  ];
  const chooser = useColumnChooser(columns);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const field = (label: string, key: "assetName" | "message" | "beaconName" | "tagName" | "acknowledgeBy" | "comments") => (
    <label className="flex items-center gap-1 font-semibold">
      {label}
      <input aria-label={label.replace(":", "")} className={INPUT} value={form[key]} onChange={(e) => set({ [key]: e.target.value })} />
    </label>
  );

  const exportColumns = columns.slice(1).filter((c) => c.key !== "Actions");
  const exportCsv = () =>
    downloadText("Alarms.csv", toCsv(exportColumns.map((c) => String(c.header)), view.map((r) => exportColumns.map((c) => String(c.format ? c.format(c.value(r)) : c.value(r) ?? "")))));
  const exportPdf = () =>
    downloadAuthedPost(
      "/api/alarms/export/pdf",
      { columns: exportColumns.map((c) => String(c.header)), rows: view.map((r) => exportColumns.map((c) => String(c.format ? c.format(c.value(r)) : c.value(r) ?? ""))) },
      "Alarms Report.pdf",
    ).catch(() => ack.setAlert("Failed to save exported file"));

  return (
    <div className="flex h-full min-h-0">
    <div className="relative flex min-w-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-border p-2.5">
        <label className="flex items-center gap-1 font-semibold">
          {tr("Common_From2")}
          <input type="datetime-local" aria-label={tr("Common_From")} className={INPUT} value={form.from} onChange={(e) => set({ from: e.target.value })} />
        </label>
        <label className="flex items-center gap-1 font-semibold">
          {tr("Common_To3")}
          <input type="datetime-local" aria-label={tr("Common_To")} className={INPUT} value={form.to} onChange={(e) => set({ to: e.target.value })} />
        </label>
        <span className="font-semibold">{tr("Common_Severity2")}</span>
        {[4, 3, 2, 1, 0].map((l) => (
          <label key={l} className="flex items-center gap-1 font-semibold" style={{ color: severityTextColor(levels, l) }}>
            <input type="checkbox" className="accent-primary" checked={form.levels.includes(l)} onChange={(e) => set({ levels: e.target.checked ? [...form.levels, l] : form.levels.filter((x) => x !== l) })} />
            {severityName(levels, l)}
          </label>
        ))}
        {field("Asset Name:", "assetName")}
        {field("Message:", "message")}
        {field("Detector Name:", "beaconName")}
        {field("Tag Name:", "tagName")}
        {field("Acknowledged By:", "acknowledgeBy")}
        {field("Comment Contains:", "comments")}
        <label className="flex items-center gap-1 font-semibold">
          {tr("ShellTools_PageSize2")}
          <input aria-label={tr("ShellTools_PageSize")} type="number" min={1} max={500} className={cn(INPUT, "w-16")} value={form.pageSize} onChange={(e) => set({ pageSize: Number(e.target.value) || 50 })} />
        </label>
        <button title={tr("Common_Find")} className={cn(BTN, "ml-auto")} disabled={busy} onClick={() => search(1)}>
          <Search className="h-[18px] w-[18px]" /> {tr("Common_Find")}
        </button>
      </div>
      <div className="relative min-h-0 flex-1">
        {chooser.chooser}
        <DataGrid rows={result?.beacons ?? []} columns={chooser.columns} rowKey={(b) => String(b.id)} selectable onViewChange={setView} className="h-full" emptyText={tr("Common_NoAlarmEventsFound")} testId="beacon-history-grid" />
      </div>
      <div className="flex items-center justify-between gap-2.5 border-t border-border p-2.5">
        <span className="font-semibold text-danger">{result?.exceedsMax ? "*Search result exceeds the maximum number of rows returned." : ""}</span>
        <div className="flex gap-2.5">
          <ExportButtons onCsv={exportCsv} onPdf={exportPdf} />
        </div>
      </div>
      <div className="flex items-center justify-between px-2.5 pb-2.5">
        <div className="flex gap-3">
          <button className="text-primary hover:underline" title={tr("ShellTools_PreviousPage")} disabled={!result} onClick={() => result && search(previousPage(page, result.pageCount))}>
            {tr("Common_Previous")}
          </button>
          <button className="text-primary hover:underline" title={tr("ShellTools_NextPage")} disabled={!result} onClick={() => result && search(nextPage(page, result.pageCount))}>
            {tr("Common_Next")}
          </button>
        </div>
        <span data-testid="beacon-history-message" className="text-muted-foreground">
          {result && result.beacons.length > 0 ? showingMessage(result.beacons.length, result.totalResultsCount) : ""}
        </span>
        <span className="text-muted-foreground">
          Page {page} of {result?.pageCount ?? 1}
        </span>
      </div>
      {busy && <div className="absolute inset-0 flex items-center justify-center bg-card/60 text-[16px] font-semibold">{tr("Common_Searching")}</div>}
      <PromptDialog open={!!ack.prompt} header={ack.prompt?.header ?? ""} label={tr("Common_Comment")} onOk={ack.ok} onCancel={ack.cancel} busy={ack.busy} error={ack.error} />
      <AlertDialog message={ack.alert} onClose={() => ack.setAlert(null)} />
    </div>
    <EventActionExpander panel={actions.panel} onToggle={() => actions.setPanel((p) => ({ ...p, expanded: !p.expanded }))} history={lastRequest ?? undefined} />
    </div>
  );
}

function Detectors({ levels }: { levels?: SeverityLevel[] }) {
  const { t: tr } = useTranslation();
  const qc = useQueryClient();
  const { data, isFetching, refetch, error } = useQuery<BeaconDetector[]>({ queryKey: ["beacons", "detectors"], queryFn: () => apiGet("/api/beacons/detectors"), staleTime: 60_000 });
  const { data: current } = useQuery<CurrentBeacons>({ queryKey: ["beacons", "current"], queryFn: () => apiGet("/api/beacons/current") });
  // IsAlarmDetectorDetailsVisible: user 1 or System.EditAlarmDetectorSettings.
  const canEdit = current?.canEditDetectors === true;
  const [selected, setSelected] = useState<BeaconDetector | null>(null);
  const [creating, setCreating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [alert, setAlert] = useState<string | null>(null);
  const cols: DataGridColumn<BeaconDetector>[] = [
    { key: "Detector Name", header: tr("Common_DetectorName"), value: (d) => d.name },
    { key: "Detector Description", header: tr("Common_DetectorDescription"), align: "left", value: (d) => d.description ?? "" },
    { key: "Detector Type", header: tr("Common_DetectorType"), value: (d) => d.detectorType ?? "" },
    { key: "Type", header: tr("Common_Severity"), value: (d) => severityName(levels, d.severity) },
    { key: "Is Enabled", header: tr("Common_IsEnabled"), value: (d) => (d.isEnabled ? "True" : "False"), render: (d) => <input type="checkbox" className="accent-primary" checked={d.isEnabled} readOnly aria-label={tr("Common_IsEnabled")} /> },
  ];
  const remove = async () => {
    setConfirmDelete(false);
    if (!selected) return;
    try {
      const res = (await apiSend("DELETE", `/api/beacons/detectors/${selected.detectorGuid}`)) as { message?: string };
      setAlert(res?.message ?? "Detector deleted successfully!");
      setSelected(null);
      await qc.invalidateQueries({ queryKey: ["beacons", "detectors"] });
    } catch (e) {
      setAlert(e instanceof Error ? e.message : "Failed to delete detector");
    }
  };
  return (
    <div className={cn("relative grid h-full min-h-0 grid-rows-[auto_1fr]", creating ? "grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]" : "grid-cols-[1fr_300px]")}>
      <div className="col-span-2 flex items-center gap-2 border-b border-border px-2.5 py-1.5">
        <span className="font-semibold text-foreground">{tr("Common_DETECTORS")}</span>
        {canEdit && (
          <>
            <button title={tr("ShellTools_CreateANewDetector")} className={cn(BTN, "ml-auto")} disabled={creating} onClick={() => setCreating(true)}>
              <Plus className="h-[18px] w-[18px]" /> {tr("ShellTools_CreateNewDetector")}
            </button>
            <button title={tr("ShellTools_DeleteSelectedDetector")} className={BTN} disabled={!selected || creating} onClick={() => setConfirmDelete(true)}>
              <Trash2 className="h-[18px] w-[18px]" /> {tr("ShellTools_DeleteSelectedDetector2")}
            </button>
          </>
        )}
        <button title={tr("Common_ReloadDetectors")} className={cn(BTN, !canEdit && "ml-auto")} onClick={() => refetch()}>
          <RefreshCw className="h-[18px] w-[18px]" /> {tr("Common_ReloadDetectors")}
        </button>
      </div>
      <div className={cn("min-h-0", creating && "pointer-events-none opacity-50")}>
        <DataGrid search
          rows={data ?? []}
          columns={cols}
          rowKey={(d) => d.detectorGuid}
          selectable
          onSelectionChange={(rows) => setSelected(rows[0] ?? null)}
          rowDetails={(d) => (
            <div className="bg-muted">
              <DetectorSettingsEditor
                guid={d.detectorGuid}
                otherNames={(data ?? []).filter((x) => x.detectorGuid !== d.detectorGuid).map((x) => x.name)}
                onSaved={() => void qc.invalidateQueries({ queryKey: ["beacons", "detectors"] })}
              />
            </div>
          )}
          className="h-full min-h-0"
          emptyText={error ? "Failed to get detectors list" : "No detectors"}
          testId="beacon-detectors-grid"
        />
      </div>
      <div className="min-h-0 overflow-auto border-l border-border">
        {creating ? (
          <NewDetectorForm
            existingNames={(data ?? []).map((d) => d.name)}
            onCreated={() => {
              setCreating(false);
              void qc.invalidateQueries({ queryKey: ["beacons", "detectors"] });
            }}
            onCancel={() => setCreating(false)}
          />
        ) : (
          <div className="p-2.5">
            <div className="mb-1 font-semibold text-foreground">{tr("Common_TagsWatchList")}</div>
            {selected?.watchingTags.map((t) => (
              <div key={t} className="truncate" title={t}>
                {t}
              </div>
            ))}
          </div>
        )}
      </div>
      <ConfirmDialog
        open={confirmDelete}
        header={tr("ShellTools_DeleteConfirmation")}
        content={`Are you sure you want to delete the selected detector (${selected?.name ?? ""})?`}
        okText="Delete"
        onConfirm={remove}
        onCancel={() => setConfirmDelete(false)}
      />
      <AlertDialog message={alert} onClose={() => setAlert(null)} />
      {isFetching && <div className="absolute inset-0 flex items-center justify-center bg-card/60">{tr("Common_LoadingDetectorsList")}</div>}
    </div>
  );
}
