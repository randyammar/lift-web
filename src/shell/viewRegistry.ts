import type { ComponentType, LazyExoticComponent } from "react";
import type { LucideIcon } from "lucide-react";
import { sameGuid } from "./modules";

export type ViewProps = {
  /** LoadModuleViewCommand payload (e.g. { AssetName }) / view arguments, from the URL. */
  payload: Record<string, string>;
  /** True when shown in a child window (popped out) rather than the foreground frame. */
  inWindow?: boolean;
};

export type ViewDef = {
  /** Stable route key, e.g. "esp-monitoring". */
  key: string;
  /** Owning UI module GUID and its index in UIModuleI.GetViews() — LoadModuleViewCommand(guid, index). */
  module?: string;
  index?: number;
  /** ModuleView.DisplayName (menu) / the EnsoContentControl header. */
  displayName: string;
  header?: string | ((payload: Record<string, string>) => string);
  /** ModuleView.IconPath equivalent under /public. */
  icon?: string;
  /** Icon in the app header's module navigation. */
  navIcon?: LucideIcon;
  /** ModuleView.IsLoadedIntoMenu. */
  inMenu?: boolean;
  /** Rendered in the background frame when its module IsDefault (index 0 views only). */
  background?: boolean;
  /** View.IsHidePopOut / header visibility. */
  hidePopOut?: boolean;
  showHeader?: boolean;
  /** EnsoBaseContainerI.OnClosing side effects when the frame's Close button closes the view. */
  onClose?: () => void;
  component: LazyExoticComponent<ComponentType<ViewProps>> | ComponentType<ViewProps>;
};

const registry: ViewDef[] = [];

export function defineViews(defs: ViewDef[]) {
  for (const def of defs) {
    const existing = registry.findIndex((v) => v.key === def.key);
    if (existing >= 0) registry[existing] = def;
    else registry.push(def);
  }
}

export const allViews = () => registry;
export const viewByKey = (key: string | undefined) => registry.find((v) => v.key === key);
export const viewByModule = (guid: string, index: number) =>
  registry.find((v) => sameGuid(v.module, guid) && (v.index ?? 0) === index);

export function headerOf(view: ViewDef, payload: Record<string, string>) {
  if (typeof view.header === "function") return view.header(payload);
  return view.header ?? view.displayName;
}
