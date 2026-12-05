import type { ViewProps } from "@/shell/viewRegistry";
import { ModuleReportView } from "../reports/ModuleReportView";

/** Enso.Sole.Lift.ESP.Monitoring.UI.SummaryReportView. */
export default function SummaryReportView(props: ViewProps) {
  return <ModuleReportView kind="esp-monitoring" {...props} />;
}
