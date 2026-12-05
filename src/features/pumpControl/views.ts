import { lazy } from "react";
import { defineViews } from "@/shell/viewRegistry";
import { MODULES } from "@/shell/modules";
import { lk } from "@/lib/languages";

// Nybl.Module.PumpController.UI.UIModule.GetViews (not loaded into the menu; the ESP panel's "Control Pump" opens it).
defineViews([
  {
    key: "pump-control",
    module: MODULES.PUMP_CONTROL,
    index: 0,
    displayName: lk("PumpControl_PumpControlView"),
    header: lk("PumpControl_PumpControls"),
    inMenu: false,
    component: lazy(() => import("./PumpControlView")),
  },
]);
