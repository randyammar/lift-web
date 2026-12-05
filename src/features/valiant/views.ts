import { lazy } from "react";
import { defineViews } from "@/shell/viewRegistry";
import { MODULES } from "@/shell/modules";
import { lk } from "@/lib/languages";

// Nybl.Module.ValiantDashboard.UI.UIModule.GetViews.
defineViews([
  {
    key: "valiant-dashboard",
    module: MODULES.VALIANT_DASHBOARD,
    index: 0,
    displayName: lk("Valiant_DashboardView"),
    inMenu: false,
    header: lk("Valiant_WellView"),
    component: lazy(() => import("./ValiantDashboardView")),
  },
]);
