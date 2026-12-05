import { useMemo, useState, type ReactNode } from "react";
import { EChart as ReactECharts } from "@ds/charts/EChart";
import { AlarmsViewer } from "@/features/alarms/AlarmsViewer";
import { defineDashboard, type DashboardProps } from "../dashboards";
import { n0 } from "../wellStatus";
import { tokenColor, useTokens, type TokenName } from "@ds/theme/tokens";
import { useTranslation } from "react-i18next";
import { ExpandableCard } from "@ds/components/expandable-card";

const IMG = "/lift/overview";

/**
 * ExecutiveDashboardViewModel's figures. WPF hard-codes them (field initialisers, never loaded from the
 * Director), so the web shows the same constants.
 */
export const EXECUTIVE_FIGURES = {
  actualReturn: 835000,
  returnOnInvestment: 85,
  incrementalProduction: 8500,
  incrementalProductionUnit: "bpd",
  failuresPrevented: 0,
  monthlyVfdOptimizationReturn: 65000,
  monthlyChokeOptimizationReturn: 33000,
} as const;

/** LoadPilotProgressMonth: Feb → 1 … Jul → 6; any other month → 6. */
export function pilotProgressMonth(now: Date): number {
  const m = now.getMonth() + 1;
  return m >= 2 && m <= 7 ? m - 1 : 6;
}

const PILOT_MONTHS = ["FEB", "MAR", "APR", "MAY", "JUN", "JUL"];
/** WPF #55ff0000 — the pilot progress accent, as a token. */
const PILOT: TokenName = "danger";

/**
 * Enso.Sole.Lift.Overview.UI.DashboardV2.ExecutiveDashboardView: ADNOC logo, the return / ROI /
 * incremental production / failures prevented / monthly optimization return tiles, the pilot progress
 * gauge with its month buttons, and the alarms viewer.
 */
export function ExecutiveDashboard(_: DashboardProps) {
  const { t } = useTranslation();
  const f = EXECUTIVE_FIGURES;
  const [month, setMonth] = useState(() => pilotProgressMonth(new Date()));
  const percent = (month / 6) * 100;

  return (
    <div className="grid h-full grid-cols-2 grid-rows-[auto_1fr_1fr] text-foreground" data-testid="executive-dashboard">
      <div className="col-span-2 mb-0.5 flex h-[50px] items-center">
        <img src={`${IMG}/adnoc.png`} alt="" className="ml-2.5 h-[50px] w-[100px] object-contain" />
      </div>

      <div className="mx-2.5 mb-[5px] grid grid-cols-2 gap-2.5">
        <Tile value={` $${n0(f.actualReturn)}`} label={t("Overview_ACTUALRETURN")} icon="growth.png" iconSize={35} iconOpacity={0.7} />
        <Tile value={` ${n0(f.returnOnInvestment)}%`} label={t("Overview_RETURNONINVESTMENT")} icon="growth.png" iconSize={35} iconOpacity={0.7} />
      </div>

      <div className="mb-[5px] mr-[5px] grid grid-cols-[1fr_2fr] grid-rows-2 gap-2.5">
        <Tile
          value={
            <>
              {n0(f.incrementalProduction)}
              <span className="mb-[7px] ml-2.5 self-end text-[16px]">{f.incrementalProductionUnit}</span>
            </>
          }
          label={t("Overview_INCREMENTALPRODUCTION")}
          icon="incremental prevention.png"
          iconSize={30}
          iconOpacity={0.7}
        />
        <Card title={t("Overview_PILOTPROGRESS")} className="row-span-2 items-center">
          <PilotGauge percent={percent} />
          <span className="mb-5 ml-2.5 text-[25px] font-semibold text-foreground"> {n0(percent)}%</span>
          <div className="flex">
            {PILOT_MONTHS.map((label, i) => (
              <div key={label} className="mx-[5px] flex flex-col items-center first:ml-0">
                <button
                  title={label}
                  aria-label={`Pilot month ${label}`}
                  aria-pressed={month === i + 1}
                  className="h-2.5 w-[75px] rounded-full border border-border transition-colors"
                  style={{ background: month === i + 1 ? tokenColor(PILOT, 0.6) : tokenColor("muted") }}
                  onClick={() => setMonth(i + 1)}
                />
                <span className="mt-[5px] text-[15px] font-light">{label}</span>
              </div>
            ))}
          </div>
          <div className="mx-[50px] mb-[30px] mt-5 self-stretch border-t-[0.5px] border-border">
            <div className="mt-2.5 text-center text-[16px] font-semibold text-muted-foreground">{t("Overview_PILOTPROGRESS")}</div>
          </div>
        </Card>
        <Tile value={n0(f.failuresPrevented)} label={t("Overview_FAILURESPREVENTED")} icon="prevention.png" iconSize={30} iconOpacity={0.7} />
      </div>

      <div className="mx-2.5 mb-[5px] mt-2.5 grid grid-cols-2 gap-2.5">
        <Tile value={` $${n0(f.monthlyVfdOptimizationReturn)}`} label={t("Overview_MONTHLYVFDOPTIMIZATIONRETURN")} icon="optimization.png" iconSize={35} iconOpacity={0.8} />
        <Tile value={` $${n0(f.monthlyChokeOptimizationReturn)}`} label={t("Overview_MONTHLYCHOKEOPTIMIZATIONRETURN")} icon="optimization.png" iconSize={35} iconOpacity={0.8} />
      </div>

      <Card title={t("Common_Alarms")} className="mb-[5px] mr-[5px] mt-2.5 min-h-0 overflow-hidden">
        {/* AlarmsViewerView IsGroupPanelVisible=False AreTabsVisible=False AreExportButtonsVisible=False */}
        <AlarmsViewer showGroupPanel={false} showTabs={false} showExportButtons={false} />
      </Card>
    </div>
  );
}

