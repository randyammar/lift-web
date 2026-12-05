import { tokenColor } from "@ds/theme/tokens";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet, apiPost } from "@/lib/api";
import { EnsoView, WellScope } from "@/enso/context";
import { EnsoLabel } from "@/enso/EnsoLabel";
import { EnsoArrayPlot } from "@/enso/charts/EnsoArrayPlot";
import { EnsoArrayDataGrid } from "@/enso/EnsoArrayDataGrid";
import { EnsoSetpointLabel } from "@/enso/EnsoSetpointLabel";
import { ToggleSwitchSetpoint } from "@/enso/ToggleSwitchSetpoint";
import { useMappings, useTagDescriptions, useTagValues } from "@/enso/hooks";
import { toNumber } from "@/enso/charts/chartKit";
import { ErrorOverlayScreen } from "@/components/enso/ErrorOverlayScreen";
import { ConfirmWriteDialog, type PendingWrite } from "@/components/enso/ConfirmWriteDialog";
import { useViewMenuItems, useViewTitle, type FrameMenuItem } from "@/shell/frameContext";
import { useShellNavigation } from "@/shell/navigation";
import { MODULES } from "@/shell/modules";
import { useWindowActions } from "@/shell/windows";
import { AssetTypes, useSelectedWellOfType } from "../common/assets";
import { EspDiagram } from "../overview/prediction/shared";
import { ExpandableCard } from "@ds/components/expandable-card";
import { SingleSelect } from "@ds/components/single-select";
import { SimpleTable } from "@ds/components/simple-table";
import { StatusMessageView, statusWindowTitle, type StatusMessageKind } from "../overview/prediction/StatusMessageView";
import { reportImages } from "../reports/chartCapture";
import { availableConstraints, CHOKE_CONSTRAINTS, EXPECTED_UNITS, selfCheckCodes, selfCheckErrors, selfCheckState, UNIT_VARIABLES, VFD_CONSTRAINTS } from "./selfCheck";
import { SelfCheckErrorsView } from "./SelfCheckErrorsView";
import { useTranslation } from "react-i18next";
import { useTx } from "@/lib/useTx";
import { lk } from "@/lib/languages";
import { ThemedIcon } from "@/components/enso/ThemedIcon";

const VIEW = "Enso.Sole.Lift.ESP.Optimization.UI.OptimizationView";
const ESP = [AssetTypes.ESP_WELL];
/** OptimizationViewModel.OptimizationModuleGuid: the optimization server module whose mappings name the points. */
const OPTIMIZATION_SERVER_GUID = "b4e3c24d-1f93-40b2-8d3d-efbd17257395";
const CHART_BG = tokenColor("muted", 0.35); // chart panels (WPF #DD333333)

/** OptimizationViewModel.Title (note the two spaces before "|" when there is no display name). */
export function espOptimizationTitle(wellName: string, displayName: string) {
  if (displayName.trim() && displayName !== wellName) return `${displayName}   |   ${wellName}   |   ESP Well Optimization`;
  if (wellName.trim()) return `${wellName}  |   ESP Well Optimization`;
  return "ESP Well Optimization";
}

type Info = { chokeEnabled: boolean; vfdEnabled: boolean; maximumFrequencyUnit: string | null };

function Header({ children, size = 14, className }: { children: ReactNode; size?: number; className?: string }) {
  return (
    <div className={`border-b border-border py-1 font-semibold text-foreground ${className ?? ""}`} style={{ fontSize: size }}>
      {children}
    </div>
  );
}

/**
 * A table of label rows with value controls per column (null = empty cell, "unit:" prefix = unit-only label), on the
 * shared SimpleTable. `cols` gives the columns' proportions ("4fr 1fr …"); hidden columns (CHOKE when choke
 * optimization is off) are left out entirely, and the others share the width.
 */
