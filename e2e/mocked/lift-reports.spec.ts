import { expect, test, type Page } from "@playwright/test";
import { login, mockGateway } from "../support/mockGateway";

test.use({ viewport: { width: 1920, height: 1080 } });

type Write = { method: string; path: string; body: unknown };
const recorder = () => {
  const writes: Write[] = [];
  return { writes, onWrite: (method: string, path: string, body: unknown) => void writes.push({ method, path, body }) };
};
const find = (writes: Write[], path: string) => writes.filter((w) => w.path === path);

/** In-app navigation (keeps the session, which lives in memory). */
async function openPath(page: Page, path: string) {
  await page.evaluate((p) => {
    history.pushState({}, "", p);
    dispatchEvent(new PopStateEvent("popstate"));
  }, path);
}

async function shoot(page: Page, name: string) {
  await page.waitForTimeout(300);
  await page.screenshot({ path: `test-results/screens/${name}.png` });
}

async function pickReport(page: Page, name: string) {
  const box = page.getByRole("combobox", { name: "Select Report" });
  await box.click();
  await box.fill(name.slice(0, 8));
  await page.getByRole("listbox").getByRole("option", { name }).click();
}

test("reports list: Lift Reports first; VFM tab lists the VFM reports; a tab with no reports is disabled", async ({ page }) => {
  await mockGateway(page, { liftReports: { lists: { lift: [{ key: "AnalyticsReport", name: "Analytics Report" }], vfm: [] } } });
  await login(page);
  await openPath(page, "/app/v/lift-reports");
  await expect(page.getByTestId("lift-reports")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Lift Reports" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tab", { name: "VFM Reports" })).toBeDisabled();
  await page.getByRole("combobox", { name: "Select Report" }).click();
  await expect(page.getByRole("listbox").getByRole("option")).toHaveText(["Analytics Report"]);
});

test("analytics: add wells by name, Apply moves every chart to the slice, PDF export sends one chart per well", async ({ page }) => {
  const { writes, onWrite } = recorder();
  await mockGateway(page, { onWrite });
  await login(page);
  await openPath(page, "/app/v/lift-reports");
  await pickReport(page, "Analytics Report");
  await expect(page.getByTestId("analytics-report")).toBeVisible();

  await page.getByRole("combobox", { name: "Select Wells" }).fill("WELL");
  await page.getByRole("option", { name: "WELL-A" }).click();
  await page.getByRole("option", { name: "WELL-B" }).click();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByTestId("selected-wells")).toContainText("Well A");
  await expect(page.getByTestId("selected-wells")).toContainText("Well B");
  await expect(page.locator("[data-analytics-chart]")).toHaveCount(2);
  // Picked wells are cleared after Add (AddWellsCommandExecute).
  await expect(page.getByTestId("picked-well")).toHaveCount(0);

  // "Custom" enables the pickers; Apply re-slices every chart.
  await expect(page.getByLabel("From")).toBeDisabled();
  await page.getByLabel("Time slice").selectOption("Custom");
  await expect(page.getByLabel("From")).toBeEnabled();
  await page.getByRole("button", { name: "Apply" }).click();
  await shoot(page, "lift-reports-analytics");

  // Not appending replaces the charts.
  await page.getByLabel("Append to report").uncheck();
  await page.getByRole("combobox", { name: "Select Wells" }).fill("B");
  await page.getByRole("option", { name: "WELL-B" }).click();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.locator("[data-analytics-chart]")).toHaveCount(1);

  await page.getByTitle("Export charts as PDF").click();
  await expect.poll(() => find(writes, "/api/lift-reports/analytics/pdf").length).toBe(1);
  const body = find(writes, "/api/lift-reports/analytics/pdf")[0].body as { charts: { title: string; image: string }[] };
  expect(body.charts.map((c) => c.title)).toEqual(["Well B"]);
  expect(body.charts[0].image).toMatch(/^data:image\/png;base64,/);
  await expect(page.getByTestId("report-pdf")).toBeVisible();
  await expect(page.getByTitle("Lift Analytics Report.pdf")).toBeVisible();
});

