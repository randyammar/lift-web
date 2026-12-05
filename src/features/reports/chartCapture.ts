import { captureChartImage } from "@ds/charts/capture";
import { resolveToken } from "@ds/theme/tokens";

/**
 * ExportToBitmap for the web charts: the named Enso chart's current picture as a PNG data URL, on the theme's card
 * colour (the axes are drawn in the theme's ink, so the picture stays readable). Null when the chart is not on screen.
 */
export function captureChart(name: string, background = resolveToken("card")): string | null {
  const root = document.querySelector(`[data-enso-arrayplot="${CSS.escape(name)}"], [data-enso-dynagraph="${CSS.escape(name)}"], [data-enso-trend="${CSS.escape(name)}"]`);
  return captureChartImage(root, background, 1.5);
}

/** DataCenter["{module}.ReportArguments"]'s images, handed from the monitoring view to its report view. */
const pending = new Map<string, string[]>();

export const reportImages = {
  set(kind: string, well: string, images: (string | null)[]) {
    pending.set(`${kind}|${well}`, images.map((i) => i ?? ""));
  },
  /** The latest images for this report (kept, so a re-render or remount generates the same report). */
  get(kind: string, well: string): string[] {
    return pending.get(`${kind}|${well}`) ?? [];
  },
};
