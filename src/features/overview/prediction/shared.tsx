import { useTokens } from "@ds/theme/tokens";
import { cn } from "@ds/utils/cn";
import { LegendItem } from "@ds/components/display";
import { PRODUCTION_SERIES } from "../productionPalette";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { EChart as ReactECharts } from "@ds/charts/EChart";
import { formatNumber } from "@/enso/dotnetFormat";
import { EnsoLabel } from "@/enso/EnsoLabel";
import { CircularBar, progressColor, RING_STOPS } from "@/components/enso/CircularBar";
import { fpiState, fpsDateText, twoDigits } from "./espPredictionModel";
import { useTranslation } from "react-i18next";
import { tx } from "@/lib/i18n";

const IMG = "/lift/overview";

/** ShadowBorder: white, WhiteSmoke top line, light drop shadow. */
export function Shadow({ className, children }: { className?: string; children: ReactNode }) {
  // cn (tailwind-merge) so a caller's overflow-auto replaces overflow-hidden instead of losing to it in the CSS order.
  return <div className={cn("overflow-hidden rounded-xl border border-border bg-card shadow-sm", className)}>{children}</div>;
}

export function useBoxHeight<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [h, setH] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setH(el.clientHeight));
    ro.observe(el);
    setH(el.clientHeight);
    return () => ro.disconnect();
  }, []);
  return [ref, h] as const;
}

