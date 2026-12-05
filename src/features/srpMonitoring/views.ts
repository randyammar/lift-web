import { lazy } from "react";
import { defineViews } from "@/shell/viewRegistry";
import { MODULES } from "@/shell/modules";
import { lk } from "@/lib/languages";

// Enso.Sole.Lift.SRP.Monitoring.UI.UIModule.GetViews.
defineViews([
  {
    key: "srp-monitoring",
    module: MODULES.SRP_MONITORING,
    index: 0,
    displayName: lk("SrpMonitoring_SRPLiftMonitoring"),
    header: lk("SrpMonitoring_SRPWellOptimization"),
    icon: "/lift/icons/monitoring.png",
    inMenu: false,
    component: lazy(() => import("./MonitoringView")),
  },
  {
    key: "srp-monitoring-report",
    module: MODULES.SRP_MONITORING,
    index: 1,
    displayName: lk("SrpMonitoring_SRPSummaryReport"),
    header: lk("SrpMonitoring_SRPSummaryReport"),
    inMenu: false,
    component: lazy(() => import("./ReportView")),
  },
]);
