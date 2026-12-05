import { expect, test, type Page } from "@playwright/test";
import { login, mockGateway } from "../support/mockGateway";

test.use({ viewport: { width: 1920, height: 1080 } });

type Write = { method: string; path: string; body: unknown };
const recorder = () => {
  const writes: Write[] = [];
  return { writes, onWrite: (method: string, path: string, body: unknown) => void writes.push({ method, path, body }) };
};
const find = (writes: Write[], method: string, path: string) => writes.filter((w) => w.method === method && w.path === path);

/** In-app navigation (keeps the map selection, which lives in memory like WPF's DataCenter point). */
async function openView(page: Page, key: string) {
  await page.evaluate((k) => {
    history.pushState({}, "", `/app/v/${k}`);
    dispatchEvent(new PopStateEvent("popstate"));
  }, key);
}

/** A screenshot taken once every image on the page has loaded (icons are fetched lazily). */
async function shoot(page: Page, name: string) {
  await page.waitForFunction(() => [...document.images].every((i) => i.complete));
  await page.waitForTimeout(300);
  await page.screenshot({ path: `test-results/screens/${name}.png` });
}

/** The themed (Radix) constraint dropdown: open it, then pick the option. */
async function pickConstraint(page: Page, label: string, option: string) {
  await page.getByRole("combobox", { name: label }).click();
  await page.getByRole("option", { name: option }).click();
}

async function selectWell(page: Page, name: string) {
  await expect(page.getByTestId("gis-map")).toBeVisible();
  await page.locator(`[data-marker="${name}"]`).click();
}

test("ESP Monitoring: summary report from the chart pictures, with a comment", async ({ page }) => {
  const { writes, onWrite } = recorder();
  await mockGateway(page, { onWrite });
  await login(page);
  await selectWell(page, "WELL-A");
  await openView(page, "esp-monitoring");
  await expect(page.getByTestId("esp-monitoring")).toBeVisible({ timeout: 30000 });
  await expect(page.getByText("Well A   |   WELL-A   |   ESP Well Monitoring")).toBeVisible();
  await shoot(page, "esp-monitoring");

  await page.getByTitle("Generate Report").click();
  await expect(page.getByTestId("module-report")).toBeVisible();
  await expect(page.locator("iframe[title=Report]")).toBeVisible();
  const request = find(writes, "POST", "/api/reports/module/esp-monitoring")[0]?.body as { well: string; images: string[] };
  expect(request.well).toBe("WELL-A");
  expect(request.images).toHaveLength(2); // pump curve + motor curve

  await page.getByTitle("Add or Edit Comment").click();
  await page.getByRole("textbox", { name: "Comment" }).fill("Checked by QA");
  await page.getByRole("button", { name: "OK" }).click();
  await expect.poll(() => find(writes, "POST", "/api/reports/module/rep1/comment").length).toBe(1);
  expect(find(writes, "POST", "/api/reports/module/rep1/comment")[0].body).toEqual({ comment: "Checked by QA" });
});

test("ESP Optimization: a constraint change is confirmed before it is written", async ({ page }) => {
  const { writes, onWrite } = recorder();
  await mockGateway(page, { onWrite });
  await login(page);
  await selectWell(page, "WELL-A");
  await openView(page, "esp-optimization");
  await expect(page.getByTestId("esp-optimization")).toBeVisible({ timeout: 30000 });
  await expect(page.getByTestId("constraints")).toBeVisible();
  await shoot(page, "esp-optimization");

  await pickConstraint(page, "Choke constraint", "Max GVF");
  await expect(page.getByText("This writes to the live system")).toBeVisible();
  expect(find(writes, "POST", "/api/esp-optimization/constraint")).toHaveLength(0);

  // Cancel writes nothing; confirming writes exactly the selection.
  await page.getByRole("button", { name: "Cancel" }).click();
  expect(find(writes, "POST", "/api/esp-optimization/constraint")).toHaveLength(0);
  await pickConstraint(page, "Choke constraint", "Max GVF");
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect.poll(() => find(writes, "POST", "/api/esp-optimization/constraint").length).toBe(1);
  expect(find(writes, "POST", "/api/esp-optimization/constraint")[0].body).toEqual({ well: "WELL-A", kind: "choke", selection: "Max GVF" });
});

