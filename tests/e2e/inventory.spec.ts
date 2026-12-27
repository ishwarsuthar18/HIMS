import { test, expect } from "@playwright/test";

test("author links and bed filters work on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  const footer = page.getByRole("contentinfo");
  await expect(
    footer.getByRole("link", { name: "@ishwarsuthar18" }),
  ).toHaveAttribute("href", "https://github.com/ishwarsuthar18");
  await page.getByLabel("Email address").fill("admin@warddesk.example");
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.DEMO_ADMIN_PASSWORD!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/dashboard/);
  await page.goto("/beds");
  await expect(
    footer.getByRole("link", { name: "Source code" }),
  ).toHaveAttribute("href", "https://github.com/ishwarsuthar18/HIMS");
  const capacity = page.getByRole("group", { name: "Filter bed status" });
  const available = capacity.getByRole("button", { name: /Available/ });
  await expect(available).toHaveText(/Available\s*\d+/);
  const count = await available.textContent();
  await available.click();
  await expect(available).toHaveAttribute("aria-pressed", "true");
  await expect(available).toHaveText(count!);
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(
    capacity.getByRole("button", { name: /All beds/ }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(available).toHaveText(count!);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.emulateMedia({ media: "print" });
  await expect(footer).toBeHidden();
});
