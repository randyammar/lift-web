import { SignalRTransport } from "./signalr-transport";
import { SseTransport, type SseOptions } from "./sse-transport";
import type { EventMap, MethodMap, RealtimeTransport, TransportOptions } from "./types";

export * from "./types";

export type TransportKind = "signalr" | "sse";

/** The configured transport: VITE_REALTIME_TRANSPORT ("signalr" by default, "sse" as the alternative). */
export function configuredTransport(): TransportKind {
  const v = (import.meta.env?.VITE_REALTIME_TRANSPORT ?? "").toString().toLowerCase();
  return v === "sse" ? "sse" : "signalr";
}

/**
 * Builds the realtime channel. Switching library = a new `RealtimeTransport` implementation and a case here; the app
 * code (LiveClient and everything above it) does not change.
 */
export function createRealtimeTransport<E extends EventMap, M extends MethodMap>(
  kind: TransportKind,
  options: TransportOptions<E> & {
    signalr: { hubName: string };
    sse: SseOptions<E>;
  },
): RealtimeTransport<E, M> {
  const base = { baseUrl: options.baseUrl, sessionId: options.sessionId, events: options.events };
  if (kind === "sse") return new SseTransport<E, M>({ ...base, ...options.sse });
  return new SignalRTransport<E, M>({ ...base, ...options.signalr });
}
