import { useEffect, useMemo, useReducer, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiPost } from "@/lib/api";
import { createBatcher } from "./batcher";
import { configEdits, useConfigEditsVersion } from "./configEdits";
import { live } from "./live";
import type { ControlConfig, Mapping, ModulesResponse, TagDescription, TagValue } from "./types";

// ---------------------------------------------------------------------------------------------------
// Live values
// ---------------------------------------------------------------------------------------------------

/** Current value of one tag, kept live. Undefined until the first value arrives (or for no tag). */
export function useTagValue(tag: string | null | undefined): TagValue | undefined {
  const values = useTagValues(tag ? [tag] : []);
  return tag ? values[tag] : undefined;
}

/**
 * Current values of several tags, kept live. Re-renders at most once per animation frame however many
 * of them change (a dashboard grid can hold hundreds).
 */
export function useTagValues(tags: (string | null | undefined)[]): Record<string, TagValue | undefined> {
  const key = useMemo(() => Array.from(new Set(tags.filter((t): t is string => !!t))).sort().join("\n"), [tags]);
  const [, bump] = useReducer((n: number) => n + 1, 0);

  useEffect(() => {
    const list = key ? key.split("\n") : [];
    if (!list.length) return;
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        bump();
      });
    };
    const unsubscribers = list.map((t) => live.subscribe(t, schedule));
    const release = live.acquire(list);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      unsubscribers.forEach((u) => u());
      release();
    };
  }, [key]);

  const result: Record<string, TagValue | undefined> = {};
  if (key) for (const t of key.split("\n")) result[t] = live.get(t);
  return result;
}

/** The live stream's connection state (NetworkStatusIndicator). */
export function useLiveStatus() {
  const [status, setStatus] = useState(live.status);
  useEffect(() => {
    const off = live.onStatus(setStatus);
    return () => {
      off();
    };
  }, []);
  return status;
}

/**
 * Poll interval for data the gateway also announces over the live channel: fast while the channel is down,
 * a slow safety net while it is open (the push refreshes it).
 */
export function useLivePoll(fallbackMs: number) {
  const status = useLiveStatus();
  return status === "open" ? Math.max(30000, fallbackMs * 10) : fallbackMs;
}

/** Refreshes the alarm / beacon queries whenever the gateway pushes alarmsChanged. Mount once (the shell). */
export function useAlarmPushRefresh() {
  const qc = useQueryClient();
  useEffect(
    () =>
      live.onAlarmsChanged(() => {
        void qc.invalidateQueries({ queryKey: ["alarms"] });
        void qc.invalidateQueries({ queryKey: ["beacons"] });
      }),
    [qc],
  );
}

// ---------------------------------------------------------------------------------------------------
// Batched, session-cached lookups
// ---------------------------------------------------------------------------------------------------

export const controlConfigs = createBatcher<ControlConfig>((names) => apiPost("/api/controls", { names }));

export const tagDescriptions = createBatcher<TagDescription>(async (tags) => {
  const list: TagDescription[] = await apiPost("/api/tags/describe", { tags });
  return Object.fromEntries(list.map((d) => [d.key, d]));
});

/** Clears every per-session cache (called on logout / login). */
export function clearEnsoCaches() {
  controlConfigs.clearAll();
  configEdits.reset();
  tagDescriptions.clearAll();
  retargetCache.clear();
  live.stop();
}

function useBatched<V>(batcher: { load: (k: string) => Promise<V | null> }, keys: (string | null | undefined)[], refresh = 0) {
  const key = useMemo(() => Array.from(new Set(keys.filter((k): k is string => !!k))).sort().join("\n"), [keys]);
  const [state, setState] = useState<{ key: string; data: Record<string, V | null> }>({ key: "", data: {} });
  useEffect(() => {
    let cancelled = false;
    const list = key ? key.split("\n") : [];
    Promise.all(list.map((k) => batcher.load(k).catch(() => null))).then((values) => {
      if (cancelled) return;
      const data: Record<string, V | null> = {};
      list.forEach((k, i) => (data[k] = values[i]));
      setState({ key, data });
    });
    return () => {
      cancelled = true;
    };
  }, [key, batcher, refresh]);
  return { loaded: state.key === key, data: state.key === key ? state.data : ({} as Record<string, V | null>) };
}

const NO_UNITS: Record<string, string> = {};

/**
 * DataCenter.UserUnits: this user's unit per unit type ("Length" → "ft"), which the chart axis titles use. Its
 * key starts with "tags", so saving new units in the units selector reloads it.
 */
