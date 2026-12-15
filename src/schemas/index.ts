import { z } from "zod";
import { hospitalDate } from "@/lib/domain";
const text = z.string().trim().min(1).max(200);
const note = z.string().trim().min(1).max(5000);
const phone = z
  .string()
  .regex(/^[+\d ()-]{7,20}$/, "Enter a valid phone number.");
const paise = z.number().int().min(0).max(100_000_000);
const id = z.string().min(1).max(100);
export const patientSchema = z.object({
  name: text,
  dob: z.iso
    .date()
    .refine(
      (v) => v <= hospitalDate() && v >= "1900-01-01",
      "Enter a valid date of birth.",
    ),
  gender: z.enum(["FEMALE", "MALE", "OTHER"]),
  phone,
  address: note,
  emergencyName: text,
  emergencyPhone: phone,
  bloodGroup: z
    .enum(["", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"])
    .optional(),
});
export const departmentSchema = z.object({
  name: text,
  description: z.string().max(1000).default(""),
  active: z.boolean().default(true),
});
export const availabilitySchema = z
  .object({
    day: z.number().int().min(0).max(6),
    startMinute: z.number().int().min(0).max(1439),
    endMinute: z.number().int().min(1).max(1440),
    slotMinutes: z.number().int().min(5).max(120),
  })
  .refine(
    (v) => v.startMinute + v.slotMinutes <= v.endMinute,
    "Availability must contain a full slot.",
  );
export const doctorSchema = z.object({
  name: text,
  departmentId: id,
  speciality: text,
  phone,
  fee: paise,
  active: z.boolean().default(true),
  userId: id.nullable().optional(),
  availability: z
    .array(availabilitySchema)
    .min(1)
    .max(7)
    .refine(
      (v) => new Set(v.map((x) => x.day)).size === v.length,
      "Use one schedule per weekday.",
    ),
});
export const appointmentSchema = z.object({
  patientId: id,
  doctorId: id,
  startsAt: z.iso.datetime({ offset: true }),
  reason: note,
});
export const prescriptionSchema = z.object({
  medicine: text,
  dosage: text,
  frequency: text,
  duration: text,
  instructions: z.string().max(1000).default(""),
});
export const consultationSchema = z.object({
  appointmentId: id,
  symptoms: note,
  diagnosis: note,
  notes: z.string().max(5000).default(""),
  advice: note,
  prescriptions: z.array(prescriptionSchema).max(30),
});
export const wardSchema = z.object({
  name: text,
  type: text,
  description: z.string().max(1000).default(""),
});
export const roomSchema = z.object({ wardId: id, number: text, type: text });
export const bedSchema = z.object({
  roomId: id,
  number: text,
  dailyRate: paise,
});
export const admissionSchema = z.object({
  patientId: id,
  doctorId: id,
  bedId: id,
  reason: note,
  consultationId: id.optional(),
  admittedAt: z.iso.datetime({ offset: true }).optional(),
});
export const billItemSchema = z.object({
  category: z.enum([
    "CONSULTATION",
    "ROOM",
    "PROCEDURE",
    "LAB",
    "PHARMACY",
    "OTHER",
  ]),
  description: text,
  quantity: z.number().int().min(1).max(10000),
  unitPrice: paise,
});
export const billSchema = z
  .object({
    patientId: id,
    appointmentId: id.optional(),
    admissionId: id.optional(),
    items: z.array(billItemSchema).min(1).max(100),
    discount: paise.default(0),
    taxBps: z.number().int().min(0).max(10000).default(0),
  })
  .refine(
    (v) => !(v.appointmentId && v.admissionId),
    "Choose appointment or admission, not both.",
  );
export const billEditSchema = z.object({
  items: z.array(billItemSchema).min(1).max(100),
  discount: paise.default(0),
  taxBps: z.number().int().min(0).max(10000).default(0),
});
export const paymentSchema = z.object({
  amount: paise.min(1),
  mode: z.enum(["CASH", "UPI", "CARD", "BANK_TRANSFER"]),
  reference: z.string().max(200).default(""),
  requestKey: z.uuid(),
});
export const dischargeSchema = z.object({
  diagnosis: note,
  summary: note,
  advice: note,
  followUpDate: z.iso.date().optional(),
});
export const userSchema = z.object({
  name: text,
  email: z
    .email()
    .max(254)
    .transform((v) => v.toLowerCase()),
  role: z.enum(["ADMIN", "RECEPTION", "DOCTOR", "BILLING", "NURSE"]),
  active: z.boolean().default(true),
  password: z
    .string()
    .min(12)
    .max(72)
    .refine(
      (value) => new TextEncoder().encode(value).length <= 72,
      "Password must fit within 72 UTF-8 bytes.",
    )
    .optional(),
});
