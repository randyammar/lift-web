// Single place that talks to the gateway. Every call carries the session id the
// gateway hands out at login, so the headless Audience session is used for real data.
export const API_BASE: string = import.meta.env?.VITE_GATEWAY_URL ?? "http://localhost:5090";

export function getSessionId(): string {
  return localStorage.getItem("sessionId") || "";
}
export function setSessionId(id: string) {
  localStorage.setItem("sessionId", id);
}
export function getUsername(): string {
  return localStorage.getItem("username") || "";
}
export function setUsername(name: string) {
  localStorage.setItem("username", name);
}
export function clearSession() {
  localStorage.removeItem("sessionId");
  localStorage.removeItem("username");
}

// The gateway ended this session — reason "loggedOutElsewhere" when the same account signed in
// to the web app somewhere else (another PC/browser). Clears it and sends the user to /login, where the
// "session expired" modal reads the flag — sessionStorage (not state) because this is a full
// navigation via location.href.
export function endSession(reason: string) {
  clearSession();
  sessionStorage.setItem("sessionExpired", reason === "loggedOutElsewhere" ? "elsewhere" : "1");
  if (!location.pathname.startsWith("/login")) location.href = "/login";
}

async function handle(res: Response) {
  if (res.status === 401) {
    // A 401 with no session on hand means this was an unauthenticated call
    // (e.g. /api/auth/login itself rejecting bad/disabled credentials) —
    // that's a real auth error, not an expired session. Only redirect to
    // /login when we actually had a session that the backend just invalidated.
    if (getSessionId()) {
      let reason = "";
      try {
        reason = (await res.json())?.reason ?? "";
      } catch {
        /* ignore */
      }
      endSession(reason);
      throw new Error("Session expired. Please log in again.");
    }
    let msg = "Invalid username or password.";
    try {
      const j = await res.json();
      if (j?.message) msg = j.message;
    } catch {
      /* ignore */
    }
    throw new Error(msg);
  }
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const j = await res.json();
      if (j?.message) msg = j.message;
    } catch {
      /* ignore */
    }
    throw new Error(msg);
  }
  return res.json();
}

export async function apiGet(path: string) {
  const res = await fetch(API_BASE + path, {
    headers: { "X-Session-Id": getSessionId() },
  });
  return handle(res);
}

export async function apiPost(path: string, body?: unknown) {
  const res = await fetch(API_BASE + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Session-Id": getSessionId() },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return handle(res);
}

/** POSTs multipart form data (a file upload); the browser sets the boundary, so no Content-Type header. */
export async function apiUpload(path: string, form: FormData) {
  const res = await fetch(API_BASE + path, { method: "POST", headers: { "X-Session-Id": getSessionId() }, body: form });
  return handle(res);
}

export async function apiSend(method: "PUT" | "DELETE", path: string, body?: unknown) {
  const res = await fetch(API_BASE + path, {
    method,
    headers: { "Content-Type": "application/json", "X-Session-Id": getSessionId() },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return handle(res);
}

// Triggers a real browser file download for a URL served by the streaming host (no session
// header needed there — it's a plain static file server, not a gateway API route).
export function triggerDownload(url: string, fileName?: string) {
  const a = document.createElement("a");
  a.href = url;
  if (fileName) a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

// Gateway API routes (unlike the streaming host) require the X-Session-Id header, so a generated
// report file has to be fetched as a blob first — a plain <a href> can't attach that header.
export async function downloadAuthedFile(path: string, fileName: string) {
  const res = await fetch(API_BASE + path, { headers: { "X-Session-Id": getSessionId() } });
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  triggerDownload(url, fileName);
  URL.revokeObjectURL(url);
}

// POSTs a JSON body to a gateway route that answers with a file (e.g. the dashboard Excel exports) and
// saves it. The file name comes from the response's Content-Disposition, falling back to `fallbackName`.
export async function downloadAuthedPost(path: string, body: unknown, fallbackName: string) {
  const res = await fetch(API_BASE + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Session-Id": getSessionId() },
    body: JSON.stringify(body),
  });
  if (res.status === 401) await handle(res); // same session-expired handling as every other call
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const j = await res.json();
      if (j?.message) msg = j.message;
    } catch {
      /* ignore */
    }
    throw new Error(msg);
  }
  const disposition = res.headers.get("Content-Disposition") ?? "";
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  triggerDownload(url, match ? decodeURIComponent(match[1]) : fallbackName);
  URL.revokeObjectURL(url);
}

/**
 * POSTs to a gateway route that streams newline-delimited JSON (e.g. /api/historian) and hands each line
 * to `onLine` as it arrives. Aborting `signal` cancels the request (the gateway then stops the Director stream).
 */
export async function apiPostNdjson(path: string, body: unknown, onLine: (line: any) => void, signal?: AbortSignal) {
  const res = await fetch(API_BASE + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Session-Id": getSessionId() },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) {
    await handle(res); // throws with the gateway's message (and handles an ended session)
    return;
  }
  if (!res.body) return;
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let newline: number;
    while ((newline = buffer.indexOf("\n")) >= 0) {
      const text = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (text) onLine(JSON.parse(text));
    }
  }
  const rest = buffer.trim();
  if (rest) onLine(JSON.parse(rest));
}

/** GET or POST a gateway route that answers with a file, returned as a Blob (null for 204 No Content). */
export async function fetchBlob(path: string, body?: unknown): Promise<Blob | null> {
  const res = await fetch(API_BASE + path, {
    method: body === undefined ? "GET" : "POST",
    headers: { "X-Session-Id": getSessionId(), ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 401 || !res.ok) await handle(res);
  if (res.status === 204) return null;
  return res.blob();
}
