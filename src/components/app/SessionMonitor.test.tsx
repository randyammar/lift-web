import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { server } from "@/test/msw/server";
import { API_BASE, clearSession, setSessionId } from "@/lib/api";
import { SessionMonitor } from "./SessionMonitor";

describe("SessionMonitor", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setSessionId("sess-1");
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("polls session-status every 5s and stops on unmount", async () => {
    let hits = 0;
    server.use(
      http.get(`${API_BASE}/api/auth/session-status`, () => {
        hits++;
        return HttpResponse.json({ active: true });
      })
    );

    const { unmount } = render(<SessionMonitor />);

    await vi.advanceTimersByTimeAsync(5000);
    expect(hits).toBe(1);
    await vi.advanceTimersByTimeAsync(5000);
    expect(hits).toBe(2);

    unmount();
    await vi.advanceTimersByTimeAsync(10000);
    expect(hits).toBe(2); // no further polling after unmount
  });

  it("does not pile up overlapping requests while one is still in flight", async () => {
    let inFlight = 0;
    let maxConcurrent = 0;
    server.use(
      http.get(`${API_BASE}/api/auth/session-status`, async () => {
        inFlight++;
        maxConcurrent = Math.max(maxConcurrent, inFlight);
        await new Promise((r) => setTimeout(r, 20000)); // slower than the 5s poll interval
        inFlight--;
        return HttpResponse.json({ active: true });
      })
    );

    render(<SessionMonitor />);
    await vi.advanceTimersByTimeAsync(5000); // tick 1 starts, still pending
    await vi.advanceTimersByTimeAsync(5000); // tick 2 fires while tick 1 is still in flight

    expect(maxConcurrent).toBe(1);
  });

  it("ignores a network failure (Director/gateway down) without throwing", async () => {
    server.use(http.get(`${API_BASE}/api/auth/session-status`, () => HttpResponse.error()));
    render(<SessionMonitor />);
    await expect(vi.advanceTimersByTimeAsync(5000)).resolves.not.toThrow();
  });

  it("re-checks immediately when the tab becomes visible again", async () => {
    let hits = 0;
    server.use(
      http.get(`${API_BASE}/api/auth/session-status`, () => {
        hits++;
        return HttpResponse.json({ active: true });
      })
    );

    render(<SessionMonitor />);
    await vi.advanceTimersByTimeAsync(0);
    const before = hits;

    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(0);

    expect(hits).toBeGreaterThan(before);
  });

  describe("another tab of this browser", () => {
    const originalLocation = window.location;
    let reload: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      reload = vi.fn();
      Object.defineProperty(window, "location", {
        value: { ...originalLocation, href: "", pathname: "/dashboard", reload },
        writable: true,
      });
    });

    afterEach(() => {
      Object.defineProperty(window, "location", { value: originalLocation, writable: true });
    });

    it("reloads as the new session when another tab signs in", () => {
      render(<SessionMonitor />);
      setSessionId("sess-2");
      window.dispatchEvent(new StorageEvent("storage", { key: "sessionId", newValue: "sess-2" }));
      expect(reload).toHaveBeenCalledTimes(1);
      expect(window.location.href).toBe("");
    });

    it("goes to /login when another tab signs out", () => {
      render(<SessionMonitor />);
      clearSession();
      window.dispatchEvent(new StorageEvent("storage", { key: "sessionId", newValue: null }));
      expect(window.location.href).toBe("/login");
      expect(reload).not.toHaveBeenCalled();
    });

    it("ignores changes to other stored keys", () => {
      render(<SessionMonitor />);
      window.dispatchEvent(new StorageEvent("storage", { key: "i18nextLng", newValue: "ar" }));
      expect(reload).not.toHaveBeenCalled();
      expect(window.location.href).toBe("");
    });
  });
});
