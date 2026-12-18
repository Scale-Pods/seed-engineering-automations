import Link from "next/link";

export default function NotFound() {
  return (
    <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 24, textAlign: "center" }}>
      <div>
        <p className="mono" style={{ color: "var(--muted)", margin: 0 }}>404</p>
        <h1 className="serif" style={{ fontSize: 34, margin: "6px 0" }}>That sheet isn’t in the set</h1>
        <p className="muted">The page may have moved, or the address is wrong.</p>
        <p><Link className="btn" href="/portal">Back to the portal</Link></p>
      </div>
    </main>
  );
}
