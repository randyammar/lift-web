import { tokenColor } from "@ds/theme/tokens";
import { useState, type ReactNode } from "react";
import { EnsoView, WellScope } from "@/enso/context";
import { EnsoLabel } from "@/enso/EnsoLabel";
import { EnsoArrayPlot } from "@/enso/charts/EnsoArrayPlot";
import { EnsoDynagraph } from "@/enso/charts/EnsoDynagraph";
import { EnsoTrend } from "@/enso/charts/EnsoTrend";
import { SimpleTable } from "@ds/components/simple-table";
import { useMappings, useTagValues } from "@/enso/hooks";
import { replaceDeviceNameInTag } from "@/enso/tagHelper";
import { toNumber } from "@/enso/charts/chartKit";
import { ErrorOverlayScreen } from "@/components/enso/ErrorOverlayScreen";
import { useViewTitle } from "@/shell/frameContext";
import { AssetTypes, useSelectedWellOfType } from "../../common/assets";
import { OVERVIEW_VARS as V, OVERVIEW_VARS_GUID } from "../overviewVariables";
import { pumpAge, runlifeColor, toInt } from "./espPredictionModel";
import { Callout, CalloutHeader, IntegrityRing, ProductionRates, RunlifeRing, useBoxHeight, WellFpiBox, type Bars } from "./shared";
import { ExpandableCard } from "@ds/components/expandable-card";
import { useTranslation } from "react-i18next";
import { lk } from "@/lib/languages";
import { tx } from "@/lib/i18n";
import { ThemedIcon } from "@/components/enso/ThemedIcon";

const VIEW = "Enso.Sole.Lift.Overview.UI.Prediction.SrpSingleWellView";
const IMG = "/lift/overview";
const SRP = [AssetTypes.SRP_WELL];
const CHART_BG = tokenColor("muted", 0.35); // chart panels (WPF #DD333333)

/** SrpSingleWellViewModel.Title. */
export const srpTitle = (displayName: string) => (displayName.trim() ? `Sucker Rod Pump Well View (${displayName})` : "Sucker Rod Pump Well View");
/** SRP ChangeDataIntegrityColor: ≥ 85 Green, 70–84 Yellow, else Red. */
export const srpIntegrityColor = (v: number) => (v >= 85 ? "Green" : v >= 70 && v < 85 ? "Yellow" : "Red");

/**
 * Oil / Water / *OpportunityDataPropertyChanged: Well Test, Virtual Flowmeter (calculated) and Stroke
 * Optimization. The stroke opportunity points are read from the mapping's own tag — WPF never retargets them
 * ("Need to fix - HRY").
 */
export function srpBars(i: {
  oil: number | null;
  calcOil: number | null;
  oilOpp: number | null;
  water: number | null;
  calcWater: number | null;
  waterOpp: number | null;
}): Bars {
  const oil = i.oil !== null && i.calcOil !== null && i.oilOpp !== null ? [i.oil, i.calcOil, i.oilOpp < 0 ? i.oil - Math.abs(i.oilOpp) : i.oil] : [0, 0, 0];
  const water =
    i.water !== null && i.calcWater !== null && i.waterOpp !== null
      ? [i.water, i.calcWater, i.waterOpp < 0 ? i.water - Math.abs(i.waterOpp) : i.water]
      : [0, 0, 0];
  const opportunity = i.oilOpp !== null ? [0, 0, Math.abs(i.oilOpp)] : [0, 0, 0];
  const additionalWater = i.water !== null && i.waterOpp !== null ? [0, 0, Math.abs(i.waterOpp)] : [0, 0, 0];
  return {
    categories: ["Well Test", "Virtual Flowmeter", "Stroke Optimization"],
    oil,
    opportunity,
    water,
    additionalWater,
  };
}

