import { expect, test } from "@playwright/test";
import { login, mockGateway } from "../support/mockGateway";

test.use({ viewport: { width: 1920, height: 1080 } });

const ROLES = [
  "31c37e9b-4a50-49a5-a4de-cdedf676fb29.LiftOverview.ViewMainDashboard",
  "31c37e9b-4a50-49a5-a4de-cdedf676fb29.LiftOverview.ViewExecutiveDashboard",
  "System.AcknowledgeAlarms",
];

test("LIFT executive dashboard: WPF's figures, pilot progress and the alarms viewer", async ({ page }) => {
  const acks: { alarmGuids: string[]; comment: string }[] = [];
  await mockGateway(page, { grantedRoles: ROLES, mappingDefaults: { "Loaded Dashboard Option": "1" }, onAcknowledge: (b) => acks.push(b) });
  await login(page);

  const exec = page.getByTestId("executive-dashboard");
  await expect(exec).toBeVisible({ timeout: 30000 });
  await expect(exec).toContainText("$835,000");
  await expect(exec).toContainText("85%");
  await expect(exec).toContainText("8,500");
  await expect(exec).toContainText("$65,000");
  await expect(exec).toContainText("$33,000");
  await expect(exec).toContainText("PILOT PROGRESS");

  // Month buttons drive the gauge (FEB = 1/6).
  await page.getByRole("button", { name: "Pilot month FEB" }).click();
  await expect(exec).toContainText("17%");

  // Triggered alarms: live list, counts and an acknowledgement with a comment.
  const grid = page.getByTestId("triggered-alarms-grid");
  await expect(grid.locator("tbody tr")).toHaveCount(3);
  await expect(page.getByTestId("alarms-viewer")).toContainText("Very Critical");
  await page.waitForTimeout(1000);
  await page.screenshot({ path: "test-results/screens/executive-dashboard.png" });

  await grid.locator('tr[data-row="6f1c1f0e-0000-4000-8000-000000000002"]').click();
  await page.getByTitle("Acknowledge Selected Alarms").click();
  await page.getByLabel("Comment").fill("Crew dispatched");
  await page.getByRole("button", { name: "OK" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(acks).toEqual([{ alarmGuids: ["6f1c1f0e-0000-4000-8000-000000000002"], comment: "Crew dispatched" }]);

  // Back to the main dashboard.
  await page.getByTitle("Show Main Dashboard").click();
  await expect(page.getByTestId("main-dashboard")).toBeVisible();
});
