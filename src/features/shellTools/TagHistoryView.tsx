import { useEffect, useMemo, useRef, useState } from "react";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { downloadAuthedPost } from "@/lib/api";
import { cn } from "@ds/utils/cn";
import { DataGrid, type DataGridColumn } from "@ds/components/data-grid";
import { useColumnChooser } from "@ds/components/column-chooser";
import { AlertDialog } from "@ds/components/dialogs";
import { EnsoTrend, type AxisScaleMode } from "@/enso/charts/EnsoTrend";
import { historianAvailable, useHistory } from "@/enso/charts/useHistory";
import { useTagDescriptions } from "@/enso/hooks";
import { splitTags } from "@/enso/tagHelper";
import { TagPicker } from "@/shell/tools/TagPicker";
import type { ViewProps } from "@/shell/viewRegistry";
import { alarmTime } from "../alarms/alarmsApi";
import { gapMinutes, historyHeader, historyRows, intervalRange, type GapResolution, type HistorianInterval, type HistoryRow } from "./model";
import { useTranslation } from "react-i18next";
import { lk } from "@/lib/languages";

const toLocalInput = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const INPUT = "h-[24px] border border-border bg-card px-1 text-foreground";
const BTN = "flex items-center gap-1 border border-border bg-card px-2.5 py-1 text-foreground disabled:opacity-40";

const INTERVALS: [HistorianInterval, string][] = [["TwoHours", lk("ShellTools_N2Hours")], ["Day", lk("ShellTools_N1Day")], ["Week", lk("Common_N1Week")], ["Month", lk("Common_N1Month")], ["Custom", lk("Common_Custom")]];
const GAPS: [GapResolution, string][] = [["All", lk("ShellTools_All")], ["OneMin", lk("ShellTools_N1Minute")], ["FifteenMin", lk("ShellTools_N15Minutes")], ["OneHour", lk("Common_N1Hour")], ["TwentyFourHours", lk("Common_N24Hours")], ["Custom", lk("Common_Custom")]];

/**
 * Enso.UI.ApplicationBase.TagHistory.TagHistoryView: pick tags, an interval and a gap resolution, "Fetch" the
 * Historian's values into a timestamp-descending grid (one column per tag), export it as PDF / Excel (the same
 * RadGridView export WPF uses, "Include Headers" honoured) and see the same tags charted below.
 */
