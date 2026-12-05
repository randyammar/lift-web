import { useRef, useState } from "react";
import { captureChartImage } from "@ds/charts/capture";
import { resolveToken } from "@ds/theme/tokens";
import { X } from "lucide-react";
import { apiPost } from "@/lib/api";
import { AlertDialog } from "@ds/components/dialogs";
import { EnsoTrend } from "@/enso/charts/EnsoTrend";
import { VectorIcon } from "@/shell/frameContext";
import { Busy, PdfFiles } from "./GeneratedFiles";
import { DateField, GroupBox, RadButton, WellsFilter } from "./WellsFilter";
import {
  addWells,
  analyticsTags,
  applyToCharts,
  sliceHours,
  TIME_SLICE_OPTIONS,
  updateInterval,
  type AreaRef,
  type ReportJob,
  type TimeSliceOption,
  type WellChart,
  type WellRef,
  type WellsData,
} from "./model";
import { useTranslation } from "react-i18next";

/**
 * Nybl.Module.Lift.Reports.UI.LiftReportsView ("Analytics Report"): add wells (by area and / or by name, appended
 * or replacing), each gets a trend of its seven ESP tags over the report's time slice; "Apply" moves every chart to
 * the selected slice; the PDF button exports one landscape page per chart (the gateway writes it with the same
 * PDFsharp layout as SnapShotPNG).
 */
