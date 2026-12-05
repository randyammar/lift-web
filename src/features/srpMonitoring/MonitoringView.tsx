import { tokenColor } from "@ds/theme/tokens";
import { useMemo, type ReactNode } from "react";
import { EnsoView, WellScope } from "@/enso/context";
import { EnsoLabel } from "@/enso/EnsoLabel";
import { EnsoArrayPlot } from "@/enso/charts/EnsoArrayPlot";
import { EnsoDynagraph } from "@/enso/charts/EnsoDynagraph";
import { ToggleSwitchSetpoint } from "@/enso/ToggleSwitchSetpoint";
import { ErrorOverlayScreen } from "@/components/enso/ErrorOverlayScreen";
import { useViewMenuItems, useViewTitle, type FrameMenuItem } from "@/shell/frameContext";
import { useShellNavigation } from "@/shell/navigation";
import { MODULES } from "@/shell/modules";
import { useSelectedAssets } from "@/shell/selection";
import { AssetTypes, useAssets, useSelectedWellOfType } from "../common/assets";
import { captureChart, reportImages } from "../reports/chartCapture";
import { useTranslation } from "react-i18next";
import { ExpandableCard } from "@ds/components/expandable-card";

const SRP = [AssetTypes.SRP_WELL];
type PairDef = [string, string, boolean?];
const CHART_BG = tokenColor("muted", 0.35); // chart panels (WPF #DD333333)

/** MonitoringViewModel.Title (the well name, not its display name). */
export const srpMonitoringTitle = (wellName: string) => (wellName ? `SRP Well Monitoring (${wellName})` : "SRP Well Monitoring");

/** A label / value grid of two pairs per row (Auto, *, Auto, *); `unit: false` hides the unit. */
function Pairs({ left, right }: { left: PairDef[]; right: PairDef[] }) {
  const rows = Math.max(left.length, right.length);
  return (
    <div className="grid grid-cols-[auto_1fr_auto_1fr] items-center gap-x-1">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="contents">
          {[left[i], right[i]].map((pair, j) =>
            pair ? (
              <div key={j} className="contents">
                <span className="py-px pr-1 text-foreground">{pair[0]}</span>
                <EnsoLabel name={pair[1]} showUnit={pair[2] !== false} />
              </div>
            ) : (
              <div key={j} className="contents">
                <span />
                <span />
              </div>
            ),
          )}
        </div>
      ))}
    </div>
  );
}

/** A titled ExpandableCard (pr-7 on the title keeps it clear of the expand icon). */
function Panel({ title, children, className, bodyClassName }: { title: ReactNode; children: ReactNode; className?: string; bodyClassName?: string }) {
  return (
    <ExpandableCard title={typeof title === "string" ? title : undefined} className={`flex min-h-0 flex-col p-2.5 ${className ?? ""}`}>
      <div className="mb-[5px] border-b border-border py-0.5 pr-7 font-semibold">{title}</div>
      <div className={`min-h-0 flex-1 overflow-auto ${bodyClassName ?? ""}`}>{children}</div>
    </ExpandableCard>
  );
}

/** PcpViewModel.Title. */
export const pcpTitle = (wellName: string) => (wellName ? `PCP Well (${wellName})` : "PCP Well");

export type RodPumpVariant = {
  view: string;
  testId: string;
  title: (well: string) => string;
  headers: [string, string, string, string];
  charts: [string, string, string];
  wellLeft: PairDef[];
  wellRight: PairDef[];
  pumpEfficiencyLabel: string;
  report: boolean;
  /** PCP looks only at the first selected asset (it must be an SRP well); SRP takes the first SRP well selected. */
  firstOnly: boolean;
};

