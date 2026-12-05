import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet, apiPost } from "@/lib/api";
import { DataGrid, type DataGridColumn } from "@ds/components/data-grid";
import { AlertDialog } from "@ds/components/dialogs";
import { EnsoTrend } from "@/enso/charts/EnsoTrend";
import { historianAvailable, useHistory } from "@/enso/charts/useHistory";
import {
  DDT_RECOMMENDATIONS,
  TIME_SLICE_OPTIONS,
  buildArchivedTable,
  displayTable,
  gridTime,
  initialRange,
  normalizeColumnName,
  sliceRange,
  summarisePrompt,
  type DdtRecommendation,
  type DiagnosticsConfig,
  type DiagnosticsRow,
  type TimeSliceOption,
} from "./model";
import { useTranslation } from "react-i18next";
import { tx } from "@/lib/i18n";
import { ThemedIcon } from "@/components/enso/ThemedIcon";

const toLocalInput = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

export type WellDiagnosticsProps = {
  /** The asset (ShowWellDiagnosticsAction: the beacon's device, or the CTRL + clicked series' device). */
  assetName: string;
  /** The beacon's (or clicked point's) time. */
  timestamp: Date;
  /** ActivatedBeacon.DisplayName ("Well:" in the Summarise prompt). */
  displayName: string | null;
  /** CTRL + click on an FPI point: a ten-minute window instead of a week. */
  hasCustomRange: boolean;
};

/**
 * Nybl.Module.WellDiagnostics.UI.WellDiagnosticsView in its child window: the time slice combo (ending on "Custom"
 * with the alarm's window once loaded), From / To, "Summarise" (when the module allows it), the archived values of
 * the module's "User Tags" (newest first; non-administrators see only the top three contributors), each column's
 * "Show optimization actions" and the "Checked Tags" trend.
 */
