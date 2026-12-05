import type { ReactNode } from "react";
import { RingGauge } from "@ds/components/ring-gauge";
import { namedColorToken, tokenColor, type TokenName } from "@ds/theme/tokens";

/** A colour the view models produce (WPF colour names such as "Green", or "#RRGGBB") → a themed CSS colour. */
export function ringColor(c: string): string {
  const token = namedColorToken(c);
  if (token) return tokenColor(token);
  if (c.toLowerCase() === "white") return tokenColor("foreground");
  return c;
}

/** GradientLabel's foreground (ProgressToColorConverter): the last stop whose offset ≤ progress. */
export function progressColor(progress: number, stops: [TokenName, number][]): string {
  let token = stops[0]?.[0] ?? "foreground";
  for (const [t, offset] of stops) if (offset <= progress) token = t;
  return tokenColor(token);
}

/** The four stops both ESP Prediction rings use (WPF: Orange / DarkSeaGreen / DeepSkyBlue / White). */
export const RING_STOPS: [TokenName, number][] = [
  ["warning", 0],
  ["success", 30],
  ["info", 60],
  ["primary", 90],
];

/** Enso.UI.Components.RadialChart.CircularBarChart with one CircularBar, drawn by the design system's RingGauge. */
export function CircularBar({
  color,
  percent,
  thickness = 12,
  size = 150,
  children,
  testId,
}: {
  color: string;
  percent: number;
  thickness?: number;
  size?: number;
  children?: ReactNode;
  testId?: string;
}) {
  return (
    <RingGauge color={ringColor(color)} percent={percent} thickness={thickness} size={size} testId={testId}>
      {children}
    </RingGauge>
  );
}
