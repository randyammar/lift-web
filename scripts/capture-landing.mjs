#!/usr/bin/env node
// Captures the real screens shown on the landing page, in BOTH themes, from a running gateway + Director.
// Nothing on the landing is drawn by hand: every image is one of these screenshots.
//
// Headed and maximized on purpose (no fixed viewport): the app lays out exactly as in a normal browser window,
// so its media queries resolve the same way. Run it on a 1920x1080 screen. The cursor is parked in the corner
// before each shot. Output: public/assets/landing/<name>-<dark|light>.webp.
//
// Usage (the gateway, the Directors and `npm run dev` must already be running):
//   LIFT_USER=... LIFT_PASS=... LIFT_SERVER=http://host:port node scripts/capture-landing.mjs [names] [themes]
//   names  = comma-separated subset of the shots below (default: all)
//   themes = dark,light (default)
//
// Signing in replaces any other web session of the same user (one session per user).

import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const APP = process.env.LIFT_APP ?? "http://localhost:5173";
const GATEWAY = process.env.LIFT_GATEWAY ?? "http://localhost:5090";
const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../public/assets/landing");
const TMP = path.join(OUT, ".png");

const { LIFT_USER: username, LIFT_PASS: password, LIFT_SERVER: server = "" } = process.env;
if (!username || !password) {
  console.error("Set LIFT_USER and LIFT_PASS (and LIFT_SERVER when the gateway's default Director is not the one to use).");
  process.exit(1);
}

// The well and the data points that carry live values on the capture Director (data source "Haseeb" in Maestro).
const WELL = process.env.LIFT_WELL ?? "AUSTIN XL1 22-15-10 2WA";
const TREND_TAGS = (
  process.env.LIFT_TREND_TAGS ??
  "2642.CurrentPhaseA,2642.IntakePressure,2642.DriveOutputCurrentA,2642.IntakeTemperature,2642.MotorFrequency,2642.MotorTemperature,2642.MotorVoltageA,2642.WellHeadPressure"
).split(",");
const TREND_SECONDS = Number(process.env.LIFT_TREND_SECONDS ?? 120);

const only = process.argv[2] ? process.argv[2].split(",") : null;
const themes = process.argv[3] ? process.argv[3].split(",") : ["dark", "light"];
const want = (...names) => !only || names.some((n) => only.includes(n));

