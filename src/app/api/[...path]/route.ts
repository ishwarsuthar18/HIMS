import { Prisma } from "@prisma/client";
import { z } from "zod";
import { guestResponse } from "@/server/guest";
import { requireUser } from "@/server/auth";
import { DomainError, csvCell, ensure } from "@/lib/domain";
import {
  bookAppointment,
  changeAppointment,
  changeBed,
  completeConsultation,
  createAdmission,
  savePatient,
} from "@/server/services/clinical";
import {
  createBill,
  editBill,
  finaliseDischarge,
  prepareDischarge,
  recordPayment,
} from "@/server/services/billing";
import { saveCatalog } from "@/server/services/catalog";
import {
  dashboard,
  billingAppointments,
  listRecords,
  recordDetail,
  slots,
} from "@/server/services/queries";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ path: string[] }> };
async function handler(request: Request, context: Context) {
  try {
    const actor = await requireUser();
    const { path } = await context.params;
    const [resource, id, action, verb] = path;
    ensure(path.length <= 4, "Endpoint not found.", 404);
    const url = new URL(request.url);
    // Guests never fall through to database queries or mutation handlers.
    if (actor.role === "GUEST") {
      ensure(request.method === "GET", "Guest access is read-only.", 403);
      return Response.json(guestResponse(path, url.searchParams));
    }
    if (request.method === "GET") {
      ensure(
        path.length <= 2 ||
          (resource === "doctors" &&
            action === "availability" &&
            path.length === 3),
        "Endpoint not found.",
        404,
      );
      if (resource === "lookups" && id === "appointments")
        return Response.json(await billingAppointments(actor));
      if (resource === "dashboard")
        return Response.json({ data: await dashboard(actor) });
      if (resource === "doctors" && id && action === "availability")
        return Response.json(
          await slots(id, url.searchParams.get("date") ?? ""),
        );
      if (resource === "reports") {
        const reportMap: Record<string, string> = {
          appointments: "appointments",
          inpatients: "admissions",
          occupancy: "beds",
          dues: "bills",
          discharges: "discharges",
        };
        const target = reportMap[id];
        ensure(target, "Report not found.", 404);
        if (!url.searchParams.get("status")) {
          if (id === "inpatients") url.searchParams.set("active", "true");
          if (id === "dues") url.searchParams.set("outstanding", "true");
        }
        if (id === "discharges") url.searchParams.set("finalised", "true");
        const result = await listRecords(actor, target, url.searchParams);
        if (url.searchParams.get("format") === "csv") {
          const rows = result.data as unknown as Record<string, unknown>[];
          const keys = rows.length
            ? Object.keys(rows[0]).filter(
                (k) =>
                  typeof rows[0][k] !== "object" &&
                  ![
                    "reason",
                    "notes",
                    "summary",
                    "advice",
                    "diagnosis",
                  ].includes(k),
              )
            : ["id"];
          const csv = [
            keys.map(csvCell).join(","),
            ...rows.map((row) =>
              keys.map((key) => csvCell(row[key])).join(","),
            ),
          ].join("\r\n");
          return new Response(csv, {
            headers: {
              "Content-Type": "text/csv; charset=utf-8",
              "Content-Disposition": `attachment; filename="warddesk-${id}.csv"`,
              "Cache-Control": "no-store",
            },
          });
        }
        return Response.json(result);
      }
      return Response.json(
        id
          ? { data: await recordDetail(actor, resource, id) }
          : await listRecords(actor, resource, url.searchParams),
      );
    }
    const origin = request.headers.get("origin");
    ensure(
      origin === new URL(process.env.NEXTAUTH_URL ?? request.url).origin,
      "Request origin was rejected.",
      403,
    );
    ensure(
      request.headers.get("content-type")?.includes("application/json"),
      "Use JSON requests.",
      400,
    );
    const raw = await request.text();
    ensure(raw.length <= 100000, "Request is too large.", 413);
    let input: unknown;
    try {
      input = JSON.parse(raw);
    } catch {
      throw new DomainError("Invalid JSON.", 400);
    }
    let result: unknown;
    const catalogMutation =
      (request.method === "POST" && path.length === 1) ||
      (request.method === "PATCH" && path.length === 2);
    if (resource === "patients" && catalogMutation)
      result = await savePatient(actor, input, id);
    else if (
      ["departments", "doctors", "wards", "rooms", "users"].includes(
        resource,
      ) &&
      catalogMutation
    )
      result = await saveCatalog(actor, resource, input, id);
    else if (resource === "appointments" && !id && request.method === "POST")
      result = await bookAppointment(actor, input);
    else if (
      resource === "appointments" &&
      id &&
      action === "status" &&
      path.length === 3 &&
      request.method === "PATCH"
    )
      result = await changeAppointment(
        actor,
        id,
        z
          .object({ status: z.enum(["CONFIRMED", "CHECKED_IN", "CANCELLED"]) })
          .parse(input).status,
      );
    else if (resource === "consultations" && !id && request.method === "POST")
      result = await completeConsultation(actor, input);
    else if (resource === "admissions" && !id && request.method === "POST")
      result = await createAdmission(actor, input);
    else if (
      resource === "admissions" &&
      id &&
      action === "discharge" &&
      path.length === 4 &&
      request.method === "POST"
    ) {
      if (verb === "initiate")
        result = await prepareDischarge(actor, id, input);
      else if (verb === "finalise") {
        z.object({}).strict().parse(input);
        result = await finaliseDischarge(actor, id);
      } else throw new DomainError("Endpoint not found.", 404);
    } else if (resource === "beds" && !id && request.method === "POST")
      result = await saveCatalog(actor, resource, input);
    else if (
      resource === "beds" &&
      id &&
      action === "status" &&
      path.length === 3 &&
      request.method === "PATCH"
    )
      result = await changeBed(
        actor,
        id,
        z
          .object({ status: z.enum(["AVAILABLE", "CLEANING", "MAINTENANCE"]) })
          .parse(input).status,
      );
    else if (resource === "bills" && !id && request.method === "POST")
      result = await createBill(actor, input);
    else if (
      resource === "bills" &&
      id &&
      !action &&
      request.method === "PATCH"
    )
      result = await editBill(actor, id, input);
    else if (
      resource === "bills" &&
      id &&
      action === "payments" &&
      path.length === 3 &&
      request.method === "POST"
    )
      result = await recordPayment(actor, id, input);
    else throw new DomainError("Endpoint not found.", 404);
    return Response.json(
      { data: result },
      { status: request.method === "POST" ? 201 : 200 },
    );
  } catch (error) {
    if (error instanceof z.ZodError)
      return Response.json(
        {
          error: error.issues
            .map((i) => `${i.path.join(".")}: ${i.message}`)
            .join("; "),
        },
        { status: 422 },
      );
    if (error instanceof DomainError)
      return Response.json({ error: error.message }, { status: error.status });
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      const messages: Record<string, string> = {
        P2002:
          "This record conflicts with an existing booking, admission or unique identifier.",
        P2003: "A referenced record is invalid.",
        P2025: "Record not found.",
        P2034: "Another request updated this record. Retry your action.",
      };
      if (messages[error.code])
        return Response.json(
          { error: messages[error.code] },
          { status: error.code === "P2025" ? 404 : 409 },
        );
    }
    if (error instanceof Prisma.PrismaClientValidationError)
      return Response.json(
        { error: "Invalid query filters." },
        { status: 422 },
      );
    console.error(
      "WardDesk request failed",
      error instanceof Error ? error.name : "UnknownError",
    );
    return Response.json(
      { error: "Unable to complete the request. Please try again." },
      { status: 500 },
    );
  }
}
export { handler as GET, handler as POST, handler as PATCH };
