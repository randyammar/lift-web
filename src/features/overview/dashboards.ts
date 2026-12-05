import type { ComponentType } from "react";

export type DashboardKind = "main" | "executive" | "koc" | "valiant";

export type DashboardProps = { onShowMap: () => void };

/**
 * The four dashboards OverlayView can cover the map with: DashboardV2.DashboardView ("main"),
 * DashboardV2.ExecutiveDashboardView, KOCDashboard.KOCDashboardView and ValiantDashboard.ValiantDashboardView.
 * Each registers itself here (features/overview/dashboards/*).
 */
export const overviewDashboards: Partial<Record<DashboardKind, ComponentType<DashboardProps>>> = {};

export function defineDashboard(kind: DashboardKind, component: ComponentType<DashboardProps>) {
  overviewDashboards[kind] = component;
}
