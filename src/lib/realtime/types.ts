/**
 * Transport-neutral realtime contract. The app talks to `RealtimeTransport` only — events it receives (`on`) and
 * methods it calls on the server (`invoke`) — so the library underneath (SignalR today, server-sent events as the
 * alternative, anything else later) is one implementation of this interface, chosen in `createRealtimeTransport`.
 */
export type RealtimeStatus = "idle" | "connecting" | "open" | "reconnecting";

/** Server → client events: name → payload. */
export type EventMap = Record<string, unknown>;

/** Client → server methods: name → [args tuple, result]. */
export type MethodMap = Record<string, { args: unknown[]; result: unknown }>;

export interface RealtimeTransport<E extends EventMap, M extends MethodMap> {
  /** Which implementation this is ("signalr", "sse"...). */
  readonly kind: string;
  readonly status: RealtimeStatus;
  /** Opens the channel (idempotent); reconnects by itself until `stop()`. */
  start(): Promise<void>;
  stop(): void;
  /** Drops the current channel and opens a new one (the server forgot it). */
  restart(): Promise<void>;
  on<K extends keyof E & string>(event: K, handler: (payload: E[K]) => void): () => void;
  invoke<K extends keyof M & string>(method: K, ...args: M[K]["args"]): Promise<M[K]["result"]>;
  onStatus(listener: (status: RealtimeStatus) => void): () => void;
}

/** Thrown by `invoke` when the server no longer knows the channel; the caller restarts and resubscribes. */
export class ReconnectRequiredError extends Error {
  constructor(message = "The realtime connection must be re-established.") {
    super(message);
    this.name = "ReconnectRequiredError";
  }
}

export type TransportOptions<E extends EventMap> = {
  /** Gateway origin, e.g. http://localhost:5090. */
  baseUrl: string;
  /** Sent with the connection (query string) — the gateway authorises the channel with it. */
  sessionId: () => string;
  /** Every server event name the app listens to (SignalR must know them before it starts). */
  events: (keyof E & string)[];
};

/** Small listener registry shared by the implementations. */
export class Emitter<E extends EventMap> {
  private handlers = new Map<string, Set<(payload: unknown) => void>>();
  private statusListeners = new Set<(s: RealtimeStatus) => void>();
  status: RealtimeStatus = "idle";

  on<K extends keyof E & string>(event: K, handler: (payload: E[K]) => void) {
    let set = this.handlers.get(event);
    if (!set) this.handlers.set(event, (set = new Set()));
    set.add(handler as (payload: unknown) => void);
    return () => {
      set!.delete(handler as (payload: unknown) => void);
    };
  }

  emit(event: string, payload: unknown) {
    this.handlers.get(event)?.forEach((h) => {
      try {
        h(payload);
      } catch (err) {
        console.error(`[realtime] ${event} handler failed`, err);
      }
    });
  }

  onStatus(listener: (s: RealtimeStatus) => void) {
    this.statusListeners.add(listener);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  setStatus(s: RealtimeStatus) {
    if (this.status === s) return;
    this.status = s;
    this.statusListeners.forEach((l) => l(s));
  }
}
