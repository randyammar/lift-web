import { tokenColor, type TokenName } from "@ds/theme/tokens";
import { MODULES } from "@/shell/modules";
import { lk } from "@/lib/languages";

/**
 * EspWellComponent / SrpWellComponent / NaturalFlowWellComponent.StatusDataScheme (ProductionAlarm values).
 * Colours are design tokens (WPF: Gray / Red / Orange / Green), so they follow the theme.
 */
export const WELL_STATUS: Record<number, { token: TokenName; label: string; tooltip: string }> = {
  [-3]: { token: "status-failed", label: lk("Overview_FAILED"), tooltip: lk("Gis_PumpFailed") },
  [-2]: { token: "status-down", label: lk("Gis_DOWN"), tooltip: lk("Gis_CommunicationIsDownLastReportedPump") },
  [0]: { token: "status-down", label: lk("Gis_DOWN"), tooltip: lk("Gis_PumpIsDown") },
  [-1]: { token: "status-comm", label: lk("Gis_UNKNOWN"), tooltip: lk("Gis_CommunicationIsDownLastReportedPump2") },
  [1]: { token: "status-up", label: lk("Gis_UP"), tooltip: lk("Gis_PumpIsUp") },
};

/** FacilityComponent.StatusDataScheme (Alarm values). */
export const FACILITY_STATUS: Record<number, { token: TokenName; tooltip: string }> = {
  5: { token: "risk-low", tooltip: lk("Gis_LowRiskOfAttack") },
  4: { token: "risk-normal", tooltip: lk("Gis_NormalRiskOfAttack") },
  3: { token: "risk-significant", tooltip: lk("Gis_SignificantRiskOfAttack") },
  2: { token: "risk-high", tooltip: lk("Gis_HighRiskOfAttack") },
  1: { token: "risk-severe", tooltip: lk("Gis_SevereRiskOfAttack") },
};

/** FieldComponent.StatusDataScheme (Alarm values). */
export const FIELD_STATUS: Record<number, { token: TokenName; tooltip: string }> = {
  5: { token: "risk-low", tooltip: lk("Gis_LowRiskOfFailure") },
  3: { token: "risk-significant", tooltip: lk("Gis_SignificantRiskOfFailure") },
  1: { token: "risk-severe", tooltip: lk("Gis_SevereRiskOfFailure") },
};

/** OilRigComponent.StatusDataScheme (RigStatus values). */
export const RIG_STATUS: Record<number, { token: TokenName; tooltip: string }> = {
  0: { token: "status-down", tooltip: lk("Gis_Down") },
  [-1]: { token: "status-comm", tooltip: lk("Gis_Warning") },
  1: { token: "status-up", tooltip: lk("Gis_OK") },
};

/** The translucent status fill the marker label gets (WPF paints the brush at 0x99 alpha). */
export const statusFill = (token: TokenName) => tokenColor(token, 0.6);

export type MarkerFamily = "well" | "facility" | "field" | "rig" | "image" | "point" | "line" | "polygon" | "border" | "icon";

export type MarkerKind = {
  family: MarkerFamily;
  icon?: string;
  /** Status property and scheme */
  statusProperty?: string;
  /** Context menu entries the marker type adds (GetContextMenuItems) */
  menu?: { label: string; icon: string; action: string; module?: string }[];
  /** Whether the system items (View Properties / Documents / Alarms) are shown (AreSystemMenuItemsLoaded). */
  systemMenu?: boolean;
};

const GIS = "/lift/gis";

