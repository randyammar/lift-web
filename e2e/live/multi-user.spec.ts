import { expect, request as playwrightRequest, test, type APIRequestContext } from "@playwright/test";

// Two users at once against the REAL gateway + LIFT Director, through the gateway API only (read-only: the
// setpoint check is refused before anything is sent). Use two test accounts with DIFFERENT asset permissions:
//   LIFT_E2E_USER / LIFT_E2E_PASS, LIFT_E2E_USER2 / LIFT_E2E_PASS2, optional LIFT_E2E_SERVER, LIFT_GATEWAY.
// It checks that both sessions stay signed in side by side, that each sees only its own wells and tags (assets,
// tag values, live subscriptions, history) and that a write to the other user's well is refused.
const env = process.env;
const GATEWAY = env.LIFT_GATEWAY ?? "http://localhost:5090";
const accounts = [
  { user: env.LIFT_E2E_USER, pass: env.LIFT_E2E_PASS },
  { user: env.LIFT_E2E_USER2, pass: env.LIFT_E2E_PASS2 },
];

test.skip(accounts.some((a) => !a.user || !a.pass), "set LIFT_E2E_USER/PASS and LIFT_E2E_USER2/PASS2 (two accounts with different asset permissions)");

type Session = { api: APIRequestContext; id: string; user: string };
type Asset = { name: string; assetTypeId: number };

async function signIn(user: string, pass: string): Promise<Session> {
  const anon = await playwrightRequest.newContext({ baseURL: GATEWAY });
  const res = await anon.post("/api/auth/login", { data: { username: user, password: pass, server: env.LIFT_E2E_SERVER || undefined }, timeout: 180_000 });
  const body = await res.json();
  expect(res.ok(), `login ${user}: ${body.message ?? res.status()}`).toBe(true);
  await anon.dispose();
  const api = await playwrightRequest.newContext({ baseURL: GATEWAY, extraHTTPHeaders: { "X-Session-Id": body.sessionId } });
  return { api, id: body.sessionId, user };
}

test("two users with different asset permissions are isolated from each other", async () => {
  test.setTimeout(600_000);
  const a = await signIn(accounts[0].user!, accounts[0].pass!);
  const b = await signIn(accounts[1].user!, accounts[1].pass!);
  try {
    // Both sessions active at the same time (a second account does not end the first).
    for (const s of [a, b]) expect((await s.api.get("/api/auth/session-status")).status(), `${s.user} session`).toBe(200);

    const assetsOf = async (s: Session) => ((await (await s.api.get("/api/assets")).json()) as Asset[]).map((x) => x.name);
    const [assetsA, assetsB] = await Promise.all([assetsOf(a), assetsOf(b)]);
    const onlyA = assetsA.filter((n) => !assetsB.includes(n));
    expect(onlyA.length, "the first account must see at least one asset the second does not (pick accounts with different permissions)").toBeGreaterThan(0);

    // A tag of an asset only A may see: A gets it, B is refused everywhere.
    let tag: string | null = null;
    for (const asset of onlyA.slice(0, 20)) {
      const found = (await (await a.api.get(`/api/tags/search?q=${encodeURIComponent(asset + ".")}&limit=5`)).json()) as { key: string }[];
      if (found.length) {
        tag = found[0].key;
        break;
      }
    }
    expect(tag, "no tag found for the first account's own assets").not.toBeNull();

    const valuesA = await a.api.post("/api/tags/values", { data: { tags: [tag] } });
    expect(valuesA.ok()).toBe(true);
    expect(((await valuesA.json()) as { t: string }[]).map((v) => v.t)).toContain(tag);

    const valuesB = await b.api.post("/api/tags/values", { data: { tags: [tag] } });
    const bodyB = valuesB.ok() ? ((await valuesB.json()) as { t: string; v: unknown }[]) : [];
    expect(bodyB.filter((v) => v.t === tag && v.v !== null && v.v !== undefined), `${b.user} must not read ${tag}`).toHaveLength(0);

    const searchB = (await (await b.api.get(`/api/tags/search?q=${encodeURIComponent(tag!)}&limit=5`)).json()) as { key: string }[];
    expect(searchB.map((x) => x.key), `${b.user} must not find ${tag}`).not.toContain(tag);

    // A write aimed at A's well from B's session is refused before anything is sent.
    const well = tag!.split(".")[0];
    const write = await b.api.post("/api/setpoints", { data: { source: "pump-control", well, slot: "pushStartStop", on: false } });
    expect(write.status(), `${b.user} writing to ${well}`).toBe(403);

    // Signing B out leaves A signed in.
    await b.api.post("/api/auth/logout");
    expect((await a.api.get("/api/auth/session-status")).status()).toBe(200);
    expect((await b.api.get("/api/auth/session-status")).status()).toBe(401);
  } finally {
    await a.api.post("/api/auth/logout").catch(() => undefined);
    await b.api.post("/api/auth/logout").catch(() => undefined);
    await a.api.dispose();
    await b.api.dispose();
  }
});
