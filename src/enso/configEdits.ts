import { useSyncExternalStore } from "react";
import { apiPost } from "@/lib/api";
import type { ControlConfig } from "./types";

/**
 * The browser side of BaseControlCache's pending actions: the runtime configurator changes a control's
 * configuration here (it shows at once, as WPF's SaveConfigurationToCache does) and the Save Configuration icon
 * writes everything pending to the Director (SaveCacheToDatabase). "Clear" marks a configuration for deletion.
 */
type Edit = { config: ControlConfig } | { deleted: true };

const edits = new Map<string, Edit>();
const listeners = new Set<() => void>();
let version = 0;

const emit = () => {
  version++;
  for (const l of listeners) l();
};

export const configEdits = {
  /** The pending configuration: a value, null (cleared) or undefined (no pending change). */
  get(name: string): ControlConfig | null | undefined {
    const e = edits.get(name);
    if (!e) return undefined;
    return "deleted" in e ? null : e.config;
  },
  set(name: string, config: ControlConfig) {
    edits.set(name, { config });
    emit();
  },
  clear(name: string) {
    edits.set(name, { deleted: true });
    emit();
  },
  /** Drops pending changes (e.g. for the plot collection charts, which are saved with their collection). */
  discard(names: string[]) {
    let changed = false;
    for (const n of names) changed = edits.delete(n) || changed;
    if (changed) emit();
  },
  pending(filter: (name: string) => boolean = () => true) {
    const save: Record<string, ControlConfig> = {};
    const remove: string[] = [];
    for (const [name, e] of edits) {
      if (!filter(name)) continue;
      if ("deleted" in e) remove.push(name);
      else save[name] = e.config;
    }
    return { save, remove };
  },
  hasUnsaved: (filter: (name: string) => boolean = () => true) => [...edits.keys()].some(filter),
  subscribe(l: () => void) {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },
  reset() {
    edits.clear();
    emit();
  },
  get version() {
    return version;
  },
};

export function useConfigEditsVersion() {
  return useSyncExternalStore(configEdits.subscribe, () => configEdits.version);
}

export const PLOT_COLLECTION_PREFIX = "Enso.UI.ApplicationBase.PlotCollections.PlotCollectionsView.";
const isViewControl = (name: string) => !name.startsWith(PLOT_COLLECTION_PREFIX);

/** "Save Configuration": every pending view-control change (plot collection charts go with their collection). */
export async function saveConfigEdits(onSaved: (names: string[]) => void) {
  const { save, remove } = configEdits.pending(isViewControl);
  const names = [...Object.keys(save), ...remove];
  if (names.length === 0) return;
  await apiPost("/api/controls/save", { save, delete: remove });
  configEdits.discard(names);
  onSaved(names);
}

export const hasUnsavedViewConfigs = () => configEdits.hasUnsaved(isViewControl);
