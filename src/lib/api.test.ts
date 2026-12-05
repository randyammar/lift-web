import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/test/msw/server";
import {
  API_BASE,
  apiGet,
  apiPost,
  clearSession,
  downloadAuthedFile,
  getSessionId,
  getUsername,
  setSessionId,
  setUsername,
  triggerDownload,
} from "./api";

describe("session helpers", () => {
  it("round-trip sessionId and username through localStorage", () => {
    expect(getSessionId()).toBe("");
    expect(getUsername()).toBe("");

    setSessionId("abc123");
    setUsername("alice");
    expect(getSessionId()).toBe("abc123");
    expect(getUsername()).toBe("alice");

    clearSession();
    expect(getSessionId()).toBe("");
    expect(getUsername()).toBe("");
  });
});

describe("apiGet / apiPost", () => {
  it("sends the X-Session-Id header on GET and returns parsed JSON", async () => {
    setSessionId("sess-1");
    server.use(
      http.get(`${API_BASE}/api/probe`, ({ request }) => {
        expect(request.headers.get("X-Session-Id")).toBe("sess-1");
        return HttpResponse.json({ ok: true });
      })
    );
    await expect(apiGet("/api/probe")).resolves.toEqual({ ok: true });
  });

  it("sends a JSON body + session header on POST", async () => {
    setSessionId("sess-2");
    server.use(
      http.post(`${API_BASE}/api/probe`, async ({ request }) => {
        expect(request.headers.get("X-Session-Id")).toBe("sess-2");
        expect(request.headers.get("Content-Type")).toContain("application/json");
        const body = await request.json();
        expect(body).toEqual({ a: 1 });
        return HttpResponse.json({ ok: true });
      })
    );
    await expect(apiPost("/api/probe", { a: 1 })).resolves.toEqual({ ok: true });
  });

  it("posts with no body when none is given", async () => {
    server.use(
      http.post(`${API_BASE}/api/probe`, async ({ request }) => {
        const text = await request.text();
        expect(text).toBe("");
        return HttpResponse.json({ ok: true });
      })
    );
    await expect(apiPost("/api/probe")).resolves.toEqual({ ok: true });
  });
});

describe("401 handling", () => {
  const originalPathname = window.location.pathname;

  beforeEach(() => {
    // jsdom's location.href setter performs a real (unsupported) navigation and logs a jsdom
    // "not implemented" error; stub it so we can assert the redirect without that noise.
    Object.defineProperty(window, "location", {
      value: { ...window.location, href: "", pathname: originalPathname },
      writable: true,
    });
  });

  it("with an existing session: clears it, flags a plain expiry, and redirects to /login", async () => {
    setSessionId("expiring");
    server.use(
      http.get(`${API_BASE}/api/probe`, () =>
        HttpResponse.json({ reason: "" }, { status: 401 })
      )
    );

    await expect(apiGet("/api/probe")).rejects.toThrow(/session expired/i);
    expect(getSessionId()).toBe("");
    expect(sessionStorage.getItem("sessionExpired")).toBe("1");
    expect(window.location.href).toBe("/login");
  });

  it('tags "loggedOutElsewhere" as reason "elsewhere"', async () => {
    setSessionId("expiring");
    server.use(
      http.get(`${API_BASE}/api/probe`, () =>
        HttpResponse.json({ reason: "loggedOutElsewhere" }, { status: 401 })
      )
    );

    await expect(apiGet("/api/probe")).rejects.toThrow();
    expect(sessionStorage.getItem("sessionExpired")).toBe("elsewhere");
  });

  it("does not redirect again when already on /login", async () => {
    Object.defineProperty(window, "location", {
      value: { ...window.location, href: "", pathname: "/login" },
      writable: true,
    });
    setSessionId("expiring");
    server.use(http.get(`${API_BASE}/api/probe`, () => HttpResponse.json({}, { status: 401 })));

    await expect(apiGet("/api/probe")).rejects.toThrow();
    expect(window.location.href).toBe("");
  });

  it("without a session: throws the server's message instead of redirecting (a real auth failure)", async () => {
    clearSession();
    server.use(
      http.get(`${API_BASE}/api/probe`, () =>
        HttpResponse.json({ message: "bad creds" }, { status: 401 })
      )
    );

    await expect(apiGet("/api/probe")).rejects.toThrow("bad creds");
    expect(window.location.href).toBe("");
  });

  it("without a session and no server message: falls back to the default invalid-credentials text", async () => {
    clearSession();
    server.use(http.get(`${API_BASE}/api/probe`, () => new HttpResponse(null, { status: 401 })));
    await expect(apiGet("/api/probe")).rejects.toThrow(/invalid username or password/i);
  });
});

describe("non-401 errors", () => {
  it("throws the server message when present", async () => {
    server.use(
      http.get(`${API_BASE}/api/probe`, () =>
        HttpResponse.json({ message: "Director unreachable" }, { status: 502 })
      )
    );
    await expect(apiGet("/api/probe")).rejects.toThrow("Director unreachable");
  });

  it("falls back to a generic message with the status code", async () => {
    server.use(http.get(`${API_BASE}/api/probe`, () => new HttpResponse(null, { status: 500 })));
    await expect(apiGet("/api/probe")).rejects.toThrow("Request failed (500)");
  });
});

describe("triggerDownload / downloadAuthedFile", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("triggerDownload creates and clicks a temporary anchor with the given filename", () => {
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    triggerDownload("blob:xyz", "file.pdf");
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });

  it("downloadAuthedFile fetches with the session header and triggers a download", async () => {
    setSessionId("sess-3");
    server.use(
      http.get(`${API_BASE}/api/reports/jobs/123/save`, ({ request }) => {
        expect(request.headers.get("X-Session-Id")).toBe("sess-3");
        return new HttpResponse(new Blob(["pdf-bytes"]), { headers: { "Content-Type": "application/pdf" } });
      })
    );
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    await downloadAuthedFile("/api/reports/jobs/123/save", "Report.pdf");
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });

  it("downloadAuthedFile throws when the response is not ok", async () => {
    server.use(http.get(`${API_BASE}/api/reports/jobs/999/save`, () => new HttpResponse(null, { status: 404 })));
    await expect(downloadAuthedFile("/api/reports/jobs/999/save", "x.pdf")).rejects.toThrow("Request failed (404)");
  });
});
