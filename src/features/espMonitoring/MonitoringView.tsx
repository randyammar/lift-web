import { tokenColor } from "@ds/theme/tokens";
import { useMemo, type ReactNode } from "react";
import { EnsoView, WellScope } from "@/enso/context";
import { EnsoLabel } from "@/enso/EnsoLabel";
import { EnsoArrayPlot } from "@/enso/charts/EnsoArrayPlot";
import { SimpleTable } from "@ds/components/simple-table";
import { ErrorOverlayScreen } from "@/components/enso/ErrorOverlayScreen";
import { useViewMenuItems, useViewTitle, type FrameMenuItem } from "@/shell/frameContext";
import { useShellNavigation } from "@/shell/navigation";
import { useWindowActions } from "@/shell/windows";
import { MODULES } from "@/shell/modules";
import { captureChart, reportImages } from "../reports/chartCapture";
import { AssetTypes, useSelectedWellOfType } from "../common/assets";
import { DurationPolarChart } from "../common/DurationPolarChart";
import { EspDiagram } from "../overview/prediction/shared";
import { ExpandableCard } from "@ds/components/expandable-card";
import { StatusMessageView, statusWindowTitle } from "../overview/prediction/StatusMessageView";
import { useTranslation } from "react-i18next";
import { lk } from "@/lib/languages";

const VIEW = "Enso.Sole.Lift.ESP.Monitoring.UI.MonitoringView";
const ESP = [AssetTypes.ESP_WELL];
const CHART_BG = tokenColor("muted", 0.35); // chart panels (WPF #DD333333)

/** MonitoringViewModel.Title. */
export function espMonitoringTitle(wellName: string, displayName: string) {
  if (displayName.trim() && displayName !== wellName) return `${displayName}   |   ${wellName}   |   ESP Well Monitoring`;
  if (wellName.trim()) return `${wellName}   |   ESP Well Monitoring`;
  return "ESP Well Monitoring";
}

