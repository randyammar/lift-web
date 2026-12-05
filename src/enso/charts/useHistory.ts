import { useEffect, useMemo, useState } from "react";
import { apiGet, apiPost, apiPostNdjson } from "@/lib/api";

export type HistoryPoint = [number, unknown]; // [epoch ms, value]

export type HistoryState = {
  data: Record<string, HistoryPoint[]>;
  loading: boolean;
  error: string | null;
};

/**
 * Historian data for tags in [from, to] — HistorianAudienceStreamingService.RetrieveHistoricals through
 * POST /api/historian. Chunks accumulate as they stream in (like the WPF charts filling progressively);
 * changing the inputs cancels the previous request.
 */
export function useHistory(
  tags: string[],
  from: Date | null,
  to: Date | null,
  options: { resolutionMinutes?: number; ascending?: boolean; enabled?: boolean; reloadKey?: unknown } = {},
): HistoryState {
  const key = useMemo(() => [...new Set(tags.filter(Boolean))].sort().join("\n"), [tags]);
  const fromMs = from?.getTime() ?? null;
  const toMs = to?.getTime() ?? null;
  const enabled = options.enabled !== false && !!key && fromMs !== null && toMs !== null && toMs > fromMs;
  const [state, setState] = useState<HistoryState>({ data: {}, loading: false, error: null });

  useEffect(() => {
    if (!enabled) {
      setState({ data: {}, loading: false, error: null });
      return;
    }
    const controller = new AbortController();
    const data: Record<string, HistoryPoint[]> = {};
    setState({ data: {}, loading: true, error: null });
    let pending = false;
    const publish = () => {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        if (!controller.signal.aborted) setState((s) => ({ ...s, data: { ...data } }));
      });
    };
    apiPostNdjson(
      "/api/historian",
      {
        tags: key.split("\n"),
        from: new Date(fromMs!).toISOString(),
        to: new Date(toMs!).toISOString(),
        resolutionMinutes: options.resolutionMinutes ?? 0,
        ascending: options.ascending ?? false,
      },
      (line) => {
        if (line.chunk) {
          for (const [tag, points] of Object.entries(line.chunk as Record<string, HistoryPoint[]>)) {
            (data[tag] ??= []).push(...points);
          }
          publish();
        }
        if (line.done) {
          for (const tag of Object.keys(data)) data[tag].sort((a, b) => a[0] - b[0]);
          if (!controller.signal.aborted) setState({ data: { ...data }, loading: false, error: line.error ?? null });
        }
      },
      controller.signal,
    ).catch((err) => {
      if (!controller.signal.aborted) setState({ data: { ...data }, loading: false, error: String(err?.message ?? err) });
    });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, key, fromMs, toMs, options.resolutionMinutes, options.ascending, options.reloadKey]);

  return state;
}

/**
 * The values the tags' Directors have buffered (EnsoTrendSeries.RetrieveQueueData through POST /api/historian/queue):
 * what a trend on the Default (live) time slice starts with before live values arrive.
 */
export async function fetchQueueData(tags: string[]): Promise<Record<string, HistoryPoint[]>> {
  return ((await apiPost("/api/historian/queue", { tags })) as Record<string, HistoryPoint[]> | null) ?? {};
}

/** {@link fetchQueueData} as chart state; `enabled` false (a historian slice) leaves it empty. */
export function useQueueData(tags: string[], options: { enabled?: boolean; reloadKey?: unknown } = {}): HistoryState {
  const key = useMemo(() => [...new Set(tags.filter(Boolean))].sort().join("\n"), [tags]);
  const enabled = options.enabled !== false && !!key;
  const [state, setState] = useState<HistoryState>({ data: {}, loading: false, error: null });

  useEffect(() => {
    if (!enabled) {
      setState({ data: {}, loading: false, error: null });
      return;
    }
    let cancelled = false;
    setState({ data: {}, loading: true, error: null });
    fetchQueueData(key.split("\n"))
      .then((data) => {
        if (!cancelled) setState({ data, loading: false, error: null });
      })
      .catch(() => {
        // WPF logs a failed queue request and the trend just continues with live values.
        if (!cancelled) setState({ data: {}, loading: false, error: null });
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, key, options.reloadKey]);

  return state;
}

/**
 * TagHistoryViewModel / WellDiagnosticsViewModel's guard before a fetch (GET /api/historian/status). A gateway that
 * can't answer is taken as "available", so the fetch itself reports any real failure.
 */
export async function historianAvailable(): Promise<boolean> {
  try {
    const res = (await apiGet("/api/historian/status")) as { available?: boolean } | null;
    return res?.available !== false;
  } catch {
    return true;
  }
}
