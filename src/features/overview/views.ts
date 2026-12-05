import { lazy } from "react";
import { defineViews } from "@/shell/viewRegistry";
import { MODULES } from "@/shell/modules";
import { overviewMap } from "./overviewState";
import { lk } from "@/lib/languages";

// Enso.Sole.Lift.Overview.UI.UIModule.GetViews — in the same order (LoadModuleViewCommand indexes into it).
defineViews([
  {
    key: "overview-overlay",
    module: MODULES.OVERVIEW,
    index: 0,
    displayName: lk("Overview_LiftGISOverlay"),
    background: true,
    component: lazy(() => import("./OverlayView")),
  },
  {
    key: "overview-well-status",
    module: MODULES.OVERVIEW,
    index: 1,
    displayName: lk("Overview_WellStatusSummary"),
    header: lk("Overview_WellStatus"),
    icon: "/lift/overview/summary.png",
    component: lazy(() => import("./wellstatus/WellStatusView")),
  },
  {
    key: "overview-monitoring-summary",
    module: MODULES.OVERVIEW,
    index: 2,
    displayName: lk("Overview_MonitoringOptimizationSummary"),
    header: lk("Overview_MonitoringAndOptimizationSummary"),
    icon: "/lift/overview/summary.png",
    component: lazy(() => import("./summary/MonitoringSummaryView")),
  },
  {
    key: "overview-realtime-summary",
    module: MODULES.OVERVIEW,
    index: 3,
    displayName: lk("Overview_RealTimeSummary"),
    header: lk("Overview_RealTimeWellSummary"),
    icon: "/lift/overview/summary.png",
    component: lazy(() => import("./realtime/RealTimeWellView")),
  },
  {
    key: "overview-esp-hmi",
    module: MODULES.OVERVIEW,
    index: 4,
    displayName: lk("Overview_ESPWellDisplay"),
    header: lk("Overview_ESPWellDisplay"),
    icon: "/lift/overview/legend.png",
    component: lazy(() => import("./hmi/EspWellheadView")),
  },
  {
    // FrameContentManager.LoadView(new EspPredictionView()) — not one of the module's views.
    key: "overview-esp-prediction",
    displayName: lk("Overview_ElectricalSubmersiblePumpWellView"),
    component: lazy(() => import("./prediction/EspPredictionView")),
  },
  {
    // FrameContentManager.LoadView(new SrpSingleWellView()).
    key: "overview-srp-single-well",
    displayName: lk("Overview_SuckerRodPumpWellView"),
    component: lazy(() => import("./prediction/SrpSingleWellView")),
  },
  {
    key: "overview-dashboard",
    module: MODULES.OVERVIEW,
    index: 5,
    displayName: lk("Overview_DashboardDisplay"),
    header: lk("Overview_EnsosoftSoleLIFTDashboard"),
    icon: "/lift/overview/legend.png",
    component: lazy(() => import("./dashboards/DashboardDisplayView")),
  },
  // ValiantDashboard: views loaded into the foreground frame (FrameContentManager.LoadView), not module views.
  {
    key: "overview-valiant-operators",
    displayName: lk("Overview_OperatorsSummary"),
    hidePopOut: true,
    onClose: () => overviewMap.request(), // OperatorsView.OnClosing → LoadMapViewCommandExecuted
    component: lazy(() => import("./valiant/OperatorsView")),
  },
  {
    key: "overview-valiant-wells",
    displayName: lk("Overview_WellsSummary"),
    hidePopOut: true,
    onClose: () => overviewMap.request(), // MessageTypes.CloseFrame → LoadMapViewCommandExecuted
    component: lazy(() => import("./valiant/WellsSummaryView")),
  },
]);
