/// <reference types="signalr" />
import { Emitter, ReconnectRequiredError, type EventMap, type MethodMap, type RealtimeTransport, type TransportOptions } from "./types";

/**
 * RealtimeTransport over ASP.NET SignalR 2 (the SignalR that runs on .NET Framework, which the gateway must be).
 * Uses the official `signalr` 2.x client without generated proxies: one hub connection to `{baseUrl}/signalr`, hub
 * `hubName`, server events received as client methods, `invoke` calls hub methods. jQuery (which that client needs)
 * and the client itself are loaded only when the channel starts, so they stay out of the main bundle.
 */
export class SignalRTransport<E extends EventMap, M extends MethodMap> implements RealtimeTransport<E, M> {
  readonly kind = "signalr";
  private emitter = new Emitter<E>();
  private connection: SignalR.Hub.Connection | null = null;
  private proxy: SignalR.Hub.Proxy | null = null;
  private starting: Promise<void> | null = null;
  private stopped = true;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly options: TransportOptions<E> & { hubName: string };

  constructor(options: TransportOptions<E> & { hubName: string }) {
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

  start(): Promise<void> {
    this.stopped = false;
    if (this.connection) return this.starting ?? Promise.resolve();
    this.starting = this.open().finally(() => {
      this.starting = null;
    });
    return this.starting;
  }

  stop() {
    this.stopped = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    const c = this.connection;
    this.connection = null;
    this.proxy = null;
    c?.stop();
    this.emitter.setStatus("idle");
  }

  async restart() {
    this.stop();
    await this.start();
  }

  async invoke<K extends keyof M & string>(method: K, ...args: M[K]["args"]): Promise<M[K]["result"]> {
    if (this.starting) await this.starting;
    const proxy = this.proxy;
    if (!proxy || this.status !== "open") throw new Error("The realtime connection is not open.");
    return new Promise<M[K]["result"]>((resolve, reject) => {
      proxy
        .invoke(method, ...args)
        .done((result: M[K]["result"]) => resolve(result))
        .fail((err: { message?: string; data?: { reconnect?: boolean } }) =>
          reject(err?.data?.reconnect ? new ReconnectRequiredError(err.message) : new Error(err?.message ?? String(err))),
        );
    });
  }

  private async open() {
    const $ = await loadClient();
    if (this.stopped) return;
    this.emitter.setStatus("connecting");
    const connection = $.hubConnection(`${this.options.baseUrl}/signalr`, { useDefaultPath: false, logging: false });
    connection.qs = { sessionId: this.options.sessionId() };
    const proxy = connection.createHubProxy(this.options.hubName);
    // Handlers must exist before start() or the hub won't send this connection those events.
    for (const event of this.options.events) proxy.on(event, (payload: unknown) => this.emitter.emit(event, payload));
    connection.reconnecting(() => this.emitter.setStatus("reconnecting"));
    connection.reconnected(() => this.emitter.setStatus("open"));
    connection.disconnected(() => {
      if (this.connection !== connection) return;
      this.connection = null;
      this.proxy = null;
      if (this.stopped) return;
      // SignalR gave up reconnecting (gateway down or restarted): open a new channel shortly.
      this.emitter.setStatus("reconnecting");
      this.retryTimer = setTimeout(() => void this.start(), 5000);
    });
    this.connection = connection;
    this.proxy = proxy;
    await new Promise<void>((resolve) => {
      // The channel is authorised by the session id in the query string, not cookies: without credentials the
      // gateway's any-origin CORS policy applies (a credentialed request would need an explicit origin).
      connection
        .start({ withCredentials: false } as SignalR.ConnectionOptions)
        .done(() => {
          if (this.connection === connection) this.emitter.setStatus("open");
          resolve();
        })
        .fail(() => {
          // negotiate refused (session gone) or gateway unreachable — the disconnected handler schedules a retry
          resolve();
        });
    });
  }
}

let client: Promise<JQueryStatic> | null = null;

/** jQuery + the SignalR 2 client, loaded once; the client reads `window.jQuery` when it evaluates. */
function loadClient(): Promise<JQueryStatic> {
  client ??= (async () => {
    const { default: jq } = await import("jquery");
    (window as unknown as { jQuery: JQueryStatic }).jQuery = jq;
    await import("signalr/jquery.signalR.js");
    return jq;
  })();
  return client;
}
