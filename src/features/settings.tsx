"use client";
import { useState } from "react";
import {
  api,
  ErrorNotice,
  Form,
  Header,
  Table,
  useApi,
  type Field,
  type PageData,
} from "@/components/ui";
import { toPaise } from "./billing";
type CatalogRow = {
  id: string;
  name?: string;
  number?: string;
  email?: string;
  role?: string;
  active?: boolean;
  description?: string;
  type?: string;
  wardId?: string;
  roomId?: string;
  dailyRate?: number;
  ward?: { name: string };
  room?: { number: string };
};
export function Settings() {
  const [tab, setTab] = useState("departments");
  const [editing, setEditing] = useState<CatalogRow | null | undefined>();
  const records = useApi<PageData<CatalogRow>>(`${tab}?limit=100`);
  const wards = useApi<PageData<CatalogRow>>("wards");
  const rooms = useApi<PageData<CatalogRow>>("rooms");
  const [notice, setNotice] = useState("");
  const active: Field = {
    name: "active",
    label: "Status",
    options: [
      { value: "true", label: "Active" },
      { value: "false", label: "Inactive" },
    ],
  };
  const fieldMap: Record<string, Field[]> = {
    departments: [
      { name: "name", label: "Department name" },
      { name: "description", label: "Description", required: false },
      active,
    ],
    wards: [
      { name: "name", label: "Ward name" },
      { name: "type", label: "Ward type" },
      { name: "description", label: "Description", required: false },
    ],
    rooms: [
      {
        name: "wardId",
        label: "Ward",
        options:
          wards.data?.data.map((w) => ({ value: w.id, label: w.name! })) ?? [],
      },
      { name: "number", label: "Room number" },
      { name: "type", label: "Room type" },
    ],
    beds: [
      {
        name: "roomId",
        label: "Room",
        options:
          rooms.data?.data.map((r) => ({
            value: r.id,
            label: `${r.ward?.name} / ${r.number}`,
          })) ?? [],
      },
      { name: "number", label: "Bed number" },
      {
        name: "dailyRate",
        label: "Daily rate (INR)",
        type: "number",
        min: "0",
        step: "0.01",
      },
    ],
    users: [
      { name: "name", label: "Full name" },
      { name: "email", label: "Email", type: "email" },
      {
        name: "role",
        label: "Role",
        options: ["ADMIN", "RECEPTION", "DOCTOR", "BILLING", "NURSE"].map(
          (value) => ({ value, label: value }),
        ),
      },
      active,
      {
        name: "password",
        label: editing
          ? "New password (leave blank to keep)"
          : "Password (at least 12 characters)",
        type: "password",
        required: !editing,
      },
    ],
  };
  const initial: Record<string, string> = { active: "true" };
  if (editing)
    for (const [key, value] of Object.entries(editing))
      if (value !== null && typeof value !== "object")
        initial[key] = String(value);
  return (
    <>
      <Header
        title="Administration"
        subtitle="Manage users, departments and hospital capacity."
      >
        <button
          onClick={() => setEditing(editing === undefined ? null : undefined)}
        >
          {editing === undefined ? "+ Add record" : "Close form"}
        </button>
      </Header>
      <div className="toolbar">
        {["departments", "wards", "rooms", "beds", "users"].map((t) => (
          <button
            key={t}
            className={tab === t ? "" : "secondary"}
            onClick={() => {
              setTab(t);
              setEditing(undefined);
              setNotice("");
            }}
          >
            {t[0].toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>
      {notice && (
        <div className="success" role="status">
          {notice}
        </div>
      )}
      {editing !== undefined && (
        <section className="panel">
          <h2>
            {editing ? "Edit" : "Create"} {tab.slice(0, -1)}
          </h2>
          <Form
            key={`${tab}-${editing?.id ?? "new"}`}
            fields={fieldMap[tab]}
            initial={initial}
            onSubmit={async (v) => {
              const body: Record<string, unknown> = { ...v };
              if ("active" in v) body.active = v.active === "true";
              if (tab === "beds") body.dailyRate = toPaise(v.dailyRate);
              if (tab === "users" && !v.password) delete body.password;
              if (
                editing &&
                !window.confirm("Save these configuration changes?")
              )
                return;
              await api(
                editing ? `${tab}/${editing.id}` : tab,
                editing ? "PATCH" : "POST",
                body,
              );
              setEditing(undefined);
              setNotice("Record saved.");
              records.reload();
              wards.reload();
              rooms.reload();
            }}
          />
        </section>
      )}
      <section className="panel">
        <ErrorNotice error={records.error} />
        <Table
          headings={["Name / number", "Details", "Status", "Actions"]}
          empty={!records.data?.data.length}
        >
          {records.data?.data.map((r) => (
            <tr key={r.id}>
              <td>{r.name ?? r.number}</td>
              <td>
                {r.email ??
                  r.description ??
                  r.ward?.name ??
                  r.room?.number ??
                  r.type}
                {r.role && ` · ${r.role}`}
              </td>
              <td>
                {r.active === undefined
                  ? "—"
                  : r.active
                    ? "Active"
                    : "Inactive"}
              </td>
              <td>
                {tab !== "beds" && (
                  <button className="secondary" onClick={() => setEditing(r)}>
                    Edit
                  </button>
                )}
              </td>
            </tr>
          ))}
        </Table>
      </section>
    </>
  );
}
