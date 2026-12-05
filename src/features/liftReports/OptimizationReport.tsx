import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiPost } from "@/lib/api";
import { cn } from "@ds/utils/cn";
import { AlertDialog } from "@ds/components/dialogs";
import { EnsoArrayPlot } from "@/enso/charts/EnsoArrayPlot";
import { EnsoView, WellScope } from "@/enso/context";
import { VectorIcon } from "@/shell/frameContext";
import { Busy, PdfFiles } from "./GeneratedFiles";
import { useReportJob } from "./jobs";
import { DateField, GroupBox, RadButton, WellsFilter } from "./WellsFilter";
import {
  fmt,
  flag,
  GAS_LOCK_ROWS,
  INFLOW_ROWS,
  isWellFilterSet,
  proposalDateText,
  proposalWells,
  PUMP_ROWS,
  type AreaRef,
  type ProposalRow,
  type ProposalValues,
  type ReportJob,
  type WellRef,
  type WellsData,
} from "./model";
import { Trans, useTranslation } from "react-i18next";
import { tx } from "@/lib/i18n";

const TITLE = "n.Lift Optimization Proposal";

/**
 * The proposal's unbound inputs, in XAML order: Section A "Reduce Production" and "Other", Section B "Other" (check box +
 * text each), then Section D's Proposer / Reviewed By / Approved By. WPF's export captures the on-screen view, so what
 * the user typed goes into the PDF; the gateway fills them into its off-screen view the same way.
 */
export type ProposalInputs = { checks: [boolean, boolean, boolean]; texts: [string, string, string]; approvals: [string, string, string] };
const emptyInputs = (): ProposalInputs => ({ checks: [false, false, false], texts: ["", "", ""], approvals: ["", "", ""] });

/**
 * Nybl.Module.Lift.Reports.UI.OptimizationReportView: pick wells (or an area), a proposal date and a logo,
 * "Generate" shows the n.Lift Optimization Proposal of each well; "Export" has the gateway lay the same proposal
 * out with the module's own view and write one PDF per well (OptimizationReportView.ExportSectionsToPdf).
 */
