import { expect, test, type Page } from "@playwright/test";
import { login, mockGateway } from "../support/mockGateway";

test.use({ viewport: { width: 1920, height: 1080 } });

type Write = { method: string; path: string; body: unknown };
const recorder = () => {
  const writes: Write[] = [];
  return { writes, onWrite: (method: string, path: string, body: unknown) => void writes.push({ method, path, body }) };
};
const posts = (writes: Write[]) => writes.filter((w) => w.method === "POST" && w.path === "/api/setpoints").map((w) => w.body as Record<string, unknown>);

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

async function openPumpControl(page: Page) {
  await selectWell(page, "WELL-A");
  await openView(page, "pump-control");
  await expect(page.getByTestId("pump-control")).toBeVisible();
}

test("pump control: not writable points cannot be switched and nothing is written", async ({ page }) => {
  const { writes, onWrite } = recorder();
  await mockGateway(page, { onWrite });
  await login(page);
  await openPumpControl(page);
  await expect(page.getByText("Send Pump Commands")).toBeVisible();
  for (const slot of ["pumpOn", "pumpOff", "pushStartStop", "pushFrequency"]) await expect(page.getByTestId(`pump-${slot}`)).toBeDisabled();
  await expect(page.getByTestId("pump-frequency")).toBeDisabled();
  expect(posts(writes)).toHaveLength(0);
});

test("pump control: Pump On is confirmed with the panel's write value, pending until read back, then reported", async ({ page }) => {
  const { writes, onWrite } = recorder();
  await mockGateway(page, { onWrite, setpoints: { writable: true } });
  await login(page);
  await openPumpControl(page);
  await expect(page.getByText("Pump controls for Well A | WELL-A")).toBeVisible();
  const pumpOn = page.getByTestId("pump-pumpOn");
  // Live values have arrived (the switch shows the point's state only then).
  await expect(page.getByTestId("pump-remoteClear")).not.toHaveText("");
  await expect(pumpOn).toBeEnabled();
  const wasOn = (await pumpOn.getAttribute("aria-checked")) === "true";
  await pumpOn.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("WELL-A — Pump On");
  await expect(dialog).toContainText(wasOn ? "Off (0)" : "On (writes 32)");
  await page.screenshot({ path: "test-results/screens/pump-control-confirm.png" });

  // Cancel writes nothing.
  await dialog.getByRole("button", { name: "Cancel" }).click();
  expect(posts(writes)).toHaveLength(0);

  await pumpOn.click();
  await page.getByRole("dialog").getByRole("button", { name: "Confirm" }).click();
  await expect.poll(() => posts(writes).length).toBe(1);
  expect(posts(writes)[0]).toEqual({ source: "pump-control", well: "WELL-A", slot: "pumpOn", on: !wasOn });
  await expect(page.getByRole("status").filter({ hasText: "Setpoint was successful!" })).toBeVisible();
});

test("pump control: the frequency is entered in Hz and written ÷ FrequencyMultiplier; Remote Clear writes the text", async ({ page }) => {
  const { writes, onWrite } = recorder();
  await mockGateway(page, { onWrite, setpoints: { writable: true } });
  await login(page);
  await openPumpControl(page);
  await page.getByTestId("pump-frequency").click();
  await page.getByLabel("Frequency value").fill("55");
  await page.getByLabel("Frequency value").press("Enter");
  await expect(page.getByRole("dialog")).toContainText("55 (writes 550)");
  await page.getByRole("dialog").getByRole("button", { name: "Confirm" }).click();
  await expect.poll(() => posts(writes).length).toBe(1);
  expect(posts(writes)[0]).toEqual({ source: "pump-control", well: "WELL-A", slot: "frequency", text: "55" });
  await expect(page.getByRole("status").filter({ hasText: "Setpoint was successful" })).toBeVisible();

  await page.getByTestId("pump-remoteClear").click();
  await page.getByLabel("Remote Clear value").fill("1");
  await page.getByRole("button", { name: "Write Remote Clear" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Confirm" }).click();
  await expect.poll(() => posts(writes).length).toBe(2);
  expect(posts(writes)[1]).toEqual({ source: "pump-control", well: "WELL-A", slot: "remoteClear", text: "1" });
});

test("pump control: a refusal and a read-back mismatch are shown, not hidden", async ({ page }) => {
  await mockGateway(page, { setpoints: { writable: true, status: 403, response: { success: false, message: "You do not have permission to write to WELL-A.WellStop." } } });
  await login(page);
  await openPumpControl(page);
  await page.getByTestId("pump-pumpOff").click();
  await page.getByRole("dialog").getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByRole("alert")).toHaveText("You do not have permission to write to WELL-A.WellStop.");
});

test("pump control: written but read back different", async ({ page }) => {
  await mockGateway(page, {
    setpoints: { writable: true, response: { success: true, confirmed: false, readBack: 0, written: 1, message: "The value read back (0) does not match the value written (1)." } },
  });
  await login(page);
  await openPumpControl(page);
  await page.getByTestId("pump-pushStartStop").click();
  await page.getByRole("dialog").getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByRole("alert")).toHaveText("The value read back (0) does not match the value written (1).");
});

test("CONTROL toggles write through their configuration: ESP prediction and SRP monitoring", async ({ page }) => {
  const { writes, onWrite } = recorder();
  await mockGateway(page, { onWrite, setpoints: { writable: true } });
  await login(page);
  await selectWell(page, "WELL-A");
  await openView(page, "overview-esp-prediction");
  // OPTIMIZE FOR MAX ALLOWABLE PRODUCTION sits in the choke optimization table (choke curve maximised).
  await page.getByTestId("esp-prediction").getByTitle("Maximize").first().click();
  const esp = page.getByTestId("toggle-PumpState");
  await expect(esp).toBeEnabled();
  await esp.click();
  await expect(page.getByRole("dialog")).toContainText("WELL-A — PumpState");
  await page.getByRole("dialog").getByRole("button", { name: "Confirm" }).click();
  await expect.poll(() => posts(writes).length).toBe(1);
  expect(posts(writes)[0]).toMatchObject({ source: "control", well: "WELL-A", control: "Enso.Sole.Lift.Overview.UI.Prediction.EspPredictionView.PumpState" });

  await page.getByTitle("Close").first().click();
  await selectWell(page, "SRP-1");
  await openView(page, "srp-monitoring");
  await expect(page.getByTestId("srp-monitoring")).toBeVisible({ timeout: 30000 });
  await page.getByTestId("toggle-PumpState").click();
  await page.getByRole("dialog").getByRole("button", { name: "Confirm" }).click();
  await expect.poll(() => posts(writes).length).toBe(2);
  expect(posts(writes)[1]).toMatchObject({ source: "control", well: "SRP-1", control: "Enso.Sole.Lift.SRP.Monitoring.UI.MonitoringView.PumpState" });
});