function SubHeader({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={`border-b-[0.5px] border-border py-1 text-[12px] font-semibold text-foreground ${className ?? ""}`}>{children}</div>;
}

/** label → EnsoLabel rows (LabelText + a value control, unit shown unless configured otherwise). */
function Rows({ rows, valueClass }: { rows: [string, string][]; valueClass?: string }) {
  const { t } = useTranslation();
  return (
    <>
      {rows.map(([label, name]) => (
        <div key={name} className="contents">
          <span className="py-px">{t(label)}</span>
          <span className={valueClass}>
            <EnsoLabel name={name} />
          </span>
        </div>
      ))}
    </>
  );
}

/**
 * Enso.Sole.Lift.ESP.Monitoring.UI.MonitoringView ("ESP Well Monitoring"): pump values, intake / discharge
 * table and pump curve; protector, cable and equipment; motor values, motor loading curve and the current /
 * intake pressure polar charts; the ESP diagram call-outs. The WPF view's value-coloured backgrounds are
 * never applied (their ValueChanged handlers are commented out), so none are shown here either.
 */
export default function MonitoringView() {
  const { t } = useTranslation();
  const well = useSelectedWellOfType(ESP);
  const wellName = well?.name ?? "";
  const nav = useShellNavigation();
  const windows = useWindowActions();
  useViewTitle(espMonitoringTitle(wellName, well?.displayName ?? ""));

  const menu: FrameMenuItem[] = useMemo(
    () => [
      {
        icon: "DocumentIcon",
        toolTip: "Generate Report",
        // GenerateAndViewReportCommandExecute: [well, PumpCurve bitmap, MotorCurve bitmap] → module view 1.
        onClick: () => {
          if (!wellName) return;
          reportImages.set("esp-monitoring", wellName, [captureChart("PumpCurve"), captureChart("MotorCurve")]);
          nav.loadModuleView(MODULES.ESP_MONITORING, 1, { Well: wellName });
        },
      },
      {
        icon: "",
        image: "/lift/icons/monitoring.png",
        toolTip: "View Status",
        onClick: () => wellName && windows.open(statusWindowTitle(wellName, "monitoring"), () => <StatusMessageView well={wellName} kind="monitoring" />, { width: 800, height: 500 }),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [wellName],
  );
  useViewMenuItems(menu);

  return (
    <EnsoView type={VIEW}>
      <WellScope well={wellName || null}>
        {/* Even padding and gaps between the cards; minimum sizes so a small window scrolls instead of squeezing. */}
        <div className="relative grid h-full min-h-[880px] grid-cols-[minmax(1000px,1fr)_auto] grid-rows-[1fr_1fr] gap-2.5 p-2.5 text-foreground" data-testid="esp-monitoring">
          {/* Pump / protector + cable / equipment */}
          <div className="grid min-h-0 grid-cols-[2.5fr_1fr] grid-rows-[auto_1fr] gap-2.5">
            <ExpandableCard title={t("EspMonitoring_PUMP")} testId="card-pump" className="row-span-2 min-h-0">
              <div className="mx-2.5 mb-2.5 mt-[5px] grid h-[calc(100%-15px)] grid-cols-[1fr_2fr] grid-rows-[auto_1fr]">
                <SubHeader className="col-span-2">{t("EspMonitoring_PUMP")}</SubHeader>
                <div className="mr-[5px] mt-[5px] min-h-0 overflow-auto">
                  <div className="grid grid-cols-[1fr_0.75fr_0.6fr_0.6fr] items-center">
                    {(
                      [
                        [lk("EspMonitoring_Frequency"), "Frequency"],
                        [lk("EspMonitoring_ThroughPumpFlowrate"), "Flowrate"],
                        [lk("EspMonitoring_Lift"), "Lift"],
                        [lk("EspMonitoring_Power"), "Power"],
                        [lk("EspMonitoring_Efficiency"), "Efficiency"],
                      ] as const
                    ).map(([label, name]) => (
                      <div key={name} className="contents">
                        <span className="py-px">{t(label)}</span>
                        <span />
                        <span className="col-span-2">
                          <EnsoLabel name={name} />
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-5">
                    <SimpleTable
                      testId="intake-discharge"
                      columns={[
                        { header: t("EspMonitoring_IntakeDischarge"), weight: 1.4 },
                        { header: t("EspMonitoring_Intake") },
                        { header: t("EspMonitoring_Discharge") },
                        { weight: 0.8 },
                      ]}
                      rows={(
                        [
                          [lk("EspMonitoring_Pressure"), "IntakePressure", "DischargePressure", "IntakePressureUnit"],
                          [lk("EspMonitoring_Temperature"), "IntakeTemperature", "DischargeTemperature", "IntakeTemperatureUnit"],
                          [lk("EspMonitoring_TotalRate"), "IntakeTotalRate", "DischargeTotalRate", "IntakeTotalRateUnit"],
                          [lk("EspMonitoring_FreeGasRate"), "IntakeFreeGasRate", "DischargeFreeGasRate", "IntakeFreeGasRateUnit"],
                          [lk("EspMonitoring_GasVoidFraction"), "IntakeGasVoidFraction", null, "IntakeGasVoidFractionUnit"],
                        ] as const
                      ).map(([label, intake, discharge, unit]) => ({
                        key: label,
                        cells: [
                          t(label),
                          <EnsoLabel key="intake" name={intake} showUnit={false} />,
                          discharge ? <EnsoLabel key="discharge" name={discharge} showUnit={false} /> : <span key="discharge" className="px-[5px]">-</span>,
                          <EnsoLabel key="unit" name={unit} showValue={false} />,
                        ],
                      }))}
                    />
                  </div>
                </div>
                <div className="mt-2.5 min-h-0" style={{ background: CHART_BG }}>
                  <EnsoArrayPlot name="PumpCurve" title={t("Common_PumpCurve")} isSplineEnabled seriesColors="chart-2, danger, success" height="100%" />
                </div>
              </div>
            </ExpandableCard>
            <ExpandableCard title={`${t("EspMonitoring_PROTECTOR")} / ${t("EspMonitoring_CABLE")}`} testId="card-protector" className="min-h-0 overflow-auto">
              <div className="mx-2.5 mb-2.5 mt-[5px]">
                <SubHeader>{t("EspMonitoring_PROTECTOR")}</SubHeader>
                <div className="grid grid-cols-[2fr_1fr] items-center">
                  <Rows
                    rows={[
                      [lk("EspMonitoring_ThrustLoadRatio"), "ThrustLoadRatio"],
                      [lk("EspMonitoring_ShaftLoadRatio"), "ShaftLoadRatio"],
                    ]}
                  />
                </div>
                <SubHeader className="mt-2.5">{t("EspMonitoring_CABLE")}</SubHeader>
                <div className="mb-[5px] grid grid-cols-[2fr_1fr] items-center">
                  <Rows
                    rows={[
                      [lk("EspMonitoring_OperatingCurrent"), "OperatingCurrent"],
                      [lk("EspMonitoring_CurrentRatio"), "CurrentRatio"],
                      [lk("EspMonitoring_OperatingTemperature"), "OperatingTemperature"],
                    ]}
                  />
                </div>
              </div>
            </ExpandableCard>
            <ExpandableCard title={t("EspMonitoring_EQUIPMENT")} testId="card-equipment" className="min-h-0 overflow-auto">
              <div className="mx-2.5 mb-2.5 mt-[5px]">
                <SubHeader>{t("EspMonitoring_EQUIPMENT")}</SubHeader>
                <div className="grid grid-cols-[2fr_1fr] items-center">
                  {(
                    [
                      [lk("EspMonitoring_Pump"), "Pump"],
                      [lk("EspMonitoring_Protector"), "Protector"],
                      [lk("EspMonitoring_Motor"), "Motor"],
                    ] as const
                  ).map(([label, name]) => (
                    <div key={name} className="contents">
                      <span className="py-px">{t(label)}</span>
                      <EnsoLabel name={name} showUnit={false} />
                    </div>
                  ))}
                  {(
                    [
                      [lk("EspMonitoring_CasingSize"), "CasingSize1", "CasingSize2"],
                      [lk("EspMonitoring_TubingSize"), "TubingSize1", "TubingSize2"],
                    ] as const
                  ).map(([label, a, b]) => (
                    <div key={label} className="contents">
                      <span className="py-px">{t(label)}</span>
                      <span className="flex items-center">
                        <EnsoLabel name={a} />
                        <span>, </span>
                        <EnsoLabel name={b} />
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </ExpandableCard>
          </div>

          {/* ESP diagram */}
          <ExpandableCard title={t("EspOptimization_EspDiagram")} testId="card-diagram" className="row-span-2 min-h-0 overflow-auto">
            <div className="relative flex min-h-full min-w-max items-center justify-center">
              <EspDiagram />
            </div>
          </ExpandableCard>

          {/* Motor */}
          <ExpandableCard title={t("EspMonitoring_MOTOR")} testId="card-motor" className="min-h-0">
            <div className="mx-2.5 mb-2.5 mt-[5px] grid h-[calc(100%-15px)] grid-cols-[0.82fr_1.67fr_1fr] grid-rows-[auto_1fr]">
              <SubHeader className="col-span-3">{t("EspMonitoring_MOTOR")}</SubHeader>
              <div className="mr-[5px] mt-[5px] min-h-0 overflow-auto">
                <div className="grid grid-cols-[1fr_0.6fr_0.6fr_0.6fr] items-center">
                  {(
                    [
                      [lk("EspMonitoring_LoadingRatio"), "LoadingRatio"],
                      [lk("EspMonitoring_VoltageUnbalance"), "VoltageUnbalance"],
                      [lk("EspMonitoring_Speed"), "Speed"],
                      [lk("EspMonitoring_Efficiency"), "MotorEfficiency"],
                      [lk("EspMonitoring_PowerFactor"), "PowerFactor"],
                      [lk("EspMonitoring_MotorTemperature"), "MotorTemperature"],
                    ] as const
                  ).map(([label, name]) => (
                    <div key={name} className="contents">
                      <span className="py-px">{t(label)}</span>
                      <span />
                      <span className="col-span-2">
                        <EnsoLabel name={name} />
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="mr-2.5 mt-2.5 min-h-0" style={{ background: CHART_BG }}>
                <EnsoArrayPlot name="MotorCurve" title={t("EspMonitoring_MotorLoadingCurve")} isSplineEnabled height="100%" />
              </div>
              <div className="mt-2.5 grid min-h-0 grid-rows-2">
                <DurationPolarChart name="CurrentChart" caption={t("Common_AmpsCurve")} title={t("Common_Current")} seriesColors="chart-1" group="CurrentChartDuration" className="mb-2.5" />
                <DurationPolarChart name="IntakePressureChart" caption={t("EspMonitoring_IntakePressure")} title={t("EspMonitoring_IntakePressure")} seriesColors="chart-2" group="IntakePressureChartDuration" radiosBottom={5} />
              </div>
            </div>
          </ExpandableCard>

          {!wellName && <ErrorOverlayScreen message="No ESP well selected." />}
        </div>
      </WellScope>
    </EnsoView>
  );
}