/** The well name header and FPI (FpsDataTemplateSelector) / confidence / last updated rows. */
export function WellFpiBox({
  icon,
  name,
  fpi,
  confidence,
  fpsDate,
  confidenceMargin = 5,
  children,
}: {
  icon: string;
  name: string;
  fpi: number;
  confidence: number;
  fpsDate: Date;
  confidenceMargin?: number;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const state = fpiState(fpi);
  return (
    <div className="mx-5 flex h-full flex-col justify-center">
      <div className="mt-[5px] flex items-center justify-center border-b border-border bg-muted px-[15px] py-0.5">
        <img src={`${IMG}/${icon}`} alt="" className="h-8 w-8" />
        <span className="ml-2.5 self-end whitespace-nowrap text-[32px] font-semibold">{name}</span>
      </div>
      <div className="grid grid-cols-[1.2fr_1fr] items-center">
        <span className="self-end text-[24px] font-semibold">{t("Overview_FPI")}</span>
        <div className="row-span-2 ml-[35px] flex items-center" data-testid="fpi-state">
          <img
            src={`${IMG}/${state === "ok" ? "check-mark" : state === "warning" ? "warning" : "exclamation-mark"}.png`}
            alt=""
            className="h-[30px] w-[30px]"
          />
          <span
            className={`ml-[5px] font-bold ${state === "ok" ? "text-[25px] text-success" : state === "warning" ? "text-[20px] text-warning" : "text-[20px] text-danger"}`}
          >
            {state === "ok" ? "OK" : state === "warning" ? "Warning" : "Failure"}
          </span>
        </div>
        <span className="w-[100px] self-start text-[11px]">{t("Overview_FailurePredictionIndex")}</span>
        <span className="text-[11px]" style={{ marginTop: confidenceMargin }}>
          {t("Overview_Confidence")}{" "}
        </span>
        <span className="ml-[35px]" style={{ marginTop: confidenceMargin }}>
          <span className="font-semibold">{confidence}</span>%
        </span>
        <span className="text-[11px]">{t("Overview_LastUpdated")} </span>
        <span className="ml-[35px] text-[12px] font-semibold">{fpsDateText(fpsDate)}</span>
        {children}
      </div>
    </div>
  );
}

/** RadialChart2: full ring in PredictedRunlifeColor, "Age", "Remaining Runlife", "{n} days" (GradientLabel at progress 0). */
export function RunlifeRing({ color, age, days, size }: { color: string; age: string | null; days: number; size: number }) {
  const { t } = useTranslation();
  return (
    <CircularBar color={color} percent={100} size={size} testId="runlife-ring">
      <div className="text-[12px]" style={{ color: progressColor(0, RING_STOPS) }}>
        <div className="text-info">{t("Overview_Age", { age: age ?? "" })}</div>
        <div className="mt-2.5 font-semibold text-foreground">{t("Overview_RemainingRunlife")}</div>
        <div className="mt-[5px] text-[14px] font-semibold">{t("Overview_NDays", { n: days })}</div>
      </div>
    </CircularBar>
  );
}

/** RadialChart1: the data integrity ring. */
export function IntegrityRing({ color, value, size }: { color: string; value: number; size: number }) {
  const { t } = useTranslation();
  return (
    <CircularBar color={color} percent={value} size={size} testId="integrity-ring">
      <div style={{ color: progressColor(value, RING_STOPS) }}>
        <div className="text-[12px] font-bold text-muted-foreground">{t("Overview_DataIntegrity")}</div>
        <div className="mt-2.5 text-[14px] font-semibold text-success">{twoDigits(value)}%</div>
      </div>
    </CircularBar>
  );
}

export type Bars = {
  categories: string[];
  oil: number[];
  opportunity: number[];
  water: number[];
  additionalWater: number[];
};

/** PRODUCTION RATES: horizontal stacked SciChart columns (Oil, Opportunity, Water, Water+) with "#,###" labels. */
export function ProductionRates({
  bars,
  yTitle,
  headerBorder,
}: {
  bars: Bars;
  yTitle: string;
  headerBorder?: boolean;
}) {
  const { t } = useTranslation();
  const { resolve, version } = useTokens();
  const option = useMemo(() => {
    const label = {
      show: true,
      fontSize: 11.3,
      formatter: (p: { value: number }) => formatNumber(p.value, "#,###") ?? "",
    };
    const series = PRODUCTION_SERIES.map((s) => ({
      type: "bar",
      stack: "Values",
      name: tx(s.label),
      data: bars[s.key],
      barWidth: "70%",
      itemStyle: { color: resolve(s.token, 0.85), borderColor: resolve("card"), borderWidth: 1 },
      label,
    }));
    return {
      animation: false,
      grid: { left: 115, right: 15, top: 5, bottom: 50 },
      yAxis: {
        type: "category",
        inverse: true,
        data: bars.categories,
        axisLabel: { fontSize: 11 },
        axisTick: { show: true },
      },
      xAxis: {
        type: "value",
        name: yTitle,
        nameLocation: "middle",
        nameGap: 22,
        minInterval: 1,
        axisLabel: {
          formatter: (v: number) => formatNumber(v, "#,###") ?? "",
        },
        splitLine: { show: false },
      },
      series,
    };
  }, [bars, yTitle, version]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="relative flex min-h-0 min-w-0 flex-col overflow-hidden" data-testid="production-rates">
      <span className={`mx-[5px] mt-0.5 text-[12px] font-semibold ${headerBorder ? "border-b border-border" : ""}`}>{t("Overview_PRODUCTIONRATES")}</span>
      <div className="min-h-0 flex-1 px-[5px] pb-2.5">
        <ReactECharts option={option} notMerge style={{ height: "100%", width: "100%" }} />
      </div>
      <div className="absolute bottom-2 left-[5px] flex items-center gap-3 rounded-md border border-border/70 bg-popover/80 px-2 py-1">
        {PRODUCTION_SERIES.map((s) => (
          <LegendItem key={s.key} token={s.token} label={tx(s.label)} />
        ))}
      </div>
    </div>
  );
}

/**
 * A diagram call-out: WPF centres it and moves it by half its Margin (left − right, top − bottom).
 * `centerX`: absolutely placed around the centre. Otherwise it shares the diagram's grid cell (as in the WPF Grid),
 * left-aligned at `x`, so its offset and width count towards the diagram's size and the panel can scroll to it.
 */
export function Callout({
  x,
  y,
  minWidth,
  width,
  children,
  centerX,
}: {
  x: number;
  y: number;
  minWidth: number;
  width?: number;
  children: ReactNode;
  centerX?: boolean;
}) {
  return (
    <div
      className={cn("border border-border bg-card text-[11px] text-foreground", centerX && "absolute")}
      style={
        centerX
          ? { left: `calc(50% + ${x}px)`, top: `calc(50% + ${y}px)`, transform: "translate(-50%, -50%)", minWidth, width }
          : { gridArea: "1 / 1", justifySelf: "start", alignSelf: "center", marginLeft: x, transform: `translateY(${y}px)`, minWidth, width }
      }
    >
      {children}
    </div>
  );
}

export function CalloutHeader({ text, padding = "pl-0.5" }: { text: string; padding?: string }) {
  return <div className={`border-b-[0.5px] border-border bg-primary/10 font-semibold ${padding}`}>{text}</div>;
}

/**
 * Call-out positions (Margin-derived offsets from the diagram's centre) of the views that show ESPdiagram_new.png.
 * `imageLeft` pins the picture so the pump body (65 / 69 px into the 775 / 825 px picture, 20 px wide) sits in the
 * gap between the Discharge call-out's right edge and the right-hand call-outs, whatever the labels' widths.
 */
const DIAGRAM_LAYOUTS = {
  // EspPredictionView and the ESP Monitoring view: 825 px image, call-outs at x 108 (discharge 10, 61 wide).
  standard: { imageClass: "mb-2.5 mr-2.5 mt-[5px] h-[825px]", imageLeft: 20, x: 108, dischargeX: 10, upstream: -350, tubing: -95, pump: 105, intake: 225, protector: 287.5, motor: 360 },
  // The ESP Optimization view: 775 px image, call-outs at x 120 (discharge 22, 61 wide).
  optimization: { imageClass: "mb-2.5 mr-2.5 h-[775px]", imageLeft: 37, x: 120, dischargeX: 22, upstream: -335, tubing: -85, pump: 105, intake: 205, protector: 265, motor: 337.5 },
} as const;

/** A call-out value (declared outside EspDiagram so its labels keep their state across renders). */
function L({ name }: { name: string }) {
  return <EnsoLabel name={name} className="pl-0.5 text-foreground" />;
}

/**
 * ESPdiagram_new.png with the label call-outs the ESP views put on it (only EspPredictionView has
 * ImageMotorLabel5).
 */
export function EspDiagram({ motorLabel5, layout = "standard" }: { motorLabel5?: boolean; layout?: keyof typeof DIAGRAM_LAYOUTS }) {
  const { t } = useTranslation();
  const l = DIAGRAM_LAYOUTS[layout];
  // The call-outs are placed from the picture's own box, so they stay on it however wide or tall the panel is.
  return (
    <div className="relative grid shrink-0" data-testid="esp-diagram">
      <img src="/lift/overview/ESPdiagram_new.png" alt="" className={`${l.imageClass} w-auto`} style={{ gridArea: "1 / 1", justifySelf: "start", alignSelf: "center", marginLeft: l.imageLeft }} />
      <Callout x={l.x} y={l.upstream} minWidth={75}>
        <CalloutHeader text="Upstream" />
        <L name="UpstreamPressureLabel1" />
        <CalloutHeader text="Downstream" />
        <L name="DownstreamPressureLabel2" />
      </Callout>
      <Callout x={l.x} y={l.tubing} minWidth={61}>
        <CalloutHeader text="Tubing" />
        <L name="ImageTubingLabel1" />
        <L name="ImageTubingLabel2" />
      </Callout>
      <Callout x={l.x} y={l.pump} minWidth={61}>
        <CalloutHeader text="Pump" />
        <L name="ImagePumpLabel1" />
        <div className="flex items-center">
          <L name="ImagePumpLabel2" />
          <span className="-ml-0.5">{t("Overview_Stages")}</span>
        </div>
      </Callout>
      <Callout x={l.dischargeX} y={l.pump} minWidth={61} width={61}>
        <CalloutHeader text="Discharge" />
        <L name="ImageDischargeLabel" />
      </Callout>
      <Callout x={l.x} y={l.intake} minWidth={65}>
        <CalloutHeader text="Intake" />
        <div className="pl-0.5">{t("Overview_Standard")}</div>
        <L name="ImageIntakeLabel2" />
        <L name="ImageIntakeLabel3" />
      </Callout>
      <Callout x={l.x} y={l.protector} minWidth={61}>
        <CalloutHeader text="Protector" />
        <div className="flex items-center">
          <L name="ImageProtectorLabel1" />
          <span className="-ml-0.5">{t("Overview_Series")}</span>
        </div>
      </Callout>
      <Callout x={l.x} y={l.motor} minWidth={61}>
        <CalloutHeader text="Motor" />
        <div className="flex items-center">
          <L name="ImageMotorLabel1" />
          <span className="-ml-0.5">{t("Overview_Series")}</span>
        </div>
        <L name="ImageMotorLabel2" />
        <L name="ImageMotorLabel3" />
        <L name="ImageMotorLabel4" />
        {motorLabel5 && <L name="ImageMotorLabel5" />}
      </Callout>
    </div>
  );
}
