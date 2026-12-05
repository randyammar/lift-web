import { tokenColor } from "@ds/theme/tokens";
import { useMemo, useState } from "react";
import { EnsoView, WellScope } from "@/enso/context";
import { EnsoLabel } from "@/enso/EnsoLabel";
import { EnsoArrayPlot } from "@/enso/charts/EnsoArrayPlot";
import { EnsoTrend } from "@/enso/charts/EnsoTrend";
import { SimpleTable } from "@ds/components/simple-table";
import { useMappings, useTagValues } from "@/enso/hooks";
import { ToggleSwitchSetpoint } from "@/enso/ToggleSwitchSetpoint";
import { replaceDeviceNameInTag } from "@/enso/tagHelper";
import { toNumber } from "@/enso/charts/chartKit";
import { ErrorOverlayScreen } from "@/components/enso/ErrorOverlayScreen";
import { useViewMenuItems, useViewTitle, type FrameMenuItem } from "@/shell/frameContext";
import { useWindowActions } from "@/shell/windows";
import { AssetTypes, useSelectedWellOfType } from "../../common/assets";
import { OVERVIEW_VARS as V, OVERVIEW_VARS_GUID } from "../overviewVariables";
import { dataIntegrityColor, espPredictionTitle, productionBars, pumpAge, pumpStateHighlight, runlifeColor, toInt } from "./espPredictionModel";
import { EspDiagram, IntegrityRing, ProductionRates, RunlifeRing, useBoxHeight, WellFpiBox } from "./shared";
import { ExpandableCard } from "@ds/components/expandable-card";
import { StatusMessageView, statusWindowTitle, type StatusMessageKind } from "./StatusMessageView";
import { useTranslation } from "react-i18next";
import { lk } from "@/lib/languages";
import { tx } from "@/lib/i18n";
import { ThemedIcon } from "@/components/enso/ThemedIcon";

const VIEW = "Enso.Sole.Lift.Overview.UI.Prediction.EspPredictionView";
const IMG = "/lift/overview";
const ESP = [AssetTypes.ESP_WELL];
const CHART_BG = tokenColor("muted", 0.35); // chart panels (WPF #DD333333)

/** VFD OPTIMIZATION rows: label, CURRENT, CHOKE, VFD and unit control names (row 14, well head pressure, is commented out in WPF). */
const VFD_ROWS: [string, string | null, string | null, string | null, string | null][] = [
  ["Frequency", "CurrentFrequency", "IncreaseEfficiencyFrequency", "OptimizedFrequency", "CurrentFrequencyUnit"],
  ["Produced Oil", "CurrentProducedOil", "IncreaseEfficiencyProducedOil", "OptimizedProducedOil", "CurrentProducedOilUnit"],
  ["Produced Water", "CurrentProducedWater", "IncreaseEfficiencyProducedWater", "OptimizedProducedWater", "CurrentProducedWaterUnit"],
  ["Produced Liquids", "CurrentProducedLiquid", "IncreaseEfficiencyProducedLiquid", "OptimizedProducedLiquid", "CurrentProducedLiquidUnit"],
  ["Produced Gas", "CurrentProducedGas", "IncreaseEfficiencyProducedGas", "OptimizedProducedGas", "CurrentProducedGasUnit"],
  [
    "Bottomhole Flowing Pressure",
    "CurrentWellFlowingPressure",
    "IncreaseEfficiencyWellFlowingPressure",
    "OptimizedWellFlowingPressure",
    "CurrentWellFlowingPressureUnit",
  ],
  ["Pump Intake Pressure", "CurrentPumpIntakePressure", "IncreaseEfficiencyIntakePressure", "OptimizedPumpIntakePressure", "CurrentPumpIntakePressureUnit"],
  ["Brake Horsepower", "CurrentBrakeHorsepower", "IncreaseEfficiencyBrakeHorsePower", "OptimizedBrakeHorsepower", "CurrentBrakeHorsepowerUnit"],
  ["Pump Lift", "CurrentPumpLift", "IncreaseEfficiencyPumpLift", "OptimizedPumpLift", "CurrentPumpLiftUnit"],
  ["Oil Rate Into Pump", "CurrentOilRateIntoPump", "IncreaseEfficiencyOilRateIntoPump", "OptimizedOilRateIntoPump", "CurrentOilRateIntoPumpUnit"],
  ["Water Rate Into Pump", "CurrentWaterRateIntoPump", "IncreaseEfficiencyWaterRateIntoPump", "OptimizedWaterRateIntoPump", "CurrentWaterRateIntoPumpUnit"],
  ["Discharge Pressure", "CurrentDischargePressure", "IncreaseEfficiencyDischargePressure", "OptimizedDischargePressure", "CurrentDischargePressureUnit"],
  ["Delta Pressure", "CurrentDeltaPressure", "IncreaseEfficiencyDeltaPressure", "OptimizedDeltaPressure", "CurrentDeltaPressureUnit"],
  ["Pump Downhole Rates", "CurrentProducedRate", "IncreaseEfficiencyProducedRate", "OptimizedProducedRate", "CurrentProducedRateUnit"],
  ["Barrels Per Horsepower", "BarrelsPerHorsepower", "IncreaseEfficiencyBarrelsPerHorsepower", "OptimizedBarrelsPerHorsepower", "BarrelsPerHorsepowerUnit"],
  [
    "Fluids Velocity Around Motor",
    "FluidsVelocityAroundMotor",
    "IncreaseEfficiencyFluidsVelocityAroundMotor",
    "OptimizedFluidsVelocityAroundMotor",
    "FluidsVelocityAroundMotorUnit",
  ],
  ["Motor Temperature", "MotorTemperature", "IncreaseEfficiencyMotorTemperature", "OptimizedMotorTemperature", "MotorTemperatureUnit"],
  ["Optimization constraints", null, "ChokeOptimizationMaxProductionConstraint", "VfdOptimizationConstraint", null],
  ["Choke Settings", "ChokeSettingCurrent", "ChokeSettingChoke", "ChokeSettingVFD", null],
];
/** "Choke Settings" shows its CHOKE value even with choke optimization disabled. */
const ALWAYS_SHOWN = new Set(["ChokeSettingChoke"]);

