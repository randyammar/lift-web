import { FileText } from "lucide-react";
import { lazy } from "react";
import { defineViews } from "@/shell/viewRegistry";
import { MODULES } from "@/shell/modules";
import { lk } from "@/lib/languages";

// Nybl.Module.Lift.Reports.UI.UIModule.GetViews (loaded into the menu); ReportsListView.GetHeader is "Reports View".
defineViews([
  {
    key: "lift-reports",
    module: MODULES.LIFT_REPORTS,
    index: 0,
    displayName: lk("LiftReports_LiftReports"),
    header: lk("LiftReports_ReportsView"),
    icon: "/lift/icons/documents.png",
    inMenu: true,
    navIcon: FileText,
    component: lazy(() => import("./LiftReportsView")),
  },
]);