test("optimization: opened for a well (payload) shows its proposal with the WPF formats and collapsed columns", async ({ page }) => {
  await mockGateway(page);
  await login(page);
  await openPath(page, "/app/v/lift-reports?ReportName=Optimization%20Report&WellName=WELL-A");
  const proposal = page.getByTestId("proposal-WELL-A");
  await expect(proposal).toBeVisible();
  await expect(page.getByText("n.Lift Optimization Proposal")).toBeVisible();
  await expect(proposal).toContainText("Well A");
  await expect(proposal).toContainText("9/28/2026 6:30:00 AM");
  // '{}{0:#,##0}', '0.00', '0.###', '#,##0.0'
  await expect(proposal).toContainText("2,450");
  await expect(proposal).toContainText("52.35");
  await expect(proposal).toContainText("0.123");
  await expect(proposal).toContainText("1.2");
  await expect(proposal).toContainText("Reach Pump Intake Pressure ≈ 561 psi.");
  await expect(proposal).toContainText("Reach operating frequency of 58 Hz.");
  await expect(proposal).toContainText("CHOKE OPTIMIZATION PUMP CURVE");
  await expect(proposal).toContainText("VFD OPTIMIZATION PUMP CURVE");
  await expect(proposal.getByRole("checkbox").first()).toBeChecked(); // Increase Production
  await shoot(page, "lift-reports-optimization");
});

test("optimization: a well without choke / VFD opportunity hides the action plan, both optimized columns and both curves", async ({ page }) => {
  await mockGateway(page);
  await login(page);
  await openPath(page, "/app/v/lift-reports?ReportName=Optimization%20Report&WellName=WELL-B");
  const proposal = page.getByTestId("proposal-WELL-B");
  await expect(proposal).toContainText("1/1/0001 12:00:00 AM");
  await expect(proposal).not.toContainText("Action Plan");
  await expect(proposal).not.toContainText("Choke Optimized");
  await expect(proposal).not.toContainText("VFD Optimized");
  await expect(proposal).not.toContainText("PUMP CURVE");
  await expect(proposal).toContainText("Increased Runlife");
});

