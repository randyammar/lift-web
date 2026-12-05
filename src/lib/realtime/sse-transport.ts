import { Emitter, ReconnectRequiredError, type EventMap, type MethodMap, type RealtimeTransport, type TransportOptions } from "./types";

export type SseOptions<E extends EventMap> = {
  /** e.g. "/api/live". */
  streamPath: string;
  /** e.g. "/api/live" → POST /api/live/{connectionId}/{method}. */
  invokePath: string;
  /** Wire name → event name, where the stream uses other names (e.g. "session-ended" → "sessionEnded"). */
  eventAliases?: Record<string, keyof E & string>;
  /** Builds a method's request body from its arguments (default: the first argument). */
  body?: (method: string, args: unknown[]) => unknown;
  /** Request headers for invoke (e.g. the session header). */
  headers?: () => Record<string, string>;
};

/**
 * RealtimeTransport over server-sent events + REST — the alternative to SignalR (and what the mocked browser suite
 * uses). Events arrive on one EventSource (`streamPath?sessionId=`); `invoke(method, payload)` POSTs to
 * `{invokePath}/{connectionId}/{method}`. The connection id comes from the `hello` event.
 */
export class SseTransport<E extends EventMap, M extends MethodMap> implements RealtimeTransport<E, M> {
  readonly kind = "sse";
  private emitter = new Emitter<E>();
  private source: EventSource | null = null;
  private connectionId: string | null = null;
  private stopped = true;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly options: TransportOptions<E> & SseOptions<E>;

  constructor(options: TransportOptions<E> & SseOptions<E>) {
    this.options = options;
  }

  get status() {
    return this.emitter.status;
  }

  on<K extends keyof E & string>(event: K, handler: (payload: E[K]) => void) {
    return this.emitter.on(event, handler);
  }

  onStatus(listener: Parameters<Emitter<E>["onStatus"]>[0]) {
    return this.emitter.onStatus(listener);
  }

  async start() {
    this.stopped = false;
    if (this.source || typeof EventSource === "undefined") return;
    this.emitter.setStatus("connecting");
    const es = new EventSource(`${this.options.baseUrl}${this.options.streamPath}?sessionId=${encodeURIComponent(this.options.sessionId())}`);
    this.source = es;
    const wire = new Map<string, keyof E & string>();
    for (const e of this.options.events) wire.set(e, e);
    for (const [alias, e] of Object.entries(this.options.eventAliases ?? {})) wire.set(alias, e);
    for (const [name, event] of wire) {
      es.addEventListener(name, (msg) => {
        const payload = JSON.parse((msg as MessageEvent).data ?? "null");
        if (event === "hello" && payload && typeof payload.connectionId === "string") {
          this.connectionId = payload.connectionId;
          this.emitter.setStatus("open");
        }
        this.emitter.emit(event, payload);
      });
    }
    es.onerror = () => {
      this.connectionId = null;
      if (es.readyState === EventSource.CLOSED) {
        // The gateway refused the stream (e.g. 401) or went away for good; try a fresh one shortly.
        this.source = null;
        this.emitter.setStatus("reconnecting");
        if (!this.stopped) this.retryTimer = setTimeout(() => void this.start(), 5000);
      } else {
        this.emitter.setStatus("reconnecting"); // EventSource retries by itself
      }
    };
  }

  stop() {
    this.stopped = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.source?.close();
    this.source = null;
    this.connectionId = null;
    this.emitter.setStatus("idle");
  }

  async restart() {
    this.stop();
    await this.start();
  }

  async invoke<K extends keyof M & string>(method: K, ...args: M[K]["args"]): Promise<M[K]["result"]> {
    const conn = this.connectionId;
    if (!conn) throw new Error("The realtime connection is not open.");
    const body = this.options.body ? this.options.body(method, args) : args[0];
    const res = await fetch(`${this.options.baseUrl}${this.options.invokePath}/${conn}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...this.options.headers?.() },
      body: JSON.stringify(body ?? {}),
    });
    if (res.status === 410) throw new ReconnectRequiredError();
    if (!res.ok) {
      let message = `${res.status} ${res.statusText}`;
      try {
        message = (await res.json())?.message ?? message;
      } catch {
        /* no body */
      }
      throw new Error(message);
    }
    return (await res.json()) as M[K]["result"];
  }
}
