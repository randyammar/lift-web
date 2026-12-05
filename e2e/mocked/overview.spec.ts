import { expect, test } from "@playwright/test";
import { login, mockGateway } from "../support/mockGateway";

test.use({ viewport: { width: 1920, height: 1080 } });

test("LIFT main screen: map, overlay, summary and the selected ESP well's panel", async ({ page }) => {
  await mockGateway(page);
  await login(page);
  await expect(page.getByTestId("gis-map")).toBeVisible();
  await expect(page.getByTestId("overlay-view")).toBeVisible();
  await expect(page.getByText("Legend:")).toBeVisible();
  await expect(page.getByTestId("summary-overlay")).toBeVisible();

  // Select a well on the map → its ESP details panel opens on the right.
  await page.locator('[data-marker="WELL-A"]').click();
  await expect(page.getByTestId("esp-panel")).toBeVisible();
  await expect(page.getByTestId("esp-panel").getByText("Production Rates")).toBeVisible();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: "test-results/screens/overview-esp.png" });

  // Search → SRP well
  await page.getByPlaceholder("Enter well name to search...").fill("SRP");
  await page.getByRole("button", { name: "SRP-1 (SRP 1)" }).click();
  await expect(page.getByTestId("srp-panel")).toBeVisible();
  await page.waitForTimeout(1000);
  await page.screenshot({ path: "test-results/screens/overview-srp.png" });
});
