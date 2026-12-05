import { echarts } from "./echarts";

/**
 * PNG data URL of the chart inside `root` — an ECharts chart (EChart) or a uPlot TimeSeriesChart — painted on
 * `background`. Null when no chart is rendered there.
 */
export function captureChartImage(root: Element | null | undefined, background: string, pixelRatio = 1): string | null {
  if (!root) return null;
  const ec = root.querySelector("[_echarts_instance_]") as HTMLElement | null;
  const chart = ec ? echarts.getInstanceByDom(ec) : undefined;
  if (chart) return chart.getDataURL({ type: "png", pixelRatio, backgroundColor: background });
  const canvas = root.querySelector(".ds-timeseries canvas") as HTMLCanvasElement | null;
  if (!canvas || !canvas.width || !canvas.height) return null;
  const out = document.createElement("canvas");
  out.width = canvas.width;
  out.height = canvas.height;
  const ctx = out.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(canvas, 0, 0);
  return out.toDataURL("image/png");
}
