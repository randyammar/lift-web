import { expect, test, type Page } from "@playwright/test";
import { login, mockGateway } from "../support/mockGateway";

test.use({ viewport: { width: 1920, height: 1080 } });

type Write = { method: string; path: string; body: unknown };
const recorder = () => {
  const writes: Write[] = [];
  return { writes, onWrite: (method: string, path: string, body: unknown) => void writes.push({ method, path, body }) };
};
const find = (writes: Write[], path: string) => writes.filter((w) => w.path === path);

async function openDiagnostics(page: Page) {
  await page.getByRole("button", { name: "Diagnostics" }).click();
  await expect(page.getByTestId("diagnostics")).toBeVisible();
}

test("diagnostics: system status shows the user, connection, utilisation and the Director connections", async ({ page }) => {
  await mockGateway(page);
  await login(page);
  await openDiagnostics(page);
  await expect(page.getByText("Diagnostics - System Status")).toBeVisible();
  await expect(page.getByTestId("diagnostics").getByText("testuser")).toBeVisible();
  await expect(page.getByText("Streaming")).toBeVisible();
  await expect(page.getByText("12.50")).toBeVisible();
  const grid = page.getByTestId("director-status-grid");
  await expect(grid).toContainText("Nybl Application Director");
  await expect(grid).toContainText("Unable to connect to the remote server");
  await page.screenshot({ path: "test-results/screens/diagnostics-status.png" });
});

test("diagnostics: the password change follows WPF's rules before anything is sent", async ({ page }) => {
  const { writes, onWrite } = recorder();
  await mockGateway(page, { onWrite });
  await login(page);
  await openDiagnostics(page);
  await page.getByRole("button", { name: "Change password" }).click();
  await page.getByLabel("Enter your old password").fill("Oldpass1");
  await page.getByLabel("Enter your new password", { exact: true }).fill("short");
  await page.getByLabel("Enter your new password again").fill("short");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByTestId("password-result")).toContainText("Invalid Password.");
  expect(find(writes, "/api/auth/change-password")).toHaveLength(0);

  await page.getByLabel("Enter your new password", { exact: true }).fill("Newpass12");
  await page.getByLabel("Enter your new password again").fill("Newpass12");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByTestId("password-result")).toHaveText("Password was changed successfully.");
  expect(find(writes, "/api/auth/change-password")[0].body).toEqual({ oldPassword: "Oldpass1", newPassword: "Newpass12" });
});

test("diagnostics: logs newest first, pause and clear", async ({ page }) => {
  await mockGateway(page);
  await login(page);
  await openDiagnostics(page);
  await page.getByRole("tab", { name: "Logs" }).click();
  await expect(page.getByText("Diagnostics - Logs")).toBeVisible();
  const grid = page.getByTestId("logs-grid");
  await expect(grid).toContainText("Unable to connect to Director [35:Nybl Beacon Director::0].");
  const rows = grid.locator("[data-row]");
  await expect(rows.first()).toContainText("WARN");
  await page.getByTitle("Pause Live Update").click();
  await expect(page.getByTitle("Resume Live Update")).toBeVisible();
  await page.getByTitle("Clear All Logs").click();
  await expect(rows).toHaveCount(0);
});

test("diagnostics: data center filters, trends checked tags, shows tag details and loads a status message", async ({ page }) => {
  const { writes, onWrite } = recorder();
  await mockGateway(page, { onWrite });
  await login(page);
  await openDiagnostics(page);
  await page.getByRole("tab", { name: "Data Center" }).click();
  const grid = page.getByTestId("datacenter-grid");
  await expect(grid).toContainText("WELL-A.MotorFrequency");
  await expect(page.getByTestId("datacenter-grid-count")).toHaveText("(Items Count: 2, Selected: 0)");
  await expect(page.getByTestId("datacenter-grid")).toContainText("Data Center Data Points");
  await page.getByLabel("Filter (key, value, unit, IO type, visibility)...").fill("status");
  await expect(grid).not.toContainText("WELL-A.MotorFrequency");
  await page.getByLabel("Filter (key, value, unit, IO type, visibility)...").fill("");
  await expect(grid).toContainText("WELL-A.MotorFrequency");

  // Context menu: Load Calculation Status Message only on its service class.
  await grid.getByText("WELL-A.MotorFrequency", { exact: true }).click({ button: "right" });
  await expect(page.getByRole("menuitem", { name: "View Tag Details" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Load Calculation Status Message" })).toHaveCount(0);
  await page.getByRole("menuitem", { name: "View Tag Details" }).click();
  await expect(page.getByRole("dialog", { name: "Tag Details (WELL-A.MotorFrequency)" })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();

  await grid.getByText("WELL-A.RatesCalculation4StatusMessage", { exact: true }).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Load Calculation Status Message" }).click();
  await expect(grid).toContainText("Rates calculation completed at 10:05");
  expect(find(writes, "/api/diagnostics/status-message")[0].body).toEqual({ tag: "WELL-A.RatesCalculation4StatusMessage" });

  await page.getByLabel("Trend WELL-A.MotorFrequency").check();
  await page.getByRole("button", { name: "Show/Hide Trend" }).click();
  await expect(page.getByTestId("checked-tags-trend")).toBeVisible();
  await page.screenshot({ path: "test-results/screens/diagnostics-datacenter.png" });
});