type ChartDef = {
  title: string;
  small: string;
  max: string;
  kind: "dynagraph" | "array" | "trend";
};
/** ChartVisibility indexes 0, 1, 2 and 4 (index 3 has no chart); the dynagraph starts maximised. */
const CHARTS: ChartDef[] = [
  {
    title: lk("Overview_DYNAGRAPH"),
    small: "DynagraphPlot1",
    max: "DynagraphPlotMax",
    kind: "dynagraph",
  },
  {
    title: lk("Overview_POLISHEDRODMOTION"),
    small: "PolishedRodMotionPlot1",
    max: "PolishedRodMotionPlotMax",
    kind: "array",
  },
  {
    title: lk("Overview_GEARBOXTORQUE"),
    small: "GearBoxTorquePlot",
    max: "GearBoxTorquePlotMax",
    kind: "array",
  },
  {
    title: lk("Overview_FAILUREPREDICTIONINDEX"),
    small: "FpiScatter",
    max: "FpiScatterMaximized",
    kind: "trend",
  },
];

const PARAMETERS: [string, string, string, string][] = [
  ["Strokes Per Minute", "CurrentSpmLabel", "OptimizedSpmLabel", "SpmUnitLabel"],
  ["Stroke Length", "CurrentStrokeLengthLabel", "OptimizedStrokeLengthLabel", "StrokeLengthUnitLabel"],
  ["Produced Rate", "CurrentProducedRateLabel", "OptimizedProducedRateLabel", "ProducedRateLabel"],
  ["Polished Rod Work", "CurrentPolishedRodWorkLabel", "OptimizedPolishedRodWorkLabel", "PolishedRodWorkLabel"],
  ["Polished Rod Power", "CurrentPolishedRodPowerLabel", "OptimizedPolishedRodPowerLabel", "PolishedRodPowerLabel"],
  ["Motor Power", "CurrentMotorPowerLabel", "OptimizedMotorPowerLabel", "MotorPowerUnitLabel"],
  ["Pump Volumetric Efficiency", "CurrentPumpEfficiencyLabel", "OptimizedPumpEfficiencyLabel", "PumpEfficiencyUnitLabel"],
];

/** The SRP diagram call-outs: header, label control, Margin-derived offset from the centre, MinWidth. */
const CALLOUTS: [string, string, number, number, number][] = [
  ["Peak Torque", "PeakTorqueLabel", -120, -150, 85],
  ["Pump Type", "PumpTypeLabel", 5, 160, 100],
  ["Pump Depth", "PumpDepthLabel", 5, 205, 100],
  ["CHP", "CasingHeadPressureLabel", 20, -12.5, 70],
  ["Fluid Level", "FluidLevelLabel", 155, 77.5, 100],
  ["SPM", "PumpSpmLabel", 17.5, -215, 70],
  ["THP", "TubingHeadPressureLabel", 180, -72.5, 70],
  ["Polished Rod Power", "PolishedRodPowerLabel2", 160, -165, 110],
  ["Polished Rod Load", "PolishedRodLoadLabel2", 160, -120, 110],
];

/** XAML path icons of the LATEST WELL TEST rows. */
const DROP =
  "M87.269,0C87.269,0 0,67.578 0,148.355 0,196.553 39.073,231.26 87.269,231.26 135.465,231.26 174.538,196.553 174.538,148.355 174.538,67.578 87.269,0 87.269,0";
const WATER =
  "M21.844,9.058L12.797,0 3.75,9.058C-1.25,14.058 -1.25,22.16 3.75,27.16 6.246,29.656 9.524,30.914 12.797,30.914 16.07,30.914 19.348,29.664 21.844,27.16 26.844,22.16 26.844,14.058 21.844,9.058z M12.797,27.707C10.231,27.707 7.82,26.707 6.012,24.89 4.195,23.082 3.195,20.671 3.195,18.105 3.195,15.539 4.195,13.128 6.012,11.312L12.797,4.531z";
const FLAME =
  "M15.199,0C15.199,0 16.387,4.238 16.387,7.68 16.387,10.977 14.227,13.656 10.922,13.656 7.617,13.656 5.121,10.984 5.121,7.68L5.16,7.105C1.946,10.953 0,15.91 0,21.328 0,28.398 5.731,34.129 12.801,34.129 19.871,34.129 25.602,28.398 25.602,21.328 25.602,12.695 21.449,5 15.199,0z M12.336,29.328C9.489,29.328 7.176,27.078 7.176,24.305 7.176,21.703 8.848,19.879 11.68,19.312 14.512,18.742 17.442,17.383 19.067,15.191 19.688,17.258 20.016,19.434 20.016,21.648 20.016,25.879 16.578,29.328 12.336,29.328z";