export function OptimizationReport({ data, preselected }: { data: WellsData; preselected?: WellRef | null }) {
  const { t: tr } = useTranslation();
  const [area, setArea] = useState<AreaRef | null>(null);
  const [picked, setPicked] = useState<WellRef[]>(() => (preselected ? [preselected] : []));
  const [proposalDate, setProposalDate] = useState(() => new Date());
  const [logo, setLogo] = useState<{ name: string; data: string } | null>(null);
  // OptimizationReportViewViewModel(preselectedWell) generates at once.
  const [shown, setShown] = useState<{ wells: WellRef[]; date: Date } | null>(() => (preselected ? { wells: [preselected], date: new Date() } : null));
  const [generating, setGenerating] = useState(false);
  const [exportJob, setExportJob] = useState<ReportJob | null>(null);
  const job = useReportJob(exportJob);
  const [alert, setAlert] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const [inputs, setInputs] = useState<Record<string, ProposalInputs>>({});

  useEffect(() => {
    if (job?.status === "error") setAlert(job.message ?? "Error exporting document");
  }, [job?.status, job?.message]);

  const generate = async () => {
    setGenerating(true);
    // GenerateReport: "await Task.Delay(2000) — allow time for the UI to update".
    await new Promise((r) => setTimeout(r, 300));
    setShown({ wells: proposalWells(area, picked), date: proposalDate });
    setGenerating(false);
  };

  const browse = (f: File | undefined) => {
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => setLogo({ name: f.name, data: String(reader.result) });
    reader.readAsDataURL(f);
  };

  const exportPdf = async () => {
    if (!shown) return;
    try {
      const started = (await apiPost("/api/lift-reports/optimization/export", {
        wells: shown.wells.map((w) => w.name),
        proposalDate: shown.date.toISOString(),
        logo: logo?.data ?? null,
        inputs: Object.fromEntries(shown.wells.map((w) => [w.name, inputs[w.name] ?? emptyInputs()])),
      })) as ReportJob;
      setExportJob(started);
    } catch (e) {
      setAlert(e instanceof Error ? e.message : "Error exporting document");
    }
  };

  const exporting = job?.status === "running";
  return (
    <div className="relative grid h-full min-h-0 grid-cols-2 grid-rows-[auto_1fr] gap-x-1 p-[5px] text-[12px] text-foreground" data-testid="optimization-report">
      <GroupBox header={tr("LiftReports_SelectWells")}>
        <WellsFilter areas={data.areas} wells={data.wells} area={area} onAreaChange={setArea} picked={picked} onPickedChange={setPicked} />
      </GroupBox>
      <div className="mx-[5px] mt-[5px] grid grid-cols-[auto_1fr] items-center gap-x-1">
        <span className="mx-[5px] mt-2.5">{tr("LiftReports_ProposalDate")}</span>
        <DateField label={tr("LiftReports_ProposalDate")} dateOnly value={proposalDate} onChange={setProposalDate} className="mx-[5px] mt-2.5" />
        <RadButton title={tr("LiftReports_Browse")} className="m-[5px] flex items-center px-2.5 py-[5px]" onClick={() => file.current?.click()}>
          <span className="mr-[5px] text-foreground">{tr("LiftReports_BrowseLogo")}</span>
          <VectorIcon name="BrowseFileIcon" size={18} />
        </RadButton>
        <input aria-label={tr("LiftReports_Logo")} readOnly className="ds-input h-7 text-xs m-[5px]" value={logo?.name ?? "default-logo.png"} />
        <input ref={file} type="file" accept=".png,image/png" className="hidden" data-testid="logo-file" onChange={(e) => browse(e.target.files?.[0])} />
        <RadButton className="col-span-2 my-[5px]" disabled={!isWellFilterSet(area, picked)} onClick={generate}>
          {tr("LiftReports_Generate")}
        </RadButton>
        <RadButton className="col-span-2 my-[5px]" disabled={!shown || exporting} onClick={exportPdf}>
          {tr("Common_Export")}
        </RadButton>
      </div>
      {shown && (
        <div className="col-span-2 m-[5px] flex min-h-0 flex-col">
          <div className="text-center text-[16px] font-bold">{TITLE}</div>
          <div className="min-h-0 flex-1 overflow-auto" data-testid="optimization-proposals">
            {shown.wells.map((w) => (
              <ProposalDetail
                key={`${w.name}-${shown.date.getTime()}`}
                well={w}
                date={shown.date}
                inputs={inputs[w.name] ?? emptyInputs()}
                onInputs={(next) => setInputs((all) => ({ ...all, [w.name]: next }))}
              />
            ))}
          </div>
        </div>
      )}
      {job?.status === "done" && (
        <div className="absolute inset-4 z-30 shadow-lg">
          <PdfFiles job={job} zipName="n.Lift Optimization Proposal.zip" onClose={() => setExportJob(null)} />
        </div>
      )}
      {(generating || exporting) && <Busy />}
      <AlertDialog message={alert} onClose={() => setAlert(null)} />
    </div>
  );
}