test("SRP Monitoring has a report, PCP shares its layout without one", async ({ page }) => {
  const { writes, onWrite } = recorder();
  await mockGateway(page, { onWrite });
  await login(page);
  await selectWell(page, "SRP-1");

  await openView(page, "srp-monitoring");
  await expect(page.getByTestId("srp-monitoring")).toBeVisible({ timeout: 30000 });
  await expect(page.getByText("SRP Well Monitoring (SRP-1)")).toBeVisible();
  await expect(page.getByText("WELL DATA")).toBeVisible();
  await expect(page.getByText("Pump Volumetric Efficiency")).toBeVisible();
  await shoot(page, "srp-monitoring");
  await page.getByTitle("Generate Report").click();
  await expect(page.locator("iframe[title=Report]")).toBeVisible();
  expect((find(writes, "POST", "/api/reports/module/srp-monitoring")[0].body as { images: string[] }).images).toHaveLength(3);

  await openView(page, "pcp");
  await expect(page.getByTestId("pcp-view")).toBeVisible({ timeout: 30000 });
  await expect(page.getByText("PCP Well (SRP-1)")).toBeVisible();
  await expect(page.getByText("Well Data", { exact: true })).toBeVisible();
  await expect(page.getByText("Efficiency Data", { exact: true })).toBeVisible();
  await expect(page.getByText("Pump Efficiency", { exact: true })).toBeVisible();
  await expect(page.getByText("Designation")).toHaveCount(0); // SRP-only field
  await expect(page.getByTitle("Generate Report")).toHaveCount(0); // commented out in WPF
  await shoot(page, "pcp");
});

test("PCP asks for an SRP well first in the selection", async ({ page }) => {
  await mockGateway(page);
  await login(page);
  await selectWell(page, "WELL-A"); // an ESP well
  await openView(page, "pcp");
  await expect(page.getByText("No SRP well selected.")).toBeVisible({ timeout: 30000 });
});

