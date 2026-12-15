import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
test("deactivating an account revokes existing access and blocks login", async ({
  page,
  browser,
}) => {
  await page.goto("/login");
  await page.getByLabel("Email address").fill("admin@warddesk.example");
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.DEMO_ADMIN_PASSWORD!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/dashboard/);
  const suffix = randomUUID();
  const email = `inactive-${suffix}@warddesk.example`;
  const password = randomUUID();
  const values = {
    name: "Temporary test account",
    email,
    password,
    role: "RECEPTION",
    active: true,
  };
  const created = await page.request.post("/api/users", {
    headers: { Origin: "http://localhost:3001" },
    data: values,
  });
  expect(created.status()).toBe(201);
  const user = (await created.json()).data;
  const context = await browser.newContext();
  const other = await context.newPage();
  await other.goto("http://localhost:3001/login");
  await other.getByLabel("Email address").fill(email);
  await other.getByLabel("Password", { exact: true }).fill(password);
  await other.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(other).toHaveURL(/dashboard/);
  const changed = await page.request.patch(`/api/users/${user.id}`, {
    headers: { Origin: "http://localhost:3001" },
    data: { name: values.name, email, role: "RECEPTION", active: false },
  });
  expect(changed.status()).toBe(200);
  expect(
    (await other.request.get("http://localhost:3001/api/patients")).status(),
  ).toBe(401);
  await other.goto("http://localhost:3001/login");
  await other.getByLabel("Email address").fill(email);
  await other.getByLabel("Password", { exact: true }).fill(password);
  await other.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(other.locator(".error")).toContainText("Unable to sign in");
  await context.close();
});