test("optimization: Generate needs a well or an area; area wells are proposed; Export writes one PDF per well", async ({ page }) => {
  const { writes, onWrite } = recorder();
  await mockGateway(page, { onWrite });
  await login(page);
  await openPath(page, "/app/v/lift-reports");
  await pickReport(page, "Optimization Report");
  await expect(page.getByRole("button", { name: "Generate" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Export" })).toBeDisabled();
  await expect(page.getByLabel("Logo", { exact: true })).toHaveValue("default-logo.png");

  await page.getByLabel("Select Area/Region:").selectOption({ label: "Field 1" });
  await page.getByRole("button", { name: "Generate" }).click();
  await expect(page.getByTestId("proposal-WELL-A")).toBeVisible();
  await expect(page.getByTestId("proposal-WELL-B")).toBeVisible();
  // The proposal's free boxes go into the export (WPF captures the on-screen view).
  const wellA = page.getByTestId("proposal-WELL-A");
  await wellA.getByRole("checkbox", { name: "Reduce Production (Specify reasons):" }).check();
  await wellA.getByRole("textbox", { name: "Reduce Production (Specify reasons):" }).fill("Sand production");
  await wellA.getByLabel("Proposer:").fill("J. Smith");

  await page.getByRole("button", { name: "Export" }).click();
  await expect.poll(() => find(writes, "/api/lift-reports/optimization/export").length).toBe(1);
  const body = find(writes, "/api/lift-reports/optimization/export")[0].body as { wells: string[]; logo: string | null; proposalDate: string };
  expect(body.wells).toEqual(["WELL-A", "WELL-B"]);
  expect(body.logo).toBeNull();
  expect((body as unknown as { inputs: Record<string, unknown> }).inputs).toEqual({
    "WELL-A": { checks: [true, false, false], texts: ["Sand production", "", ""], approvals: ["J. Smith", "", ""] },
    "WELL-B": { checks: [false, false, false], texts: ["", "", ""], approvals: ["", "", ""] },
  });
  // Two wells: one PDF each, tabbed, plus Save all (.zip).
  await expect(page.getByTestId("report-pdf")).toBeVisible();
  await expect(page.getByRole("tab", { name: "WELL-A.pdf" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "WELL-B.pdf" })).toBeVisible();
  await expect(page.getByTitle("Save all (.zip)")).toBeVisible();
});

test("optimization: a logo the gateway refuses shows its message", async ({ page }) => {
  await mockGateway(page, { liftReports: { jobError: "The selected logo exceeds the maximum allowed hieght of 200 pixels." } });
  await login(page);
  await openPath(page, "/app/v/lift-reports?ReportName=Optimization%20Report&WellName=WELL-A");
  await page.getByTestId("logo-file").setInputFiles({ name: "big.png", mimeType: "image/png", buffer: Buffer.from("89504e47", "hex") });
  await expect(page.getByLabel("Logo", { exact: true })).toHaveValue("big.png");
  await page.getByRole("button", { name: "Export" }).click();
  await expect(page.getByText("The selected logo exceeds the maximum allowed hieght of 200 pixels.")).toBeVisible();
});

test("VFM settings accuracy: checked wells only, then the workbooks download and the summary is shown", async ({ page }) => {
  const { writes, onWrite } = recorder();
  await mockGateway(page, { onWrite });
  await login(page);
  await openPath(page, "/app/v/lift-reports");
  await page.getByRole("tab", { name: "VFM Reports" }).click();
  await pickReport(page, "VFM - Settings Accuracy Report");
  const generate = page.getByRole("button", { name: "Generate Report" });
  await expect(generate).toBeDisabled();
  await page.getByTestId("vfm-wells").getByLabel("WELL-A").check();
  await page.getByTestId("vfm-wells").getByLabel("WELL-B").check();
  await expect(page.getByLabel("Select All")).toBeChecked();
  await shoot(page, "lift-reports-vfm-settings");

  const download = page.waitForEvent("download");
  await generate.click();
  expect((await download).suggestedFilename()).toBe("Settings Accuracy.zip");
  const body = find(writes, "/api/lift-reports/vfm/settings")[0].body as { wells: string[]; from: string; to: string };
  expect(body.wells).toEqual(["WELL-A", "WELL-B"]);
  // InitializeTimestamps: the last seven days.
  expect(Math.round((Date.parse(body.to) - Date.parse(body.from)) / 86400000)).toBe(7);
  await expect(page.getByText(/Saved for wells:\s*WELL-A, WELL-B/)).toBeVisible();
  await expect(page.getByText("Downloaded: Settings Accuracy.zip")).toBeVisible();
});

test("VFM consolidated: every well, the coefficients toggle, one workbook", async ({ page }) => {
  const { writes, onWrite } = recorder();
  await mockGateway(page, { onWrite });
  await login(page);
  await openPath(page, "/app/v/lift-reports");
  await page.getByRole("tab", { name: "VFM Reports" }).click();
  await pickReport(page, "VFM - Consolidated Accuracy Report");
  await expect(page.getByLabel("VFM Outputs")).toBeDisabled();
  await expect(page.getByLabel("VFM Outputs")).toBeChecked();
  await page.getByLabel("VFM coefficients").check();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Generate Report" }).click();
  expect((await download).suggestedFilename()).toBe("VFM_Consolidated_Accuracy.xlsx");
  expect(find(writes, "/api/lift-reports/vfm/consolidated")[0].body).toMatchObject({ wells: [], coefficients: true });
  await expect(page.getByText(/Consolidated report created with 2 wells/)).toBeVisible();
});

test("VFM: an out-of-date client build on the server is reported, not hidden", async ({ page }) => {
  const message = "The LIFT client build on this server has no Nybl.Module.Lift.Reports.UI.VFM.OutputReport.OutputReportViewModel. Rebuild the client solution, then the gateway.";
  await mockGateway(page, { liftReports: { status: 503, jobError: message } });
  await login(page);
  await openPath(page, "/app/v/lift-reports");
  await page.getByRole("tab", { name: "VFM Reports" }).click();
  await pickReport(page, "VFM - Output Accuracy Report");
  await page.getByLabel("Select All").check();
  await page.getByRole("button", { name: "Generate Report" }).click();
  await expect(page.getByText(message)).toBeVisible();
});
