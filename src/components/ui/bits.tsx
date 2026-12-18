import Link from "next/link";
import { FileSearch } from "lucide-react";
import type { ReactNode } from "react";
import { STAGE_KEYS, type StageKey, type StagePlan } from "@/lib/types";
import { STAGE_LABEL } from "@/lib/data/seed";
import { avatarTone, initials, type Tone } from "@/lib/format";

export function Badge({ tone = "neutral", children, dot }: { tone?: Tone; children: ReactNode; dot?: boolean }) {
  return (
    <span className={`badge ${tone === "neutral" ? "" : tone}`}>
      {dot && <i className="d" />}
      {children}
    </span>
  );
}

export function Avatar({ id, name, size }: { id: string; name: string; size?: "sm" | "md" | "lg" }) {
  return <span className={`avatar ${size ?? ""} ${avatarTone(id)}`} aria-hidden>{initials(name)}</span>;
}

export function PersonLine({ id, name, sub }: { id: string; name: string; sub?: string }) {
  return (
    <span className="row" style={{ gap: 8, flexWrap: "nowrap" }}>
      <Avatar id={id} name={name} size="sm" />
      <span style={{ minWidth: 0 }}>
        <span style={{ display: "block", lineHeight: 1.2 }}>{name}</span>
        {sub && <span className="cell-sub">{sub}</span>}
      </span>
    </span>
  );
}

export function PageHead({ eyebrow, title, lede, children }: { eyebrow: string; title: string; lede?: string; children?: ReactNode }) {
  return (
    <header className="page-head">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        {lede && <p className="lede">{lede}</p>}
      </div>
      {children && <div className="toolbar">{children}</div>}
    </header>
  );
}

export function Empty({ title, children, icon }: { title: string; children?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="empty">
      {icon ?? <FileSearch />}
      <b>{title}</b>
      {children && <span>{children}</span>}
    </div>
  );
}

export function Card({ title, sub, actions, children, flush, className = "" }: { title?: string; sub?: string; actions?: ReactNode; children: ReactNode; flush?: boolean; className?: string }) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <div className="card-head">
          <div>
            {title && <h2>{title}</h2>}
            {sub && <div className="sub">{sub}</div>}
          </div>
          {actions}
        </div>
      )}
      <div className={`card-body ${flush ? "flush" : ""}`}>{children}</div>
    </section>
  );
}

export interface Cell { k: string; v: ReactNode; s?: ReactNode; tone?: "bad" | "good"; href?: string }
export function TitleBlock({ cells }: { cells: Cell[] }) {
  return (
    <div className="titleblock">
      {cells.map((c) => {
        const inner = (
          <>
            <span className="k">{c.k}</span>
            <span className="v">{c.v}</span>
            {c.s !== undefined && <span className={`s ${c.tone ?? ""}`}>{c.s}</span>}
          </>
        );
        return c.href ? <Link key={c.k} href={c.href} className="tb-cell">{inner}</Link> : <div key={c.k} className="tb-cell">{inner}</div>;
      })}
    </div>
  );
}

/** Six ticks, one per lifecycle stage — the signature element of the Control Tower. */
export function StageRuler({ stages, current, large, labels }: { stages?: StagePlan[]; current: StageKey; large?: boolean; labels?: boolean }) {
  const curIdx = STAGE_KEYS.indexOf(current);
  return (
    <div>
      <div className={`ruler ${large ? "lg" : ""}`} role="img" aria-label={`Stage ${curIdx + 1} of 6: ${STAGE_LABEL[current]}`}>
        {STAGE_KEYS.map((k, i) => {
          const st = stages?.find((s) => s.stage === k)?.status ?? (i < curIdx ? "done" : i === curIdx ? "active" : "upcoming");
          return <i key={k} className={st === "done" ? "done" : st === "active" ? "active" : st === "blocked" ? "blocked" : ""} title={STAGE_LABEL[k]} />;
        })}
      </div>
      {labels && (
        <div className="ruler-labels">
          {STAGE_KEYS.map((k, i) => <span key={k} className={i === curIdx ? "on" : ""}>{STAGE_LABEL[k]}</span>)}
        </div>
      )}
    </div>
  );
}

export function Progress({ value, tone = "" }: { value: number; tone?: "" | "sky" | "red" | "amber" | "green" }) {
  return (
    <div className={`progress ${tone}`} role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function Skeleton({ h = 16, w = "100%", r }: { h?: number; w?: number | string; r?: number }) {
  return <div className="skel" style={{ height: h, width: w, borderRadius: r }} />;
}

export function PageSkeleton() {
  return (
    <div className="stack" aria-busy="true" aria-label="Loading">
      <Skeleton h={92} />
      <div className="grid g-main">
        <Skeleton h={300} />
        <Skeleton h={300} />
      </div>
      <Skeleton h={240} />
    </div>
  );
}

export function AccessDenied({ what }: { what: string }) {
  return (
    <div className="card" role="alert" data-testid="access-denied">
      <Empty title="You don’t have access to this">
        Your role does not include {what}. If you think this is a mistake, ask the Master Admin to review your access.
        <Link href="/portal" className="btn secondary sm" style={{ marginTop: 10 }}>Back to your desk</Link>
      </Empty>
    </div>
  );
}

/** Server-rendered tab strip driven by ?tab= (no client JS needed). */
export function LinkTabs({ base, tabs, current, param = "tab", keep = {} }: { base: string; tabs: { key: string; label: string; count?: number }[]; current: string; param?: string; keep?: Record<string, string> }) {
  const href = (k: string) => {
    const q = new URLSearchParams(keep);
    if (k !== tabs[0].key) q.set(param, k);
    const s = q.toString();
    return s ? `${base}?${s}` : base;
  };
  return (
    <nav className="tabs" aria-label="Sections">
      {tabs.map((t) => (
        <Link key={t.key} href={href(t.key)} className="tab" aria-current={current === t.key ? "page" : undefined} scroll={false}>
          {t.label}
          {t.count !== undefined && <span className="n">{t.count}</span>}
        </Link>
      ))}
    </nav>
  );
}
