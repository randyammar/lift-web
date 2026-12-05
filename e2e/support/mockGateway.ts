import type { Page, Route } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Test fixtures only — the shipped app never contains sample data (see tests/fixtures).
const fixture = (name: string) =>
  JSON.parse(readFileSync(fileURLToPath(new URL(`../../tests/fixtures/${name}.json`, import.meta.url)), "utf8"));
const auth = fixture("auth");
const servers = fixture("servers");
const lift = fixture("lift");
const e2e = fixture("lift-e2e");
const p5 = fixture("lift-p5");
const p6 = fixture("lift-p6");
const p7 = fixture("lift-p7");
const p10 = fixture("lift-p10");

// A 1×1 light-grey PNG.
const BLANK_TILE = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==", "base64");

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };

const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({ status, contentType: "application/json", headers: CORS, body: JSON.stringify(body) });

/** Deterministic fake value for a fixture tag (so screenshots are stable). */
function valueFor(tag: string) {
  let h = 0;
  for (const c of tag) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const name = tag.split(".").slice(1).join(".");
  if (/Name$/i.test(name)) return { v: tag.split(".")[0], k: null };
  if (name === "FpiAlarmsByMonth") {
    // Months, then 4 levels × 6 months of "count;well…;timestamp…" (DashboardViewModelV2's FPI array).
    const months = ["5", "6", "7", "8", "9", "10"];
    const cell = (level: number, m: number) => {
      const count = (level * 3 + m * 2 + (h % 3)) % 4;
      const wells = Array.from({ length: count }, (_, i) => (i % 2 ? "WELL-B" : "WELL-A"));
      const stamps = wells.map((_, i) => `2026-${months[m].padStart(2, "0")}-${String(3 + i * 5).padStart(2, "0")} 08:15:00`);
      return [String(count), ...wells, ...stamps].join(";");
    };
    return { v: [...months, ...[0, 1, 2, 3].flatMap((l) => [0, 1, 2, 3, 4, 5].map((m) => cell(l, m)))], k: "sa" };
  }
  if (/Count$/.test(name)) return { v: h % 12, k: "i" };
  if (/Wells$/.test(name)) return { v: "WELL-A, WELL-B, SRP-1", k: null };
  if (name === "HasVfd" || name === "Fpi") return { v: h % 2, k: "i" };
  if (name === "DataIntegrity") return { v: 50 + (h % 50), k: null };
  if (name === "Station") return { v: "GC-1", k: null };
  if (/Remarks$/.test(name)) return { v: tag.startsWith("WELL-A") ? "Pump tripped twice, monitoring" : "", k: null };
  if (name === "Status") return { v: tag.startsWith("WELL-B") ? 0 : 1, k: null };
  if (name === "EnableChokeOptimization") return { v: 1, k: "i" };
  if (name === "OptimizePumpForMaxProduction") return { v: 1, k: "i" };
  if (name === "PredictedRunlifeDays") return { v: 240, k: null };
  if (name === "RunlifeConfidence") return { v: 87, k: null };
  if (/^Wells(Up|Down)$/.test(name)) return { v: name === "WellsUp" ? 14 : 3, k: "i" };
  if (/Method/i.test(name)) return { v: "ESP", k: null };
  if (/Date/i.test(name)) return { v: "2026-09-30T08:00:00Z", k: "d" };
  if (/Curve|Array|Motion|Position/i.test(name)) return { v: Array.from({ length: 30 }, (_, i) => Math.round((Math.sin(i / 4 + h) + 1.5) * 100) / 10), k: null };
  return { v: Math.round((h % 100000) / 7) / 10, k: null };
}

function tagValue(tag: string) {
  const fixed = (lift.tagValues as Record<string, unknown>)[tag];
  if (fixed) return fixed;
  const { v, k } = valueFor(tag);
  return { t: tag, v, d: String(v), q: tag.includes("Opportunity") ? 100 : 192, ts: "2026-10-09T10:00:00Z", k };
}

