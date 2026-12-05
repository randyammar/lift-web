import { lazy } from "react";
import { defineViews } from "@/shell/viewRegistry";
import { MODULES } from "@/shell/modules";
import { lk } from "@/lib/languages";

// Nybl.Module.MaintenanceScheduler.UI.UIModule.GetViews (not loaded into the menu).
defineViews([
  {
    key: "record-events",
    module: MODULES.MAINTENANCE_SCHEDULER,
    index: 0,
    displayName: lk("Overview_RecordEvents"),
    header: lk("Common_Properties"),
    inMenu: false,
    icon: "/lift/icons/maintenance.png",
    component: lazy(() => import("./RecordEventsView")),
  },
]);
