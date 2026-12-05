import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCheck, Columns3, FileText, FileSpreadsheet, Search } from "lucide-react";
import { apiPost, downloadAuthedPost } from "@/lib/api";
import { cn } from "@ds/utils/cn";
import { DataGrid, type DataGridColumn } from "@ds/components/data-grid";
import { AlertDialog, PromptDialog } from "@ds/components/dialogs";
import { TagPicker } from "@/shell/tools/TagPicker";
import { InlineDetectorEditor } from "./InlineDetectorEditor";
import {
  alarmTime,
  alarmTimeDefault,
  downloadText,
  severityBackground,
  severityForeground,
  severityName,
  severityTextColor,
  toCsv,
  useCurrentAlarms,
  useSeverities,
  type AlarmEvent,
  type SeverityLevel,
  type TriggeredAlarm,
} from "./alarmsApi";
import { useTranslation } from "react-i18next";

export type AlarmsViewerProps = {
  /** AreTabsVisible: false shows only the triggered alarms. */
  showTabs?: boolean;
  /** AreExportButtonsVisible. */
  showExportButtons?: boolean;
  /** IsGroupPanelVisible (the triggered alarms grid's group panel, default true). */
  showGroupPanel?: boolean;
  /** TagDetailsView: only the alarms of these tags. */
  tags?: string[];
  /** SummarySection (the counts per level and Acknowledge Selected); TagDetailsView collapses it. */
  showSummary?: boolean;
};

type Column<R> = DataGridColumn<R> & { exportHeader: string; exportValue: (r: R) => string; csvValue?: (r: R) => string };

/**
 * Enso.UI.ApplicationBase.Alarms.AlarmsViewerView: "Triggered Alarms" (live, with severity colours,
 * acknowledge one / selected with a required comment, counts per level, CSV / PDF export) and "History" (alarm
 * events query by time, severity, event type, tags, acknowledged by, comment). WPF's third tab, "Detectors", and the
 * "View Detector" button that opens it are Visibility="Collapsed", so neither is shown here.
 */
export function AlarmsViewer({ showTabs = true, showExportButtons = true, showGroupPanel = true, showSummary = true, tags }: AlarmsViewerProps) {
  const { t: tr } = useTranslation();
  const [tab, setTab] = useState(0);
  const { data: levels } = useSeverities();

  const tabs = [tr("Alarms_TriggeredAlarms"), tr("Alarms_History")];
  return (
    <div className="flex h-full min-h-0 flex-col bg-card text-[12px] text-foreground" data-testid="alarms-viewer">
      {showTabs && (
        <div role="tablist" className="flex border-b border-border">
          {tabs.map((t, i) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === i}
              className={cn("px-4 py-2 text-[14px]", tab === i ? "border-b-2 border-primary font-semibold text-foreground" : "text-muted-foreground hover:text-foreground")}
              onClick={() => setTab(i)}
            >
              {t}
            </button>
          ))}
        </div>
      )}
      <div className="min-h-0 flex-1">
        {(!showTabs || tab === 0) && (
          <TriggeredAlarms
            levels={levels}
            showExportButtons={showExportButtons}
            showGroupPanel={showGroupPanel}
            showSummary={showSummary}
            tags={tags}
          />
        )}
        {showTabs && tab === 1 && <AlarmHistory levels={levels} showExportButtons={showExportButtons} initialTags={tags} />}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------
// Triggered alarms
// ---------------------------------------------------------------------------------------------------

function SeverityCell({ levels, level, returnedToNormal }: { levels?: SeverityLevel[]; level: number; returnedToNormal: string | null }) {
  return (
    <span
      className="inline-flex min-w-[84px] items-center justify-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold"
      style={{ background: severityBackground(levels, level, returnedToNormal), color: severityForeground(levels, level, returnedToNormal) }}
    >
      {severityName(levels, level)}
    </span>
  );
}

