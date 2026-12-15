import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
async function login(page: Page, role = "ADMIN") {
  await page.goto("/login");
  await page
    .getByLabel("Email address")
    .fill(`${role.toLowerCase()}@warddesk.example`);
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env[`DEMO_${role}_PASSWORD`]!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/dashboard/);
}

test("administration, reports, billing and nurse permissions", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await login(page);
  for (const [route, heading] of [
    ["doctors", "Doctors & schedules"],
    ["beds", "Ward & bed availability"],
    ["reports", "Operational reports"],
    ["settings", "Administration"],
  ]) {
    await page.goto(`/${route}`);
    await expect(
      page.getByRole("heading", { name: heading, exact: true }),
    ).toBeVisible();
  }
  const name = `Department ${randomUUID().slice(0, 8)}`;
  await page.getByRole("button", { name: "+ Add record" }).click();
  await page.getByLabel("Department name").fill(name);
  await page
    .getByLabel("Description", { exact: true })
    .fill("Fictional test department");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator(".success[role=status]")).toContainText(
    "Record saved",
  );
  await expect(page.getByRole("cell", { name, exact: true })).toBeVisible();
  const users = await page.request.get("/api/users");
  expect(JSON.stringify(await users.json())).not.toContain("passwordHash");
  await page.goto("/reports");
  await page
    .getByRole("combobox", { name: "Report type" })
    .selectOption("dues");
  const dues = await page.request.get("/api/reports/dues");
  expect(
    (await dues.json()).data.every(
      (b: { total: number; paid: number }) => b.total > b.paid,
    ),
  ).toBe(true);
  const exported = await page.request.get("/api/reports/dues?format=csv");
  expect(exported.headers()["content-type"]).toContain("text/csv");
  expect(await exported.text()).toContain("total");
  await page.getByRole("button", { name: "Sign out" }).click();
  await login(page, "BILLING");
  await page.goto("/billing");
  await page.getByRole("button", { name: "+ Create invoice" }).click();
  expect((await page.request.get("/api/lookups/appointments")).status()).toBe(
    200,
  );
  expect(
    (
      await page.request.post("/api/consultations", {
        headers: { Origin: "http://localhost:3001" },
        data: {},
      })
    ).status(),
  ).toBe(403);
  await page.getByRole("button", { name: "Sign out" }).click();
  await login(page, "NURSE");
  expect((await page.request.get("/api/bills")).status()).toBe(403);
  const current = await page.request.get("/api/admissions");
  expect(
    (await current.json()).data.every(
      (a: { status: string }) => a.status !== "DISCHARGED",
    ),
  ).toBe(true);
  const occupied = await page.request.patch("/api/beds/seed-bed-0-0-0/status", {
    headers: { Origin: "http://localhost:3001" },
    data: { status: "AVAILABLE" },
  });
  expect(occupied.status()).toBe(409);
  await page.goto("/beds");
  await expect(
    page.getByRole("heading", { name: "Ward & bed availability" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
test("complete patient journey with billing clearance and bed release", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("dialog", (dialog) => dialog.accept());
  await login(page);
  const name = `Journey ${randomUUID().slice(0, 8)}`;
  await page.goto("/patients");
  await page
    .getByRole("button", { name: "+ Register patient", exact: true })
    .click();
  await page.getByLabel("Full name", { exact: true }).fill(name);
  await page.getByLabel("Date of birth").fill("1992-04-12");
  await page.getByLabel("Gender", { exact: true }).selectOption("OTHER");
  await page.getByLabel("Phone number", { exact: true }).fill("9000000000");
  await page
    .getByLabel("Address", { exact: true })
    .fill("Fictional evaluation address");
  await page.getByLabel("Emergency contact name").fill("Demo Contact");
  await page.getByLabel("Emergency contact number").fill("9000000001");
  await page
    .getByRole("button", { name: "Register patient", exact: true })
    .click();
  await expect(page.locator(".success[role=status]")).toContainText("WD-");
  await page.getByLabel("Search patients").fill(name);
  await expect(page.getByRole("link", { name: "Open record →" })).toHaveCount(
    1,
  );
  await page.getByRole("link", { name: "Open record →" }).click();
  await expect(page).toHaveURL(/patients\/.+/);
  const patientId = page.url().split("/").pop()!;
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  await page
    .getByRole("link", { name: "Book appointment", exact: true })
    .click();
  await page
    .getByLabel("Doctor", { exact: true })
    .selectOption("seed-doctor-0");
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  await page.getByLabel("Appointment date", { exact: true }).fill(tomorrow);
  const slot = page.getByLabel("Available time slot (IST)");
  await expect(slot.locator("option")).not.toHaveCount(1);
  await slot.selectOption({ index: 1 });
  await page.getByLabel("Patient", { exact: true }).selectOption(patientId);
  await page.getByLabel("Reason for visit").fill("Fictional evaluation visit");
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(page.locator(".success[role=status]")).toContainText("booked");
  await page.getByLabel("Search appointments").fill(name);
  const row = page.getByRole("row").filter({ hasText: name });
  await row.getByRole("button", { name: "Check in", exact: true }).click();
  await row.getByRole("link", { name: "Consult", exact: true }).click();
  await page.getByLabel("Symptoms", { exact: true }).fill("Demo symptoms");
  await page.getByLabel("Diagnosis", { exact: true }).fill("Demo diagnosis");
  await page.getByLabel("Clinical notes").fill("Fictional clinical note");
  await page.getByLabel("Advice", { exact: true }).fill("Fictional advice");
  await page.getByRole("button", { name: "+ Add prescription" }).click();
  await page.getByLabel("Medicine", { exact: true }).fill("Demo medicine");
  await page.getByLabel("Dosage", { exact: true }).fill("Demo dosage");
  await page.getByLabel("Frequency", { exact: true }).fill("Demo frequency");
  await page.getByLabel("Duration", { exact: true }).fill("Demo duration");
  await page.getByRole("button", { name: "Complete consultation" }).click();
  await expect(page.locator(".success[role=status]")).toContainText(
    "completed",
  );
  const article = page.locator("article").filter({ hasText: name });
  await article.getByRole("link", { name: "Admit from consultation" }).click();
  await page.getByLabel("Patient", { exact: true }).selectOption(patientId);
  await page
    .getByLabel("Attending doctor / department")
    .selectOption("seed-doctor-0");
  const beds = page.getByLabel("Available bed / room");
  await expect(beds.locator("option")).not.toHaveCount(1);
  await beds.selectOption({ index: 1 });
  const bedId = await beds.inputValue();
  await page.getByLabel("Reason for admission").fill("Fictional admission");
  await page.getByRole("button", { name: "Admit patient" }).click();
  await expect(page.locator(".success[role=status]")).toContainText("occupied");
  const admissionResponse = await page.request.get(
    `/api/admissions?q=${encodeURIComponent(name)}`,
  );
  const admission = (await admissionResponse.json()).data[0];
  const bedResponse = await page.request.get(
    "/api/beds?status=OCCUPIED&limit=100",
  );
  expect(
    (await bedResponse.json()).data.some((b: { id: string }) => b.id === bedId),
  ).toBe(true);
  const conflict = await page.request.post("/api/admissions", {
    headers: { Origin: "http://localhost:3001" },
    data: {
      patientId: "seed-patient-20",
      doctorId: "seed-doctor-0",
      bedId,
      reason: "Competing allocation",
    },
  });
  expect(conflict.status()).toBe(409);
  await page.goto(
    `/billing?patientId=${patientId}&admissionId=${admission.id}`,
  );
  await page
    .getByRole("button", { name: "Add room charges", exact: true })
    .click();
  await page.getByRole("button", { name: "+ Add charge" }).click();
  const lines = page.locator(".line-item");
  await lines.nth(1).getByLabel("Description").fill("Demo service");
  await lines.nth(1).getByLabel("Unit price (INR)").fill("500");
  await page
    .getByRole("button", { name: "Create invoice", exact: true })
    .click();
  await expect(page).toHaveURL(/billing\/.+/);
  const billId = page.url().split("/").pop()!;
  const billResponse = await page.request.get(`/api/bills/${billId}`);
  const bill = (await billResponse.json()).data;
  expect(bill.total).toBe(admission.dailyRate + 50000);
  await page.getByRole("link", { name: "Continue to discharge →" }).click();
  await page.getByLabel("Final diagnosis").fill("Fictional final diagnosis");
  await page
    .getByLabel("Discharge summary")
    .fill("Fictional discharge summary");
  await page
    .getByLabel("Advice and follow-up instructions")
    .fill("Fictional follow-up");
  await page.getByRole("button", { name: "Save discharge summary" }).click();
  await expect(page.locator(".success[role=status]")).toContainText("prepared");
  await page
    .getByRole("button", { name: "Finalise discharge", exact: true })
    .click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "outstanding",
  );
  await page.goto(`/billing/${billId}`);
  await page.getByLabel("Payment amount (INR)").fill("500");
  await page
    .getByRole("button", { name: "Record payment", exact: true })
    .click();
  await expect(page.locator(".success[role=status]")).toContainText(
    "Payment recorded",
  );
  await expect(page.getByTestId("outstanding")).toContainText(
    (admission.dailyRate / 100).toLocaleString("en-IN"),
  );
  await page
    .getByLabel("Payment amount (INR)")
    .fill(String(admission.dailyRate / 100));
  await page
    .getByRole("button", { name: "Record payment", exact: true })
    .click();
  await expect(page.getByTestId("outstanding")).toHaveText("₹0.00");
  await page.getByRole("link", { name: "Continue to discharge →" }).click();
  await page
    .getByRole("button", { name: "Finalise discharge", exact: true })
    .click();
  await expect(page.locator(".success[role=status]")).toContainText(
    "Bed is now available",
  );
  const result = await page.request.get(`/api/admissions/${admission.id}`);
  const closed = (await result.json()).data;
  expect(closed.status).toBe("DISCHARGED");
  expect(closed.bed.status).toBe("AVAILABLE");
  await page.goto(`/patients/${patientId}`);
  await expect(page.getByText("DISCHARGED", { exact: true })).toBeVisible();
  await expect(page.getByText("Demo diagnosis", { exact: true })).toBeVisible();
  await page.goto("/dashboard");
  await expect(page.locator(".metric")).toHaveCount(6);
  await page.screenshot({
    path: ".local/screenshots/dashboard.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/login/);
  expect(errors).toEqual([]);
});
test("restricted roles and direct API access", async ({ page }) => {
  const unauthenticated = await page.request.get("/api/patients");
  expect(unauthenticated.status()).toBe(401);
  await login(page, "RECEPTION");
  expect((await page.request.get("/api/users")).status()).toBe(403);
  expect((await page.request.get("/api/bills")).status()).toBe(403);
  const csrf = await page.request.post("/api/patients", { data: {} });
  expect(csrf.status()).toBe(403);
  await page.goto("/settings");
  await expect(
    page.getByRole("heading", { name: "Access restricted" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await login(page, "DOCTOR");
  const denied = await page.request.get("/api/appointments/seed-appointment-1");
  expect(denied.status()).toBe(403);
  expect(
    (
      await page.request.post("/api/admissions", {
        headers: { Origin: "http://localhost:3001" },
        data: {},
      })
    ).status(),
  ).toBe(403);
});
test("mobile navigation and patient directory fit viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("link", { name: "Patients", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Patient directory" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: ".local/screenshots/mobile-patients.png",
    fullPage: true,
  });
});
