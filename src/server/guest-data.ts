import {
  departments as departmentNames,
  doctors as doctorNames,
  names,
} from "@/lib/demo-names";
import { hospitalDate } from "@/lib/domain";

// Construct every guest response from fictional examples, independent of staff records.
export function guestData() {
  const today = hospitalDate();
  const at = (hour: number, yesterday = false) =>
    new Date(
      Date.parse(today + "T00:00:00+05:30") +
        (hour - (yesterday ? 24 : 0)) * 3600000,
    ).toISOString();
  const patients = names.map((name, i) => ({
    id: "patient-" + i,
    name,
    uhid: i + 1,
    dob: 1980 + i + "-03-12",
    gender: i % 2 ? "FEMALE" : "MALE",
    phone: String(9000010000 + i),
    address: i + 1 + " Demo Lane, Fictional Nagar",
    emergencyName: "Demo Contact " + (i + 1),
    emergencyPhone: String(9000020000 + i),
    bloodGroup: i % 2 ? "O+" : "B+",
  }));
  const departments = departmentNames.map((name, i) => ({
    id: "dept-" + i,
    name,
    active: true,
    description: "Demo department",
  }));
  const doctors = doctorNames.map((name, i) => {
    const department = departments[i % departments.length];
    return {
      id: "doctor-" + i,
      name,
      department,
      departmentId: department.id,
      speciality: department.name,
      phone: String(9000001000 + i),
      active: true,
      fee: 50000 + 10000 * i,
      userId: null,
      availability: Array.from({ length: 7 }, (_, day) => ({
        day,
        startMinute: 540,
        endMinute: 1080,
        slotMinutes: 30,
      })),
    };
  });
  const wards = ["General ward", "Private wing", "Observation ward"].map(
    (name, i) => ({
      id: "ward-" + i,
      name,
      type: ["GENERAL", "PRIVATE", "OBSERVATION"][i],
      description: "Demo ward",
    }),
  );
  const rooms = wards.flatMap((ward, i) =>
    [1, 2].map((n) => ({
      id: ward.id + "-" + n,
      ward,
      wardId: ward.id,
      number: String((i + 1) * 100 + n),
      type: i === 1 ? "PRIVATE" : "SHARED",
    })),
  );
  const beds = rooms.flatMap((room, i) =>
    Array.from({ length: 5 }, (_, j) => ({
      id: room.id + "-" + j,
      room,
      roomId: room.id,
      number: room.number + "-" + (j + 1),
      dailyRate: room.type === "PRIVATE" ? 250000 : 120000,
      status:
        i === 0 && j < 3
          ? "OCCUPIED"
          : i === 2 && j === 0
            ? "CLEANING"
            : i === 4 && j === 0
              ? "MAINTENANCE"
              : "AVAILABLE",
    })),
  );
  const appointments = [
    "COMPLETED",
    "COMPLETED",
    "COMPLETED",
    "COMPLETED",
    "CHECKED_IN",
    "CONFIRMED",
    "BOOKED",
    "CANCELLED",
  ].map((status, i) => {
    const patient = patients[i],
      doctor = doctors[i % 3];
    return {
      id: "visit-" + i,
      patient,
      patientId: patient.id,
      doctor,
      doctorId: doctor.id,
      department: doctor.department,
      departmentId: doctor.departmentId,
      startsAt: at(9 + (i % 4), i < 4),
      status,
      reason: "Fictional evaluation visit",
      consultation: i < 4 ? { id: "consult-" + i } : null,
    };
  });
  const consultations = appointments.slice(0, 4).map((visit, i) => ({
    id: "consult-" + i,
    patient: visit.patient,
    patientId: visit.patientId,
    doctor: visit.doctor,
    doctorId: visit.doctorId,
    createdAt: at(9.5 + i, true),
    symptoms: "Demo symptom record",
    diagnosis: "Fictional observation record",
    notes: "Evaluation data only",
    advice: "Demo follow-up",
    prescriptions: [],
  }));
  const stays = consultations.map((c, i) => ({
    id: "stay-" + i,
    number: i + 1,
    patient: c.patient,
    patientId: c.patientId,
    doctor: c.doctor,
    doctorId: c.doctorId,
    departmentId: c.doctor.departmentId,
    bed: beds[i],
    bedId: beds[i].id,
    dailyRate: beds[i].dailyRate,
    admittedAt: at(10 + i, true),
    dischargedAt: i === 3 ? at(8) : null,
    reason: "Fictional observation admission",
    status: ["ADMITTED", "ADMITTED", "DISCHARGE_PENDING", "DISCHARGED"][i],
  }));
  const bills = stays.map((admission, i) => {
    const total = admission.dailyRate + admission.doctor.fee,
      paid = i === 0 ? 0 : i === 1 ? 60000 : total;
    return {
      id: "bill-" + i,
      number: i + 1,
      admission,
      admissionId: admission.id,
      patient: admission.patient,
      patientId: admission.patientId,
      appointmentId: null,
      createdAt: at(16, true),
      subtotal: total,
      discount: 0,
      tax: 0,
      taxBps: 0,
      total,
      paid,
      status:
        paid === 0 ? "UNPAID" : paid === total ? "PAID" : "PARTIALLY_PAID",
      items: [
        {
          category: "ROOM",
          description: "Observation bed",
          quantity: 1,
          unitPrice: admission.dailyRate,
        },
        {
          category: "CONSULTATION",
          description: "Consultation",
          quantity: 1,
          unitPrice: admission.doctor.fee,
        },
      ],
      payments: paid
        ? [
            {
              id: "payment-" + i,
              amount: paid,
              mode: "CASH",
              reference: "Demo",
              createdAt: at(17, true),
            },
          ]
        : [],
    };
  });
  const discharges = stays
    .slice(2)
    .map((admission, i) => ({
      id: "summary-" + i,
      admission,
      admissionId: admission.id,
      diagnosis: "Fictional observation complete",
      summary: "Demonstration discharge summary. No clinical use.",
      advice: "Demo follow-up",
      followUpDate: null,
      finalisedAt: admission.dischargedAt,
    }));
  const admissions = stays.map((a) => ({
    ...a,
    bills: bills.filter((b) => b.admissionId === a.id),
    discharge: discharges.find((d) => d.admissionId === a.id) ?? null,
  }));
  const schedule = appointments.filter(
    (a) => hospitalDate(new Date(a.startsAt)) === today,
  );
  const dashboard = {
    patients: patients.length,
    appointments: schedule.length,
    schedule,
    admissions: stays.filter((a) => !a.dischargedAt).length,
    available: beds.filter((b) => b.status === "AVAILABLE").length,
    occupied: beds.filter((b) => b.status === "OCCUPIED").length,
    dues: bills.reduce((sum, b) => sum + b.total - b.paid, 0),
    outstanding: bills.filter((b) => b.paid < b.total),
    recent: stays.slice().reverse(),
    pending: stays.filter((a) => a.status === "DISCHARGE_PENDING"),
    activity: [],
    wards: wards.map((w) => ({
      ...w,
      rooms: rooms
        .filter((r) => r.wardId === w.id)
        .map((r) => ({ ...r, beds: beds.filter((b) => b.roomId === r.id) })),
    })),
  };
  return {
    dashboard,
    lists: {
      patients,
      doctors,
      departments,
      wards,
      rooms,
      beds,
      appointments,
      consultations,
      admissions,
      bills,
      discharges,
    },
  };
}