const CHOKE_ROWS: [string, string][] = [
  ["Produced Liquid", "ProducedLiquid"],
  ["Pump Downhole Rates", "ProducedRate"],
  ["Bottomhole Flowing Pressure", "WellFlowingPressure"],
  ["Pump Intake Pressure", "IntakePressure"],
  ["Discharge Pressure", "DischargePressure"],
  ["Wellhead Tubing Pressure", "WellheadTubingPressure"],
];

type ChartDef = {
  title: string;
  small: string;
  max: string;
  kind: "array" | "trend";
  plotTitle?: string;
  spline?: boolean;
  colors?: string;
};
const CHARTS: ChartDef[] = [
  {
    title: lk("LiftReports_CHOKEOPTIMIZATIONPUMPCURVE"),
    small: "ChokeOptimization1",
    max: "ChokeOptimizationChartMaximized",
    kind: "array",
    plotTitle: "VLP CHART",
    spline: false,
  },
  {
    title: lk("LiftReports_VFDOPTIMIZATIONPUMPCURVE"),
    small: "PumpCurvePlot1",
    max: "PumpCurvePlotMax",
    kind: "array",
    plotTitle: "PUMP CURVE",
    colors: "chart-2, danger, success",
  },
  {
    title: lk("Common_IPRCURVE"),
    small: "IPRChart1",
    max: "IPRChartMax",
    kind: "array",
    plotTitle: "IPR CURVE",
    colors: "danger",
  },
  {
    title: lk("Overview_INTAKEGVFVSPRESSURECURVE"),
    small: "IntakeGVFvsPressureChart1",
    max: "IntakeGVFvsPressureChartMaximized",
    kind: "array",
    plotTitle: "INTAKE GVF V.S. PRESSURE CURVE",
    colors: "chart-2",
  },
  {
    title: lk("Overview_FAILUREPREDICTIONINDEX"),
    small: "FpiScatter",
    max: "FpiScatterMaximized",
    kind: "trend",
  },
];

/**
 * Enso.Sole.Lift.Overview.UI.Prediction.EspPredictionView ("Electrical Submersible Pump Well View"): FPI /
 * confidence / last update / choke-optimization flag, remaining runlife and data integrity rings, the
 * production-rate bars, the four curves + FPI trend (any one maximised), the VFD / choke optimization
 * tables and the ESP diagram call-outs — all on the selected ESP well.
 */
