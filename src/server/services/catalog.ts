import { hash } from "bcryptjs";
import { db } from "../db";
import { authorize, type Actor } from "../auth";
import { ensure } from "@/lib/domain";
import {
  bedSchema,
  departmentSchema,
  doctorSchema,
  roomSchema,
  userSchema,
  wardSchema,
} from "@/schemas";
import { audit } from "./clinical";
export async function saveCatalog(
  actor: Actor,
  resource: string,
  input: unknown,
  id?: string,
) {
  authorize(actor, "configuration");
  return db.$transaction(async (tx) => {
    if (resource === "departments") {
      const data = departmentSchema.parse(input);
      const record = id
        ? await tx.department.update({ where: { id }, data })
        : await tx.department.create({ data });
      await audit(tx, actor, "DEPARTMENT_SAVED", record.id);
      return record;
    }
    if (resource === "wards") {
      const data = wardSchema.parse(input);
      const record = id
        ? await tx.ward.update({ where: { id }, data })
        : await tx.ward.create({ data });
      await audit(tx, actor, "WARD_SAVED", record.id);
      return record;
    }
    if (resource === "rooms") {
      const data = roomSchema.parse(input);
      const record = id
        ? await tx.room.update({ where: { id }, data })
        : await tx.room.create({ data });
      await audit(tx, actor, "ROOM_SAVED", record.id);
      return record;
    }
    if (resource === "beds") {
      const data = bedSchema.parse(input);
      const record = await tx.bed.create({ data });
      await audit(tx, actor, "BED_CREATED", record.id);
      return record;
    }
    if (resource === "doctors") {
      const { availability, ...data } = doctorSchema.parse(input);
      if (data.userId) {
        const user = await tx.user.findUnique({ where: { id: data.userId } });
        ensure(
          user?.role === "DOCTOR",
          "Linked account must have Doctor role.",
          422,
        );
      }
      if (id) {
        await tx.$queryRaw`SELECT "id" FROM "Doctor" WHERE "id"=${id} FOR UPDATE`;
        await tx.doctorAvailability.deleteMany({ where: { doctorId: id } });
      }
      const record = id
        ? await tx.doctor.update({
            where: { id },
            data: { ...data, availability: { create: availability } },
          })
        : await tx.doctor.create({
            data: { ...data, availability: { create: availability } },
          });
      await audit(tx, actor, "DOCTOR_SAVED", record.id);
      return record;
    }
    if (resource === "users") {
      const { password, ...data } = userSchema.parse(input);
      ensure(id || password, "Password is required for a new user.", 422);
      ensure(
        id !== actor.id || (data.active && data.role === "ADMIN"),
        "You cannot deactivate or demote your own admin account.",
      );
      if (id && data.role !== "DOCTOR") {
        const doctor = await tx.doctor.findUnique({ where: { userId: id } });
        ensure(!doctor, "Unlink the doctor profile before changing this role.");
      }
      const passwordHash = password ? await hash(password, 12) : undefined;
      const record = id
        ? await tx.user.update({
            where: { id },
            data: { ...data, ...(passwordHash ? { passwordHash } : {}) },
          })
        : await tx.user.create({
            data: { ...data, passwordHash: passwordHash! },
          });
      await audit(tx, actor, "USER_SAVED", record.id);
      return {
        id: record.id,
        name: record.name,
        email: record.email,
        role: record.role,
        active: record.active,
      };
    }
    throw new Error("Unsupported catalog resource");
  });
}
