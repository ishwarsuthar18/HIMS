"use client";
import { useState } from "react";
import { BedDouble, RefreshCw } from "lucide-react";
import { can, money, type Role } from "@/lib/domain";
import {
  Action,
  Badge,
  ErrorNotice,
  Header,
  Pagination,
  useApi,
  type PageData,
} from "@/components/ui";
import type { Bed, Room, Ward } from "@/types/view";
const statuses = ["AVAILABLE", "OCCUPIED", "CLEANING", "MAINTENANCE"] as const;
type Inventory = PageData<Bed> & {
  counts: Record<(typeof statuses)[number], number>;
};
export function Beds({ role }: { role: Role }) {
  const [ward, setWard] = useState("");
  const [room, setRoom] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const beds = useApi<Inventory>(
    `beds?limit=30&page=${page}&wardId=${ward}&roomId=${room}&status=${status}`,
  );
  const wards = useApi<PageData<Ward>>("wards");
  const rooms = useApi<PageData<Room>>("rooms");
  return (
    <>
      <Header
        title="Ward & bed availability"
        subtitle="Select a status to filter beds in the chosen ward or room."
      >
        <button
          className="secondary"
          disabled={beds.loading}
          onClick={beds.reload}
        >
          <RefreshCw size={16} /> Refresh
        </button>
      </Header>
      <section className="panel">
        <div className="toolbar">
          <select
            aria-label="Filter ward"
            value={ward}
            onChange={(e) => {
              setWard(e.target.value);
              setRoom("");
              setPage(1);
            }}
          >
            <option value="">All wards</option>
            {wards.data?.data.map((w) => (
              <option value={w.id} key={w.id}>
                {w.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter room"
            value={room}
            onChange={(e) => {
              setRoom(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All rooms</option>
            {rooms.data?.data
              .filter((r) => !ward || r.wardId === ward)
              .map((r) => (
                <option key={r.id} value={r.id}>
                  {r.ward.name} / {r.number}
                </option>
              ))}
          </select>
          {(ward || room || status) && (
            <button
              className="secondary"
              onClick={() => {
                setWard("");
                setRoom("");
                setStatus("");
                setPage(1);
              }}
            >
              Clear filters
            </button>
          )}
        </div>
        <div className="capacity" role="group" aria-label="Filter bed status">
          {(["", ...statuses] as const).map((value) => (
            <button
              key={value}
              aria-pressed={status === value}
              onClick={() => {
                setStatus(value);
                setPage(1);
              }}
            >
              {value ? value[0] + value.slice(1).toLowerCase() : "All beds"}
              <strong>
                {beds.data
                  ? value
                    ? beds.data.counts[value]
                    : Object.values(beds.data.counts).reduce(
                        (sum, n) => sum + n,
                        0,
                      )
                  : "—"}
              </strong>
            </button>
          ))}
        </div>
        <ErrorNotice error={beds.error || wards.error || rooms.error} />
        {beds.loading && <p role="status">Loading bed availability…</p>}
        {wards.data?.data.map((w) => {
          const wardBeds =
            beds.data?.data.filter((b) => b.room.wardId === w.id) ?? [];
          return wardBeds.length ? (
            <section key={w.id} style={{ marginBottom: 28 }}>
              <h2>{w.name}</h2>
              <div className="bed-grid">
                {wardBeds.map((b) => (
                  <article className="bed" key={b.id}>
                    <div className="actions">
                      <BedDouble size={23} />
                      <strong>Bed {b.number}</strong>
                    </div>
                    <span className="muted">
                      Room {b.room.number} · {b.room.type}
                    </span>
                    <Badge value={b.status} />
                    <span>{money(b.dailyRate)} / day</span>
                    {can(role, "bedWrite") && b.status !== "OCCUPIED" && (
                      <div className="actions">
                        {["AVAILABLE", "CLEANING", "MAINTENANCE"]
                          .filter((s) => s !== b.status)
                          .map((s) => (
                            <Action
                              key={s}
                              label={s[0] + s.slice(1).toLowerCase()}
                              path={`beds/${b.id}/status`}
                              method="PATCH"
                              body={{ status: s }}
                              confirm={`Mark bed ${b.number} as ${s.toLowerCase()}?`}
                              onDone={() => {
                                if (
                                  status &&
                                  page > 1 &&
                                  beds.data?.data.length === 1
                                )
                                  setPage(page - 1);
                                return beds.reload();
                              }}
                            />
                          ))}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </section>
          ) : null;
        })}
        {beds.data && !beds.data.data.length && (
          <div className="empty">No beds match these filters.</div>
        )}
        {beds.data && <Pagination {...beds.data} onChange={setPage} />}
      </section>
    </>
  );
}
