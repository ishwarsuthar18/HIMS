import type { Prisma } from "@prisma/client";
import { db } from "../db";
import { assigned, authorize, type Actor } from "../auth";
import { ensure, money, paymentStatus, totals } from "@/lib/domain";
import {
  billSchema,
  billEditSchema,
  dischargeSchema,
  paymentSchema,
} from "@/schemas";
import { audit, lockAdmission } from "./clinical";
async function lockBill(tx: Prisma.TransactionClient, id: string) {
  const initial = await tx.bill.findUnique({ where: { id } });
  ensure(initial, "Bill not found.", 404);
  if (initial.admissionId) await lockAdmission(tx, initial.admissionId);
  await tx.$queryRaw`SELECT "id" FROM "Bill" WHERE "id"=${id} FOR UPDATE`;
  return tx.bill.findUniqueOrThrow({ where: { id } });
}
export async function createBill(actor: Actor, input: unknown) {
  authorize(actor, "billingWrite");
  const data = billSchema.parse(input);
  const amounts = totals(data.items, data.discount, data.taxBps);
  return db.$transaction(async (tx) => {
    if (data.admissionId) {
      const admission = await lockAdmission(tx, data.admissionId);
      ensure(
        admission.patientId === data.patientId,
        "Admission belongs to another patient.",
        422,
      );
    }
    if (data.appointmentId) {
      const appointment = await tx.appointment.findUnique({
        where: { id: data.appointmentId },
      });
      ensure(
        appointment?.patientId === data.patientId,
        "Appointment belongs to another patient.",
        422,
      );
    }
    const { items, ...rest } = data;
    const bill = await tx.bill.create({
      data: {
        ...rest,
        ...amounts,
        status: paymentStatus(amounts.total, 0),
        items: { create: items },
      },
      include: { items: true },
    });
    await audit(tx, actor, "BILL_CREATED", bill.id);
    return bill;
  });
}
export async function editBill(actor: Actor, id: string, input: unknown) {
  authorize(actor, "billingWrite");
  const data = billEditSchema.parse(input);
  const amounts = totals(data.items, data.discount, data.taxBps);
  return db.$transaction(async (tx) => {
    const bill = await lockBill(tx, id);
    ensure(
      amounts.total >= bill.paid,
      "Total cannot be less than payments already recorded.",
    );
    await tx.billItem.deleteMany({ where: { billId: id } });
    const result = await tx.bill.update({
      where: { id },
      data: {
        ...amounts,
        status: paymentStatus(amounts.total, bill.paid),
        items: { create: data.items },
      },
      include: { items: true },
    });
    await audit(tx, actor, "BILL_UPDATED", id);
    return result;
  });
}
export async function recordPayment(actor: Actor, id: string, input: unknown) {
  authorize(actor, "billingWrite");
  const data = paymentSchema.parse(input);
  return db.$transaction(async (tx) => {
    const bill = await lockBill(tx, id);
    const prior = await tx.payment.findUnique({
      where: { requestKey: data.requestKey },
    });
    if (prior) {
      ensure(
        prior.billId === id &&
          prior.amount === data.amount &&
          prior.mode === data.mode &&
          prior.reference === data.reference,
        "Payment request key was reused with different details.",
      );
      return prior;
    }
    const paid = bill.paid + data.amount;
    const status = paymentStatus(bill.total, paid);
    const payment = await tx.payment.create({
      data: { ...data, billId: id, recordedById: actor.id },
    });
    await tx.bill.update({ where: { id }, data: { paid, status } });
    await audit(tx, actor, "PAYMENT_RECORDED", payment.id);
    return payment;
  });
}
export async function prepareDischarge(
  actor: Actor,
  id: string,
  input: unknown,
) {
  authorize(actor, "dischargePrepare");
  const data = dischargeSchema.parse(input);
  return db.$transaction(async (tx) => {
    const admission = await lockAdmission(tx, id);
    assigned(actor, admission.doctorId);
    const details = {
      ...data,
      followUpDate: data.followUpDate ? new Date(data.followUpDate) : null,
    };
    const discharge = await tx.discharge.upsert({
      where: { admissionId: id },
      create: { ...details, admissionId: id },
      update: details,
    });
    await tx.admission.update({
      where: { id },
      data: { status: "DISCHARGE_PENDING" },
    });
    await audit(tx, actor, "DISCHARGE_PREPARED", id);
    return discharge;
  });
}
export async function finaliseDischarge(actor: Actor, id: string) {
  authorize(actor, "dischargeFinalise");
  return db.$transaction(async (tx) => {
    const admission = await lockAdmission(tx, id);
    ensure(
      admission.status === "DISCHARGE_PENDING",
      "Prepare the discharge summary first.",
    );
    const summary = await tx.discharge.findUnique({
      where: { admissionId: id },
    });
    ensure(
      summary && !summary.finalisedAt,
      "A valid discharge summary is required.",
    );
    const bills = await tx.bill.findMany({ where: { admissionId: id } });
    ensure(bills.length > 0, "Create an admission bill before discharge.");
    const outstanding = bills.reduce((sum, b) => sum + b.total - b.paid, 0);
    ensure(
      outstanding === 0,
      `Discharge blocked: ${money(outstanding)} remains outstanding.`,
    );
    const now = new Date();
    const discharge = await tx.discharge.update({
      where: { admissionId: id },
      data: { finalisedAt: now, finalisedById: actor.id },
    });
    await tx.admission.update({
      where: { id },
      data: { status: "DISCHARGED", dischargedAt: now },
    });
    await tx.bed.update({
      where: { id: admission.bedId },
      data: { status: "AVAILABLE" },
    });
    await audit(tx, actor, "DISCHARGE_FINALISED", id);
    return discharge;
  });
}
