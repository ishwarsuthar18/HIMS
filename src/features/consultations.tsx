"use client";
import { useState } from "react";
import Link from "next/link";
import {
  api,
  ErrorNotice,
  Form,
  Header,
  PatientLink,
  Pagination,
  useApi,
  type PageData,
} from "@/components/ui";
import { can, formatDate, type Role } from "@/lib/domain";
import type { Appointment, Consultation, Prescription } from "@/types/view";
export function Consultations({
  appointmentId,
  role,
}: {
  appointmentId?: string;
  role: Role;
}) {
  const [selected, setSelected] = useState(appointmentId ?? "");
  const [rx, setRx] = useState<Prescription[]>([]);
  const [notice, setNotice] = useState("");
  const [page, setPage] = useState(1);
  const waiting = useApi<PageData<Appointment>>(
    "appointments?status=CHECKED_IN&limit=100",
  );
  const appointment = useApi<{ data: Appointment }>(
    selected ? `appointments/${selected}` : "health",
  );
  const records = useApi<PageData<Consultation>>(`consultations?page=${page}`);
  return (
    <>
      <Header
        title="Consultations"
        subtitle={
          role === "GUEST"
            ? "Browse fictional visits and consultation notes."
            : "Record a visit, clinical notes and manually entered prescriptions."
        }
      />
      <ErrorNotice
        error={waiting.error || records.error || appointment.error}
      />
      {notice && (
        <div className="success" role="status">
          {notice}
        </div>
      )}
      {can(role, "consultationWrite") && (
        <section className="panel">
          <h2>Complete a checked-in visit</h2>
          <label>
            Appointment
            <select
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
            >
              <option value="">Select checked-in appointment…</option>
              {waiting.data?.data.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.patient.name} · {a.doctor.name} · {formatDate(a.startsAt)}
                </option>
              ))}
            </select>
          </label>
          {selected && appointment.data?.data && (
            <>
              <p>
                <strong>{appointment.data.data.patient.name}</strong> ·{" "}
                {appointment.data.data.reason}
              </p>
              <Form
                key={selected}
                fields={[
                  { name: "symptoms", label: "Symptoms", type: "textarea" },
                  { name: "diagnosis", label: "Diagnosis", type: "textarea" },
                  {
                    name: "notes",
                    label: "Clinical notes",
                    type: "textarea",
                    required: false,
                  },
                  { name: "advice", label: "Advice", type: "textarea" },
                ]}
                submit="Complete consultation"
                onSubmit={async (v) => {
                  if (
                    !window.confirm(
                      "Complete this consultation and close the visit?",
                    )
                  )
                    return;
                  await api("consultations", "POST", {
                    ...v,
                    appointmentId: selected,
                    prescriptions: rx,
                  });
                  setSelected("");
                  setRx([]);
                  setNotice("Consultation saved and appointment completed.");
                  waiting.reload();
                  records.reload();
                }}
              >
                <div style={{ marginTop: 24 }}>
                  <h2>Prescription items</h2>
                  <p className="muted">
                    Manual demo entries only. No automated clinical
                    recommendations.
                  </p>
                  <div className="line-items">
                    {rx.map((item, i) => (
                      <div className="line-item" key={i}>
                        {(
                          [
                            "medicine",
                            "dosage",
                            "frequency",
                            "duration",
                            "instructions",
                          ] as const
                        ).map((key) => (
                          <label key={key}>
                            {key[0].toUpperCase() + key.slice(1)}
                            <input
                              required={key !== "instructions"}
                              value={item[key]}
                              onChange={(e) =>
                                setRx(
                                  rx.map((r, j) =>
                                    j === i
                                      ? { ...r, [key]: e.target.value }
                                      : r,
                                  ),
                                )
                              }
                            />
                          </label>
                        ))}
                        <button
                          className="secondary"
                          type="button"
                          onClick={() => setRx(rx.filter((_, j) => i !== j))}
                        >
                          Remove item
                        </button>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="secondary"
                    style={{ marginTop: 12 }}
                    onClick={() =>
                      setRx([
                        ...rx,
                        {
                          medicine: "",
                          dosage: "",
                          frequency: "",
                          duration: "",
                          instructions: "",
                        },
                      ])
                    }
                  >
                    + Add prescription
                  </button>
                </div>
              </Form>
            </>
          )}
        </section>
      )}
      <section className="panel">
        <h2>Recent consultations</h2>
        {!records.data?.data.length && (
          <p className="muted">No consultations yet.</p>
        )}
        {records.data?.data.map((c) => (
          <article
            key={c.id}
            style={{ padding: "18px 0", borderBottom: "1px solid var(--line)" }}
          >
            <div className="page-heading">
              <PatientLink patient={c.patient} />
              <span className="muted">
                {formatDate(c.createdAt)} · {c.doctor.name}
              </span>
            </div>
            <h3>{c.diagnosis}</h3>
            <p>{c.symptoms}</p>
            <p>{c.notes}</p>
            <p>Advice: {c.advice}</p>
            {c.prescriptions.map((r, i) => (
              <p key={i}>
                {r.medicine} · {r.dosage} · {r.frequency} · {r.duration}
              </p>
            ))}
            {can(role, "admissionWrite") && (
              <Link
                className="button secondary"
                href={`/admissions?patientId=${c.patientId}&consultationId=${c.id}`}
              >
                Admit from consultation
              </Link>
            )}
          </article>
        ))}
        {records.data && <Pagination {...records.data} onChange={setPage} />}
      </section>
    </>
  );
}
