import { useEffect, useReducer } from "react";
import { useTranslation } from "react-i18next";
import { Sparkline } from "@ds/charts/Sparkline";
import type { TokenName } from "@ds/theme/tokens";
import { live } from "../live";
import { toNumber } from "./chartKit";
import { fetchQueueData } from "./useHistory";

/** Live points kept per tag past its queued values (EnsoTrendSparkline on the Default time slice). */
const MAX_POINTS = 600;
/** A released tag's points are kept this long, so a virtualised row scrolling back keeps its line. */
const KEEP_MS = 60_000;

type Buffer = {
  xs: number[];
  ys: number[];
  /** Points kept: MAX_POINTS plus the queued values it started with. */
  limit: number;
  holders: number;
  listeners: Set<() => void>;
  stop: () => void;
  dropTimer: ReturnType<typeof setTimeout> | null;
};
const buffers = new Map<string, Buffer>();

// EnsoTrendSeries.RetrieveQueueData: a new sparkline starts from its Director's queued values. Tags opened in the
// same tick (a list's rows) go in one request.
const queuePending = new Set<string>();
let queueTimer: ReturnType<typeof setTimeout> | null = null;
function requestQueue(tag: string) {
  queuePending.add(tag);
  queueTimer ??= setTimeout(() => {
    queueTimer = null;
    const tags = [...queuePending];
    queuePending.clear();
    for (let i = 0; i < tags.length; i += 50) {
      fetchQueueData(tags.slice(i, i + 50))
        .then((data) => Object.entries(data).forEach(([t, points]) => seed(t, points)))
        .catch(() => {});
    }
  }, 0);
}

/** Puts the queued points before the live ones already recorded. */
function seed(tag: string, points: [number, unknown][]) {
  const buf = buffers.get(tag);
  if (!buf || !points?.length) return;
  const firstLive = buf.xs.length ? buf.xs[0] : Infinity;
  const xs: number[] = [];
  const ys: number[] = [];
  for (const [x, v] of points) {
    const y = toNumber(v);
    if (y === null || x >= firstLive || (xs.length && x <= xs[xs.length - 1])) continue;
    xs.push(x);
    ys.push(y);
  }
  if (!xs.length) return;
  buf.limit = MAX_POINTS + xs.length;
  buf.xs = xs.concat(buf.xs);
  buf.ys = ys.concat(buf.ys);
  buf.listeners.forEach((l) => l());
}

function record(tag: string, buf: Buffer) {
  const v = live.get(tag);
  if (!v) return;
  const y = toNumber(v.v);
  if (y === null) return;
  const x = v.ts ? Date.parse(v.ts) : Date.now();
  if (buf.xs.length && buf.xs[buf.xs.length - 1] >= x) return;
  buf.xs.push(x);
  buf.ys.push(y);
  if (buf.xs.length > buf.limit) {
    buf.xs.splice(0, buf.xs.length - buf.limit);
    buf.ys.splice(0, buf.ys.length - buf.limit);
  }
  // New arrays: React sees the change, the Sparkline re-measures.
  buf.xs = buf.xs.slice();
  buf.ys = buf.ys.slice();
  buf.listeners.forEach((l) => l());
}

/** Keeps recording `tag`'s live values while held; `onChange` fires on every new point. */
export function holdSparkline(tag: string, onChange: () => void): () => void {
  let buf = buffers.get(tag);
  if (!buf) {
    const created: Buffer = { xs: [], ys: [], limit: MAX_POINTS, holders: 0, listeners: new Set(), stop: () => {}, dropTimer: null };
    const off = live.subscribe(tag, () => record(tag, created));
    const release = live.acquire([tag]);
    created.stop = () => {
      off();
      release();
    };
    buffers.set(tag, created);
    record(tag, created);
    requestQueue(tag);
    buf = created;
  }
  const b = buf;
  if (b.dropTimer) {
    clearTimeout(b.dropTimer);
    b.dropTimer = null;
  }
  b.holders++;
  b.listeners.add(onChange);
  return () => {
    b.listeners.delete(onChange);
    if (--b.holders > 0) return;
    b.dropTimer = setTimeout(() => {
      if (b.holders > 0) return;
      b.stop();
      buffers.delete(tag);
    }, KEEP_MS);
  };
}

export function sparklinePoints(tag: string) {
  const b = buffers.get(tag);
  return b ? { xs: b.xs, ys: b.ys } : { xs: [] as number[], ys: [] as number[] };
}

/** Enso.BaseControls.Charting.EnsoTrendSparkline: one tag's live line, no axes or interaction. */
export function LiveSparkline({ tag, token, color, height = 25, className }: { tag: string; token?: TokenName; color?: string; height?: number; className?: string }) {
  const { t: tr } = useTranslation();
  const [, bump] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    let frame = 0;
    const changed = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        bump();
      });
    };
    const release = holdSparkline(tag, changed);
    bump();
    return () => {
      if (frame) cancelAnimationFrame(frame);
      release();
    };
  }, [tag]);
  const { xs, ys } = sparklinePoints(tag);
  return <Sparkline xs={xs} ys={ys} token={token} color={color} height={height} className={className} label={tr("Common_TrendOf", { tag })} />;
}
