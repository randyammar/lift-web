import { expect, test, type Page } from "@playwright/test";
import { login, mockGateway } from "../support/mockGateway";

test.use({ viewport: { width: 1920, height: 1080 } });

const MAIN = "31c37e9b-4a50-49a5-a4de-cdedf676fb29.LiftOverview.ViewMainDashboard";
const EXECUTIVE = "31c37e9b-4a50-49a5-a4de-cdedf676fb29.LiftOverview.ViewExecutiveDashboard";

const frameClose = (page: Page) => page.getByRole("button", { name: "Close", exact: true });

// Views that put their own buttons in the frame header (menu items) must still close with the frame's Close.
for (const [icon, key] of [
  ["Plot Collections", "plot-collections"],
  ["Diagnostics", "diagnostics"],
] as const) {
  test(`the frame's Close button closes ${key}`, async ({ page }) => {
    await mockGateway(page);
    await login(page);
    await page.getByRole("button", { name: icon, exact: true }).click();
    const frame = page.locator(`[data-view="${key}"]`);
    await expect(frame).toBeVisible();
    await page.waitForTimeout(1000);
    await frameClose(page).click();
    await expect(frame).toHaveCount(0);
    await expect(page).toHaveURL(/\/app$/);
  });
}

test("the Operators Summary opened at start-up closes back to the map", async ({ page }) => {
  await mockGateway(page, { grantedRoles: [MAIN, EXECUTIVE], mappingDefaults: { "Loaded Dashboard Option": "3" } });
  await login(page);
  const frame = page.locator('[data-view="overview-valiant-operators"]');
  await expect(frame).toBeVisible({ timeout: 30000 });
  await page.waitForTimeout(1000);
  await frameClose(page).click();
  await expect(frame).toHaveCount(0);
  await expect(page.getByTestId("valiant-dashboard")).toHaveCount(0);
});
