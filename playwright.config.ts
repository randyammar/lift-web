import { defineConfig, devices } from "@playwright/test";

const PORT = 5173;
const BASE_URL = `http://localhost:${PORT}`;
// The mocked suite runs against a production build: the dev server transforms modules on demand and could not
// keep up with the default worker count (lazy views timed out under 16 parallel browsers).
const PREVIEW_PORT = 4174;
const PREVIEW_URL = `http://localhost:${PREVIEW_PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  // Every browser renders the WebGL map in software: with many workers the CPU is shared, so screens take
  // longer to appear than the 5 s default — give assertions and tests room instead of capping the workers.
  timeout: 90_000,
  expect: { timeout: 20_000 },
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [["html", { open: "never" }], ["list"]],
  outputDir: "test-results",
  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  // The dev server the tests drive — reused if the user already has `npm run dev` open, started
  // fresh (and torn down) otherwise. Same server for both projects; only the `live` project needs
  // the gateway/Directors ALSO running, which this config never starts on its own.
  webServer: [
    {
      command: "npm run dev",
      url: BASE_URL,
      reuseExistingServer: true,
      timeout: 60_000,
    },
    {
      // Always a fresh build of the current source (never a preview left over from an older build).
      command: `npx vite build --logLevel warn && npx vite preview --port ${PREVIEW_PORT} --strictPort`,
      url: PREVIEW_URL,
      reuseExistingServer: false,
      // The mock gateway fakes the server-sent-events channel, so this build uses that transport (the app's default
      // is SignalR — see src/lib/realtime).
      env: { VITE_REALTIME_TRANSPORT: "sse" },
      timeout: 300_000,
    },
  ],
  projects: [
    {
      name: "mocked",
      testDir: "./e2e/mocked",
      use: { ...devices["Desktop Chrome"], baseURL: PREVIEW_URL },
      // Each browser renders the WebGL map in software; 16 of them (half of 32 cores, Playwright's default)
      // exhausted memory on the dev machine and renderers crashed ("frame was detached"). 8 is stable.
      workers: 8,
    },
    {
      name: "live",
      testDir: "./e2e/live",
      use: { ...devices["Desktop Chrome"] },
      // The gateway holds one process-wide Director identity (AudienceSessionManager) — running
      // live specs in parallel would log each other out mid-test.
      fullyParallel: false,
      workers: 1,
    },
  ],
});
