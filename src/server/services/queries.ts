import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "../db";
import { assigned, authorize, type Actor } from "../auth";
import {
  can,
  ensure,
  hospitalDate,
  hospitalDay,
  validSlot,
} from "@/lib/domain";
const patientSummary = { id: true, name: true, uhid: true, phone: true };
const doctorSummary = { id: true, name: true };
const bedInclude = { room: { include: { ward: true } } };
export async function billingAppointments(actor: Actor) {
  authorize(actor, "billing");
  return {
    data: await db.appointment.findMany({
      select: { id: true, patientId: true, startsAt: true },
      orderBy: { startsAt: "desc" },
      take: 100,
    }),
  };
}
export function patientScope(actor: Actor): Prisma.PatientWhereInput {
  if (actor.role === "DOCTOR")
    return {
      OR: [
        { appointments: { some: { doctorId: actor.doctorId ?? "none" } } },
        { admissions: { some: { doctorId: actor.doctorId ?? "none" } } },
      ],
    };
  if (actor.role === "NURSE")
    return { admissions: { some: { status: { not: "DISCHARGED" } } } };
  return {};
}
const doctorScope = (actor: Actor) =>
  actor.role === "DOCTOR" ? { doctorId: actor.doctorId ?? "none" } : {};
export async function patientDetail(actor: Actor, id: string) {
  authorize(actor, "patients");
  const patient = await db.patient.findFirst({
    where: { id, ...patientScope(actor) },
  });
  ensure(patient, "Patient not found.", 404);
  const scope = doctorScope(actor);
  const [appointments, consultations, admissions, bills] = await Promise.all([
    can(actor.role, "appointments")
      ? db.appointment.findMany({
          where: { patientId: id, ...scope },
          include: { doctor: { select: doctorSummary } },
          orderBy: { startsAt: "desc" },
          take: 100,
        })
      : [],
    can(actor.role, "consultations")
      ? db.consultation.findMany({
          where: { patientId: id, ...scope },
          include: { prescriptions: true, doctor: { select: doctorSummary } },
          orderBy: { createdAt: "desc" },
          take: 100,
        })
      : [],
    db.admission.findMany({
      where: {
        patientId: id,
        ...scope,
        ...(actor.role === "NURSE" ? { status: { not: "DISCHARGED" } } : {}),
      },
      include: {
        bed: { include: bedInclude },
        doctor: { select: doctorSummary },
        discharge: can(actor.role, "discharge"),
      },
      orderBy: { admittedAt: "desc" },
      take: 100,
    }),
    can(actor.role, "billing")
      ? db.bill.findMany({
          where: { patientId: id },
          orderBy: { createdAt: "desc" },
          take: 100,
        })
      : [],
  ]);
  return { ...patient, appointments, consultations, admissions, bills };
}
export async function listRecords(
  actor: Actor,
  resource: string,
  params: URLSearchParams,
) {
  const page = Math.floor(
    Math.max(1, Math.min(10000, Number(params.get("page")) || 1)),
  );
  const take = Math.floor(
    Math.max(1, Math.min(100, Number(params.get("limit")) || 20)),
  );
  const skip = (page - 1) * take;
  const q = (params.get("q") ?? "").slice(0, 200);
  const status = params.get("status") || undefined;
  const doctorId =
    actor.role === "DOCTOR"
      ? (actor.doctorId ?? "none")
      : params.get("doctorId") || undefined;
  const departmentId = params.get("departmentId") || undefined;
  const date = params.get("date");
  const from = params.get("from");
  const to = params.get("to");
  if (date) z.iso.date().parse(date);
  if (from) z.iso.date().parse(from);
  if (to) z.iso.date().parse(to);
  ensure(!from || !to || from <= to, "End date must follow start date.", 422);
  const dateFilter = date
    ? hospitalDay(date)
    : from || to
      ? {
          ...(from ? { gte: hospitalDay(from).gte } : {}),
          ...(to ? { lt: hospitalDay(to).lt } : {}),
        }
      : undefined;
  const patientSearch = q
    ? {
        OR: [
          { name: { contains: q, mode: "insensitive" as const } },
          { phone: { contains: q } },
          ...(Number(q.replace("WD-", ""))
            ? [{ uhid: Number(q.replace("WD-", "")) }]
            : []),
        ],
      }
    : {};
  if (resource === "patients") {
    authorize(actor, "patients");
    const where: Prisma.PatientWhereInput = {
      AND: [patientScope(actor), patientSearch],
    };
    const [data, total] = await Promise.all([
      db.patient.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: "desc" },
      }),
      db.patient.count({ where }),
    ]);
    return { data, total, page, take };
  }
  if (resource === "appointments") {
    authorize(actor, "appointments");
    const where: Prisma.AppointmentWhereInput = {
      doctorId,
      departmentId,
      startsAt: dateFilter,
      patient: patientSearch,
      ...(status
        ? { status: status as Prisma.EnumAppointmentStatusFilter }
        : {}),
    };
    const [data, total] = await Promise.all([
      db.appointment.findMany({
        where,
        skip,
        take,
        orderBy: { startsAt: "desc" },
        include: {
          patient: { select: patientSummary },
          doctor: { select: doctorSummary },
          department: true,
          consultation: { select: { id: true } },
        },
      }),
      db.appointment.count({ where }),
    ]);
    return { data, total, page, take };
  }
  if (resource === "consultations") {
    authorize(actor, "consultations");
    const where = { doctorId, patient: patientSearch };
    const [data, total] = await Promise.all([
      db.consultation.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: "desc" },
        include: {
          patient: { select: patientSummary },
          doctor: { select: doctorSummary },
          prescriptions: true,
        },
      }),
      db.consultation.count({ where }),
    ]);
    return { data, total, page, take };
  }
  if (resource === "admissions") {
    authorize(actor, "admissions");
    const where: Prisma.AdmissionWhereInput = {
      ...(actor.role === "NURSE"
        ? { AND: [{ status: { not: "DISCHARGED" } }] }
        : {}),
      doctorId,
      departmentId,
      patient: patientSearch,
      admittedAt: dateFilter,
      ...(params.get("active") === "true"
        ? { status: { not: "DISCHARGED" as const } }
        : {}),
      ...(status ? { status: status as Prisma.EnumAdmissionStatusFilter } : {}),
      ...(params.get("wardId")
        ? { bed: { room: { wardId: params.get("wardId")! } } }
        : {}),
    };
    const [data, total] = await Promise.all([
      db.admission.findMany({
        where,
        skip,
        take,
        orderBy: { admittedAt: "desc" },
        include: {
          patient: { select: patientSummary },
          doctor: { select: doctorSummary },
          bed: { include: bedInclude },
          bills: { select: { id: true, total: true, paid: true } },
          discharge: can(actor.role, "discharge"),
        },
      }),
      db.admission.count({ where }),
    ]);
    return { data, total, page, take };
  }
  if (resource === "bills") {
    authorize(actor, "billing");
    const where: Prisma.BillWhereInput = {
      patient: patientSearch,
      ...(status ? { status: status as Prisma.EnumPaymentStatusFilter } : {}),
      createdAt: dateFilter,
      ...(params.get("outstanding") === "true"
        ? { status: { not: "PAID" as const } }
        : {}),
    };
    const [data, total] = await Promise.all([
      db.bill.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: "desc" },
        include: { patient: { select: patientSummary } },
      }),
      db.bill.count({ where }),
    ]);
    return { data, total, page, take };
  }
  if (resource === "beds") {
    authorize(actor, "beds");
    const location: Prisma.BedWhereInput = {
      ...(params.get("wardId")
        ? { room: { wardId: params.get("wardId")! } }
        : {}),
      roomId: params.get("roomId") || undefined,
    };
    const filter = status
      ? z
          .enum(["AVAILABLE", "OCCUPIED", "CLEANING", "MAINTENANCE"])
          .parse(status)
      : undefined;
    const byStatus = db.bed.groupBy({
      by: ["status"],
      where: location,
      _count: true,
    });
    // Keep the page and all location counts on the same database snapshot.
    const [data, groups] = await db.$transaction(
      [
        db.bed.findMany({
          where: { ...location, status: filter },
          skip,
          take,
          orderBy: [{ number: "asc" }, { id: "asc" }],
          include: bedInclude,
        }),
        byStatus,
      ],
      { isolationLevel: "RepeatableRead" },
    );
    const counts = { AVAILABLE: 0, OCCUPIED: 0, CLEANING: 0, MAINTENANCE: 0 };
    for (const group of groups) counts[group.status] = group._count;
    const total = filter
      ? counts[filter]
      : Object.values(counts).reduce((sum, n) => sum + n, 0);
    return { data, total, page, take, counts };
  }
  if (resource === "doctors") {
    const where = {
      departmentId,
      ...(q ? { name: { contains: q, mode: "insensitive" as const } } : {}),
    };
    const [data, total] = await Promise.all([
      db.doctor.findMany({
        where,
        skip,
        take,
        include: { department: true, availability: true },
        orderBy: { name: "asc" },
      }),
      db.doctor.count({ where }),
    ]);
    return { data, total, page, take };
  }
  if (resource === "departments")
    return {
      data: await db.department.findMany({
        take: 100,
        orderBy: { name: "asc" },
      }),
      page: 1,
      total: await db.department.count(),
      take: 100,
    };
  if (resource === "wards")
    return {
      data: await db.ward.findMany({
        take: 100,
        include: { rooms: true },
        orderBy: { name: "asc" },
      }),
      page: 1,
      total: await db.ward.count(),
      take: 100,
    };
  if (resource === "rooms")
    return {
      data: await db.room.findMany({
        take: 100,
        include: { ward: true },
        orderBy: { number: "asc" },
      }),
      page: 1,
      total: await db.room.count(),
      take: 100,
    };
  if (resource === "users") {
    authorize(actor, "settings");
    return {
      data: await db.user.findMany({
        skip,
        take,
        select: { id: true, name: true, email: true, role: true, active: true },
        orderBy: { name: "asc" },
      }),
      total: await db.user.count(),
      page,
      take,
    };
  }
  if (resource === "discharges") {
    authorize(actor, "discharge");
    const where: Prisma.DischargeWhereInput = {
      admission: { doctorId, departmentId, patient: patientSearch },
      ...(dateFilter ? { finalisedAt: dateFilter } : {}),
      ...(params.get("finalised") === "true"
        ? { finalisedAt: dateFilter ?? { not: null } }
        : {}),
    };
    const [data, total] = await Promise.all([
      db.discharge.findMany({
        where,
        skip,
        take,
        include: {
          admission: {
            include: {
              patient: { select: patientSummary },
              doctor: { select: doctorSummary },
            },
          },
        },
        orderBy: { finalisedAt: "desc" },
      }),
      db.discharge.count({ where }),
    ]);
    return { data, total, page, take };
  }
  ensure(false, "Resource not found.", 404);
}
export async function recordDetail(actor: Actor, resource: string, id: string) {
  if (resource === "patients") return patientDetail(actor, id);
  if (resource === "bills") {
    authorize(actor, "billing");
    const record = await db.bill.findUnique({
      where: { id },
      include: {
        items: true,
        payments: { orderBy: { createdAt: "desc" } },
        patient: true,
        admission: { include: { bed: { include: bedInclude } } },
        appointment: true,
      },
    });
    ensure(record, "Bill not found.", 404);
    return record;
  }
  if (resource === "appointments") {
    authorize(actor, "appointments");
    const record = await db.appointment.findUnique({
      where: { id },
      include: {
        patient: true,
        doctor: { select: doctorSummary },
        consultation: can(actor.role, "consultations"),
      },
    });
    ensure(record, "Appointment not found.", 404);
    assigned(actor, record.doctorId);
    return record;
  }
  if (resource === "consultations") {
    authorize(actor, "consultations");
    const record = await db.consultation.findUnique({
      where: { id },
      include: {
        patient: true,
        doctor: { select: doctorSummary },
        prescriptions: true,
      },
    });
    ensure(record, "Consultation not found.", 404);
    assigned(actor, record.doctorId);
    return record;
  }
  if (resource === "admissions") {
    authorize(actor, "admissions");
    const record = await db.admission.findUnique({
      where: { id },
      include: {
        patient: true,
        doctor: { select: doctorSummary },
        bed: { include: bedInclude },
        bills: { select: { id: true, number: true, total: true, paid: true } },
        discharge: can(actor.role, "discharge"),
      },
    });
    ensure(record, "Admission not found.", 404);
    ensure(
      actor.role !== "NURSE" || record.status !== "DISCHARGED",
      "Admission not found.",
      404,
    );
    assigned(actor, record.doctorId);
    return record;
  }
  if (resource === "discharges") {
    authorize(actor, "discharge");
    const record = await db.discharge.findUnique({
      where: { id },
      include: {
        admission: {
          include: {
            patient: true,
            doctor: { select: doctorSummary },
            bed: { include: bedInclude },
          },
        },
      },
    });
    ensure(record, "Discharge not found.", 404);
    assigned(actor, record.admission.doctorId);
    return record;
  }
  ensure(false, "Resource not found.", 404);
}
export async function slots(doctorId: string, date: string) {
  ensure(/^\d{4}-\d{2}-\d{2}$/.test(date), "Choose a valid date.", 422);
  const doctor = await db.doctor.findUnique({
    where: { id: doctorId },
    include: { availability: true, department: true },
  });
  ensure(doctor?.active && doctor.department.active, "Doctor is unavailable.");
  const booked = await db.appointment.findMany({
    where: {
      doctorId,
      startsAt: hospitalDay(date),
      status: { not: "CANCELLED" },
    },
    select: { startsAt: true },
  });
  const used = new Set(booked.map((a) => a.startsAt.toISOString()));
  const result: string[] = [];
  const start = hospitalDay(date).gte;
  for (let minute = 0; minute < 1440; minute += 1) {
    const instant = new Date(start.getTime() + minute * 60000);
    if (
      validSlot(instant, doctor.availability) &&
      !used.has(instant.toISOString())
    )
      result.push(instant.toISOString());
  }
  return { data: result };
}
export async function dashboard(actor: Actor) {
  const scope = doctorScope(actor);
  const date = hospitalDate();
  const [
    patients,
    appointments,
    admissions,
    available,
    occupied,
    dues,
    schedule,
    recent,
    wards,
    activity,
    pending,
    outstanding,
  ] = await Promise.all([
    db.patient.count({ where: patientScope(actor) }),
    can(actor.role, "appointments")
      ? db.appointment.count({
          where: { ...scope, startsAt: hospitalDay(date) },
        })
      : 0,
    db.admission.count({ where: { ...scope, status: { not: "DISCHARGED" } } }),
    db.bed.count({ where: { status: "AVAILABLE" } }),
    db.bed.count({ where: { status: "OCCUPIED" } }),
    can(actor.role, "billing")
      ? db.bill.aggregate({ _sum: { total: true, paid: true } })
      : null,
    can(actor.role, "appointments")
      ? db.appointment.findMany({
          where: { ...scope, startsAt: hospitalDay(date) },
          include: {
            patient: { select: patientSummary },
            doctor: { select: doctorSummary },
          },
          orderBy: { startsAt: "asc" },
          take: 8,
        })
      : [],
    db.admission.findMany({
      where: {
        ...scope,
        ...(actor.role === "NURSE"
          ? { status: { not: "DISCHARGED" as const } }
          : {}),
      },
      include: {
        patient: { select: patientSummary },
        bed: { include: bedInclude },
      },
      orderBy: { admittedAt: "desc" },
      take: 5,
    }),
    db.ward.findMany({
      include: { rooms: { include: { beds: { select: { status: true } } } } },
      take: 100,
    }),
    actor.role === "ADMIN"
      ? db.auditLog.findMany({
          take: 7,
          orderBy: { createdAt: "desc" },
          include: { actor: { select: { name: true } } },
        })
      : [],
    db.admission.findMany({
      where: { ...scope, status: "DISCHARGE_PENDING" },
      include: { patient: { select: patientSummary } },
      take: 8,
    }),
    can(actor.role, "billing")
      ? db.bill.findMany({
          where: { status: { not: "PAID" } },
          include: { patient: { select: patientSummary } },
          orderBy: { createdAt: "asc" },
          take: 5,
        })
      : [],
  ]);
  return {
    patients,
    appointments,
    admissions,
    available,
    occupied,
    dues: dues ? (dues._sum.total ?? 0) - (dues._sum.paid ?? 0) : null,
    schedule,
    recent,
    wards,
    activity,
    pending,
    outstanding,
  };
}
