import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { apiGet, apiPost, downloadAuthedPost } from "@/lib/api";
import { cn } from "@ds/utils/cn";
import { DataGrid, type DataGridColumn } from "@ds/components/data-grid";
import { Badge, FlashOnChange } from "@ds/components/display";
import { AlertDialog } from "@ds/components/dialogs";
import { EnsoTrend } from "@/enso/charts/EnsoTrend";
import { useEnsoShellActions } from "@/enso/context";
import { useTagValues } from "@/enso/hooks";
import { live } from "@/enso/live";
import { LiveSparkline } from "@/enso/charts/LiveSparkline";
import { useViewMenuItems, useViewTitle, VectorIcon, type FrameMenuItem } from "@/shell/frameContext";
import type { ViewProps } from "@/shell/viewRegistry";
import { alarmTime } from "../alarms/alarmsApi";
import { TagDetails } from "@/components/enso/TagDetailsDialog";
import { liveDataCenterRow, logTone, mergeLogs, PASSWORD_HINT, validatePassword, type DataCenterRow, type LogEntry, type LogTone, type SystemStatus } from "./model";
import { ThemedIcon } from "@/components/enso/ThemedIcon";
import { ExpandableCard } from "@ds/components/expandable-card";

type Tab = "System Status" | "Logs" | "Data Center";
const TABS: Tab[] = ["System Status", "Logs", "Data Center"];
const time = (iso: string | null | undefined) => (iso ? alarmTime(iso) : "");

/**
 * Enso.UI.ApplicationBase.Diagnostics.DiagnosticsView: System Status, Logs and Data Center tabs along the bottom;
 * the header reads "Diagnostics - {tab}" and carries the selected tab's menu items.
 */
