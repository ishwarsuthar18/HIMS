"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { can, type Role, formatDate, money, totals, uhid } from "@/lib/domain";
import {
  api,
  Badge,
  ErrorNotice,
  Form,
  Header,
  Pagination,
  PatientLink,
  PrintButton,
  Table,
  useApi,
  type PageData,
} from "@/components/ui";
import type {
  Admission,
  Appointment,
  Bill,
  BillItem,
  Patient,
} from "@/types/view";
export function toPaise(value: string) {
  if (!/^\d+(\.\d{1,2})?$/.test(value))
    throw new Error("Enter a non-negative amount with at most two decimals.");
  const [whole, fraction = ""] = value.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}
type ItemDraft = {
  category: string;
  description: string;
  quantity: string;
  price: string;
};
const blankItem: ItemDraft = {
  category: "OTHER",
  description: "",
  quantity: "1",
  price: "0.00",
};
function itemValues(items: ItemDraft[]): BillItem[] {
  return items.map((i) => ({
    category: i.category,
    description: i.description,
    quantity: Number(i.quantity),
    unitPrice: toPaise(i.price),
  }));
}
function ItemsEditor({
  items,
  onChange,
}: {
  items: ItemDraft[];
  onChange: (items: ItemDraft[]) => void;
}) {
  function update(index: number, key: keyof ItemDraft, value: string) {
    onChange(
      items.map((item, i) => (i === index ? { ...item, [key]: value } : item)),
    );
  }
  return (
    <div style={{ marginTop: 24 }}>
      <h2>Itemised charges</h2>
      <div className="line-items">
        {items.map((item, i) => (
          <div className="line-item" key={i}>
            <label>
              Category
              <select
                value={item.category}
                onChange={(e) => update(i, "category", e.target.value)}
              >
                {[
                  "CONSULTATION",
                  "ROOM",
                  "PROCEDURE",
                  "LAB",
                  "PHARMACY",
                  "OTHER",
                ].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              Description
              <input
                required
                maxLength={200}
                value={item.description}
                onChange={(e) => update(i, "description", e.target.value)}
              />
            </label>
            <label>
              Quantity
              <input
                required
                type="number"
                min="1"
                max="10000"
                step="1"
                value={item.quantity}
                onChange={(e) => update(i, "quantity", e.target.value)}
              />
            </label>
            <label>
              Unit price (INR)
              <input
                required
                type="number"
                min="0"
                step="0.01"
                value={item.price}
                onChange={(e) => update(i, "price", e.target.value)}
              />
            </label>
            <div>
              <p className="muted">Line total</p>
              <strong>
                {/^\d+(\.\d{1,2})?$/.test(item.price)
                  ? money(toPaise(item.price) * Number(item.quantity))
                  : "—"}
              </strong>
            </div>
            <button
              type="button"
              className="secondary"
              disabled={items.length === 1}
              onClick={() => onChange(items.filter((_, index) => index !== i))}
            >
              Remove charge
            </button>
          </div>
        ))}
      </div>
      <button
        type="button"
        className="secondary"
        style={{ marginTop: 12 }}
        onClick={() => onChange([...items, { ...blankItem }])}
      >
        + Add charge
      </button>
    </div>
  );
}
export function BillForm({
  patientId,
  admissionId,
  bill,
  onDone,
}: {
  patientId?: string;
  admissionId?: string;
  bill?: Bill;
  onDone: (id: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [selectedPatient, setSelectedPatient] = useState(
    patientId ?? bill?.patientId ?? "",
  );
  const patients = useApi<PageData<Patient>>(
    `patients?limit=100&q=${encodeURIComponent(search)}`,
  );
  const admissions = useApi<PageData<Admission>>("admissions?limit=100");
  const appointments = useApi<PageData<Appointment>>("lookups/appointments");
  const [items, setItems] = useState<ItemDraft[]>(
    bill
      ? bill.items.map((i) => ({
          category: i.category,
          description: i.description,
          quantity: String(i.quantity),
          price: (i.unitPrice / 100).toFixed(2),
        }))
      : [{ ...blankItem }],
  );
  const [selectedAdmission, setSelectedAdmission] = useState(admissionId ?? "");
  return (
    <section className="panel">
      <h2>{bill ? "Edit invoice" : "Create invoice"}</h2>
      <ErrorNotice error={patients.error || admissions.error} />
      {!bill && (
        <div className="form-grid" style={{ marginBottom: 18 }}>
          <label>
            Find patient
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, UHID or phone"
            />
          </label>
          <label>
            Patient
            <select
              required
              value={selectedPatient}
              onChange={(e) => {
                setSelectedPatient(e.target.value);
                setSelectedAdmission("");
              }}
            >
              <option value="">Select patient…</option>
              {patients.data?.data.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {uhid(p.uhid)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Admission (optional)
            <select
              value={selectedAdmission}
              onChange={(e) => setSelectedAdmission(e.target.value)}
            >
              <option value="">No admission</option>
              {admissions.data?.data
                .filter(
                  (a) =>
                    a.patientId === selectedPatient &&
                    a.status !== "DISCHARGED",
                )
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    ADM-{a.number} · {a.bed.number}
                  </option>
                ))}
            </select>
          </label>
          {selectedAdmission && (
            <div>
              <p className="muted">
                Room charges use the admission&apos;s saved daily rate.
              </p>
              <button
                className="secondary"
                type="button"
                disabled={
                  !admissions.data?.data.some((a) => a.id === selectedAdmission)
                }
                onClick={() => {
                  const a = admissions.data?.data.find(
                    (a) => a.id === selectedAdmission,
                  );
                  if (a)
                    setItems([
                      ...items.filter((i) => i.description),
                      {
                        category: "ROOM",
                        description: `Room ${a.bed.room.number} / bed ${a.bed.number}`,
                        quantity: String(
                          Math.max(
                            1,
                            Math.ceil(
                              (Date.now() - new Date(a.admittedAt).getTime()) /
                                86400000,
                            ),
                          ),
                        ),
                        price: (a.dailyRate / 100).toFixed(2),
                      },
                    ]);
                }}
              >
                Add room charges
              </button>
            </div>
          )}
        </div>
      )}
      <Form
        key={bill?.id ?? selectedPatient}
        initial={{
          discount: bill ? (bill.discount / 100).toFixed(2) : "0",
          taxBps: bill ? String(bill.taxBps) : "0",
        }}
        fields={[
          ...(!bill && !selectedAdmission
            ? [
                {
                  name: "appointmentId",
                  label: "Appointment (optional)",
                  required: false,
                  options:
                    appointments.data?.data
                      ?.filter((a) => a.patientId === selectedPatient)
                      .map((a) => ({
                        value: a.id,
                        label: formatDate(a.startsAt),
                      })) ?? [],
                },
              ]
            : []),
          {
            name: "discount",
            label: "Discount (INR)",
            type: "number",
            min: "0",
            step: "0.01",
          },
          {
            name: "taxBps",
            label: "Tax (basis points; 100 = 1%)",
            type: "number",
            min: "0",
            max: "10000",
            step: "1",
          },
        ]}
        submit={bill ? "Save invoice" : "Create invoice"}
        onSubmit={async (v) => {
          if (!selectedPatient) throw new Error("Select a patient.");
          const charges = itemValues(items);
          const discount = toPaise(v.discount);
          const taxBps = Number(v.taxBps);
          totals(charges, discount, taxBps);
          const body = {
            items: charges,
            discount,
            taxBps,
            ...(!bill
              ? {
                  patientId: selectedPatient,
                  ...(selectedAdmission
                    ? { admissionId: selectedAdmission }
                    : {}),
                  ...(v.appointmentId
                    ? { appointmentId: v.appointmentId }
                    : {}),
                }
              : {}),
          };
          const result = await api<{ data: Bill }>(
            bill ? `bills/${bill.id}` : "bills",
            bill ? "PATCH" : "POST",
            body,
          );
          onDone(result.data.id);
        }}
      >
        <ItemsEditor items={items} onChange={setItems} />
        <p className="muted">
          All authoritative totals are calculated on the server. Zero tax is the
          demo default.
        </p>
      </Form>
    </section>
  );
}
export function Billing({
  role,
  patientId,
  admissionId,
}: {
  role: Role;
  patientId?: string;
  admissionId?: string;
}) {
  const router = useRouter();
  const [creating, setCreating] = useState(!!patientId || !!admissionId);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const { data, error } = useApi<PageData<Bill>>(
    `bills?q=${encodeURIComponent(q)}&status=${status}&page=${page}`,
  );
  return (
    <>
      <Header
        title="Billing & payments"
        subtitle="Itemised invoices, payment history and outstanding balances."
      >
        {can(role, "billingWrite") && (
          <button onClick={() => setCreating(!creating)}>
            {creating ? "Close form" : "+ Create invoice"}
          </button>
        )}
      </Header>
      {can(role, "billingWrite") && creating && (
        <BillForm
          patientId={patientId}
          admissionId={admissionId}
          onDone={(id) => router.push(`/billing/${id}`)}
        />
      )}
      <section className="panel">
        <div className="toolbar">
          <input
            aria-label="Search bills"
            placeholder="Search patient…"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
          <select
            aria-label="Filter payment status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All statuses</option>
            {["UNPAID", "PARTIALLY_PAID", "PAID"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        <ErrorNotice error={error} />
        <Table
          headings={[
            "Invoice",
            "Patient",
            "Total",
            "Paid",
            "Outstanding",
            "Status",
          ]}
          empty={!data?.data.length}
        >
          {data?.data.map((b) => (
            <tr key={b.id}>
              <td>
                <Link href={`/billing/${b.id}`}>INV-{b.number}</Link>
                <div className="muted">{formatDate(b.createdAt)}</div>
              </td>
              <td>
                <PatientLink patient={b.patient} />
              </td>
              <td>{money(b.total)}</td>
              <td>{money(b.paid)}</td>
              <td>{money(b.total - b.paid)}</td>
              <td>
                <Badge value={b.status} />
              </td>
            </tr>
          ))}
        </Table>
        {data && <Pagination {...data} onChange={setPage} />}
      </section>
    </>
  );
}
export function Invoice({ id, role }: { id: string; role: Role }) {
  const { data, error, reload } = useApi<{ data: Bill }>(`bills/${id}`);
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState("");
  const [key, setKey] = useState(() => crypto.randomUUID());
  const b = data?.data;
  if (!b) return <ErrorNotice error={error || "Loading invoice…"} />;
  const closed =
    !can(role, "billingWrite") || b.admission?.status === "DISCHARGED";
  return (
    <div className="invoice">
      <Header
        title={`Invoice INV-${b.number}`}
        subtitle="WardDesk Demo Hospital"
      >
        <PrintButton />
        {!closed && (
          <button onClick={() => setEditing(!editing)}>
            {editing ? "Close form" : "Edit invoice"}
          </button>
        )}
      </Header>
      <ErrorNotice error={error} />
      {notice && (
        <div className="success" role="status">
          {notice}
        </div>
      )}
      {!closed && editing && (
        <BillForm
          bill={b}
          onDone={() => {
            setEditing(false);
            reload();
          }}
        />
      )}
      <section className="panel">
        <div className="page-heading">
          <div>
            <PatientLink patient={b.patient} />
            <p className="muted">
              {b.patient.address}
              <br />
              {b.patient.phone}
            </p>
          </div>
          <div>
            <Badge value={b.status} />
            <p>{formatDate(b.createdAt)}</p>
            {b.admission && <p>Admission ADM-{b.admission.number}</p>}
          </div>
        </div>
        <Table
          headings={["Description", "Category", "Qty", "Unit price", "Amount"]}
        >
          {b.items.map((i, index) => (
            <tr key={index}>
              <td>{i.description}</td>
              <td>{i.category}</td>
              <td>{i.quantity}</td>
              <td>{money(i.unitPrice)}</td>
              <td>{money(i.unitPrice * i.quantity)}</td>
            </tr>
          ))}
        </Table>
        <div style={{ textAlign: "right", marginTop: 20, lineHeight: 2 }}>
          Subtotal: {money(b.subtotal)}
          <br />
          Discount: −{money(b.discount)}
          <br />
          Tax: {money(b.tax)}
          <br />
          <strong>Grand total: {money(b.total)}</strong>
          <br />
          Paid: {money(b.paid)}
          <br />
          <strong>
            Outstanding:{" "}
            <span data-testid="outstanding">{money(b.total - b.paid)}</span>
          </strong>
        </div>
        <p className="muted">
          Fictional evaluation invoice. Not a tax document.
        </p>
      </section>
      {!closed && b.total > b.paid && (
        <section className="panel no-print">
          <h2>Record payment</h2>
          <Form
            key={key}
            initial={{
              amount: ((b.total - b.paid) / 100).toFixed(2),
              mode: "CASH",
            }}
            fields={[
              {
                name: "amount",
                label: "Payment amount (INR)",
                type: "number",
                min: "0.01",
                max: ((b.total - b.paid) / 100).toFixed(2),
                step: "0.01",
              },
              {
                name: "mode",
                label: "Payment mode",
                options: ["CASH", "UPI", "CARD", "BANK_TRANSFER"].map(
                  (value) => ({ value, label: value.replaceAll("_", " ") }),
                ),
              },
              { name: "reference", label: "Reference number", required: false },
            ]}
            submit="Record payment"
            onSubmit={async (v) => {
              if (!window.confirm("Confirm this payment record?")) return;
              await api(`bills/${id}/payments`, "POST", {
                amount: toPaise(v.amount),
                mode: v.mode,
                reference: v.reference,
                requestKey: key,
              });
              setKey(crypto.randomUUID());
              setNotice("Payment recorded.");
              await reload();
            }}
          />
        </section>
      )}
      <section className="panel">
        <h2>Payment history</h2>
        <Table
          headings={["Date", "Mode", "Reference", "Amount"]}
          empty={!b.payments.length}
        >
          {b.payments.map((p) => (
            <tr key={p.id}>
              <td>{formatDate(p.createdAt)}</td>
              <td>{p.mode}</td>
              <td>{p.reference || "—"}</td>
              <td>{money(p.amount)}</td>
            </tr>
          ))}
        </Table>
      </section>
      {b.admissionId && (
        <Link
          className="button no-print"
          href={`/discharge?admissionId=${b.admissionId}`}
        >
          Continue to discharge →
        </Link>
      )}
    </div>
  );
}
