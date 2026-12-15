"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="panel">
      <h1>Unable to load this page</h1>
      <p>
        Please retry. If this continues, check the application and database
        connection.
      </p>
      <button onClick={reset}>Try again</button>
    </div>
  );
}
