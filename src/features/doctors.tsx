"use client";
import { useState } from "react";
import { can, money, type Role } from "@/lib/domain";
import {
  api,
  Badge,
  ErrorNotice,
  Form,
  Header,
  Pagination,
  Table,
  useApi,
  type PageData,
} from "@/components/ui";
import { toPaise } from "./billing";
import type { Availability, Department, Doctor } from "@/types/view";
const days = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const time = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
const minute = (value: string) => {
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
};
function DoctorForm({
  doctor,
  onDone,
}: {
  doctor?: Doctor;
  onDone: () => void;
}) {
  const departments = useApi<PageData<Department>>("departments");
  const users =
    useApi<PageData<{ id: string; name: string; role: string }>>(
      "users?limit=100",
    );
  const [schedule, setSchedule] = useState<Availability[]>(
    doctor?.availability ??
      [1, 2, 3, 4, 5].map((day) => ({
        day,
        startMinute: 540,
        endMinute: 1020,
        slotMinutes: 30,
      })),
  );
  return (
    <section className="panel">
      <h2>{doctor ? "Edit doctor" : "Create doctor"}</h2>
      <Form
        initial={
          doctor
            ? {
                name: doctor.name,
                departmentId: doctor.departmentId,
                speciality: doctor.speciality,
                phone: doctor.phone,
                fee: (doctor.fee / 100).toFixed(2),
                active: String(doctor.active),
                userId: doctor.userId ?? "",
              }
            : { active: "true" }
        }
        fields={[
          { name: "name", label: "Doctor name" },
          {
            name: "departmentId",
            label: "Department",
            options:
              departments.data?.data.map((d) => ({
                value: d.id,
                label: d.name,
              })) ?? [],
          },
          { name: "speciality", label: "Speciality" },
          { name: "phone", label: "Phone" },
          {
            name: "fee",
            label: "Consultation fee (INR)",
            type: "number",
            min: "0",
            step: "0.01",
          },
          {
            name: "active",
            label: "Status",
            options: [
              { value: "true", label: "Active" },
              { value: "false", label: "Inactive" },
            ],
          },
          {
            name: "userId",
            label: "Doctor login account (optional)",
            required: false,
            options:
              users.data?.data
                .filter((u) => u.role === "DOCTOR")
                .map((u) => ({ value: u.id, label: u.name })) ?? [],
          },
        ]}
        submit="Save doctor"
        onSubmit={async (v) => {
          await api(
            doctor ? `doctors/${doctor.id}` : "doctors",
            doctor ? "PATCH" : "POST",
            {
              ...v,
              userId: v.userId || null,
              fee: toPaise(v.fee),
              active: v.active === "true",
              availability: schedule,
            },
          );
          onDone();
        }}
      >
        <div style={{ marginTop: 22 }}>
          <h2>Weekly availability · IST</h2>
          {days.map((day, index) => {
            const current = schedule.find((s) => s.day === index);
            return (
              <div className="line-item" key={day} style={{ marginBottom: 10 }}>
                <label>
                  {day}
                  <select
                    value={current ? "on" : "off"}
                    onChange={(e) =>
                      setSchedule(
                        e.target.value === "on"
                          ? [
                              ...schedule,
                              {
                                day: index,
                                startMinute: 540,
                                endMinute: 1020,
                                slotMinutes: 30,
                              },
                            ]
                          : schedule.filter((s) => s.day !== index),
                      )
                    }
                  >
                    <option value="off">Unavailable</option>
                    <option value="on">Available</option>
                  </select>
                </label>
                {current && (
                  <>
                    {(["startMinute", "endMinute"] as const).map((key) => (
                      <label key={key}>
                        {key === "startMinute" ? "Start time" : "End time"}
                        <input
                          type="time"
                          required
                          value={time(current[key])}
                          onChange={(e) =>
                            setSchedule(
                              schedule.map((s) =>
                                s.day === index
                                  ? { ...s, [key]: minute(e.target.value) }
                                  : s,
                              ),
                            )
                          }
                        />
                      </label>
                    ))}
                    <label>
                      Slot minutes
                      <input
                        type="number"
                        min="5"
                        max="120"
                        required
                        value={current.slotMinutes}
                        onChange={(e) =>
                          setSchedule(
                            schedule.map((s) =>
                              s.day === index
                                ? { ...s, slotMinutes: Number(e.target.value) }
                                : s,
                            ),
                          )
                        }
                      />
                    </label>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </Form>
    </section>
  );
}
export function Doctors({ role }: { role: Role }) {
  const [editing, setEditing] = useState<Doctor | null | undefined>();
  const [q, setQ] = useState("");
  const [department, setDepartment] = useState("");
  const [page, setPage] = useState(1);
  const doctors = useApi<PageData<Doctor>>(
    `doctors?page=${page}&q=${encodeURIComponent(q)}&departmentId=${department}`,
  );
  const departments = useApi<PageData<Department>>("departments");
  return (
    <>
      <Header
        title="Doctors & schedules"
        subtitle="Care teams, consultation fees and weekly availability."
      >
        {can(role, "configuration") && (
          <button
            onClick={() => setEditing(editing === undefined ? null : undefined)}
          >
            {editing === undefined ? "+ Add doctor" : "Close form"}
          </button>
        )}
      </Header>
      {editing !== undefined && (
        <DoctorForm
          key={editing?.id ?? "new"}
          doctor={editing ?? undefined}
          onDone={() => {
            setEditing(undefined);
            doctors.reload();
          }}
        />
      )}
      <section className="panel">
        <div className="toolbar">
          <input
            aria-label="Search doctors"
            value={q}
            placeholder="Search doctor…"
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
          <select
            aria-label="Filter department"
            value={department}
            onChange={(e) => {
              setDepartment(e.target.value);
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
        <ErrorNotice error={doctors.error} />
        <Table
          headings={[
            "Doctor",
            "Department",
            "Consultation fee",
            "Availability (IST)",
            "Status",
            ...(can(role, "configuration") ? ["Actions"] : []),
          ]}
          empty={!doctors.data?.data.length}
        >
          {doctors.data?.data.map((d) => (
            <tr key={d.id}>
              <td>
                <strong>{d.name}</strong>
                <div className="muted">
                  {d.speciality} · {d.phone}
                </div>
              </td>
              <td>{d.department.name}</td>
              <td>{money(d.fee)}</td>
              <td>
                {d.availability.map((a) => (
                  <div key={a.day} style={{ fontSize: 11 }}>
                    {days[a.day].slice(0, 3)} {time(a.startMinute)}–
                    {time(a.endMinute)} / {a.slotMinutes} min
                  </div>
                ))}
              </td>
              <td>
                <Badge value={d.active ? "ACTIVE" : "INACTIVE"} />
              </td>
              {can(role, "configuration") && (
                <td>
                  <button className="secondary" onClick={() => setEditing(d)}>
                    Edit
                  </button>
                </td>
              )}
            </tr>
          ))}
        </Table>
        {doctors.data && <Pagination {...doctors.data} onChange={setPage} />}
      </section>
    </>
  );
}
