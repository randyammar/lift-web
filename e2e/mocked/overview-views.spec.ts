import { expect, test, type Page } from "@playwright/test";
import { login, mockGateway } from "../support/mockGateway";

test.use({ viewport: { width: 1920, height: 1080 } });

/** In-app navigation (keeps the map selection, which lives in memory like WPF's DataCenter point). */
async function openView(page: Page, key: string) {
  await page.evaluate((k) => {
    history.pushState({}, "", `/app/v/${k}`);
    dispatchEvent(new PopStateEvent("popstate"));
  }, key);
}

async function selectWell(page: Page, name: string) {
  await expect(page.getByTestId("gis-map")).toBeVisible();
  await page.locator(`[data-marker="${name}"]`).click();
}

test("Well Status Summary: tree, time view totals, shift view, export", async ({ page }) => {
  const exports: { path: string; body: unknown }[] = [];
  await mockGateway(page, { onExport: (path, body) => exports.push({ path, body }) });
  await login(page);
  await openView(page, "overview-well-status");

  const view = page.getByTestId("well-status");
  await expect(view).toBeVisible({ timeout: 30000 });
  await expect(page.getByText("Well Status - Time View")).toBeVisible();
  // The root region lists its field's and its operator's wells (WELL-A / WELL-B appear under both).
  await expect(page.getByTestId("asset-tree")).toContainText("North Region(5)");
  await expect(page.getByTestId("well-status-grid").locator("tbody tr")).toHaveCount(5);
  await expect(page.getByTestId("wells-up")).toHaveText("3 Wells");
  await expect(page.getByTestId("wells-down")).toHaveText("2 Wells");
  await expect(page.getByTestId("well-status-grid")).toContainText("Pump is down.");
  await page.waitForTimeout(500);
  await page.screenshot({ path: "test-results/screens/well-status.png" });

  // Selecting the field narrows the list.
  await page.getByRole("button", { name: "Field Alpha (3)" }).click();
  await expect(page.getByTestId("well-status-grid").locator("tbody tr")).toHaveCount(3);

  // Export: the grid's columns and rows go to the gateway's RadGridView export.
  await page.getByTitle("Export wells status as a PDF document").click();
  await expect.poll(() => exports.length).toBe(1);
  expect(exports[0].path).toBe("/api/export/grid/pdf");
  expect((exports[0].body as { columns: { header: string }[] }).columns.map((c) => c.header)).toEqual([
    "Actions",
    "Name",
    "Production Type",
    "Gathering Center",
    "Production (bbl/d)",
    "Status",
    "TimeStamp",
    "Description",
  ]);

  // Shift view (as in WPF, its well list stays empty).
  await page.getByTitle("Switch To Shift View").click();
  await expect(page.getByText("Well Status - Shift View")).toBeVisible();
  await expect(view).toContainText("Current Shift");
  await expect(view).toContainText("Tripped");
  await expect(page.getByTestId("well-status-grid").locator("tbody tr")).toHaveCount(0);
});

test("Real Time Summary: configured columns, grouping, alarms below", async ({ page }) => {
  await mockGateway(page);
  await login(page);
  await openView(page, "overview-realtime-summary");
  const grid = page.getByTestId("realtime-grid");
  await expect(grid).toBeVisible({ timeout: 30000 });
  await expect(grid.locator("thead")).toContainText("MotorFrequency (Hz)");
  await expect(grid.locator("thead")).toContainText("IntakePressure (psi)");
  await expect(grid.locator("tbody tr")).toHaveCount(5);
  await expect(grid).toContainText("GC-1");

  await grid.locator("thead th", { hasText: "Type" }).dragTo(grid.getByTestId("group-panel"));
  await expect(grid.locator("tr[data-group]")).toHaveCount(1);
  await expect(grid.locator("tr[data-group]")).toContainText("Type: ESP");
  await expect(page.getByTestId("alarms-viewer")).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: "test-results/screens/realtime-summary.png" });
});

