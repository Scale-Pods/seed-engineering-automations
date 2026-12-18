// Pure date helpers on ISO strings. No reliance on the current time:
// "today" is always passed in, so server and client agree and tests are deterministic.

const MS = 86400000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export const isoDate = (d: Date) => d.toISOString().slice(0, 10);
export const parse = (iso: string) => new Date(iso.length === 10 ? iso + "T00:00:00Z" : iso);
export const addDays = (iso: string, n: number) => isoDate(new Date(parse(iso.slice(0, 10)).getTime() + n * MS));
export const diffDays = (a: string, b: string) =>
  Math.round((parse(a.slice(0, 10)).getTime() - parse(b.slice(0, 10)).getTime()) / MS);
export const day = (iso: string) => iso.slice(0, 10);

export function fmtDate(iso: string | undefined | null, withYear = true) {
  if (!iso) return "—";
  const d = parse(iso);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${withYear ? " " + d.getUTCFullYear() : ""}`;
}
export function fmtDateTime(iso: string | undefined | null) {
  if (!iso) return "—";
  const d = parse(iso);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${fmtDate(iso)} · ${hh}:${mm}`;
}
export const monthLabel = (year: number, month: number) => `${MONTHS_LONG[month]} ${year}`;
export const monthShort = (iso: string) => MONTHS[parse(iso).getUTCMonth()];

export function relativeDays(iso: string, today: string) {
  const n = diffDays(iso, today);
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n === -1) return "yesterday";
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}

export function startOfWeek(iso: string) {
  const d = parse(iso);
  const dow = (d.getUTCDay() + 6) % 7; // Monday = 0
  return addDays(iso, -dow);
}

export interface Range {
  from: string;
  to: string;
  key: string; // preset key or "custom"
}

export const PRESETS = [
  { key: "7d", label: "Last 7 days" },
  { key: "30d", label: "Last 30 days" },
  { key: "90d", label: "Last 90 days" },
  { key: "qtd", label: "This quarter" },
  { key: "ytd", label: "Year to date" },
  { key: "all", label: "All time" },
] as const;

export function presetRange(key: string, today: string): Range {
  const y = today.slice(0, 4);
  switch (key) {
    case "7d":
      return { from: addDays(today, -6), to: today, key };
    case "30d":
      return { from: addDays(today, -29), to: today, key };
    case "qtd": {
      const m = Number(today.slice(5, 7));
      const qm = String(Math.floor((m - 1) / 3) * 3 + 1).padStart(2, "0");
      return { from: `${y}-${qm}-01`, to: today, key };
    }
    case "ytd":
      return { from: `${y}-01-01`, to: today, key };
    case "all":
      return { from: "2000-01-01", to: addDays(today, 3650), key };
    case "90d":
    default:
      return { from: addDays(today, -89), to: today, key: "90d" };
  }
}

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const validIso = (s: string) => ISO_RE.test(s) && !Number.isNaN(parse(s).getTime()) && isoDate(parse(s)) === s;

/** Resolve ?range=…&from=…&to=… into a Range. Invalid input falls back to 90 days. */
export function resolveRange(
  sp: { range?: string | string[]; from?: string | string[]; to?: string | string[] },
  today: string,
): Range {
  const one = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v);
  const from = one(sp.from);
  const to = one(sp.to);
  if (from && to && validIso(from) && validIso(to)) {
    return from <= to ? { from, to, key: "custom" } : { from: to, to: from, key: "custom" };
  }
  return presetRange(one(sp.range) ?? "90d", today);
}

export const inRange = (iso: string | undefined | null, r: Range) => !!iso && day(iso) >= r.from && day(iso) <= r.to;

export function rangeLabel(r: Range) {
  const p = PRESETS.find((x) => x.key === r.key);
  if (p) return p.label;
  return `${fmtDate(r.from)} – ${fmtDate(r.to)}`;
}

/** Evenly split a range into buckets (weeks, or months for long ranges). */
export function buckets(r: Range, today: string) {
  const start = r.key === "all" ? addDays(today, -180) : r.from;
  const end = r.key === "all" ? today : r.to > today ? today : r.to;
  const span = diffDays(end, start) + 1;
  const unit = span > 120 ? "month" : span > 21 ? "week" : "day";
  const out: { from: string; to: string; label: string }[] = [];
  if (unit === "day") {
    for (let d = start; d <= end; d = addDays(d, 1)) out.push({ from: d, to: d, label: fmtDate(d, false) });
  } else if (unit === "week") {
    for (let d = startOfWeek(start); d <= end; d = addDays(d, 7)) out.push({ from: d, to: addDays(d, 6), label: fmtDate(d, false) });
  } else {
    let y = Number(start.slice(0, 4));
    let m = Number(start.slice(5, 7));
    for (;;) {
      const from = `${y}-${String(m).padStart(2, "0")}-01`;
      if (from > end) break;
      const ny = m === 12 ? y + 1 : y;
      const nm = m === 12 ? 1 : m + 1;
      const to = addDays(`${ny}-${String(nm).padStart(2, "0")}-01`, -1);
      out.push({ from, to, label: `${MONTHS[m - 1]} ${String(y).slice(2)}` });
      y = ny;
      m = nm;
    }
  }
  return { unit, items: out };
}

export function monthGrid(year: number, month: number) {
  const first = new Date(Date.UTC(year, month, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells: (string | null)[] = [];
  for (let i = 0; i < lead; i++) cells.push(null);
  for (let d = 1; d <= days; d++) cells.push(`${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  while (cells.length % 7) cells.push(null);
  return cells;
}