export default function DiagnosticsView(_: ViewProps) {
  const [tab, setTab] = useState<Tab>("System Status");
  const [menu, setMenu] = useState<FrameMenuItem[]>([]);
  useViewTitle(`Diagnostics - ${tab}`);
  useViewMenuItems(menu);
  return (
    <div className="flex h-full min-h-0 flex-col bg-card text-[12px] text-foreground" style={{ colorScheme: "light" }} data-testid="diagnostics">
      <div className="min-h-0 flex-1 overflow-hidden p-2.5">
        {tab === "System Status" && <SystemStatusTab setMenu={setMenu} />}
        {tab === "Logs" && <LogsTab setMenu={setMenu} />}
        {tab === "Data Center" && <DataCenterTab setMenu={setMenu} />}
      </div>
      <div role="tablist" className="flex shrink-0 border-t border-border">
        {TABS.map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            className={cn("border-t-2 px-4 py-2", tab === t ? "border-primary font-semibold" : "border-transparent text-muted-foreground")}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>
    </div>
  );
}

/** A titled ExpandableCard (pr-7 on the title keeps it clear of the expand icon). */
function Panel({ title, className, children }: { title: string; className?: string; children: React.ReactNode }) {
  return (
    <ExpandableCard title={title} className={cn("flex min-h-0 flex-col p-[5px]", className)}>
      <div className="m-[5px] border-b border-border pb-1 pr-7 font-semibold text-foreground">{title}</div>
      {children}
    </ExpandableCard>
  );
}

// ---------- System Status ----------

/** SystemStatusViewModel.UtilizationTags. */
const UTILIZATION_TAGS = "Audience.MemoryUsage, Audience.CPUUsage";

function SystemStatusTab({ setMenu }: { setMenu: (m: FrameMenuItem[]) => void }) {
  const { t: tr } = useTranslation();
  useEffect(() => setMenu([]), [setMenu]);
  const { data, error } = useQuery<SystemStatus>({
    queryKey: ["diagnostics", "status"],
    queryFn: () => apiGet("/api/diagnostics/status"),
    refetchInterval: 2500,
  });
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    addEventListener("online", on);
    addEventListener("offline", off);
    return () => {
      removeEventListener("online", on);
      removeEventListener("offline", off);
    };
  }, []);

  if (error) return <div className="p-3 text-danger">{error instanceof Error ? error.message : "Could not load the system status."}</div>;
  if (!data) return <div className="p-3 text-foreground">{tr("Loading")}</div>;

  const directorColumns: DataGridColumn<SystemStatus["directors"][number]>[] = [
    {
      key: "name",
      header: tr("Diagnostics_Director"),
      value: (d) => d.name,
      render: (d) => <span className={cn("font-semibold", d.isActive ? "text-success" : "text-destructive-foreground")}>{d.name}</span>,
    },
    {
      key: "isActive",
      header: tr("Diagnostics_IsActive"),
      value: (d) => d.isActive,
      format: (v) => (v ? "True" : "False"),
    },
    {
      key: "statusMessage",
      header: tr("Diagnostics_StatusMessage"),
      value: (d) => d.statusMessage ?? "",
    },
    {
      key: "statusTimeStamp",
      header: tr("Diagnostics_StatusTimeStamp"),
      value: (d) => d.statusTimeStamp ?? "",
      format: (v) => time(v as string),
    },
    {
      key: "lastException",
      header: tr("Diagnostics_LastExceptionMessage"),
      value: (d) => d.lastException ?? "",
    },
    {
      key: "lastExceptionTimeStamp",
      header: tr("Diagnostics_LastExceptionTimeStamp"),
      value: (d) => d.lastExceptionTimeStamp ?? "",
      format: (v) => time(v as string),
    },
  ];

  return (
    <div className="grid h-full min-h-0 grid-cols-2 grid-rows-[auto_1fr] gap-x-2.5 gap-y-2.5">
      <Panel title={tr("Diagnostics_ApplicationInfo")}>
        <div className="mx-[5px] grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-1">
          <span className="text-foreground">{tr("Diagnostics_User")}</span>
          <span>{data.user}</span>
          {data.passwordChangeAllowed ? <PasswordToggle /> : <span />}
          <span className="text-foreground">{tr("Diagnostics_ConnectionType")}</span>
          <span className="col-span-2">{data.connectionType}</span>
          <span className="text-foreground">{tr("Diagnostics_NetworkStatus")}</span>
          <span className="col-span-2">{online ? "OK" : "Down"}</span>
          <span className="text-foreground">{tr("Diagnostics_CPUUsage")}</span>
          <span>{data.cpu?.displayValue ?? ""}</span>
          <span>{data.cpu?.unit ?? ""}</span>
          <span className="text-foreground">{tr("Diagnostics_MemoryUsage")}</span>
          <span>{data.memory?.displayValue ?? ""}</span>
          <span>{data.memory?.unit ?? ""}</span>
        </div>
      </Panel>
      <Panel title={tr("Diagnostics_ResourceUtilization")}>
        <div className="h-[200px]" data-testid="utilization-trend">
          {/* AudienceDiagnosticRunner's MEMORY_USAGE_TAG, CPU_USAGE_TAG in SlateBlue, DarkOrange, axes from the tag limits. */}
          <EnsoTrend tag={UTILIZATION_TAGS} seriesColors="chart-5, chart-1" axisScaleMode="MultipleByTag" timeSlice={0} setYAxesRangesFromTags />
        </div>
      </Panel>
      <Panel title={tr("Diagnostics_ServerStatus")} className="col-span-2">
        <DataGrid
          rows={data.directors}
          columns={directorColumns}
          rowKey={(d) => String(d.id)}
          rowClassName={(d) => (d.isActive ? undefined : "bg-danger font-semibold text-destructive-foreground")}
          className="min-h-0 flex-1"
          testId="director-status-grid"
        />
      </Panel>
    </div>
  );
}

