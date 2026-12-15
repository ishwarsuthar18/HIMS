export default function Loading() {
  return (
    <div role="status" aria-label="Loading workspace">
      <div className="skeleton" />
      <p className="muted">Loading workspace…</p>
    </div>
  );
}