/** Answers every gateway call (localhost:5090) from fixtures so the browser suite needs neither the gateway nor a Director. */
export type MockGatewayOptions = {
  loginDelayMs?: number;
  grantedRoles?: string[];
  /** Mapping default values to override, by variable name (e.g. "Loaded Dashboard Option"). */
  mappingDefaults?: Record<string, string>;
  /** Receives every POST /api/koc/remarks body. */
  onRemarks?: (body: { well: string; value: string }) => void;
  /** Receives every POST /api/alarms/acknowledge body. */
  onAcknowledge?: (body: { alarmGuids: string[]; comment: string }) => void;
  /** Receives every grid / status-message export request (path, body). */
  onExport?: (path: string, body: unknown) => void;
  onStatusMessages?: (body: { well: string; dataPoint: string; kind: string }) => void;
  /** Receives every request the P5 screens make that changes something (module reports, ESP optimization, recorded events, documents, well tests). */
  onWrite?: (method: string, path: string, body: unknown) => void;
  /** Lift Reports: the reports this user sees, and how report jobs end (an error message instead of files). */
  liftReports?: { lists?: { lift: { key: string; name: string }[]; vfm: { key: string; name: string }[] }; jobError?: string; status?: number };
  /** Setpoints (P8): whether points describe as writable, and how POST /api/setpoints answers (default: written and read back). */
  setpoints?: { writable?: boolean; status?: number; response?: Record<string, unknown> };
  /** The modules response's isAdministrator (the configurator and Save Configuration are for administrators). */
  administrator?: boolean;
  /** GET /api/historian/status: false = the Historian Director is down. */
  historianAvailable?: boolean;
  /** GET /api/recorded-events/trend: the recorded events a trend draws (IsScheduledMaintenanceVisible). */
  trendEvents?: unknown[];
};