function PasswordToggle() {
  const { t: tr } = useTranslation();
  const [open, setOpen] = useState(false);
  const [oldPassword, setOld] = useState("");
  const [newPassword, setNew] = useState("");
  const [newPassword2, setNew2] = useState("");
  const [result, setResult] = useState(PASSWORD_HINT);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const problem = validatePassword(oldPassword, newPassword, newPassword2);
    if (problem !== null) {
      if (problem) setResult(problem);
      return;
    }
    setBusy(true);
    try {
      const res = (await apiPost("/api/auth/change-password", {
        oldPassword,
        newPassword,
      })) as { message?: string };
      setResult(res.message ?? "");
    } catch (e) {
      setResult(e instanceof Error ? e.message : "");
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button
        title={tr("Diagnostics_ChangePassword")}
        aria-label={tr("Diagnostics_ChangePassword")}
        aria-pressed={open}
        className={cn("justify-self-end border border-border p-1", open && "bg-accent")}
        onClick={() => setOpen((o) => !o)}
      >
        <VectorIcon name="EditUserIcon" size={14} />
      </button>
      {open && (
        <div className="col-span-3 m-[5px] grid grid-cols-[1fr_200px] items-center gap-1 border border-border bg-muted p-2.5">
          <label htmlFor="pw-old">{tr("Diagnostics_EnterYourOldPassword")}</label>
          <input id="pw-old" type="password" className="ds-input h-7 text-xs" value={oldPassword} onChange={(e) => setOld(e.target.value)} />
          <label htmlFor="pw-new">{tr("Diagnostics_EnterYourNewPassword")}</label>
          <input id="pw-new" type="password" className="ds-input h-7 text-xs" value={newPassword} onChange={(e) => setNew(e.target.value)} />
          <label htmlFor="pw-new2">{tr("Diagnostics_EnterYourNewPasswordAgain")}</label>
          <input id="pw-new2" type="password" className="ds-input h-7 text-xs" value={newPassword2} onChange={(e) => setNew2(e.target.value)} />
          <button className="mt-1 w-[100px] border border-border bg-card py-1 disabled:opacity-50" disabled={busy} onClick={save}>
            {tr("NewPassword_Save")}
          </button>
          <span>{busy && "Saving..."}</span>
          <p className="col-span-2 my-2.5 text-[11px] italic" data-testid="password-result">
            {result}
          </p>
        </div>
      )}
    </>
  );
}

// ---------- Logs ----------

// WPF fills the whole row (Red / OrangeRed / Yellow); here the row gets a soft tint and an edge in that tone, and the
// Type cell a solid badge, so the level reads at a glance in both themes without washing out the text.
const LOG_ROW: Record<Exclude<LogTone, null>, string> = {
  fatal: "bg-danger/[0.12] hover:bg-danger/20 shadow-[inset_3px_0_0_hsl(var(--danger))]",
  error: "bg-warning/[0.12] hover:bg-warning/20 shadow-[inset_3px_0_0_hsl(var(--warning))]",
  warn: "bg-caution/[0.12] hover:bg-caution/20 shadow-[inset_3px_0_0_hsl(var(--caution))]",
};
const LOG_BADGE: Record<Exclude<LogTone, null>, string> = {
  fatal: "bg-danger text-white",
  error: "bg-warning text-white",
  warn: "bg-caution text-black/80",
};

