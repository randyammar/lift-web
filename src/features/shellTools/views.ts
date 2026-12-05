import { lazy } from "react";
import { defineViews } from "@/shell/viewRegistry";
import { lk } from "@/lib/languages";

// The shell tools' views (Enso.UI.ApplicationBase). None belongs to a module, so none is in the module menu:
// the icon bar, the map's marker actions and the other views open them by key.
defineViews([
  { key: "beacons", displayName: lk("Common_Alarms"), header: lk("Common_Alarms"), component: lazy(() => import("./BeaconsView")) },
  { key: "tag-history", displayName: lk("Shell_TagHistory"), header: lk("Shell_TagHistory"), component: lazy(() => import("./TagHistoryView")) },
  { key: "asset-properties", displayName: lk("Common_Properties"), header: lk("Common_Properties"), component: lazy(() => import("./AssetPropertiesView")) },
  { key: "asset-trends", displayName: lk("ShellTools_AssetTrends"), header: lk("ShellTools_AssetTrends"), component: lazy(() => import("./AssetTrendsView")) },
  { key: "plot-collections", displayName: lk("Shell_PlotCollections"), header: lk("Shell_PlotCollections"), component: lazy(() => import("./PlotCollectionsView")) },
]);
