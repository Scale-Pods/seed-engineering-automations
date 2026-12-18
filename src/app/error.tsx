"use client";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 24, textAlign: "center" }}>
      <div>
        <h1 className="serif" style={{ fontSize: 30, margin: "0 0 6px" }}>Something went wrong</h1>
        <p className="muted">The page could not be loaded. Your data is unchanged.</p>
        <button className="btn" onClick={reset}>Try again</button>
      </div>
    </main>
  );
}
