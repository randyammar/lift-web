import { lazy } from "react";
import { defineViews } from "@/shell/viewRegistry";
import { MODULES } from "@/shell/modules";
import { lk } from "@/lib/languages";

// Enso.GIS.UI.UIModule: one view, MainGISView — the map behind the LIFT overlay when the module is default.
defineViews([
  {
    key: "gis",
    module: MODULES.GIS,
    index: 0,
    displayName: lk("Gis_GIS"),
    icon: "/lift/modules/gis-ui/gis.png",
    background: true,
    component: lazy(() => import("./GisMap")),
  },
]);
