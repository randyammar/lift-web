import { describe, expect, it, vi } from "vitest";
import { Emitter, ReconnectRequiredError, type RealtimeTransport } from "@/lib/realtime";
import { LiveClient, type LiveEvents, type LiveMethods } from "./live";

vi.mock("@/lib/api", () => ({
  API_BASE: "http://gw",
  apiPost: vi.fn(async (_path: string, body: { tags: string[] }) => body.tags.map((t) => ({ t, v: 0, q: 192 }))),
  endSession: vi.fn(),
  getSessionId: () => "s1",
}));

/** A transport double: the LiveClient only ever sees the RealtimeTransport interface. */
class FakeTransport implements RealtimeTransport<LiveEvents, LiveMethods> {
  readonly kind = "fake";
  emitter = new Emitter<LiveEvents>();
  invoked: { method: string; args: unknown[] }[] = [];
  restarts = 0;
  failNext: Error | null = null;
  get status() {
    return this.emitter.status;
  }
  start = async () => {};
  stop = () => this.emitter.setStatus("idle");
  restart = async () => {
    this.restarts++;
  };
  on<K extends keyof LiveEvents & string>(event: K, handler: (p: LiveEvents[K]) => void) {
    return this.emitter.on(event, handler);
  }
  onStatus(l: (s: Parameters<Emitter<LiveEvents>["setStatus"]>[0]) => void) {
    return this.emitter.onStatus(l);
  }
  async invoke<K extends keyof LiveMethods & string>(method: K, ...args: LiveMethods[K]["args"]): Promise<LiveMethods[K]["result"]> {
    this.invoked.push({ method, args });
    if (this.failNext) {
      const e = this.failNext;
      this.failNext = null;
      throw e;
    }
    const tags = args[0] as string[];
    return { values: tags.map((t) => ({ t, v: 42, q: 192 })), denied: [] } as LiveMethods[K]["result"];
  }
  open() {
    this.emitter.setStatus("open");
    this.emitter.emit("hello", { connectionId: "c1" });
  }
}

const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));

describe("LiveClient over any realtime transport", () => {
  it("subscribes held tags when the channel says hello and applies pushed values", async () => {
    const t = new FakeTransport();
    const client = new LiveClient(t);
    const seen: unknown[] = [];
    client.subscribe("W.A", () => seen.push(client.get("W.A")?.v));
    client.acquire(["W.A"]);
    await tick();
    expect(client.get("W.A")?.v).toBe(0); // no channel yet: one REST read
    t.open();
    await tick();
    expect(t.invoked).toEqual([{ method: "subscribe", args: [["W.A"]] }]);
    expect(client.get("W.A")?.v).toBe(42);
    t.emitter.emit("tags", [{ t: "W.A", v: 7, q: 192 }]);
    expect(client.get("W.A")?.v).toBe(7);
    expect(seen.at(-1)).toBe(7);
  });

  it("restarts the channel when the server no longer knows it", async () => {
    const t = new FakeTransport();
    const client = new LiveClient(t);
    t.open();
    t.failNext = new ReconnectRequiredError();
    client.acquire(["W.B"]);
    await tick();
    expect(t.restarts).toBe(1);
  });

  it("ends the session when the gateway says so", async () => {
    const api = await import("@/lib/api");
    const t = new FakeTransport();
    new LiveClient(t);
    t.emitter.emit("sessionEnded", { reason: "elsewhere" });
    expect(api.endSession).toHaveBeenCalledWith("elsewhere");
  });

  it("forwards the gateway's alarmsChanged signal", () => {
    const t = new FakeTransport();
    const client = new LiveClient(t);
    const seen = vi.fn();
    const off = client.onAlarmsChanged(seen);
    t.emitter.emit("alarmsChanged", {});
    off();
    t.emitter.emit("alarmsChanged", {});
    expect(seen).toHaveBeenCalledTimes(1);
  });
});