test("Record Events: add a cycle and a failure, search, edit a comment, delete", async ({ page }) => {
  const { writes, onWrite } = recorder();
  await mockGateway(page, { onWrite });
  await login(page);
  await selectWell(page, "WELL-A");
  await openView(page, "record-events");
  const view = page.getByTestId("record-events");
  await expect(view).toBeVisible({ timeout: 30000 });
  await expect(page.getByText("Well A   |   WELL-A   |  Record Events")).toBeVisible();

  // A comment over 200 characters is refused before anything is sent.
  await page.getByLabel("Add comment").fill("x".repeat(201));
  await view.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Comment length should not exceed 200 characters")).toBeVisible();
  await page.getByRole("button", { name: "OK" }).click();
  expect(find(writes, "POST", "/api/recorded-events/cycle")).toHaveLength(0);

  // A new maintenance cycle.
  await page.getByLabel("Event Type", { exact: true }).selectOption("Pump Change");
  await page.getByLabel("Add comment").fill("Swap the pump");
  await view.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByTestId("new-cycles-grid").getByLabel("Comments")).toHaveValue("Swap the pump");
  const cycle = find(writes, "POST", "/api/recorded-events/cycle")[0].body as { well: string; start: string; end: string; comments: string; eventType: string };
  expect(cycle).toMatchObject({ well: "WELL-A", comments: "Swap the pump", eventType: "Pump Change" });
  expect(cycle.start <= cycle.end).toBe(true);
  expect(cycle.start).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00$/);
  await expect(page.getByTestId("new-cycles-grid").locator("tbody tr")).toHaveCount(1);
  await shoot(page, "record-events-cycle");

  // A reported failure (the comment is cleared when the tab changes).
  await page.getByRole("tab", { name: "Add Reported Failure" }).click();
  await expect(page.getByLabel("Add comment")).toHaveValue("");
  await page.getByLabel("Add comment").fill("Tripped on overload");
  await view.getByRole("button", { name: "Add", exact: true }).click();
  await expect.poll(() => find(writes, "POST", "/api/recorded-events/failure").length).toBe(1);
  expect(find(writes, "POST", "/api/recorded-events/failure")[0].body).toMatchObject({ well: "WELL-A", comments: "Tripped on overload" });
  await expect(page.getByTestId("failures-grid").locator("tbody tr")).toHaveCount(1);

  // The saved events search, with its date-added labels.
  await page.getByRole("tab", { name: "View saved Events" }).click();
  await expect(page.getByText("Cycle Start Date:")).toBeVisible();
  await page.getByLabel("Search by date added").check();
  await expect(page.getByText("From:")).toBeVisible();
  await page.getByLabel("Event Category").selectOption("REPORTED FAILURE");
  await page.getByRole("button", { name: "Fetch" }).click();
  await expect(page.getByTestId("saved-events-grid").locator("tbody tr")).toHaveCount(2);
  const search = writes.find((w) => w.method === "GET" && w.path.startsWith("/api/recorded-events?"));
  expect(search?.path).toContain("byAddDate=true");
  expect(search?.path).toContain("category=REPORTED+FAILURE");
  expect(search?.path).toContain("well=WELL-A");

  // Editing a comment saves it when the cell loses focus.
  const comment = page.getByTestId("saved-events-grid").getByLabel("Comments").first();
  await comment.fill("Replaced the cable");
  await comment.blur();
  await expect.poll(() => find(writes, "PUT", "/api/recorded-events/501/comments").length).toBe(1);
  expect(find(writes, "PUT", "/api/recorded-events/501/comments")[0].body).toEqual({ comments: "Replaced the cable" });

  // An administrator can delete — after confirming.
  await page.getByTestId("saved-events-grid").getByRole("button", { name: "Delete" }).first().click();
  await expect(page.getByText(/Delete the "Pump Change" event of Well A/)).toBeVisible();
  expect(find(writes, "DELETE", "/api/recorded-events/501")).toHaveLength(0);
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect.poll(() => find(writes, "DELETE", "/api/recorded-events/501").length).toBe(1);
  await expect(page.getByTestId("saved-events-grid").locator("tbody tr")).toHaveCount(1);
  await shoot(page, "record-events-saved");
});

test("Record Events: an administrator adds an event type", async ({ page }) => {
  const { writes, onWrite } = recorder();
  await mockGateway(page, { onWrite });
  await login(page);
  await selectWell(page, "WELL-A");
  await openView(page, "record-events");
  await expect(page.getByTestId("record-events")).toBeVisible({ timeout: 30000 });
  await page.getByRole("button", { name: "Add New Type" }).click();
  await page.getByRole("textbox", { name: "Event type" }).fill("Acid job");
  await page.getByRole("button", { name: "OK" }).click();
  await expect.poll(() => find(writes, "POST", "/api/recorded-events/types").length).toBe(1);
  expect(find(writes, "POST", "/api/recorded-events/types")[0].body).toEqual({ typeName: "Acid job" });
});

