import { API_BASE, apiPost, endSession, getSessionId } from "@/lib/api";
import { configuredTransport, createRealtimeTransport, ReconnectRequiredError, type RealtimeStatus, type RealtimeTransport } from "@/lib/realtime";
import type { TagValue } from "./types";

export type LiveStatus = RealtimeStatus;

/** What the gateway pushes (gateway Live/ILiveConnection.cs, LiveEvents). */
export type LiveEvents = {
  hello: { connectionId: string };
  tags: TagValue[];
  sessionEnded: { reason?: string };
  /** Triggered alarms / activated beacons changed (no payload — re-read the filtered lists). */
  alarmsChanged: Record<string, never>;
};

/** What the browser calls on the gateway (LiveSignalRHub methods / POST /api/live/{id}/{method}). */
export type LiveMethods = {
  subscribe: { args: [string[]]; result: { values: TagValue[]; denied: string[] } };
  unsubscribe: { args: [string[]]; result: unknown };
};

type Listener = () => void;

const SUBSCRIBE_CHUNK = 2000;

/**
 * The browser side of gateway/Live/LiveHub — what the WPF controls get from DataCenter.DataCenterUpdated.
 * One realtime channel per tab (SignalR by default, see lib/realtime); components acquire/release tags
 * (ref-counted), new tags are subscribed in one batched call that also returns their current values, and changed
 * values arrive as "tags" events. After a reconnect to a new channel every held tag is subscribed again.
 */
export class LiveClient {
  private values = new Map<string, TagValue>();
  private listeners = new Map<string, Set<Listener>>();
  private refs = new Map<string, number>();
  private denied = new Set<string>();
  private toSubscribe = new Set<string>();
  private toUnsubscribe = new Set<string>();
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private transport: RealtimeTransport<LiveEvents, LiveMethods>;
  private started = false;

  constructor(transport?: RealtimeTransport<LiveEvents, LiveMethods>) {
    this.transport =
      transport ??
      createRealtimeTransport<LiveEvents, LiveMethods>(configuredTransport(), {
        baseUrl: API_BASE,
        sessionId: getSessionId,
        events: ["hello", "tags", "sessionEnded", "alarmsChanged"],
        signalr: { hubName: "liveHub" },
        sse: {
          streamPath: "/api/live",
          invokePath: "/api/live",
          eventAliases: { "session-ended": "sessionEnded" },
          body: (_method, args) => ({ tags: args[0] }),
          headers: () => ({ "X-Session-Id": getSessionId() }),
        },
      });
    this.transport.on("hello", () => {
      // A new channel: (re)subscribe everything held — the gateway knows nothing about it yet.
      for (const tag of this.refs.keys()) this.toSubscribe.add(tag);
      this.toUnsubscribe.clear();
      this.scheduleFlush(0);
    });
    this.transport.on("tags", (list) => {
      for (const v of list) this.setValue(v);
    });
    this.transport.on("sessionEnded", (payload) => {
      this.stop();
      endSession(payload?.reason ?? "");
    });
  }

  /** Called whenever the gateway says alarms / beacons changed. */
  onAlarmsChanged(listener: () => void) {
    return this.transport.on("alarmsChanged", () => listener());
  }

  get status(): LiveStatus {
    return this.transport.status;
  }

  /** Which library carries the channel ("signalr", "sse"). */
  get transportKind() {
    return this.transport.kind;
  }

  /** Opens the channel (once per tab; no-op without a session or outside a real browser, e.g. in tests). */
  start() {
    if (this.started || !getSessionId() || typeof window === "undefined" || /jsdom/i.test(navigator.userAgent)) return;
    this.started = true;
    void this.transport.start();
  }

  stop() {
    this.started = false;
    this.transport.stop();
    this.values.clear();
    this.refs.clear();
    this.denied.clear();
    this.toSubscribe.clear();
    this.toUnsubscribe.clear();
  }

  onStatus(listener: (s: LiveStatus) => void) {
    return this.transport.onStatus(listener);
  }

  get(tag: string): TagValue | undefined {
    return this.values.get(tag);
  }

  isDenied(tag: string): boolean {
    return this.denied.has(tag);
  }

  /** Holds tags live until the returned release function is called. */
  acquire(tags: string[]): () => void {
    const unique = Array.from(new Set(tags.filter((t) => !!t)));
    for (const tag of unique) {
      const n = this.refs.get(tag) ?? 0;
      this.refs.set(tag, n + 1);
      if (n === 0) {
        this.toUnsubscribe.delete(tag);
        if (!this.values.has(tag)) this.toSubscribe.add(tag);
      }
    }
    if (this.toSubscribe.size) this.scheduleFlush(15);
    this.start();
    let released = false;
    return () => {
      if (released) return;
      released = true;
      for (const tag of unique) {
        const n = (this.refs.get(tag) ?? 1) - 1;
        if (n <= 0) {
          this.refs.delete(tag);
          this.toSubscribe.delete(tag);
          this.toUnsubscribe.add(tag);
        } else this.refs.set(tag, n);
      }
      // Unsubscribe lazily: views switching wells/tabs often take the same tags back within moments.
      this.scheduleFlush(5000);
    };
  }

  subscribe(tag: string, listener: Listener): () => void {
    let set = this.listeners.get(tag);
    if (!set) this.listeners.set(tag, (set = new Set()));
    set.add(listener);
    return () => {
      set!.delete(listener);
      if (set!.size === 0) this.listeners.delete(tag);
    };
  }

  private setValue(v: TagValue) {
    this.values.set(v.t, v);
    const set = this.listeners.get(v.t);
    if (set) for (const l of set) l();
  }

  private scheduleFlush(delay: number) {
    if (this.flushTimer) {
      if (delay > 50) return; // a sooner flush is already coming
      clearTimeout(this.flushTimer);
    }
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      void this.flush();
    }, delay);
  }

  private async flush() {
    const open = this.transport.status === "open";
    // Without an open channel, fetch current values once so the screen fills in; the "hello" handler subscribes
    // them for updates as soon as the channel is open.
    const subscribe = Array.from(this.toSubscribe);
    const unsubscribe = Array.from(this.toUnsubscribe).filter((t) => !this.refs.has(t));
    this.toUnsubscribe.clear();
    try {
      if (subscribe.length) {
        // In chunks: after a reconnect every held tag (thousands on the big summaries) is subscribed again, and
        // /api/tags/values takes at most 5000 per request.
        this.toSubscribe.clear(); // without a channel, "hello" subscribes every held tag anyway
        for (let i = 0; i < subscribe.length; i += SUBSCRIBE_CHUNK) {
          const part = subscribe.slice(i, i + SUBSCRIBE_CHUNK);
          if (open) {
            const result = await this.transport.invoke("subscribe", part);
            for (const v of result.values) this.setValue(v);
            for (const d of result.denied) this.denied.add(d);
          } else {
            const values: TagValue[] = await apiPost(`/api/tags/values`, { tags: part });
            for (const v of values) this.setValue(v);
          }
        }
      }
      if (unsubscribe.length) {
        for (const t of unsubscribe) this.values.delete(t);
        if (open) await this.transport.invoke("unsubscribe", unsubscribe);
      }
    } catch (err) {
      if (err instanceof ReconnectRequiredError) {
        // The gateway forgot this channel (restart) — open a new one; "hello" resubscribes.
        void this.transport.restart();
      } else if (open) {
        for (const t of subscribe) this.toSubscribe.add(t);
        this.scheduleFlush(3000);
      }
    }
  }
}

export const live = new LiveClient();