function Table({ cols, header, rows, hidden }: { cols: string; header: (string | null)[]; rows: [string, ...(string | null)[]][]; hidden?: Set<number> }) {
  const tx = useTx();
  const weights = cols.split(/\s+/).map((w) => Number.parseFloat(w) || 1);
  return (
    <SimpleTable
      className="text-[13px]"
      columns={header.map((h, i) => ({
        header: h ? tx(h) : "",
        weight: weights[i],
        hidden: hidden?.has(i),
        // The CHOKE column title carries WPF's "INCREASE EFFICIENCY" tooltip.
        title: h === lk("EspOptimization_CHOKE") ? tx(lk("EspOptimization_INCREASEEFFICIENCY")) : undefined,
        headerClassName: i === 0 ? "text-[14px]" : undefined,
      }))}
      rows={rows.map(([label, ...cells], r) => ({
        key: `${r}-${label}`,
        cells: [
          label ? tx(label) : "",
          ...cells.map((c, i) => (c ? c.startsWith("unit:") ? <EnsoLabel key={i} name={c.slice(5)} showValue={false} /> : <EnsoLabel key={i} name={c} showUnit={false} /> : null)),
        ],
      }))}
    />
  );
}

/**
 * Enso.Sole.Lift.ESP.Optimization.UI.OptimizationView ("ESP Well Optimization"): IPR, intake GVF, VLP and pump
 * curves (one maximised with its parameters), the information panel (constraints, maximum frequency,
 * self-check), the current / choke / VFD parameters, the CONTROL box (pump on / off toggle and motor frequency
 * setpoint, written through the gateway after a confirmation) and the ESP diagram below it. Constraint and maximum-frequency
 * changes are written only after an explicit confirmation (WPF writes the frequency on every keystroke and
 * re-writes the constraint whenever its list refreshes).
 */
