import "dotenv/config";
import { PrismaClient, Role } from "@prisma/client";
import { hash } from "bcryptjs";
const db = new PrismaClient();
async function main() {
  for (const role of Object.values(Role)) {
    const password = process.env[`DEMO_${role}_PASSWORD`];
    if (
      !password ||
      password.length < 12 ||
      Buffer.byteLength(password, "utf8") > 72
    )
      throw new Error(
        `Set DEMO_${role}_PASSWORD to 12 or more characters and at most 72 UTF-8 bytes.`,
      );
    await db.user.upsert({
      where: { email: `${role.toLowerCase()}@warddesk.example` },
      update: {},
      create: {
        id: `seed-user-${role}`,
        name: `Demo ${role[0] + role.slice(1).toLowerCase()}`,
        email: `${role.toLowerCase()}@warddesk.example`,
        role,
        passwordHash: await hash(password, 12),
      },
    });
  }
  const departments = [
    "General Medicine",
    "Cardiology",
    "Orthopaedics",
    "Dermatology",
    "Paediatrics",
  ];
  for (const [i, name] of departments.entries())
    await db.department.upsert({
      where: { id: `seed-dept-${i}` },
      update: {},
      create: {
        id: `seed-dept-${i}`,
        name,
        description: `Fictional ${name.toLowerCase()} department`,
      },
    });
  const doctors = [
    "Dr. Aditi Mehra",
    "Dr. Kabir Rao",
    "Dr. Neha Sen",
    "Dr. Arjun Shah",
    "Dr. Tara Iyer",
    "Dr. Rohan Dev",
    "Dr. Mira Kapoor",
    "Dr. Vikram Das",
  ];
  for (const [i, name] of doctors.entries())
    await db.doctor.upsert({
      where: { id: `seed-doctor-${i}` },
      update: {},
      create: {
        id: `seed-doctor-${i}`,
        name,
        departmentId: `seed-dept-${i % 5}`,
        speciality: departments[i % 5],
        phone: `90000010${String(i).padStart(2, "0")}`,
        fee: (500 + i * 100) * 100,
        userId: i === 0 ? "seed-user-DOCTOR" : null,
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
  const names = [
    "Aarav Desai",
    "Diya Nair",
    "Ishaan Verma",
    "Anaya Shah",
    "Vihaan Rao",
    "Meera Joshi",
    "Arjun Patel",
    "Saanvi Mehta",
    "Kabir Sethi",
    "Aanya Iyer",
    "Rohan Malhotra",
    "Tara Bhat",
    "Aditya Sen",
    "Mira Das",
    "Dev Kapoor",
    "Nisha Jain",
    "Rahul Bose",
    "Riya Sinha",
    "Kunal Roy",
    "Priya Menon",
    "Amit Kulkarni",
    "Kavya Rao",
    "Varun Shah",
    "Leela Nair",
  ];
  for (const [i, name] of names.entries())
    await db.patient.upsert({
      where: { id: `seed-patient-${i}` },
      update: {},
      create: {
        id: `seed-patient-${i}`,
        name,
        dob: new Date(`${1980 + i}-03-12`),
        gender: i % 2 ? "FEMALE" : "MALE",
        phone: `90000100${String(i).padStart(2, "0")}`,
        address: `${i + 1} Demo Lane, Fictional Nagar`,
        emergencyName: `Demo Contact ${i + 1}`,
        emergencyPhone: `90000200${String(i).padStart(2, "0")}`,
        bloodGroup: i % 2 ? "O+" : "B+",
      },
    });
  for (let w = 0; w < 3; w++) {
    await db.ward.upsert({
      where: { id: `seed-ward-${w}` },
      update: {},
      create: {
        id: `seed-ward-${w}`,
        name: ["General ward", "Private wing", "Observation ward"][w],
        type: ["GENERAL", "PRIVATE", "OBSERVATION"][w],
      },
    });
    for (let r = 0; r < 2; r++) {
      await db.room.upsert({
        where: { id: `seed-room-${w}-${r}` },
        update: {},
        create: {
          id: `seed-room-${w}-${r}`,
          wardId: `seed-ward-${w}`,
          number: `${w + 1}0${r + 1}`,
          type: w === 1 ? "PRIVATE" : "SHARED",
        },
      });
      for (let b = 0; b < 5; b++)
        await db.bed.upsert({
          where: { id: `seed-bed-${w}-${r}-${b}` },
          update: {},
          create: {
            id: `seed-bed-${w}-${r}-${b}`,
            roomId: `seed-room-${w}-${r}`,
            number: `${w + 1}${r + 1}-${b + 1}`,
            dailyRate: (w === 1 ? 2500 : 1200) * 100,
          },
        });
    }
  }
  // Scenarios are inserted atomically once. Re-running never resets reviewer work.
  for (let i = 0; i < 8; i++)
    await db.$transaction(async (tx) => {
      if (
        await tx.appointment.findUnique({
          where: { id: `seed-appointment-${i}` },
        })
      )
        return;
      const startsAt = new Date();
      startsAt.setUTCDate(startsAt.getUTCDate() - (i < 4 ? 1 : 0));
      startsAt.setUTCHours(4 + Math.floor(i / 2), i % 2 ? 30 : 0, 0, 0);
      const status =
        i < 4
          ? "COMPLETED"
          : i === 4
            ? "CHECKED_IN"
            : i === 5
              ? "CONFIRMED"
              : i === 6
                ? "BOOKED"
                : "CANCELLED";
      await tx.appointment.create({
        data: {
          id: `seed-appointment-${i}`,
          patientId: `seed-patient-${i}`,
          doctorId: `seed-doctor-${i % 3}`,
          departmentId: `seed-dept-${i % 3}`,
          startsAt,
          reason: "Fictional evaluation visit",
          status,
          createdById: "seed-user-RECEPTION",
        },
      });
      if (i < 4)
        await tx.consultation.create({
          data: {
            id: `seed-consultation-${i}`,
            appointmentId: `seed-appointment-${i}`,
            patientId: `seed-patient-${i}`,
            doctorId: `seed-doctor-${i % 3}`,
            symptoms: "Demo symptom record",
            diagnosis: "Fictional observation record",
            notes: "Evaluation data only.",
            advice: "Demo follow-up instructions",
            prescriptions: {
              create: {
                medicine: "Demo medicine",
                dosage: "Demo dose",
                frequency: "Demo frequency",
                duration: "Demo duration",
                instructions: "Fictional prescription; not for use.",
              },
            },
          },
        });
    });
  for (let i = 0; i < 4; i++)
    await db.$transaction(async (tx) => {
      if (
        await tx.admission.findUnique({ where: { id: `seed-admission-${i}` } })
      )
        return;
      const bedId = `seed-bed-0-0-${i}`;
      const closed = i === 3;
      const admittedAt = new Date(Date.now() - 86400000);
      await tx.admission.create({
        data: {
          id: `seed-admission-${i}`,
          patientId: `seed-patient-${i}`,
          doctorId: `seed-doctor-${i % 3}`,
          departmentId: `seed-dept-${i % 3}`,
          bedId,
          dailyRate: 120000,
          consultationId: `seed-consultation-${i}`,
          admittedAt,
          reason: "Fictional observation admission",
          status: closed
            ? "DISCHARGED"
            : i === 2
              ? "DISCHARGE_PENDING"
              : "ADMITTED",
          dischargedAt: closed ? new Date() : null,
        },
      });
      if (!closed) {
        const result = await tx.bed.updateMany({
          where: { id: bedId, status: "AVAILABLE" },
          data: { status: "OCCUPIED" },
        });
        if (result.count !== 1)
          throw new Error("Seed scenario bed is already in use.");
      }
      const paid = i === 0 ? 0 : i === 1 ? 60000 : 170000;
      await tx.bill.create({
        data: {
          id: `seed-bill-${i}`,
          patientId: `seed-patient-${i}`,
          admissionId: `seed-admission-${i}`,
          subtotal: 170000,
          total: 170000,
          paid,
          status:
            paid === 0 ? "UNPAID" : paid === 170000 ? "PAID" : "PARTIALLY_PAID",
          items: {
            create: [
              {
                category: "ROOM",
                description: "Observation bed · 1 day",
                quantity: 1,
                unitPrice: 120000,
              },
              {
                category: "CONSULTATION",
                description: "Consultation",
                quantity: 1,
                unitPrice: 50000,
              },
            ],
          },
        },
      });
      if (paid)
        await tx.payment.create({
          data: {
            billId: `seed-bill-${i}`,
            amount: paid,
            mode: "CASH",
            requestKey: `seed-payment-${i}`,
            recordedById: "seed-user-BILLING",
          },
        });
      if (i >= 2)
        await tx.discharge.create({
          data: {
            admissionId: `seed-admission-${i}`,
            diagnosis: "Fictional observation complete",
            summary: "Demonstration discharge summary. No clinical use.",
            advice: "Demo follow-up instructions",
            finalisedAt: closed ? new Date() : null,
            finalisedById: closed ? "seed-user-ADMIN" : null,
          },
        });
    });
  console.log(
    "Seed complete: 5 departments, 8 doctors, 24 patients, 30 beds and fictional workflow scenarios. Existing records preserved.",
  );
}
main()
  .catch(() => {
    console.error(
      "Seed failed. Check required environment variables and database availability.",
    );
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