export async function mockGateway(page: Page, opts: MockGatewayOptions = {}) {
  const { loginDelayMs = 0, grantedRoles = e2e.grantedRoles as string[], mappingDefaults = {}, onRemarks, onAcknowledge, onExport, onStatusMessages, onWrite, liftReports = {}, setpoints = {}, administrator = false, historianAvailable = true, trendEvents = [] } = opts;
  // Trend annotations (comments on points), kept for the page's lifetime.
  let annotations: Record<string, unknown>[] = [];
  const reportJobs = new Map<string, { files: { index: number; name: string; contentType: string }[]; message: string; summary: unknown; polls: number }>();
  let beaconState = p6.beacons as Record<string, unknown>;
  let plotCollections = structuredClone(p6.plotCollections) as { id: number; [k: string]: unknown }[];
  let alarms = e2e.triggeredAlarms as { alarmGuid: string; isAcknowledged: boolean }[];
  const loginSteps = [
    { progress: 0, key: "SystemInit_InitializingApplication" },
    { progress: 0.1, key: "SystemInit_InitializingAudience" },
    { progress: 0.3, key: "SystemInit_BuildingUserDataCenter" },
    { progress: 0.5, key: "SystemInit_RegisteringUserToServers" },
    { progress: 0.7, key: "SystemInit_LoadingDataFromServers" },
    { progress: 0.9, key: "SystemInit_LoadingModules" },
  ];
  let loginPolls = 0;

  // Basemap tiles (ArcGIS / Bing / OSM): a blank tile, so the suite needs no internet and many parallel browsers
  // don't queue behind the tile servers.
  await page.route(/^https:\/\/(server\.arcgisonline\.com|ecn\.t\d\.tiles\.virtualearth\.net|tile\.openstreetmap\.org)\//, (route) =>
    route.fulfill({ status: 200, contentType: "image/png", body: BLANK_TILE }),
  );

  await page.route("http://localhost:5090/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });

    if (path === "/api/servers") return json(route, servers);
    if (path === "/api/auth/login") {
      if (loginDelayMs) await new Promise((r) => setTimeout(r, loginDelayMs));
      return json(route, auth.loginSuccess);
    }
    if (path.startsWith("/api/auth/login-progress/")) return json(route, loginSteps[Math.min(loginPolls++, loginSteps.length - 1)]);
    if (path === "/api/auth/logout") return json(route, { success: true });
    if (path === "/api/auth/session-status") return json(route, auth.sessionStatusOk);
    if (path === "/api/auth/profile") return json(route, auth.profile);

    if (path === "/api/modules") return json(route, { ...e2e.modules, isAdministrator: administrator });
    if (path === "/api/modules/permissions") {
      const names: string[] = req.postDataJSON().names;
      return json(route, Object.fromEntries(names.map((n) => [n, grantedRoles.includes(n)])));
    }
    if (path.startsWith("/api/mappings/")) {
      const list = ((e2e.mappings as Record<string, { variableName: string; defaultValue: string | null }[]>)[path.split("/").pop()!.toLowerCase()] ?? []).map((m) =>
        m.variableName in mappingDefaults ? { ...m, defaultValue: mappingDefaults[m.variableName] } : m,
      );
      return json(route, list);
    }
    if (path === "/api/controls") {
      const names: string[] = req.postDataJSON().names ?? [];
      // Every requested control gets a label config bound to "WELL-A.<ControlName>" (fixture convention).
      return json(
        route,
        Object.fromEntries(
          names.map((n) => {
            const control = n.split(".").pop()!;
            const known = (e2e.controls as Record<string, unknown>)[n];
            if (!known && control.endsWith("Trend")) return [n, { kind: "EnsoTrendConfiguration", title: control, showLegend: true, timeSlice: "TwentyFourHours", tags: [{ tagName: "WELL-A.MotorFrequency", seriesColor: "#FF239251" }] }];
            return [n, known ?? { kind: "EnsoLabelConfiguration", tags: [{ tagName: `WELL-A.${control}` }], valueFormat: "0.00", showQuality: true }];
          }),
        ),
      );
    }
    if (path === "/api/tags/values") return json(route, (req.postDataJSON().tags as string[]).map(tagValue));
    if (path === "/api/tags/describe")
      return json(
        route,
        (req.postDataJSON().tags as string[]).map((t) => ({ key: t, displayKey: t, writable: setpoints.writable === true, unit: /Rate|Liquid|Oil|Water|Gas/.test(t) ? "bbl/d" : /Pressure|BHP/.test(t) ? "psi" : /Frequency/.test(t) ? "Hz" : "", unitType: "", dataType: "Double", dimension: 0 })),
      );
    if (path === "/api/tags/units") return json(route, {});
    if (path === "/api/tags/search") {
      const q = (url.searchParams.get("q") ?? "").toLowerCase();
      return json(route, (p6.tagSearch as { key: string }[]).filter((t) => t.key.toLowerCase().includes(q)));
    }
    if (path === "/api/assets") return json(route, e2e.assets);
    if (path === "/api/assets/relationships") return json(route, e2e.relationships);
    if (path.startsWith("/api/assets/by-type/")) {
      const type = Number(path.split("/").pop());
      return json(route, (e2e.assets as { assetTypeId: number }[]).filter((a) => a.assetTypeId === type));
    }
    if (path === "/api/status-messages") {
      onStatusMessages?.(req.postDataJSON());
      return json(route, e2e.statusMessages);
    }
    if (path.startsWith("/api/export/grid/") || path === "/api/status-messages/export-all") {
      onExport?.(path, req.postDataJSON());
      return route.fulfill({ status: 200, contentType: "application/octet-stream", headers: CORS, body: "file" });
    }
    if (path === "/api/assets/children") {
      const ids: number[] = req.postDataJSON().parentIds ?? [];
      type Rel = { parentAssetId: number; childAssetId: number };
      type A = { id: number };
      return json(
        route,
        Object.fromEntries(
          ids.map((id) => [String(id), (e2e.relationships as Rel[]).filter((r) => r.parentAssetId === id).map((r) => (e2e.assets as A[]).find((a) => a.id === r.childAssetId)).filter(Boolean)]),
        ),
      );
    }
    if (path === "/api/overview/oil-price") return json(route, { price: null });
    if (path === "/api/assets/type-properties") return json(route, e2e.assetTypeProperties);
    if (path === "/api/alarms/severities") return json(route, e2e.alarmSeverities);
    if (path === "/api/alarms/current") return json(route, { alarms: alarms, canAcknowledge: grantedRoles.includes("System.AcknowledgeAlarms"), canEditDetectors: false, isReadOnly: false });
    if (path === "/api/alarms/acknowledge") {
      const body = req.postDataJSON() as { alarmGuids: string[]; comment: string };
      onAcknowledge?.(body);
      alarms = alarms.map((a) => (body.alarmGuids.includes(a.alarmGuid) ? { ...a, isAcknowledged: true } : a));
      return json(route, { success: true, acknowledged: body.alarmGuids });
    }
    if (path === "/api/koc/remarks") {
      onRemarks?.(req.postDataJSON());
      return json(route, { success: true });
    }
    if (path === "/api/wells/retarget") {
      const body = req.postDataJSON() as { well: string; tags: string[] };
      return json(route, body.tags.map((t) => (t ? `${body.well}.${t.split(".").slice(1).join(".")}` : t)));
    }
    if (/^\/api\/wells\/[^/]+\/children$/.test(path)) return json(route, e2e.children);
    if (path === "/api/gis/map") return json(route, e2e.gis);
    if (path === "/api/historian/status") return json(route, { available: historianAvailable });
    if (path === "/api/historian/annotations") {
      const body = req.postDataJSON() as { tags: string[] };
      return json(route, annotations.filter((a) => body.tags.includes(a.tagName as string)));
    }
    if (path === "/api/historian/annotations/save") {
      const body = req.postDataJSON() as Record<string, unknown>[];
      onWrite?.("POST", path, body);
      const saved = body.map((a, i) => ({ ...a, user: "testuser", createdTicks: Date.now() * 10000 + i, createdKind: 2, timeStampTicks: a.timeStampTicks ?? Number(a.timeStampMs) * 10000, timeStampKind: 2 }));
      annotations = [...annotations, ...saved];
      return json(route, { success: true, annotations: saved });
    }
    if (path === "/api/historian/annotations/delete") {
      const body = req.postDataJSON() as Record<string, unknown>[];
      onWrite?.("POST", path, body);
      annotations = annotations.filter((a) => !body.some((d) => d.createdTicks === a.createdTicks));
      return json(route, { success: true });
    }
    if (path === "/api/recorded-events/trend") return json(route, trendEvents);
    if (path === "/api/historian/queue") return json(route, {});
    if (path === "/api/historian") {
      const body = req.postDataJSON() as { tags: string[]; from: string; to: string };
      const from = Date.parse(body.from), to = Date.parse(body.to);
      const chunk = Object.fromEntries(body.tags.map((t) => [t, Array.from({ length: 120 }, (_, i) => [from + ((to - from) * i) / 119, 40 + 10 * Math.sin(i / 9)])]));
      return route.fulfill({ status: 200, contentType: "application/x-ndjson", headers: CORS, body: JSON.stringify({ chunk }) + "\n" + JSON.stringify({ done: true }) + "\n" });
    }
    if (path === "/api/live") {
      return route.fulfill({ status: 200, contentType: "text/event-stream", headers: CORS, body: 'retry: 60000\nevent: hello\ndata: {"connectionId":"e2e"}\n\n' });
    }
    if (/^\/api\/live\/[^/]+\/subscribe$/.test(path)) return json(route, { values: (req.postDataJSON().tags as string[]).map(tagValue), denied: [] });
    if (/^\/api\/live\/[^/]+\/unsubscribe$/.test(path)) return json(route, { success: true });

    // ---- P5: module reports, ESP optimization writes, Record Events, Documents, Well Tests ----
    const bodyOf = (): unknown => {
      const text = req.postData();
      if (!text) return null;
      try {
        return JSON.parse(text);
      } catch {
        return text;
      }
    };
    const pdf = () => route.fulfill({ status: 200, contentType: "application/pdf", headers: CORS, body: "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF" });
    if (/^\/api\/reports\/module\/(esp-monitoring|esp-optimization|srp-monitoring|pcp)$/.test(path)) {
      onWrite?.("POST", path, bodyOf());
      return json(route, { id: "rep1", empty: false });
    }
    if (path === "/api/reports/module/rep1/pdf") return pdf();
    if (path === "/api/reports/module/rep1/comment") {
      onWrite?.("POST", path, bodyOf());
      return pdf();
    }
    if (/^\/api\/esp-optimization\/[^/]+\/info$/.test(path)) return json(route, { chokeEnabled: true, vfdEnabled: true, maximumFrequencyUnit: "Hz" });
    if (path === "/api/esp-optimization/constraint" || path === "/api/esp-optimization/max-frequency") {
      onWrite?.("POST", path, bodyOf());
      return json(route, { success: true });
    }
    if (path === "/api/recorded-events/info") return json(route, p5.recordedEvents.info);
    if (path === "/api/recorded-events/types" && req.method() === "GET") return json(route, p5.recordedEvents.types);
    if (path === "/api/recorded-events/types") {
      const body = bodyOf() as { typeName: string };
      onWrite?.("POST", path, body);
      return json(route, { id: 3, typeName: body.typeName });
    }
    if (path === "/api/recorded-events" && req.method() === "GET") {
      onWrite?.("GET", path + url.search, null);
      return json(route, p5.recordedEvents.saved);
    }
    if (path === "/api/recorded-events/cycle" || path === "/api/recorded-events/failure") {
      const body = bodyOf() as { well: string; start?: string; end?: string; date?: string; comments: string; eventType: string | null };
      const isCycle = path.endsWith("cycle");
      onWrite?.("POST", path, body);
      return json(route, {
        id: isCycle ? 601 : 602,
        asset: body.well,
        assetDisplayName: "Well A",
        cycleAddTimestamp: "2026-10-09T10:00:00",
        username: "testuser",
        startTimestamp: body.start ?? body.date,
        endTimestamp: body.end ?? null,
        externalEventType: body.eventType,
        internalEventType: isCycle ? "SCHEDULED MAINTENANCE" : "REPORTED FAILURE",
        comments: body.comments,
      });
    }
    if (/^\/api\/recorded-events\/\d+(\/comments)?$/.test(path)) {
      onWrite?.(req.method(), path, bodyOf());
      return json(route, { success: true });
    }
    // Documents list every asset (FindAll), including ones the user does not have.
    if (path === "/api/documents/assets") return json(route, [...(e2e.assets as unknown[]), { id: 999, guid: null, name: "WELL-Z", displayName: "Well Z", assetTypeId: 7, assetType: "ESP Well", locationId: 0, description: null }]);
    if (path === "/api/documents" && req.method() === "GET") return json(route, p5.documents);
    if (path === "/api/documents" || /^\/api\/documents\/\d+$/.test(path) || /^\/api\/documents\/\d+\/versions$/.test(path)) {
      // An upload is multipart: report that a file part arrived rather than its bytes.
      onWrite?.(req.method(), path, path.endsWith("/versions") ? { file: String(req.postData()).includes("filename="), form: String(req.postData()) } : bodyOf());
      return json(route, p5.documents.documents[0]);
    }
    if (/^\/api\/documents\/\d+\/report$/.test(path)) {
      onWrite?.(req.method(), path, bodyOf());
      return pdf();
    }
    if (/^\/api\/documents\/\d+\/versions\/[0-9a-f-]+\/file$/.test(path)) {
      onWrite?.("GET", path + url.search, null);
      return url.searchParams.get("inline") ? pdf() : route.fulfill({ status: 200, contentType: "application/octet-stream", headers: CORS, body: "file" });
    }
    if (/^\/api\/well-tests\/[^/]+$/.test(path) && req.method() === "GET") return json(route, p5.wellTests);
    if (path === "/api/well-tests" || /^\/api\/well-tests\/[^/]+\/\d+$/.test(path)) {
      onWrite?.(req.method(), path, bodyOf());
      return json(route, { success: true });
    }

    // ---- P6: shell tools ----
    if (path === "/api/beacons/highest") return json(route, { severity: Math.max(0, ...(beaconState.beacons as { severity: number }[]).map((b) => b.severity)) });
    if (path === "/api/beacons/current")
      return json(route, { ...beaconState, canAcknowledge: grantedRoles.includes("System.AcknowledgeAlarms"), canEditDetectors: grantedRoles.includes("System.EditAlarmDetectorSettings") });
    if (path === "/api/beacons/acknowledge") {
      const body = bodyOf() as { ids: number[]; comment: string };
      onWrite?.("POST", path, body);
      beaconState = { ...beaconState, beacons: (beaconState.beacons as { id: number }[]).map((b) => (body.ids.includes(b.id) ? { ...b, isAcknowledged: true, acknowledgedBy: "testuser", acknowledgementComment: body.comment } : b)) };
      return json(route, { success: true, acknowledged: body.ids });
    }
    if (path === "/api/beacons/history") {
      const body = bodyOf();
      onWrite?.("POST", path, body);
      return json(route, { ...p6.history, pageIndex: (body as { pageIndex: number }).pageIndex });
    }
    if (path === "/api/beacons/detectors" && req.method() === "GET") return json(route, p6.detectors);
    if (/^\/api\/beacons\/detectors\/[^/]+\/settings$/.test(path)) return json(route, { ...p10.detectorSettings, canEdit: grantedRoles.includes("System.EditAlarmDetectorSettings") });
    if (/^\/api\/beacons\/detectors\/[^/]+$/.test(path) && req.method() === "PUT") {
      onWrite?.("PUT", path, bodyOf());
      return json(route, { success: true });
    }
    if (path === "/api/alarms/detector-settings" && req.method() === "GET") return json(route, { ...p10.inlineDetector, canEdit: grantedRoles.includes("System.EditAlarmDetectorSettings") });
    if (path === "/api/alarms/detector-settings") {
      onWrite?.("POST", path, bodyOf());
      return json(route, { success: true });
    }
    if (path === "/api/beacons/action-icon") return route.fulfill({ status: 200, contentType: "image/png", headers: CORS, body: BLANK_TILE });
    if (path === "/api/beacons/feedback") {
      onWrite?.("POST", path, bodyOf());
      return json(route, { id: 7 });
    }
    if (path === "/api/well-diagnostics/config") return json(route, { ...p10.wellDiagnostics, isAdministrator: administrator });
    if (path === "/api/well-diagnostics/summarise") {
      onWrite?.("POST", path, bodyOf());
      return json(route, { reply: "The well shows recurring FPI alerts." });
    }
    if (path === "/api/shell/units" && req.method() === "GET") return json(route, p6.units);
    if (path === "/api/shell/units") {
      onWrite?.("POST", path, bodyOf());
      return json(route, { success: true });
    }
    if (path === "/api/shell/asset-properties") return url.searchParams.get("asset") === "WELL-A" ? json(route, p6.assetProperties) : json(route, { message: "not found" }, 404);
    if (path === "/api/shell/plot-collections/groups") return json(route, ["Engineers", "Operators"]);
    if (path === "/api/shell/plot-collections" && req.method() === "GET") return json(route, plotCollections);
    if (path === "/api/shell/plot-collections" && req.method() === "POST") {
      const body = bodyOf() as { id: number; guid: string; name: string; description: string; visibility: string; items: Record<string, unknown>[] };
      onWrite?.("POST", path, body);
      const id = body.id || Math.max(0, ...plotCollections.map((c) => c.id)) + 1;
      const saved = { ...body, id, owner: "testuser", modified: "2026-10-10T00:00:00", isEditable: true, items: body.items.map((i) => ({ ...i, slideFrom: undefined, slideTo: undefined, resetKey: undefined, copyFrom: undefined })) };
      plotCollections = plotCollections.some((c) => c.id === id) ? plotCollections.map((c) => (c.id === id ? saved : c)) : [...plotCollections, saved];
      return json(route, { id, guid: body.guid });
    }
    if (path.startsWith("/api/shell/plot-collections/") && req.method() === "DELETE") {
      const id = Number(path.split("/").pop());
      onWrite?.("DELETE", path, null);
      plotCollections = plotCollections.filter((c) => c.id !== id);
      return json(route, { success: true });
    }

    // ---- P10: runtime control configurator ----
    if (path.startsWith("/api/controls/schema/")) {
      const kind = decodeURIComponent(path.split("/").pop()!);
      return json(route, (p10.schema as Record<string, unknown>)[kind] ?? { kind, properties: [] });
    }
    if (path === "/api/controls/save") {
      const body = bodyOf() as { save: Record<string, unknown>; delete: string[] };
      onWrite?.("POST", path, body);
      return json(route, { saved: body.save, deleted: body.delete });
    }

    // ---- P10: detector editing ----
    if (path === "/api/beacons/detector-form") return json(route, p10.detectorForm);
    if (path === "/api/beacons/detectors" && req.method() === "POST") {
      onWrite?.("POST", path, bodyOf());
      return json(route, { success: true, id: 99, guid: "99999999-9999-9999-9999-999999999999" });
    }
    if (path.startsWith("/api/beacons/detectors/") && req.method() === "DELETE") {
      onWrite?.("DELETE", path, null);
      return json(route, { success: true, message: "Detector deleted successfully!" });
    }

    // ---- P10: Diagnostics ----
    if (path === "/api/diagnostics/status") return json(route, p10.status);
    if (path === "/api/diagnostics/logs") {
      const after = Number(url.searchParams.get("after") ?? 0);
      return json(route, (p10.logs as { seq: number }[]).filter((l) => l.seq > after));
    }
    if (path === "/api/diagnostics/datacenter") {
      const q = (url.searchParams.get("q") ?? "").toLowerCase();
      const points = (p10.datacenter as { key: string }[]).filter((p) => p.key.toLowerCase().includes(q));
      return json(route, { total: points.length, points });
    }
    if (path === "/api/diagnostics/status-message") {
      onWrite?.("POST", path, bodyOf());
      return json(route, { value: "Rates calculation completed at 10:05", timeStamp: "2026-10-10T10:05:00Z" });
    }
    if (path === "/api/auth/change-password") {
      onWrite?.("POST", path, bodyOf());
      return json(route, { success: true, message: "Password was changed successfully." });
    }

    // ---- P8: setpoints / Pump Control ----
    if (path === "/api/setpoints/pump-control") {
      const well = url.searchParams.get("well") ?? "";
      const slot = (tag: string, label: string) => ({ tag: `${well}.${tag}`, label, writable: setpoints.writable === true });
      return json(route, {
        well,
        title: `Pump controls for Well A | ${well}`,
        slots: {
          pumpOn: slot("WellStart", "PumpOn/WellStart"),
          pumpOff: slot("WellStop", "PumpOff/WellStop"),
          frequency: slot("SetpointFrequency", "Frequency/SetpointFrequency"),
          remoteClear: slot("RemoteClear", "Remote Clear"),
          remoteLockout: slot("RemoteLockout", "Remote Lock Out"),
          pushFrequency: slot("PushFrequency", "Push update (Frequency)"),
          pushStartStop: slot("PushStartStop", "Push update (Start/Stop)"),
        },
        pumpOnWriteValue: 32,
        pumpOffWriteValue: 16,
        frequencyMultiplier: 0.1,
      });
    }
    if (path === "/api/setpoints") {
      const body = bodyOf();
      onWrite?.("POST", path, body);
      if (setpoints.status) return json(route, setpoints.response ?? { success: false, message: "refused" }, setpoints.status);
      return json(route, setpoints.response ?? { success: true, confirmed: true, tag: "x", written: 1, readBack: 1 });
    }

    // ---- P7: Lift Reports ----
    if (path === "/api/lift-reports") return json(route, liftReports.lists ?? p7.reports);
    if (path === "/api/lift-reports/wells") return json(route, p7.wells);
    if (path === "/api/lift-reports/optimization/detail") {
      const well = (bodyOf() as { well: string }).well;
      return json(route, (p7.optimization as Record<string, unknown>)[well] ?? { latestWellTestDate: "1/1/0001 12:00:00 AM" });
    }
    const startJob = (files: string[], message: string, summary: unknown = null) => {
      const id = `job${reportJobs.size + 1}`;
      const list = files.map((name, index) => ({ index, name, contentType: name.endsWith(".pdf") ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
      reportJobs.set(id, { files: list, message, summary, polls: 0 });
      return { id, status: "running", message: null, summary: null, files: [], zip: false };
    };
    if (path === "/api/lift-reports/analytics/pdf") {
      onWrite?.("POST", path, bodyOf());
      const id = `job${reportJobs.size + 1}`;
      reportJobs.set(id, { files: [{ index: 0, name: "Lift Analytics Report.pdf", contentType: "application/pdf" }], message: "", summary: null, polls: 1 });
      return json(route, { id, status: "done", message: null, summary: null, files: reportJobs.get(id)!.files, zip: false });
    }
    if (path === "/api/lift-reports/optimization/export" || path.startsWith("/api/lift-reports/vfm/")) {
      const body = bodyOf() as { wells: string[] };
      onWrite?.("POST", path, body);
      if (liftReports.status) return json(route, { message: liftReports.jobError ?? "failed" }, liftReports.status);
      if (path.endsWith("/export")) return json(route, startJob(body.wells.map((w) => `${w}.pdf`), "PDF files have been saved."));
      if (path.endsWith("/consolidated"))
        return json(route, startJob(["VFM_Consolidated_Accuracy.xlsx"], "Excel export finished.\n\nConsolidated report created with 2 wells\n\nSaved wells:\nWELL-A, WELL-B"));
      const name = path.endsWith("/settings") ? (w: string) => `${w} VFM Review File.xlsx` : (w: string) => `${w}_Analysis.xlsx`;
      return json(route, startJob(body.wells.map(name), `Excel export finished.\n\nSaved for wells:\n${body.wells.join(", ")}`, { saved: body.wells, noData: [], failed: [] }));
    }
    const jobMatch = /^\/api\/lift-reports\/jobs\/([^/]+)(?:\/files\/([^/]+))?$/.exec(path);
    if (jobMatch) {
      const job = reportJobs.get(jobMatch[1]);
      if (!job) return json(route, { message: "Report not found." }, 404);
      if (jobMatch[2] !== undefined) {
        onWrite?.("GET", path, null);
        return jobMatch[2] === "zip" || !job.files[Number(jobMatch[2])]?.name.endsWith(".pdf")
          ? route.fulfill({ status: 200, contentType: "application/octet-stream", headers: CORS, body: "file" })
          : pdf();
      }
      // Running on the first poll, then done (or failed).
      if (job.polls++ === 0) return json(route, { id: jobMatch[1], status: "running", message: null, summary: null, files: [], zip: false });
      if (liftReports.jobError) return json(route, { id: jobMatch[1], status: "error", message: liftReports.jobError, summary: null, files: [], zip: false });
      return json(route, { id: jobMatch[1], status: "done", message: job.message, summary: job.summary, files: job.files, zip: job.files.length > 1 });
    }

    return json(route, { message: `unmocked ${req.method()} ${path}` }, 404);
  });
}

/** Signs in through the real login form. */
export async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Username").fill("testuser");
  await page.getByLabel("Password").fill("secret");
  await page.getByRole("button", { name: "Login" }).click();
  // A client-side route change: wait for the URL, not for the login document's load event.
  await page.waitForURL("**/app", { waitUntil: "commit" });
}