function TriggeredAlarms({
  levels,
  showExportButtons,
  showGroupPanel,
  showSummary,
  tags,
}: {
  levels?: SeverityLevel[];
  showExportButtons: boolean;
  showGroupPanel: boolean;
  showSummary: boolean;
  tags?: string[];
}) {
  const { t: tr } = useTranslation();
  const { data } = useCurrentAlarms();
  const qc = useQueryClient();
  const alarms = useMemo(() => {
    const list = data?.alarms ?? [];
    if (!tags) return list;
    const set = new Set(tags.map((t) => t.toLowerCase()));
    return list.filter((a) => set.has(a.tagName.toLowerCase()));
  }, [data, tags]);
  const canAck = !!data?.canAcknowledge;
  const readOnly = data?.isReadOnly ?? true;

  const [hiddenOverride, setHiddenOverride] = useState<Record<string, boolean>>({});
  const [chooser, setChooser] = useState(false);
  const [selected, setSelected] = useState<TriggeredAlarm[]>([]);
  const [view, setView] = useState<TriggeredAlarm[]>([]);
  const [prompt, setPrompt] = useState<{ header: string; alarms: TriggeredAlarm[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [alert, setAlert] = useState<string | null>(null);

  const startAck = (list: TriggeredAlarm[], header: string) => {
    if (readOnly) return setAlert("Application Audience is read only");
    if (!canAck) return setAlert("You don't have the permission to acknowledge alarms");
    setError(null);
    setPrompt({ header, alarms: list });
  };
  const doAck = async (comment: string) => {
    if (!prompt) return;
    if (!comment.trim()) {
      setPrompt(null);
      setAlert("Comments are required for alarm acknowledgement. Please enter a comment and try again.");
      return;
    }
    setBusy(true);
    try {
      await apiPost("/api/alarms/acknowledge", { alarmGuids: prompt.alarms.map((a) => a.alarmGuid), comment });
      await qc.invalidateQueries({ queryKey: ["alarms", "current"] });
      setPrompt(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to acknowledge alarm(s)");
    } finally {
      setBusy(false);
    }
  };

  const base: Column<TriggeredAlarm>[] = [
    {
      key: "Type",
      header: tr("Common_Severity"),
      exportHeader: "Type",
      value: (a) => severityName(levels, a.severity),
      exportValue: (a) => severityName(levels, a.severity),
      render: (a) => <SeverityCell levels={levels} level={a.severity} returnedToNormal={a.returnedToNormalTimeStamp} />,
    },
    { key: "Current State", header: tr("Alarms_CurrentState"), exportHeader: "Current State", value: (a) => a.currentState ?? "", exportValue: (a) => a.currentState ?? "" },
    { key: "Detector ID", header: tr("Alarms_DetectorID"), exportHeader: "Detector ID", hidden: true, align: "right", value: (a) => a.detectorGuid, exportValue: (a) => a.detectorGuid },
    { key: "Alarm ID", header: tr("Alarms_AlarmID"), exportHeader: "Alarm ID", hidden: true, align: "right", value: (a) => a.alarmGuid, exportValue: (a) => a.alarmGuid },
    { key: "Detector Name", header: tr("Common_DetectorName"), exportHeader: "Detector Name", hidden: true, align: "right", value: (a) => a.detectorName ?? "", exportValue: (a) => a.detectorName ?? "" },
    { key: "Tag Name", header: tr("Common_TagName"), exportHeader: "Tag Name", hidden: true, value: (a) => a.tagName, exportValue: (a) => a.tagName },
    { key: "Well Name", header: tr("Common_WellName"), exportHeader: "Well Name", value: (a) => a.wellName ?? "", exportValue: (a) => a.wellName ?? "" },
    { key: "Message", header: tr("Common_Message"), exportHeader: "Message", align: "left", minWidth: 240, value: (a) => a.alarmDisplayMessage ?? "", exportValue: (a) => a.alarmDisplayMessage ?? "", render: (a) => <span className="whitespace-pre-wrap">{a.alarmDisplayMessage}</span> },
    { key: "Trigger Time", header: tr("Alarms_TriggerTime"), exportHeader: "Trigger Time", value: (a) => a.triggerTimeStamp ?? "", format: (v) => alarmTime(v as string), exportValue: (a) => alarmTimeDefault(a.triggerTimeStamp), csvValue: (a) => alarmTime(a.triggerTimeStamp) },
    { key: "RTN Time", header: tr("Alarms_ReturnedToNormalTime"), exportHeader: "RTN Time", value: (a) => a.returnedToNormalTimeStamp ?? "", format: (v) => alarmTime(v as string), exportValue: (a) => alarmTimeDefault(a.returnedToNormalTimeStamp), csvValue: (a) => alarmTime(a.returnedToNormalTimeStamp) },
  ];
  const columns = base.map((c) => ({ ...c, hidden: hiddenOverride[c.key] ?? c.hidden }));
  const actions: DataGridColumn<TriggeredAlarm> = {
    key: "Actions",
    header: tr("Common_Actions"),
    sortable: false,
    filterable: false,
    value: () => "",
    render: (a) => (
      <button
        title={tr("Common_Acknowledge")}
        disabled={!canAck || a.isAcknowledged}
        className="invisible m-[3px] border border-border bg-card p-0.5 group-hover:visible disabled:opacity-40"
        onClick={(e) => {
          e.stopPropagation();
          startAck([a], `Acknowledge alarm event (ID: ${a.alarmGuid})`);
        }}
      >
        <CheckCheck className="h-[18px] w-[18px] text-success" />
      </button>
    ),
  };

  const counts = [4, 3, 2, 1, 0].map((l) => ({ level: l, count: alarms.filter((a) => a.severity === l).length }));
  const ackEnabled = selected.some((a) => !a.isAcknowledged);

  const exportCsv = () => {
    const visible = columns.filter((c) => !c.hidden);
    downloadText(
      "Alarms.csv",
      toCsv(
        visible.map((c) => String(c.header)),
        view.map((r) => visible.map((c) => (c.csvValue ?? c.exportValue)(r))),
      ),
    );
  };
  const exportPdf = () =>
    downloadAuthedPost("/api/alarms/export/pdf", { columns: columns.map((c) => c.exportHeader), rows: view.map((r) => columns.map((c) => c.exportValue(r))) }, "Alarms Report.pdf").catch(() =>
      setAlert("Failed to save exported file"),
    );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="relative min-h-0 flex-1">
        {chooser && (
          <div className="absolute right-1 top-10 z-20 flex w-[200px] flex-col gap-0.5 border border-border bg-card p-1 shadow-lg">
            {columns.map((c) => (
              <button
                key={c.key}
                aria-pressed={!c.hidden}
                className={cn("border px-2 py-0.5 text-left", c.hidden ? "border-border bg-card" : "border-primary bg-primary text-primary-foreground")}
                onClick={() => setHiddenOverride((h) => ({ ...h, [c.key]: !c.hidden }))}
              >
                {c.header}
              </button>
            ))}
          </div>
        )}
        <DataGrid
          search
          toolbarEnd={
            <button title={tr("Alarms_ColumnChooser")} aria-label={tr("Alarms_ColumnChooser")} className="ds-icon-button h-7 w-7 border border-border bg-card" onClick={() => setChooser((c) => !c)}>
              <Columns3 className="h-4 w-4 text-success" />
            </button>
          }
          rows={alarms}
          columns={readOnly ? columns : [...columns, actions]}
          rowKey={(a) => a.alarmGuid}
          sort={{ key: "Trigger Time", direction: "desc" }}
          selectable
          onSelectionChange={setSelected}
          onViewChange={setView}
          rowClassName={(a) => (a.isAcknowledged ? "opacity-50" : undefined)}
          rowDetails={(a) => (
            <div className="bg-muted">
              <InlineDetectorEditor detectorGuid={a.detectorGuid} tag={a.tagName} />
            </div>
          )}
          groupPanel={showGroupPanel}
          className="h-full"
          testId="triggered-alarms-grid"
        />
      </div>
      {(showSummary || showExportButtons) && (
      <div className="flex flex-wrap items-center gap-3 border-t border-border p-2.5">
        {showSummary && (
          <span className="flex items-baseline gap-1">
            <b className="text-foreground">{alarms.length}</b>
            <span className="font-semibold text-foreground">{tr("Common_Total")}</span>
          </span>
        )}
        {showSummary && counts.map((c) => (
          <span key={c.level} className="flex items-baseline gap-1">
            <b className="text-foreground">{c.count}</b>
            <span className="font-semibold" style={{ color: severityTextColor(levels, c.level) }}>
              {severityName(levels, c.level)}
            </span>
          </span>
        ))}
        <div className="ml-auto flex items-center gap-2.5">
          {showSummary && canAck && (
            <button
              title={tr("Common_AcknowledgeSelectedAlarms")}
              disabled={!ackEnabled}
              className="flex items-center gap-1 border border-border bg-card px-2.5 py-1 text-foreground disabled:opacity-40"
              onClick={() => startAck(selected, "Acknowledge selected alarms")}
            >
              <CheckCheck className="h-[18px] w-[18px]" /> {tr("Common_AcknowledgeSelected")}
            </button>
          )}
          {showExportButtons && <ExportButtons onCsv={exportCsv} onPdf={exportPdf} />}
        </div>
      </div>
      )}
      <PromptDialog open={!!prompt} header={prompt?.header ?? ""} label={tr("Common_Comment")} onOk={doAck} onCancel={() => setPrompt(null)} busy={busy} error={error} />
      <AlertDialog message={alert} onClose={() => setAlert(null)} />
    </div>
  );
}

function ExportButtons({ onCsv, onPdf }: { onCsv: () => void; onPdf: () => void }) {
  const { t: tr } = useTranslation();
  return (
    <>
      <button title={tr("Common_ExportAlarmsListAsCSV")} className="flex items-center gap-1 border border-border bg-card px-2.5 py-1 text-foreground" onClick={onCsv}>
        <FileSpreadsheet className="h-[18px] w-[18px] text-success" /> {tr("Common_Export")}
      </button>
      <button title={tr("Common_ExportAlarmsListAsPDF")} className="flex items-center gap-1 border border-border bg-card px-2.5 py-1 text-foreground" onClick={onPdf}>
        <FileText className="h-[18px] w-[18px] text-danger" /> {tr("Common_Export")}
      </button>
    </>
  );
}

// ---------------------------------------------------------------------------------------------------
// History
// ---------------------------------------------------------------------------------------------------

/** A Date → the datetime-local input value (local wall clock). */
const toLocalInput = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

function AlarmHistory({ levels, showExportButtons, initialTags }: { levels?: SeverityLevel[]; showExportButtons: boolean; initialTags?: string[] }) {
  const { t: tr } = useTranslation();
  // AlarmEventsQuery defaults: the last 7 days, every level, triggered + acknowledged events.
  const [query, setQuery] = useState(() => {
    const to = new Date();
    return {
      from: toLocalInput(new Date(to.getTime() - 7 * 24 * 3600 * 1000)),
      to: toLocalInput(to),
      levels: [0, 1, 2, 3, 4],
      includeAlarmTriggeredEvents: true,
      includeAlarmAcknowledgedEvents: true,
      includeAbnormalValueDetectedEvents: false,
      includeReturnedToNormalEvents: false,
      includeOtherEvents: false,
      acknowledgedBy: "",
      keyWord: "",
    };
  });
  const [tags, setTags] = useState<string[]>(initialTags ?? []);
  const [tagsOpen, setTagsOpen] = useState(true);
  const [busy, setBusy] = useState(false);
  const [events, setEvents] = useState<AlarmEvent[]>([]);
  const [view, setView] = useState<AlarmEvent[]>([]);
  const [alert, setAlert] = useState<string | null>(null);

  const find = async () => {
    setBusy(true);
    try {
      const list: AlarmEvent[] = await apiPost("/api/alarms/history", { ...query, from: query.from + ":00", to: query.to + ":00", tags });
      setEvents(list);
    } catch {
      setAlert("Failed to find alarm events");
    } finally {
      setBusy(false);
    }
  };

  const cols: Column<AlarmEvent>[] = [
    { key: "Event Time", header: tr("Alarms_EventTime"), exportHeader: "Event Time", value: (e) => e.eventTimeStamp ?? "", format: (v) => alarmTime(v as string), exportValue: (e) => alarmTimeDefault(e.eventTimeStamp), csvValue: (e) => alarmTime(e.eventTimeStamp) },
    { key: "Detector ID", header: tr("Alarms_DetectorID"), exportHeader: "Detector ID", value: (e) => e.detectorId ?? "", exportValue: (e) => e.detectorId ?? "" },
    { key: "Detector Type", header: tr("Common_DetectorType"), exportHeader: "Detector Type", value: (e) => e.detectorType ?? "", exportValue: (e) => e.detectorType ?? "" },
    { key: "Detector Name", header: tr("Common_DetectorName"), exportHeader: "Detector Name", value: (e) => e.detectorName ?? "", exportValue: (e) => e.detectorName ?? "" },
    { key: "Tag Name", header: tr("Common_TagName"), exportHeader: "Tag Name", value: (e) => e.tagName ?? "", exportValue: (e) => e.tagName ?? "" },
    { key: "Event ID", header: tr("Alarms_EventID"), exportHeader: "Event ID", value: (e) => e.eventId ?? "", exportValue: (e) => e.eventId ?? "" },
    { key: "Event Type", header: tr("Common_EventType"), exportHeader: "Event Type", value: (e) => e.eventType ?? "", exportValue: (e) => e.eventType ?? "" },
    { key: "Event Message", header: tr("Alarms_EventMessage"), exportHeader: "Event Message", align: "left", minWidth: 200, value: (e) => e.eventMessage ?? "", exportValue: (e) => e.eventMessage ?? "" },
    { key: "Alarm ID", header: tr("Alarms_AlarmID"), exportHeader: "Alarm ID", value: (e) => e.alarmId ?? "", exportValue: (e) => e.alarmId ?? "" },
    { key: "Alarm Message", header: tr("Alarms_AlarmMessage"), exportHeader: "Alarm Message", align: "left", minWidth: 200, value: (e) => e.alarmDisplayMessage ?? "", exportValue: (e) => e.alarmDisplayMessage ?? "" },
    { key: "Severity", header: tr("Common_Severity"), exportHeader: "Severity", value: (e) => severityName(levels, e.alarmSeverity), exportValue: (e) => severityName(levels, e.alarmSeverity) },
    { key: "Acknowledged By", header: tr("Alarms_AcknowledgedBy"), exportHeader: "Acknowledged By", value: (e) => e.acknowledgedBy ?? "", exportValue: (e) => e.acknowledgedBy ?? "" },
    { key: "Comment", header: tr("Common_Comment2"), exportHeader: "Comment", value: (e) => e.acknowledgementComment ?? "", exportValue: (e) => e.acknowledgementComment ?? "" },
  ];

  const check = (label: string, checked: boolean, onChange: (v: boolean) => void) => (
    <label key={label} className="mr-3 flex items-center gap-1 font-semibold">
      <input type="checkbox" className="accent-primary" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );

  return (
    <div className="relative grid h-full min-h-0 grid-rows-[1fr_auto]" style={{ gridTemplateColumns: tagsOpen ? "300px 1fr" : "28px 1fr" }}>
      <div className="row-span-2 flex min-h-0 flex-col border-r border-border">
        <button className="flex items-center gap-1 border-b border-border px-2 py-1 text-left font-semibold" onClick={() => setTagsOpen((o) => !o)} title={tr("Common_Tags")}>
          {tagsOpen ? "◀ Tags" : "▶"}
        </button>
        {tagsOpen && (
          <div className="min-h-0 flex-1 overflow-auto p-[5px]" onKeyDown={(e) => e.key === "Escape" && setTagsOpen(false)}>
            <TagPicker tags={tags} onChange={setTags} />
          </div>
        )}
      </div>
      <DataGrid search rows={events} columns={cols} rowKey={(e) => `${e.eventId}:${e.eventTimeStamp}:${e.tagName}`} selectable onViewChange={setView} className="min-h-0" emptyText={tr("Common_NoAlarmEventsFound")} testId="alarm-history-grid" />
      <div className="flex flex-wrap items-start gap-4 border-t border-border p-2.5">
        <div className="grid grid-cols-[auto_auto] items-center gap-x-2 gap-y-1">
          <span className="font-semibold">{tr("Common_From2")} </span>
          <input type="datetime-local" aria-label={tr("Common_From")} className="ds-input h-7 text-xs" value={query.from} onChange={(e) => setQuery((q) => ({ ...q, from: e.target.value }))} />
          <span className="font-semibold">{tr("Common_To3")} </span>
          <input type="datetime-local" aria-label={tr("Common_To")} className="ds-input h-7 text-xs" value={query.to} onChange={(e) => setQuery((q) => ({ ...q, to: e.target.value }))} />
        </div>
        <div>
          <div className="mb-1 font-semibold">{tr("Common_Severity2")}</div>
          <div className="flex flex-wrap">
            {[4, 3, 2, 1, 0].map((l) =>
              check(severityName(levels, l), query.levels.includes(l), (v) => setQuery((q) => ({ ...q, levels: v ? [...q.levels, l] : q.levels.filter((x) => x !== l) }))),
            )}
          </div>
        </div>
        <div>
          <div className="mb-1 font-semibold">{tr("Alarms_EventType")}</div>
          <div className="flex flex-wrap">
            {check("Alarm Triggered", query.includeAlarmTriggeredEvents, (v) => setQuery((q) => ({ ...q, includeAlarmTriggeredEvents: v })))}
            {check("Alarm Acknowledged", query.includeAlarmAcknowledgedEvents, (v) => setQuery((q) => ({ ...q, includeAlarmAcknowledgedEvents: v })))}
            {check("Abnormal Value Detected", query.includeAbnormalValueDetectedEvents, (v) => setQuery((q) => ({ ...q, includeAbnormalValueDetectedEvents: v })))}
            {check("Returned To Normal", query.includeReturnedToNormalEvents, (v) => setQuery((q) => ({ ...q, includeReturnedToNormalEvents: v })))}
            {check("Other Events", query.includeOtherEvents, (v) => setQuery((q) => ({ ...q, includeOtherEvents: v })))}
          </div>
        </div>
        <div className="grid grid-cols-[auto_auto] items-center gap-x-2 gap-y-1">
          <span className="font-semibold">{tr("Alarms_AcknowledgedBy2")}</span>
          <input aria-label={tr("Alarms_AcknowledgedBy")} className="ds-input h-7 text-xs" value={query.acknowledgedBy} onChange={(e) => setQuery((q) => ({ ...q, acknowledgedBy: e.target.value }))} />
          <span className="font-semibold">{tr("Alarms_CommentContains")}</span>
          <input aria-label={tr("Alarms_CommentContains2")} className="ds-input h-7 text-xs" value={query.keyWord} onChange={(e) => setQuery((q) => ({ ...q, keyWord: e.target.value }))} />
        </div>
        <div className="ml-auto flex items-center gap-2.5">
          <button title={tr("Common_Find")} className="flex items-center gap-1 border border-border bg-card px-2.5 py-1 text-foreground" onClick={find} disabled={busy}>
            <Search className="h-[18px] w-[18px]" /> {tr("Common_Find")}
          </button>
          {showExportButtons && (
            <ExportButtons
              onCsv={() => downloadText("Alarm Events.csv", toCsv(cols.map((c) => String(c.header)), view.map((r) => cols.map((c) => (c.csvValue ?? c.exportValue)(r)))))}
              onPdf={() =>
                downloadAuthedPost("/api/alarms/export/pdf", { columns: cols.map((c) => c.exportHeader), rows: view.map((r) => cols.map((c) => c.exportValue(r))) }, "Alarms Report.pdf").catch(() =>
                  setAlert("Failed to save exported file"),
                )
              }
            />
          )}
        </div>
      </div>
      {busy && <div className="absolute inset-0 flex items-center justify-center bg-card/60">{tr("Common_Searching")}</div>}
      <AlertDialog message={alert} onClose={() => setAlert(null)} />
    </div>
  );
}