export function AnalyticsReport({ data }: { data: WellsData }) {
  const { t } = useTranslation();
  const [area, setArea] = useState<AreaRef | null>(null);
  const [picked, setPicked] = useState<WellRef[]>([]);
  const [append, setAppend] = useState(true);
  const [option, setOption] = useState<TimeSliceOption>("1 month");
  const [range, setRange] = useState(() => updateInterval("1 month", new Date(), { from: new Date(), to: new Date() }));
  const [charts, setCharts] = useState<WellChart[]>([]);
  const [busy, setBusy] = useState(false);
  const [pdf, setPdf] = useState<ReportJob | null>(null);
  const [alert, setAlert] = useState<string | null>(null);
  const chartsRef = useRef<HTMLDivElement>(null);

  const changeSlice = (o: TimeSliceOption) => {
    setOption(o);
    setRange((r) => updateInterval(o, new Date(), r));
  };

  const add = () => {
    setCharts((c) => addWells(c, { area, picked, append, slice: option, from: range.from, to: range.to }));
    setPicked([]);
    setArea(null);
  };

  const exportPdf = async () => {
    const root = chartsRef.current;
    if (!root) return;
    setBusy(true);
    try {
      // ExportToBitmapSource of each EnsoTrend, top to bottom (Background Black).
      const images = charts.map((c) => {
        const host = root.querySelector(`[data-analytics-chart="${CSS.escape(c.well.name)}"]`);
        return { title: c.well.displayName, image: captureChartImage(host, resolveToken("card")) };
      });
      const job = (await apiPost("/api/lift-reports/analytics/pdf", { charts: images.filter((i) => i.image) })) as ReportJob;
      setPdf(job);
    } catch {
      setAlert("Error exporting document");
    } finally {
      setBusy(false);
    }
  };

  const searchEnabled = charts.length > 0;
  return (
    <div className="relative flex h-full min-h-0 flex-col bg-card text-[12px] text-foreground" data-testid="analytics-report">
      <div className="flex flex-wrap items-start gap-2">
        <div className="flex flex-col gap-1">
          <GroupBox header={t("LiftReports_AddWells")}>
            <div className="flex items-start">
              <div className="m-2.5">
                <WellsFilter areas={data.areas} wells={data.wells} area={area} onAreaChange={setArea} picked={picked} onPickedChange={setPicked} />
              </div>
              <div className="ml-8 mt-2.5 flex flex-col">
                <label className="flex items-center gap-1">
                  <input type="checkbox" className="accent-primary" checked={append} onChange={(e) => setAppend(e.target.checked)} /> {t("LiftReports_AppendToReport")}
                </label>
                <RadButton className="mt-2.5 w-[100px]" onClick={add}>
                  {t("Common_Add")}
                </RadButton>
              </div>
            </div>
          </GroupBox>
          <GroupBox header={t("LiftReports_ReportSettings")}>
            <div className="ml-2.5 flex flex-wrap items-center gap-1">
              <span>{t("LiftReports_TimeSlice")} </span>
              <select aria-label={t("Common_TimeSlice2")} className="ds-input h-7 text-xs w-[110px]" value={option} onChange={(e) => changeSlice(e.target.value as TimeSliceOption)}>
                {TIME_SLICE_OPTIONS.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
              <span className={range.customEnabled ? "ml-2.5 text-muted-foreground" : "ml-2.5 text-muted-foreground"}>{t("Common_From2")} </span>
              <DateField label={t("Common_From")} value={range.from} disabled={!range.customEnabled} onChange={(from) => setRange((r) => ({ ...r, from }))} className="min-w-[160px]" />
              <span className={range.customEnabled ? "ml-2.5 text-muted-foreground" : "ml-2.5 text-muted-foreground"}>{t("Common_To3")} </span>
              <DateField label={t("Common_To")} value={range.to} disabled={!range.customEnabled} onChange={(to) => setRange((r) => ({ ...r, to }))} />
              <RadButton className="ml-2.5 w-[100px]" disabled={!searchEnabled} onClick={() => setCharts((c) => applyToCharts(c, option, range.from, range.to))}>
                {t("Common_Apply")}
              </RadButton>
            </div>
          </GroupBox>
        </div>
        <GroupBox header={t("LiftReports_SelectedWells")} className="mx-1 min-w-[200px]">
          {searchEnabled && (
            <div>
              <RadButton className="mx-2.5 mb-1" onClick={() => setCharts([])}>
                {t("LiftReports_ClearAll")}
              </RadButton>
              <div className="h-[90px] overflow-auto p-1" data-testid="selected-wells">
                {charts.map((c) => (
                  <div key={c.well.name} className="flex items-center gap-1 border-b-[5px] border-border px-1 pb-1">
                    <span className="font-bold">{c.well.displayName}</span>
                    <button aria-label={`Remove ${c.well.displayName}`} className="ml-1" onClick={() => setCharts((all) => all.filter((x) => x !== c))}>
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </GroupBox>
      </div>
      <div ref={chartsRef} className="min-h-0 flex-1 overflow-auto p-1" data-testid="analytics-charts">
        {charts.map((c) => (
          <div key={c.well.name} className="min-h-[200px] border-b-[5px] border-border px-1 pb-1" data-analytics-chart={c.well.name}>
            <div className="mb-1 ml-0.5 mt-2.5 text-[15px] font-bold text-foreground">{c.well.displayName}</div>
            <div className="mx-1 mb-1 h-[400px] bg-card">
              <EnsoTrend
                key={c.key}
                tag={analyticsTags(c.well.name)}
                timeSlice={sliceHours(c.slice)}
                customRange={{ from: c.from, to: c.to }}
                seriesColors="success, neutral"
              />
            </div>
          </div>
        ))}
      </div>
      <div className="flex justify-end p-1">
        <RadButton title={t("LiftReports_ExportChartsAsPDF")} className="w-[100px] p-[5px]" disabled={charts.length === 0} onClick={exportPdf}>
          <VectorIcon name="PdfFileIcon" size={18} className="ml-[5px]" />
        </RadButton>
      </div>
      {pdf && (
        <div className="absolute inset-4 z-30 shadow-lg">
          <PdfFiles job={pdf} zipName="Lift Analytics Report.zip" onClose={() => setPdf(null)} />
        </div>
      )}
      {busy && <Busy />}
      <AlertDialog message={alert} onClose={() => setAlert(null)} />
    </div>
  );
}
