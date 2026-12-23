import { test, expect } from "@playwright/test";

test.use({ baseURL: process.env.PH_TEST_URL });

const sample = (id: string, name: string) => ({
  id,
  at: 1750000000,
  plan: { name, scope: "Pilot", steps: ["online"], critical: true },
  results: [],
  status: "Queued",
});

test.beforeEach(async ({ page }) => {
  await page.route("**/api/state?*", async (route) => {
    const response = await route.fetch();
    if (response.status() === 204) return route.fulfill({ response });
    const state = await response.json();
    state.runs = Array.from({ length: 50 }, (_, i) =>
      sample("recent-" + i, "Unrelated run " + i),
    );
    await route.fulfill({ response, json: state });
  });
});

test("an incident can open the exact report outside the 50 recent runs", async ({
  page,
}) => {
  await page.route("**/api/runs/linked", (route) =>
    route.fulfill({ json: sample("linked", "Historical dispatch") }),
  );
  await page.goto("/#Workflows/linked");
  await expect(
    page.getByRole("heading", { name: "Historical dispatch" }),
  ).toBeVisible({ timeout: 3000 });
  await expect(page.getByRole("heading", { name: /^Unrelated/ })).toHaveCount(
    0,
  );
});

test("missing incident evidence never substitutes a recent report", async ({
  page,
}) => {
  await page.route("**/api/runs/lost", (route) =>
    route.fulfill({
      status: 404,
      json: { detail: "Readiness evidence unavailable" },
    }),
  );
  await page.goto("/#Workflows/lost");
  await expect(
    page.getByRole("heading", { name: "Run history" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: /^Unrelated/ })).toHaveCount(
    0,
    { timeout: 1500 },
  );
  await expect(
    page.getByText("Readiness evidence unavailable", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: /^Unrelated run 2\b/ }).click();
  await expect(
    page.getByRole("heading", { name: "Unrelated run 2" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/#Workflows\/recent-2$/);
});

test("a mismatched report ID is rejected and retry requests the linked run", async ({
  page,
}) => {
  let count = 0;
  await page.route("**/api/runs/retry", (route) =>
    route.fulfill({
      json:
        ++count === 1
          ? sample("other", "Wrong ID")
          : sample("retry", "Recovered evidence"),
    }),
  );
  await page.goto("/#Workflows/retry");
  await expect(
    page.getByRole("heading", { name: "Readiness evidence unavailable" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Recovered evidence" }),
  ).toBeVisible();
});

test("impact and deployment drill-downs work from the keyboard", async ({
  page,
}) => {
  await page.goto("/#Business impact");
  const bars = page
    .getByRole("group", { name: /Recovery intervals/ })
    .getByRole("button");
  await bars.first().press("ArrowRight");
  await expect(bars.nth(1)).toHaveAttribute("aria-pressed", "true");
  await bars.nth(1).press("End");
  await expect(bars.last()).toBeFocused();
  await page.goto("/#Deployments");
  const devices = page
    .getByRole("group", { name: /Inspect devices/ })
    .getByRole("button");
  await devices.first().press("End");
  await expect(devices.last()).toHaveAttribute("aria-pressed", "true");
  const name = (await devices.last().getAttribute("aria-label"))!.split(
    " · ",
  )[0];
  await expect(
    page.getByRole("heading", { name: name + " · startup time" }),
  ).toBeVisible();
});
