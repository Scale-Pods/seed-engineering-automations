import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SubmitApprovalButton } from "@/components/forms/WorkForms";
import { requireRepo } from "@/components/shell/server";
import { AccessDenied, Badge, Card, Empty, PageHead, PageSkeleton, PersonLine, TitleBlock } from "@/components/ui/bits";
import { FilterBar } from "@/components/ui/Filters";
import { Pager, one, paginate } from "@/components/ui/Pager";
import { can } from "@/lib/access";
import { delivery } from "@/lib/data/metrics";
import { STAGE_LABEL } from "@/lib/data/seed";
import { diffDays, fmtDate, inRange, rangeLabel, resolveRange } from "@/lib/dates";
import { APPROVAL_STATUS } from "@/lib/format";

export const metadata: Metadata = { title: "Approvals" };

export default function Page(props: PageProps<"/portal/approvals">) {
  return (
    <>
      <PageHead eyebrow="Module 4 of 5" title="Maker-Checker Approvals" lede="Design Engineer → Senior Engineer → Technical Lead → Project Manager. Every sign-off traceable, nothing left unattended." />
      <Suspense fallback={<PageSkeleton />}>
        <Content searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/portal/approvals">["searchParams"] }) {
  const r = await requireRepo();
  if (!r.can("approvals")) return <AccessDenied what="the approval engine" />;
  const sp = await searchParams;
  const range = resolveRange(sp, r.today);
  const d = delivery(r, range);
  const all = r.approvals();
  const win = all.filter((a) => a.submittedAt.slice(0, 10) <= range.to && (a.status !== "released" || inRange(a.releasedAt, range)));
  const q = one(sp.q).toLowerCase();
  const waitingOn = (a: (typeof all)[number]) => (a.status === "rejected" ? a.makerId : a.chain.find((c) => c.tier === a.currentTier)?.assigneeId);
  const rows = win.filter((a) =>
    (!q || `${a.title} ${a.id}`.toLowerCase().includes(q)) && (!one(sp.status) || a.status === one(sp.status)) && (!one(sp.project) || a.projectId === one(sp.project)) &&
    (!one(sp.waiting) || (one(sp.waiting) === "me" ? waitingOn(a) === r.meId : one(sp.waiting) === "late" ? a.status === "in_review" && a.due < r.today : true)) && (!one(sp.tier) || String(a.currentTier) === one(sp.tier)),
  ).sort((a, b) => ((a.status === "released" ? 1 : 0) - (b.status === "released" ? 1 : 0)) || (a.due < b.due ? -1 : 1));
  const pg = paginate(rows, Number(one(sp.page)));
  const mine = all.filter((a) => a.status !== "released" && waitingOn(a) === r.meId).length;
  const projects = r.projects().filter((p) => all.some((a) => a.projectId === p.id));

  return (
    <>
      <div className="toolbar" style={{ justifyContent: "space-between" }}>
        <span className="muted">{mine ? <><b style={{ color: "var(--ink)" }}>{mine}</b> waiting on you</> : "Nothing is waiting on you."}</span>
        {can(r.role, "approval.submit") && <SubmitApprovalButton projects={r.projects().filter((p) => p.status !== "completed").map((p) => ({ id: p.id, name: p.name, sub: p.id }))} />}
      </div>
      <TitleBlock cells={[
        { k: "In review", v: d.inReview, s: `${d.lateApprovals} past due`, tone: d.lateApprovals ? "bad" : "good" },
        { k: "Released", v: d.released, s: rangeLabel(range) },
        { k: "Avg cycle time", v: <>{d.cycleDays ? d.cycleDays.toFixed(1) : "—"}<small>days</small></>, s: "Submit → release" },
        { k: "Returned with comments", v: <>{d.submitted ? Math.round(d.revisionPct) : "—"}<small>%</small></>, s: `of ${d.submitted} submitted` },
        { k: "Escalated", v: all.filter((a) => a.escalated && a.status === "in_review").length, s: `after ${r.db.config.escalationDays} days overdue` },
      ]} />
      <Card flush>
        <FilterBar noun="approvals" shown={rows.length} total={win.length} search={{ key: "q", placeholder: "Search deliverables or codes" }} filters={[
          { key: "status", label: "Status", options: [{ value: "", label: "All statuses" }, ...Object.entries(APPROVAL_STATUS).map(([v, s]) => ({ value: v, label: s.label }))] },
          { key: "waiting", label: "Waiting on", options: [{ value: "", label: "Anyone" }, { value: "me", label: "Me" }, { value: "late", label: "Past due" }] },
          { key: "tier", label: "Current tier", options: [{ value: "", label: "Any tier" }, { value: "2", label: "2 · Technical check" }, { value: "3", label: "3 · Technical sign-off" }, { value: "4", label: "4 · Release & issue" }, { value: "1", label: "1 · Returned to maker" }] },
          { key: "project", label: "Project", options: [{ value: "", label: "All projects" }, ...projects.map((p) => ({ value: p.id, label: p.name, sub: p.id }))] },
        ]} />
        {rows.length === 0 ? <Empty title="No approvals match">Try a wider date range or clear a filter.</Empty> : (
          <>
            <div className="tablewrap"><table className="table stackable">
              <thead><tr><th>Deliverable</th><th>Project · Stage</th><th>Waiting on</th><th>Chain</th><th>Status</th><th>Due</th></tr></thead>
              <tbody>{pg.rows.map((a) => {
                const wo = waitingOn(a);
                const late = a.status === "in_review" && a.due < r.today;
                return (
                  <tr key={a.id}>
                    <td className="primary" data-label="Deliverable"><Link className="rowlink cell-main" href={`/portal/approvals/${a.id}`}>{a.title}</Link><span className="cell-sub"><span className="mono">{a.id}</span> · R{a.revision}{a.escalated && " · escalated"}</span></td>
                    <td data-label="Project">{r.projectName(a.projectId)}<span className="cell-sub">{STAGE_LABEL[a.stage]}</span></td>
                    <td data-label="Waiting on">{a.status === "released" ? <span className="muted">—</span> : wo ? <PersonLine id={wo} name={r.nameOf(wo)} sub={a.status === "rejected" ? "Maker · to correct" : a.chain.find((c) => c.tier === a.currentTier)?.label} /> : "—"}</td>
                    <td data-label="Chain"><span className="row" style={{ gap: 3, flexWrap: "nowrap" }}>{a.chain.map((c) => <i key={c.tier} title={`${c.label}: ${c.status}`} style={{ width: 16, height: 8, borderRadius: 1, display: "inline-block", background: c.status === "approved" ? "var(--green)" : c.status === "pending" ? "var(--sky)" : c.status === "rejected" ? "var(--red)" : c.status === "skipped" ? "transparent" : "var(--paper-2)", border: c.status === "skipped" ? "1px dashed var(--line-strong)" : 0 }} />)}</span></td>
                    <td data-label="Status"><Badge tone={late ? "red" : APPROVAL_STATUS[a.status].tone}>{late ? "Past due" : APPROVAL_STATUS[a.status].label}</Badge></td>
                    <td data-label="Due" className="nowrap">{a.status === "released" ? `Released ${fmtDate(a.releasedAt, false)}` : <>{fmtDate(a.due)}{late && <span className="cell-sub" style={{ color: "var(--red)", fontWeight: 700 }}>{diffDays(r.today, a.due)}d late</span>}</>}</td>
                  </tr>
                );
              })}</tbody>
            </table></div>
            <Pager path="/portal/approvals" sp={sp} page={pg.page} pages={pg.pages} />
          </>
        )}
      </Card>
    </>
  );
}