export const SRP_VARIANT: RodPumpVariant = {
  view: "Enso.Sole.Lift.SRP.Monitoring.UI.MonitoringView",
  testId: "srp-monitoring",
  title: srpMonitoringTitle,
  headers: ["WELL DATA", "PUMP DATA", "CONTROL", "EFFICIENCY DATA"],
  charts: ["DYNAGRAPH", "POLISHED ROD MOTION", "GEAR BOX TORQUE"],
  wellLeft: [
    ["Well Name", "WellName", false],
    ["Producing Method", "ProducingMethod", false],
    ["Designation", "Designation"],
    ["Latest Test Date", "LatestTestDate", false],
    ["Oil Rate", "OilRate"],
    ["Water Rate", "WaterRate"],
    ["Water-Oil Ratio", "WaterOilRatio"],
  ],
  wellRight: [
    ["Water Cut", "WaterCut"],
    ["Casing Inner Diameter", "CasingInnerDiameter"],
    ["Casing Outer Diameter", "CasingOuterDiameter"],
    ["Casing Weight", "CasingWeight"],
    ["Tubing Inner Diameter", "TubingInnerDiameter"],
    ["Tubing Outer Diameter", "TubingOuterDiameter"],
    ["Tubing Weight", "TubingWeight"],
  ],
  pumpEfficiencyLabel: "Pump Volumetric Efficiency",
  report: true,
  firstOnly: false,
};

/** Enso.Sole.Lift.PCP.UI.PcpView: SRP Monitoring's layout with its own headers, well data and efficiency label. */
export const PCP_VARIANT: RodPumpVariant = {
  view: "Enso.Sole.Lift.PCP.UI.PcpView",
  testId: "pcp-view",
  title: pcpTitle,
  headers: ["Well Data", "Pump Data", "Control", "Efficiency Data"],
  charts: ["Dynagraph", "Polished Rod Motion", "Gear Box Torque"],
  wellLeft: [
    ["Well Name", "WellName", false],
    ["Producing Method", "ProducingMethod", false],
    ["Latest Test Date", "LatestTestDate", false],
    ["Oil Rate", "OilRate"],
    ["Water Rate", "WaterRate"],
    ["Water-Oil Ratio", "WaterOilRatio"],
    ["Water Cut", "WaterCut"],
  ],
  wellRight: [
    ["Casing Inner Diameter", "CasingInnerDiameter"],
    ["Casing Outer Diameter", "CasingOuterDiameter"],
    ["Casing Weight", "CasingWeight"],
    ["Tubing Inner Diameter", "TubingInnerDiameter"],
    ["Tubing Outer Diameter", "TubingOuterDiameter"],
    ["Tubing Weight", "TubingWeight"],
  ],
  pumpEfficiencyLabel: "Pump Efficiency",
  // Its Generate Report menu item and summary report view are commented out in WPF.
  report: false,
  firstOnly: true,
};

/** PcpViewModel.GetSelectedWellNameFromDataCenter: the first selected asset, only when it is an SRP well. */
function useFirstSelectedSrp() {
  const { data } = useAssets();
  const selected = useSelectedAssets();
  return useMemo(() => {
    const first = selected[0] ? data?.find((a) => a.name === selected[0]) : undefined;
    return first && first.assetTypeId === AssetTypes.SRP_WELL ? first : null;
  }, [data, selected]);
}

/**
 * Enso.Sole.Lift.SRP.Monitoring.UI.MonitoringView ("SRP Well Monitoring") and Enso.Sole.Lift.PCP.UI.PcpView ("PCP
 * Well"): well data, pump data, control (pump switch) and efficiency data; the dynagraph, polished rod motion and
 * gear box torque charts.
 */
