import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
test.use({ baseURL: process.env.PH_TEST_URL });
const btn = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const shot = async (p: Page, file: string) => {
  if (process.env.PH_SHOTS)
    await p.screenshot({
      path: process.env.PH_SHOTS + "/" + file + ".png",
      animations: "disabled",
    });
};
test("inspect a site, a device sample and the correlated incident on the map", async ({
  page: p,
}) => {
  await p.request.post("/api/action", {
    headers: { "X-Pulse": "console" },
    data: { op: "reset", option: "confirm", key: randomUUID() },
  });
  await p.goto("/");
  await expect(p.locator(".endpoint")).toHaveCount(96);
  await expect(p.locator(".branches")).toHaveCSS("animation-name", "none");
  await p.getByLabel("Map layer").selectOption("cpu");
  await expect(p.getByText("70–89%")).toBeVisible();
  await btn(p, "Zoom into Montréal").press("Enter");
  await expect(p.locator(".deviceGrid button")).toHaveCount(24);
  await p.getByText("MTL-WS-001", { exact: false }).first().click();
  await p.getByRole("slider").press("Home");
  await btn(p, "Return to latest").click();
  await btn(p, "Simulation lab").click();
  await p.getByText("Shared resolver drift").click();
  await btn(p, "Inspect latest event").click();
  await expect(btn(p, "Event summary")).toBeVisible();
  await btn(p, "Locate").click();
  await expect(p.locator(".mapped button")).toHaveCount(6);
  await shot(p, "cohort");
  await p.keyboard.press("Escape");
  await p.keyboard.press("Control+k");
  const search = p.getByPlaceholder("Search devices, incidents or pages");
  await search.press("ArrowDown");
  await search.press("Enter");
  await expect(p.locator("h1")).toHaveText("Devices");
});
test("observer closure needs human confirmation and never inflates recoveries", async ({
  page: p,
}) => {
  const org = process.env.PH_TEST_ORG!;
  await p.goto(org);
  await p.getByLabel("Role key").fill(process.env.PH_TEST_ADMIN!);
  await btn(p, "Sign in").click();
  await btn(p, "Enroll device").click();
  await btn(p, "Generate single-use code").click();
  const code = await p.locator("pre").innerText();
  await btn(p, "Close").click();
  const enrollment = await p.request.post(org + "/api/enroll", {
    data: { code, name: "PRINT-" + randomUUID().slice(0, 8) },
  });
  expect(enrollment.ok()).toBeTruthy();
  const { token } = await enrollment.json();
  for (const spooler of [false, true]) {
    const res = await p.request.post(org + "/api/reading", {
      headers: { Authorization: "Bearer " + token },
      data: {
        os: "Windows",
        processor: "Fixture",
        memory: 16,
        cpu: 21,
        ram: 51,
        free: 50,
        spooler,
      },
    });
    expect(res.ok()).toBeTruthy();
    if (!spooler)
      await p.locator(".attention").getByText("Print service stopped").click();
  }
  await expect(
    p.getByText("Awaiting verification", { exact: true }),
  ).toBeVisible();
  await btn(p, "I verified the device").click();
  await btn(p, "Confirm resolution").click();
  await expect(
    p.getByText("Confirmed by Administrator", { exact: true }),
  ).toBeVisible();
  await expect(btn(p, "Approve repair")).toHaveCount(0);
  await p.getByRole("link", { name: "Overview", exact: true }).click();
  await expect(p.locator(".metric.green .reading")).toHaveText("0");
  await p.getByRole("link", { name: "Knowledge base" }).click();
  await expect(p.locator("h1")).toHaveText("Knowledge base");
  await expect(p.getByText("No incidents in this view")).toBeVisible();
});
test("motion settles, including when users leave the atlas", async ({
  page: p,
}) => {
  await p.emulateMedia({ reducedMotion: "no-preference" });
  await p.goto("/");
  await p.locator(".branches").waitFor();
  await expect
    .poll(() =>
      p.evaluate(
        () =>
          document.getAnimations().filter((a) => a.playState === "running")
            .length,
      ),
    )
    .toBe(0);
  await p.locator(".attention .caseRow").first().hover();
  await expect(p.locator(".trace").first()).toHaveCSS(
    "animation-name",
    "flight",
  );
  await p.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(p.locator(".topology")).toHaveCount(0);
  await expect
    .poll(() =>
      p.evaluate(
        () =>
          document.getAnimations().filter((a) => a.playState === "running")
            .length,
      ),
    )
    .toBe(0);
});
