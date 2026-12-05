import { useSyncExternalStore } from "react";

/**
 * Enso.Sole.Lift.Overview.UI.InternalStateVariables.SELECTED_FIELD_NAME — the field picked in the summary
 * overlay's area tiles ("" for a region or nothing). The dashboards and the Monitoring & Optimization
 * summary start from it.
 */
let selectedFieldName = "";
const listeners = new Set<() => void>();

export const overviewState = {
  getSelectedField: () => selectedFieldName,
  setSelectedField(name: string) {
    if (name === selectedFieldName) return;
    selectedFieldName = name;
    for (const l of listeners) l();
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },
};

export function useSelectedFieldName() {
  return useSyncExternalStore(overviewState.subscribe, overviewState.getSelectedField);
}

/**
 * MessageTypes.OperatorSelected (WellsSummaryViewModel.LoadWells → EnsoMap.LoadMapMarkers(operatorAssets)):
 * the map shows only these wells' markers until it is reloaded. null = every marker.
 */
let operatorWells: string[] | null = null;
const operatorListeners = new Set<() => void>();

export const operatorWellsState = {
  get: () => operatorWells,
  set(names: string[] | null) {
    operatorWells = names && names.length ? names : null;
    for (const l of operatorListeners) l();
  },
  subscribe(l: () => void) {
    operatorListeners.add(l);
    return () => {
      operatorListeners.delete(l);
    };
  },
};

export function useOperatorWells() {
  return useSyncExternalStore(operatorWellsState.subscribe, operatorWellsState.get);
}

/** OverlayViewModel.LoadMapViewCommandExecuted, requested from a foreground view (OperatorsView.OnClosing, CloseFrame). */
const mapRequestListeners = new Set<() => void>();

export const overviewMap = {
  request() {
    for (const l of mapRequestListeners) l();
  },
  onRequest(l: () => void) {
    mapRequestListeners.add(l);
    return () => {
      mapRequestListeners.delete(l);
    };
  },
};