export default function EspPredictionView() {
  const { t: tr } = useTranslation();
  const well = useSelectedWellOfType(ESP);
  const wellName = well?.name ?? "";
  const { data: mappings } = useMappings(OVERVIEW_VARS_GUID);
  const windows = useWindowActions();

  useViewTitle(espPredictionTitle(wellName, well?.displayName ?? ""));
  const openStatus = (kind: StatusMessageKind) => {
    if (!wellName) return;
    const title = statusWindowTitle(wellName, kind);
    windows.open(title, () => <StatusMessageView well={wellName} kind={kind} />, { width: 800, height: 500 });
  };
  const menu: FrameMenuItem[] = useMemo(
    () => [
      {
        icon: "",
        image: "/lift/icons/monitoring.png",
        toolTip: "View Status",
        onClick: () => openStatus("monitoring"),
      },
      {
        icon: "",
        image: "/lift/icons/optimization.png",
        toolTip: "View Status",
        onClick: () => openStatus("optimization"),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [wellName],
  );
  useViewMenuItems(menu);

  // LoadFPDataMappings → SubscribeToProductionData (each point retargeted to the well).
  const tagOf = (variable: string) => {
    const t = mappings?.find((m) => m.variableName === variable)?.tagName;
    return t && t.includes(".") && wellName ? replaceDeviceNameInTag(t, wellName) : null;
  };
  const tags = {
    fpi: tagOf(V.FPIndicator),
    integrity: tagOf(V.DataIntegrity),
    runlife: tagOf(V.PredictedRunlife),
    confidence: tagOf(V.PredictedRunlifeConfidence),
    start: tagOf(V.PumpStartDate),
    oil: tagOf(V.OilRate),
    water: tagOf(V.WaterRate),
    vfdOil: tagOf(V.OilProductionOpportunity),
    chokeOil: tagOf(V.ChokeOptimizedOpportunity),
    chokeWater: tagOf(V.ChokeOptimizedAdditionalWater),
    vfdWater: tagOf(V.VfdOptimizedAdditionalWater),
    pumpState: tagOf(V.OptimizePumpForMaxProduction),
    // mIsChokeOptimizationEnabledTag = "asset.EnableChokeOptimization" (hard-coded in WPF).
    chokeEnabled: wellName ? replaceDeviceNameInTag("asset.EnableChokeOptimization", wellName) : null,
  };
  const values = useTagValues(Object.values(tags));
  const val = (t: string | null) => (t ? values[t] : undefined);
  const num = (t: string | null) => {
    const p = val(t);
    return p ? toNumber(p.v) : null;
  };

  // View-model state with the WPF initial values, updated by the points' PropertyChanged.
  const [loadedAt] = useState(() => new Date());
  const fpiPoint = val(tags.fpi);
  const currentFpi = fpiPoint ? (toNumber(fpiPoint.v) ?? 0.2) : 0.2;
  const fpsDate = fpiPoint?.ts ? new Date(fpiPoint.ts) : loadedAt;
  const integrity = toInt(val(tags.integrity)?.v) ?? 90;
  const runlife = toInt(val(tags.runlife)?.v) ?? 0;
  const confidence = toInt(val(tags.confidence)?.v) ?? 0;
  const startV = val(tags.start)?.v;
  const age = pumpAge(typeof startV === "string" ? new Date(startV) : null);
  const chokeEnabled = toInt(val(tags.chokeEnabled)?.v) ?? 1;
  const hideChoke = chokeEnabled === 0; // IsChokeColumnVisible
  const highlight = pumpStateHighlight(val(tags.pumpState)?.v) ?? "efficiency";

  const bars = productionBars({
    chokeEnabled,
    oil: num(tags.oil),
    water: num(tags.water),
    vfdOilOpp: num(tags.vfdOil),
    chokeOilOpp: num(tags.chokeOil),
    vfdWaterOpp: num(tags.vfdWater),
    chokeWaterOpp: num(tags.chokeWater),
  });

  // ChartVisibility: [true, true, true, true, false] — the FPI trend starts maximised.
  const [maximized, setMaximized] = useState(4);

  const [topRef, topH] = useBoxHeight<HTMLDivElement>();
  const ring = Math.max(80, topH - 24); // inside the ring cards (border + breathing room)

  return (
    <EnsoView type={VIEW}>
      <WellScope well={wellName || null}>
        {/* Even padding around the view and gaps between the cards; minimum sizes so a small window scrolls. */}
        <div
          className="relative grid h-full min-h-[900px] grid-cols-[minmax(900px,3fr)_minmax(420px,1.85fr)_auto] grid-rows-[1fr_1.5fr_1.6fr] gap-2.5 p-2.5 text-foreground"
          data-testid="esp-prediction"
        >
          {/* Row 0: well info, runlife, data integrity, production rates */}
          <div ref={topRef} className="col-span-2 grid min-h-0 grid-cols-[auto_auto_auto_minmax(0,1fr)] gap-2.5">
            {/* pr-3: keeps the expand icon clear of the well name. */}
            <ExpandableCard title={well?.displayName ?? wellName} testId="card-fpi" className="w-max pr-3">
              <WellFpiBox icon="esp2.png" name={well?.displayName ?? ""} fpi={currentFpi} confidence={confidence} fpsDate={fpsDate}>
                <span className="mt-2.5 text-[12px] font-semibold">{tr("Common_IsChokeOptimizationEnabled")}</span>
                <span
                  className="ml-[35px] mt-2.5 inline-block h-4 w-4 rounded-full"
                  data-testid="choke-enabled"
                  style={{
                    background: chokeEnabled === 0 ? tokenColor("danger") : chokeEnabled === 1 ? tokenColor("success") : tokenColor("neutral"),
                  }}
                />
              </WellFpiBox>
            </ExpandableCard>
            <ExpandableCard title={tr("Overview_RemainingRunlife")} testId="card-runlife" className="flex items-center justify-center px-3">
              <RunlifeRing color={runlifeColor(runlife)} age={age} days={runlife} size={ring} />
            </ExpandableCard>
            <ExpandableCard title={tr("Overview_DataIntegrity")} testId="card-integrity" className="flex items-center justify-center px-3">
              <IntegrityRing color={dataIntegrityColor(integrity)} value={integrity} size={ring} />
            </ExpandableCard>
            <ExpandableCard title={tr("Overview_PRODUCTIONRATES")} testId="card-production" className="grid min-h-0 min-w-0 pt-1.5">
              <ProductionRates bars={bars} yTitle="Q (bpd)" />
            </ExpandableCard>
          </div>

          {/* Row 1: the four curves and the FPI trend; the maximised one moves to row 2 (display:none takes no column). */}
          <div className="col-span-2 grid min-h-0 gap-2.5" style={{ gridTemplateColumns: `repeat(${CHARTS.length - 1}, minmax(0, 1fr))` }}>
            {CHARTS.map((c, i) => (
              <ExpandableCard key={c.small} title={tx(c.title)} testId={`card-${c.small}`} className={`flex min-h-0 flex-col ${i === maximized ? "hidden" : ""}`}>
                {/* pr-9: room for the card's expand icon beside the maximise button. */}
                <div className="flex h-8 shrink-0 items-center gap-2 pl-2.5 pr-9">
                  <span className="flex-1 truncate text-[12px] font-semibold">{tx(c.title)}</span>
                  <button className="flex items-center opacity-80 hover:opacity-100 hover:drop-shadow" title={tr("Common_Maximize")} onClick={() => setMaximized(i)}>
                    <ThemedIcon src={`${IMG}/maximize.png`} size={15} />
                  </button>
                </div>
                <div
                  className="mx-1 mb-1 min-h-0 flex-1"
                  style={{
                    background: c.kind === "array" ? CHART_BG : undefined,
                  }}
                >
                  {i !== maximized && <Chart def={c} name={c.small} />}
                </div>
              </ExpandableCard>
            ))}
          </div>

          {/* Row 2, column 0: the maximised chart */}
          <ExpandableCard title={tx(CHARTS[maximized].title)} testId="card-maximized" className="flex min-h-0 flex-col">
            <div className="flex h-8 shrink-0 items-center px-2.5">
              <span className="text-[12px] font-semibold">{tx(CHARTS[maximized].title)}</span>
            </div>
            <div
              className="mx-2.5 mb-2.5 min-h-0 flex-1"
              style={{
                background: CHARTS[maximized].kind === "array" ? CHART_BG : undefined,
              }}
            >
              <Chart key={maximized} def={CHARTS[maximized]} name={CHARTS[maximized].max} />
            </div>
          </ExpandableCard>

          {/* Row 2, column 1: VFD optimization table, or the choke optimization table while the VLP chart is maximised */}
          <ExpandableCard title={maximized === 0 ? tr("Common_CHOKEOPTIMIZATION") : tr("Overview_VFDOPTIMIZATION")} testId="card-table" className="min-h-0 overflow-auto">
            {maximized === 0 ? (
              <ChokeOptimizationTable highlight={highlight} />
            ) : (
              <div className="mx-2.5 my-[5px]">
                <SimpleTable
                  testId="vfd-table"
                  columns={[
                    { header: tr("Overview_VFDOPTIMIZATION") },
                    { header: tr("Overview_CURRENT"), title: tr("Overview_CURRENT"), weight: 0.5 },
                    // The CHOKE title is hidden with choke optimization off; its always-shown cells stay.
                    { header: hideChoke ? "" : tr("EspOptimization_CHOKE"), title: tr("Overview_INCREASEEFFICIENCY"), weight: 0.5 },
                    { header: tr("Common_VFD"), title: tr("Overview_OPTIMIZED"), weight: 0.5 },
                    { weight: 0.35 },
                  ]}
                  rows={VFD_ROWS.map(([label, cur, choke, vfd, unit]) => ({
                    key: label,
                    cells: [
                      label,
                      cur && <EnsoLabel key="current" name={cur} showUnit={false} />,
                      choke && (!hideChoke || ALWAYS_SHOWN.has(choke)) && <EnsoLabel key="choke" name={choke} showUnit={false} />,
                      vfd && <EnsoLabel key="vfd" name={vfd} showUnit={false} />,
                      unit && cur && <EnsoLabel key="unit" name={unit} tagOf={cur} showValue={false} />,
                    ],
                  }))}
                />
              </div>
            )}
          </ExpandableCard>

          {/* Column 2: the ESP diagram and its call-outs */}
          <ExpandableCard title={tr("EspOptimization_EspDiagram")} testId="card-diagram" className="col-start-3 row-span-3 row-start-1 min-h-0 overflow-auto bg-card">
            <div className="relative flex min-h-full min-w-max items-center justify-center">
              <EspDiagram motorLabel5 />
            </div>
          </ExpandableCard>

          {!wellName && <ErrorOverlayScreen message="No ESP well selected." />}
        </div>
      </WellScope>
    </EnsoView>
  );
}

function Chart({ def, name }: { def: ChartDef; name: string }) {
  // FpiScatterMaximized_Loaded: the maximised FPI trend shows the well's recorded events (IsScheduledMaintenanceVisible).
  if (def.kind === "trend") return <EnsoTrend name={name} height="100%" scheduledMaintenance={name === "FpiScatterMaximized"} />;
  return <EnsoArrayPlot name={name} title={def.plotTitle} isSplineEnabled={def.spline !== false} seriesColors={def.colors} height="100%" />;
}

/** OPTIMIZE FOR MAX ALLOWABLE PRODUCTION + the CHOKE OPTIMIZATION table (shown while the VLP chart is maximised). */
function ChokeOptimizationTable({ highlight }: { highlight: "max" | "efficiency" }) {
  const { t: tr } = useTranslation();
  const tip =
    "If maximum runlife rate is beyond the maximum allowable rate (either by Inflow or Pump restrictions),\nthen the same optimization scenario is applied to both possibilities";
  return (
    <div className="mx-2.5 my-[5px] grid grid-cols-1 items-center" data-testid="choke-table">
      <div className="mb-[15px] mt-2.5 flex items-center">
        <span className="text-[13px] font-semibold">{tr("Overview_OPTIMIZEFORMAXALLOWABLEPRODUCTION")}</span>
        <ToggleSwitchSetpoint name="PumpState" className="ml-5" />
      </div>
      <div className="flex">
        <span className="m-[5px] font-semibold" title={tip}>
          {tr("Common_CHOKEOPTIMIZATION")}
        </span>
        <span className="my-[5px] font-bold text-danger" title={tip}>
          *
        </span>
      </div>
      <div>
        <SimpleTable
          testId="choke-values"
          columns={[
            { weight: 1 },
            { header: tr("Overview_CURRENT"), weight: 0.5 },
            { header: tr("Overview_INCREASEEFFICIENCY"), weight: 0.75, headerStyle: { background: highlight === "efficiency" ? tokenColor("success", 0.25) : undefined } },
            { header: tr("Overview_MAXALLOWABLEPRODUCTION"), weight: 0.75, headerStyle: { background: highlight === "max" ? tokenColor("success", 0.25) : undefined } },
            { weight: 0.35 },
          ]}
          rows={CHOKE_ROWS.map(([label, key]) => ({
            key,
            cells: [
              label,
              <EnsoLabel key="current" name={`ChokeOptimizationCurrent${key}`} showUnit={false} />,
              <EnsoLabel key="runlife" name={`ChokeOptimizationMaxRunlife${key}`} showUnit={false} />,
              <EnsoLabel key="production" name={`ChokeOptimizationMaxProduction${key}`} showUnit={false} />,
              <EnsoLabel key="unit" name={`ChokeOptimizationCurrent${key}Unit`} tagOf={`ChokeOptimizationCurrent${key}`} showValue={false} />,
            ],
          }))}
        />
      </div>
    </div>
  );
}