export default function OptimizationView() {
  const tx = useTx();
  const { t: tr } = useTranslation();
  const well = useSelectedWellOfType(ESP);
  const wellName = well?.name ?? "";
  const nav = useShellNavigation();
  const windows = useWindowActions();
  useViewTitle(espOptimizationTitle(wellName, well?.displayName ?? ""));

  const { data: info } = useQuery<Info>({ queryKey: ["esp-optimization", wellName], queryFn: () => apiGet(`/api/esp-optimization/${encodeURIComponent(wellName)}/info`), enabled: !!wellName });
  const { data: serverMappings } = useMappings(OPTIMIZATION_SERVER_GUID);

  const p = (point: string) => (wellName ? `${wellName}.${point}` : null);
  const constraintPoints = [...CHOKE_CONSTRAINTS, ...VFD_CONSTRAINTS].flatMap(([, a, b]) => [a, b]);
  const suffixOf = (variable: string) => {
    const tag = serverMappings?.find((m) => m.variableName?.trim().toLowerCase() === variable.toLowerCase())?.tagName?.trim();
    const i = tag ? tag.indexOf(".") : -1;
    return tag && i >= 0 && i < tag.length - 1 ? tag.slice(i + 1) : variable;
  };
  const unitTags = UNIT_VARIABLES.map((v) => p(suffixOf(v)));
  const tags = [
    p("OptimizationSelfCheckResult"),
    p("MaximumFrequency"),
    p("ChokeOptimizationMaxProductionUserSelectedConstraint"),
    p("VfdOptimizationUserSelectedConstraint"),
    p("EnableChokeOptimization"),
    ...constraintPoints.map(p),
  ];
  const values = useTagValues(tags);
  const { data: desc } = useTagDescriptions([p("OptimizationSelfCheckResult"), ...unitTags]);
  const v = (point: string) => (wellName ? values[`${wellName}.${point}`] : undefined);

  const chokeFlag = toNumber(v("EnableChokeOptimization")?.v);
  const hideChoke = chokeFlag === 0; // IsChokeColumnVisible
  const selfCheckTag = p("OptimizationSelfCheckResult");
  const hasSelfCheck = !!selfCheckTag && !!desc[selfCheckTag];
  const rawSelfCheck = typeof v("OptimizationSelfCheckResult")?.v === "string" ? (v("OptimizationSelfCheckResult")!.v as string) : v("OptimizationSelfCheckResult")?.v != null ? String(v("OptimizationSelfCheckResult")!.v) : "";
  const state = selfCheckState(hasSelfCheck ? selfCheckCodes(rawSelfCheck).length : 0);
  const unitOf = (variable: string) => {
    const t = p(suffixOf(variable));
    const ut = t ? desc[t]?.unitType : null;
    return ut ? (EXPECTED_UNITS[ut] ?? null) : null;
  };

  const valueOf = (point: string) => {
    const pt = v(point);
    if (!pt) return null;
    const n = typeof pt.v === "string" ? Number.parseFloat(pt.v) : toNumber(pt.v);
    return n !== null && Number.isFinite(n) ? n : null;
  };
  const chokeOptions = availableConstraints(CHOKE_CONSTRAINTS, valueOf);
  const vfdOptions = availableConstraints(VFD_CONSTRAINTS, valueOf);
  const asSelection = (raw: unknown, options: string[]) => {
    const s = raw === null || raw === undefined ? "" : String(raw);
    const sel = s === "" ? "None" : s;
    return options.includes(sel) ? sel : "None";
  };
  const chokeSelected = asSelection(v("ChokeOptimizationMaxProductionUserSelectedConstraint")?.v, chokeOptions);
  const vfdSelected = asSelection(v("VfdOptimizationUserSelectedConstraint")?.v, vfdOptions);

  const serverFrequency = v("MaximumFrequency")?.v;
  const [frequency, setFrequency] = useState("");
  useEffect(() => setFrequency(serverFrequency === undefined || serverFrequency === null ? "" : String(serverFrequency)), [serverFrequency, wellName]);
  const [pending, setPending] = useState<PendingWrite | null>(null);

  const confirmConstraint = (kind: "choke" | "vfd", from: string, to: string) =>
    setPending({
      title: kind === "choke" ? "Change choke constraint" : "Change VFD constraint",
      target: `${wellName} ${kind === "choke" ? "choke" : "VFD"} optimization constraint`,
      from,
      to,
      run: async () => {
        await apiPost("/api/esp-optimization/constraint", { well: wellName, kind, selection: to });
      },
    });
  const confirmFrequency = () => {
    const from = serverFrequency === undefined || serverFrequency === null ? "" : String(serverFrequency);
    if (frequency.trim() === from.trim()) return;
    setPending({
      title: tr("EspOptimization_ChangeMaximumFrequency"),
      target: `${wellName} maximum frequency`,
      from,
      to: frequency.trim(),
      run: async () => {
        await apiPost("/api/esp-optimization/max-frequency", { well: wellName, value: frequency.trim() });
      },
    });
  };

  const openStatus = (kind: StatusMessageKind) =>
    wellName && windows.open(statusWindowTitle(wellName, kind), () => <StatusMessageView well={wellName} kind={kind} />, { width: 800, height: 500 });
  const menu: FrameMenuItem[] = useMemo(
    () => [
      {
        icon: "DocumentIcon",
        toolTip: "Generate Report",
        // GenerateAndViewReportCommandExecute: the chart bitmaps are commented out in WPF, so none are sent.
        onClick: () => {
          if (!wellName) return;
          reportImages.set("esp-optimization", wellName, []);
          nav.loadModuleView(MODULES.ESP_OPTIMIZATION, 1, { Well: wellName });
        },
      },
      { icon: "", image: "/lift/icons/monitoring.png", toolTip: "View Status", onClick: () => openStatus("monitoring") },
      { icon: "", image: "/lift/icons/optimization.png", toolTip: "View Status", onClick: () => openStatus("optimization") },
      {
        icon: "",
        image: "/lift/icons/documents.png",
        toolTip: "Optimization Report",
        onClick: () => nav.loadModuleView(MODULES.LIFT_REPORTS, 0, { IsParameterizedConstructorNeeded: "true", ReportName: "Optimization Report", WellName: wellName }),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [wellName],
  );
  useViewMenuItems(menu);

  // ChartVisibility [true, true, true, false]: the pump curve starts maximised.
  const [maximized, setMaximized] = useState(3);
  const charts: { name: string; title: string; colors?: string; spline?: boolean; vertical?: boolean }[] = [
    { name: "IPRChart1", title: tr("Common_IPRCURVE"), colors: "danger" },
    { name: "IntakeGVFvsPressureChart1", title: tr("EspOptimization_INTAKEGVFVSPRESSURECURVE"), colors: "chart-2" },
    { name: "VLPChart1", title: tr("EspOptimization_VLPCHART"), spline: false, vertical: true },
    { name: "PumpCurvePlot1", title: tr("EspOptimization_PUMPCURVE"), colors: "chart-2, danger, success" },
  ];
  const maxCharts = ["IPRChart2", "IntakeGVFvsPressureChart2", "VLPChart2", "PumpCurvePlot2"];
  const chokeHidden = new Set(hideChoke ? [2] : []);

  const viewSelfCheck = () =>
    windows.open(`${wellName} | Optimization Self-Check Errors`, () => <SelfCheckErrorsView well={wellName} rows={selfCheckErrors(rawSelfCheck, unitOf)} summary={state.summaryText} passed={state.passed} />, { width: 800, height: 500 });

  return (
    <EnsoView type={VIEW}>
      <WellScope well={wellName || null}>
        {/* Minimum sizes: a smaller window scrolls the view (ViewFrame) rather than squeezing the panels. */}
        <div className="relative grid h-full min-h-[900px] grid-cols-[minmax(700px,2.5fr)_minmax(340px,1fr)_auto] gap-2.5 p-2.5 text-foreground" data-testid="esp-optimization">
          {/* Charts: the restored column and the maximised chart with its details */}
          <div className="grid min-h-0 grid-cols-[1fr_1.5fr] gap-2.5">
            {/* The maximised chart is display:none and takes no row, so the other three share three equal rows in their order. */}
            <div className="grid min-h-0 gap-2.5" style={{ gridTemplateRows: `repeat(${charts.length - 1}, minmax(0, 1fr))` }}>
              {charts.map((c, i) => (
                <ExpandableCard key={c.name} title={c.title} testId={`card-${c.name}`} className={`flex min-h-0 flex-col ${i === maximized ? "hidden" : ""}`}>
                  {/* pr-9: room for the card's expand icon (24 px, centred on this 32 px row) beside the maximise button. */}
                  <div className="flex h-8 shrink-0 items-center gap-2 pl-2.5 pr-9">
                    <span className="flex-1 truncate text-[12px] font-semibold">{c.title}</span>
                    <button className="flex items-center opacity-80 hover:opacity-100 hover:drop-shadow" title={tr("Common_Maximize")} onClick={() => setMaximized(i)}>
                      <ThemedIcon src="/lift/overview/maximize.png" size={15} />
                    </button>
                  </div>
                  <div className="min-h-0 flex-1" style={{ background: CHART_BG }}>
                    {i !== maximized && <EnsoArrayPlot name={c.name} title={c.title} isSplineEnabled={c.spline !== false} seriesColors={c.colors} vertical={c.vertical} height="100%" />}
                  </div>
                </ExpandableCard>
              ))}
            </div>
            <ExpandableCard title={charts[maximized].title} testId="card-maximized" className="grid min-h-0 grid-rows-2">
              <div className="flex min-h-0 flex-col">
                <span className="flex h-8 shrink-0 items-center px-2.5 text-[12px] font-semibold">{charts[maximized].title}</span>
                <div className="min-h-0 flex-1" style={{ background: CHART_BG }}>
                  <EnsoArrayPlot
                    key={maximized}
                    name={maxCharts[maximized]}
                    title={charts[maximized].title}
                    isSplineEnabled={charts[maximized].spline !== false}
                    seriesColors={charts[maximized].colors}
                    vertical={charts[maximized].vertical}
                    height="100%"
                  />
                </div>
              </div>
              <div className="min-h-0 overflow-auto">
                {maximized === 0 && (
                  <div className="m-[15px]">
                    <div className="grid grid-cols-[4fr_1fr_1fr_1fr] items-center">
                      {(
                        [
                          [lk("EspOptimization_InflowModel"), "InflowModel", false],
                          [lk("EspOptimization_GasLiquidRatio"), "GasLiquidRatio", true],
                          [lk("EspOptimization_StaticReservoirPressure"), "StaticReservoirPressure", true],
                          [lk("EspOptimization_BubblePoint"), "BubblePoint", true],
                        ] as const
                      ).map(([label, name, unit]) => (
                        <div key={name} className="contents">
                          <span className="py-px">{tx(label)}</span>
                          <span />
                          <span className="col-span-2">
                            <EnsoLabel name={name} showUnit={unit} />
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="mt-2.5">
                      <Table
                        cols="4fr 1fr 1fr 1fr"
                        header={[lk("EspOptimization_PARAMETERS"), lk("EspOptimization_CURRENT"), lk("EspOptimization_OPTIMIZED"), null]}
                        rows={[
                          [lk("EspOptimization_BottomholeFlowingPressure"), "CurrentWellFlowingPressure3", "OptimizedWellFlowingPressure3", "unit:CurrentWellFlowingPressureUnit3"],
                          [lk("EspOptimization_OilRate"), "CurrentOilRate", "OptimizedOilRate", "unit:CurrentOilRateUnit"],
                          [lk("EspOptimization_WaterRate"), "CurrentWaterRate", "OptimizedWaterRate", "unit:CurrentWaterRateUnit"],
                          [lk("EspOptimization_TotalLiquidsRate"), "CurrentTotalLiquidsRate", "OptimizedTotalLiquidsRate", "unit:CurrentTotalLiquidRateUnit"],
                        ]}
                      />
                    </div>
                  </div>
                )}
                {maximized === 1 && (
                  <div className="m-[5px] flex h-[calc(100%-10px)] flex-col border border-border bg-card/70 p-[5px]">
                    <div className="mb-2.5 grid grid-cols-[3fr_1fr] items-center">
                      <span className="col-span-2 border-b border-border py-1 text-[14px] font-semibold">{tr("EspOptimization_DesignPoint")}</span>
                      {(
                        [
                          [lk("EspOptimization_PumpIntakePressure"), "PumpIntakePressure"],
                          [lk("EspOptimization_GasSolubilityInOil"), "GasSolubilityInOil"],
                          [lk("EspOptimization_GasSolubilityInWater"), "GasSolubilityInWater"],
                          [lk("EspOptimization_GVF"), "GVF"],
                        ] as const
                      ).map(([label, name]) => (
                        <div key={name} className="contents">
                          <span className="py-px">{tx(label)}</span>
                          <EnsoLabel name={name} />
                        </div>
                      ))}
                    </div>
                    <EnsoArrayDataGrid name="ArrayDataGrid" className="min-h-[150px] flex-1" />
                  </div>
                )}
                {maximized === 2 && (
                  <div className="m-[15px]">
                    <Table
                      cols="3fr 1.5fr 1fr 1fr 1fr"
                      header={[lk("EspOptimization_PARAMETERS"), lk("EspOptimization_Depth"), lk("EspOptimization_CURRENT"), lk("EspOptimization_OPTIMIZED"), null]}
                      rows={[
                        [lk("EspOptimization_ReservoirPressure"), "ReservoirPressureDepth", "CurrentReservoirPressure", "OptimizedReservoirPressure", "unit:CurrentReservoirPressureUnit"],
                        [lk("EspOptimization_BottomholeFlowingPressure"), "WellFlowingPressureDepth", "CurrentWellFlowingPressure2", "OptimizedWellFlowingPressure2", "unit:CurrentWellFlowingPressureUnit2"],
                        [lk("EspOptimization_PumpIntakePressure"), "PumpIntakePressureDepth", "CurrentPumpIntakePressure2", "OptimizedPumpIntakePressure2", "unit:CurrentPumpIntakePressureUnit2"],
                        [lk("EspOptimization_PumpDischargePressure"), "PumpDischargePressureDepth", "CurrentPumpDischargePressure", "OptimizedPumpDichargePressure", "unit:CurrentPumpDischargePressureUnit"],
                        // Row 5 (Wellhead Pressure) only keeps its depth label in WPF.
                        ["", "WellheadPressureDepth", null, null, null],
                      ]}
                    />
                  </div>
                )}
                {maximized === 3 && (
                  <div className="m-[15px] mt-0">
                    <Table
                      cols="4fr 1fr 1fr 1fr 1fr"
                      header={[lk("EspOptimization_PARAMETERS"), lk("EspOptimization_CURRENT"), lk("EspOptimization_CHOKE"), lk("Common_VFD"), null]}
                      hidden={chokeHidden}
                      rows={[
                        [lk("EspOptimization_Frequency"), "CurrentFrequency2", "IncreaseEfficiencyFrequency2", "OptimizedFrequency2", "unit:CurrentFrequencyUnit2"],
                        [lk("EspOptimization_ProducedOil"), "CurrentProducedOil2", "IncreaseEfficiencyProducedOil2", "OptimizedProducedOil2", "unit:CurrentProducedOilUnit2"],
                        [lk("EspOptimization_ProducedWater"), "CurrentProducedWater2", "IncreaseEfficiencyProducedWater2", "OptimizedProducedWater2", "unit:CurrentProducedWaterUnit2"],
                        [lk("EspOptimization_ProducedLiquids"), "CurrentProducedLiquids", "IncreaseEfficiencyProducedLiquid2", "OptimizedProducedLiquids", "unit:CurrentProducedLiquidsUnit"],
                        [lk("EspOptimization_ProducedGas"), "CurrentProducedGas", "IncreaseEfficiencyProducedGas2", "OptimizedProducedGas", "unit:CurrentProducedGasUnit"],
                        [lk("EspOptimization_MinimumRate"), "CurrentMinimumRate", "TempCokeNameMinimumRate", "OptimizedMinimumRate", "unit:CurrentMinimumRateUnit"],
                        [lk("EspOptimization_BestEfficiencyPointRate"), "CurrentBestEfficiencyPointRate", "TempCokeNameBestEfficiencyPointRate", "OptimizedBestEfficiencyPointRate", "unit:CurrentBestEfficiencyPointRateUnit"],
                        [lk("EspOptimization_MaximumRate"), "CurrentMaximumRate", "TempCokeNameMaximumRate", "OptimizedMaximumRate", "unit:CurrentMaximumRateUnit"],
                        [lk("EspOptimization_PumpLift"), "CurrentPumpLift2", "IncreaseEfficiencyPumpLift2", "OptimizedPumpLift2", "unit:CurrentPumpLiftUnit2"],
                        [lk("EspOptimization_BarrelsPerHorsepower"), "BarrelsPerHorsepower", "IncreaseEfficiencyBarrelsPerHorsepower2", "OptimizedBarrelsPerHorsepower", "unit:BarrelsPerHorsepowerUnit"],
                        [lk("EspOptimization_FluidsVelocityAroundMotor"), "FluidsVelocityAroundMotor", "IncreaseEfficiencyFluidsVelocityAroundMotor2", "OptimizedFluidsVelocityAroundMotor", "unit:FluidsVelocityAroundMotorUnit"],
                        [lk("EspOptimization_MotorTemperature"), "MotorTemperature", "IncreaseEfficiencyMotorTemperature2", "OptimizedMotorTemperature", "unit:MotorTemperatureUnit"],
                      ]}
                    />
                  </div>
                )}
              </div>
            </ExpandableCard>
          </div>

          {/* Information + parameters */}
          <div className="grid min-h-0 grid-rows-2 gap-2.5">
            <ExpandableCard title={tr("EspOptimization_INFORMATION")} testId="card-information" className="min-h-0 overflow-auto">
              <div className="mx-2.5 mb-2.5 mt-[5px]" data-testid="optimization-information">
                <Header>{tr("EspOptimization_INFORMATION")}</Header>
                <div className="grid grid-cols-[2fr_0.75fr_0.75fr_0.75fr] items-center">
                  {(
                    [
                      [lk("Common_WellName"), "WellName", false],
                      [lk("EspOptimization_ProducingMethod"), "ProducingMethod", false],
                      [lk("EspOptimization_LatestTestDate"), "LatestTestDate", false],
                      [lk("EspOptimization_Opportunity"), "Opportunity", true],
                      [lk("EspOptimization_LatestOilRate"), "LatestOilRate", true],
                      [lk("EspOptimization_LatestWaterRate"), "LatestWaterRate", true],
                    ] as const
                  ).map(([label, name, unit]) => (
                    <div key={name} className="contents">
                      <span className="py-px">{tx(label)}</span>
                      <span />
                      <span className="col-span-2">
                        <EnsoLabel name={name} showUnit={unit} />
                      </span>
                    </div>
                  ))}
                  <span className="col-span-4 mb-[5px] mt-0.5 border-b border-border" />
                  {(
                    [
                      [lk("EspOptimization_Pump"), "Pump"],
                      [lk("EspOptimization_Protector"), "Protector"],
                      [lk("EspOptimization_Motor"), "Motor"],
                    ] as const
                  ).map(([label, name]) => (
                    <div key={name} className="contents">
                      <span className="py-px">{tx(label)}</span>
                      <span />
                      <span className="col-span-2">
                        <EnsoLabel name={name} showUnit={false} />
                      </span>
                    </div>
                  ))}
                  {(
                    [
                      [lk("EspOptimization_CasingSize"), "CasingSize1", "CasingSize2"],
                      [lk("EspOptimization_TubingSize"), "TubingSize1", "TubingSize2"],
                    ] as const
                  ).map(([label, a, b]) => (
                    <div key={label} className="contents">
                      <span className="py-px">{tx(label)}</span>
                      <span />
                      <span className="col-span-2 flex items-center">
                        <EnsoLabel name={a} />, <EnsoLabel name={b} />
                      </span>
                    </div>
                  ))}
                  <span className="py-px">{tr("EspOptimization_MaximumFrequency")}</span>
                  <span />
                  <span className="col-span-2 flex items-center">
                    <input
                      aria-label={tr("EspOptimization_MaximumFrequency")}
                      className="ds-input h-7 text-xs w-[100px]"
                      value={frequency}
                      onChange={(e) => setFrequency(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && confirmFrequency()}
                      onBlur={confirmFrequency}
                    />
                    <span className="m-[5px]">{info?.maximumFrequencyUnit ?? ""}</span>
                  </span>
                  <span className="py-px">{tr("Common_IsChokeOptimizationEnabled")}</span>
                  <span />
                  <span className="col-span-2">
                    <span className="inline-block h-4 w-4 rounded-full" data-testid="choke-enabled" style={{ background: chokeFlag === 0 ? tokenColor("danger") : chokeFlag === 1 ? tokenColor("success") : tokenColor("neutral") }} />
                  </span>
                  {hasSelfCheck && (
                    <>
                      <span className="py-px">{tr("EspOptimization_OptimizationSelfCheck")}</span>
                      <span />
                      <span className="col-span-2 flex items-center" data-testid="self-check">
                        <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full" style={{ background: state.passed ? tokenColor("success") : tokenColor("danger") }} />
                        {state.statusText}
                        <button className="ml-2.5 underline" onClick={viewSelfCheck}>
                          {tr("EspOptimization_ViewDetails")}
                        </button>
                      </span>
                    </>
                  )}
                  <span className="col-span-4 mb-[5px] mt-0.5 border-b border-border" />
                  <div className="col-span-4">
                    <SimpleTable
                      testId="constraints"
                      columns={[
                        { header: tr("EspOptimization_Constraints"), weight: 1 },
                        { header: tr("EspOptimization_UserSelected"), weight: 1.4 },
                        { header: tr("EspOptimization_SystemRecommended"), weight: 1 },
                        { header: tr("EspOptimization_Applied"), weight: 0.8 },
                      ]}
                      rows={[
                        {
                          key: "choke",
                          cells: [
                            tr("EspOptimization_Choke"),
                            <SingleSelect
                              key="select"
                              label={tr("EspOptimization_ChokeConstraint")}
                              className="h-7 px-2 text-xs"
                              disabled={!info?.chokeEnabled}
                              value={chokeSelected}
                              onChange={(next) => confirmConstraint("choke", chokeSelected, next)}
                              options={chokeOptions.map((o) => ({ value: o, label: o }))}
                            />,
                            <EnsoLabel key="recommended" name="SystemRecommendedChokeConstraint" showUnit={false} />,
                            <EnsoLabel key="applied" name="AppliedChokeConstraint" showUnit={false} />,
                          ],
                        },
                        {
                          key: "vfd",
                          cells: [
                            tr("Common_VFD"),
                            <SingleSelect
                              key="select"
                              label={tr("EspOptimization_VFDConstraint")}
                              className="h-7 px-2 text-xs"
                              disabled={!info?.vfdEnabled}
                              value={vfdSelected}
                              onChange={(next) => confirmConstraint("vfd", vfdSelected, next)}
                              options={vfdOptions.map((o) => ({ value: o, label: o }))}
                            />,
                            <EnsoLabel key="recommended" name="SystemRecommendedVFDConstraint" showUnit={false} />,
                            <EnsoLabel key="applied" name="AppliedVFDConstraint" showUnit={false} />,
                          ],
                        },
                      ]}
                    />
                  </div>
                </div>
              </div>
            </ExpandableCard>
            <ExpandableCard title={tr("EspOptimization_PARAMETERS")} testId="card-parameters" className="min-h-0 overflow-auto">
              <div className="mx-2.5 mb-2.5 mt-[5px]">
                <Table
                  cols="2fr 0.75fr 0.75fr 0.75fr 0.75fr"
                  header={[lk("EspOptimization_PARAMETERS"), lk("EspOptimization_CURRENT"), lk("EspOptimization_CHOKE"), lk("Common_VFD"), null]}
                  hidden={chokeHidden}
                  rows={[
                    [lk("EspOptimization_Frequency"), "CurrentFrequency", "IncreaseEfficiencyFrequency", "OptimizedFrequency", "unit:CurrentFrequencyUnit"],
                    [lk("EspOptimization_ProducedOil"), "CurrentProducedOil", "IncreaseEfficiencyProducedOil", "OptimizedProducedOil", "unit:CurrentProducedOilUnit"],
                    [lk("EspOptimization_ProducedWater"), "CurrentProducedWater", "IncreaseEfficiencyProducedWater", "OptimizedProducedWater", "unit:CurrentProducedWaterUnit"],
                    [lk("EspOptimization_BottomholeFlowingPressure"), "CurrentWellFlowingPressure", "IncreaseEfficiencyWellFlowingPressure", "OptimizedWellFlowingPressure", "unit:CurrentWellFlowingPressureUnit"],
                    [lk("EspOptimization_PumpIntakePressure"), "CurrentPumpIntakePressure", "IncreaseEfficiencyIntakePressure", "OptimizedPumpIntakePressure", "unit:CurrentPumpIntakePressureUnit"],
                    [lk("EspOptimization_BrakeHorsepower"), "CurrentBrakeHorsepower", "IncreaseEfficiencyBrakeHorsePower", "OptimizedBrakeHorsepower", "unit:CurrentBrakeHorsepowerUnit"],
                    [lk("EspOptimization_PumpLift"), "CurrentPumpLift", "IncreaseEfficiencyPumpLift", "OptimizedPumpLift", "unit:CurrentPumpLiftUnit"],
                    [lk("EspOptimization_PumpDownholeRates"), "CurrentProducedRate", "IncreaseEfficiencyProducedRate", "OptimizedProducedRate", "unit:CurrentProducedRateUnit"],
                    [lk("EspOptimization_OilRateIntoPump"), "CurrentOilRateIntoPump", "IncreaseEfficiencyOilRateIntoPump", "OptimizedOilRateIntoPump", "unit:CurrentOilRateIntoPumpUnit"],
                    [lk("EspOptimization_WaterRateIntoPump"), "CurrentWaterRateIntoPump", "IncreaseEfficiencyWaterRateIntoPump", "OptimizedWaterRateIntoPump", "unit:CurrentWaterRateIntoPumpUnit"],
                    [lk("EspOptimization_DischargePressure"), "CurrentDischargePressure", "IncreaseEfficiencyDischargePressure", "OptimizedDischargePressure", "unit:CurrentDischargePressureUnit"],
                    [lk("EspOptimization_DeltaPressure"), "CurrentDeltaPressure", "IncreaseEfficiencyDeltaPressure", "OptimizedDeltaPressure", "unit:CurrentDeltaPressureUnit"],
                  ]}
                />
              </div>
            </ExpandableCard>
          </div>

          {/* CONTROL over the ESP diagram */}
          <div className="flex min-h-0 flex-col gap-2.5">
            <ExpandableCard title={tr("EspOptimization_CONTROL")} testId="card-control">
              <div className="m-2.5" data-testid="optimization-control">
                <Header>{tr("EspOptimization_CONTROL")}</Header>
                <div className="grid grid-cols-[minmax(max-content,1.8fr)_minmax(max-content,1fr)] items-center">
                  <span className="mt-[5px]">{tr("EspOptimization_Pump")}</span>
                  <span className="ml-[25px] mt-[5px]">
                    <ToggleSwitchSetpoint name="PumpState" label={tr("EspOptimization_Pump")} />
                  </span>
                  <span className="mt-[5px]">{tr("EspOptimization_MotorFrequency")}</span>
                  <span className="ml-[25px] mt-[5px]">
                    <EnsoSetpointLabel name="MotorFrequency" label={tr("EspOptimization_MotorFrequency")} className="w-[100px]" />
                  </span>
                </div>
              </div>
            </ExpandableCard>
            <ExpandableCard title={tr("EspOptimization_EspDiagram")} testId="card-diagram" className="min-h-0 flex-1 overflow-auto bg-card">
              <div className="relative flex min-h-full min-w-max items-center justify-center">
                <EspDiagram layout="optimization" />
              </div>
            </ExpandableCard>
          </div>

          {!wellName && <ErrorOverlayScreen message="No ESP well selected." />}
          <ConfirmWriteDialog pending={pending} onClose={() => setPending(null)} />
        </div>
      </WellScope>
    </EnsoView>
  );
}