/** OptimizationReportDetailView: one well's proposal (es1 … es12). */
function ProposalDetail({ well, date, inputs, onInputs }: { well: WellRef; date: Date; inputs: ProposalInputs; onInputs: (i: ProposalInputs) => void }) {
  const { t: tr } = useTranslation();
  const check = (i: 0 | 1 | 2) => ({ checked: inputs.checks[i], text: inputs.texts[i], onChange: (checked: boolean, text: string) => onInputs({ ...inputs, checks: inputs.checks.map((c, k) => (k === i ? checked : c)) as ProposalInputs["checks"], texts: inputs.texts.map((t, k) => (k === i ? text : t)) as ProposalInputs["texts"] }) });
  const approval = (i: 0 | 1 | 2) => ({ value: inputs.approvals[i], onChange: (value: string) => onInputs({ ...inputs, approvals: inputs.approvals.map((a, k) => (k === i ? value : a)) as ProposalInputs["approvals"] }) });
  const { data: v } = useQuery<ProposalValues>({
    queryKey: ["lift-reports", "optimization", well.name],
    queryFn: () => apiPost("/api/lift-reports/optimization/detail", { well: well.name, proposalDate: date.toISOString() }),
  });
  const chokeEnabled = flag(v, "isChokeEnabled");
  const viewChoke = flag(v, "viewChokeSection");
  const hasVfd = flag(v, "hasVfdOpportunity");
  const cols = { choke: viewChoke, vfd: hasVfd };
  // UpdateConfiguration (all three charts): without choke optimization the choke point annotation is dropped.
  const drop = v && !chokeEnabled ? "choke" : undefined;

  return (
    <div className="mx-auto max-w-[793.7px] p-[5px]" data-testid={`proposal-${well.name}`}>
      {/* es1: well + proposal date */}
      <div className="flex justify-between bg-border">
        <div className="my-[5px] flex items-center">
          <span className="mx-[5px] my-2.5 font-semibold">{tr("LiftReports_Well")} </span>
          <span className="mx-[5px] my-2.5 w-[250px]">{well.displayName}</span>
        </div>
        <div className="my-[5px] flex items-center">
          <span className="m-[5px] font-semibold">{tr("LiftReports_ProposalDate2")} </span>
          <span className="m-[5px]">{proposalDateText(date)}</span>
        </div>
      </div>

      {/* es2: Section A */}
      <div className="my-[5px]">
        <div className="font-extrabold">{tr("LiftReports_SectionAObjectivesJustificationCheckAllThat")}</div>
        <Check checked={flag(v, "increaseProduction")} label={tr("LiftReports_IncreaseProduction")} />
        <Check checked={flag(v, "adjustRates")} label={tr("LiftReports_AdjustRatesToPumpOperatingRanges")} />
        <Check checked={flag(v, "increaseProductionOverEfficiency")} label={tr("LiftReports_IncreaseEfficiencyRunlife")} />
        <CheckWithText label={tr("LiftReports_ReduceProductionSpecifyReasons")} {...check(0)} />
        <CheckWithText label={tr("LiftReports_Other")} {...check(1)} />
      </div>

      {/* es3: Section B */}
      <div>
        <div className="font-extrabold">{tr("LiftReports_SectionBOptimization")}</div>
        <div className="m-[5px] font-medium">{tr("LiftReports_SelectTheApplicableScenario")}</div>
        <div className="m-[5px] flex">
          <Check checked={v?.optimizePumpForMaxProduction === 0} label={tr("LiftReports_IncreasedRunlife")} />
          <div className="ml-10">
            <Check checked={v?.optimizePumpForMaxProduction === 1} label={tr("LiftReports_IncreasedProduction")} />
          </div>
        </div>
        <CheckWithText label={tr("LiftReports_Other")} {...check(2)} />
      </div>

      {/* es4: Action Plan */}
      {(flag(v, "hasChokeOpportunity") || hasVfd) && (
        <div className="m-2.5">
          <div className="font-extrabold">{tr("LiftReports_ActionPlan")}</div>
          {viewChoke && (
            <div className="mt-2.5">
              <div className="font-bold">{tr("LiftReports_ForChokeOptimization")}</div>
              <div>{tr("LiftReports_GraduallyOpenSCVInSmallIncrements")}</div>
              <div>
                <Trans i18nKey="LiftReports_ReachPumpIntakePressure" values={{ value: fmt(v, "chokeOptimizedPip", "#,##0") }} components={{ b: <b className="text-info" /> }} />
              </div>
              <div>{tr("LiftReports_StabilizeFlowTestAfterAtLeast")}</div>
            </div>
          )}
          {hasVfd && (
            <div className="mt-2.5">
              <div className="font-bold">{tr("LiftReports_ForVFD")}</div>
              <div>{tr("LiftReports_GraduallyIncreaseOperatingFrequencyInSmall")}</div>
              <div>
                <Trans i18nKey="LiftReports_ReachOperatingFrequency" values={{ value: fmt(v, "optimizedFrequency", "#,##0") }} components={{ b: <b className="text-success" /> }} />
              </div>
              <div>{tr("LiftReports_StabilizeFlowTestAfter24Hours")}</div>
            </div>
          )}
        </div>
      )}

      <EnsoView type="Enso.Sole.Lift.Overview.UI.Prediction.EspPredictionView">
        <WellScope well={well.name}>
          <div className="my-[5px]">
            {/* es5 */}
            <div className="mx-[5px] mb-[15px] mt-[5px] grid min-h-[80px] grid-cols-2 content-start">
              <Cell className="font-semibold">{tr("LiftReports_LatestWellTestDate")}</Cell>
              <Cell className="text-center">{v?.latestWellTestDate ?? ""}</Cell>
            </div>
            {/* es6: IPR curve */}
            <div className="mx-[5px] mb-[15px] mt-[5px] flex h-[500px] flex-col">
              <div className="mx-0.5 mb-0.5 mt-2.5 text-center text-[12px] font-semibold text-foreground">{tr("Common_IPRCURVE")}</div>
              <div className="mx-2.5 mb-20 min-h-0 flex-1 bg-card">
                <EnsoArrayPlot name="IPRChart1" seriesColors="danger" height="100%" dropPointAnnotationNamed={drop} />
              </div>
            </div>
            {/* es7: Inflow Analysis */}
            <Table header={tr("LiftReports_InflowAnalysis")} headerCenter cols={cols} minHeight={280} values={v}>
              <SingleRow label={tr("LiftReports_StaticPressure")} value={fmt(v, "staticPressure", "#,##0")} />
              <SingleRow label={tr("LiftReports_QoMax")} value={fmt(v, "maximumOilRate", "#,##0")} />
              {INFLOW_ROWS.map((r) => (
                <Row key={r.label} row={r} values={v} cols={cols} chokeEnabled={chokeEnabled} />
              ))}
            </Table>
            {/* es8: Pump Analysis */}
            <Table header={tr("LiftReports_PumpAnalysis")} cols={cols} minHeight={280} values={v}>
              {PUMP_ROWS.map((r) => (
                <Row key={r.label} row={r} values={v} cols={cols} chokeEnabled={chokeEnabled} />
              ))}
            </Table>
            {/* es9: Gas-lock Analysis */}
            <Table header={tr("LiftReports_GasLockAnalysis")} cols={cols} minHeight={220} values={v}>
              <SingleRow label={tr("LiftReports_ProducedGLRScfStbd")} value={fmt(v, "gasLiquidRatio", "#,##0")} />
              {GAS_LOCK_ROWS.map((r) => (
                <Row key={r.label} row={r} values={v} cols={cols} chokeEnabled={chokeEnabled} />
              ))}
            </Table>
            {/* es10: choke optimization pump curve */}
            {viewChoke && (
              <div className="m-[5px] flex h-[500px] flex-col">
                <div className="m-0.5 text-center text-[12px] font-semibold text-foreground">{tr("LiftReports_CHOKEOPTIMIZATIONPUMPCURVE")}</div>
                <div className="min-h-0 flex-1 bg-card">
                  <EnsoArrayPlot name="ChokeOptimization1" title={tr("Common_CHOKEOPTIMIZATION")} height="100%" dropPointAnnotationNamed={drop} />
                </div>
              </div>
            )}
          </div>
          {/* es11: Section C */}
          {hasVfd && (
            <div className="flex h-[500px] flex-col">
              <div className="m-0.5 text-center text-[12px] font-semibold text-foreground">{tr("LiftReports_VFDOPTIMIZATIONPUMPCURVE")}</div>
              <div className="mx-2.5 mb-10 mt-[5px] min-h-0 flex-1 bg-card">
                <EnsoArrayPlot name="PumpCurvePlot1" seriesColors="chart-2, danger, success" height="100%" dropPointAnnotationNamed={drop} />
              </div>
            </div>
          )}
        </WellScope>
      </EnsoView>

      {/* es12: Section D */}
      <div className="m-[5px]">
        <div className="font-extrabold">{tr("LiftReports_SectionDApprovals")}</div>
        <div className="grid grid-cols-2">
          <Approval label={tr("LiftReports_Proposer")} width={350} {...approval(0)} />
          <Approval label={tr("LiftReports_ReviewedBy")} width={350} {...approval(1)} />
        </div>
        <div className="my-[30px] flex justify-center">
          <Approval label={tr("LiftReports_ApprovedBy")} width={400} {...approval(2)} />
        </div>
      </div>
    </div>
  );
}

