import { MODULES } from "@/shell/modules";
import type { GisMarker } from "./types";

export type HoverCard = "well" | "facility" | "measurement";

export type ActionContext = {
  marker: GisMarker;
  /** The configured action's text (ShowMeasurementWindowAction reads "{trigger}.{action}.Text"). */
  actionText?: string | null;
  select: (marker: GisMarker) => void;
  loadModuleView: (moduleGuid: string, index: number, payload?: Record<string, string>) => void;
  bringIntoView: (marker: GisMarker) => void;
  showHoverCard: (marker: GisMarker, card: HoverCard, text?: string) => void;
  hideHoverCard: (marker: GisMarker) => void;
  openAssetProperties?: (assetName: string) => void;
  openAssetAlarms?: (assetName: string) => void;
  openTextWindow?: (title: string, text: string) => void;
  moduleAvailable: (guid: string) => boolean;
};

type ActionImpl = { execute: (ctx: ActionContext) => void; stop?: (ctx: ActionContext) => void };

const launch = (module: string, index = 0): ActionImpl => ({
  execute: (ctx) => {
    ctx.select(ctx.marker); // mMapMarker.IsMarkerSelected = true
    ctx.loadModuleView(module, index);
  },
});

/** Enso.GIS.Common.UI.Actions — by the class name stored in the action model. */
export const GIS_ACTIONS: Record<string, ActionImpl> = {
  LaunchESPMonitoringAction: launch(MODULES.ESP_MONITORING),
  LaunchESPOptimizationAction: launch(MODULES.ESP_OPTIMIZATION),
  LaunchSRPMonitoringAction: launch(MODULES.SRP_MONITORING),
  // InternalStateVariables.LIFT_SRP_OPTIMIZATION_GUID is "" in WPF (Guid.Parse throws, nothing opens).
  LaunchSRPOptimizationAction: { execute: (ctx) => ctx.select(ctx.marker) },
  LaunchEspHmiAction: launch(MODULES.OVERVIEW, 4),
  LaunchWellTestAction: launch(MODULES.WELL_TEST),
  GenerateAndViewEspMonitoringReportAction: launch(MODULES.ESP_MONITORING, 1),
  ViewFieldProductionStatusAction: launch(MODULES.OVERVIEW, 1),
  ViewFieldRealtimeSummaryAction: launch(MODULES.OVERVIEW, 3),
  LaunchAssetPropertiesViewAction: {
    execute: (ctx) => {
      ctx.select(ctx.marker);
      if (ctx.marker.asset) ctx.openAssetProperties?.(ctx.marker.asset.name);
    },
  },
  ViewAlarmsAction: {
    execute: (ctx) => {
      ctx.select(ctx.marker);
      if (ctx.marker.asset) ctx.openAssetAlarms?.(ctx.marker.asset.name);
    },
  },
  ViewDocumentsAction: {
    // AddFilterToDataCenter(DOCUMENT_FILTER_ASSET_NAME) + LoadModuleViewCommand(KNOWLEDGE_MANAGEMENT)
    execute: (ctx) => ctx.loadModuleView(MODULES.KNOWLEDGE_MANAGEMENT, 0, ctx.marker.asset ? { asset: ctx.marker.asset.name } : undefined),
  },
  BringMarkerIntoViewAction: { execute: (ctx) => ctx.bringIntoView(ctx.marker) },
  ShowWellInfo: {
    execute: (ctx) => {
      const type = ctx.marker.asset?.assetTypeId;
      if (type === 7 || type === 5) ctx.showHoverCard(ctx.marker, "well"); // ESP / SRP only
    },
    stop: (ctx) => ctx.hideHoverCard(ctx.marker),
  },
  ShowFacilityInfo: {
    execute: (ctx) => ctx.showHoverCard(ctx.marker, "facility"),
    stop: (ctx) => ctx.hideHoverCard(ctx.marker),
  },
  ShowMeasurementWindowAction: {
    execute: (ctx) => ctx.showHoverCard(ctx.marker, "measurement", ctx.actionText ?? ""),
    stop: (ctx) => ctx.hideHoverCard(ctx.marker),
  },
  OpenTextPopup: {
    execute: (ctx) => ctx.openTextWindow?.(ctx.marker.displayName ?? ctx.marker.name, "This is a window"),
  },
};

/** Runs every action configured for this marker and trigger (EnsoMapLayer.StartActionUponTrigger). */
export function runTrigger(trigger: string, ctx: Omit<ActionContext, "actionText">, stop = false) {
  for (const a of ctx.marker.actions) {
    if (a.trigger !== trigger) continue;
    const impl = GIS_ACTIONS[a.action];
    if (!impl) {
      console.warn(`[gis] action '${a.action}' has no web implementation`);
      continue;
    }
    const full = { ...ctx, actionText: a.text };
    if (stop) impl.stop?.(full);
    else impl.execute(full);
  }
}

export const TRIGGERS = {
  MouseHover: "MouseHover",
  LeftMouseClick: "LeftMouseClick",
  LeftMouseDoubleClick: "LeftMouseDoubleClick",
  RightMouseClick: "RightMouseClick",
} as const;
