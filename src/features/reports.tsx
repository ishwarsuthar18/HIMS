"use client";
import { useState } from "react";
import { can, formatDate, money, type Role } from "@/lib/domain";
import {
  Badge,
  ErrorNotice,
  Header,
  Pagination,
  PatientLink,
  Table,
  useApi,
  type PageData,
} from "@/components/ui";
import type {
  Admission,
  Appointment,
  Bed,
  Bill,
  Department,
  Discharge,
  Doctor,
  Ward,
} from "@/types/view";
type ReportRow = Partial<Appointment & Admission & Bed & Bill & Discharge>;
export function Reports({ role }: { role: Role }) {
  const options = [
    {
      value: "appointments",
      label: "Daily appointments",
      allowed: can(role, "appointments"),
    },
    { value: "inpatients", label: "Inpatients", allowed: true },
    { value: "occupancy", label: "Bed occupancy", allowed: true },
    { value: "dues", label: "Outstanding dues", allowed: can(role, "billing") },
    {
      value: "discharges",
      label: "Discharge history",
      allowed: can(role, "discharge"),
    },
  ].filter((o) => o.allowed);
  const [kind, setKind] = useState(options[0].value);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [department, setDepartment] = useState("");
  const [doctor, setDoctor] = useState("");
  const [ward, setWard] = useState("");
  const [page, setPage] = useState(1);
  const query = `from=${from}&to=${to}&q=${encodeURIComponent(q)}&status=${status}&departmentId=${department}&doctorId=${doctor}&wardId=${ward}&page=${page}`;
  const records = useApi<PageData<ReportRow>>(`reports/${kind}?${query}`);
  const departments = useApi<PageData<Department>>("departments");
  const doctors = useApi<PageData<Doctor>>("doctors?limit=100");
  const wards = useApi<PageData<Ward>>("wards");
  return (
    <>
      <Header
        title="Operational reports"
        subtitle={
          role === "GUEST"
            ? "Filter fictional hospital records."
            : "Filter hospital records and export the current page as CSV."
        }
      >
        {role !== "GUEST" && (
          <a
            className="button secondary"
            href={`/api/reports/${kind}?${query}&format=csv`}
          >
            Export CSV
          </a>
        )}
      </Header>
      <section className="panel">
        <div className="toolbar">
          <select
            aria-label="Report type"
            value={kind}
            onChange={(e) => {
              setKind(e.target.value);
              setStatus("");
              setPage(1);
            }}
          >
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <input
            aria-label="Report search"
            placeholder="Search patient…"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
          {kind !== "occupancy" && (
            <>
              <label>
                From date
                <input
                  type="date"
                  value={from}
                  onChange={(e) => {
                    setFrom(e.target.value);
                    setPage(1);
                  }}
                />
              </label>
              <label>
                To date
                <input
                  type="date"
                  value={to}
                  min={from}
                  onChange={(e) => {
                    setTo(e.target.value);
                    setPage(1);
                  }}
                />
              </label>
            </>
          )}
          {["appointments", "inpatients"].includes(kind) && (
            <>
              <select
                aria-label="Report department"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
              >
                <option value="">All departments</option>
                {departments.data?.data.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Report doctor"
                value={doctor}
                onChange={(e) => setDoctor(e.target.value)}
              >
                <option value="">All doctors</option>
                {doctors.data?.data.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </>
          )}
          {["occupancy", "inpatients"].includes(kind) && (
            <select
              aria-label="Report ward"
              value={ward}
              onChange={(e) => setWard(e.target.value)}
            >
              <option value="">All wards</option>
              {wards.data?.data.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          )}
          <select
            aria-label="Report status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All statuses</option>
            {(kind === "appointments"
              ? ["BOOKED", "CONFIRMED", "CHECKED_IN", "COMPLETED", "CANCELLED"]
              : kind === "inpatients"
                ? ["ADMITTED", "DISCHARGE_PENDING", "DISCHARGED"]
                : kind === "occupancy"
                  ? ["AVAILABLE", "OCCUPIED", "CLEANING", "MAINTENANCE"]
                  : kind === "dues"
                    ? ["UNPAID", "PARTIALLY_PAID", "PAID"]
                    : []
            ).map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        <ErrorNotice error={records.error} />
        <Table
          headings={[
            "Record",
            "Patient / location",
            "Date / doctor",
            "Status / balance",
          ]}
          empty={!records.data?.data.length}
        >
          {records.data?.data.map((r) => (
            <tr key={r.id}>
              <td>
                {kind === "dues"
                  ? `INV-${r.number}`
                  : kind === "inpatients"
                    ? `ADM-${r.number}`
                    : kind === "occupancy"
                      ? `Bed ${r.number}`
                      : r.id?.slice(-8)}
              </td>
              <td>
                {r.patient ? (
                  <PatientLink patient={r.patient} />
                ) : r.admission?.patient ? (
                  <PatientLink patient={r.admission.patient} />
                ) : r.room ? (
                  `${r.room.ward.name} / ${r.room.number}`
                ) : (
                  "—"
                )}
              </td>
              <td>
                {r.startsAt
                  ? formatDate(r.startsAt)
                  : r.admittedAt
                    ? formatDate(r.admittedAt)
                    : r.finalisedAt
                      ? formatDate(r.finalisedAt)
                      : "—"}
                <div className="muted">{r.doctor?.name}</div>
              </td>
              <td>
                {r.status && <Badge value={r.status} />}{" "}
                {r.total !== undefined && money(r.total - (r.paid ?? 0))}
                {kind === "discharges" && !r.finalisedAt && "Pending"}
              </td>
            </tr>
          ))}
        </Table>
        {records.data && <Pagination {...records.data} onChange={setPage} />}
      </section>
    </>
  );
}
