import { useMemo } from "react";
import { cn } from "@ds/utils/cn";
import { tokenColor, type TokenName } from "@ds/theme/tokens";

export type SparklineProps = {
  /** x (any increasing number, e.g. epoch ms) and y per point. */
  xs: number[];
  ys: number[];
  /** Theme token (default "chart-1") or any CSS colour. */
  token?: TokenName;
  color?: string;
  height?: number;
  strokeWidth?: number;
  /** Faint fill under the line. */
  area?: boolean;
  className?: string;
  /** Accessible summary, e.g. "Trend of WELL-1.Rate". */
  label?: string;
};

/**
 * A tiny axis-less line (EnsoTrendSparkline's look): SVG scaled to its box, so hundreds fit in a grid cheaply.
 * A single point draws a dot; a flat series a centred line.
 */
export function Sparkline({ xs, ys, token = "chart-1", color, height = 25, strokeWidth = 1.25, area = true, className, label }: SparklineProps) {
  const stroke = color ?? tokenColor(token);
  const path = useMemo(() => {
    const n = Math.min(xs.length, ys.length);
    if (n === 0) return null;
    let x0 = xs[0], x1 = xs[0], y0 = ys[0], y1 = ys[0];
    for (let i = 1; i < n; i++) {
      if (xs[i] < x0) x0 = xs[i];
      if (xs[i] > x1) x1 = xs[i];
      if (ys[i] < y0) y0 = ys[i];
      if (ys[i] > y1) y1 = ys[i];
    }
    const W = 100, H = 100, pad = 6;
    const sx = (x: number) => (x1 === x0 ? W : ((x - x0) / (x1 - x0)) * W);
    const sy = (y: number) => (y1 === y0 ? H / 2 : pad + (1 - (y - y0) / (y1 - y0)) * (H - 2 * pad));
    let d = "";
    for (let i = 0; i < n; i++) d += `${i ? "L" : "M"}${sx(xs[i]).toFixed(2)} ${sy(ys[i]).toFixed(2)}`;
    const fill = `${d}L${sx(xs[n - 1]).toFixed(2)} ${H}L${sx(xs[0]).toFixed(2)} ${H}Z`;
    return { d, fill, single: n === 1 ? { x: sx(xs[0]), y: sy(ys[0]) } : null };
  }, [xs, ys]);

  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className={cn("block w-full overflow-visible", className)}
      style={{ height }}
      role="img"
      aria-label={label}
    >
      {path && !path.single && area && <path d={path.fill} fill={stroke} opacity={0.12} stroke="none" />}
      {path && !path.single && <path d={path.d} fill="none" stroke={stroke} strokeWidth={strokeWidth} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />}
      {path?.single && <circle cx={path.single.x - 2} cy={path.single.y} r={2} fill={stroke} vectorEffect="non-scaling-stroke" />}
    </svg>
  );
}
