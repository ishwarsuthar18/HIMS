import { beforeAll, afterAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { db } from "../../src/server/db";
import type { Actor } from "../../src/server/auth";
import {
  bookAppointment,
  changeAppointment,
  changeBed,
  completeConsultation,
  createAdmission,
  savePatient,
} from "../../src/server/services/clinical";
import {
  createBill,
  editBill,
  finaliseDischarge,
  prepareDischarge,
  recordPayment,
} from "../../src/server/services/billing";
import {
  listRecords,
  patientDetail,
  recordDetail,
} from "../../src/server/services/queries";
let admin: Actor;
let doctor: Actor;
let doctorId: string;
let otherDoctorId: string;
let bedIds: string[];
const unique = randomUUID();
const patientInput = (name: string) => ({
  name,
  dob: "1990-01-01",
  gender: "OTHER",
  phone: "9000000000",
  address: "Fictional address",
  emergencyName: "Demo contact",
  emergencyPhone: "9000000001",
});
const invoiceItems = [
  {
    category: "ROOM",
    description: "Room charge",
    quantity: 1,
    unitPrice: 10000,
  },
  {
    category: "OTHER",
    description: "Demo service",
    quantity: 2,
    unitPrice: 5000,
  },
];
const discharge = {
  diagnosis: "Fictional diagnosis",
  summary: "Evaluation summary only",
  advice: "Fictional follow-up",
};
beforeAll(async () => {
  const user = await db.user.create({
    data: {
      name: "Test admin",
      email: `${unique}@warddesk.example`,
      passwordHash: "unused-in-service-tests",
      role: "ADMIN",
    },
  });
  admin = { id: user.id, name: user.name, role: "ADMIN", doctorId: null };
  const dept = await db.department.create({ data: { name: `Test ${unique}` } });
  const d = await db.doctor.create({
    data: {
      name: "Test doctor",
      departmentId: dept.id,
      speciality: "General",
      phone: "9000000000",
      fee: 50000,
      availability: {
        create: Array.from({ length: 7 }, (_, day) => ({
          day,
          startMinute: 540,
          endMinute: 1080,
          slotMinutes: 30,
        })),
      },
    },
  });
  doctorId = d.id;
  doctor = { ...admin, role: "DOCTOR", doctorId };
  otherDoctorId = (
    await db.doctor.create({
      data: {
        name: "Other doctor",
        departmentId: dept.id,
        speciality: "General",
        phone: "9000000000",
        fee: 50000,
      },
    })
  ).id;
  const ward = await db.ward.create({
    data: { name: `Test ward ${unique}`, type: "GENERAL" },
  });
  const room = await db.room.create({
    data: { wardId: ward.id, number: "1", type: "GENERAL" },
  });
  bedIds = [];
  for (let i = 0; i < 10; i++)
    bedIds.push(
      (
        await db.bed.create({
          data: { roomId: room.id, number: String(i), dailyRate: 10000 },
        })
      ).id,
    );
});
afterAll(() => db.$disconnect());
describe("real database patient workflow", () => {
  it("counts all bed statuses in a room across filtered pages", async () => {
    const { roomId } = await db.bed.findUniqueOrThrow({
      where: { id: bedIds[0] },
    });
    await changeBed(admin, bedIds[0], "CLEANING");
    try {
      const result = await listRecords(
        admin,
        "beds",
        new URLSearchParams({
          roomId,
          status: "AVAILABLE",
          limit: "2",
          page: "2",
        }),
      );
      expect(result.data).toHaveLength(2);
      expect(result).toMatchObject({
        total: 9,
        counts: { AVAILABLE: 9, OCCUPIED: 0, CLEANING: 1, MAINTENANCE: 0 },
      });
    } finally {
      await changeBed(admin, bedIds[0], "AVAILABLE");
    }
  });
  it("generates unique UHIDs under concurrent registration", async () => {
    const result = await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        savePatient(admin, patientInput(`Concurrent ${unique} ${i}`)),
      ),
    );
    expect(new Set(result.map((p) => p.uhid)).size).toBe(8);
  });
  it("rejects unauthorized writes and inaccessible patient records", async () => {
    await expect(
      savePatient({ ...admin, role: "NURSE" }, patientInput("Forbidden")),
    ).rejects.toMatchObject({ status: 403 });
    const p = await savePatient(admin, patientInput("Private"));
    await expect(patientDetail(doctor, p.id)).rejects.toMatchObject({
      status: 404,
    });
  });
  it("prevents duplicate slots and completes consultations atomically", async () => {
    const p = await savePatient(admin, patientInput("OPD Test"));
    const future = new Date(Date.now() + 86400000);
    future.setUTCHours(4, 0, 0, 0);
    const input = {
      patientId: p.id,
      doctorId,
      startsAt: future.toISOString(),
      reason: "Demo check",
    };
    const result = await Promise.allSettled([
      bookAppointment(admin, input),
      bookAppointment(admin, input),
    ]);
    expect(result.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const appointment = await db.appointment.findFirstOrThrow({
      where: { patientId: p.id },
    });
    await expect(
      recordDetail(
        { ...doctor, doctorId: otherDoctorId },
        "appointments",
        appointment.id,
      ),
    ).rejects.toMatchObject({ status: 403 });
    await changeAppointment(admin, appointment.id, "CHECKED_IN");
    const consult = {
      appointmentId: appointment.id,
      symptoms: "Demo symptom",
      diagnosis: "Demo diagnosis",
      notes: "",
      advice: "Demo advice",
      prescriptions: [
        {
          medicine: "Demo entry",
          dosage: "Demo",
          frequency: "Demo",
          duration: "Demo",
        },
      ],
    };
    const c = await completeConsultation(doctor, consult);
    expect(c.prescriptions).toHaveLength(1);
    expect(
      (
        await db.appointment.findUniqueOrThrow({
          where: { id: appointment.id },
        })
      ).status,
    ).toBe("COMPLETED");
    await expect(completeConsultation(doctor, consult)).rejects.toThrow();
    await expect(
      changeAppointment(admin, appointment.id, "CANCELLED"),
    ).rejects.toThrow();
  });
  it("allows exactly one concurrent allocation of the same bed", async () => {
    const [p1, p2] = await Promise.all([
      savePatient(admin, patientInput("Bed test one")),
      savePatient(admin, patientInput("Bed test two")),
    ]);
    const results = await Promise.allSettled(
      [p1, p2].map((p) =>
        createAdmission(admin, {
          patientId: p.id,
          doctorId,
          bedId: bedIds[0],
          reason: "Demo admission",
        }),
      ),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(
      await db.admission.count({
        where: { bedId: bedIds[0], status: { not: "DISCHARGED" } },
      }),
    ).toBe(1);
    expect(
      (await db.bed.findUniqueOrThrow({ where: { id: bedIds[0] } })).status,
    ).toBe("OCCUPIED");
    await expect(changeBed(admin, bedIds[0], "AVAILABLE")).rejects.toThrow();
  });
  it("rejects duplicate active patient admission and rolls back bed state", async () => {
    const p = await savePatient(admin, patientInput("Duplicate admission"));
    await createAdmission(admin, {
      patientId: p.id,
      doctorId,
      bedId: bedIds[1],
      reason: "Demo admission",
    });
    await expect(
      createAdmission(admin, {
        patientId: p.id,
        doctorId,
        bedId: bedIds[2],
        reason: "Duplicate",
      }),
    ).rejects.toThrow();
    expect(
      (await db.bed.findUniqueOrThrow({ where: { id: bedIds[2] } })).status,
    ).toBe("AVAILABLE");
  });
  it("blocks outstanding discharge, records idempotent partial payments and closes atomically", async () => {
    const p = await savePatient(admin, patientInput("Billing journey"));
    const a = await createAdmission(admin, {
      patientId: p.id,
      doctorId,
      bedId: bedIds[3],
      reason: "Demo",
    });
    await prepareDischarge(doctor, a.id, discharge);
    await expect(finaliseDischarge(admin, a.id)).rejects.toThrow(
      "Create an admission bill",
    );
    const b = await createBill(admin, {
      patientId: p.id,
      admissionId: a.id,
      items: invoiceItems,
    });
    expect(b.total).toBe(20000);
    await expect(finaliseDischarge(admin, a.id)).rejects.toThrow("outstanding");
    const payment = { amount: 5000, mode: "CASH", requestKey: randomUUID() };
    const first = await recordPayment(admin, b.id, payment);
    const retry = await recordPayment(admin, b.id, payment);
    expect(first.id).toBe(retry.id);
    expect(
      (await db.bill.findUniqueOrThrow({ where: { id: b.id } })).status,
    ).toBe("PARTIALLY_PAID");
    await expect(
      editBill(admin, b.id, {
        items: [{ ...invoiceItems[0], unitPrice: 1000 }],
      }),
    ).rejects.toThrow("less than payments");
    await expect(
      recordPayment(admin, b.id, {
        amount: 15001,
        mode: "CASH",
        requestKey: randomUUID(),
      }),
    ).rejects.toThrow();
    const results = await Promise.allSettled(
      [1, 2].map(() =>
        recordPayment(admin, b.id, {
          amount: 15000,
          mode: "CASH",
          requestKey: randomUUID(),
        }),
      ),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const paid = await db.bill.findUniqueOrThrow({ where: { id: b.id } });
    expect(paid.paid).toBe(20000);
    expect(paid.status).toBe("PAID");
    const closed = await finaliseDischarge(admin, a.id);
    expect(closed.finalisedAt).not.toBeNull();
    expect(
      (await db.bed.findUniqueOrThrow({ where: { id: a.bedId } })).status,
    ).toBe("AVAILABLE");
    expect(
      (await db.admission.findUniqueOrThrow({ where: { id: a.id } })).status,
    ).toBe("DISCHARGED");
    await expect(finaliseDischarge(admin, a.id)).rejects.toThrow("closed");
    await expect(
      createBill(admin, {
        patientId: p.id,
        admissionId: a.id,
        items: invoiceItems,
      }),
    ).rejects.toThrow("closed");
    await expect(
      editBill(admin, b.id, { items: invoiceItems }),
    ).rejects.toThrow("closed");
    const history = await patientDetail(admin, p.id);
    expect(history.admissions[0].status).toBe("DISCHARGED");
  });
  it("serializes concurrent new billing and discharge", async () => {
    const p = await savePatient(admin, patientInput("Closing race"));
    const a = await createAdmission(admin, {
      patientId: p.id,
      doctorId,
      bedId: bedIds[4],
      reason: "Demo",
    });
    await createBill(admin, {
      patientId: p.id,
      admissionId: a.id,
      items: [{ ...invoiceItems[0], unitPrice: 0 }],
    });
    await prepareDischarge(admin, a.id, discharge);
    await Promise.allSettled([
      finaliseDischarge(admin, a.id),
      createBill(admin, {
        patientId: p.id,
        admissionId: a.id,
        items: invoiceItems,
      }),
    ]);
    const saved = await db.admission.findUniqueOrThrow({
      where: { id: a.id },
      include: { bills: true },
    });
    if (saved.status === "DISCHARGED")
      expect(saved.bills.every((b) => b.total === b.paid)).toBe(true);
    else expect(saved.bills.some((b) => b.total > b.paid)).toBe(true);
  });
});
