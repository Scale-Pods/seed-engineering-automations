"use client";

import { Search, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { resolveRange, type Range } from "@/lib/dates";
import { DateRangePicker } from "./DatePicker";
import { Select, type Option } from "./Select";

/** Filters live in the URL, so every filtered view is shareable, bookmarkable and server-rendered. */
export function useUrlState() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  const set = (updates: Record<string, string | null>) => {
    const p = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (v === null || v === "") p.delete(k);
      else p.set(k, v);
    }
    if (!("page" in updates)) p.delete("page");
    const qs = p.toString();
    start(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };
  return { sp, set, pending, get: (k: string) => sp.get(k) ?? "" };
}

export interface FilterDef {
  key: string;
  label: string;
  options: Option[];
}

interface Props {
  filters: FilterDef[];
  search?: { key: string; placeholder: string };
  shown: number;
  total: number;
  noun: string;
}

export function FilterBar({ filters, search, shown, total, noun }: Props) {
  const { sp, set, pending, get } = useUrlState();
  const [q, setQ] = useState(search ? get(search.key) : "");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const keys = [...filters.map((f) => f.key), ...(search ? [search.key] : [])];
  const active = keys.some((k) => sp.get(k));

  // keep the box in sync if the URL changes elsewhere (e.g. "Clear"): adjust state during render, not in an effect
  const urlQ = search ? sp.get(search.key) ?? "" : "";
  const [seenUrlQ, setSeenUrlQ] = useState(urlQ);
  if (urlQ !== seenUrlQ) { setSeenUrlQ(urlQ); setQ(urlQ); }

  const onSearch = (v: string) => {
    setQ(v);
    if (!search) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => set({ [search.key]: v.trim() || null }), 280);
  };

  return (
    <>
      <div className="filters" role="search" aria-label={`Filter ${noun}`}>
        {search && (
          <div className="field search">
            <label className="sr-only" htmlFor={`f-${search.key}`}>Search {noun}</label>
            <Search aria-hidden />
            <input id={`f-${search.key}`} className="input" type="search" value={q} placeholder={search.placeholder} onChange={(e) => onSearch(e.target.value)} autoComplete="off" />
          </div>
        )}
        {filters.map((f) => (
          <div className="field" key={f.key}>
            <span className="lbl">{f.label}</span>
            <Select size="sm" label={f.label} value={get(f.key)} onChange={(v) => set({ [f.key]: v || null })} options={f.options} />
          </div>
        ))}
        {active && (
          <button type="button" className="btn ghost sm clear" onClick={() => { setQ(""); set(Object.fromEntries(keys.map((k) => [k, null]))); }}>
            <X /> Clear filters
          </button>
        )}
      </div>
      <div className="resultbar" aria-live="polite">
        <span data-testid="result-count">{pending ? "Updating…" : `Showing ${shown} of ${total} ${noun}`}</span>
      </div>
    </>
  );
}

export function RangeFilter({ today }: { today: string }) {
  const { sp, set } = useUrlState();
  const range = resolveRange({ range: sp.get("range") ?? undefined, from: sp.get("from") ?? undefined, to: sp.get("to") ?? undefined }, today);
  const apply = (r: Range) => set(r.key === "custom" ? { range: null, from: r.from, to: r.to } : { range: r.key === "90d" ? null : r.key, from: null, to: null });
  return <DateRangePicker value={range} today={today} onApply={apply} />;
}

/** Simple tab strip driven by ?tab= */
export function UrlTabs({ param = "tab", tabs, current }: { param?: string; tabs: { key: string; label: string; count?: number }[]; current: string }) {
  const { set } = useUrlState();
  return (
    <div className="tabs" role="tablist">
      {tabs.map((t) => (
        <button key={t.key} type="button" role="tab" className="tab" aria-selected={current === t.key} onClick={() => set({ [param]: t.key })}>
          {t.label}
          {t.count !== undefined && <span className="n">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}
