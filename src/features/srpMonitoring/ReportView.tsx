import type { ViewProps } from "@/shell/viewRegistry";
import { ModuleReportView } from "../reports/ModuleReportView";

/** Enso.Sole.Lift.SRP.Monitoring.UI.SummaryReportView. */
export default function ReportView(props: ViewProps) {
  return <ModuleReportView kind="srp-monitoring" {...props} />;
}
