import { expect, test, type Page } from "@playwright/test";
import { login, mockGateway } from "../support/mockGateway";

test.use({ viewport: { width: 1920, height: 1080 } });

type Write = { method: string; path: string; body: unknown };
const recorder = () => {
  const writes: Write[] = [];
  return { writes, onWrite: (method: string, path: string, body: unknown) => void writes.push({ method, path, body }) };
};
const find = (writes: Write[], path: string) => writes.filter((w) => w.path === path);
const ROLES = ["System.AcknowledgeAlarms"];

/** In-app navigation (keeps the session and the map selection, which live in memory). */
async function openPath(page: Page, path: string) {
  await page.evaluate((p) => {
    history.pushState({}, "", p);
    dispatchEvent(new PopStateEvent("popstate"));
  }, path);
}

async function shoot(page: Page, name: string) {
  await page.waitForFunction(() => [...document.images].every((i) => i.complete));
  await page.waitForTimeout(300);
  await page.screenshot({ path: `test-results/screens/${name}.png` });
}

test("alarm indicator follows the highest severity and opens the Alarms view; acknowledge one with a comment", async ({ page }) => {
  const { writes, onWrite } = recorder();
  await mockGateway(page, { onWrite, grantedRoles: ROLES });
  await login(page);
  const icon = page.getByRole("button", { name: "Alarms", exact: true });
  await expect(icon).toHaveAttribute("data-severity", "4");
  await icon.click();
  await expect(page.getByTestId("beacons-view")).toBeVisible();
  await expect(page.getByTestId("beacons-grid")).toContainText("Motor temperature high");
  const summary = page.getByTestId("beacon-summary");
  await expect(summary).toContainText("3");
  await expect(summary).toContainText("Total");
  await shoot(page, "beacons-alarms");

  // The cached earlier occurrence sits in the row details.
  await page.getByTestId("beacons-grid").getByText("Motor temperature high").hover();
  await page.getByTestId("beacons-grid").getByTitle("Acknowledge").first().click({ force: true });
  await page.getByRole("textbox").last().fill("looking into it");
  await page.getByRole("button", { name: "OK" }).click();
  await expect.poll(() => find(writes, "/api/beacons/acknowledge").length).toBe(1);
  expect(find(writes, "/api/beacons/acknowledge")[0].body).toEqual({ ids: [1], comment: "looking into it" });
});

test("Alarms view: history search pages through the results; detectors are listed", async ({ page }) => {
  const { writes, onWrite } = recorder();
  await mockGateway(page, { onWrite });
  await login(page);
  await openPath(page, "/app/v/beacons");
  await page.getByRole("tab", { name: "History" }).click();
  await page.getByTitle("Find").click();
  await expect(page.getByTestId("beacon-history-message")).toHaveText("Showing 2 of 120 Records!");
  await expect(page.getByText("Page 1 of 3")).toBeVisible();
  await page.getByTitle("Next Page").click();
  await expect.poll(() => find(writes, "/api/beacons/history").length).toBe(2);
  const second = find(writes, "/api/beacons/history")[1].body as { pageIndex: number; levels: number[] };
  expect(second.pageIndex).toBe(2);
  expect(second.levels).toEqual([0, 1, 2, 3, 4]);
  await shoot(page, "beacons-history");

  await page.getByRole("tab", { name: "Detectors" }).click();
  await expect(page.getByTestId("beacon-detectors-grid")).toContainText("High Motor Temp");
  await page.getByTestId("beacon-detectors-grid").getByText("High Motor Temp").click();
  await expect(page.getByText("WELL-B.MotorTemperature")).toBeVisible();
});

