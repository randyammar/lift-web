import type { ViewProps } from "@/shell/viewRegistry";
import { ModuleReportView } from "../reports/ModuleReportView";

/** Enso.Sole.Lift.ESP.Optimization.UI.OptimizationReportView. */
export default function ReportView(props: ViewProps) {
  return <ModuleReportView kind="esp-optimization" {...props} />;
}
