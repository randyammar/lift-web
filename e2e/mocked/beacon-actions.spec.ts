import { expect, test, type Page } from "@playwright/test";
import { login, mockGateway } from "../support/mockGateway";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const p6 = JSON.parse(readFileSync(fileURLToPath(new URL("../../tests/fixtures/lift-p6.json", import.meta.url)), "utf8"));

test.use({ viewport: { width: 1920, height: 1080 } });

type Write = { method: string; path: string; body: unknown };
const recorder = () => {
  const writes: Write[] = [];
  return { writes, onWrite: (method: string, path: string, body: unknown) => void writes.push({ method, path, body }) };
};
const find = (writes: Write[], path: string) => writes.filter((w) => w.path === path);

async function openBeacons(page: Page) {
  await page.evaluate(() => {
    history.pushState({}, "", "/app/v/beacons");
    dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect(page.getByTestId("beacons-grid")).toContainText("Motor temperature high");
}

async function shoot(page: Page, name: string) {
  await page.waitForFunction(() => [...document.images].every((i) => i.complete));
  await page.waitForTimeout(300);
  await page.screenshot({ path: `test-results/screens/${name}.png` });
}

const row = (page: Page, text: string) => page.getByTestId("beacons-grid").getByRole("row").filter({ hasText: text }).first();

test("beacon event actions: a trend window a month either side, and the FPI feedback form in the expander", async ({ page }) => {
  const { writes, onWrite } = recorder();
  await mockGateway(page, { onWrite, grantedRoles: ["System.AcknowledgeAlarms"] });
  await login(page);
  await openBeacons(page);
  const r = row(page, "Motor temperature high");
  await r.hover();
  await expect(r.getByRole("button", { name: "Show Trend" })).toBeVisible();
  await expect(row(page, "Vibration notice").getByRole("button", { name: "Show Trend" })).toHaveCount(0);

  // ShowEnsoTrendAction: WELL-A.MotorTemperature, WELL-A.IntakePressure over the beacon ± 1 month.
  await r.getByRole("button", { name: "Show Trend" }).click();
  await expect(page.getByText("Trend for WELL-A over 9/9/2026 9:15 AM - 11/9/2026 9:15 AM")).toBeVisible();
  await page.getByRole("dialog", { name: /^Trend for WELL-A/ }).getByTitle("Close").click();

  // The feedback action opens its view in the expander; Submit sends the beacon and the answers.
  await expect(page.getByTestId("event-action-expander")).not.toContainText("Alarm Feedback");
  await r.hover();
  await r.getByRole("button", { name: "Alarm Feedback" }).click();
  const feedback = page.getByTestId("feedback-view");
  await expect(feedback).toContainText("WELL-A.MotorTemperature");
  await feedback.getByRole("checkbox").check();
  await feedback.getByLabel("Please enter comments, if any").fill("pump tripped");
  await feedback.getByRole("button", { name: "Submit" }).click();
  await expect.poll(() => find(writes, "/api/beacons/feedback").length).toBe(1);
  expect(find(writes, "/api/beacons/feedback")[0].body).toMatchObject({ beaconId: 1, tagName: "WELL-A.MotorTemperature", wasActualFailure: true, comment: "pump tripped" });
  await shoot(page, "beacons-event-actions");

  // Collapsing shows the expander's default text next time.
  await page.getByTitle("Collapse").click();
  await page.getByTitle("Expand").click();
  await expect(page.getByTestId("event-action-expander")).toContainText("Alarm Feedback");
});

test("beacon event actions: Well Diagnostics — archived values, recommendations, Summarise", async ({ page }) => {
  const { writes, onWrite } = recorder();
  await mockGateway(page, { onWrite, administrator: true });
  await login(page);
  await openBeacons(page);
  const r = row(page, "Motor temperature high");
  await r.hover();
  await r.getByRole("button", { name: "Open Well Diagnostics" }).click();
  await expect(page.getByText("Diagnostics for WELL-A - Well-A")).toBeVisible();
  const view = page.getByTestId("well-diagnostics");
  await expect(view.getByLabel("Select Time Slice")).toHaveValue("Custom");
  const grid = view.getByTestId("well-diagnostics-grid");
  await expect(grid.getByRole("row").nth(1)).toBeVisible();
  await expect(grid).toContainText("TubingLeakConfidence");

  // The column's "Show optimization actions": the Tubing Leak recommendations; a column without one says so.
  await view.getByRole("button", { name: "Show optimization actions for WELL-A TubingLeakConfidence" }).click();
  const dialog = page.getByRole("dialog", { name: "Recommendations" });
  await expect(dialog).toContainText("Tubing Leak");
  await expect(dialog).toContainText("ACTION 1 — Surface Shut-In Communication Test");
  await expect(dialog).toContainText("Use your judgement based on your specific field knowledge");
  await shoot(page, "well-diagnostics-recommendations");
  await dialog.getByRole("button", { name: "Close" }).click();
  await view.getByRole("button", { name: "Show optimization actions for WELL-A FPIndicator" }).click();
  await expect(page.getByText("'FPIndicator' does not have Recommendation.")).toBeVisible();
  await page.getByRole("button", { name: "OK" }).click();

  // Summarise: the events go to the LLM through the gateway, the reply is shown.
  await view.getByRole("button", { name: "Summarise" }).click();
  await expect(page.getByTestId("analysis-window")).toContainText("Assistant: The well shows recurring FPI alerts.");
  const prompt = (find(writes, "/api/well-diagnostics/summarise")[0].body as { prompt: string }).prompt;
  expect(prompt).toContain("Imagine a model that spits out a natural language interpretation");
  expect(prompt).toContain("Well: Well-A\r\nTimestamp: ");
  await shoot(page, "well-diagnostics-summarise");
});

test("Alarms: with a grid filter the list holds and new alarms show as 'New Alarms Received!'", async ({ page }) => {
  await mockGateway(page);
  await login(page);
  await openBeacons(page);
  // A column filter (TagName: everything but WELL-B's beacon).
  await page.getByTestId("beacons-grid").getByRole("columnheader").filter({ hasText: "TagName" }).getByTitle("Show column filter").click();
  await page.getByRole("checkbox", { name: "WELL-B.IntakePressure" }).uncheck();
  await page.getByRole("button", { name: "Filter", exact: true }).click();
  await expect(page.getByTestId("beacons-grid")).not.toContainText("WELL-B.IntakePressure");

  const extra = { ...p6.beacons.beacons[1], id: 50, transactionId: "t50", tagName: "WELL-C.MotorTemperature", asset: "WELL-C", message: "New one", timestamp: "2026-10-09T10:00:00", eventActions: null };
  await page.route("http://localhost:5090/api/beacons/current", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" },
      body: JSON.stringify({ ...p6.beacons, beacons: [extra, ...p6.beacons.beacons] }),
    }),
  );
  const banner = page.getByTitle("Load New Alarms");
  await expect(banner).toHaveText("1 New Alarms Received!", { timeout: 10_000 });
  await expect(page.getByTestId("beacons-grid")).not.toContainText("New one");
  await banner.click();
  await expect(page.getByTestId("beacons-grid")).toContainText("New one");
  await expect(banner).toHaveCount(0);
});

test("History rows acknowledge through the search they came from", async ({ page }) => {
  const { writes, onWrite } = recorder();
  await mockGateway(page, { onWrite, grantedRoles: ["System.AcknowledgeAlarms"] });
  await login(page);
  await openBeacons(page);
  await page.getByRole("tab", { name: "History" }).click();
  await page.getByTitle("Find").click();
  const grid = page.getByTestId("beacon-history-grid");
  // The acknowledged first row does nothing (AcknowledgeAlarmCommandExecute returns); the second one prompts.
  const second = grid.getByRole("row").filter({ hasText: "Intake pressure low" });
  await second.hover();
  await second.getByTitle("Acknowledge").click();
  await page.getByRole("textbox").last().fill("old one");
  await page.getByRole("button", { name: "OK" }).click();
  await expect.poll(() => find(writes, "/api/beacons/acknowledge").length).toBe(1);
  const body = find(writes, "/api/beacons/acknowledge")[0].body as { ids: number[]; comment: string; history: { pageIndex: number; levels: number[] } };
  expect(body.comment).toBe("old one");
  expect(body.history).toMatchObject({ pageIndex: 1, levels: [0, 1, 2, 3, 4] });
});