function PathIcon({ d, viewBox, fill, size = 16 }: { d: string; viewBox: string; fill: string; size?: number }) {
  return (
    <svg viewBox={viewBox} width={size} height={size} className="mr-0.5 ml-1 mt-1.5 shrink-0" preserveAspectRatio="xMidYMid meet">
      <path d={d} fill={fill} />
    </svg>
  );
}

/**
 * Enso.Sole.Lift.Overview.UI.Prediction.SrpSingleWellView ("Sucker Rod Pump Well View"): FPI box, runlife and
 * data integrity rings, the latest well test, production rates, the dynagraph / polished rod motion / gear
 * box torque / FPI charts (one maximised), the parameters table and the SRP diagram call-outs.
 */
export default function SrpSingleWellView() {
  const { t: tr } = useTranslation();
  const well = useSelectedWellOfType(SRP);
  const wellName = well?.name ?? "";
  const { data: mappings } = useMappings(OVERVIEW_VARS_GUID);
  useViewTitle(srpTitle(well?.displayName ?? ""));

  const mapped = (variable: string) => {
    const t = mappings?.find((m) => m.variableName === variable)?.tagName;
    return t && t.includes(".") ? t : null;
  };
  const retargeted = (variable: string) => {
    const t = mapped(variable);
    return t && wellName ? replaceDeviceNameInTag(t, wellName) : null;
  };
  const tags = {
    fpi: retargeted(V.FPIndicator),
    integrity: retargeted(V.DataIntegrity),
    runlife: retargeted(V.PredictedRunlife),
    confidence: retargeted(V.PredictedRunlifeConfidence),
    start: retargeted(V.PumpStartDate),
    oil: retargeted(V.OilRate),
    water: retargeted(V.WaterRate),
    calcOil: retargeted(V.CalculatedOilRate),
    calcWater: retargeted(V.CalculatedWaterRate),
    oilOpp: wellName ? mapped(V.SRPOptimizedProductionOpportunity) : null,
    waterOpp: wellName ? mapped(V.SRPOptimizedAdditionalWater) : null,
  };
  const values = useTagValues(Object.values(tags));
  const val = (t: string | null) => (t ? values[t] : undefined);
  const num = (t: string | null) => (val(t) ? toNumber(val(t)!.v) : null);

  const [loadedAt] = useState(() => new Date());
  const fpiPoint = val(tags.fpi);
  const fpi = fpiPoint ? (toNumber(fpiPoint.v) ?? 0.2) : 0.2;
  const integrity = toInt(val(tags.integrity)?.v) ?? 90;
  const runlife = toInt(val(tags.runlife)?.v) ?? 0;
  const confidence = toInt(val(tags.confidence)?.v) ?? 0;
  const startV = val(tags.start)?.v;
  const bars = srpBars({
    oil: num(tags.oil),
    calcOil: num(tags.calcOil),
    oilOpp: num(tags.oilOpp),
    water: num(tags.water),
    calcWater: num(tags.calcWater),
    waterOpp: num(tags.waterOpp),
  });

  const [maximized, setMaximized] = useState(0);
  const [topRef, topH] = useBoxHeight<HTMLDivElement>();
  const ring = Math.max(80, topH - 24); // inside the ring cards (border + breathing room)

  return (
    <EnsoView type={VIEW}>
      <WellScope well={wellName || null}>
        {/* Even padding and gaps between the cards; minimum sizes so a small window scrolls instead of squeezing. */}
        <div
          className="relative grid h-full min-h-[900px] grid-cols-[minmax(760px,3.2fr)_minmax(380px,1.65fr)_minmax(400px,1.8fr)] grid-rows-[1.1fr_1.5fr_1.6fr] gap-2.5 p-2.5 text-foreground"
          data-testid="srp-single-well"
        >
          <div ref={topRef} className="col-span-3 grid min-h-0 grid-cols-[auto_auto_auto_auto_minmax(0,1.65fr)] gap-2.5">
            {/* pr-3: keeps the expand icon clear of the well name. */}
            <ExpandableCard title={well?.displayName ?? wellName} testId="card-fpi" className="w-max pr-3">
              <WellFpiBox
                icon="suckerrod.png"
                name={well?.displayName ?? ""}
                fpi={fpi}
                confidence={confidence}
                fpsDate={fpiPoint?.ts ? new Date(fpiPoint.ts) : loadedAt}
                confidenceMargin={15}
              />
            </ExpandableCard>
            <ExpandableCard title={tr("Overview_RemainingRunlife")} testId="card-runlife" className="flex items-center justify-center px-3">
              <RunlifeRing color={runlifeColor(runlife)} age={pumpAge(typeof startV === "string" ? new Date(startV) : null)} days={runlife} size={ring} />
            </ExpandableCard>
            <ExpandableCard title={tr("Overview_DataIntegrity")} testId="card-integrity" className="flex items-center justify-center px-3">
              <IntegrityRing color={srpIntegrityColor(integrity)} value={integrity} size={ring} />
            </ExpandableCard>
            <ExpandableCard title={tr("Overview_LATESTWELLTEST")} testId="card-well-test" className="min-h-0 overflow-auto">
              <div className="mx-2.5 my-[5px] grid grid-cols-[1.5fr_auto_auto] items-center" data-testid="latest-well-test">
                <span className="col-span-3 border-b-[0.5px] border-border py-1 text-[12px] font-semibold">{tr("Overview_LATESTWELLTEST")}</span>
                <span className="ml-0.5 mt-[5px] flex items-center">
                  <svg viewBox="0 0 24 24" width={14} height={14} className="ml-1 mr-[3px] mt-0.5">
                    <path
                      fill="currentColor"
                      d="M17,14C13.14,14 10,10.86 10,7 10,3.14 13.14,0 17,0 20.86,0 24,3.14 24,7 24,10.86 20.86,14 17,14z M17,2C14.243,2 12,4.243 12,7 12,9.757 14.243,12 17,12 19.757,12 22,9.757 22,7 22,4.243 19.757,2 17,2z"
                    />
                    <path fill="currentColor" d="M20,8L20,8 16,8 16,3 18,3 18,6 20,6z" />
                  </svg>
                  {tr("Overview_Date")}
                </span>
                <span className="col-span-2 ml-[50px] mt-[5px]">
                  <EnsoLabel name="TestDateLabel" showUnit={false} />
                </span>
                <WellTestRow icon={<PathIcon d={DROP} viewBox="0 0 174.538 231.26" fill={tokenColor("oil")} />} label={tr("Overview_OilRate")} name="OilRateLabel" />
                <WellTestRow icon={<PathIcon d={WATER} viewBox="-1.25 0 26.844 30.914" fill={tokenColor("water")} />} label={tr("Overview_WaterRate")} name="WaterRateLabel" />
                <WellTestRow icon={<PathIcon d={FLAME} viewBox="0 0 25.602 34.129" fill={tokenColor("warning")} />} label={tr("Overview_GasRate")} name="GasRateLabel" />
                <WellTestRow
                  icon={
                    <span className="relative ml-1 mr-0.5 mt-1.5 h-4 w-4 shrink-0">
                      <svg viewBox="0 0 174.538 231.26" width={14} height={14} className="absolute left-0 top-0">
                        <path d={DROP} fill={tokenColor("water")} />
                      </svg>
                      <svg viewBox="-1.25 0 26.844 30.914" width={16} height={16} className="absolute left-0 top-0">
                        <path d={WATER} fill={tokenColor("oil")} />
                      </svg>
                    </span>
                  }
                  label={tr("Overview_Watercut")}
                  name="WatercutLabel"
                />
              </div>
            </ExpandableCard>
            <ExpandableCard title={tr("Overview_PRODUCTIONRATES")} testId="card-production" className="grid min-h-0 min-w-0 pt-1.5">
              <ProductionRates bars={bars} yTitle="Q(bpd)" />
            </ExpandableCard>
          </div>

          {/* Row 1: the charts; the maximised one moves to row 2 (display:none takes no column). */}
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
                    background: c.kind === "trend" ? undefined : CHART_BG,
                  }}
                >
                  {i !== maximized && <Chart def={c} name={c.small} />}
                </div>
              </ExpandableCard>
            ))}
          </div>
          <ExpandableCard title={tr("Overview_SrpDiagram")} testId="card-diagram" className="col-start-3 row-span-2 row-start-2 min-h-0 overflow-auto">
            <div className="relative flex min-h-full items-center justify-center">
              <img src={`${IMG}/SRPdiagram.png`} alt="" className="mr-5 mt-[30px] h-[440px] w-auto object-cover" />
              {CALLOUTS.map(([header, name, x, y, minWidth]) => (
                <Callout key={name} x={x} y={y} minWidth={minWidth} centerX>
                  <CalloutHeader text={header} padding={header === "Peak Torque" ? "px-[5px]" : "pl-[5px]"} />
                  <EnsoLabel name={name} className="ml-[3px] text-foreground" />
                </Callout>
              ))}
            </div>
          </ExpandableCard>

          {/* Row 2: the maximised chart and the parameters */}
          <ExpandableCard title={tx(CHARTS[maximized].title)} testId="card-maximized" className="flex min-h-0 flex-col">
            <div className="flex h-8 shrink-0 items-center gap-2 pl-2.5 pr-9">
              <span className="flex-1 text-[12px] font-semibold">{tx(CHARTS[maximized].title)}</span>
              {maximized === 0 && (
                // Not bound to anything in WPF.
                <span className="flex items-center text-foreground">
                  {tr("Overview_History")}
                  {[6, 12, 24].map((h) => (
                    <label key={h} className="ml-[15px] flex items-center gap-1">
                      <input type="radio" className="accent-primary" name="DynagraphHistory" />
                      {tr("Common_NHours", { n: h })}
                    </label>
                  ))}
                </span>
              )}
            </div>
            <div
              className="mx-2.5 mb-2.5 min-h-0 flex-1"
              style={{
                background: CHARTS[maximized].kind === "trend" ? undefined : CHART_BG,
              }}
            >
              <Chart key={maximized} def={CHARTS[maximized]} name={CHARTS[maximized].max} />
            </div>
          </ExpandableCard>
          <ExpandableCard title={tr("Overview_PARAMETERS")} testId="card-parameters" className="min-h-0 overflow-auto">
            <div className="mx-2.5 my-[5px]">
              <SimpleTable
                testId="srp-parameters"
                columns={[
                  { header: tr("Overview_PARAMETERS"), weight: 1.6 },
                  { header: tr("Overview_CURRENT"), weight: 0.6 },
                  { header: tr("Overview_OPTIMIZED"), weight: 0.6 },
                  { weight: 0.4 },
                ]}
                rows={PARAMETERS.map(([label, cur, opt, unit]) => ({
                  key: label,
                  cells: [
                    label,
                    <EnsoLabel key="current" name={cur} showUnit={false} />,
                    <EnsoLabel key="optimized" name={opt} showUnit={false} />,
                    <EnsoLabel key="unit" name={unit} tagOf={cur} showValue={false} />,
                  ],
                }))}
              />
            </div>
          </ExpandableCard>

          {!wellName && <ErrorOverlayScreen message="No SRP well selected." />}
        </div>
      </WellScope>
    </EnsoView>
  );
}

function WellTestRow({ icon, label, name }: { icon: ReactNode; label: string; name: string }) {
  return (
    <>
      <span className="mt-[5px] flex items-center">
        {icon}
        {label}
      </span>
      <span className="ml-[50px] mt-[5px]">
        <EnsoLabel name={name} showUnit={false} />
      </span>
      <span className="ml-2.5 mt-[5px]">
        <EnsoLabel name={`${name.replace(/Label$/, "")}UnitLabel`} tagOf={name} showValue={false} />
      </span>
    </>
  );
}

function Chart({ def, name }: { def: ChartDef; name: string }) {
  if (def.kind === "trend") return <EnsoTrend name={name} height="100%" />;
  if (def.kind === "dynagraph") return <EnsoDynagraph name={name} title={tx(def.title)} height="100%" />;
  return <EnsoArrayPlot name={name} title={def.title} isSplineEnabled={false} height="100%" />;
}
