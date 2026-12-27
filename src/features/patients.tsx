"use client";
import { useState } from "react";
import Link from "next/link";
import {
  can,
  age,
  formatDate,
  hospitalDate,
  money,
  uhid,
  type Role,
} from "@/lib/domain";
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
  type Field,
  type PageData,
} from "@/components/ui";
import type { Patient, PatientDetail } from "@/types/view";
const fields: Field[] = [
  { name: "name", label: "Full name" },
  { name: "dob", label: "Date of birth", type: "date", max: hospitalDate() },
  {
    name: "gender",
    label: "Gender",
    options: ["FEMALE", "MALE", "OTHER"].map((value) => ({
      value,
      label: value,
    })),
  },
  { name: "phone", label: "Phone number", type: "tel" },
  { name: "address", label: "Address", type: "textarea" },
  { name: "emergencyName", label: "Emergency contact name" },
  { name: "emergencyPhone", label: "Emergency contact number", type: "tel" },
  {
    name: "bloodGroup",
    label: "Blood group",
    required: false,
    options: ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map(
      (value) => ({ value, label: value }),
    ),
  },
];
export function Patients({ role }: { role: Role }) {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState("");
  const { data, error, loading, reload } = useApi<PageData<Patient>>(
    `patients?q=${encodeURIComponent(q)}&page=${page}`,
  );
  return (
    <>
      <Header
        title="Patient directory"
        subtitle="One record for every step of the patient journey."
      >
        {can(role, "patientWrite") && (
          <button onClick={() => setCreating(!creating)}>
            {creating ? "Close form" : "+ Register patient"}
          </button>
        )}
      </Header>
      {notice && (
        <div className="success" role="status">
          {notice}
        </div>
      )}
      {creating && (
        <section className="panel">
          <h2>Register patient</h2>
          <Form
            fields={fields}
            submit="Register patient"
            onSubmit={async (values) => {
              const result = await api<{ data: Patient }>(
                "patients",
                "POST",
                values,
              );
              setNotice(`Patient registered · ${uhid(result.data.uhid)}`);
              setCreating(false);
              await reload();
            }}
          />
        </section>
      )}
      <section className="panel">
        <div className="toolbar">
          <input
            aria-label="Search patients"
            placeholder="Search name, UHID or phone…"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <ErrorNotice error={error} />
        {loading ? (
          <p role="status">Loading patients…</p>
        ) : (
          <Table
            headings={[
              "Patient / UHID",
              "Age / gender",
              "Phone",
              "Emergency contact",
              "",
            ]}
            empty={!data?.data.length}
          >
            {data?.data.map((p) => (
              <tr key={p.id}>
                <td>
                  <PatientLink patient={p} />
                </td>
                <td>
                  {age(p.dob)} years · {p.gender}
                </td>
                <td>{p.phone}</td>
                <td>{p.emergencyName}</td>
                <td>
                  <Link href={`/patients/${p.id}`}>Open record →</Link>
                </td>
              </tr>
            ))}
          </Table>
        )}
        {data && <Pagination {...data} onChange={setPage} />}
      </section>
    </>
  );
}
export function PatientProfile({ id, role }: { id: string; role: Role }) {
  const { data, error, reload } = useApi<{ data: PatientDetail }>(
    `patients/${id}`,
  );
  const [editing, setEditing] = useState(false);
  const p = data?.data;
  if (!p) return <ErrorNotice error={error || "Loading patient record…"} />;
  return (
    <>
      <Header
        title={p.name}
        subtitle={`${uhid(p.uhid)} · ${age(p.dob)} years · ${p.gender}`}
      >
        <Link className="button secondary" href="/patients">
          Directory
        </Link>
        {can(role, "patientWrite") && (
          <button onClick={() => setEditing(!editing)}>
            {editing ? "Close form" : "Edit demographics"}
          </button>
        )}
      </Header>
      <ErrorNotice error={error} />
      {editing && (
        <section className="panel">
          <h2>Edit demographics</h2>
          <Form
            fields={fields}
            initial={{
              name: p.name,
              dob: p.dob.slice(0, 10),
              gender: p.gender,
              phone: p.phone,
              address: p.address,
              emergencyName: p.emergencyName,
              emergencyPhone: p.emergencyPhone,
              bloodGroup: p.bloodGroup ?? "",
            }}
            onSubmit={async (v) => {
              await api(`patients/${id}`, "PATCH", v);
              setEditing(false);
              await reload();
            }}
          />
        </section>
      )}
      <div className="split">
        <section className="panel">
          <h2>Patient information</h2>
          <p>
            <strong>Contact</strong> · {p.phone}
          </p>
          <p>
            <strong>Address</strong> · {p.address}
          </p>
          <p>
            <strong>Emergency contact</strong> · {p.emergencyName} ·{" "}
            {p.emergencyPhone}
          </p>
          <p>
            <strong>Blood group</strong> · {p.bloodGroup || "Not recorded"}
          </p>
        </section>
        <section className="panel">
          <h2>{role === "GUEST" ? "Record summary" : "Next steps"}</h2>
          {role === "GUEST" && (
            <p>
              {p.appointments.length} appointments · {p.admissions.length}{" "}
              admissions · {p.bills.length} invoices
            </p>
          )}
          <div className="actions">
            {can(role, "appointmentWrite") && (
              <Link className="button" href={`/appointments?patientId=${id}`}>
                Book appointment
              </Link>
            )}
            {can(role, "admissionWrite") && (
              <Link
                className="button secondary"
                href={`/admissions?patientId=${id}`}
              >
                Create admission
              </Link>
            )}
            {can(role, "billingWrite") && (
              <Link
                className="button secondary"
                href={`/billing?patientId=${id}`}
              >
                Create bill
              </Link>
            )}
          </div>
          <p className="muted">
            History below shows records available to your role.
          </p>
        </section>
      </div>
      {can(role, "appointments") && (
        <section className="panel">
          <h2>Appointment history</h2>
          <Table
            headings={["Date", "Doctor", "Status"]}
            empty={!p.appointments.length}
          >
            {p.appointments.map((a) => (
              <tr key={a.id}>
                <td>{formatDate(a.startsAt)}</td>
                <td>{a.doctor.name}</td>
                <td>
                  <Badge value={a.status} />
                </td>
              </tr>
            ))}
          </Table>
        </section>
      )}
      {can(role, "consultations") && (
        <section className="panel">
          <h2>Clinical history</h2>
          {!p.consultations.length && (
            <p className="muted">No consultations recorded.</p>
          )}
          {p.consultations.map((c) => (
            <article
              key={c.id}
              style={{
                borderBottom: "1px solid var(--line)",
                padding: "15px 0",
              }}
            >
              <h3>{c.diagnosis}</h3>
              <p className="muted">
                {formatDate(c.createdAt)} · {c.doctor.name}
              </p>
              <p>Symptoms: {c.symptoms}</p>
              <p>{c.notes}</p>
              <p>Advice: {c.advice}</p>
              {c.prescriptions.map((rx, i) => (
                <p key={i}>
                  {rx.medicine} · {rx.dosage} · {rx.frequency} · {rx.duration} ·{" "}
                  {rx.instructions}
                </p>
              ))}
            </article>
          ))}
        </section>
      )}
      <section className="panel">
        <h2>Admission & discharge history</h2>
        <Table
          headings={["Admission", "Doctor", "Bed", "Status", "Discharge"]}
          empty={!p.admissions.length}
        >
          {p.admissions.map((a) => (
            <tr key={a.id}>
              <td>
                ADM-{a.number}
                <div className="muted">{formatDate(a.admittedAt)}</div>
              </td>
              <td>{a.doctor.name}</td>
              <td>
                {a.bed.room.ward.name} / {a.bed.number}
              </td>
              <td>
                <Badge value={a.status} />
              </td>
              <td>
                {a.dischargedAt ? formatDate(a.dischargedAt) : "—"}
                {a.discharge && can(role, "discharge") && (
                  <div>
                    <Link href={`/discharge/${a.discharge.id}`}>
                      View summary
                    </Link>
                  </div>
                )}
              </td>
            </tr>
          ))}
        </Table>
      </section>
      {can(role, "billing") && (
        <section className="panel">
          <h2>Billing history</h2>
          <Table
            headings={["Invoice", "Total", "Outstanding", "Status"]}
            empty={!p.bills.length}
          >
            {p.bills.map((b) => (
              <tr key={b.id}>
                <td>
                  <Link href={`/billing/${b.id}`}>INV-{b.number}</Link>
                </td>
                <td>{money(b.total)}</td>
                <td>{money(b.total - b.paid)}</td>
                <td>
                  <Badge value={b.status} />
                </td>
              </tr>
            ))}
          </Table>
        </section>
      )}
    </>
  );
}