test("ESP Well Display, ESP and SRP single well views", async ({ page }) => {
  const statusCalls: unknown[] = [];
  await mockGateway(page, { onStatusMessages: (b) => statusCalls.push(b) });
  await login(page);

  await openView(page, "overview-esp-hmi");
  await expect(page.getByText("No ESP Well selected.")).toBeVisible({ timeout: 30000 });
  await page.getByTitle("Close").click();
  await selectWell(page, "WELL-A");

  await openView(page, "overview-esp-hmi");
  await expect(page.getByTestId("esp-hmi")).toBeVisible();
  await expect(page.getByText("ESP Well Details (Well A)")).toBeVisible();
  await expect(page.getByText("No ESP Well selected.")).toHaveCount(0);
  await page.waitForTimeout(1000);
  await page.screenshot({ path: "test-results/screens/esp-hmi.png" });

  await openView(page, "overview-esp-prediction");
  const esp = page.getByTestId("esp-prediction");
  await expect(esp).toBeVisible();
  await expect(page.getByText("Well A   |   WELL-A   |   Electrical Submersible Pump Well View")).toBeVisible();
  await expect(page.getByTestId("runlife-ring")).toContainText("240 days");
  await expect(page.getByTestId("choke-enabled")).toBeVisible();
  await expect(page.getByTestId("production-rates")).toBeVisible();
  await expect(page.getByTestId("vfd-table")).toContainText("Bottomhole Flowing Pressure");
  await page.waitForTimeout(1000);
  await page.screenshot({ path: "test-results/screens/esp-prediction.png" });

  // Maximise the choke curve → the choke optimization table replaces the VFD one.
  await esp.getByTitle("Maximize").first().click();
  await expect(page.getByTestId("choke-table")).toContainText("MAX ALLOWABLE PRODUCTION");

  // View Status → monitoring status messages window.
  await page.getByTitle("View Status").first().click();
  const status = page.getByTestId("status-messages");
  await expect(status).toContainText("WELL-A Monitoring calculation");
  await expect(status).toContainText("Motor current missing");
  expect(statusCalls[0]).toEqual({ well: "WELL-A", dataPoint: "MonitoringCalculationStatusMessage", kind: "monitoring" });

  // SRP single well needs an SRP well selected.
  await openView(page, "overview-srp-single-well");
  await expect(page.getByText("No SRP well selected.")).toBeVisible();
});

test("Valiant: operators, an operator's wells, and the Valiant module view", async ({ page }) => {
  await mockGateway(page, {
    grantedRoles: ["31c37e9b-4a50-49a5-a4de-cdedf676fb29.LiftOverview.ViewMainDashboard", "31c37e9b-4a50-49a5-a4de-cdedf676fb29.LiftOverview.ViewExecutiveDashboard"],
    mappingDefaults: { "Loaded Dashboard Option": "3" },
  });
  await login(page);
  const ops = page.getByTestId("valiant-operators-grid");
  await expect(ops).toBeVisible({ timeout: 30000 });
  await expect(page.getByText("Operators Summary")).toBeVisible();
  await expect(ops).toContainText("OP-1");
  await page.screenshot({ path: "test-results/screens/valiant-operators.png" });

  await page.getByTitle("View Operator Wells").click();
  const wells = page.getByTestId("valiant-wells-grid");
  await expect(wells).toBeVisible();
  await expect(wells.locator("tbody tr")).toHaveCount(2);
  await expect(wells).toContainText("Well A");
  await page.screenshot({ path: "test-results/screens/valiant-wells.png" });

  // Charts → the Valiant module's Dashboard View on that well.
  await wells.locator("tbody tr").first().getByTitle("Launch Charts View").click();
  await expect(page.getByTestId("valiant-module")).toBeVisible();
  await expect(page.getByText(/Displaying Data for Well A \| WELL-A/)).toBeVisible();
  await expect(page.getByText("Radial Charts")).toBeVisible();
  await page.waitForTimeout(1000);
  await page.screenshot({ path: "test-results/screens/valiant-module.png" });
});
