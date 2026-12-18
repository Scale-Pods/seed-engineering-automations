import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";

export const PAGE_SIZE = 25;
export const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export function paginate<T>(items: T[], page: number, size = PAGE_SIZE) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const p = Math.min(Math.max(1, page || 1), pages);
  return { rows: items.slice((p - 1) * size, p * size), page: p, pages, total: items.length };
}

export function Pager({ path, sp, page, pages }: { path: string; sp: Record<string, string | string[] | undefined>; page: number; pages: number }) {
  if (pages <= 1) return null;
  const href = (n: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) { const s = one(v); if (s && k !== "page") q.set(k, s); }
    if (n > 1) q.set("page", String(n));
    const s = q.toString();
    return s ? `${path}?${s}` : path;
  };
  return (
    <nav className="resultbar" aria-label="Pagination" style={{ borderTop: "1px solid var(--line)", borderBottom: 0 }}>
      <span>Page {page} of {pages}</span>
      <span className="row">
        {page > 1 ? <Link className="btn secondary sm" href={href(page - 1)} rel="prev"><ChevronLeft /> Previous</Link> : <span className="btn secondary sm" aria-disabled="true"><ChevronLeft /> Previous</span>}
        {page < pages ? <Link className="btn secondary sm" href={href(page + 1)} rel="next">Next <ChevronRight /></Link> : <span className="btn secondary sm" aria-disabled="true">Next <ChevronRight /></span>}
      </span>
    </nav>
  );
}
