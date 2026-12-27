import { Prisma } from "@prisma/client";
import { db } from "../db";
import { assigned, authorize, type Actor } from "../auth";
import { ensure, transition, validSlot } from "@/lib/domain";
import {
  admissionSchema,
  appointmentSchema,
  consultationSchema,
  patientSchema,
} from "@/schemas";
export const audit = (
  tx: Prisma.TransactionClient,
  actor: Actor,
  action: string,
  entityId: string,
) => tx.auditLog.create({ data: { actorId: actor.id, action, entityId } });
export async function lockAdmission(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT "id" FROM "Admission" WHERE "id"=${id} FOR UPDATE`;
  const admission = await tx.admission.findUnique({ where: { id } });
  ensure(admission, "Admission not found.", 404);
  ensure(admission.status !== "DISCHARGED", "This admission is closed.");
  return admission;
}
export async function savePatient(actor: Actor, input: unknown, id?: string) {
  authorize(actor, "patientWrite");
  const data = patientSchema.parse(input);
  return db.$transaction(async (tx) => {
    const patient = id
      ? await tx.patient.update({
          where: { id },
          data: { ...data, dob: new Date(data.dob) },
        })
      : await tx.patient.create({ data: { ...data, dob: new Date(data.dob) } });
    await audit(
      tx,
      actor,
      id ? "PATIENT_UPDATED" : "PATIENT_REGISTERED",
      patient.id,
    );
    return patient;
  });
}
export async function bookAppointment(actor: Actor, input: unknown) {
  authorize(actor, "appointmentWrite");
  const data = appointmentSchema.parse(input);
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Doctor" WHERE "id"=${data.doctorId} FOR UPDATE`;
    const doctor = await tx.doctor.findUnique({
      where: { id: data.doctorId },
      include: { availability: true, department: true },
    });
    ensure(
      doctor?.active && doctor.department.active,
      "Doctor is unavailable.",
    );
    ensure(
      validSlot(new Date(data.startsAt), doctor.availability),
      "Choose a future slot within doctor availability.",
      422,
    );
    const appointment = await tx.appointment.create({
      data: {
        ...data,
        startsAt: new Date(data.startsAt),
        departmentId: doctor.departmentId,
        createdById: actor.id,
      },
    });
    await audit(tx, actor, "APPOINTMENT_BOOKED", appointment.id);
    return appointment;
  });
}
export async function changeAppointment(
  actor: Actor,
  id: string,
  status: string,
) {
  authorize(actor, "appointmentWrite");
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Appointment" WHERE "id"=${id} FOR UPDATE`;
    const appointment = await tx.appointment.findUnique({ where: { id } });
    ensure(appointment, "Appointment not found.", 404);
    transition(appointment.status, status);
    const result = await tx.appointment.update({
      where: { id },
      data: { status: status as "CONFIRMED" | "CHECKED_IN" | "CANCELLED" },
    });
    await audit(tx, actor, `APPOINTMENT_${status}`, id);
    return result;
  });
}
export async function completeConsultation(actor: Actor, input: unknown) {
  authorize(actor, "consultationWrite");
  const data = consultationSchema.parse(input);
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Appointment" WHERE "id"=${data.appointmentId} FOR UPDATE`;
    const appointment = await tx.appointment.findUnique({
      where: { id: data.appointmentId },
    });
    ensure(appointment, "Appointment not found.", 404);
    assigned(actor, appointment.doctorId);
    ensure(
      appointment.status === "CHECKED_IN",
      "Check in the patient before completing a consultation.",
    );
    const { prescriptions, ...details } = data;
    const consultation = await tx.consultation.create({
      data: {
        ...details,
        patientId: appointment.patientId,
        doctorId: appointment.doctorId,
        prescriptions: { create: prescriptions },
      },
      include: { prescriptions: true },
    });
    await tx.appointment.update({
      where: { id: appointment.id },
      data: { status: "COMPLETED" },
    });
    await audit(tx, actor, "CONSULTATION_COMPLETED", consultation.id);
    return consultation;
  });
}
export async function createAdmission(actor: Actor, input: unknown) {
  authorize(actor, "admissionWrite");
  const data = admissionSchema.parse(input);
  return db.$transaction(async (tx) => {
    const doctor = await tx.doctor.findUnique({
      where: { id: data.doctorId },
      include: { department: true },
    });
    ensure(
      doctor?.active && doctor.department.active,
      "Doctor is unavailable.",
    );
    if (data.consultationId) {
      const c = await tx.consultation.findUnique({
        where: { id: data.consultationId },
      });
      ensure(
        c?.patientId === data.patientId,
        "Consultation belongs to another patient.",
        422,
      );
    }
    const admittedAt = data.admittedAt ? new Date(data.admittedAt) : new Date();
    ensure(
      admittedAt.getTime() <= Date.now() + 60000 &&
        admittedAt.getTime() >= Date.now() - 86400000,
      "Admission time must be within the last 24 hours.",
      422,
    );
    const allocated = await tx.bed.updateMany({
      where: { id: data.bedId, status: "AVAILABLE" },
      data: { status: "OCCUPIED" },
    });
    ensure(
      allocated.count === 1,
      "This bed is no longer available. Choose another bed.",
    );
    const bed = await tx.bed.findUniqueOrThrow({ where: { id: data.bedId } });
    const admission = await tx.admission.create({
      data: {
        ...data,
        admittedAt,
        departmentId: doctor.departmentId,
        dailyRate: bed.dailyRate,
      },
    });
    await audit(tx, actor, "BED_ALLOCATED", admission.id);
    return admission;
  });
}
export async function changeBed(
  actor: Actor,
  id: string,
  status: "AVAILABLE" | "CLEANING" | "MAINTENANCE",
) {
  authorize(actor, "bedWrite");
  return db.$transaction(async (tx) => {
    const updated = await tx.bed.updateMany({
      where: { id, status: { not: "OCCUPIED" } },
      data: { status },
    });
    ensure(updated.count === 1, "Occupied beds cannot be changed manually.");
    await audit(tx, actor, `BED_${status}`, id);
    return tx.bed.findUniqueOrThrow({ where: { id } });
  });
}