function Card({ className, children, title, expandable = true }: { className?: string; children: ReactNode; title?: string; expandable?: boolean }) {
  return (
    <ExpandableCard title={title} expandable={expandable} className={`flex min-h-0 flex-col ${className ?? ""}`}>
      {children}
    </ExpandableCard>
  );
}

function Tile({ value, label, icon, iconSize, iconOpacity }: { value: ReactNode; label: string; icon: string; iconSize: number; iconOpacity: number }) {
  return (
    <Card expandable={false} className="justify-center">
      <div className="flex justify-center">
        <span className="ml-2.5 flex whitespace-pre text-[35px] font-semibold leading-none text-chart-5">{value}</span>
      </div>
      <div className="mx-10 my-[5px] border-t-[0.5px] border-border" />
      <div className="mt-2.5 text-center text-[16px] font-semibold text-muted-foreground">{label}</div>
      <TileIcon src={`${IMG}/${encodeURI(icon)}`} size={iconSize} opacity={iconOpacity} />
    </Card>
  );
}

/** The black WPF tile icons, drawn as a mask in the theme's foreground colour so they stay visible in dark mode. */
function TileIcon({ src, size, opacity }: { src: string; size: number; opacity: number }) {
  const mask = `url("${src}")`;
  return (
    <span
      aria-hidden
      className="mx-auto mt-2.5 block shrink-0 bg-foreground"
      style={{ width: size, height: size, opacity, maskImage: mask, WebkitMaskImage: mask, maskSize: "contain", WebkitMaskSize: "contain", maskRepeat: "no-repeat", WebkitMaskRepeat: "no-repeat", maskPosition: "center", WebkitMaskPosition: "center" }}
    />
  );
}

/** RadSemicircleNorthGauge 0–100 (major tick 20): light grey track, needle, bar indicator and labels in #55ff0000. */
function PilotGauge({ percent }: { percent: number }) {
  const { resolve, version } = useTokens();
  const red = resolve(PILOT, 0.6);
  const track = resolve("muted");
  const option = useMemo(
    () => ({
      animation: true,
      series: [
        {
          type: "gauge",
          startAngle: 180,
          endAngle: 0,
          min: 0,
          max: 100,
          splitNumber: 5,
          radius: "95%",
          center: ["50%", "80%"],
          axisLine: { lineStyle: { width: 8, color: [[1, track]] } },
          progress: { show: true, width: 8, roundCap: true, itemStyle: { color: red } },
          pointer: { width: 6, itemStyle: { color: red, borderColor: track, borderWidth: 1 } },
          anchor: { show: true, size: 14, itemStyle: { color: red, borderColor: track, borderWidth: 1 } },
          axisTick: { show: false },
          splitLine: { length: 10, lineStyle: { color: red, width: 2 } },
          axisLabel: { color: red, distance: 14, fontSize: 12 },
          detail: { show: false },
          data: [{ value: percent }],
        },
      ],
    }),
    [percent, version], // eslint-disable-line react-hooks/exhaustive-deps
  );
  return (
    <div className="mt-[30px] h-[180px] w-[300px]" data-testid="pilot-gauge">
      <ReactECharts option={option} style={{ height: "100%", width: "100%" }} />
    </div>
  );
}

defineDashboard("executive", ExecutiveDashboard);
