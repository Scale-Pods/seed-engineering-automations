import { Check, ChevronsUp, Lock, MessageSquareWarning, X } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ApprovalActions, ResolveButton } from "@/components/forms/WorkForms";
import { requireRepo } from "@/components/shell/server";
import { AccessDenied, Avatar, Badge, Card, Empty, PageSkeleton } from "@/components/ui/bits";
import { can } from "@/lib/access";
import { STAGE_LABEL } from "@/lib/data/seed";
import { diffDays, fmtDate, fmtDateTime } from "@/lib/dates";
import { APPROVAL_STATUS } from "@/lib/format";

export const metadata: Metadata = { title: "Approval" };

export default function Page(props: PageProps<"/portal/approvals/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content params={props.params} />
    </Suspense>
  );
}

const ACTION_TEXT: Record<string, string> = { submitted: "Submitted for review", approved: "Approved", rejected: "Returned with comments", resubmitted: "Resubmitted", escalated: "Escalated", released: "Released and issued", reminder: "Reminder sent" };

async function Content({ params }: { params: PageProps<"/portal/approvals/[id]">["params"] }) {
  const { id } = await params;
  const r = await requireRepo();
  const a = r.approval(id);
  if (!a) return <AccessDenied what="this approval" />;
  const project = r.project(a.projectId);
  const cur = a.chain.find((c) => c.tier === a.currentTier);
  const isMaster = r.role === "master";
  const actor = !!cur && (cur.assigneeId === r.meId || a.escalatedToId === r.meId || isMaster);
  const canDecide = a.status === "in_review" && actor && can(r.role, "approval.decide");
  const canResubmit = a.status === "rejected" && (a.makerId === r.meId || isMaster) && can(r.role, "approval.submit");
  const canEscalate = a.status === "in_review" && !a.escalated && can(r.role, "approval.escalate") && (isMaster || r.role === "management" || r.role === "project_manager" || a.chain.some((c) => c.assigneeId === r.meId));
  const late = a.status === "in_review" && a.due < r.today;
  const unresolved = a.lineComments.filter((l) => !l.resolved).length;
  const events = [...a.events].sort((x, y) => (x.at < y.at ? 1 : -1));
  const waiting = a.status === "in_review" && !actor;

  return (
    <>
      <header className="page-head">
        <div>
          <div className="eyebrow"><Link href="/portal/approvals">Approvals</Link> · <span className="mono">{a.id}</span> · Revision R{a.revision}</div>
          <h1>{a.title}</h1>
          <p className="lede">{project ? <Link href={`/portal/projects/${project.id}`} style={{ color: "var(--brand)", fontWeight: 600 }}>{project.name}</Link> : r.projectName(a.projectId)} · {STAGE_LABEL[a.stage]}</p>
        </div>
        <div className="toolbar">
          <Badge tone={late ? "red" : APPROVAL_STATUS[a.status].tone} dot>{late ? `Past due · ${diffDays(r.today, a.due)}d` : APPROVAL_STATUS[a.status].label}</Badge>
          {a.escalated && <Badge tone="amber"><ChevronsUp /> Escalated to {r.nameOf(a.escalatedToId)}</Badge>}
        </div>
      </header>

      {(canDecide || canResubmit || canEscalate) && (
        <div className="card card-body" style={{ background: "#fffaf3", borderColor: "#f1d3b5" }}>
          <div className="row between">
            <span><b>{canDecide ? `Your ${cur?.label.toLowerCase()} is needed` : canResubmit ? "Returned to you for correction" : "Escalation available"}</b>{canResubmit && unresolved > 0 && <span className="muted"> — resolve {unresolved} comment{unresolved > 1 ? "s" : ""} below, then resubmit.</span>}</span>
            <ApprovalActions id={a.id} canDecide={canDecide} canResubmit={canResubmit} canEscalate={canEscalate} tierLabel={cur?.label ?? ""} unresolved={canResubmit ? unresolved : 0} />
          </div>
        </div>
      )}
      {waiting && cur && <div className="notice"><Lock aria-hidden /><span>Waiting on <b>{r.nameOf(cur.assigneeId)}</b> ({cur.label}). You can follow progress here; only the current reviewer can act.</span></div>}
      {r.db.config && r.escalationDue(a) && <div className="notice danger" role="status"><ChevronsUp aria-hidden /><span>This approval is more than {r.db.config.escalationDays} days overdue — it is due for upward re-routing.</span></div>}

      <div className="grid g-main-r">
        <Card title="Approval chain" sub="Configured for the project’s value band">
          <div className="chain">
            {a.chain.map((c) => {
              const state = c.status === "approved" ? "done" : c.status === "pending" ? "now" : c.status === "rejected" ? "bad" : c.status === "skipped" ? "skip" : "";
              return (
                <div key={c.tier} className={`link ${state}`}>
                  <span className="node" aria-hidden>{c.status === "approved" ? <Check /> : c.status === "rejected" ? <X /> : c.tier}</span>
                  <div>
                    <div style={{ fontWeight: 700 }}>{c.label}{c.status === "skipped" && <span className="muted" style={{ fontWeight: 400 }}> · not required for this value band</span>}</div>
                    <div className="muted" style={{ fontSize: 12.5 }}>{r.nameOf(c.assigneeId)}{c.at && c.status !== "waiting" ? ` · ${fmtDate(c.at)}` : ""}</div>
                    {c.comment && <div style={{ fontSize: 12.5, marginTop: 3, color: c.status === "rejected" ? "var(--red)" : "var(--muted)" }}>“{c.comment}”</div>}
                  </div>
                  <Badge tone={c.status === "approved" ? "green" : c.status === "pending" ? "sky" : c.status === "rejected" ? "red" : "neutral"}>{c.status === "pending" ? "Current" : c.status === "waiting" ? "Upcoming" : c.status === "skipped" ? "Skipped" : c.status === "approved" ? "Approved" : "Returned"}</Badge>
                </div>
              );
            })}
          </div>
          <dl className="kv" style={{ marginTop: 14, paddingTop: 14, borderTop: "1px solid var(--line)" }}>
            <dt>Prepared by</dt><dd>{r.nameOf(a.makerId)}</dd><dt>Submitted</dt><dd>{fmtDateTime(a.submittedAt)}</dd>
            <dt>Due</dt><dd style={{ color: late ? "var(--red)" : undefined, fontWeight: late ? 700 : 400 }}>{fmtDate(a.due)}</dd>
            {a.releasedAt && <><dt>Released</dt><dd>{fmtDateTime(a.releasedAt)}</dd></>}
          </dl>
        </Card>

        <div className="stack">
          <Card title="Line comments" sub={a.lineComments.length ? `${unresolved} unresolved of ${a.lineComments.length}` : undefined} flush>
            {a.lineComments.length === 0 ? <Empty title="No comments" icon={<MessageSquareWarning />}>Rejection notes appear here as granular line items.</Empty> : (
              <ul className="list">
                {a.lineComments.map((l) => (
                  <li key={l.id} style={{ alignItems: "center" }}>
                    <div><div className="t" style={{ fontWeight: 500 }}>{l.text}</div><div className="m"><span className="mono">{l.ref}</span> · {r.nameOf(l.byId)} · {fmtDate(l.at)}</div></div>
                    {l.resolved ? <Badge tone="green"><Check /> Resolved</Badge> : canResubmit ? <ResolveButton approvalId={a.id} commentId={l.id} /> : <Badge tone="amber">Open</Badge>}
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="History" sub="Every action is recorded">
            <ol className="timeline">
              {events.map((e) => (
                <li key={e.id} className={e.action === "rejected" ? "bad" : e.action === "released" || e.action === "approved" ? "good" : e.action === "escalated" ? "warn" : ""}>
                  <div className="row" style={{ gap: 8 }}><Avatar id={e.actorId} name={r.nameOf(e.actorId)} size="sm" /><b>{ACTION_TEXT[e.action]}</b>{e.tier && <span className="muted">· tier {e.tier}</span>}</div>
                  <div className="when">{r.nameOf(e.actorId)} · {fmtDateTime(e.at)}</div>
                  {e.comment && <div style={{ marginTop: 3 }}>“{e.comment}”</div>}
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </>
  );
}