test("Documents: filter by asset, file versions, add, upload, delete", async ({ page }) => {
  const { writes, onWrite } = recorder();
  await mockGateway(page, { onWrite });
  await login(page);
  await openView(page, "documents");
  const grid = page.getByTestId("documents-grid");
  await expect(grid).toBeVisible({ timeout: 30000 });
  await expect(grid).toContainText("Completion report");
  await expect(grid).toContainText("Safety notes");
  await expect(grid).toContainText("Well A"); // AssetsDisplay
  await expect(grid).toContainText("None");

  // Filter Assets: search, pick, chip, remove.
  await page.getByLabel("Filter Assets").fill("zzz");
  await expect(page.getByText("No search results found.")).toBeVisible();
  await page.getByLabel("Filter Assets").fill("well");
  await expect(page.getByTestId("asset-search-results").getByRole("button", { name: "Well Z" })).toBeVisible(); // every asset, as WPF's FindAll()
  await page.getByTestId("asset-search-results").getByRole("button", { name: "Well A" }).click();
  await expect(grid).not.toContainText("Safety notes");
  await expect(grid).toContainText("Completion report");
  await page.getByRole("button", { name: "Remove Well A" }).click();
  await expect(grid).toContainText("Safety notes");

  // File versions: latest and previous, grouped; a PDF opens in a tab.
  await grid.locator('button[title="Settings"]').first().click();
  const versions = page.getByTestId("document-versions");
  await expect(versions).toContainText("File Versions");
  await expect(versions).toContainText("Latest Version");
  await expect(versions).toContainText("Previous Versions");
  await expect(versions).toContainText("completion-v2.pdf");
  await expect(versions).toContainText("1.25");
  await shoot(page, "documents");
  const [popup] = await Promise.all([page.waitForEvent("popup"), versions.getByRole("button", { name: "View file" }).first().click()]);
  await popup.close();
  expect(writes.some((w) => w.method === "GET" && w.path.endsWith("/versions/11111111-1111-1111-1111-111111111112/file?inline=true"))).toBe(true);

  // Generate a New Report: only documents with a Reporting Director generator; view opens the PDF, download saves it.
  const completionRow = grid.getByRole("row").filter({ hasText: "Completion report" });
  await expect(grid.getByRole("button", { name: "Generate and view report for Safety notes" })).toHaveCount(0);
  const [reportPopup] = await Promise.all([page.waitForEvent("popup"), completionRow.getByRole("button", { name: "Generate and view report for Completion report" }).click()]);
  await reportPopup.close();
  const [report] = await Promise.all([page.waitForEvent("download"), completionRow.getByRole("button", { name: "Generate and download report for Completion report" }).click()]);
  expect(report.suggestedFilename()).toBe("Completion summary.pdf");
  expect(find(writes, "POST", "/api/documents/301/report")).toHaveLength(2);

  // Add a document.
  await page.getByTitle("Add new document").click();
  await page.getByLabel("Name", { exact: true }).fill("Pump data sheet");
  await page.getByLabel("Description").fill("Vendor sheet");
  await page.getByLabel("Visibility").selectOption("Public");
  await page.getByTestId("asset-selector").getByText("Well A").click();
  await page.getByRole("button", { name: "Save" }).click();
  await expect.poll(() => find(writes, "POST", "/api/documents").length).toBe(1);
  expect(find(writes, "POST", "/api/documents")[0].body).toEqual({ name: "Pump data sheet", description: "Vendor sheet", visibility: "Public", assetIds: [11] });

  // Upload a new version: pick the file, then describe it.
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), grid.getByRole("button", { name: "Upload file" }).first().click()]);
  await chooser.setFiles({ name: "datasheet.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") });
  await page.getByLabel("Enter description").fill("Rev B");
  await page.getByRole("button", { name: "OK" }).click();
  await expect.poll(() => find(writes, "POST", "/api/documents/301/versions").length).toBe(1);
  const upload = find(writes, "POST", "/api/documents/301/versions")[0].body as { file: boolean; form: string };
  expect(upload.file).toBe(true);
  expect(upload.form).toContain("Rev B");

  // Delete asks first.
  await grid.getByText("Safety notes").click();
  await page.getByTitle("Delete document").click();
  await expect(page.getByText("Are you sure you want to delete document(s)?")).toBeVisible();
  expect(find(writes, "DELETE", "/api/documents/302")).toHaveLength(0);
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect.poll(() => find(writes, "DELETE", "/api/documents/302").length).toBe(1);
});

