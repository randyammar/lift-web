import { expect, test } from "@playwright/test";
import { login, mockGateway } from "../support/mockGateway";

test.use({ viewport: { width: 1920, height: 1080 } });

const MAIN = "31c37e9b-4a50-49a5-a4de-cdedf676fb29.LiftOverview.ViewMainDashboard";

test("LIFT main dashboard: area statistics, well status grid and the summary preview", async ({ page }) => {
  await mockGateway(page, { grantedRoles: [MAIN] });
  await login(page);

  const dash = page.getByTestId("main-dashboard");
  await expect(dash).toBeVisible({ timeout: 30000 });
  await expect(dash.getByText("FPI OVER TIME", { exact: true })).toBeVisible();
  await expect(dash.getByText("REMAINING RUNLIFE", { exact: true })).toBeVisible();
  await expect(dash.getByText("DATA INTEGRITY", { exact: true })).toBeVisible();
  await expect(dash.getByText("PRODUCTION OPPORTUNITY", { exact: true })).toBeVisible();
  await expect(dash.getByText("TOTAL # OF FPI ALARMS", { exact: true })).toBeVisible();
  await expect(dash.getByText(/Displaying Region STATISTICS for/)).toBeVisible();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: "test-results/screens/dashboard-region.png" });

  // Switch to the field: its three wells fill the status grid.
  await dash.getByRole("combobox", { name: "Area" }).click();
  await page.getByRole("option", { name: "Field Alpha" }).click();
  const grid = page.getByTestId("dashboard-well-grid");
  await expect(grid.locator("tbody tr")).toHaveCount(3);
  await page.waitForTimeout(1000);
  await page.screenshot({ path: "test-results/screens/dashboard-field.png" });

  // Status list button → Monitoring & Optimization summary preview over the dashboard.
  await dash.getByTitle("View Well Summary").last().click();
  await expect(page.getByTestId("monitoring-summary")).toBeVisible();
  await expect(page.getByTestId("monitoring-summary-grid").locator("tbody tr")).toHaveCount(3);
  await page.waitForTimeout(1000);
  await page.screenshot({ path: "test-results/screens/dashboard-summary.png" });
  await page.getByTitle("Close Summary Preview").click();
  await expect(page.getByTestId("monitoring-summary")).toHaveCount(0);

  // Back to the map.
  // The corner button is named by aria-label (its tooltip is not a title attribute).
  await page.getByRole("button", { name: "Show Map View" }).click();
  await expect(page.getByTestId("main-dashboard")).toHaveCount(0);
});