async function login() {
  const res = await fetch(`${GATEWAY}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password, server, authMode: "System" }),
  });
  const data = await res.json();
  if (!data.success) throw new Error(`Login failed: ${data.message ?? res.status}`);
  return { sessionId: data.sessionId, user: data.username || username };
}

async function main() {
  await mkdir(TMP, { recursive: true });
  const session = await login();
  console.log(`Signed in as ${session.user}.`);

  const browser = await chromium.launch({ headless: false, args: ["--start-maximized", "--hide-scrollbars"] });
  const ctx = await browser.newContext({ viewport: null });
  const page = await ctx.newPage();
  const wait = (ms) => page.waitForTimeout(ms);
  const header = page.locator("header").first();
  const button = (name) => page.getByRole("button", { name, exact: true }).first();

  const park = async () => {
    const { w, h } = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
    await page.mouse.move(w - 2, h - 2);
    await wait(600);
  };
  const shot = async (name, theme, target) => {
    await park();
    const file = path.join(TMP, `${name}-${theme}.png`);
    if (target && "screenshot" in target) await target.screenshot({ path: file });
    else await page.screenshot({ path: file, clip: target });
    console.log(`  ✓ ${name}-${theme}`);
  };
  const closeView = async () => {
    await button("Close").click().catch(() => {});
    await wait(1500);
  };
  // Map and dashboard are stacked: the hidden side's toggle is in the DOM but covered, so only a click that
  // the page would actually receive (trial click) means "switch".
  const clickIfReachable = async (name) => {
    const b = button(name);
    if (await b.click({ trial: true, timeout: 2000 }).then(() => true, () => false)) await b.click();
  };
  const mapView = async () => {
    await clickIfReachable("Show Map View");
    await wait(5000);
  };
  const dashboardView = async () => {
    await clickIfReachable("Show Dashboard View");
    await wait(6000);
  };
  const provider = async (name) => {
    await page.getByTitle("Map mode").selectOption(name);
    await wait(6000);
  };
  const selectWell = async () => {
    const search = page.getByPlaceholder("Enter well name to search...");
    await search.fill(WELL);
    await wait(2500);
    await search.press("Enter");
    await wait(8000);
  };
  const openWellView = async (name) => {
    await button(name).click();
    await wait(20000);
  };

  for (const theme of themes) {
    console.log(`theme: ${theme}`);
    await ctx.clearCookies();
    await page.goto(`${APP}/login`);
    await page.evaluate(
      ([sid, user, t]) => {
        localStorage.setItem("sessionId", sid);
        localStorage.setItem("username", user);
        localStorage.setItem("lift-theme", t);
      },
      [session.sessionId, session.user, theme],
    );
    await page.goto(`${APP}/app`);
    await header.waitFor({ timeout: 60000 });
    await wait(10000);
    const vw = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));

    // Overview dashboard (the server's "Loaded Dashboard Option").
    await dashboardView();
    if (want("dash")) await shot("dash", theme);
    if (want("well-status")) {
      const card = page.getByText("WELL STATUS", { exact: true }).first().locator("xpath=ancestor::*[contains(@class,'rounded')][1]");
      await shot("well-status", theme, card);
    }

    // GIS map: whole region, street and aerial tiles, then one well with its details panel.
    if (want("map-street", "map-aerial", "map-well", "well-panel", "esp-well", "wellbore", "monitoring", "optimization")) {
      await mapView();
      await provider("ArcGIS - Street");
      if (want("map-street")) await shot("map-street", theme);
      if (want("map-aerial")) {
        await provider("ArcGIS - Aerial");
        await shot("map-aerial", theme);
        await provider("ArcGIS - Street");
      }
      await selectWell();
      if (want("map-well")) await shot("map-well", theme);
      if (want("well-panel")) {
        const panel = page.getByText(WELL, { exact: true }).last().locator("xpath=ancestor::*[contains(@class,'ds-panel') or contains(@class,'rounded')][last()]");
        await shot("well-panel", theme, panel).catch(() => shot("well-panel", theme, { x: vw.w - 470, y: 115, width: 465, height: vw.h - 120 }));
      }
      if (want("esp-well", "wellbore")) {
        await openWellView("ESP Single Well View");
        if (want("esp-well")) await shot("esp-well", theme);
        if (want("wellbore")) await shot("wellbore", theme, { x: vw.w - 215, y: 115, width: 205, height: vw.h - 125 });
        await closeView();
      }
      if (want("monitoring")) {
        await openWellView("Monitoring Details");
        await shot("monitoring", theme);
        await closeView();
      }
      if (want("optimization")) {
        await openWellView("Optimization Details");
        await shot("optimization", theme);
        await closeView();
      }
      await page.getByRole("button", { name: "Clear" }).first().click().catch(() => {});
      await dashboardView();
    }

    // Standalone trend of the live data points, filled for TREND_SECONDS.
    if (want("trend", "trend-card")) {
      await header.getByRole("button", { name: "Trend", exact: true }).click();
      await wait(2000);
      const input = page.getByPlaceholder("Search tags to add…");
      for (const tag of TREND_TAGS) {
        await input.fill(tag);
        const option = page.locator("button").filter({ hasText: tag }).filter({ has: page.locator("svg") }).first();
        await option.waitFor({ timeout: 15000 });
        await option.dispatchEvent("mousedown");
        await wait(400);
      }
      await input.blur();
      console.log(`  … trend filling for ${TREND_SECONDS} s`);
      await wait(TREND_SECONDS * 1000);
      const win = page.locator("[data-child-window]").filter({ hasText: TREND_TAGS[0] }).first();
      console.log(`  windows: ${JSON.stringify(await page.locator("[data-child-window]").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label"))))}`);
      if (want("trend-card")) await shot("trend-card", theme, win);
      if (want("trend")) {
        await page.getByTitle("Maximize").first().click();
        await wait(3000);
        await shot("trend", theme);
      }
      await page.getByRole("dialog").getByTitle("Close").first().click().catch(() => {});
      await wait(1500);
    }

    // Diagnostics: Director status and the audience's resource use.
    if (want("diagnostics")) {
      await header.getByRole("button", { name: "Diagnostics", exact: true }).click();
      await wait(12000);
      await shot("diagnostics", theme);
      await closeView();
    }
  }

  // PNG -> WebP inside Chromium (canvas encoder), so no image tool is needed.
  console.log("Converting to WebP…");
  const conv = await ctx.newPage();
  await conv.setContent("<html><body></body></html>");
  const { readdir } = await import("node:fs/promises");
  for (const file of await readdir(TMP)) {
    const png = await readFile(path.join(TMP, file));
    const webp = await conv.evaluate(async (b64) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext("2d").drawImage(img, 0, 0);
      return c.toDataURL("image/webp", 0.86).split(",")[1];
    }, png.toString("base64"));
    await writeFile(path.join(OUT, file.replace(/\.png$/, ".webp")), Buffer.from(webp, "base64"));
  }
  await rm(TMP, { recursive: true, force: true });
  await browser.close();
  console.log(`Done: ${OUT}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
