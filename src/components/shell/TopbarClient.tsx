"use client";

import { Bell, LogOut, Menu, Search, Sparkles } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { signOut } from "@/app/auth-actions";
import { Avatar } from "@/components/ui/bits";
import { RangeFilter } from "@/components/ui/Filters";
import { Popover } from "@/components/ui/Popover";
import { useShell } from "./ShellContext";

export interface NoticeLite { id: string; level: "info" | "warn" | "danger"; text: string; href: string }

const RANGE_PAGES = new Set(["/portal", "/portal/analytics", "/portal/tasks", "/portal/approvals", "/portal/emails", "/portal/leads", "/portal/ai-usage", "/portal/audit"]);

export function TopbarClient({ today, name, personId, roleLabel, notices, canSearch }: { today: string; name: string; personId: string; roleLabel: string; notices: NoticeLite[]; canSearch: boolean }) {
  const { setNavOpen, setAsstOpen } = useShell();
  const path = usePathname();
  const router = useRouter();
  const bell = useRef<HTMLButtonElement>(null);
  const [openAt, setOpenAt] = useState<string | null>(null); // the popover belongs to one path, so navigating closes it
  const open = openAt === path;
  const setOpen = (v: boolean | ((o: boolean) => boolean)) => setOpenAt((cur) => ((typeof v === "function" ? v(cur === path) : v) ? path : null));
  const [q, setQ] = useState("");
  const [out, setOut] = useState(false);

  return (
    <header className="topbar">
      <button type="button" className="iconbtn menu-btn" onClick={() => setNavOpen(true)} aria-label="Open menu"><Menu /></button>
      {canSearch ? (
        <form className="tb-search" role="search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) router.push(`/portal/search?q=${encodeURIComponent(q.trim())}`); }}>
          <Search aria-hidden />
          <input aria-label="Search records you can access" placeholder="Search projects, tasks, clients…" value={q} onChange={(e) => setQ(e.target.value)} />
        </form>
      ) : null}
      <div className="tb-grow" />
      {RANGE_PAGES.has(path) && <RangeFilter today={today} />}
      <button type="button" className="iconbtn" onClick={() => setAsstOpen(true)} aria-label="Ask the assistant" title="Ask the assistant"><Sparkles /></button>
      <button ref={bell} type="button" className="iconbtn" aria-haspopup="dialog" aria-expanded={open} aria-label={`Notifications${notices.length ? `, ${notices.length} items` : ""}`} onClick={() => setOpen((o) => !o)}>
        <Bell />
        {notices.length > 0 && <span className="dot">{notices.length}</span>}
      </button>
      <Popover anchorRef={bell} open={open} onClose={() => setOpen(false)} width={340} align="end" role="dialog">
        <div style={{ padding: "12px 14px", borderBottom: "1px solid var(--line)", fontWeight: 700 }}>Needs your attention</div>
        {notices.length === 0 ? <div className="pop-empty">You’re all caught up.</div> : (
          <ul className="list">
            {notices.map((n) => (
              <li key={n.id} style={{ padding: "10px 14px" }}>
                <Link href={n.href} onClick={() => setOpen(false)} style={{ display: "flex", gap: 9, alignItems: "flex-start" }}>
                  <span className={`badge ${n.level === "danger" ? "red" : n.level === "warn" ? "amber" : "sky"}`} style={{ marginTop: 1 }}><i className="d" /></span>
                  <span style={{ fontSize: 13 }}>{n.text}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Popover>
      <div className="userchip">
        <Avatar id={personId} name={name} />
        <div className="who"><b>{name}</b><span>{roleLabel}</span></div>
      </div>
      <form action={async () => { setOut(true); await signOut(); }}>
        <button type="submit" className="btn secondary sm" disabled={out} aria-label="Sign out"><LogOut /> <span className="btn-label">Sign out</span></button>
      </form>
    </header>
  );
}
