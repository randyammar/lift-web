import type { Asset } from "@/enso/types";

// GET /api/gis/map — see gateway GisController.

export type MarkerProperty = { tag: string | null; value: string | null };

export type MarkerAction = {
  guid: string;
  /** EnsoTriggers: "MouseHover" | "LeftMouseClick" | "LeftMouseDoubleClick" | "RightMouseClick" */
  trigger: string;
  triggerGuid: string;
  actionGuid: string;
  /** Short WPF class name, e.g. "LaunchESPMonitoringAction", "ShowWellInfo" */
  action: string;
  arguments: string | null;
  /** ShowMeasurementWindowAction text */
  text?: string | null;
};

export type GisMarker = {
  id: number;
  markerGuid: string;
  name: string;
  displayName: string | null;
  /** Short WPF marker class name, e.g. "EspWellMarker" */
  markerType: string;
  asset: Asset | null;
  /** [latitude, longitude] pairs */
  coordinates: [number, number][];
  properties: Record<string, MarkerProperty>;
  actions: MarkerAction[];
};

export type GisLayer = {
  id: number;
  name: string;
  displayName: string | null;
  displayOrder: number;
  isInitiallyVisible: boolean;
  zoomRangeMin: number;
  zoomRangeMax: number;
  isDynamic: boolean;
  isSelectable: boolean;
  markers: GisMarker[];
};

export type GisLayerCollection = {
  id: number;
  name: string;
  displayName: string | null;
  displayOrder: number;
  isInitiallyVisible: boolean;
  layers: GisLayer[];
};

export type GisMapData = {
  properties: Record<string, string>;
  layerCollections: GisLayerCollection[];
};
