import { test, expect } from "@playwright/test";

test("guests browse fictional data and cannot access staff records or write", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Explore as Guest" }).click();
  await expect(page).toHaveURL(/dashboard/);
  await expect(page.getByText("Read-only demo", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Administration" })).toHaveCount(
    0,
  );
  const api = page.request;
  for (const path of [
    "users",
    "reports/dues?format=csv",
    "lookups/appointments",
  ]) {
    expect((await api.get("/api/" + path)).status(), path).toBe(403);
  }
  expect((await api.get("/api/patients/seed-patient-0")).status()).toBe(404);
  for (const [method, path] of [
    ["POST", "patients"],
    ["PATCH", "patients/seed-patient-0"],
    ["POST", "appointments"],
    ["POST", "consultations"],
    ["POST", "admissions"],
    ["PATCH", "beds/seed-bed-0-1-0/status"],
    ["POST", "bills"],
    ["POST", "bills/seed-bill-0/payments"],
    ["POST", "admissions/seed-admission-2/discharge/finalise"],
    ["POST", "users"],
  ]) {
    const response = await api.fetch("/api/" + path, {
      method,
      headers: { Origin: new URL(page.url()).origin },
      data: { status: "CLEANING", role: "ADMIN" },
    });
    expect(response.status(), path).toBe(403);
    expect(await response.json()).toEqual({
      error: "Guest access is read-only.",
    });
  }
  for (const path of [
    "patients/patient-0",
    "bills/bill-0",
    "admissions/stay-0",
    "discharges/summary-1",
    "reports/occupancy",
    "reports/dues",
    "reports/inpatients",
    "reports/appointments",
    "reports/discharges",
  ]) {
    expect((await api.get("/api/" + path)).status(), path).toBe(200);
  }
  await page.goto("/settings");
  await expect(
    page.getByRole("heading", { name: "Access restricted" }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [path, content] of [
    ["patients", "Aarav Desai"],
    ["patients/patient-0", "Billing history"],
    ["appointments?patientId=patient-0", "Aarav Desai"],
    ["admissions?patientId=patient-0", "Aarav Desai"],
    ["consultations?appointmentId=visit-4", "Recent consultations"],
    ["billing?patientId=patient-0", "INV-1"],
    ["billing/bill-0", "Invoice INV-1"],
    ["beds", "General ward"],
    ["discharge?admissionId=stay-0", "Billing clearance"],
    ["discharge/summary-1", "Final diagnosis"],
    ["reports", "Aarav Desai"],
    ["doctors", "Dr. Aditi Mehra"],
  ]) {
    await page.goto("/" + path);
    await expect(
      page
        .getByText(content, { exact: false })
        .filter({ visible: true })
        .first(),
    ).toBeVisible();
    await expect(page.locator("form")).toHaveCount(0);
    await expect(
      page.getByRole("button", {
        name: /Edit invoice|Register patient|Create invoice|Book appointment|New admission|Add doctor|Finalise discharge/,
      }),
    ).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Export CSV" })).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      path,
    ).toBe(true);
  }
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/login/);
  expect((await api.get("/api/dashboard")).status()).toBe(401);
});
