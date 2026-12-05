import { http, HttpResponse } from "msw";
import auth from "../../../tests/fixtures/auth.json";
import servers from "../../../tests/fixtures/servers.json";
import lift from "../../../tests/fixtures/lift.json";

const BASE = "http://localhost:5090";

/**
 * Default happy-path handlers for every gateway route the LIFT SPA calls (see gateway/Controllers).
 * Individual tests override a route with `server.use(...)` to exercise loading/empty/error states.
 */
export const handlers = [
  // --- Auth ---
  http.post(`${BASE}/api/auth/login`, () => HttpResponse.json(auth.loginSuccess)),
  http.get(`${BASE}/api/auth/login-progress/:attemptId`, () => HttpResponse.json({ progress: 0, key: null })),
  http.post(`${BASE}/api/auth/logout`, () => HttpResponse.json({ success: true })),
  http.get(`${BASE}/api/auth/session-status`, () => HttpResponse.json(auth.sessionStatusOk)),
  http.get(`${BASE}/api/auth/profile`, () => HttpResponse.json(auth.profile)),
  http.get(`${BASE}/api/historian/status`, () => HttpResponse.json({ available: true })),
  http.post(`${BASE}/api/historian/annotations`, () => HttpResponse.json([])),
  http.post(`${BASE}/api/historian/queue`, () => HttpResponse.json({})),
  http.get(`${BASE}/api/recorded-events/trend`, () => HttpResponse.json([])),
  http.post(`${BASE}/api/auth/change-password`, () => HttpResponse.json(auth.changePasswordOk)),
  http.get(`${BASE}/api/servers`, () => HttpResponse.json(servers)),

  // --- Shell / modules ---
  http.get(`${BASE}/api/modules`, () => HttpResponse.json(lift.modules)),
  http.post(`${BASE}/api/modules/permissions`, async ({ request }) => {
    const body = (await request.json()) as { names: string[] };
    return HttpResponse.json(Object.fromEntries(body.names.map((n) => [n, (lift.grantedRoles as string[]).includes(n)])));
  }),

  // --- Data ---
  http.get(`${BASE}/api/mappings/:guid`, ({ params }) =>
    HttpResponse.json((lift.mappings as Record<string, unknown[]>)[String(params.guid).toLowerCase()] ?? []),
  ),
  http.post(`${BASE}/api/controls`, async ({ request }) => {
    const body = (await request.json()) as { names?: string[]; prefix?: string };
    const all = lift.controls as Record<string, unknown>;
    const names = body.names ?? Object.keys(all).filter((n) => n.startsWith(body.prefix ?? ""));
    return HttpResponse.json(Object.fromEntries(names.filter((n) => n in all).map((n) => [n, all[n]])));
  }),
  http.post(`${BASE}/api/tags/values`, async ({ request }) => {
    const body = (await request.json()) as { tags: string[] };
    const values = lift.tagValues as Record<string, unknown>;
    return HttpResponse.json(body.tags.filter((t) => t in values).map((t) => values[t]));
  }),
  http.post(`${BASE}/api/tags/describe`, async ({ request }) => {
    const body = (await request.json()) as { tags: string[] };
    const d = lift.tagDescriptions as Record<string, unknown>;
    return HttpResponse.json(body.tags.filter((t) => t in d).map((t) => d[t]));
  }),
  http.get(`${BASE}/api/tags/units`, () => HttpResponse.json({})),
  http.get(`${BASE}/api/assets`, () => HttpResponse.json(lift.assets)),
  http.post(`${BASE}/api/wells/retarget`, async ({ request }) => {
    const body = (await request.json()) as { well: string; tags: string[] };
    return HttpResponse.json(body.tags.map((t) => (t ? `${body.well}.${t.split(".").slice(1).join(".")}` : t)));
  }),
  http.get(`${BASE}/api/wells/:well/children`, () => HttpResponse.json([])),
  http.get(`${BASE}/api/gis/map`, () => HttpResponse.json(lift.gis)),

  // --- Live (subscriptions answered with the fixture values; the SSE stream itself isn't opened in jsdom) ---
  http.post(`${BASE}/api/live/:conn/subscribe`, async ({ request }) => {
    const body = (await request.json()) as { tags: string[] };
    const values = lift.tagValues as Record<string, unknown>;
    return HttpResponse.json({ values: body.tags.filter((t) => t in values).map((t) => values[t]), denied: [] });
  }),
  http.post(`${BASE}/api/live/:conn/unsubscribe`, () => HttpResponse.json({ success: true })),
];
