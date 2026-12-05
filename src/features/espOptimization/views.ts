import { lazy } from "react";
import { defineViews } from "@/shell/viewRegistry";
import { MODULES } from "@/shell/modules";
import { lk } from "@/lib/languages";

// Enso.Sole.Lift.ESP.Optimization.UI.UIModule.GetViews (none is loaded into the menu).
defineViews([
  {
    key: "esp-optimization",
    module: MODULES.ESP_OPTIMIZATION,
    index: 0,
    displayName: lk("EspOptimization_SoleLiftOptimization"),
    header: lk("EspOptimization_ESPWellOptimization"),
    icon: "/lift/icons/optimization.png",
    inMenu: false,
    component: lazy(() => import("./OptimizationView")),
  },
  {
    key: "esp-optimization-report",
    module: MODULES.ESP_OPTIMIZATION,
    index: 1,
    displayName: lk("EspOptimization_ESPOptimizationReport"),
    header: lk("EspOptimization_ESPOptimizationReport"),
    inMenu: false,
    component: lazy(() => import("./ReportView")),
  },
]);