export function WellDiagnosticsWindow({ assetName, timestamp, displayName, hasCustomRange }: WellDiagnosticsProps) {
  const { t: tr } = useTranslation();
  const { data: config, error: configError } = useQuery<DiagnosticsConfig>({
    queryKey: ["well-diagnostics", assetName],
    queryFn: () => apiGet(`/api/well-diagnostics/config?well=${encodeURIComponent(assetName)}`),
    staleTime: 60_000,
  });
  const [option, setOption] = useState<TimeSliceOption>("Custom");
  const [range, setRange] = useState(() => initialRange(timestamp, hasCustomRange));
  const [fetchKey, setFetchKey] = useState(0);
  const [loader, setLoader] = useState(true);
  const [alert, setAlert] = useState<string | null>(null);
  const [recommendation, setRecommendation] = useState<DdtRecommendation | null>(null);
  const [analysis, setAnalysis] = useState<{ busy: boolean; text: string } | null>(null);

  // WellDiagnosticsView_Loaded: fetch, then a second later the combo shows "Custom" and the loader goes away.
  useEffect(() => {
    const t = setTimeout(() => setLoader(false), 1000);
    return () => clearTimeout(t);
  }, []);

  // FetchTagHistoryCommandExecute: every fetch first checks the Historian Director, and fetches nothing without it.
  const [historianOk, setHistorianOk] = useState<boolean | null>(null);
  useEffect(() => {
    let current = true;
    setHistorianOk(null);
    void historianAvailable().then((ok) => {
      if (!current) return;
      setHistorianOk(ok);
      if (!ok) setAlert(tr("Common_HistorianDirectorIsNotAvailable"));
    });
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchKey]);
  const tags = useMemo(() => (config?.available ? config.columns.map((c) => c.tag) : []), [config]);
  const history = useHistory(tags, range.from, range.to, { ascending: false, reloadKey: fetchKey, enabled: !!config?.available && historianOk === true });
  // A request is finished once it has been seen loading and stopped (the grid stays empty meanwhile, as WPF clears it).
  const requestKey = `${fetchKey}|${range.from.getTime()}|${range.to.getTime()}|${tags.join(",")}`;
  const started = useRef<string | null>(null);
  const [finishedKey, setFinishedKey] = useState<string | null>(null);
  useEffect(() => {
    if (history.loading) started.current = requestKey;
    else if (started.current === requestKey) setFinishedKey(requestKey);
  }, [history.loading, requestKey]);
  const finished = finishedKey === requestKey;
  const archived: DiagnosticsRow[] = useMemo(() => (finished ? buildArchivedTable(tags, history.data) : []), [finished, history.data, tags]);
  const display = useMemo(() => (config && finished && !history.error ? displayTable(archived, config.columns, config.isAdministrator) : null), [config, archived, finished, history.error]);

  // "Failed to fetch tag's history" / "No contributors available", once per fetch.
  const reported = useRef<string>("");
  useEffect(() => {
    if (!config || historianOk === false || reported.current === requestKey) return;
    if (!config.available || (finished && history.error)) {
      reported.current = requestKey;
      setAlert(tr("Common_FailedToFetchTagsHistory"));
    } else if (display?.kind === "noContributors") {
      reported.current = requestKey;
      setAlert(tr("WellDiagnostics_NoContributorsAvailable"));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config, finished, history.error, display, requestKey, historianOk]);
  useEffect(() => {
    if (configError) setAlert(tr("Common_FailedToFetchTagsHistory"));
  }, [configError]);

  const changeOption = (next: TimeSliceOption) => {
    setOption(next);
    const r = sliceRange(next, new Date());
    if (r) setRange(r);
    setFetchKey((k) => k + 1);
  };
  const changeCustom = (patch: { from?: string; to?: string }) => {
    const next = { from: patch.from ? new Date(patch.from) : range.from, to: patch.to ? new Date(patch.to) : range.to };
    if (Number.isNaN(next.from.getTime()) || Number.isNaN(next.to.getTime())) return;
    setRange(next);
    // FetchTagHistoryCommandExecute: a start after the end fetches nothing.
    if (next.from <= next.to) setFetchKey((k) => k + 1);
  };

  const openRecommendation = (header: string) => {
    const name = normalizeColumnName(header);
    if (!name.trim()) return;
    const found = DDT_RECOMMENDATIONS[name];
    if (!found) return setAlert(`'${name}' does not have Recommendation.`);
    setRecommendation(found);
  };

  const summarise = async () => {
    setAnalysis({ busy: true, text: "" });
    try {
      const res = (await apiPost("/api/well-diagnostics/summarise", { prompt: summarisePrompt(archived, displayName) })) as { reply: string | null; failed?: boolean };
      setAnalysis((a) => (a ? { busy: false, text: res.failed ? "" : `Assistant: ${res.reply ?? ""}` } : a));
    } catch {
      setAnalysis((a) => (a ? { busy: false, text: "" } : a));
    }
  };

  const headerCell = (header: string) => (
    <span className="flex items-center justify-center gap-[5px]">
      <span className="whitespace-pre text-center leading-tight">{header}</span>
      <button
        type="button"
        title={tr("WellDiagnostics_ShowOptimizationActions")}
        aria-label={`Show optimization actions for ${header.replace(/\n/g, " ")}`}
        className="h-[25px] w-[25px] shrink-0 p-0.5"
        onClick={(e) => {
          e.stopPropagation();
          openRecommendation(header);
        }}
      >
        <ThemedIcon src="/lift/icons/optimization.png" size={18} className="text-primary" />
      </button>
    </span>
  );

  const columns: DataGridColumn<DiagnosticsRow>[] =
    display?.kind === "rows"
      ? [
          { key: "Timestamp", header: tr("Common_Timestamp"), width: 175, value: (r) => r.timestamp, format: (v) => gridTime(v as number) },
          ...display.columns.map((c) => ({ key: c.tag, header: headerCell(c.header), value: (r: DiagnosticsRow) => r.values[c.index] })),
        ]
      : [];

  return (
    <div className="relative h-full overflow-auto bg-card text-[12px] text-foreground" style={{ colorScheme: "light" }} data-testid="well-diagnostics">
      <div className="flex min-h-[50px] flex-wrap items-center gap-1 p-0.5">
        <span className="ml-[5px] mr-[3px] text-muted-foreground">{tr("Common_SelectTimeSlice2")}</span>
        <select aria-label={tr("Common_SelectTimeSlice")} className="ds-input h-7 text-xs w-[110px]" value={option} onChange={(e) => changeOption(e.target.value as TimeSliceOption)}>
          {TIME_SLICE_OPTIONS.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
        <span className="mx-[5px] h-6 border-l border-border" />
        <span className="text-muted-foreground">{tr("Common_From2")} </span>
        <input type="datetime-local" aria-label={tr("Common_From")} className="ds-input h-7 text-xs min-w-[160px]" disabled={option !== "Custom"} value={toLocalInput(range.from)} onChange={(e) => changeCustom({ from: e.target.value })} />
        <span className="ml-[5px] text-muted-foreground">{tr("Common_To3")} </span>
        <input type="datetime-local" aria-label={tr("Common_To")} className="ds-input h-7 text-xs min-w-[160px]" disabled={option !== "Custom"} value={toLocalInput(range.to)} onChange={(e) => changeCustom({ to: e.target.value })} />
        <span className="flex-1" />
        {config?.summariseVisible && (
          <button type="button" className="mr-0.5 h-[28px] w-[102px] border border-border bg-muted hover:bg-accent" onClick={() => void summarise()}>
            {tr("WellDiagnostics_Summarise")}
          </button>
        )}
      </div>
      <div className="mx-2.5 h-[300px] border-y border-border">
        {display?.kind === "noContributors" ? (
          <DataGrid
            rows={[{ message: "No contributors available" }]}
            columns={[{ key: "Message", header: headerCell("Message"), value: (r: { message: string }) => r.message }]}
            rowKey={(r) => r.message}
            className="h-full"
            testId="well-diagnostics-grid"
          />
        ) : (
          <DataGrid rows={display?.kind === "rows" ? display.rows : []} columns={columns} rowKey={(r) => String(r.timestamp)} selectable className="h-full" emptyText="" testId="well-diagnostics-grid" />
        )}
      </div>
      <div className="h-[300px]">
        <EnsoTrend title={tr("WellDiagnostics_CheckedTags")} tag="" timeSlice={option === "Custom" ? -1 : undefined} customRange={range} />
      </div>
      {loader && <div className="absolute inset-0 z-10 flex items-center justify-center bg-card/60 text-[14px]">{tr("Loading")}</div>}
      {recommendation && <RecommendationsDialog recommendation={recommendation} onClose={() => setRecommendation(null)} />}
      {analysis && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center bg-scrim/50" onClick={() => setAnalysis(null)} data-testid="analysis-window">
          <div className="m-10 max-h-[80vh] w-[850px] overflow-auto rounded-[10px] bg-card p-3.5 text-[16px]" onClick={(e) => e.stopPropagation()}>
            {analysis.busy ? <div className="py-10 text-center text-[14px]">{tr("WellDiagnostics_AnalysingDataPleaseWait")}</div> : <div className="whitespace-pre-wrap">{analysis.text}</div>}
          </div>
        </div>
      )}
      <AlertDialog message={alert} onClose={() => setAlert(null)} />
    </div>
  );
}

/** DdtRecommendationsWindow ("Recommendations", 560 × 600, not resizable). */
function RecommendationsDialog({ recommendation: r, onClose }: { recommendation: DdtRecommendation; onClose: () => void }) {
  const { t: tr } = useTranslation();
  return (
    <div className="fixed inset-0 z-[400] flex items-center justify-center bg-scrim/20">
      <div role="dialog" aria-label={tr("WellDiagnostics_Recommendations")} className="flex h-[600px] w-[560px] flex-col bg-card text-[12px] text-foreground shadow-xl">
        <div className="bg-primary px-3 py-2.5 text-[14px] font-semibold text-primary-foreground">{tr("WellDiagnostics_Recommendations")}</div>
        <div className="min-h-0 flex-1 overflow-auto px-[15px] pb-[5px] pt-2.5">
          <div className="mb-2.5 rounded-md border border-warning/40 bg-warning/10 p-2.5 text-[13px] font-semibold text-warning">{tr("WellDiagnostics_UseYourJudgementBasedOnYour")}</div>
          <div className="mb-2.5 text-[18px] font-bold">{r.scenario}</div>
          {r.actions.map((a) => (
            <div key={a.title} className="my-[5px] rounded-md bg-muted p-2">
              <div className="font-bold">{tx(a.title)}</div>
              <div className="mt-[5px] font-semibold">{tr("WellDiagnostics_Action")}</div>
              {a.steps.map((s) => (
                <div key={s} className="ml-2.5">
                  • {s}
                </div>
              ))}
              {a.monitoring.length > 0 && (
                <>
                  <div className="font-semibold">{tr("WellDiagnostics_Monitor")}</div>
                  {a.monitoring.map((m) => (
                    <div key={m} className="ml-2.5">
                      • {m}
                    </div>
                  ))}
                </>
              )}
            </div>
          ))}
          <div className="mt-2.5 rounded-md bg-muted p-2">
            <div className="font-bold">{tr("WellDiagnostics_Observations")}</div>
            {r.observations.map((o) => (
              <div key={o} className="ml-2.5">
                • {o}
              </div>
            ))}
          </div>
        </div>
        <div className="flex justify-end">
          <button type="button" className="mb-2.5 mr-2.5 mt-[5px] h-8 w-[100px] bg-primary text-primary-foreground" onClick={onClose}>
            {tr("Common_Close")}
          </button>
        </div>
      </div>
    </div>
  );
}
