import { createContext, useContext, type ReactNode } from "react";

/**
 * The WPF view an Enso control sits in. BaseControlA.GenerateConfigurationName names a control's saved
 * configuration "{ParentViewType}.{x:Name}" (the nearest EnsoBaseContainer / UserControl type), so the React
 * port of each view wraps its controls in <EnsoView type="Enso.Sole.Lift.Overview.UI.OverlayView">.
 */
const EnsoViewContext = createContext<string>("");

export function EnsoView({ type, children }: { type: string; children: ReactNode }) {
  return <EnsoViewContext.Provider value={type}>{children}</EnsoViewContext.Provider>;
}

export function useEnsoViewType() {
  return useContext(EnsoViewContext);
}

export function configName(viewType: string, name: string) {
  return viewType ? `${viewType}.${name}` : name;
}

/**
 * The selected well a view shows. Controls inside take their configured (example-well) tags and show the
 * same tags on this well — OverlayViewModel's EspTags/SrpTags/NaturalFlowTags rewriting. No well = the
 * configured tags as saved.
 */
const WellScopeContext = createContext<string | null>(null);

export function WellScope({ well, children }: { well: string | null | undefined; children: ReactNode }) {
  return <WellScopeContext.Provider value={well ?? null}>{children}</WellScopeContext.Provider>;
}

export function useScopedWell() {
  return useContext(WellScopeContext);
}

/** Shell actions Enso controls can trigger (double-click a label → trend window, as in WPF). */
export type EnsoShellActions = {
  openTrend?: (tags: string[], title?: string) => void;
  /** LoadAssetPropertiesViewCommand(assetName) — "" = the selected well. */
  openAssetProperties?: (assetName: string) => void;
  /** LoadAssetTrendsViewCommand(assetName). */
  openAssetTrends?: (assetName: string) => void;
  /** ViewAssetActiveAlarmsCommand(assetName). */
  openAssetAlarms?: (assetName: string) => void;
  /** ViewTagActiveAlarmsCommand(tagName): ActivatedBeaconView on HISTORY, searching that tag. */
  openTagAlarms?: (tagName: string) => void;
  /** LoadAssetPropertiesHistoryCommand(tagNames): Tag History with those tags fetched. */
  openTagHistory?: (tagNames: string[]) => void;
  /** A plain text child window. */
  openTextWindow?: (title: string, text: string) => void;
  /** ActivatedBeaconView on its HISTORY tab, searching [from, to] (the dashboard's FPI double-click). */
  openBeaconHistory?: (range: { from: Date; to: Date }) => void;
  /**
   * ShowWellDiagnosticsAction: Nybl.Module.WellDiagnostics' view in an 800 × 500 child window — from a beacon event
   * action, or CTRL + click on an FPIndicator series (hasCustomRange: ten minutes around the point).
   */
  openWellDiagnostics?: (args: { assetName: string; timestamp: Date; displayName: string | null; hasCustomRange: boolean }) => void;
};

const ShellActionsContext = createContext<EnsoShellActions>({});

export function EnsoShellActionsProvider({ value, children }: { value: EnsoShellActions; children: ReactNode }) {
  return <ShellActionsContext.Provider value={value}>{children}</ShellActionsContext.Provider>;
}

export function useEnsoShellActions() {
  return useContext(ShellActionsContext);
}
