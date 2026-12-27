export const roles = [
  "ADMIN",
  "RECEPTION",
  "DOCTOR",
  "BILLING",
  "NURSE",
  "GUEST",
] as const;
export type Role = (typeof roles)[number];
export const permissions = {
  patients: roles,
  appointments: ["ADMIN", "RECEPTION", "DOCTOR", "GUEST"],
  consultations: ["ADMIN", "DOCTOR", "GUEST"],
  consultationWrite: ["ADMIN", "DOCTOR"],
  admissions: roles,
  beds: roles,
  doctors: ["ADMIN", "RECEPTION", "DOCTOR", "GUEST"],
  billing: ["ADMIN", "BILLING", "GUEST"],
  billingWrite: ["ADMIN", "BILLING"],
  discharge: ["ADMIN", "DOCTOR", "BILLING", "GUEST"],
  reports: roles,
  settings: ["ADMIN"],
  dashboard: roles,
  patientWrite: ["ADMIN", "RECEPTION"],
  appointmentWrite: ["ADMIN", "RECEPTION"],
  admissionWrite: ["ADMIN", "RECEPTION"],
  bedWrite: ["ADMIN", "NURSE"],
  configuration: ["ADMIN"],
  dischargePrepare: ["ADMIN", "DOCTOR"],
  dischargeFinalise: ["ADMIN", "BILLING"],
} satisfies Record<string, readonly string[]>;
export type Permission = keyof typeof permissions;
export function can(role: Role, permission: Permission) {
  return (permissions[permission] as readonly string[]).includes(role);
}
export class DomainError extends Error {
  constructor(
    message: string,
    public status = 409,
  ) {
    super(message);
  }
}
export function ensure(
  condition: unknown,
  message: string,
  status = 409,
): asserts condition {
  if (!condition) throw new DomainError(message, status);
}
export type MoneyItem = { quantity: number; unitPrice: number };
export function totals(items: MoneyItem[], discount = 0, taxBps = 0) {
  ensure(
    items.length > 0 && items.length <= 100,
    "Include 1–100 bill items.",
    422,
  );
  for (const item of items)
    ensure(
      Number.isSafeInteger(item.quantity) &&
        item.quantity > 0 &&
        item.quantity <= 10000 &&
        Number.isSafeInteger(item.unitPrice) &&
        item.unitPrice >= 0,
      "Invalid charge.",
      422,
    );
  const subtotal = items.reduce(
    (sum, item) => sum + item.quantity * item.unitPrice,
    0,
  );
  ensure(
    Number.isSafeInteger(subtotal) && subtotal <= 1_000_000_000,
    "Bill exceeds supported limit.",
    422,
  );
  ensure(
    Number.isSafeInteger(discount) && discount >= 0 && discount <= subtotal,
    "Discount cannot exceed subtotal.",
    422,
  );
  ensure(
    Number.isSafeInteger(taxBps) && taxBps >= 0 && taxBps <= 10000,
    "Invalid tax rate.",
    422,
  );
  const tax = Number(
    (BigInt(subtotal - discount) * BigInt(taxBps) + 5000n) / 10000n,
  );
  return { subtotal, discount, taxBps, tax, total: subtotal - discount + tax };
}
export function paymentStatus(total: number, paid: number) {
  ensure(paid >= 0 && paid <= total, "Payment exceeds outstanding balance.");
  return paid === total
    ? ("PAID" as const)
    : paid === 0
      ? ("UNPAID" as const)
      : ("PARTIALLY_PAID" as const);
}
export function transition(from: string, to: string) {
  const allowed: Record<string, string[]> = {
    BOOKED: ["CONFIRMED", "CHECKED_IN", "CANCELLED"],
    CONFIRMED: ["CHECKED_IN", "CANCELLED"],
    CHECKED_IN: ["CANCELLED"],
    COMPLETED: [],
    CANCELLED: [],
  };
  ensure(allowed[from]?.includes(to), `Cannot change ${from} to ${to}.`);
}
export const hospitalDate = (date = new Date()) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
export const formatDate = (date: string | Date) =>
  new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(date));
export const money = (paise: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(
    paise / 100,
  );
export const uhid = (value: number) => `WD-${String(value).padStart(6, "0")}`;
export function hospitalDay(date: string) {
  return {
    gte: new Date(`${date}T00:00:00+05:30`),
    lt: new Date(new Date(`${date}T00:00:00+05:30`).getTime() + 86400000),
  };
}
export function validSlot(
  startsAt: Date,
  availability: {
    day: number;
    startMinute: number;
    endMinute: number;
    slotMinutes: number;
  }[],
  now = new Date(),
) {
  if (startsAt <= now || !Number.isFinite(startsAt.getTime())) return false;
  const local = new Date(startsAt.getTime() + 330 * 60000);
  const minute = local.getUTCHours() * 60 + local.getUTCMinutes();
  return (
    local.getUTCSeconds() === 0 &&
    local.getUTCMilliseconds() === 0 &&
    availability.some(
      (a) =>
        a.day === local.getUTCDay() &&
        minute >= a.startMinute &&
        minute + a.slotMinutes <= a.endMinute &&
        (minute - a.startMinute) % a.slotMinutes === 0,
    )
  );
}
export function age(dob: string | Date) {
  const today = hospitalDate();
  const birth = new Date(dob).toISOString().slice(0, 10);
  return (
    Number(today.slice(0, 4)) -
    Number(birth.slice(0, 4)) -
    (today.slice(5) < birth.slice(5) ? 1 : 0)
  );
}
export function csvCell(value: unknown) {
  const text = String(value ?? "");
  return `"${(/^[\s]*[=+@\-]/.test(text) ? "'" : "") + text.replaceAll('"', '""')}"`;
}
