import { ensure, hospitalDate, uhid } from "@/lib/domain";
import { guestData } from "./guest-data";

const reports = {
  appointments: "appointments",
  inpatients: "admissions",
  occupancy: "beds",
  dues: "bills",
  discharges: "discharges",
} as const;
type Lists = ReturnType<typeof guestData>["lists"];
type Row = Lists[keyof Lists][number];

export function guestResponse(path: string[], params: URLSearchParams) {
  const [section, id] = path;
  const report = section === "reports";
  ensure(
    path.length <= 2 && !params.has("format"),
    "This feature is unavailable in the demo.",
    403,
  );
  if (report) ensure(Object.hasOwn(reports, id), "Unknown report.", 404);
  const resource = report ? reports[id as keyof typeof reports] : section;
  const { dashboard, lists } = guestData();
  if (resource === "dashboard" && !id) return { data: dashboard };
  ensure(Object.hasOwn(lists, resource), "This section is private.", 403);
  const rows: Row[] = lists[resource as keyof Lists];
  if (!report && id) {
    const record = rows.find((r) => r.id === id);
    ensure(record, "Demo record not found.", 404);
    if (resource === "patients") {
      const matches = (r: { patientId: string }) => r.patientId === id;
      return {
        data: {
          ...record,
          appointments: lists.appointments.filter(matches),
          consultations: lists.consultations.filter(matches),
          admissions: lists.admissions.filter(matches),
          bills: lists.bills.filter(matches),
        },
      };
    }
    return { data: record };
  }
  const q = params.get("q")?.trim().toLowerCase();
  const from = params.get("date") || params.get("from"),
    to = params.get("date") || params.get("to");
  const status = params.get("status");
  const matches = (key: string, value: string | undefined) =>
    !params.get(key) || params.get(key) === value;
  const filtered = rows.filter((row) => {
    const person =
      "patient" in row
        ? row.patient
        : "admission" in row
          ? row.admission.patient
          : row;
    if (
      q &&
      "name" in person &&
      ![
        person.name,
        "phone" in person ? person.phone : "",
        "uhid" in person ? uhid(person.uhid) : "",
      ].some((s) => s.toLowerCase().includes(q))
    )
      return false;
    if ("doctorId" in row && !matches("doctorId", row.doctorId)) return false;
    if ("departmentId" in row && !matches("departmentId", row.departmentId))
      return false;
    if (
      "room" in row &&
      (!matches("wardId", row.room.wardId) || !matches("roomId", row.roomId))
    )
      return false;
    if ("bed" in row && !matches("wardId", row.bed.room.wardId)) return false;
    if (
      report &&
      id === "inpatients" &&
      !status &&
      "dischargedAt" in row &&
      row.dischargedAt
    )
      return false;
    if (
      report &&
      id === "dues" &&
      !status &&
      "paid" in row &&
      row.total === row.paid
    )
      return false;
    if (
      report &&
      id === "discharges" &&
      "finalisedAt" in row &&
      !row.finalisedAt
    )
      return false;
    const instant =
      "startsAt" in row
        ? row.startsAt
        : "admittedAt" in row
          ? row.admittedAt
          : "finalisedAt" in row
            ? row.finalisedAt
            : "createdAt" in row
              ? row.createdAt
              : null;
    if (instant && (from || to)) {
      const date = hospitalDate(new Date(instant));
      if ((from && date < from) || (to && date > to)) return false;
    }
    return true;
  });
  const counts: Record<string, number> = {
    AVAILABLE: 0,
    OCCUPIED: 0,
    CLEANING: 0,
    MAINTENANCE: 0,
  };
  if (resource === "beds")
    for (const row of filtered) if ("room" in row) counts[row.status]++;
  const results = filtered.filter(
    (row) => !status || ("status" in row && row.status === status),
  );
  const page = Math.min(
    10000,
    Math.max(1, Math.floor(Number(params.get("page")) || 1)),
  );
  const take = Math.min(
    100,
    Math.max(1, Math.floor(Number(params.get("limit")) || 20)),
  );
  return {
    data: results.slice((page - 1) * take, page * take),
    total: results.length,
    page,
    take,
    ...(resource === "beds" ? { counts } : {}),
  };
}
