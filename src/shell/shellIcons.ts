import type { ReactNode } from "react";

/**
 * The icons of the WPF MainWindow's top-right bar, in their XAML order. Built-in ones (Modules, Windows,
 * Exit) live in AppShell; the tool icons (Tag History, Units, Alarms, Plot Collections, Trend,
 * Dynagraph, Historian Dynagraph, Diagnostics, configuration) register here from their feature, each with
 * the ApplicationRoles permission MainViewModel.LoadIconVisibility checks.
 */
export const ICON_ORDER = {
  modules: 10,
  windows: 20,
  diagnostics: 30,
  tagHistory: 40,
  units: 50,
  configuration: 60,
  alarms: 70,
  plotCollections: 80,
  trend: 90,
  dynagraph: 100,
  historianDynagraph: 110,
  exit: 200,
} as const;

/** Header cluster the icon sits in. */
export type ShellIconGroup = "admin" | "alarms" | "charts";

export type ShellIconDef = {
  key: string;
  order: number;
  group?: ShellIconGroup;
  /** ApplicationRoles constant; omitted = always shown. */
  permission?: string;
  render: () => ReactNode;
};

const icons: ShellIconDef[] = [];

export function defineShellIcons(defs: ShellIconDef[]) {
  for (const def of defs) {
    const i = icons.findIndex((d) => d.key === def.key);
    if (i >= 0) icons[i] = def;
    else icons.push(def);
  }
}

export const shellIcons = () => [...icons].sort((a, b) => a.order - b.order);