function Check({ checked, label }: { checked: boolean; label: string }) {
  return (
    <label className="m-[5px] flex items-center">
      <input type="checkbox" className="accent-primary m-[5px]" checked={checked} readOnly />
      {label}
    </label>
  );
}

/** A free check box + text the user may fill before exporting (unbound in the XAML). */
function CheckWithText({ label, checked, text, onChange }: { label: string; checked: boolean; text: string; onChange: (checked: boolean, text: string) => void }) {
  return (
    <div className="m-[5px] grid grid-cols-[auto_auto_1fr] items-start">
      <input type="checkbox" className="accent-primary m-[5px] mt-[7px]" aria-label={label.trim()} checked={checked} onChange={(e) => onChange(e.target.checked, text)} />
      <span className="pt-[5px]">{label}</span>
      <textarea aria-label={label.trim()} rows={1} className="ds-input min-h-[64px] py-1.5 m-[5px] resize-y" value={text} onChange={(e) => onChange(checked, e.target.value)} />
    </div>
  );
}

function Approval({ label, width, value, onChange }: { label: string; width: number; value: string; onChange: (v: string) => void }) {
  return (
    <label className="m-[5px] flex items-center">
      <span className="font-semibold">{label}</span>
      <input aria-label={label.trim()} className="ds-input h-7 text-xs" style={{ width }} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function Cell({ children, className }: { children?: React.ReactNode; className?: string }) {
  return <div className={cn("border border-foreground p-[5px]", className)}>{children}</div>;
}

type Cols = { choke: boolean; vfd: boolean };

/**
 * The value columns: Current | Choke Optimized | VFD Optimized — the choke column has width 0 without a choke
 * section (ChokeCollapsibleColumnStyle), the VFD one without a VFD opportunity (VFDCollapsibleColumnStyle).
 */
function ValueCells({ cols, cells }: { cols: Cols; cells: [React.ReactNode, React.ReactNode, React.ReactNode] }) {
  const shown = [cells[0], cols.choke ? cells[1] : undefined, cols.vfd ? cells[2] : undefined].filter((c) => c !== undefined);
  return (
    <div className="grid" style={{ gridTemplateColumns: `repeat(${shown.length}, minmax(0, 1fr))` }}>
      {shown}
    </div>
  );
}

function Table({ header, headerCenter, cols, minHeight, children }: { header: string; headerCenter?: boolean; cols: Cols; minHeight: number; values?: ProposalValues; children: React.ReactNode }) {
  const { t: tr } = useTranslation();
  return (
    <div className="mx-[5px] mb-[15px] mt-[5px] grid grid-cols-2 content-start" style={{ minHeight }}>
      <Cell className={cn("font-bold", headerCenter && "text-center")}>{header}</Cell>
      <ValueCells
        cols={cols}
        cells={[
          <Cell key="c" className="font-semibold">{tr("Common_Current")}</Cell>,
          <Cell key="k" className="font-semibold">{tr("LiftReports_ChokeOptimized")}</Cell>,
          <Cell key="v" className="font-semibold">{tr("LiftReports_VFDOptimized")}</Cell>,
        ]}
      />
      {children}
    </div>
  );
}

function SingleRow({ label, value }: { label: string; value: string }) {
  return (
    <>
      <Cell className="text-right font-semibold">{label}</Cell>
      <Cell className="text-center">{value}</Cell>
    </>
  );
}

function Row({ row, values, cols, chokeEnabled }: { row: ProposalRow; values?: ProposalValues; cols: Cols; chokeEnabled: boolean }) {
  const cell = (spec: [string, string] | undefined) => (spec ? fmt(values, spec[0], spec[1]) : "");
  return (
    <>
      <Cell className="text-right font-semibold">{tx(row.label)}</Cell>
      <ValueCells
        cols={cols}
        cells={[
          <Cell key="c">{cell(row.current)}</Cell>,
          // Qliquids' choke cell: Visibility bound to IsChokeEnabled (collapsed = no border, an empty slot).
          row.chokeNeedsEnabled && !chokeEnabled ? <div key="k" /> : <Cell key="k">{cell(row.choke)}</Cell>,
          <Cell key="v">{cell(row.vfd)}</Cell>,
        ]}
      />
    </>
  );
}
