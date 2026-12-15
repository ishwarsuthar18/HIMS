"use client";
import { useEffect, useState, useCallback } from "react";
import { useForm } from "react-hook-form";
import Link from "next/link";
export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Request failed.");
  return result;
}
export function useApi<T>(path: string) {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<{
    path: string;
    version: number;
    data?: T;
    error: string;
  }>();
  const reload = useCallback(async () => {
    setVersion((value) => value + 1);
  }, []);
  useEffect(() => {
    let active = true;
    api<T>(path)
      .then((value) => {
        if (active) setResult({ path, version, data: value, error: "" });
      })
      .catch((e) => {
        if (active)
          setResult({
            path,
            version,
            error: e instanceof Error ? e.message : "Request failed.",
          });
      });
    return () => {
      active = false;
    };
  }, [path, version]);
  return {
    data: result?.path === path ? result.data : undefined,
    error: result?.path === path ? result.error : "",
    loading: result?.path !== path || result?.version !== version,
    reload,
  };
}
export type PageData<T> = {
  data: T[];
  total: number;
  page: number;
  take: number;
};
export type Option = { value: string; label: string };
export type Field = {
  name: string;
  label: string;
  type?: string;
  options?: Option[];
  required?: boolean;
  defaultValue?: string;
  min?: string;
  max?: string;
  step?: string;
};
export function Form({
  fields,
  submit = "Save",
  onSubmit,
  children,
  initial = {},
}: {
  fields: Field[];
  submit?: string;
  onSubmit: (values: Record<string, string>) => Promise<void>;
  children?: React.ReactNode;
  initial?: Record<string, string>;
}) {
  const {
    register,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<Record<string, string>>({ defaultValues: initial });
  const [error, setError] = useState("");
  return (
    <form
      onSubmit={handleSubmit(async (values) => {
        setError("");
        try {
          await onSubmit(values);
        } catch (e) {
          setError(e instanceof Error ? e.message : "Unable to save.");
        }
      })}
    >
      <div className="form-grid">
        {fields.map((f) => (
          <label key={f.name} className={f.type === "textarea" ? "full" : ""}>
            {f.label}
            {f.type === "textarea" ? (
              <textarea
                aria-label={f.label}
                required={f.required !== false}
                maxLength={5000}
                {...register(f.name)}
              />
            ) : f.options ? (
              <select
                aria-label={f.label}
                required={f.required !== false}
                {...register(f.name)}
              >
                <option value="">Select…</option>
                {f.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                aria-label={f.label}
                type={f.type ?? "text"}
                min={f.min}
                max={f.max}
                step={f.step}
                maxLength={f.type === "password" ? 72 : 254}
                required={f.required !== false}
                defaultValue={f.defaultValue}
                {...register(f.name)}
              />
            )}
          </label>
        ))}
      </div>
      {children}
      <div style={{ marginTop: 18 }}>
        {error && (
          <div role="alert" className="error">
            {error}
          </div>
        )}
        <button disabled={isSubmitting}>
          {isSubmitting ? "Saving…" : submit}
        </button>
      </div>
    </form>
  );
}
export function Header({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <div className="eyebrow">Care, connected</div>
        <h1>{title}</h1>
        <p className="muted" style={{ margin: "8px 0 0" }}>
          {subtitle}
        </p>
      </div>
      <div className="actions no-print">{children}</div>
    </div>
  );
}
export function Badge({ value }: { value: string }) {
  return <span className={`badge ${value}`}>{value.replaceAll("_", " ")}</span>;
}
export function ErrorNotice({ error }: { error: string }) {
  return error ? (
    <div className="error" role="alert">
      {error}
    </div>
  ) : null;
}
export function Table({
  headings,
  children,
  empty,
}: {
  headings: string[];
  children: React.ReactNode;
  empty?: boolean;
}) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {headings.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
      {empty && <div className="empty">No records match these filters.</div>}
    </div>
  );
}
export function Pagination({
  page,
  total,
  take,
  onChange,
}: {
  page: number;
  total: number;
  take: number;
  onChange: (page: number) => void;
}) {
  return (
    <div className="pagination">
      <span className="muted">
        {total} records · Page {page} of {Math.max(1, Math.ceil(total / take))}
      </span>
      <button
        className="secondary"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      >
        Previous
      </button>
      <button
        className="secondary"
        disabled={page * take >= total}
        onClick={() => onChange(page + 1)}
      >
        Next
      </button>
    </div>
  );
}
export function Action({
  label,
  path,
  body = {},
  method = "POST",
  confirm,
  onDone,
}: {
  label: string;
  path: string;
  body?: unknown;
  method?: string;
  confirm?: string;
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <span>
      <button
        className="secondary"
        disabled={busy}
        onClick={async () => {
          if (confirm && !window.confirm(confirm)) return;
          setBusy(true);
          setError("");
          try {
            await api(path, method, body);
            onDone();
          } catch (e) {
            setError(e instanceof Error ? e.message : "Request failed.");
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Working…" : label}
      </button>
      {error && (
        <span
          role="alert"
          className="error"
          style={{ display: "block", whiteSpace: "normal", marginTop: 8 }}
        >
          {error}
        </span>
      )}
    </span>
  );
}
export function PatientLink({
  patient,
}: {
  patient: { id: string; name: string; uhid: number };
}) {
  return (
    <Link href={`/patients/${patient.id}`}>
      <strong>{patient.name}</strong>
      <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>
        WD-{String(patient.uhid).padStart(6, "0")}
      </div>
    </Link>
  );
}
export function PrintButton() {
  return (
    <button className="secondary" onClick={() => window.print()}>
      Print / Save PDF
    </button>
  );
}
