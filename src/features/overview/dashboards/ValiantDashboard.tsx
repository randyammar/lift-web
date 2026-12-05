import { useEffect } from "react";
import { useShellNavigation } from "@/shell/navigation";
import { defineDashboard, type DashboardProps } from "../dashboards";

/**
 * Enso.Sole.Lift.Overview.UI.ValiantDashboard.ValiantDashboardView: a transparent cover with the Nybl icon;
 * becoming visible hides the map's reload button and loads OperatorsView into the foreground frame.
 */
export function ValiantDashboard(_: DashboardProps) {
  const nav = useShellNavigation();
  useEffect(() => {
    nav.openView("overview-valiant-operators");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="flex h-full flex-col" data-testid="valiant-dashboard">
      <div className="mb-0.5 flex">
        <img src="/lift/overview/nybl_icon.png" alt="" className="h-[45px] w-[100px] object-contain" />
      </div>
    </div>
  );
}

defineDashboard("valiant", ValiantDashboard);
