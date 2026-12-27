"use client";
import Link from "next/link";
import {
  Users,
  CalendarDays,
  BedDouble,
  Receipt,
  Activity,
  CheckCircle,
} from "lucide-react";
import { can, formatDate, money, type Role } from "@/lib/domain";
import {
  Badge,
  ErrorNotice,
  Header,
  PatientLink,
  Table,
  useApi,
} from "@/components/ui";
import type { Admission, Appointment, Bill } from "@/types/view";
type DashboardData = {
  outstanding: Bill[];
  patients: number;
  appointments: number;
  admissions: number;
  available: number;
  occupied: number;
  dues: number | null;
  schedule: Appointment[];
  recent: Admission[];
  pending: Admission[];
  wards: {
    id: string;
    name: string;
    rooms: { beds: { status: string }[] }[];
  }[];
  activity: {
    id: string;
    action: string;
    createdAt: string;
    actor: { name: string };
  }[];
};
export function Dashboard({ role }: { role: Role }) {
  const { data, error, loading } = useApi<{ data: DashboardData }>("dashboard");
  const d = data?.data;
  const metrics = d
    ? [
        {
          label: "Registered patients",
          value: d.patients,
          icon: Users,
          note: "Patient records",
          show: true,
        },
        {
          label: "Today's appointments",
          value: d.appointments,
          icon: CalendarDays,
          note: "Hospital schedule · IST",
          show: can(role, "appointments"),
        },
        {
          label: "Active admissions",
          value: d.admissions,
          icon: Activity,
          note: "Currently under inpatient care",
          show: true,
        },
        {
          label: "Available beds",
          value: d.available,
          icon: CheckCircle,
          note: "Ready for allocation",
          show: true,
        },
        {
          label: "Occupied beds",
          value: d.occupied,
          icon: BedDouble,
          note: "Across all wards",
          show: true,
        },
        {
          label: "Pending dues",
          value: money(d.dues ?? 0),
          icon: Receipt,
          note: "Outstanding invoice balances",
          show: d.dues !== null,
        },
      ]
    : [];
  return (
    <>
      <Header
        title="Hospital overview"
        subtitle={
          role === "GUEST"
            ? "Explore today’s schedule, ward occupancy and outstanding invoices."
            : "The operational picture, updated from live hospital records."
        }
      >
        {can(role, "patientWrite") && (
          <Link className="button" href="/patients">
            + Register patient
          </Link>
        )}
      </Header>
      <ErrorNotice error={error} />
      {loading && <p role="status">Loading hospital overview…</p>}
      <div className="metrics">
        {metrics
          .filter((m) => m.show)
          .map((m) => (
            <article className="metric" key={m.label}>
              <span className="metric-icon">
                <m.icon size={20} />
              </span>
              <span className="muted">{m.label}</span>
              <strong>{m.value}</strong>
              <span className="muted" style={{ fontSize: 12 }}>
                {m.note}
              </span>
            </article>
          ))}
      </div>
      <div className="split">
        <section className="panel">
          <div className="page-heading">
            <h2>
              {can(role, "appointments")
                ? "Today's schedule"
                : "Recent admissions"}
            </h2>
            <Link
              href={can(role, "appointments") ? "/appointments" : "/admissions"}
            >
              View all →
            </Link>
          </div>
          {can(role, "appointments") ? (
            <Table
              headings={["Patient", "Doctor / time", "Status"]}
              empty={!d?.schedule.length}
            >
              {d?.schedule.map((a) => (
                <tr key={a.id}>
                  <td>
                    <PatientLink patient={a.patient} />
                  </td>
                  <td>
                    {a.doctor.name}
                    <div className="muted">{formatDate(a.startsAt)}</div>
                  </td>
                  <td>
                    <Badge value={a.status} />
                  </td>
                </tr>
              ))}
            </Table>
          ) : (
            <Table
              headings={["Patient", "Admission", "Status"]}
              empty={!d?.recent.length}
            >
              {d?.recent.map((a) => (
                <tr key={a.id}>
                  <td>
                    <PatientLink patient={a.patient} />
                  </td>
                  <td>ADM-{a.number}</td>
                  <td>
                    <Badge value={a.status} />
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </section>
        <section className="panel">
          <div className="page-heading">
            <h2>Ward occupancy</h2>
            <Link href="/beds">View beds →</Link>
          </div>
          {d?.wards.map((w) => {
            const beds = w.rooms.flatMap((r) => r.beds);
            const used = beds.filter((b) => b.status === "OCCUPIED").length;
            return (
              <div key={w.id} style={{ marginBottom: 24 }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    marginBottom: 10,
                  }}
                >
                  <strong>{w.name}</strong>
                  <span className="muted">
                    {used} / {beds.length} beds
                  </span>
                </div>
                <div
                  style={{ height: 8, background: "#eaf0f1", borderRadius: 3 }}
                >
                  <div
                    style={{
                      height: "100%",
                      width: `${beds.length ? (used / beds.length) * 100 : 0}%`,
                      background: "#2c9688",
                      borderRadius: 3,
                    }}
                  />
                </div>
              </div>
            );
          })}
          <p className="muted">
            Capacity reflects available, occupied, cleaning and maintenance
            beds.
          </p>
        </section>
      </div>
      <div className="split">
        <section className="panel">
          <h2>Awaiting discharge</h2>
          <Table
            headings={["Patient", "Admission", "Status"]}
            empty={!d?.pending.length}
          >
            {d?.pending.map((a) => (
              <tr key={a.id}>
                <td>
                  <PatientLink patient={a.patient} />
                </td>
                <td>
                  {can(role, "discharge") ? (
                    <Link href={`/discharge?admissionId=${a.id}`}>
                      ADM-{a.number}
                    </Link>
                  ) : (
                    `ADM-${a.number}`
                  )}
                </td>
                <td>
                  <Badge value={a.status} />
                </td>
              </tr>
            ))}
          </Table>
        </section>
        <section className="panel">
          <h2>{role === "ADMIN" ? "Recent activity" : "Recent admissions"}</h2>
          {role === "ADMIN" && d && !d.activity.length && (
            <p className="muted">No operational changes recorded yet.</p>
          )}
          {role === "ADMIN"
            ? d?.activity.map((a) => (
                <div
                  key={a.id}
                  style={{
                    padding: "10px 0",
                    borderBottom: "1px solid var(--line)",
                  }}
                >
                  <strong style={{ fontSize: 12 }}>
                    {a.action.replaceAll("_", " ")}
                  </strong>
                  <p
                    className="muted"
                    style={{ fontSize: 12, margin: "5px 0" }}
                  >
                    {a.actor.name} · {formatDate(a.createdAt)}
                  </p>
                </div>
              ))
            : d?.recent.map((a) => (
                <div key={a.id} style={{ padding: "10px 0" }}>
                  <PatientLink patient={a.patient} />
                  <p className="muted">
                    {a.bed.room.ward.name} · {formatDate(a.admittedAt)}
                  </p>
                </div>
              ))}
        </section>
      </div>
      {can(role, "billing") && (
        <div className="split">
          <section className="panel">
            <h2>Outstanding payments</h2>
            <Table
              headings={["Patient", "Invoice", "Balance"]}
              empty={!d?.outstanding.length}
            >
              {d?.outstanding.map((b) => (
                <tr key={b.id}>
                  <td>
                    <PatientLink patient={b.patient} />
                  </td>
                  <td>
                    <Link href={`/billing/${b.id}`}>INV-{b.number}</Link>
                  </td>
                  <td>{money(b.total - b.paid)}</td>
                </tr>
              ))}
            </Table>
          </section>
          {role === "ADMIN" && (
            <section className="panel">
              <h2>Recent admissions</h2>
              <Table
                headings={["Patient", "Admitted", "Status"]}
                empty={!d?.recent.length}
              >
                {d?.recent.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <PatientLink patient={a.patient} />
                    </td>
                    <td>{formatDate(a.admittedAt)}</td>
                    <td>
                      <Badge value={a.status} />
                    </td>
                  </tr>
                ))}
              </Table>
            </section>
          )}
        </div>
      )}
    </>
  );
}
