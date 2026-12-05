/**
 * Tree-shaken ECharts: only the chart types and components the apps use are registered, instead of the whole
 * library (~1.1 MB). Import `echarts` from here — never from "echarts" — so nothing pulls the full bundle back in.
 * Add a chart type / component here when a new chart needs it.
 */
import * as echarts from "echarts/core";
import { BarChart, GaugeChart, LineChart, ScatterChart } from "echarts/charts";
import {
  AxisPointerComponent,
  DataZoomInsideComponent,
  DataZoomSliderComponent,
  GridComponent,
  LegendComponent,
  LegendScrollComponent,
  MarkAreaComponent,
  MarkLineComponent,
  MarkPointComponent,
  PolarComponent,
  TitleComponent,
  TooltipComponent,
} from "echarts/components";
import { LegacyGridContainLabel } from "echarts/features";
import { CanvasRenderer } from "echarts/renderers";

echarts.use([
  LineChart,
  BarChart,
  ScatterChart,
  GaugeChart,
  GridComponent,
  PolarComponent,
  TooltipComponent,
  AxisPointerComponent,
  LegendComponent,
  LegendScrollComponent,
  TitleComponent,
  DataZoomInsideComponent,
  DataZoomSliderComponent,
  MarkLineComponent,
  MarkAreaComponent,
  MarkPointComponent,
  CanvasRenderer,
  // ECharts 6 dropped grid.containLabel's old auto-layout by default; the charts rely on it to keep rotated
  // y-axis names from clipping, so opt back in once, globally.
  LegacyGridContainLabel,
]);

export { echarts };
export type { EChartsType } from "echarts/core";
