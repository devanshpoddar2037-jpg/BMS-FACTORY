import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import ExcelJS from "exceljs";
import fs from "node:fs";

// Demo test logins from scripts/seed-demo.mts (local test values only).
const ADMIN = { id: "ADMIN01", pin: "2580" };
const SUP = { id: "SUP01", pin: "1470" };
const EMP1 = { id: "EMP001", pin: "3690" };
const EMP2 = { id: "EMP002", pin: "3690" };

const INSIDE = { latitude: 22.5727, longitude: 88.364, accuracy: 15 };
const OUTSIDE = { latitude: 22.6, longitude: 88.4, accuracy: 15 };

async function login(page: Page, who: { id: string; pin: string }) {
  await page.goto("/login");
  await page.getByLabel("Employee ID").fill(who.id);
  await page.getByLabel("PIN").fill(who.pin);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/$/);
}

async function withGeo(context: BrowserContext, coords: typeof INSIDE) {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation(coords);
}

test("wrong PIN is rejected", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Employee ID").fill(EMP1.id);
  await page.getByLabel("PIN").fill("0000");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Employee ID or PIN is incorrect.")).toBeVisible();
});

test("worker outside the factory cannot check in", async ({ page, context }) => {
  await withGeo(context, OUTSIDE);
  await login(page, EMP2);
  await page.getByRole("button", { name: "Check in" }).click();
  await expect(page.getByText(/from the factory \(allowed: 200 m\)/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Check in" })).toBeVisible();
});

test("worker inside the factory checks in and out", async ({ page, context }) => {
  await withGeo(context, INSIDE);
  await login(page, EMP1);
  await page.getByRole("button", { name: "Check in" }).click();
  await expect(page.getByText(/Checked in/).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Check out" })).toBeVisible();
  await page.getByRole("button", { name: "Check out" }).click();
  await expect(page.getByText("You're checked out for today. See you tomorrow!")).toBeVisible();
});

test("supervisor assigns a task; worker completes it with a photo; supervisor is notified", async ({ browser }) => {
  const title = `E2E task ${Date.now()}`;

  // Supervisor assigns
  const supCtx = await browser.newContext();
  const sup = await supCtx.newPage();
  await login(sup, SUP);
  await sup.goto("/tasks/new");
  await sup.getByLabel("What needs to be done?").fill(title);
  await sup.getByLabel("Assign to").selectOption({ label: "Suresh Yadav" });
  await sup.getByLabel("Priority").selectOption("high");
  await sup.getByRole("button", { name: "Assign task" }).click();
  await expect(sup.getByText("Task created and sent to Suresh Yadav.")).toBeVisible();

  // Worker sees notification, opens the task, marks done with a photo
  const wCtx = await browser.newContext();
  const w = await wCtx.newPage();
  await login(w, EMP1);
  await w.goto("/notifications");
  await w.getByText(`New task: ${title}`).click();
  await expect(w.getByRole("heading", { name: title })).toBeVisible();
  await w.getByRole("button", { name: "Done", exact: true }).click();
  await w.getByLabel("Note").fill("Finished, photo attached.");
  await w.locator('input[type="file"]').setInputFiles("tests/e2e/fixtures/photo.png");
  await expect(w.locator('img[src^="blob:"]')).toHaveCount(1);
  await w.getByRole("button", { name: 'Save as "Done"' }).click();
  await expect(w.getByText("Status updated.")).toBeVisible();
  const photo = w.locator('img[src^="/api/photos/"]').first();
  await expect(photo).toBeVisible();
  const src = await photo.getAttribute("src");
  const res = await w.request.get(src!);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toMatch(/^image\/(jpeg|png)$/);

  // Another worker cannot see the photo
  const oCtx = await browser.newContext();
  const o = await oCtx.newPage();
  await login(o, EMP2);
  expect((await o.request.get(src!)).status()).toBe(404);

  // Supervisor gets a status notification
  await sup.goto("/notifications");
  await expect(sup.getByText(`Suresh Yadav marked "${title}" as Done`)).toBeVisible();
  await Promise.all([supCtx.close(), wCtx.close(), oCtx.close()]);
});

test("workers can't open admin pages", async ({ page }) => {
  await login(page, EMP1);
  await page.goto("/settings/users");
  await expect(page).toHaveURL(/\/$/);
  expect((await page.request.get("/api/export/tasks?from=2026-01-01&to=2026-01-31")).status()).toBe(403);
});

test("admin exports attendance, tasks and production to Excel", async ({ page }) => {
  await login(page, ADMIN);
  await page.goto("/reports");
  for (const [type, sheet] of [
    ["attendance", "Attendance"],
    ["tasks", "Tasks"],
    ["production", "Production"],
  ] as const) {
    const card = page.locator("div[data-card]", { has: page.getByRole("heading", { name: sheet, exact: true }) });
    const [download] = await Promise.all([page.waitForEvent("download"), card.getByRole("link", { name: "Download Excel" }).click()]);
    expect(download.suggestedFilename()).toMatch(new RegExp(`^poddar-${type}-.*\\.xlsx$`));
    const path = await download.path();
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(fs.readFileSync(path!) as unknown as ArrayBuffer);
    const ws = wb.getWorksheet(sheet)!;
    expect(ws).toBeTruthy();
    expect(ws.rowCount).toBeGreaterThan(1); // header + data
  }
});

test("Hindi interface @phone", async ({ page }) => {
  await login(page, EMP1);
  await page.getByRole("button", { name: "हिं" }).click();
  await expect(page.getByRole("link", { name: "हाज़िरी" }).first()).toBeVisible();
  await page.getByRole("button", { name: "EN" }).click();
  await expect(page.getByRole("link", { name: "Attendance" }).first()).toBeVisible();
});

test("phone layout shows bottom navigation @phone", async ({ page }) => {
  await login(page, EMP2);
  const nav = page.locator("nav.fixed");
  await expect(nav).toBeVisible();
  await nav.getByRole("link", { name: "Production" }).click();
  await expect(page.getByRole("heading", { name: "Production", exact: true })).toBeVisible();
});
