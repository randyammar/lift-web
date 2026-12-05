import { FlaskConical } from "lucide-react";
import { lazy } from "react";
import { defineViews } from "@/shell/viewRegistry";
import { MODULES } from "@/shell/modules";
import { lk } from "@/lib/languages";

// Enso.WellTest.UI.UIModule.GetViews (loaded into the menu). The import / list / new-test views are not offered by it.
defineViews([
  {
    key: "well-tests",
    module: MODULES.WELL_TEST,
    index: 0,
    displayName: lk("WellTest_WellTestResults"),
    header: lk("WellTest_WellTests"),
    icon: "/lift/icons/welltest.png",
    inMenu: true,
    navIcon: FlaskConical,
    component: lazy(() => import("./WellTestView")),
  },
]);
