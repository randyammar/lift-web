import type { ViewProps } from "@/shell/viewRegistry";
import { useShellNavigation } from "@/shell/navigation";
import { MainDashboard } from "./MainDashboard";

/** Lift Overview module view 5: "Dashboard Display" (DashboardV2.DashboardView in the foreground frame). */
export default function DashboardDisplayView(_: ViewProps) {
  const nav = useShellNavigation();
  return (
    <div className="h-full bg-muted p-[5px_5px_10px_5px]">
      <MainDashboard onShowMap={nav.closeForeground} />
    </div>
  );
}