export const MARKER_KINDS: Record<string, MarkerKind> = {
  EspWellMarker: {
    family: "well",
    icon: `${GIS}/esp2.png`,
    statusProperty: "ProductionAlarm",
    systemMenu: true,
    menu: [
      { label: lk("Gis_LaunchESPMonitoring"), icon: `${GIS}/monitoring.png`, action: "LaunchESPMonitoringAction", module: MODULES.ESP_MONITORING },
      { label: lk("Gis_LaunchESPOptimization"), icon: `${GIS}/optimize.png`, action: "LaunchESPOptimizationAction", module: MODULES.ESP_OPTIMIZATION },
      { label: lk("Gis_LaunchESPWellHMI"), icon: `${GIS}/selection.png`, action: "LaunchEspHmiAction" },
    ],
  },
  EspWellMarkerVFMStandalone: {
    family: "well",
    icon: `${GIS}/esp2.png`,
    statusProperty: "ProductionAlarm",
    systemMenu: true,
    menu: [{ label: lk("Gis_LaunchESPMonitoring"), icon: `${GIS}/monitoring.png`, action: "LaunchESPMonitoringAction", module: MODULES.ESP_MONITORING }],
  },
  SrpWellMarker: {
    family: "well",
    icon: `${GIS}/suckerrod.png`,
    statusProperty: "ProductionAlarm",
    systemMenu: true,
    menu: [{ label: lk("Gis_LaunchSRPMonitoring"), icon: `${GIS}/monitoring.png`, action: "LaunchSRPMonitoringAction", module: MODULES.SRP_MONITORING }],
  },
  NaturalFlowMarker: { family: "well", icon: `${GIS}/naturalflow.png`, statusProperty: "ProductionAlarm", systemMenu: true },
  FacilityMarker: { family: "facility", icon: `${GIS}/house.png`, statusProperty: "Alarm", systemMenu: true },
  FieldMarker: { family: "field", icon: `${GIS}/field.png`, statusProperty: "Alarm", systemMenu: true },
  OilFieldMarker: {
    family: "icon",
    icon: `${GIS}/properties.png`,
    systemMenu: true,
    menu: [
      { label: lk("Gis_ViewProductionStatus"), icon: `${GIS}/properties.png`, action: "ViewFieldProductionStatusAction" },
      { label: lk("Gis_ViewRealtimeSummary"), icon: `${GIS}/properties.png`, action: "ViewFieldRealtimeSummaryAction" },
    ],
  },
  OilRigMarker: { family: "rig", icon: `${GIS}/oilrig.png`, statusProperty: "RigStatus", systemMenu: true },
  ImageMarker: { family: "image", icon: `${GIS}/dashboard.png` },
  PointMarker: { family: "point" },
  LineMarker: { family: "line" },
  PolygonMarker: { family: "polygon" },
  BorderMarker: { family: "border" },
  TreeMarker: { family: "icon", icon: `${GIS}/tree-green.png`, statusProperty: "Alarm", systemMenu: true },
  SoilSensorMarker: { family: "icon", icon: `${GIS}/soilsensor-green.png`, statusProperty: "Alarm", systemMenu: true },
  WaterMeterMarker: { family: "icon", icon: `${GIS}/water-green.png`, statusProperty: "Alarm", systemMenu: true },
  RPWSensorMarker: { family: "icon", icon: `${GIS}/rpw-green.png`, statusProperty: "Alarm", systemMenu: true },
  PestSensorMarker: { family: "icon", icon: `${GIS}/pest-green.png`, statusProperty: "Alarm", systemMenu: true },
  FotechMarker: { family: "icon", icon: `${GIS}/shield-green.png`, systemMenu: true },
  FFTMarker: { family: "icon", icon: `${GIS}/house.png`, systemMenu: true },
};

export const kindOf = (markerType: string): MarkerKind => MARKER_KINDS[markerType] ?? { family: "icon", icon: `${GIS}/pinpoint_marker_red.png`, systemMenu: true };

/** Turns a WPF image path (pack URI / resource path) from a marker property into a web asset URL. */
export function webImagePath(source: string | null | undefined): string | null {
  if (!source) return null;
  const file = source.split("/").pop();
  if (!file) return null;
  if (/NyblIcons/i.test(source)) return `/lift/icons/${file}`;
  if (/Enso\.GIS/i.test(source)) return `${GIS}/${file}`;
  if (/Overview/i.test(source)) return `/lift/overview/${file}`;
  if (/^https?:\/\//i.test(source)) return source;
  return `${GIS}/${file}`;
}
