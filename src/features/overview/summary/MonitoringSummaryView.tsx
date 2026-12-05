import type { ViewProps } from "@/shell/viewRegistry";
import { MonitoringSummary } from "./MonitoringSummary";

/** Lift Overview module view 2: "Monitoring & Optimization Summary" for the overlay's selected field. */
export default function MonitoringSummaryView(_: ViewProps) {
  return (
    <div className="h-full p-[5px]">
      <MonitoringSummary />
    </div>
  );
}
