import type { PlotCollection, PlotItem } from "./model";

// Enso.UI.ApplicationBase.PlotCollections editing: PlotCollectionsViewModel's commands and PlotCollectionCanvas's
// arrangements, as pure functions over the collection the browser edits.

export const VIEW_TYPE = "Enso.UI.ApplicationBase.PlotCollections.PlotCollectionsView";
/** PlotCollectionCanvas.AddPlotToCollection: chart.Name = "_" + Guid with '-' → '_'. */
export const chartConfigName = (guid: string) => `${VIEW_TYPE}._${guid.replace(/-/g, "_")}`;

export type ChartKind = "trend" | "plot" | "dynagraph" | "historianDynagraph";

/** AddNew…CommandExecuted: the title each chart type starts with. */
export const NEW_CHART_TITLE: Record<ChartKind, string> = {
  trend: "Nybl Trend",
  plot: "Nybl Plot",
  dynagraph: "Nybl Dynagraph",
  historianDynagraph: "Nybl Historian Dynagraph",
};

/** The configuration type each chart creates in the configurator. */
export const CHART_CONFIG_KIND: Record<ChartKind, string> = {
  trend: "EnsoTrendConfiguration",
  plot: "EnsoPlotConfiguration",
  dynagraph: "EnsoDynagraphConfiguration",
  historianDynagraph: "EnsoHistorianDynagraphConfiguration",
};

/** copyFrom: the chart whose configuration a copy starts from; slideFrom / slideTo / resetKey: the toolbar's per-chart window and Reset Axes. */
export type EditablePlotItem = PlotItem & { copyFrom?: string; slideFrom?: string; slideTo?: string; resetKey?: number };
export type EditableCollection = Omit<PlotCollection, "items"> & { items: EditablePlotItem[]; isEditable: boolean; isUnsaved: boolean; isLocked: boolean };

const newGuid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
      });

/** AddNewPlotCollectionCommandExecuted: "Untitled", public, owned by the current user, unsaved. */
export function newCollection(owner: string): EditableCollection {
  return { id: 0, guid: newGuid(), name: "Untitled", description: "", visibility: "Public", owner, modified: "", items: [], isEditable: true, isUnsaved: true, isLocked: false };
}

/**
 * AddNewTrend / Plot / Dynagraph / HistorianDynagraph: at (30, 50), 500 × 300 — or, with "fixed new size" on,
 * the size of the selected chart (GetNewWidth / GetNewHeight).
 */
export function newChart(kind: ChartKind, size?: { width: number; height: number } | null): EditablePlotItem {
  const guid = newGuid();
  return {
    guid,
    title: NEW_CHART_TITLE[kind],
    left: 30,
    top: 50,
    width: size?.width ?? 500,
    height: size?.height ?? 300,
    kind,
    className: "",
    timeSlice: "Default",
    deviceName: null,
    isMaximized: false,
    configName: chartConfigName(guid),
    copyConfigName: null,
    customStart: "",
    customEnd: "",
    loadCustomHistorian: false,
  };
}

/** CopyToNewPlotCollectionCommandExecuted: "{name} - Copy", the current user's, each chart a copy starting from the original's configuration. */
export function copyCollection(source: EditableCollection, owner: string): EditableCollection {
  return {
    ...source,
    id: 0,
    guid: newGuid(),
    name: `${source.name} - Copy`,
    owner,
    isEditable: true,
    isUnsaved: true,
    isLocked: false,
    items: source.items.map((i) => {
      const guid = newGuid();
      return { ...i, guid, configName: chartConfigName(guid), copyFrom: i.copyFrom ?? i.guid };
    }),
  };
}

const MIN_TILE = 200; // PlotCollectionCanvas.mMinWidthOnTiling / mMinHeightOnTiling

