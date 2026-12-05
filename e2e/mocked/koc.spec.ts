import { expect, test } from "@playwright/test";
import { login, mockGateway } from "../support/mockGateway";

test.use({ viewport: { width: 1920, height: 1080 } });

const MAIN = "31c37e9b-4a50-49a5-a4de-cdedf676fb29.LiftOverview.ViewMainDashboard";

test("LIFT KOC dashboard: well grid, add column and a confirmed remarks write", async ({ page }) => {
  const writes: { well: string; value: string }[] = [];
  await mockGateway(page, { grantedRoles: [MAIN], mappingDefaults: { "Loaded Dashboard Option": "2" }, onRemarks: (b) => writes.push(b) });
  await login(page);

  const koc = page.getByTestId("koc-dashboard");
  await expect(koc).toBeVisible({ timeout: 30000 });
  const grid = page.getByTestId("koc-grid");
  // The root region lists every ESP and SRP well.
  await expect(grid.locator("tbody tr")).toHaveCount(3);
  await expect(grid.getByRole("columnheader", { name: /TimeStamp/ })).toBeVisible();
  await expect(grid.getByRole("columnheader", { name: /Remarks/ })).toBeVisible();
  await expect(page.getByTestId("koc-up")).toContainText("well");

  // Add Column from the asset type properties.
  await page.getByRole("combobox", { name: "Select Data Point" }).fill("Current");
  await page.getByRole("option", { name: "MotorCurrent" }).click();
  await page.getByTitle("Add Column").click();
  await expect(grid.getByRole("columnheader", { name: /MotorCurrent/ })).toBeVisible();
  await page.waitForTimeout(1000);
  await page.screenshot({ path: "test-results/screens/koc-dashboard.png" });

  // Edit a remark → confirmation → gateway write.
  const row = grid.locator('tr[data-row="WELL-B"]');
  await row.getByTitle("Double-click to edit").dblclick();
  await page.getByLabel("Remarks").fill("Rod pump inspected");
  await page.getByLabel("Remarks").press("Enter");
  await expect(page.getByRole("dialog")).toContainText("Rod pump inspected");
  await page.screenshot({ path: "test-results/screens/koc-confirm.png" });
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(writes).toEqual([{ well: "WELL-B", value: "Rod pump inspected" }]);
  await expect(row).toContainText("Rod pump inspected");
});