test("units selector: change a unit type and save only that one", async ({ page }) => {
  const { writes, onWrite } = recorder();
  await mockGateway(page, { onWrite });
  await login(page);
  await page.getByRole("button", { name: "Units" }).click();
  const panel = page.getByTestId("units-selector");
  await expect(panel).toContainText("Pressure");
  await expect(page.getByRole("button", { name: "Save units" })).toBeDisabled();
  await panel.getByRole("button", { name: /Pressure/ }).click();
  await panel.getByRole("button", { name: "kPa" }).click();
  await expect(page.getByRole("dialog", { name: "Select Units - Unsaved" })).toBeVisible();
  await shoot(page, "units");
  await page.getByRole("button", { name: "Save units" }).click();
  await expect.poll(() => find(writes, "/api/shell/units").length).toBe(1);
  expect(find(writes, "/api/shell/units")[0].body).toEqual({ units: { Pressure: "kPa" } });
});

test("tag history: without a Historian Director the fetch stops with WPF's alert", async ({ page }) => {
  await mockGateway(page, { historianAvailable: false });
  await login(page);
  await page.getByRole("button", { name: "Tag History" }).click();
  await page.getByPlaceholder("Search tags to add…").fill("motor");
  await page.getByRole("button", { name: /WELL-A\.MotorFrequency/ }).click();
  await page.getByTitle("Fetch tag's history from Historian Director").click();
  await expect(page.getByRole("alertdialog").or(page.getByRole("dialog"))).toContainText("Historian Director is not available!");
  await expect(page.getByText(/results \(/)).toHaveCount(0);
});

test("tag history: pick tags, fetch, rows come newest first and export carries the headers option", async ({ page }) => {
  const exports: { path: string; body: { showColumnHeaders: boolean; columns: { header: string }[]; rows: unknown[][] } }[] = [];
  await mockGateway(page, { onExport: (path, body) => void exports.push({ path, body: body as never }) });
  await login(page);
  await page.getByRole("button", { name: "Tag History" }).click();
  await expect(page.getByTestId("tag-history")).toBeVisible();
  await page.getByPlaceholder("Search tags to add…").fill("motor");
  await page.getByRole("button", { name: /WELL-A\.MotorFrequency/ }).click();
  await page.getByTitle("Fetch tag's history from Historian Director").click();
  await expect(page.getByText(/results \(/)).toBeVisible();
  await expect(page.getByTestId("tag-history-grid")).toContainText("WELL-A");
  await shoot(page, "tag-history");

  await page.getByLabel("Include Headers").uncheck();
  await page.getByTitle("Export tag's history as Excel document").click();
  await expect.poll(() => exports.length).toBe(1);
  expect(exports[0].path).toBe("/api/export/grid/xlsx");
  expect(exports[0].body.showColumnHeaders).toBe(false);
  expect(exports[0].body.columns.map((c) => c.header)).toEqual(["Timestamp", "WELL-A\nMotorFrequency\n(Hz)"]);
  expect(exports[0].body.rows.length).toBeGreaterThan(0);

  // Show/Hide Columns: a hidden column leaves the grid and the export.
  await page.getByTitle("Show/Hide Columns").click();
  await page.getByTestId("column-chooser").getByRole("button", { name: "Timestamp" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("tag-history-grid").locator("thead th")).toHaveCount(1);
  await page.getByTitle("Export tag's history as Excel document").click();
  await expect.poll(() => exports.length).toBe(2);
  expect(exports[1].body.columns.map((c) => c.header)).toEqual(["WELL-A\nMotorFrequency\n(Hz)"]);
});

test("asset properties: grouped tags with live values; Fetch History opens Tag History with them", async ({ page }) => {
  await mockGateway(page);
  await login(page);
  await openPath(page, "/app/v/asset-properties?asset=WELL-A");
  await expect(page.getByTestId("asset-properties-grid")).toContainText("MotorFrequency");
  await expect(page.getByText("Well A   |   WELL-A   |   Properties")).toBeVisible();
  await expect(page.getByText("Properties for WELL-A (ESP Well)")).toBeVisible();
  await shoot(page, "asset-properties");
  await page.getByLabel("Select MotorFrequency").check();
  await page.getByTitle("Fetch values history for the selected properties").click();
  await expect(page.getByTestId("tag-history")).toBeVisible();
  await expect(page.getByText("WELL-A.MotorFrequency").first()).toBeVisible();
});

test("asset properties: no asset shows the empty message", async ({ page }) => {
  await mockGateway(page);
  await login(page);
  await openPath(page, "/app/v/asset-properties");
  await expect(page.getByText("No asset selected.")).toBeVisible();
});

test("asset trends: one category at a time, or all four in a grid", async ({ page }) => {
  await mockGateway(page);
  await login(page);
  await openPath(page, "/app/v/asset-trends?asset=WELL-A");
  await expect(page.getByTestId("asset-trend-FpiTrend")).toBeVisible();
  await expect(page.getByText("Well A   |   WELL-A   |   Asset Trends")).toBeVisible();
  await page.getByLabel("Category").selectOption("Production Data");
  await expect(page.getByTestId("asset-trend-ProductionDataTrend")).toBeVisible();
  await expect(page.getByTestId("asset-trend-FpiTrend")).toHaveCount(0);
  await page.getByTitle("Toggle View").click();
  for (const n of ["FpiTrend", "FieldDataTrend", "ProductionDataTrend", "VfmDataTrend"]) await expect(page.getByTestId(`asset-trend-${n}`)).toBeVisible();
  await shoot(page, "asset-trends");
});

test("plot collections: open a saved layout; charts keep their place; someone else's collection is read-only", async ({ page }) => {
  await mockGateway(page);
  await login(page);
  await page.getByRole("button", { name: "Plot Collections" }).click();
  await expect(page.getByTestId("plot-collections-list")).toContainText("Daily Round");
  await page.getByLabel("Search", { exact: true }).fill("pump");
  await expect(page.getByTestId("plot-collections-list")).not.toContainText("Daily Round");
  await page.getByLabel("Search", { exact: true }).fill("");
  await page.getByRole("button", { name: /Daily Round/ }).click();
  await expect(page.getByRole("tab", { name: "Daily Round" })).toBeVisible();
  const trend = page.locator('[data-plot-item="11111111-1111-1111-1111-111111111111"]');
  await expect(trend).toBeVisible();
  expect(await trend.evaluate((e) => [(e as HTMLElement).style.left, (e as HTMLElement).style.width])).toEqual(["0px", "600px"]);
  await expect(page.locator('[data-plot-item="22222222-2222-2222-2222-222222222222"] [data-enso-plot]')).toBeVisible();
  // alice's collection: no edit / delete in the list, no new charts, no save.
  await expect(page.getByRole("button", { name: "Edit Daily Round" })).toHaveCount(0);
  await expect(page.getByTitle("Trend (X vs Time)")).toBeDisabled();
  await expect(page.getByTitle("Save current plot collection")).toBeDisabled();
  await expect(trend.getByRole("button", { name: "Delete Frequency" })).toHaveCount(0);
  await expect(page.getByTitle("Lock")).toHaveCount(0);
  await expect(page.getByTitle("Configure Devices")).toBeDisabled();
  await expect(page.getByTitle("Reset Axes")).toBeEnabled();
  await expect(page.getByRole("button", { name: "Edit Pump Review" })).toBeVisible();
  await shoot(page, "plot-collections");
  await page.getByRole("button", { name: "Close Daily Round" }).click();
  await expect(page.getByText("Open a plot collection from the list.")).toBeVisible();
});

test("plot collections: a new collection with a trend is saved with its details and layout", async ({ page }) => {
  const writes: { method: string; path: string; body: unknown }[] = [];
  await mockGateway(page, { onWrite: (method, path, body) => writes.push({ method, path, body }) });
  await login(page);
  await page.getByRole("button", { name: "Plot Collections" }).click();
  await expect(page.getByTestId("plot-collections-list")).toContainText("Daily Round");
  await page.getByTitle("Add new plot collection").click();
  const form = page.getByTestId("plot-collection-edit");
  await expect(form).toBeVisible();
  await form.getByLabel("Name").fill("Morning Trends");
  await form.getByLabel("Description").fill("Frequency and current");
  await form.getByLabel("Engineers").check();
  await page.getByRole("button", { name: "Save collection details" }).click();
  await expect(page.getByRole("tab", { name: "Morning Trends *" })).toBeVisible();
  await page.getByTitle("Trend (X vs Time)").click();
  const chart = page.locator("[data-plot-item]");
  await expect(chart).toHaveCount(1);
  await expect(chart).toContainText("Nybl Trend");
  expect(await chart.evaluate((e) => [(e as HTMLElement).style.left, (e as HTMLElement).style.top, (e as HTMLElement).style.width, (e as HTMLElement).style.height])).toEqual(["30px", "50px", "500px", "300px"]);

  // Drag the header: the chart moves with the pointer.
  const header = chart.locator('[data-testid^="plot-item-header-"]');
  const box = (await header.boundingBox())!;
  await page.mouse.move(box.x + 40, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 140, box.y + box.height / 2 + 60, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => chart.evaluate((e) => [(e as HTMLElement).style.left, (e as HTMLElement).style.top])).toEqual(["130px", "110px"]);

  await page.getByTitle("Save current plot collection").click();
  await expect(page.getByRole("tab", { name: "Morning Trends", exact: true })).toBeVisible();
  await expect(page.getByTitle("Trend (X vs Time)")).toBeEnabled(); // still unlocked after saving, as in WPF
  const save = writes.find((w) => w.path === "/api/shell/plot-collections");
  const body = save!.body as { id: number; name: string; description: string; visibility: string; items: { kind: string; title: string; left: number; top: number; width: number }[] };
  expect(body).toMatchObject({ id: 0, name: "Morning Trends", description: "Frequency and current", visibility: "Public,Engineers" });
  expect(body.items).toHaveLength(1);
  expect(body.items[0]).toMatchObject({ kind: "trend", title: "Nybl Trend", left: 130, top: 110, width: 500 });
  await expect(page.getByTestId("plot-collections-list")).toContainText("Morning Trends");
  await shoot(page, "plot-collections-new");
});

test("plot collections: delete asks first; removing a chart and closing with unsaved changes confirm too", async ({ page }) => {
  const writes: { method: string; path: string }[] = [];
  await mockGateway(page, { onWrite: (method, path) => writes.push({ method, path }) });
  await login(page);
  await page.getByRole("button", { name: "Plot Collections" }).click();
  await page.getByRole("button", { name: /Pump Review/ }).first().click();
  // A saved collection opens locked: no new charts until it is unlocked.
  await expect(page.getByTitle("Plot (X vs Y)")).toBeDisabled();
  await page.getByTitle("Lock").click();
  await page.getByTitle("Plot (X vs Y)").click();
  // WPF offers only Trend and Plot (its Dynagraph / Historian Dynagraph buttons are commented out).
  await expect(page.getByTestId("plot-collection-toolbar").getByTitle("Dynagraph", { exact: true })).toHaveCount(0);
  await page.getByTitle("Trend (X vs Time)").click();
  await expect(page.locator("[data-plot-item]")).toHaveCount(2);
  await page.getByRole("button", { name: "Delete Nybl Trend" }).click();
  await expect(page.getByText("Are you sure you want to delete?")).toBeVisible();
  await page.getByRole("button", { name: "Yes" }).click();
  await expect(page.locator("[data-plot-item]")).toHaveCount(1);

  // Tile Horizontally: the one chart fills the canvas's width.
  await page.getByTitle("Tile Horizontally").click();
  const canvasWidth = await page.getByTestId("plot-collection-canvas").evaluate((e) => e.clientWidth);
  await expect.poll(() => page.locator("[data-plot-item]").evaluate((e) => (e as HTMLElement).style.width)).toBe(`${canvasWidth - 4}px`);

  await page.getByRole("button", { name: "Close Pump Review" }).click();
  await expect(page.getByText("You have unsaved changes. Are you sure you wish to close?")).toBeVisible();
  await page.getByRole("button", { name: "OK" }).click();
  await expect(page.getByText("Open a plot collection from the list.")).toBeVisible();

  await page.getByRole("button", { name: "Delete Pump Review" }).click();
  await expect(page.getByText("Are you sure you wish to delete this plot collection?")).toBeVisible();
  await page.getByRole("button", { name: "OK" }).click();
  await expect(page.getByTestId("plot-collections-list")).not.toContainText("Pump Review");
  expect(writes).toContainEqual({ method: "DELETE", path: "/api/shell/plot-collections/2" });
});

test("plot collections: Copy Layout makes the user's own unsaved copy", async ({ page }) => {
  await mockGateway(page);
  await login(page);
  await page.getByRole("button", { name: "Plot Collections" }).click();
  await page.getByRole("button", { name: /Daily Round/ }).click();
  await page.getByTitle("Copy Layout to New Plot Collection").click();
  await expect(page.getByTestId("plot-collection-edit").getByLabel("Name")).toHaveValue("Daily Round - Copy");
  await page.getByRole("button", { name: "Save collection details" }).click();
  await expect(page.getByRole("tab", { name: "Daily Round - Copy *" })).toBeVisible();
  await expect(page.locator("[data-plot-item]")).toHaveCount(2);
  await expect(page.getByTitle("Trend (X vs Time)")).toBeEnabled();
  await expect(page.getByRole("button", { name: /Daily Round - Copy/ }).first()).toContainText("testuser");
});

test("shell icons follow the user's permissions", async ({ page }) => {
  await mockGateway(page);
  await page.route("http://localhost:5090/api/modules", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" },
      body: JSON.stringify({ modules: [], isAdministrator: false, permissions: { "System.ViewAlarmsIcon": true } }),
    }),
  );
  await login(page);
  await expect(page.getByRole("button", { name: "Alarms", exact: true })).toBeVisible();
  for (const name of ["Tag History", "Units", "Plot Collections"]) await expect(page.getByRole("button", { name })).toHaveCount(0);
});

test("asset properties: the row menu shows tag details (status messages only for their service class)", async ({ page }) => {
  await mockGateway(page);
  await login(page);
  await openPath(page, "/app/v/asset-properties?asset=WELL-A");
  const grid = page.getByTestId("asset-properties-grid");
  await grid.getByText("MotorFrequency", { exact: true }).click({ button: "right" });
  await expect(page.getByRole("menuitem", { name: "Load Calculation Status Message" })).toHaveCount(0);
  await page.getByRole("menuitem", { name: "View Tag Details" }).click();
  await expect(page.getByRole("dialog", { name: /^Tag Details \(WELL-A\.MotorFrequency\)$/ })).toBeVisible();
});

test("detectors: without the role there is no create / delete", async ({ page }) => {
  await mockGateway(page);
  await login(page);
  await openPath(page, "/app/v/beacons");
  await page.getByRole("tab", { name: "Detectors" }).click();
  await expect(page.getByTestId("beacon-detectors-grid")).toContainText("High Motor Temp");
  await expect(page.getByRole("button", { name: "Create New Detector" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Delete Selected Detector" })).toHaveCount(0);
});

test("detectors: create one with its data points (confirmed), delete one (confirmed)", async ({ page }) => {
  const { writes, onWrite } = recorder();
  await mockGateway(page, { onWrite, grantedRoles: ["System.EditAlarmDetectorSettings"] });
  await login(page);
  await openPath(page, "/app/v/beacons");
  await page.getByRole("tab", { name: "Detectors" }).click();
  await page.getByRole("button", { name: "Create New Detector" }).click();
  const form = page.getByTestId("new-detector-form");
  await expect(form).toBeVisible();
  // High Limit Detector: upper limit only.
  await expect(form.getByLabel("Upper Limit")).toBeVisible();
  await expect(form.getByLabel("Lower Limit")).toHaveCount(0);
  await form.getByLabel("Detector Type").selectOption("Range Detector");
  await expect(form.getByLabel("Lower Limit")).toBeVisible();
  // WPF compares the lower-cased existing names with the name as typed.
  await form.getByLabel("Detector Name").fill("high motor temp");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Detector name already exists!")).toBeVisible();
  await page.getByRole("button", { name: "OK" }).click();

  await form.getByLabel("Detector Name").fill("Intake pressure range");
  await form.getByLabel("Severity").selectOption({ label: "Critical" });
  await form.getByLabel("Upper Limit").fill("900");
  await form.getByLabel("Lower Limit").fill("100");
  await form.getByTestId("available-data-points").getByText("WELL-A.IntakePressure").click();
  await form.getByTitle("Add Data Point(s) to detector watch list").click();
  await expect(form.getByTestId("added-data-points")).toContainText("WELL-A.IntakePressure");
  await page.screenshot({ path: "test-results/screens/beacons-new-detector.png" });
  await form.getByRole("button", { name: "Save" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Create" }).click();
  await expect.poll(() => find(writes, "/api/beacons/detectors").length).toBe(1);
  expect(find(writes, "/api/beacons/detectors")[0].body).toMatchObject({
    type: "Range Detector",
    name: "Intake pressure range",
    severity: 4,
    upperLimit: 900,
    lowerLimit: 100,
    isEnabled: true,
    dataPoints: ["WELL-A.IntakePressure"],
  });
  await expect(form).toHaveCount(0);

  await page.getByTestId("beacon-detectors-grid").getByText("High Motor Temp").click();
  await page.getByRole("button", { name: "Delete Selected Detector" }).click();
  await expect(page.getByRole("dialog")).toContainText("Are you sure you want to delete the selected detector (High Motor Temp)?");
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Detector deleted successfully!")).toBeVisible();
  expect(writes.some((w) => w.method === "DELETE" && w.path.startsWith("/api/beacons/detectors/"))).toBe(true);
});

test("trend annotations: Shift+click a point, comment on it, delete the comment", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const writes: { path: string; body: unknown }[] = [];
  await mockGateway(page, { onWrite: (_m, path, body) => void writes.push({ path, body }) });
  await login(page);
  await page.getByRole("button", { name: "Tag History" }).click();
  await page.getByPlaceholder("Search tags to add…").fill("motor");
  await page.getByRole("button", { name: /WELL-A\.MotorFrequency/ }).click();
  await page.getByTitle("Fetch tag's history from Historian Director").click();
  await expect(page.getByText(/results \(/)).toBeVisible();
  const over = page.getByTestId("tag-history").locator(".u-over").first();
  await expect(over).toBeVisible();
  const box = (await over.boundingBox())!;
  // The cursor's point marker sits on the series under the pointer: Shift+click there (EnsoBaseChartA.OnMouseDown).
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height / 2);
  const point = await page.evaluate(() => {
    const r = document.querySelector('[data-testid="tag-history"] .u-cursor-pt')!.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await page.keyboard.down("Shift");
  await page.mouse.click(point.x, point.y);
  await page.keyboard.up("Shift");
  const card = page.getByRole("dialog", { name: "WELL-A.MotorFrequency" });
  await expect(card).toBeVisible();
  await card.getByTitle("Add Annotation").click();
  await page.getByPlaceholder("Enter your comment...").fill("Pump checked");
  await page.getByRole("button", { name: "OK" }).click();
  await expect(card).toContainText("Pump checked");
  const saved = writes.find((w) => w.path.endsWith("/annotations/save"))!.body as { tagName: string; message: string }[];
  expect(saved[0]).toMatchObject({ tagName: "WELL-A.MotorFrequency", message: "Pump checked" });

  await card.getByRole("button", { name: "Delete" }).last().click();
  await expect(page.getByText("Do you want to delete this comment?")).toBeVisible();
  await page.getByRole("button", { name: "Yes" }).click();
  await expect.poll(() => writes.filter((w) => w.path.endsWith("/annotations/delete")).length).toBe(1);
});
