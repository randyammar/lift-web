import { Segmented } from "@ds/components/display";
import { useState } from "react";
import { EnsoHistorianPolarChart } from "@/enso/charts/EnsoHistorianPolarChart";

export type ChartDuration = "Daily" | "Weekly" | "Monthly";

/** UpdateCurrentChartDuration / UpdatePressureChartDuration: Daily 1 day @ 15 min, Weekly 7 days @ 1 h, Monthly 30 days @ 6 h. */
export function durationRange(duration: ChartDuration, now = new Date()) {
  const days = duration === "Daily" ? 1 : duration === "Weekly" ? 7 : 30;
  const resolution = duration === "Daily" ? 15 : duration === "Weekly" ? 60 : 360;
  return { start: new Date(now.getTime() - days * 86400000), end: now, resolution };
}

/**
 * An EnsoHistorianPolarChart on a #DD333333 panel with its caption (top left) and the Daily / Weekly / Monthly
 * radio buttons (bottom left, WhiteSmoke 10px) — the ESP monitoring / overlay "Amps Curve" arrangement.
 */
export function DurationPolarChart({
  name,
  caption,
  title,
  seriesColors,
  group,
  radiosBottom = 15,
  className,
}: {
  name: string;
  caption: string;
  title: string;
  seriesColors: string;
  group: string;
  radiosBottom?: number;
  className?: string;
}) {
  const [duration, setDuration] = useState<ChartDuration>("Daily");
  const [range, setRange] = useState(() => durationRange("Daily"));
  return (
    <div className={`relative min-h-0 bg-muted/35 rounded-lg ${className ?? ""}`} data-testid={`polar-${name}`}>
      <EnsoHistorianPolarChart name={name} start={range.start} end={range.end} resolutionMinutes={range.resolution} seriesColors={seriesColors} title={title} height="100%" className="py-[5px]" />
      <span className="absolute left-2 top-1.5 text-[11px] font-semibold text-foreground">{caption}</span>
      <div className="absolute left-2" style={{ bottom: radiosBottom ?? 8 }} data-group={group}>
        <Segmented
          size="xs"
          value={duration}
          onChange={(d) => {
            setDuration(d);
            setRange(durationRange(d));
          }}
          options={(["Daily", "Weekly", "Monthly"] as const).map((d) => ({ value: d, label: d }))}
        />
      </div>
    </div>
  );
}
