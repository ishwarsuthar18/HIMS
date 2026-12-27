"use client";
import { useState } from "react";
import Link from "next/link";
import { can, formatDate, hospitalDate, type Role } from "@/lib/domain";
import {
  Action,
  api,
  Badge,
  ErrorNotice,
  Form,
  Header,
  Pagination,
  PatientLink,
  Table,
  useApi,
  type PageData,
} from "@/components/ui";
import type { Appointment, Department, Doctor, Patient } from "@/types/view";
export function BookingForm({
  patientId,
  onDone,
}: {
  patientId?: string;
  onDone: () => void;
}) {
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("");
  const [doctor, setDoctor] = useState("");
  const [date, setDate] = useState(hospitalDate());
  const patients = useApi<PageData<Patient>>(
    `patients?limit=100&q=${encodeURIComponent(search)}`,
  );
  const departments = useApi<PageData<Department>>("departments");
  const doctors = useApi<PageData<Doctor>>(
    `doctors?limit=100&departmentId=${department}`,
  );
  const slots = useApi<{ data: string[] }>(
    doctor ? `doctors/${doctor}/availability?date=${date}` : "health",
  );
  return (
    <section className="panel">
      <h2>Book appointment</h2>
      <div className="form-grid" style={{ marginBottom: 18 }}>
        <label>
          Find patient
          <input
            placeholder="Name, UHID or phone"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <label>
          Department
          <select
            value={department}
            onChange={(e) => {
              setDepartment(e.target.value);
              setDoctor("");
            }}
          >
            <option value="">All departments</option>
            {departments.data?.data
              .filter((d) => d.active)
              .map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
          </select>
        </label>
        <label>
          Doctor
          <select
            aria-label="Doctor"
            required
            value={doctor}
            onChange={(e) => setDoctor(e.target.value)}
          >
            <option value="">Select doctor…</option>
            {doctors.data?.data
              .filter((d) => d.active)
              .map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} · {d.department.name}
                </option>
              ))}
          </select>
        </label>
        <label>
          Appointment date
          <input
            type="date"
            min={hospitalDate()}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
      </div>
      <ErrorNotice error={patients.error || doctors.error || slots.error} />
      {doctor && (
        <Form
          key={`${doctor}-${date}`}
          initial={{ patientId: patientId ?? "" }}
          fields={[
            {
              name: "patientId",
              label: "Patient",
              options:
                patients.data?.data.map((p) => ({
                  value: p.id,
                  label: `${p.name} · WD-${p.uhid}`,
                })) ?? [],
            },
            {
              name: "startsAt",
              label: "Available time slot (IST)",
              options:
                slots.data?.data?.map((s) => ({
                  value: s,
                  label: formatDate(s),
                })) ?? [],
            },
            { name: "reason", label: "Reason for visit", type: "textarea" },
          ]}
          submit="Confirm booking"
          onSubmit={async (v) => {
            await api("appointments", "POST", { ...v, doctorId: doctor });
            onDone();
          }}
        />
      )}
      {doctor && slots.data?.data?.length === 0 && (
        <p className="muted">
          No available slots on this date. Choose another date or doctor.
        </p>
      )}
    </section>
  );
}
export function Appointments({
  role,
  patientId,
}: {
  role: Role;
  patientId?: string;
}) {
  const [creating, setCreating] = useState(!!patientId);
  const [q, setQ] = useState("");
  const [date, setDate] = useState("");
  const [status, setStatus] = useState("");
  const [doctorId, setDoctorId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState("");
  const { data, error, reload } = useApi<PageData<Appointment>>(
    `appointments?page=${page}&q=${encodeURIComponent(q)}&date=${date}&status=${status}&doctorId=${doctorId}&departmentId=${departmentId}`,
  );
  const doctors = useApi<PageData<Doctor>>("doctors?limit=100");
  const departments = useApi<PageData<Department>>("departments");
  return (
    <>
      <Header
        title="Appointments"
        subtitle="Manage the OPD schedule, from booking to consultation."
      >
        {can(role, "appointmentWrite") && (
          <button onClick={() => setCreating(!creating)}>
            {creating ? "Close form" : "+ Book appointment"}
          </button>
        )}
      </Header>
      {notice && (
        <div className="success" role="status">
          {notice}
        </div>
      )}
      {can(role, "appointmentWrite") && creating && (
        <BookingForm
          patientId={patientId}
          onDone={() => {
            setCreating(false);
            setNotice("Appointment booked.");
            reload();
          }}
        />
      )}
      <section className="panel">
        <div className="toolbar">
          <input
            aria-label="Search appointments"
            placeholder="Search patient…"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
          <input
            aria-label="Filter date"
            type="date"
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              setPage(1);
            }}
          />
          <select
            aria-label="Filter appointment status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All statuses</option>
            {[
              "BOOKED",
              "CONFIRMED",
              "CHECKED_IN",
              "COMPLETED",
              "CANCELLED",
            ].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <select
            aria-label="Filter doctor"
            value={doctorId}
            onChange={(e) => {
              setDoctorId(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All doctors</option>
            {doctors.data?.data.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter department"
            value={departmentId}
            onChange={(e) => {
              setDepartmentId(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All departments</option>
            {departments.data?.data.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
        <ErrorNotice error={error} />
        <Table
          headings={[
            "Patient",
            "Schedule",
            "Doctor",
            "Status",
            role === "GUEST" ? "Reason" : "Actions",
          ]}
          empty={!data?.data.length}
        >
          {data?.data.map((a) => (
            <tr key={a.id}>
              <td>
                <PatientLink patient={a.patient} />
              </td>
              <td>{formatDate(a.startsAt)}</td>
              <td>
                {a.doctor.name}
                <div className="muted">{a.department.name}</div>
              </td>
              <td>
                <Badge value={a.status} />
              </td>
              <td>
                <div className="actions">
                  {role === "GUEST" && a.reason}
                  {can(role, "appointmentWrite") && (
                    <>
                      {a.status === "BOOKED" && (
                        <Action
                          label="Confirm"
                          path={`appointments/${a.id}/status`}
                          method="PATCH"
                          body={{ status: "CONFIRMED" }}
                          onDone={reload}
                        />
                      )}
                      {["BOOKED", "CONFIRMED"].includes(a.status) && (
                        <Action
                          label="Check in"
                          path={`appointments/${a.id}/status`}
                          method="PATCH"
                          body={{ status: "CHECKED_IN" }}
                          onDone={reload}
                        />
                      )}
                      {!["CANCELLED", "COMPLETED"].includes(a.status) && (
                        <Action
                          label="Cancel"
                          path={`appointments/${a.id}/status`}
                          method="PATCH"
                          body={{ status: "CANCELLED" }}
                          confirm="Cancel this appointment? Its history will be retained."
                          onDone={reload}
                        />
                      )}
                    </>
                  )}
                  {can(role, "consultationWrite") &&
                    a.status === "CHECKED_IN" && (
                      <Link
                        className="button"
                        href={`/consultations?appointmentId=${a.id}`}
                      >
                        Consult
                      </Link>
                    )}
                </div>
              </td>
            </tr>
          ))}
        </Table>
        {data && <Pagination {...data} onChange={setPage} />}
      </section>
    </>
  );
}
