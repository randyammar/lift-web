import { expect, test, type Page } from "@playwright/test";
import { login, mockGateway } from "../support/mockGateway";

test.use({ viewport: { width: 1920, height: 1080 } });

type Write = { method: string; path: string; body: unknown };
const recorder = () => {
  const writes: Write[] = [];
  return { writes, onWrite: (method: string, path: string, body: unknown) => void writes.push({ method, path, body }) };
};

async function openPath(page: Page, path: string) {
  await page.evaluate((p) => {
    history.pushState({}, "", p);
    dispatchEvent(new PopStateEvent("popstate"));
  }, path);
}

const TREND = "Enso.UI.ApplicationBase.Assets.AssetTrendsView.FpiTrend";

test("configurator: an administrator edits a trend's configuration; Save Configuration writes it", async ({ page }) => {
  const { writes, onWrite } = recorder();
  await mockGateway(page, { onWrite, administrator: true });
  await login(page);
  const save = page.getByRole("button", { name: "Save Configuration" });
  await expect(save).toBeDisabled();
  await openPath(page, "/app/v/asset-trends?asset=WELL-A");
  const trend = page.getByTestId("asset-trend-FpiTrend");
  await trend.hover();
  await page.getByRole("button", { name: `Configure ${TREND}` }).click();
  const dialog = page.getByRole("dialog", { name: `Configure ${TREND}` });
  await expect(dialog.getByTestId("property-grid")).toContainText("Appearance");
  await dialog.getByLabel("Title").fill("FPI (edited)");
  await dialog.getByLabel("Time Slice").selectOption("OneWeek");
  await expect(dialog.getByTestId("tags-editor")).toContainText("WELL-A.MotorFrequency");
  await dialog.getByPlaceholder("Search tags to add…").fill("motor");
  await dialog.getByRole("button", { name: /WELL-A\.MotorTemperature/ }).click();
  await expect(dialog.getByTestId("tags-editor")).toContainText("WELL-A.MotorTemperature");
  await page.screenshot({ path: "test-results/screens/configurator.png" });
  await dialog.getByRole("button", { name: "Close configurator" }).click();

  await expect(save).toBeEnabled();
  await save.click();
  await expect.poll(() => writes.filter((w) => w.path === "/api/controls/save").length).toBe(1);
  const body = writes.find((w) => w.path === "/api/controls/save")!.body as { save: Record<string, { title: string; timeSlice: string; tags: { tagName: string }[] }>; delete: string[] };
  expect(body.delete).toEqual([]);
  expect(body.save[TREND]).toMatchObject({ kind: "EnsoTrendConfiguration", title: "FPI (edited)", timeSlice: "OneWeek" });
  expect(body.save[TREND].tags.map((t) => t.tagName)).toEqual(["WELL-A.MotorFrequency", "WELL-A.MotorTemperature"]);
  await expect(save).toBeDisabled();
});

test("configurator: Clear sends a delete; non-administrators get neither the gear nor Save Configuration", async ({ page }) => {
  const { writes, onWrite } = recorder();
  await mockGateway(page, { onWrite, administrator: true });
  await login(page);
  await openPath(page, "/app/v/asset-trends?asset=WELL-A");
  await page.getByTestId("asset-trend-FpiTrend").hover();
  await page.getByRole("button", { name: `Configure ${TREND}` }).click();
  await page.getByTitle("Clear configuration").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Save Configuration" }).click();
  await expect.poll(() => writes.filter((w) => w.path === "/api/controls/save").length).toBe(1);
  expect((writes.find((w) => w.path === "/api/controls/save")!.body as { delete: string[] }).delete).toEqual([TREND]);
});

test("configurator: hidden for non-administrators", async ({ page }) => {
  await mockGateway(page);
  await login(page);
  await expect(page.getByRole("button", { name: "Save Configuration" })).toHaveCount(0);
  await openPath(page, "/app/v/asset-trends?asset=WELL-A");
  await page.getByTestId("asset-trend-FpiTrend").hover();
  await expect(page.getByRole("button", { name: `Configure ${TREND}` })).toHaveCount(0);
});
