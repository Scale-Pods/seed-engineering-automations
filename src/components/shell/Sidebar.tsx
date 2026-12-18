"use client";

import { BarChart3, Building2, ClipboardCheck, Cpu, FolderKanban, Gauge, History, ListChecks, Mail, Map, Settings2, Target, Users, X, type LucideIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import type { ModuleKey } from "@/lib/access";
import { useShell } from "./ShellContext";

const ICONS: Record<ModuleKey, LucideIcon> = {
  tower: Gauge, projects: FolderKanban, tasks: ListChecks, emails: Mail, approvals: ClipboardCheck, leads: Target, clients: Building2,
  people: Users, analytics: BarChart3, aiusage: Cpu, workflows: Settings2, audit: History, programme: Map,
};

export interface NavEntry { key: ModuleKey; label: string; href: string; group: string; count?: number }

export function SidebarClient({ items, roleLabel, roleBlurb, name }: { items: NavEntry[]; roleLabel: string; roleBlurb: string; name: string }) {
  const path = usePathname();
  const { navOpen, setNavOpen } = useShell();
  useEffect(() => setNavOpen(false), [path, setNavOpen]);
  const groups = Array.from(new Set(items.map((i) => i.group)));
  const active = (href: string) => (href === "/portal" ? path === "/portal" : path === href || path.startsWith(href + "/"));

  return (
    <>
      {navOpen && <div className="scrim" onClick={() => setNavOpen(false)} aria-hidden />}
      <aside className="sidebar" data-open={navOpen} aria-label="Main navigation">
        <div className="sb-brand">
          <Link href="/portal" aria-label="SEED Engineering — home">
            <Image src="/brand/seed-white.png" alt="SEED Engineering" width={142} height={38} priority style={{ height: 30, width: "auto" }} />
          </Link>
          <button type="button" className="iconbtn menu-btn" style={{ background: "transparent", borderColor: "rgba(255,255,255,.25)", color: "#fff" }} onClick={() => setNavOpen(false)} aria-label="Close menu"><X /></button>
        </div>
        <nav className="sb-nav">
          {groups.map((g) => (
            <div className="sb-group" key={g}>
              <span>{g}</span>
              {items.filter((i) => i.group === g).map((i) => {
                const Icon = ICONS[i.key];
                return (
                  <Link key={i.key} href={i.href} className="sb-link" aria-current={active(i.href) ? "page" : undefined}>
                    <Icon aria-hidden />
                    {i.label}
                    {!!i.count && <span className="sb-count" aria-label={`${i.count} need attention`}>{i.count}</span>}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="sb-foot">
          <div className="sb-role">
            <b>{name}</b>
            {roleLabel} — {roleBlurb}
          </div>
          <a className="powered" href="https://scalepods.co" target="_blank" rel="noreferrer" aria-label="Powered by ScalePods">
            Powered by <Image src="/brand/scalepods-white.png" alt="ScalePods" width={468} height={88} style={{ height: 15, width: "auto" }} />
          </a>
        </div>
      </aside>
    </>
  );
}
