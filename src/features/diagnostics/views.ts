import { lazy } from "react";
import { defineViews } from "@/shell/viewRegistry";
import { lk } from "@/lib/languages";

// Enso.UI.ApplicationBase.Diagnostics.DiagnosticsView — opened by the Diagnostics icon (DiagnosticsLauncher).
defineViews([
  {
    key: "diagnostics",
    displayName: lk("Shell_Diagnostics"),
    header: lk("Shell_Diagnostics"),
    component: lazy(() => import("./DiagnosticsView")),
  },
]);