export function RodPumpView({ variant }: { variant: RodPumpVariant }) {
  const { t } = useTranslation();
  const byType = useSelectedWellOfType(SRP);
  const first = useFirstSelectedSrp();
  const well = variant.firstOnly ? first : byType;
  const wellName = well?.name ?? "";
  const nav = useShellNavigation();
  useViewTitle(variant.title(wellName));
  const menu: FrameMenuItem[] = useMemo(
    () =>
      !variant.report
        ? []
        : [
      {
        icon: "DocumentIcon",
        toolTip: "Generate Report",
        // GenerateAndViewReportCommandExecute: [well, Dynagraph, GearBoxTorque, Motion bitmaps] → module view 1.
        onClick: () => {
          if (!wellName) return;
          reportImages.set("srp-monitoring", wellName, [captureChart("DynagraphPlot"), captureChart("GearBoxTorquePlot"), captureChart("MotionPlot")]);
          nav.loadModuleView(MODULES.SRP_MONITORING, 1, { Well: wellName });
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [wellName, variant],
  );
  useViewMenuItems(menu);

  return (
    <EnsoView type={variant.view}>
      <WellScope well={wellName || null}>
        <div className="relative grid h-full min-h-[820px] grid-cols-3 grid-rows-[1fr_2fr] text-foreground" data-testid={variant.testId}>
          <Panel title={variant.headers[0]} className="mb-[5px] mr-[5px]">
            <Pairs left={variant.wellLeft} right={variant.wellRight} />
          </Panel>
          <Panel title={variant.headers[1]} className="mb-[5px] mr-[5px]">
            <Pairs
              left={[
                ["Pump Name", "PumpName", false],
                ["Pump Type", "PumpType", false],
                ["Controller Vendor", "ControllerVendor", false],
                ["Structure Capacity", "StructureCapacity", false],
                ["Gear Box Reducer Rating", "GearBoxReducerRating"],
              ]}
              right={[
                ["Stroke Speed", "StrokeSpeed"],
                ["Pump Depth", "PumpDepth"],
                ["Fluid Level", "FluidLevel"],
                ["Pump Submergence", "PumpSubmergence"],
                ["Plunger Diameter", "PlungerDiameter"],
              ]}
            />
          </Panel>
          <div className="mb-[5px] grid min-h-0 grid-rows-2">
            <Panel title={variant.headers[2]} className="mb-[5px]">
              <div className="grid grid-cols-2 items-center">
                <span>{t("SrpMonitoring_Pump")}</span>
                <ToggleSwitchSetpoint name="PumpState" />
              </div>
            </Panel>
            <Panel title={variant.headers[3]}>
              <Pairs
                left={[
                  ["Polished Rod Work", "PolishedRodWork"],
                  ["Polished Rod Power", "PolishedRodPower"],
                  ["Motor Power", "MotorPower"],
                ]}
                right={[
                  ["Plunger Theoretical Production", "PlungerTheoreticalProduction"],
                  ["Plunger Actual Production", "PlungerActualProduction"],
                  [variant.pumpEfficiencyLabel, "PumpEfficiency"],
                ]}
              />
            </Panel>
          </div>
          <Panel title={variant.charts[0]} className="col-span-2 mr-[5px]" bodyClassName="overflow-hidden">
            <EnsoDynagraph name="DynagraphPlot" title={variant.charts[0]} height="100%" />
          </Panel>
          <div className="grid min-h-0 grid-rows-2">
            <Panel title={variant.charts[1]} className="mb-[5px]" bodyClassName="overflow-hidden">
              <div className="h-full" style={{ background: CHART_BG }}>
                <EnsoArrayPlot name="MotionPlot" title={variant.charts[1]} isSplineEnabled={false} height="100%" />
              </div>
            </Panel>
            <Panel title={variant.charts[2]} bodyClassName="overflow-hidden">
              <div className="h-full" style={{ background: CHART_BG }}>
                <EnsoArrayPlot name="GearBoxTorquePlot" title={variant.charts[2]} isSplineEnabled={false} height="100%" />
              </div>
            </Panel>
          </div>
          {!wellName && <ErrorOverlayScreen message="No SRP well selected." />}
        </div>
      </WellScope>
    </EnsoView>
  );
}

export default function MonitoringView() {
  return <RodPumpView variant={SRP_VARIANT} />;
}
