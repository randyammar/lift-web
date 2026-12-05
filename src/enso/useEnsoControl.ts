import { useMemo } from "react";
import { configName, useEnsoViewType, useScopedWell } from "./context";
import { useControlConfigs, useRetargetedTags } from "./hooks";
import { splitTags } from "./tagHelper";
import type { ControlConfig } from "./types";

export type EnsoControlOptions = {
  /** Explicit tag(s) (XAML Tags="{Binding SomeTag}" bound to a concrete tag) — used as-is. */
  tag?: string | null;
  /**
   * Use another control's configured tags (XAML Tags="{Binding EspTags[9], Mode=OneWay}" on a unit label
   * that shows the tag of CalculatedOilRateEsp).
   */
  tagOf?: string;
  /** Rewrite configured tags for the WellScope's well (default true). */
  retarget?: boolean;
};

export function configTags(config: ControlConfig | null | undefined): string[] {
  return (config?.tags ?? []).map((t) => t?.tagName).filter((t): t is string => !!t && !!t.trim());
}

/**
 * Resolves an Enso control: its saved configuration ("{View}.{name}") and the tag(s) it shows right now —
 * the configured tags, or another control's, rewritten for the selected well like the WPF view models do.
 */
export function useEnsoControl(name: string | undefined, options: EnsoControlOptions = {}) {
  const viewType = useEnsoViewType();
  const fullName = name ? configName(viewType, name) : undefined;
  const sourceName = options.tagOf ? configName(viewType, options.tagOf) : undefined;
  const { loaded, data } = useControlConfigs([fullName, sourceName]);
  const config = fullName ? data[fullName] ?? null : null;
  const source = sourceName ? data[sourceName] ?? null : config;

  const configured = useMemo(
    () => (options.tag !== undefined && options.tag !== null ? splitTags(options.tag) : configTags(source)),
    [options.tag, source],
  );

  const well = useScopedWell();
  const shouldRetarget = (options.tag === undefined || options.tag === null) && options.retarget !== false && !!well;
  const retargeted = useRetargetedTags(shouldRetarget ? well : null, shouldRetarget ? configured : []);

  const tags = useMemo(
    () => (shouldRetarget ? configured.map((t) => retargeted.map[t] ?? "").flatMap((t) => splitTags(t)) : configured),
    [shouldRetarget, configured, retargeted.map],
  );

  return {
    fullName,
    config,
    loaded: loaded && (!shouldRetarget || retargeted.loaded),
    tags,
  };
}
