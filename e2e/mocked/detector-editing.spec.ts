import { expect, test, type Page } from "@playwright/test";
import { login, mockGateway } from "../support/mockGateway";

test.use({ viewport: { width: 1920, height: 1080 } });

type Write = { method: string; path: string; body: unknown };
const recorder = () => {
  const writes: Write[] = [];
  return { writes, onWrite: (method: string, path: string, body: unknown) => void writes.push({ method, path, body }) };
};
const find = (writes: Write[], path: string) => writes.filter((w) => w.path === path);

async function openDetectors(page: Page) {
  await page.evaluate(() => {
    history.pushState({}, "", "/app/v/beacons");
    dispatchEvent(new PopStateEvent("popstate"));
  });
  await page.getByRole("tab", { name: "Detectors" }).click();
  await expect(page.getByTestId("beacon-detectors-grid")).toContainText("High Motor Temp");
  await page.getByTestId("beacon-detectors-grid").locator('button[title="Settings"]').first().click();
  const editor = page.getByTestId("detector-settings");
  await expect(editor.getByLabel("Detector Name")).toHaveValue("High Motor Temp");
  return editor;
}

test("detector settings (row details): read only until Edit; Edit needs the role", async ({ page }) => {
  await mockGateway(page);
  await login(page);
  const editor = await openDetectors(page);
  await expect(editor.getByLabel("Detector Name")).toBeDisabled();
  await expect(editor.getByLabel("Upper Limit")).toHaveValue("120");
  await expect(editor.getByLabel("Lower Limit")).toHaveCount(0);
  await expect(editor.getByTestId("detector-added-points")).toContainText("WELL-B.MotorTemperature");
  await editor.getByTitle("Edit").click();
  await expect(page.getByText("You don't have the permission to edit detector settings")).toBeVisible();
});

test("detector settings: edit the limit and the watch list, then save after confirming", async ({ page }) => {
  const { writes, onWrite } = recorder();
  await mockGateway(page, { onWrite, grantedRoles: ["System.EditAlarmDetectorSettings"] });
  await login(page);
  const editor = await openDetectors(page);
  await editor.getByTitle("Edit").click();
  await editor.getByLabel("Upper Limit").fill("130");
  await editor.getByTestId("detector-added-points").getByText("WELL-B.MotorTemperature").click();
  await editor.getByTitle("Remove Data Point(s) from detector watch list").click();
  await editor.getByTestId("detector-available-points").getByText("WELL-A.IntakePressure").click();
  await editor.getByTitle("Add Data Point(s) to detector watch list").click();
  await expect(editor.getByTestId("detector-added-points")).toContainText("WELL-A.IntakePressure");
  await page.screenshot({ path: "test-results/screens/detector-settings.png" });
  await editor.getByTitle("Save").click();
  await expect(page.getByText("Are you sure you want to save the chnages?")).toBeVisible();
  await page.getByRole("button", { name: "OK" }).click();
  await expect.poll(() => find(writes, "/api/beacons/detectors/g1").length).toBe(1);
  expect(find(writes, "/api/beacons/detectors/g1")[0]).toMatchObject({
    method: "PUT",
    body: { name: "High Motor Temp", upperLimit: 130, add: ["WELL-A.IntakePressure"], remove: ["WELL-B.MotorTemperature"] },
  });
  await expect(editor.getByLabel("Detector Name")).toBeDisabled();
});

test("detector settings: Cancel asks only when something changed", async ({ page }) => {
  await mockGateway(page, { grantedRoles: ["System.EditAlarmDetectorSettings"] });
  await login(page);
  const editor = await openDetectors(page);
  await editor.getByTitle("Edit").click();
  await editor.getByTitle("Cancel").click();
  await expect(editor.getByLabel("Detector Name")).toBeDisabled();
  await editor.getByTitle("Edit").click();
  await editor.getByLabel("Detector Name").fill("Renamed");
  await editor.getByTitle("Cancel").click();
  await expect(page.getByText("Are you sure you want to cancel the editing?").last()).toBeVisible();
  await page.getByRole("button", { name: "OK" }).click();
  await expect(editor.getByLabel("Detector Name")).toHaveValue("High Motor Temp");
});

test("Alarms viewer: a triggered alarm's detector edits inline", async ({ page }) => {
  const { writes, onWrite } = recorder();
  await mockGateway(page, {
    onWrite,
    grantedRoles: ["31c37e9b-4a50-49a5-a4de-cdedf676fb29.LiftOverview.ViewExecutiveDashboard", "System.EditAlarmDetectorSettings"],
    mappingDefaults: { "Loaded Dashboard Option": "1" },
  });
  await login(page);
  const grid = page.getByTestId("triggered-alarms-grid");
  await expect(grid.locator("tbody tr").first()).toBeVisible({ timeout: 30000 });
  await grid.locator('button[title="Settings"]').first().click();
  const editor = page.getByTestId("inline-detector-editor");
  await expect(editor.getByLabel("Detector Type")).toHaveValue("High Limit Detector");
  await expect(editor.getByLabel("Alarm Message")).toHaveValue("");
  await editor.getByTitle("Edit").click();
  await editor.getByLabel("Time Before Re-Trigger A New Alarm (s)").fill("60");
  await editor.getByTitle("Save").click();
  await page.getByRole("button", { name: "OK" }).click();
  await expect.poll(() => find(writes, "/api/alarms/detector-settings").length).toBe(1);
  expect(find(writes, "/api/alarms/detector-settings")[0].body).toMatchObject({ name: "Motor Temp High", timeBeforeReTrigger: 60, isEnabled: true, severity: 4 });
});
