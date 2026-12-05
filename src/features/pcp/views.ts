import { lazy } from "react";
import { defineViews } from "@/shell/viewRegistry";
import { MODULES } from "@/shell/modules";
import { lk } from "@/lib/languages";

// Enso.Sole.Lift.PCP.UI.UIModule.GetViews (its summary report view is commented out there).
defineViews([
  {
    key: "pcp",
    module: MODULES.PCP,
    index: 0,
    displayName: lk("Pcp_PCPLift"),
    header: lk("Pcp_PCPWell"),
    inMenu: false,
    component: lazy(() => import("./PcpView")),
  },
]);
