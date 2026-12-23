import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
test.use({ baseURL: process.env.PH_TEST_URL });
const shot = async (p: Page, name: string, fullPage = false) => {
  if (process.env.PH_SHOTS) {
    await p.locator(".toast").waitFor({ state: "hidden" });
    await p.screenshot({
      path: process.env.PH_SHOTS + "/" + name + ".png",
      fullPage,
      animations: "disabled",
    });
  }
};
async function visit(p: Page, path: string, title: string) {
  await p.goto("/#" + path);
  await expect(p.locator("h1")).toHaveText(title);
}
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
test("observer sign-in, enrollment, assignment and revocation from a fixture", async ({
  page: p,
}) => {
  const origin = process.env.PH_TEST_ORG!;
  const name = "TEST-" + randomUUID().slice(0, 8);
  await p.goto(origin);
  await p.getByLabel("Role key").fill(process.env.PH_TEST_ADMIN!);
  await button(p, "Sign in").click();
  await expect(p.getByText("Fixture organization")).toBeVisible();
  await button(p, "Enroll device").click();
  await button(p, "Generate single-use code").click();
  const code = await p.locator("pre").innerText();
  await button(p, "Close").click();
  const result = await p.request.post(origin + "/api/enroll", {
    data: { name, code },
  });
  expect(result.ok()).toBeTruthy();
  const { token } = await result.json();
  const send = () =>
    p.request.post(origin + "/api/reading", {
      headers: { Authorization: "Bearer " + token },
      data: {
        os: "Windows 11 (fixture)",
        processor: "Test processor",
        memory: 16,
        cpu: 34,
        ram: 44,
        free: 7,
        spooler: true,
      },
    });
  expect((await send()).ok()).toBeTruthy();
  await expect(
    p.locator(".attention .caseRow").filter({ hasText: name }),
  ).toContainText("Low free space");
  await p.getByRole("link", { name: "Devices", exact: true }).click();
  await expect(p.locator("h1")).toHaveText("Devices");
  await p.getByText(name, { exact: true }).click();
  await p.getByText("Location & department").click();
  await p.getByLabel("Location", { exact: true }).fill("Ottawa");
  await p.getByLabel("Department", { exact: true }).fill("Support");
  await button(p, "Save assignment").click();
  await expect(
    p.getByText("Ottawa · Support · Physical observer"),
  ).toBeVisible();
  await button(p, "Revoke").click();
  await button(p, "Revoke now").click();
  await expect(p.getByText("Revoked", { exact: true })).toBeVisible();
  expect((await send()).status()).toBe(403);
  await p.getByRole("link", { name: "Settings" }).click();
  await button(p, "Sign out").click();
  await expect(p.getByLabel("Role key")).toBeVisible();
});
const errorList: string[] = [];
test.beforeEach(async ({ page }) => {
  errorList.length = 0;
  page.on("pageerror", (e) => errorList.push(e.message));
  const r = await page.request.post("/api/action", {
    headers: { "X-Pulse": "console" },
    data: { op: "reset", option: "confirm", key: randomUUID() },
  });
  expect(r.ok()).toBeTruthy();
  await page.goto("/");
  await expect(page.locator("h1")).toHaveText("Fleet overview");
  await page.evaluate(() => document.fonts.ready);
});
test.afterEach(() => expect(errorList).toEqual([]));
test("print incident, authorization, verification and evidence persistence", async ({
  page: p,
}) => {
  await shot(p, "overview-laptop");
  await p.setViewportSize({ width: 1920, height: 1080 });
  await shot(p, "overview");
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.locator(".attention").getByText("Print service stopped").click();
  await expect(p.getByText("Symptom reproduced")).toBeVisible();
  await p.getByText(/Procedure v1/).click();
  await expect(p.getByText("Attempt limit")).toBeVisible();
  await p.getByText(/Procedure v1/).click();
  await shot(p, "investigation", true);
  await button(p, "Approve repair").click();
  await expect(
    p.getByRole("heading", { name: "Recovery verified" }),
  ).toBeVisible();
  await p.reload();
  await expect(p.getByText(/matched all 8 raster rows/)).toBeVisible();
  await expect(p.getByText("Before & after")).toBeVisible();
  await shot(p, "verified", true);
  await button(p, "Investigate").click();
  await expect(p.getByLabel("Device", { exact: true })).toHaveValue(
    "MTL-WS-001",
  );
});
test("first action fails, rollback, alternative approval, pause and reset", async ({
  page: p,
}) => {
  await button(p, "Run scenario").click();
  await shot(p, "scenarios");
  await p.getByText("Failed first repair").click();
  await button(p, "Approve repair").click();
  await expect(p.getByText("Rolled back")).toBeVisible();
  await expect(
    p.getByRole("heading", { name: "Reconnect virtual queue" }),
  ).toBeVisible();
  await shot(p, "alternative", true);
  await p.getByRole("button", {name:/Event .*Rolled back/}).click();
  await expect(button(p,"Event summary")).toBeVisible();
  await button(p, "Approve repair").click();
  await expect(p.getByText("Verification passed")).toBeVisible();
  await expect(button(p,"Inspect latest event")).toBeVisible();
  await button(p, "Simulation lab").click();
  await button(p, "Pause").click();
  await expect(
    p.getByRole("button", { name: /Frozen application/ }),
  ).toBeDisabled();
  await button(p, "Resume").click();
  await button(p, "Reset demo").click();
  await button(p, "Reset all demo data").click();
  await expect(p.locator(".count")).toHaveText("3");
});
test("fleet map, list, filters, profile, disconnect and command palette", async ({
  page: p,
}) => {
  await button(p, "Toggle sidebar").click();
  await button(p, "Toggle sidebar").click();
  await p.getByTitle("Expand infrastructure").click();
  await expect(p.getByRole("dialog")).toBeVisible();
  await p.getByTitle("Exit expanded view").click();
  await p.locator("g.location").first().click();
  await expect(p.getByText(/24 of 96/)).toBeVisible();
  await p.getByLabel("Device health").selectOption("Review");
  await expect(p.getByText(/1 of 96/)).toBeVisible();
  await p.getByLabel("Sort by").selectOption("CPU usage");
  await p.getByText("MTL-WS-001").click();
  await shot(p, "device", true);
  await button(p, "Inventory").click();
  await expect(p.getByText("Dispatch 8.3")).toBeVisible();
  await button(p, "Changes").click();
  await expect(p.getByText(/Spooler · Running → Stopped/)).toBeVisible();
  await button(p, "Incidents").click();
  await button(p, "Disconnect").click();
  await expect(button(p, "Reconnect")).toBeVisible();
  await p.getByText("Print service stopped").click();
  await expect(button(p, "Approve repair")).toBeDisabled();
  await p.keyboard.press("Control+k");
  await p
    .getByPlaceholder("Search devices, incidents or pages")
    .fill("MTL-WS-001");
  await p.keyboard.press("Enter");
  await button(p, "Reconnect").click();
  await button(p, "Move to Standard").click();
  await expect(button(p, "Move to Pilot")).toBeVisible();
  await button(p, "Notifications").click();
  await p.getByRole("dialog").getByText("Storage health warning").click();
  await expect(
    p.getByRole("heading", { name: "Human review required" }),
  ).toBeVisible();
  await expect(button(p, "Approve repair")).toHaveCount(0);
  await shot(p, "hardware", true);
});
test("technician context, employee view and correlated DNS", async ({
  page: p,
}) => {
  await button(p, "Run scenario").click();
  await p.getByText("Shared resolver drift").click();
  await button(p, "Investigate").click();
  await p
    .getByLabel("Problem")
    .fill("Why are six computers experiencing the same problem?");
  await button(p, "Investigate").click();
  await expect(p.getByText(/6 affected ·/)).toBeVisible();
  await shot(p, "technician", true);
  await button(p, "Review incident").click();
  await expect(p.locator("h1")).toHaveText("Shared DNS configuration drift");
  await button(p, "Approve repair").click();
  await expect(p.getByText("Verification passed")).toHaveCount(6);
  await p.getByText("Employee view").click();
  await button(p, "My printer stopped working").click();
  await expect(p.locator(".answer")).toBeVisible();
  await expect(button(p, "Review incident")).toHaveCount(0);
  await button(p, "Exit employee view").click();
});
test("critical workflow failure, skipped step, recovery, reschedule", async ({
  page: p,
}) => {
  await button(p, "Run scenario").click();
  await p.getByText("Online, unable to ship").click();
  await expect(p.locator("h1")).toHaveText("Inventory check blocked");
  const incident = p.url();
  await button(p, "View readiness check").click();
  await expect(p.getByText("1 of 1 devices blocked")).toBeVisible();
  await expect(p.getByText("Skipped", { exact: true })).toBeVisible();
  await shot(p, "workflow", true);
  await p.goto(incident);
  await button(p, "Approve repair").click();
  await expect(p.getByText("Verification passed")).toBeVisible();
  await visit(p, "Workflows", "Workflows");
  await p.getByLabel("Target", { exact: true }).selectOption("TOR-LT-002");
  await p.getByTitle("Remove Print label").click();
  await button(p, "Print label").click();
  await p.getByTitle("Move up Print label").click();
  await p.getByLabel("Schedule", { exact: true }).selectOption("5 minutes");
  await button(p, "Run & schedule").click();
  await expect(p.getByText("0 of 1 devices blocked")).toBeVisible();
  await p.getByTitle("Cancel schedule").click();
  await expect(p.getByText("Recurring workflows")).toHaveCount(0);
});
test("pilot report, knowledge, cost assumptions and manual escalation", async ({
  page: p,
}) => {
  await visit(p, "Deployments", "Deployment checks");
  await expect(p.getByText(/NYC-LT-003 · startup/)).toBeVisible();
  await shot(p, "deployment", true);
  await button(p, "Validate build").click();
  await expect(p.getByText(/Build 5.4.1 ·/)).toBeVisible();
  await p.getByLabel("Candidate build").selectOption("5.4.2");
  await p.getByLabel("Test group").selectOption("Standard");
  await button(p, "Validate build").click();
  await expect(p.getByText(/Build 5.4.2 ·/)).toBeVisible();
  await visit(p, "Knowledge base", "Knowledge base");
  await p.locator(".library button").nth(1).click();
  await p.locator(".cases button").first().click();
  await button(p, "Review for automation").click();
  await button(p, "Confirm review").click();
  await expect(p.getByText(/reviewed for automation/)).toBeVisible();
  await visit(p, "Business impact", "Business impact");
  await shot(p, "impact", true);
  await button(p, "Cost assumptions").click();
  await p.getByLabel("USD per technician hour").fill("84");
  await button(p, "Save settings").click();
  await expect(p.getByText("Policy saved")).toBeVisible();
  await visit(p, "Business impact", "Business impact");
  await expect(p.getByText("$840.00")).toBeVisible();
  await visit(p, "Incidents", "Incidents");
  await button(p, "Approval").click();
  await p.locator(".caseRow").first().click();
  await button(p, "Escalate for review").click();
  await expect(
    p.getByRole("heading", { name: "Human review required" }),
  ).toBeVisible();
});
test("automatic policy, stop and resume", async ({ page: p }) => {
  await visit(p, "Settings", "Settings");
  await p.getByLabel(/Automate reviewed/).check();
  await button(p, "Save settings").click();
  await expect(p.getByText("Policy saved")).toBeVisible();
  await button(p, "Simulation lab").click();
  await p.getByText("Print service outage").click();
  await expect(p.getByText("Policy authorized")).toBeVisible();
  await expect(p.getByText("Verification passed")).toBeVisible();
  await p.locator(".stopIcon").click();
  await expect(p.getByText(/Emergency stop active ·/)).toBeVisible();
  await button(p, "Controls").click();
  await button(p, "Resume operations").click();
  await expect(p.locator(".banner")).toHaveCount(0);
});
test("responsive navigation and no page overflow", async ({ page: p }) => {
  for (const width of [390, 768, 1060, 1366, 1920]) {
    await p.setViewportSize({ width, height: width === 390 ? 844 : 768 });
    for (const [anchor, title] of Object.entries({
      Overview: "Fleet overview",
      Devices: "Devices",
      "Devices/MTL-WS-001": "MTL-WS-001",
      Incidents: "Incidents",
      "AI technician": "AI technician",
      Workflows: "Workflows",
      Deployments: "Deployment checks",
      "Knowledge base": "Knowledge base",
      "Business impact": "Business impact",
      Settings: "Settings",
      "Employee view": "Get help",
    })) {
      await visit(p, anchor, title);
      if (width === 390 && anchor === "Overview") await shot(p, "mobile", true);
      expect(
        await p.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        ),
        anchor + " " + width,
      ).toBe(0);
    }
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await visit(p, "Overview", "Fleet overview");
  await p.getByTitle("Menu", { exact: true }).click();
  await p.getByText("Devices", { exact: true }).click();
  await expect(p.locator("h1")).toHaveText("Devices");
});