/** TileChildrenHorizontally: one row each, the viewport's height shared (at least 200 px each, else it scrolls). */
export function tileHorizontally(items: EditablePlotItem[], viewport: { width: number; height: number }): EditablePlotItem[] {
  const n = items.length;
  if (!n) return items;
  const rowHeight = viewport.height > MIN_TILE * n ? viewport.height / n : MIN_TILE;
  return items.map((i, k) => ({ ...i, isMaximized: false, left: 2, top: rowHeight * k + 2, width: viewport.width - 4, height: rowHeight - 4 }));
}

/** TileChildrenVertically: one column each. */
export function tileVertically(items: EditablePlotItem[], viewport: { width: number; height: number }): EditablePlotItem[] {
  const n = items.length;
  if (!n) return items;
  const colWidth = viewport.width > MIN_TILE * n ? viewport.width / n : MIN_TILE;
  return items.map((i, k) => ({ ...i, isMaximized: false, left: colWidth * k + 2, top: 2, width: colWidth - 4, height: viewport.height - 4 }));
}

/**
 * CheckFitToWindow / CheckHorizontalFitToWindow / CheckVerticalFitToWindow: every chart grows (and moves) by the
 * share of the viewport left free to the right / below the right-most / bottom-most chart.
 */
export function fitToWindow(items: EditablePlotItem[], viewport: { width: number; height: number }, mode: "both" | "horizontal" | "vertical"): EditablePlotItem[] {
  if (!items.length) return items;
  const totalWidth = viewport.width - 5;
  const totalHeight = viewport.height - 5;
  const right = Math.max(...items.map((i) => i.left + i.width));
  const bottom = Math.max(...items.map((i) => i.top + i.height));
  const px = (totalWidth - right) / totalWidth;
  const py = (totalHeight - bottom) / totalHeight;
  return items.map((i) => ({
    ...i,
    width: mode === "vertical" ? i.width : i.width + px * i.width,
    left: mode === "vertical" ? i.left : i.left + px * i.left,
    height: mode === "horizontal" ? i.height : i.height + py * i.height,
    top: mode === "horizontal" ? i.top : i.top + py * i.top,
  }));
}

/** The historian slider's periods (minutes). */
export const HISTORIAN_SLIDE_OPTIONS: [string, number][] = [
  ["8 hours", 480],
  ["24 hour", 1440],
  ["1 month", 43200],
  ["3 months", 129600],
  ["6 months", 259200],
];

export type Window = { from: Date; to: Date };

/**
 * EnsoTrend.SlideHistorianDuration*: forward → [end − d/2, end + d], backward → [start − d, start + d/2],
 * to end → [base end − d, base end], to start → [base start, base start + d], reset → the base window.
 */
export function slideWindow(current: Window, base: Window, minutes: number, op: "forward" | "backward" | "toEnd" | "toStart" | "reset"): Window {
  const d = minutes * 60000;
  switch (op) {
    case "forward":
      return { from: new Date(current.to.getTime() - d / 2), to: new Date(current.to.getTime() + d) };
    case "backward":
      return { from: new Date(current.from.getTime() - d), to: new Date(current.from.getTime() + d / 2) };
    case "toEnd":
      return { from: new Date(base.to.getTime() - d), to: base.to };
    case "toStart":
      return { from: base.from, to: new Date(base.from.getTime() + d) };
    default:
      return base;
  }
}

/** ExtendedLayoutModel: "Private", "Public" or "Public,Group A,Group B". */
export function visibilityString(mode: "Private" | "Public", groups: string[]) {
  return mode === "Private" ? "Private" : groups.length ? `Public,${groups.join(",")}` : "Public";
}

export function parseVisibility(visibility: string): { mode: "Private" | "Public"; groups: string[] } {
  const parts = visibility.split(",").map((p) => p.trim()).filter(Boolean);
  if (parts[0] === "Private") return { mode: "Private", groups: [] };
  return { mode: "Public", groups: parts.slice(1) };
}

/** Moving / resizing on the canvas: never above or left of the canvas, never smaller than the chart header. */
export const clampItem = (i: EditablePlotItem): EditablePlotItem => ({ ...i, left: Math.max(0, i.left), top: Math.max(0, i.top), width: Math.max(150, i.width), height: Math.max(100, i.height) });