export function useUserUnits(): Record<string, string> {
  const { data } = useQuery<Record<string, string>>({ queryKey: ["tags", "units"], queryFn: () => apiGet("/api/tags/units"), staleTime: Infinity });
  return data ?? NO_UNITS;
}

/** Saved control configurations by full name ("{ViewType}.{x:Name}"). Missing names map to null. */
/** Saved configurations, with the runtime configurator's pending changes on top (configEdits). */
export function useControlConfigs(names: (string | null | undefined)[]) {
  const version = useConfigEditsVersion();
  const result = useBatched(controlConfigs, names, version);
  return useMemo(() => {
    if (!result.loaded) return result;
    const data: Record<string, ControlConfig | null> = { ...result.data };
    for (const k of Object.keys(data)) {
      const edit = configEdits.get(k);
      if (edit !== undefined) data[k] = edit;
    }
    return { loaded: true, data };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, version]);
}

export function useControlConfig(name: string | null | undefined): { loaded: boolean; config: ControlConfig | null } {
  const { loaded, data } = useControlConfigs(name ? [name] : []);
  return { loaded: !name || loaded, config: name ? data[name] ?? null : null };
}

export function useTagDescriptions(tags: (string | null | undefined)[]) {
  return useBatched(tagDescriptions, tags);
}

export function useTagDescription(tag: string | null | undefined): TagDescription | null {
  const { data } = useTagDescriptions(tag ? [tag] : []);
  return tag ? data[tag] ?? null : null;
}

// ---------------------------------------------------------------------------------------------------
// Well retargeting (OverlayViewModel.GetUpdated*Tags) — see gateway WellsController
// ---------------------------------------------------------------------------------------------------

const retargetCache = new Map<string, Promise<Record<string, string>>>();

async function retarget(well: string, tags: string[]): Promise<Record<string, string>> {
  const result: string[] = await apiPost("/api/wells/retarget", { well, tags });
  return Object.fromEntries(tags.map((t, i) => [t, result[i]]));
}

/** Maps each configured tag to the same tag on `well` (or "NULL.x" when the well has no such device). */
export function useRetargetedTags(well: string | null | undefined, tags: (string | null | undefined)[]) {
  // Keyed by content, never by array identity: callers often pass a fresh array every render.
  const listKey = Array.from(new Set(tags.filter((t): t is string => !!t))).sort().join("\n");
  const cacheKey = well && listKey ? well + "\u0000" + listKey : "";
  const [state, setState] = useState<{ key: string; map: Record<string, string> }>({ key: "", map: {} });
  useEffect(() => {
    if (!cacheKey) return;
    let cancelled = false;
    let promise = retargetCache.get(cacheKey);
    if (!promise) {
      promise = retarget(well!, listKey.split("\n"));
      retargetCache.set(cacheKey, promise);
      promise.catch(() => retargetCache.delete(cacheKey));
    }
    promise
      .then((map) => {
        if (!cancelled) setState((s) => (s.key === cacheKey ? s : { key: cacheKey, map }));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheKey]);
  return { loaded: !cacheKey || state.key === cacheKey, map: state.key === cacheKey ? state.map : EMPTY_MAP };
}

const EMPTY_MAP: Record<string, string> = {};

// ---------------------------------------------------------------------------------------------------
// Shell data
// ---------------------------------------------------------------------------------------------------

export function useModules() {
  return useQuery<ModulesResponse>({ queryKey: ["modules"], queryFn: () => apiGet("/api/modules"), staleTime: Infinity });
}

/** True when the user's AvailableModules include this module GUID (UIModuleCenter.ContainsKey). */
export function useModuleAvailable(guid: string): boolean {
  const { data } = useModules();
  return !!data?.modules.some((m) => m.guid?.toLowerCase() === guid.toLowerCase());
}

export function usePermissions(names: string[]) {
  const key = useMemo(() => [...names].sort(), [names]);
  return useQuery<Record<string, boolean>>({
    queryKey: ["permissions", key],
    queryFn: () => apiPost("/api/modules/permissions", { names: key }),
    staleTime: Infinity,
    enabled: key.length > 0,
  });
}

export function useMappings(moduleGuid: string) {
  return useQuery<Mapping[]>({
    queryKey: ["mappings", moduleGuid.toLowerCase()],
    queryFn: () => apiGet(`/api/mappings/${moduleGuid}`),
    staleTime: 5 * 60 * 1000,
  });
}

/** One mapping's default value / tag by variable name. */
export function useMapping(moduleGuid: string, variableName: string): Mapping | undefined {
  const { data } = useMappings(moduleGuid);
  return data?.find((m) => m.variableName === variableName);
}