function LogsTab({ setMenu }: { setMenu: (m: FrameMenuItem[]) => void }) {
  const { t: tr } = useTranslation();
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [paused, setPaused] = useState(false);
  const [alert, setAlert] = useState<string | null>(null);
  const last = useRef(0);

  // LoadLogsQueue + LogsUpdated: everything kept, then what is new every 2 s; paused = not following.
  useEffect(() => {
    if (paused) return;
    let cancelled = false;
    let timer = 0;
    const poll = async () => {
      try {
        const fresh = (await apiGet(`/api/diagnostics/logs?after=${last.current}`)) as LogEntry[];
        if (cancelled) return;
        if (fresh.length) {
          last.current = fresh[fresh.length - 1].seq;
          setLogs((l) => mergeLogs(l, fresh));
        }
      } catch {
        /* keep polling */
      }
      if (!cancelled) timer = window.setTimeout(poll, 2000);
    };
    void poll();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [paused]);

  const items = useMemo<FrameMenuItem[]>(
    () => [
      paused
        ? {
            icon: "PlayIcon",
            toolTip: "Resume Live Update",
            onClick: () => setPaused(false),
          }
        : {
            icon: "PauseIcon",
            toolTip: "Pause Live Update",
            onClick: () => setPaused(true),
          },
      {
        icon: "DeleteSweepIcon",
        toolTip: "Clear All Logs",
        onClick: () => setLogs([]),
      },
    ],
    [paused],
  );
  useEffect(() => setMenu(items), [items, setMenu]);

  const columns: DataGridColumn<LogEntry>[] = [
    {
      key: "timeStamp",
      header: tr("Diagnostics_TimeStamp"),
      width: 190,
      value: (l) => l.timeStamp,
      format: (v) => time(v as string),
    },
    {
      key: "level",
      header: tr("Overview_Type"),
      width: 80,
      value: (l) => l.level,
      filterable: true,
      render: (l) => {
        const tone = logTone(l.level);
        return (
          <Badge tone="outline" className={cn("rounded px-1.5 font-semibold tracking-wide", tone ? cn("border-transparent", LOG_BADGE[tone]) : "text-muted-foreground")}>
            {l.level}
          </Badge>
        );
      },
    },
    {
      key: "loggerName",
      header: tr("Diagnostics_Source"),
      width: 320,
      value: (l) => l.loggerName,
      filterable: true,
    },
    {
      key: "renderedMessage",
      header: tr("Common_Message"),
      value: (l) => l.renderedMessage,
      render: (l) => <span className="whitespace-pre-wrap break-words">{l.renderedMessage}</span>,
    },
  ];
  const exportXlsx = () =>
    downloadAuthedPost(
      "/api/export/grid/xlsx",
      {
        fileName: "Logs",
        exportDefaultStyles: false,
        columns: [
          {
            header: tr("Diagnostics_TimeStamp"),
            type: "date",
            format: "{0:MM/dd/yyyy hh:mm:ss tt}",
          },
          { header: tr("Overview_Type"), type: "string" },
          { header: tr("Diagnostics_Source"), type: "string" },
          { header: tr("Common_Message"), type: "string" },
        ],
        rows: logs.map((l) => [l.timeStamp, l.level, l.loggerName, l.renderedMessage]),
      },
      "Logs.xlsx",
    ).catch(() => setAlert("Failed to generate xlsx document"));

  return (
    <div className="flex h-full min-h-0 flex-col">
      <DataGrid search
        rows={logs}
        columns={columns}
        rowKey={(l) => String(l.seq)}
        rowClassName={(l) => {
          const tone = logTone(l.level);
          return tone ? LOG_ROW[tone] : undefined;
        }}
        className="min-h-0 flex-1"
        testId="logs-grid"
        emptyText=""
      />
      <div className="flex justify-end border-t border-border p-2.5">
        <button title={tr("Diagnostics_ExportLogsAsAnExcelDocument")} className="flex items-center gap-1 border border-border bg-muted px-2 py-1" onClick={exportXlsx}>
          <VectorIcon name="ExcelFileIcon" size={18} /> <span className="mx-2.5 text-foreground">{tr("Common_Export")}</span>
        </button>
      </div>
      <AlertDialog message={alert} onClose={() => setAlert(null)} />
    </div>
  );
}

// ---------- Data Center ----------

const PAGE = 500;

function DataCenterTab({ setMenu }: { setMenu: (m: FrameMenuItem[]) => void }) {
  const { t: tr } = useTranslation();
  const shell = useEnsoShellActions();
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [reload, setReload] = useState(0);
  const [checked, setChecked] = useState<string[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [showTrend, setShowTrend] = useState(false);
  const [details, setDetails] = useState<string | null>(null);
  const [overrides, setOverrides] = useState<Record<string, { value: unknown; timeStamp: string }>>({});
  const [menuFor, setMenuFor] = useState<{
    row: DataCenterRow;
    x: number;
    y: number;
  } | null>(null);
  const [alert, setAlert] = useState<string | null>(null);


  const { data, isFetching, error } = useQuery<{
    total: number;
    points: DataCenterRow[];
  }>({
    queryKey: ["diagnostics", "datacenter", query, page, reload],
    queryFn: () => apiGet(`/api/diagnostics/datacenter?q=${encodeURIComponent(query)}&skip=${page * PAGE}&take=${PAGE}`),
  });

  const items = useMemo<FrameMenuItem[]>(
    () => [
      {
        icon: "ReloadIcon",
        toolTip: "Refresh",
        onClick: () => setReload((r) => r + 1),
      },
    ],
    [],
  );
  useEffect(() => setMenu(items), [items, setMenu]);

  const rows = data?.points ?? [];
  const show = showValue;

  const loadStatusMessage = async (row: DataCenterRow) => {
    setOverrides((o) => ({
      ...o,
      [row.key]: { value: "Loading..", timeStamp: new Date().toISOString() },
    }));
    try {
      const res = (await apiPost("/api/diagnostics/status-message", {
        tag: row.key,
      })) as { value: unknown; timeStamp: string };
      setOverrides((o) => ({ ...o, [row.key]: res }));
    } catch {
      setOverrides((o) => ({
        ...o,
        [row.key]: {
          value: "Unable to load value",
          timeStamp: new Date().toISOString(),
        },
      }));
    }
  };

  const columns: DataGridColumn<DataCenterRow>[] = [
    {
      key: "checked",
      header: "",
      width: 30,
      value: (r) => checked.includes(r.key),
      render: (r) => (
        <input
          type="checkbox"
          aria-label={`Trend ${r.key}`}
          checked={checked.includes(r.key)}
          onChange={(e) => setChecked((c) => (e.target.checked ? [...c, r.key] : c.filter((k) => k !== r.key)))}
          onClick={(e) => e.stopPropagation()}
        />
      ),
    },
    {
      key: "alarms",
      header: tr("Common_Alarms"),
      width: 60,
      value: (r) => r.alarms,
      render: (r) =>
        r.alarms > 0 ? (
          <button className="font-semibold text-danger underline" title={tr("Diagnostics_ViewTagAlarms")} onClick={() => shell.openTagAlarms?.(r.key)}>
            {r.alarms}
          </button>
        ) : null,
    },
    { key: "key", header: tr("Diagnostics_Key"), value: (r) => r.key },
    {
      key: "displayKey",
      header: tr("Diagnostics_DisplayKey"),
      value: (r) => r.displayKey ?? "",
    },
    // Value, Display Value and Timestamp follow the live point (WPF binds the shared DataPoint); the two value cells
    // flash when it changes. Sorting / filtering use the loaded page, as the WPF grid does not re-sort on updates.
    {
      key: "value",
      header: tr("EspOptimization_Value"),
      width: 200,
      align: "right",
      value: (r) => show(r.value),
      render: (r) => <LiveCell row={r} override={overrides[r.key]} field="value" />,
    },
    {
      key: "displayValue",
      header: tr("Diagnostics_DisplayValue"),
      width: 150,
      align: "right",
      value: (r) => r.displayValue ?? "",
      render: (r) => <LiveCell row={r} override={overrides[r.key]} field="displayValue" />,
    },
    {
      key: "timeStamp",
      header: tr("Common_Timestamp"),
      width: 190,
      value: (r) => r.timeStamp ?? "",
      format: (v) => time(v as string),
      render: (r) => <LiveCell row={r} override={overrides[r.key]} field="timeStamp" />,
    },
    {
      key: "quality",
      header: tr("Diagnostics_DataQuality"),
      value: (r) => r.quality ?? "",
      filterable: true,
    },
    {
      key: "unitType",
      header: tr("Diagnostics_UnitType"),
      value: (r) => r.unitType ?? "",
      filterable: true,
    },
    {
      key: "unit",
      header: tr("Diagnostics_Unit"),
      value: (r) => r.unit ?? "",
      filterable: true,
    },
    {
      key: "description",
      header: tr("Common_Description"),
      value: (r) => r.description ?? "",
    },
    { key: "maxValue", header: tr("Diagnostics_MaxValue"), value: (r) => show(r.maxValue) },
    {
      key: "ioType",
      header: tr("Diagnostics_IOType"),
      value: (r) => r.ioType ?? "",
      filterable: true,
    },
    {
      key: "visibility",
      header: tr("Common_Visibility"),
      value: (r) => r.visibility ?? "",
      filterable: true,
    },
    { key: "source", header: tr("Diagnostics_Source"), value: (r) => r.source ?? "" },
    { key: "directorId", header: tr("Diagnostics_DirectorID"), value: (r) => r.directorId },
    {
      key: "isInternal",
      header: tr("Diagnostics_IsInternalToAudience"),
      value: (r) => (r.isInternalToAudience ? "True" : "False"),
    },
  ];

  const exportXlsx = () =>
    downloadAuthedPost(
      "/api/export/grid/xlsx",
      {
        fileName: "Data Center",
        exportDefaultStyles: false,
        columns: columns.slice(1).map((c) => ({
          header: typeof c.header === "string" ? c.header : c.key,
          type: "string",
        })),
        rows: rows
          .map((r) => liveDataCenterRow(r, live.get(r.key), overrides[r.key]))
          .map((r) => columns.slice(1).map((c) => show(c.format ? c.format(c.value(r)) : c.value(r)))),
      },
      "Data Center.xlsx",
    ).catch(() => setAlert("Failed to generate xlsx document"));

  return (
    <div className="relative flex h-full min-h-0 flex-col" onClick={() => setMenuFor(null)}>
      {error && <div className="p-2 text-danger">{error instanceof Error ? error.message : "Could not load the data center."}</div>}
      <div
        className="min-h-0 flex-1"
        onContextMenu={(e) => {
          const tr = (e.target as HTMLElement).closest("[data-row]") as HTMLElement | null;
          const row = tr ? rows.find((r) => r.key === tr.dataset.row) : undefined;
          if (!row) return;
          e.preventDefault();
          setSelected(row.key);
          setMenuFor({ row, x: e.clientX, y: e.clientY });
        }}
      >
        <DataGrid
          rows={rows}
          columns={columns}
          rowKey={(r) => r.key}
          selectable
          onSelectionChange={(sel) => setSelected(sel[0]?.key ?? null)}
          className="h-full"
          testId="datacenter-grid"
          emptyText=""
          title={tr("Diagnostics_DataCenterDataPoints")}
          countSummary
          loading={isFetching}
          // DataCenterViewModel.LoadDatapoints holds every point; the gateway filters and pages them (newest first).
          search={{
            mode: "server",
            placeholder: tr("Diagnostics_FilterDataPoints"),
            value: query,
            onChange: (q) => {
              setQuery(q.trim());
              setPage(0);
            },
          }}
          pagination={{ mode: "server", pageSize: PAGE, page, total: data?.total ?? 0, onPageChange: (p) => setPage(p) }}
        />
      </div>
      {showTrend && checked.length > 0 && (
        <div className="h-[300px] border-t border-border" data-testid="checked-tags-trend">
          <EnsoTrend tag={checked.join(", ")} title={tr("WellDiagnostics_CheckedTags")} timeSlice={0} />
        </div>
      )}
      <div className="flex items-center gap-2 border border-b-0 border-border bg-muted p-0.5">
        <button
          title={tr("Diagnostics_ShowHideTrend")}
          aria-pressed={showTrend}
          className={cn("border border-border p-0.5", showTrend && "bg-border")}
          onClick={() => setShowTrend((s) => !s)}
        >
          <ThemedIcon src="/lift/icons/datapoints.png" size={18} />
          <span className="sr-only">{tr("Diagnostics_ShowHideTrend")}</span>
        </button>
        {selected && <span className="shrink-0 px-1 text-[12px] font-semibold">{selected}</span>}
        {selected && (
          <div className="min-w-0 flex-1" data-testid="selected-sparkline">
            <LiveSparkline tag={selected} height={25} />
          </div>
        )}
      </div>
      <div className="flex justify-end border border-border p-2.5">
        <button title={tr("Diagnostics_ExportDataCenterAsAnExcel")} className="flex items-center gap-1 border border-border bg-muted px-2 py-1" onClick={exportXlsx}>
          <VectorIcon name="ExcelFileIcon" size={18} /> <span className="mx-2.5 text-foreground">{tr("Common_Export")}</span>
        </button>
      </div>
      {menuFor && (
        <div role="menu" className="fixed z-50 min-w-[220px] border border-border bg-card py-1 shadow" style={{ left: menuFor.x, top: menuFor.y }}>
          <button role="menuitem" className="flex w-full items-center gap-2 px-3 py-1 text-left hover:bg-primary/10" onClick={() => setDetails(menuFor.row.key)}>
            <VectorIcon name="TagViewIcon" size={14} /> {tr("Diagnostics_ViewTagDetails")}
          </button>
          {menuFor.row.canLoadStatusMessage && (
            <button role="menuitem" className="flex w-full items-center gap-2 px-3 py-1 text-left hover:bg-primary/10" onClick={() => void loadStatusMessage(menuFor.row)}>
              <VectorIcon name="RefreshTagIcon" size={14} /> {tr("Diagnostics_LoadCalculationStatusMessage")}
            </button>
          )}
        </div>
      )}
      {details && <TagDetails tag={details} onClose={() => setDetails(null)} />}
      <AlertDialog message={alert} onClose={() => setAlert(null)} />
    </div>
  );
}

const showValue = (v: unknown) => (v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));

/** One live column of a Data Center row (only rendered rows subscribe — the grid is virtualised). */
function LiveCell({ row, override, field }: { row: DataCenterRow; override?: { value: unknown; timeStamp: string }; field: "value" | "displayValue" | "timeStamp" }) {
  const current = liveDataCenterRow(row, useTagValues([row.key])[row.key], override);
  if (field === "timeStamp") return <>{time(current.timeStamp)}</>;
  const text = field === "value" ? showValue(current.value) : (current.displayValue ?? "");
  return <FlashOnChange value={text}>{text}</FlashOnChange>;
}