test("Documents: a 'View Documents' action filters to its asset", async ({ page }) => {
  await mockGateway(page);
  await login(page);
  await page.evaluate(() => {
    history.pushState({}, "", "/app/v/documents?asset=WELL-A");
    dispatchEvent(new PopStateEvent("popstate"));
  });
  const grid = page.getByTestId("documents-grid");
  await expect(grid).toBeVisible({ timeout: 30000 });
  await expect(page.getByRole("button", { name: "Remove Well A" })).toBeVisible();
  await expect(grid).not.toContainText("Safety notes");
});

test("Well Tests: chart, log, add, edit and delete a result", async ({ page }) => {
  const { writes, onWrite } = recorder();
  await mockGateway(page, { onWrite });
  await login(page);
  await selectWell(page, "WELL-A");
  await openView(page, "well-tests");
  const view = page.getByTestId("well-tests-view");
  await expect(view).toBeVisible({ timeout: 30000 });
  await expect(view).toContainText("WELL TEST RESULTS LOG");
  await expect(view).toContainText("(WELL-A)");
  await expect(page.getByTestId("well-test-chart")).toBeVisible();
  await expect(page.getByTestId("well-test-card")).toHaveCount(2);
  await expect(view).toContainText("LATEST TEST RESULT");
  await expect(view).toContainText("Well Test ID:");
  await expect(view).toContainText("625.00"); // Gas-Oil ratio, from the Director's model
  await expect(view).toContainText("scf/bpd");
  await shoot(page, "well-tests");

  // Add: the editor replaces the chart; Save needs a validator.
  await page.getByRole("button", { name: "Add Test Result" }).click();
  const editor = page.getByTestId("well-test-editor");
  await expect(editor).toContainText("Add New Well Test Result");
  await expect(page.getByTestId("well-test-chart")).toHaveCount(0);
  await expect(page.getByTitle("Save Well Test Result")).toBeDisabled();
  await page.getByLabel("Validated By").fill("J. Smith");
  await page.getByLabel("Oil Rate").fill("500");
  await page.getByLabel("Water Rate").fill("120");
  await page.getByLabel("Gas Rate").fill("300000");
  await shoot(page, "well-tests-editor");
  await page.getByTitle("Save Well Test Result").click();
  await expect.poll(() => find(writes, "POST", "/api/well-tests").length).toBe(1);
  expect(find(writes, "POST", "/api/well-tests")[0].body).toMatchObject({ well: "WELL-A", id: null, validatedBy: "J. Smith", oilRate: 500, waterRate: 120, gasRate: 300000 });
  await expect(editor).toHaveCount(0);

  // Edit the latest result.
  await page.getByLabel("Edit Test Result").first().click();
  await expect(page.getByTestId("well-test-editor")).toContainText("Edit Well Test Result (Well Test ID: 71)");
  await expect(page.getByLabel("Oil Rate")).toHaveValue("400");
  await page.getByLabel("Oil Rate").fill("410");
  await page.getByTitle("Save Well Test Result").click();
  await expect.poll(() => find(writes, "POST", "/api/well-tests").length).toBe(2);
  expect(find(writes, "POST", "/api/well-tests")[1].body).toMatchObject({ well: "WELL-A", id: 71, oilRate: 410, validatedBy: "J. Smith" });

  // Cancel leaves everything as it was; delete asks first.
  await page.getByLabel("Edit Test Result").first().click();
  await page.getByTitle("Cancel Add/Edit Well Test Result").click();
  await expect(page.getByTestId("well-test-editor")).toHaveCount(0);
  await page.getByLabel("Delete Test Result").first().click();
  await expect(page.getByText("Are you sure you want to well test result (ID: 71) for WELL-A?")).toBeVisible();
  expect(find(writes, "DELETE", "/api/well-tests/WELL-A/71")).toHaveLength(0);
  await page.getByRole("button", { name: "OK" }).click();
  await expect.poll(() => find(writes, "DELETE", "/api/well-tests/WELL-A/71").length).toBe(1);
});

test("Well Tests: no well selected", async ({ page }) => {
  await mockGateway(page);
  await login(page);
  await openView(page, "well-tests");
  await expect(page.getByText("No well selected.")).toBeVisible({ timeout: 30000 });
});
