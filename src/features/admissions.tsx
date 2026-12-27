"use client";
import { useState } from "react";
import Link from "next/link";
import { can, formatDate, money, type Role } from "@/lib/domain";
import {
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
import type { Admission, Bed, Doctor, Patient, Ward } from "@/types/view";
export function AdmissionForm({
  patientId,
  consultationId,
  onDone,
}: {
  patientId?: string;
  consultationId?: string;
  onDone: () => void;
}) {
  const [q, setQ] = useState("");
  const [ward, setWard] = useState("");
  const patients = useApi<PageData<Patient>>(
    `patients?limit=100&q=${encodeURIComponent(q)}`,
  );
  const doctors = useApi<PageData<Doctor>>("doctors?limit=100");
  const wards = useApi<PageData<Ward>>("wards");
  const beds = useApi<PageData<Bed>>(
    `beds?status=AVAILABLE&limit=100&wardId=${ward}`,
  );
  return (
    <section className="panel">
      <h2>Create admission</h2>
      <div className="form-grid" style={{ marginBottom: 18 }}>
        <label>
          Find patient
          <input
            value={q}
            placeholder="Name, UHID or phone"
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <label>
          Ward
          <select value={ward} onChange={(e) => setWard(e.target.value)}>
            <option value="">All wards</option>
            {wards.data?.data.map((w) => (
              <option value={w.id} key={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <ErrorNotice error={patients.error || doctors.error || beds.error} />
      <Form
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
            name: "doctorId",
            label: "Attending doctor / department",
            options:
              doctors.data?.data
                .filter((d) => d.active)
                .map((d) => ({
                  value: d.id,
                  label: `${d.name} · ${d.department.name}`,
                })) ?? [],
          },
          {
            name: "bedId",
            label: "Available bed / room",
            options:
              beds.data?.data.map((b) => ({
                value: b.id,
                label: `${b.room.ward.name} · Room ${b.room.number} · Bed ${b.number} · ${money(b.dailyRate)}/day`,
              })) ?? [],
          },
          { name: "reason", label: "Reason for admission", type: "textarea" },
        ]}
        submit="Admit patient"
        onSubmit={async (v) => {
          await api("admissions", "POST", {
            ...v,
            ...(consultationId ? { consultationId } : {}),
          });
          onDone();
        }}
      />
    </section>
  );
}
export function Admissions({
  role,
  patientId,
  consultationId,
}: {
  role: Role;
  patientId?: string;
  consultationId?: string;
}) {
  const [now] = useState(() => Date.now());
  const [creating, setCreating] = useState(!!patientId);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState("");
  const { data, error, reload } = useApi<PageData<Admission>>(
    `admissions?q=${encodeURIComponent(q)}&status=${status}&page=${page}`,
  );
  return (
    <>
      <Header
        title="Inpatient admissions"
        subtitle="Coordinate inpatient care, bed allocation and discharge."
      >
        {can(role, "admissionWrite") && (
          <button onClick={() => setCreating(!creating)}>
            {creating ? "Close form" : "+ New admission"}
          </button>
        )}
      </Header>
      {notice && (
        <div className="success" role="status">
          {notice}
        </div>
      )}
      {can(role, "admissionWrite") && creating && (
        <AdmissionForm
          patientId={patientId}
          consultationId={consultationId}
          onDone={() => {
            setCreating(false);
            setNotice("Patient admitted. Bed is now occupied.");
            reload();
          }}
        />
      )}
      <section className="panel">
        <div className="toolbar">
          <input
            aria-label="Search admissions"
            placeholder="Search patient…"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
          <select
            aria-label="Filter admission status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All admissions</option>
            {["ADMITTED", "DISCHARGE_PENDING", "DISCHARGED"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        <ErrorNotice error={error} />
        <Table
          headings={[
            "Patient / admission",
            "Doctor",
            "Ward / bed",
            "Stay",
            "Status",
            "Dues",
            "Actions",
          ]}
          empty={!data?.data.length}
        >
          {data?.data.map((a) => (
            <tr key={a.id}>
              <td>
                <PatientLink patient={a.patient} />
                <div className="muted">ADM-{a.number}</div>
              </td>
              <td>{a.doctor.name}</td>
              <td>
                {a.bed.room.ward.name}
                <div className="muted">
                  Room {a.bed.room.number} · {a.bed.number}
                </div>
              </td>
              <td>
                {formatDate(a.admittedAt)}
                <div className="muted">
                  {Math.max(
                    1,
                    Math.ceil(
                      ((a.dischargedAt
                        ? new Date(a.dischargedAt).getTime()
                        : now) -
                        new Date(a.admittedAt).getTime()) /
                        86400000,
                    ),
                  )}{" "}
                  day(s)
                </div>
              </td>
              <td>
                <Badge value={a.status} />
              </td>
              <td>
                {a.bills.length
                  ? money(a.bills.reduce((n, b) => n + b.total - b.paid, 0))
                  : "Not billed"}
              </td>
              <td>
                <div className="actions">
                  {can(role, "billingWrite") && a.status !== "DISCHARGED" && (
                    <Link
                      href={`/billing?admissionId=${a.id}&patientId=${a.patientId}`}
                    >
                      Create bill
                    </Link>
                  )}
                  {can(role, "discharge") && a.status !== "DISCHARGED" && (
                    <Link href={`/discharge?admissionId=${a.id}`}>
                      {role === "GUEST" ? "View clearance" : "Discharge"}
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
