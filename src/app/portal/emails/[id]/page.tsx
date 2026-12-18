import { CornerDownRight, Inbox } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActionControls } from "@/components/forms/WorkForms";
import { requireRepo } from "@/components/shell/server";
import { AccessDenied, Badge, Card, PageSkeleton, PersonLine, Progress } from "@/components/ui/bits";
import { can } from "@/lib/access";
import { fmtDate, fmtDateTime } from "@/lib/dates";
import { ACTION_STATUS, pct } from "@/lib/format";

export const metadata: Metadata = { title: "Email thread" };

export default function Page(props: PageProps<"/portal/emails/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content params={props.params} />
    </Suspense>
  );
}

async function Content({ params }: { params: PageProps<"/portal/emails/[id]">["params"] }) {
  const { id } = await params;
  const r = await requireRepo();
  const t = r.thread(id);
  if (!t) return <AccessDenied what="this email thread" />;
  const actions = r.actions().filter((a) => a.threadId === id);
  const project = r.project(t.projectId);
  const team = project ? [...new Set([project.pmId, project.techLeadId, ...project.teamIds])] : [];
  const owners = r.db.people.filter((p) => team.includes(p.id)).map((p) => ({ id: p.id, name: p.name, sub: p.title }));
  const threshold = r.db.config.lowConfidenceThreshold;

  return (
    <>
      <header className="page-head">
        <div>
          <div className="eyebrow"><Link href="/portal/emails">Email Intelligence</Link> · <span className="mono">{t.id}</span></div>
          <h1>{t.subject}</h1>
          <p className="lede">{project ? <Link href={`/portal/projects/${project.id}`} style={{ color: "var(--brand)", fontWeight: 600 }}>{project.name}</Link> : r.projectName(t.projectId)} · {r.clientName(t.clientId)}</p>
        </div>
        <div className="toolbar"><span className="badge sky"><Inbox /> Monitored inbox: {t.inbox}</span></div>
      </header>
      <div className="grid g-main">
        <Card title="Thread" sub={`${t.messages.length} messages · authorised project inbox`} flush>
          <ul className="list">
            {t.messages.map((m) => {
              const hits = actions.filter((a) => a.messageId === m.id);
              return (
                <li key={m.id} style={{ display: "block" }}>
                  <div className="row between"><b>{m.from}</b><span className="muted" style={{ fontSize: 12 }}>{fmtDateTime(m.at)}</span></div>
                  <div className="muted" style={{ fontSize: 12, marginBottom: 8 }}>to {m.to.join(", ")}</div>
                  <p style={{ whiteSpace: "pre-wrap" }}>{m.body}</p>
                  {hits.map((a) => (
                    <div key={a.id} className="notice" style={{ marginTop: 10, background: "#fff8e8", color: "#6b4a10", border: "1px dashed #e8c98a" }}>
                      <CornerDownRight aria-hidden /><span>Source of <span className="mono">{a.id}</span>: “{a.quote}”</span>
                    </div>
                  ))}
                </li>
              );
            })}
          </ul>
        </Card>
        <div className="stack">
          <Card title="Extracted actions" sub="Verify before they become commitments" flush>
            {actions.length === 0 ? <div className="pop-empty">No actions were extracted from this thread.</div> : (
              <ul className="list">
                {actions.map((a) => {
                  const low = a.confidence < threshold;
                  return (
                    <li key={a.id} style={{ display: "block" }} data-testid={`action-${a.id}`}>
                      <div className="row between" style={{ alignItems: "flex-start" }}>
                        <div className="t" style={{ flex: 1 }}>{a.text}</div>
                        <Badge tone={ACTION_STATUS[a.status].tone}>{ACTION_STATUS[a.status].label}</Badge>
                      </div>
                      <div className="m" style={{ margin: "6px 0 8px" }}>
                        <span className="mono">{a.id}</span> · Deliverable: {a.deliverable} · due {fmtDate(a.dueDate)}
                      </div>
                      <div className="row" style={{ marginBottom: 8, gap: 14 }}>
                        <PersonLine id={a.proposedOwnerId} name={r.nameOf(a.proposedOwnerId)} sub="Proposed owner" />
                        <div style={{ width: 130 }}><Progress value={a.confidence * 100} tone={low ? "amber" : "green"} /><span className="cell-sub" style={{ fontWeight: low ? 700 : 400, color: low ? "var(--amber-fg)" : undefined }}>{pct(a.confidence * 100)} confidence</span></div>
                      </div>
                      {a.taskId && <div className="m" style={{ marginBottom: 6 }}>Published as <Link href={`/portal/tasks/${a.taskId}`} className="cite">{a.taskId}</Link></div>}
                      {a.reviewedById && <div className="m" style={{ marginBottom: 6 }}>Reviewed by {r.nameOf(a.reviewedById)} · {fmtDate(a.reviewedAt)}</div>}
                      <ActionControls id={a.id} status={a.status} canReview={can(r.role, "email.review")} canPublish={can(r.role, "email.publish")} owners={owners.length ? owners : [{ id: a.proposedOwnerId, name: r.nameOf(a.proposedOwnerId) }]} ownerId={a.proposedOwnerId} due={a.dueDate} today={r.today} low={low} />
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
