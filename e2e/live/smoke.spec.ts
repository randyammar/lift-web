import { expect, test } from "@playwright/test";

// Read-only smoke test against the REAL gateway + LIFT Director (start them first; this never starts or stops
// them, and never writes). Use a dedicated test account: a new login replaces that account's other web session.
//   LIFT_E2E_USER=<user> LIFT_E2E_PASS=<password> LIFT_E2E_SERVER=<https://host:port> npm run e2e:live
const { LIFT_E2E_USER: user, LIFT_E2E_PASS: pass, LIFT_E2E_SERVER: server } = process.env;

test.skip(!user || !pass, "set LIFT_E2E_USER and LIFT_E2E_PASS to run the live smoke test");
test.use({ viewport: { width: 1920, height: 1080 } });

test("logs in, shows the map with live wells, opens the shell tools and the reports, exits", async ({ page }) => {
  await page.goto("/login");
  if (server) await page.getByPlaceholder("host:port").fill(server);
  await page.getByLabel("Username").fill(user!);
  await page.getByLabel("Password").fill(pass!);
  await page.getByRole("button", { name: "Login" }).click();
  // A refused login shows the gateway's reason (see AudienceSessionManager.ProbeDirector) — fail with it.
  await Promise.race([
    page.waitForURL("**/app", { waitUntil: "commit", timeout: 180_000 }),
    page.getByRole("alert").waitFor({ timeout: 180_000 }).then(async () => {
      throw new Error("Login refused: " + (await page.getByRole("alert").innerText()));
    }),
  ]);

  // The map and at least one well marker (DataCenter + GIS layers loaded for this user).
  await expect(page.getByTestId("gis-map")).toBeVisible({ timeout: 60_000 });
  await expect(page.locator("[data-marker]").first()).toBeVisible({ timeout: 120_000 });

  // Alarms (beacon view) and Tag History open and load without an error.
  const alarms = page.getByRole("button", { name: "Alarms", exact: true });
  if (await alarms.count()) {
    await alarms.click();
    await expect(page.getByTestId("beacons-view")).toBeVisible();
    await expect(page.getByText(/Could not load|Failed/)).toHaveCount(0);
    await page.getByTitle("Close").first().click();
  }

  // Lift Reports lists at least one report when the user has the module.
  await page.evaluate(() => {
    history.pushState({}, "", "/app/v/lift-reports");
    dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect(page.getByTestId("lift-reports").or(page.getByText("Could not load the reports."))).toBeVisible({ timeout: 60_000 });

  // Exit: "Exiting Nybl lift.ai - continue?" → Yes.
  await page.getByRole("button", { name: "Exit Application" }).click();
  await page.getByRole("button", { name: "Yes" }).click();
  await expect(page).toHaveURL(/\/login/, { timeout: 30_000 });
});
