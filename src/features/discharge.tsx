"use client";
import { useState } from "react";
import Link from "next/link";
import { can, formatDate, money, type Role } from "@/lib/domain";
import {
  Action,
  api,
  Badge,
  ErrorNotice,
  Form,
  Header,
  PatientLink,
  PrintButton,
  Table,
  useApi,
  type PageData,
} from "@/components/ui";
import type { Admission, Discharge } from "@/types/view";
export function Discharges({
  role,
  admissionId,
}: {
  role: Role;
  admissionId?: string;
}) {
  const [selected, setSelected] = useState(admissionId ?? "");
  const [notice, setNotice] = useState("");
  const admissions = useApi<PageData<Admission>>("admissions?limit=100");
  const record = useApi<{ data: Admission }>(
    selected ? `admissions/${selected}` : "health",
  );
  const history = useApi<PageData<Discharge>>("discharges?limit=100");
  const a = record.data?.data;
  return (
    <>
      <Header
        title="Discharge desk"
        subtitle={
          role === "GUEST"
            ? "View billing clearance and discharge summaries."
            : "Prepare the summary, settle dues and release the bed."
        }
      />
      {notice && (
        <div className="success" role="status">
          {notice}
        </div>
      )}
      <ErrorNotice error={record.error || admissions.error || history.error} />
      <section className="panel">
        <label>
          Admission
          <select
            value={selected}
            onChange={(e) => {
              setSelected(e.target.value);
              setNotice("");
            }}
          >
            <option value="">Select active admission…</option>
            {admissions.data?.data
              .filter((a) => a.status !== "DISCHARGED")
              .map((a) => (
                <option key={a.id} value={a.id}>
                  ADM-{a.number} · {a.patient.name}
                </option>
              ))}
          </select>
        </label>
      </section>
      {a && (
        <>
          <section className="panel">
            <div className="page-heading">
              <PatientLink patient={a.patient} />
              <Badge value={a.status} />
            </div>
            <p>
              Attending doctor: {a.doctor.name} · Bed {a.bed.number}
            </p>
            <h2>Billing clearance</h2>
            <Table
              headings={["Invoice", "Total", "Paid", "Outstanding"]}
              empty={!a.bills.length}
            >
              {a.bills.map((b) => (
                <tr key={b.id}>
                  <td>
                    {can(role, "billing") ? (
                      <Link href={`/billing/${b.id}`}>INV-{b.number}</Link>
                    ) : (
                      `INV-${b.number}`
                    )}
                  </td>
                  <td>{money(b.total)}</td>
                  <td>{money(b.paid)}</td>
                  <td>{money(b.total - b.paid)}</td>
                </tr>
              ))}
            </Table>
            {can(role, "billingWrite") && a.status !== "DISCHARGED" && (
              <Link
                className="button secondary"
                href={`/billing?admissionId=${a.id}&patientId=${a.patientId}`}
              >
                Create admission bill
              </Link>
            )}
          </section>
          {can(role, "dischargePrepare") && a.status !== "DISCHARGED" && (
            <section className="panel">
              <h2>Discharge summary</h2>
              <Form
                key={a.id}
                initial={{
                  diagnosis: a.discharge?.diagnosis ?? "",
                  summary: a.discharge?.summary ?? "",
                  advice: a.discharge?.advice ?? "",
                  followUpDate: a.discharge?.followUpDate?.slice(0, 10) ?? "",
                }}
                fields={[
                  {
                    name: "diagnosis",
                    label: "Final diagnosis",
                    type: "textarea",
                  },
                  {
                    name: "summary",
                    label: "Discharge summary",
                    type: "textarea",
                  },
                  {
                    name: "advice",
                    label: "Advice and follow-up instructions",
                    type: "textarea",
                  },
                  {
                    name: "followUpDate",
                    label: "Follow-up date",
                    type: "date",
                    required: false,
                  },
                ]}
                submit="Save discharge summary"
                onSubmit={async (v) => {
                  await api(`admissions/${a.id}/discharge/initiate`, "POST", {
                    ...v,
                    followUpDate: v.followUpDate || undefined,
                  });
                  setNotice(
                    "Summary prepared. Settle all admission bills before finalisation.",
                  );
                  record.reload();
                  history.reload();
                }}
              />
            </section>
          )}
          {a.discharge && (
            <section className="panel">
              <h2>Prepared summary</h2>
              <p>
                <strong>{a.discharge.diagnosis}</strong>
              </p>
              <p>{a.discharge.summary}</p>
              <p>{a.discharge.advice}</p>
              <Link href={`/discharge/${a.discharge.id}`}>
                View printable summary →
              </Link>
            </section>
          )}
          {can(role, "dischargeFinalise") && a.status !== "DISCHARGED" && (
            <section className="panel">
              <h2>Finalise discharge</h2>
              <p>
                The server checks billing clearance again before releasing the
                bed. This action closes the admission and its bills.
              </p>
              <Action
                label="Finalise discharge"
                path={`admissions/${a.id}/discharge/finalise`}
                confirm="Finalise discharge and release this bed? This cannot be undone."
                onDone={() => {
                  setNotice("Discharge completed. Bed is now available.");
                  record.reload();
                  admissions.reload();
                  history.reload();
                }}
              />
            </section>
          )}
        </>
      )}
      <section className="panel">
        <h2>Discharge history</h2>
        <Table
          headings={["Patient", "Admission", "Status", "Summary"]}
          empty={!history.data?.data.length}
        >
          {history.data?.data.map((d) => (
            <tr key={d.id}>
              <td>
                <PatientLink patient={d.admission.patient} />
              </td>
              <td>ADM-{d.admission.number}</td>
              <td>
                {d.finalisedAt
                  ? formatDate(d.finalisedAt)
                  : "Prepared · awaiting settlement"}
              </td>
              <td>
                <Link href={`/discharge/${d.id}`}>View summary</Link>
              </td>
            </tr>
          ))}
        </Table>
      </section>
    </>
  );
}
export function DischargeSummary({ id }: { id: string }) {
  const { data, error } = useApi<{ data: Discharge }>(`discharges/${id}`);
  const d = data?.data;
  if (!d) return <ErrorNotice error={error || "Loading summary…"} />;
  return (
    <div className="invoice">
      <Header title="Discharge summary" subtitle="WardDesk Demo Hospital">
        <PrintButton />
      </Header>
      <section className="panel">
        <PatientLink patient={d.admission.patient} />
        <p>
          ADM-{d.admission.number} · {d.admission.doctor.name}
        </p>
        <p>
          Admitted: {formatDate(d.admission.admittedAt)}
          <br />
          Discharged:{" "}
          {d.finalisedAt ? formatDate(d.finalisedAt) : "Not finalised"}
        </p>
        <h2>Final diagnosis</h2>
        <p>{d.diagnosis}</p>
        <h2>Summary</h2>
        <p style={{ whiteSpace: "pre-wrap" }}>{d.summary}</p>
        <h2>Advice & follow-up</h2>
        <p style={{ whiteSpace: "pre-wrap" }}>{d.advice}</p>
        {d.followUpDate && <p>Follow-up date: {d.followUpDate.slice(0, 10)}</p>}
        <p className="muted">
          Fictional evaluation record. Not for clinical use.
        </p>
      </section>
    </div>
  );
}
