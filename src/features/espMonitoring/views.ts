import { lazy } from "react";
import { defineViews } from "@/shell/viewRegistry";
import { MODULES } from "@/shell/modules";
import { lk } from "@/lib/languages";

// Enso.Sole.Lift.ESP.Monitoring.UI.UIModule.GetViews (none is loaded into the menu).
defineViews([
  {
    key: "esp-monitoring",
    module: MODULES.ESP_MONITORING,
    index: 0,
    displayName: lk("EspMonitoring_LiftMonitoring"),
    header: lk("EspMonitoring_ESPWellMonitoring"),
    icon: "/lift/icons/monitoring.png",
    inMenu: false,
    component: lazy(() => import("./MonitoringView")),
  },
  {
    key: "esp-monitoring-report",
    module: MODULES.ESP_MONITORING,
    index: 1,
    displayName: lk("EspMonitoring_ESPSummaryReport"),
    header: lk("EspMonitoring_ESPSummaryReport"),
    inMenu: false,
    component: lazy(() => import("./SummaryReportView")),
  },
  {
    key: "esp-monitoring-status",
    module: MODULES.ESP_MONITORING,
    index: 2,
    displayName: lk("EspMonitoring_ESPWellStatusMessages"),
    header: lk("EspMonitoring_ESPWellStatusMessages"),
    inMenu: false,
    component: lazy(() => import("./StatusMessagesView")),
  },
]);