export default function TagHistoryView({ payload }: ViewProps) {
  const { t: tr } = useTranslation();
  const [tags, setTags] = useState<string[]>(() => (payload.tags ? splitTags(payload.tags) : []));
  const [interval, setInterval_] = useState<HistorianInterval>("TwoHours");
  const [gap, setGap] = useState<GapResolution>("All");
  const [customGap, setCustomGap] = useState(1);
  const [from, setFrom] = useState(() => toLocalInput(new Date(Date.now() - 2 * 3600 * 1000)));
  const [to, setTo] = useState(() => toLocalInput(new Date()));
  const [includeHeaders, setIncludeHeaders] = useState(true);
  const [axis, setAxis] = useState<{ multi: boolean; byUnit: boolean }>({ multi: false, byUnit: true });
  const [alert, setAlert] = useState<string | null>(null);

  // Fetch is explicit: the request below only changes when "Fetch" is pressed (the tags are those at that moment).
  const [request, setRequest] = useState<{ tags: string[]; from: Date; to: Date; resolution: number; key: number } | null>(null);
  const started = useRef(0);
  const [seconds, setSeconds] = useState<string | null>(null);

  const fetchHistory = async () => {
    if (tags.length === 0) return;
    if (!(await historianAvailable())) return setAlert(tr("Common_HistorianDirectorIsNotAvailable"));
    const range = intervalRange(interval, new Date()) ?? { from: new Date(from), to: new Date(to) };
    if (interval !== "Custom") {
      setFrom(toLocalInput(range.from));
      setTo(toLocalInput(range.to));
    }
    const resolution = gapMinutes(gap) ?? Math.max(1, customGap);
    started.current = performance.now();
    setSeconds(null);
    setRequest({ tags: [...tags], from: range.from, to: range.to, resolution, key: Date.now() });
  };
  // A tag handed over by Asset Properties' "Fetch History" fetches at once (TagHistoryView.FetchHistory).
  useEffect(() => {
    if (payload.tags) fetchHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const history = useHistory(request?.tags ?? [], request?.from ?? null, request?.to ?? null, { resolutionMinutes: request?.resolution, reloadKey: request?.key, enabled: !!request });
  useEffect(() => {
    if (request && !history.loading && seconds === null) setSeconds(((performance.now() - started.current) / 1000).toFixed(2).replace(/\.?0+$/, ""));
  }, [history.loading, request, seconds]);

  const { data: descriptions } = useTagDescriptions(request?.tags ?? []);
  const rows = useMemo(() => historyRows(history.data, request?.tags ?? []), [history.data, request]);
  const columns: DataGridColumn<HistoryRow>[] = useMemo(
    () => [
      { key: "ts", header: tr("Common_Timestamp"), width: 200, value: (r) => r.ts, format: (v) => alarmTime(new Date(v as number).toISOString()) },
      ...(request?.tags ?? []).map((t, i) => ({
        key: t,
        header: <span className="whitespace-pre-line">{historyHeader(t, descriptions[t]?.unit)}</span>,
        value: (r: HistoryRow) => r.values[i] ?? "",
        format: (v: unknown) => (v === "" || v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v)),
      })),
    ],
    [request, descriptions, tr],
  );
  // The results header's "Show/Hide Columns" drop-down (RadDropDownButton over the grid's columns).
  const chooser = useColumnChooser(columns, { title: tr("ShellTools_ShowHideColumns"), inline: true });
  const shownKeys = new Set(chooser.columns.filter((c) => !c.hidden).map((c) => c.key));

  const exportGrid = (format: "pdf" | "xlsx") => {
    const tagList = request?.tags ?? [];
    downloadAuthedPost(
      `/api/export/grid/${format}`,
      {
        fileName: "Tag History",
        exportDefaultStyles: true,
        showColumnHeaders: includeHeaders,
        columns: [
          ...(shownKeys.has("ts") ? [{ header: tr("Common_Timestamp"), type: "date", format: "{0:MM/dd/yyyy hh:mm:ss tt}" }] : []),
          ...tagList.filter((t) => shownKeys.has(t)).map((t) => ({ header: historyHeader(t, descriptions[t]?.unit), type: "string" })),
        ],
        rows: rows.map((r) => [
          ...(shownKeys.has("ts") ? [new Date(r.ts).toISOString()] : []),
          ...r.values.flatMap((v, i) => (shownKeys.has(tagList[i]) ? [v === undefined || v === null ? null : typeof v === "object" ? JSON.stringify(v) : String(v)] : [])),
        ]),
      },
      `Tag History.${format}`,
    ).catch(() => setAlert(tr("Common_FailedToExport")));
  };

  const mode: AxisScaleMode = !axis.multi ? "Single" : axis.byUnit ? "MultipleByUnitType" : "MultipleByTag";
  const radio = (name: string, label: string, checked: boolean, on: () => void) => (
    <label key={label} className="mr-3 flex items-center gap-1 text-foreground">
      <input type="radio" className="accent-primary" name={name} checked={checked} onChange={on} />
      {tr(label)}
    </label>
  );

  return (
    <div className="relative grid h-full min-h-0 grid-cols-[300px_1fr] grid-rows-[1fr_auto] bg-card text-[12px] text-foreground" data-testid="tag-history">
      <div className="row-span-2 min-h-0 overflow-auto border-r border-border">
        <div className="border-b border-border px-2 py-1 font-semibold">{tr("Common_Tags")}</div>
        <TagPicker tags={tags} onChange={setTags} />
      </div>
      <div className="flex min-h-0 flex-col">
        <div className="flex items-center gap-3 px-2 py-1.5">
          {request && !history.loading && (
            <span className="text-muted-foreground">
              <b>{rows.length.toLocaleString()}</b> {tr("ShellTools_Results")} (<b>{seconds}</b> {tr("ShellTools_Seconds")})
            </span>
          )}
          {history.loading && <span className="font-semibold text-foreground">{tr("ShellTools_RowsWereReceived", { count: rows.length })}</span>}
          {history.error && <span className="text-danger">{tr("ShellTools_FailedToFetchTagSHistory")}</span>}
          <span className="ml-auto">{chooser.chooser}</span>
        </div>
        <DataGrid search rows={rows} columns={chooser.columns} rowKey={(r) => String(r.ts)} selectable className="min-h-0 flex-1" emptyText="" testId="tag-history-grid" />
        <div className="flex items-center gap-2.5 border-t border-border p-2">
          <label className="ml-auto flex items-center gap-1">
            <input type="checkbox" className="accent-primary" checked={includeHeaders} onChange={(e) => setIncludeHeaders(e.target.checked)} /> {tr("ShellTools_IncludeHeaders")}
          </label>
          <button className={BTN} title={tr("ShellTools_ExportTagSHistoryAsPDF")} disabled={rows.length === 0} onClick={() => exportGrid("pdf")}>
            <FileText className="h-[18px] w-[18px] text-danger" /> {tr("Common_Export")}
          </button>
          <button className={BTN} title={tr("ShellTools_ExportTagSHistoryAsExcel")} disabled={rows.length === 0} onClick={() => exportGrid("xlsx")}>
            <FileSpreadsheet className="h-[18px] w-[18px] text-success" /> {tr("Common_Export")}
          </button>
        </div>
        <div className="flex h-[260px] min-h-0 flex-col border-t-2 border-border">
          <div className="flex items-center gap-2 px-2 py-1.5 text-muted-foreground">
            {tr("ShellTools_ChartScaleMode")}
            {radio("scale", lk("ShellTools_SingleScale"), !axis.multi, () => setAxis((a) => ({ ...a, multi: false })))}
            {radio("scale", lk("ShellTools_MultiScale"), axis.multi, () => setAxis((a) => ({ ...a, multi: true })))}
            <label className={cn("flex items-center gap-1", !axis.multi && "opacity-50")}>
              <input type="checkbox" className="accent-primary" disabled={!axis.multi} checked={axis.byUnit} onChange={(e) => setAxis((a) => ({ ...a, byUnit: e.target.checked }))} /> {tr("ShellTools_GroupByUnitType")}
            </label>
          </div>
          <div className="min-h-0 flex-1">
            {request && <EnsoTrend tag={request.tags.join(", ")} timeSlice={-1} customRange={{ from: request.from, to: request.to }} axisScaleMode={mode} />}
          </div>
        </div>
      </div>
      <div className="col-start-2 grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5 border-t border-border bg-card p-2">
        <div className="text-right text-muted-foreground">{tr("ShellTools_Interval")}</div>
        <div className="flex flex-wrap items-center">
          {INTERVALS.map(([v, label]) => radio("interval", label, interval === v, () => setInterval_(v)))}
          <label className={cn("ml-3 flex items-center gap-1", interval !== "Custom" && "opacity-50")}>
            {tr("Common_From2")} <input type="datetime-local" aria-label={tr("Common_From")} className={INPUT} disabled={interval !== "Custom"} value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className={cn("ml-3 flex items-center gap-1", interval !== "Custom" && "opacity-50")}>
            {tr("Common_To3")} <input type="datetime-local" aria-label={tr("Common_To")} className={INPUT} disabled={interval !== "Custom"} value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
        </div>
        <div className="text-right text-muted-foreground">{tr("ShellTools_GapResolution")}</div>
        <div className="flex flex-wrap items-center">
          {GAPS.map(([v, label]) => radio("gap", label, gap === v, () => setGap(v)))}
          <input type="number" min={1} aria-label={tr("ShellTools_GapMinutes")} className={cn(INPUT, "w-20")} disabled={gap !== "Custom"} value={customGap} onChange={(e) => setCustomGap(Number(e.target.value))} />
          <span className="ml-1 text-muted-foreground">{tr("ShellTools_Minutes")}</span>
          <button className={cn(BTN, "ml-4")} title={tr("ShellTools_FetchTagSHistoryFromHistorian")} disabled={tags.length === 0 || history.loading} onClick={fetchHistory}>
            <Download className="h-[18px] w-[18px]" /> {tr("RecordEvents_Fetch")}
          </button>
        </div>
      </div>
      {history.loading && <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-card/40 text-[16px] font-semibold text-foreground">{tr("ShellTools_RequestingArchivedData")}</div>}
      <AlertDialog message={alert} onClose={() => setAlert(null)} />
    </div>
  );
}
