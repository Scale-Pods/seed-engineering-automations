import { Inbox, ScanSearch, ShieldCheck, Sparkles, UserCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireRepo } from "@/components/shell/server";
import { AccessDenied, Badge, Card, Empty, PageHead, PageSkeleton, PersonLine, Progress, TitleBlock } from "@/components/ui/bits";
import { FilterBar } from "@/components/ui/Filters";
import { Pager, one, paginate } from "@/components/ui/Pager";
import { delivery } from "@/lib/data/metrics";
import { fmtDate, inRange, rangeLabel, resolveRange } from "@/lib/dates";
import { ACTION_STATUS, pct } from "@/lib/format";

export const metadata: Metadata = { title: "Email Intelligence" };

export default function Page(props: PageProps<"/portal/emails">) {
  return (
    <>
      <PageHead eyebrow="Module 2 of 5" title="AI Email Intelligence" lede="From inbox to action: commitments, deadlines and owners extracted from authorised project threads. AI assists, people decide." />
      <Suspense fallback={<PageSkeleton />}>
        <Content searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/portal/emails">["searchParams"] }) {
  const r = await requireRepo();
  if (!r.can("emails")) return <AccessDenied what="email intelligence" />;
  const sp = await searchParams;
  const range = resolveRange(sp, r.today);
  const d = delivery(r, range);
  const threshold = r.db.config.lowConfidenceThreshold;
  const all = r.actions();
  const win = all.filter((a) => a.status === "pending_review" || inRange(a.extractedAt, range));
  const q = one(sp.q).toLowerCase();
  const rows = win.filter((a) =>
    (!q || `${a.text} ${a.quote} ${a.id}`.toLowerCase().includes(q)) && (!one(sp.status) || a.status === one(sp.status)) && (!one(sp.project) || a.projectId === one(sp.project)) &&
    (!one(sp.confidence) || (one(sp.confidence) === "low" ? a.confidence < threshold : a.confidence >= threshold)),
  ).sort((a, b) => (a.status === "pending_review" ? 0 : 1) - (b.status === "pending_review" ? 0 : 1) || a.confidence - b.confidence);
  const pg = paginate(rows, Number(one(sp.page)));
  const inboxes = [...new Set(r.threads().map((t) => t.inbox))];
  const projects = r.projects().filter((p) => all.some((a) => a.projectId === p.id));
  const pending = all.filter((a) => a.status === "pending_review");

  return (
    <>
      <TitleBlock cells={[
        { k: "Awaiting verification", v: pending.length, s: `${pending.filter((a) => a.confidence < threshold).length} low confidence`, tone: pending.length ? "bad" : "good" },
        { k: "Extracted", v: d.emailExtracted, s: rangeLabel(range) },
        { k: "Verified by people", v: d.emailVerified, s: `${d.emailRejected} rejected` },
        { k: "AI precision", v: <>{d.emailVerified + d.emailRejected ? Math.round(d.emailPrecision) : "—"}<small>%</small></>, s: "Verified ÷ decided" },
        { k: "Hours saved", v: d.hoursSaved, s: "Est. manual entry avoided" },
      ]} />
      <div className="grid g4">
        {[
          [ScanSearch, "01 Scan authorised threads", `Monitoring ${inboxes.length} project inbox${inboxes.length === 1 ? "" : "es"}; no manual data entry.`],
          [Sparkles, "02 Extract action items", "Commitments, deliverables, deadlines and proposed owners."],
          [UserCheck, "03 Human verification", `Anything below ${Math.round(threshold * 100)}% confidence is flagged before confirmation.`],
          [Inbox, "04 Sync & trace", "Published tasks link straight back to the source email."],
        ].map(([Ic, t, s]) => {
          const I = Ic as typeof ScanSearch;
          return <div key={t as string} className="card card-body" style={{ display: "grid", gap: 6 }}><I size={20} color="var(--sky-deep)" /><b>{t as string}</b><span className="muted" style={{ fontSize: 12.5 }}>{s as string}</span></div>;
        })}
      </div>
      <div className="notice"><ShieldCheck aria-hidden /><span><b>Human-in-the-loop:</b> no commitment is registered without verification whenever confidence is low.</span></div>
      <Card flush>
        <FilterBar noun="extracted actions" shown={rows.length} total={win.length} search={{ key: "q", placeholder: "Search actions or quotes" }} filters={[
          { key: "status", label: "Status", options: [{ value: "", label: "All statuses" }, ...Object.entries(ACTION_STATUS).map(([v, s]) => ({ value: v, label: s.label }))] },
          { key: "confidence", label: "Confidence", options: [{ value: "", label: "Any" }, { value: "low", label: `Low (< ${Math.round(threshold * 100)}%)` }, { value: "high", label: `High (≥ ${Math.round(threshold * 100)}%)` }] },
          { key: "project", label: "Project", options: [{ value: "", label: "All projects" }, ...projects.map((p) => ({ value: p.id, label: p.name, sub: p.id }))] },
        ]} />
        {rows.length === 0 ? <Empty title="No extracted actions match" icon={<Inbox />}>Try a wider date range or clear a filter.</Empty> : (
          <>
            <div className="tablewrap"><table className="table stackable">
              <thead><tr><th>Extracted action</th><th>Project</th><th>Proposed owner</th><th>Due</th><th style={{ minWidth: 120 }}>Confidence</th><th>Status</th></tr></thead>
              <tbody>{pg.rows.map((a) => {
                const low = a.confidence < threshold;
                return (
                  <tr key={a.id}>
                    <td className="primary" data-label="Action"><Link href={`/portal/emails/${a.threadId}`} className="rowlink cell-main">{a.text}</Link><span className="cell-sub">“{a.quote}” · <span className="mono">{a.id}</span></span></td>
                    <td data-label="Project">{r.projectName(a.projectId)}</td>
                    <td data-label="Owner"><PersonLine id={a.proposedOwnerId} name={r.nameOf(a.proposedOwnerId)} /></td>
                    <td data-label="Due" className="nowrap">{fmtDate(a.dueDate)}</td>
                    <td data-label="Confidence"><div style={{ width: "100%", minWidth: 100 }}><Progress value={a.confidence * 100} tone={low ? "amber" : "green"} /><span className="cell-sub" style={{ color: low ? "var(--amber-fg)" : undefined, fontWeight: low ? 700 : 400 }}>{pct(a.confidence * 100)}{low ? " · verify" : ""}</span></div></td>
                    <td data-label="Status"><Badge tone={ACTION_STATUS[a.status].tone}>{ACTION_STATUS[a.status].label}</Badge></td>
                  </tr>
                );
              })}</tbody>
            </table></div>
            <Pager path="/portal/emails" sp={sp} page={pg.page} pages={pg.pages} />
          </>
        )}
      </Card>
    </>
  );
}
