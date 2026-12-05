import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api";
import { cn } from "@ds/utils/cn";
import { AutoCompleteBox } from "@ds/components/autocomplete";
import type { ViewProps } from "@/shell/viewRegistry";
import { AnalyticsReport } from "./AnalyticsReport";
import { OptimizationReport } from "./OptimizationReport";
import { VfmReport } from "./VfmReport";
import { GroupBox } from "./WellsFilter";
import { initialSelection, VFM_KIND, type ReportLists, type ReportRef, type ReportTab, type WellsData } from "./model";
import { useTranslation } from "react-i18next";

/**
 * Nybl.Module.Lift.Reports.UI.ReportsListView: the "Lift Reports" and "VFM Reports" tabs (each disabled when it
 * has no report for this user), a searchable "Select a Report" box, and the chosen report below. A payload
 * { ReportName, WellName } (the ESP Optimization view, the monitoring summary) opens that report for that well.
 */
export default function LiftReportsView({ payload }: ViewProps) {
  const { t: tr } = useTranslation();
  const lists = useQuery<ReportLists>({ queryKey: ["lift-reports", "list"], queryFn: () => apiGet("/api/lift-reports") });
  const wells = useQuery<WellsData>({ queryKey: ["lift-reports", "wells"], queryFn: () => apiGet("/api/lift-reports/wells"), staleTime: 5 * 60 * 1000 });
  const [tab, setTab] = useState<ReportTab>("Lift Reports");
  const [selected, setSelected] = useState<Record<ReportTab, ReportRef | null>>({ "Lift Reports": null, "VFM Reports": null });

  useEffect(() => {
    if (!lists.data) return;
    const init = initialSelection(lists.data, payload.ReportName);
    setTab(init.tab);
    setSelected((s) => ({ ...s, [init.tab]: init.report }));
  }, [lists.data, payload.ReportName]);

  if (lists.isLoading) return <div className="p-4 text-foreground">{tr("Loading")}</div>;
  if (lists.error || !lists.data)
    return <div className="p-4 text-danger">{lists.error instanceof Error ? lists.error.message : "Could not load the reports."}</div>;

  const reports = tab === "Lift Reports" ? lists.data.lift : lists.data.vfm;
  const report = selected[tab];
  const preselectWell = payload.WellName ? (wells.data?.wells.find((w) => w.name === payload.WellName) ?? { name: payload.WellName, displayName: payload.WellName }) : null;

  return (
    <div className="flex h-full min-h-0 flex-col bg-card text-[12px] text-foreground" style={{ colorScheme: "light" }} data-testid="lift-reports">
      <div role="tablist" className="flex shrink-0 border-b border-border">
        {(["Lift Reports", "VFM Reports"] as const).map((t) => {
          const disabled = (t === "Lift Reports" ? lists.data.lift : lists.data.vfm).length === 0;
          return (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              disabled={disabled}
              className={cn("border-b-2 px-4 py-2", tab === t ? "border-primary font-semibold" : "border-transparent text-muted-foreground", disabled && "text-muted-foreground")}
              onClick={() => setTab(t)}
            >
              {t}
            </button>
          );
        })}
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-auto p-1">
        <GroupBox header={tr("LiftReports_SelectReport")}>
          <AutoCompleteBox
            label={tr("LiftReports_SelectReport")}
            placeholder={tr("LiftReports_SelectAReport")}
            items={reports.map((r) => r.name)}
            value={report?.name ?? null}
            onChange={(name) => setSelected((s) => ({ ...s, [tab]: reports.find((r) => r.name === name) ?? null }))}
          />
        </GroupBox>
        <div className="mt-5 min-h-0 flex-1">
          {report && !wells.data && <div className="p-4 text-foreground">{wells.error ? "Could not load the wells." : "Loading..."}</div>}
          {report && wells.data && <Report report={report} wells={wells.data} preselected={tab === "Lift Reports" && report.name === payload.ReportName ? preselectWell : null} />}
        </div>
      </div>
    </div>
  );
}

function Report({ report, wells, preselected }: { report: ReportRef; wells: WellsData; preselected: { name: string; displayName: string } | null }) {
  if (report.key === "AnalyticsReport") return <AnalyticsReport data={wells} />;
  if (report.key === "OptimizationReport") return <OptimizationReport key={preselected?.name ?? ""} data={wells} preselected={preselected} />;
  const vfm = VFM_KIND[report.key];
  return vfm ? <VfmReport key={vfm} kind={vfm} wells={wells.wells} /> : null;
}
