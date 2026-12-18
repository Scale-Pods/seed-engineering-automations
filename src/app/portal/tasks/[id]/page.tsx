import { Mail } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CommentBox, TaskControls } from "@/components/forms/WorkForms";
import { requireRepo } from "@/components/shell/server";
import { AccessDenied, Avatar, Badge, Card, Empty, PageSkeleton, PersonLine, Progress } from "@/components/ui/bits";
import { can } from "@/lib/access";
import { STAGE_LABEL } from "@/lib/data/seed";
import { fmtDate, fmtDateTime, relativeDays } from "@/lib/dates";
import { PRIORITY, TASK_STATUS } from "@/lib/format";

export const metadata: Metadata = { title: "Task" };

export default function Page(props: PageProps<"/portal/tasks/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content params={props.params} />
    </Suspense>
  );
}

async function Content({ params }: { params: PageProps<"/portal/tasks/[id]">["params"] }) {
  const { id } = await params;
  const r = await requireRepo();
  const t = r.task(id);
  if (!t) return <AccessDenied what="this task" />;
  const project = r.project(t.projectId);
  const manager = ["master", "project_manager", "technical_lead"].includes(r.role);
  const mine = t.assigneeId === r.meId || t.reviewerId === r.meId;
  const canEdit = can(r.role, "task.update") && (manager || mine);
  const team = project ? [...new Set([project.pmId, project.techLeadId, ...project.teamIds])] : [t.assigneeId];
  const people = r.db.people.filter((p) => team.includes(p.id) || p.id === t.assigneeId).map((p) => ({ id: p.id, name: p.name, sub: p.title }));
  const src = t.source.type === "email" ? r.threads().find((x) => x.id === (t.source as { threadId: string }).threadId) : undefined;
  const overdue = r.isOverdue(t);
  const hours = t.estimateHrs ? Math.round((t.loggedHrs / t.estimateHrs) * 100) : 0;

  return (
    <>
      <header className="page-head">
        <div>
          <div className="eyebrow"><Link href="/portal/tasks">Tasks</Link> · <span className="mono">{t.id}</span></div>
          <h1>{t.title}</h1>
          <p className="lede">{project ? <Link href={`/portal/projects/${project.id}`} style={{ color: "var(--brand)", fontWeight: 600 }}>{project.name}</Link> : r.projectName(t.projectId)} · {STAGE_LABEL[t.stage]}</p>
        </div>
        <div className="toolbar"><Badge tone={PRIORITY[t.priority].tone}>{PRIORITY[t.priority].label} priority</Badge><Badge tone={overdue ? "red" : TASK_STATUS[t.status].tone} dot>{overdue ? "Overdue" : TASK_STATUS[t.status].label}</Badge></div>
      </header>
      <div className="grid g-main">
        <div className="stack">
          <Card title="Details">
            <p style={{ marginBottom: 14 }}>{t.description || "No description."}</p>
            <dl className="kv">
              <dt>Assignee</dt><dd><PersonLine id={t.assigneeId} name={r.nameOf(t.assigneeId)} /></dd>
              <dt>Reviewer</dt><dd>{t.reviewerId ? <PersonLine id={t.reviewerId} name={r.nameOf(t.reviewerId)} /> : "—"}</dd>
              <dt>Due</dt><dd style={{ color: overdue ? "var(--red)" : undefined, fontWeight: overdue ? 700 : 400 }}>{fmtDate(t.due)} · {t.status === "done" ? `closed ${fmtDate(t.completedAt)}` : relativeDays(t.due, r.today)}</dd>
              <dt>Created</dt><dd>{fmtDate(t.created)}</dd>
              <dt>Effort</dt><dd><div style={{ maxWidth: 260 }}><Progress value={hours} tone={hours > 100 ? "red" : ""} /><span className="muted" style={{ fontSize: 12 }}>{t.loggedHrs}h logged of {t.estimateHrs}h estimated</span></div></dd>
            </dl>
          </Card>
          {t.source.type === "email" && (
            <Card title="Traceable to its source email">
              <div className="row" style={{ gap: 12, flexWrap: "nowrap", alignItems: "flex-start" }}>
                <span className="badge sky" style={{ padding: 7, height: "auto" }}><Mail /></span>
                <div>
                  {src ? <><Link href={`/portal/emails/${src.id}`} style={{ fontWeight: 700, color: "var(--brand)" }}>{src.subject}</Link><div className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>Thread <span className="mono">{src.id}</span> · extracted by AI, verified by a person, then published to tasks.</div></> : <span className="muted">Created from a client email thread ({(t.source as { threadId: string }).threadId}) that is outside your access.</span>}
                </div>
              </div>
            </Card>
          )}
          <Card title="Discussion" sub={`${t.comments.length} comment${t.comments.length === 1 ? "" : "s"}`}>
            {t.comments.length === 0 ? <Empty title="No comments yet" /> : (
              <ul className="stack" style={{ marginBottom: 16 }}>
                {t.comments.map((c) => (
                  <li key={c.id} className="row" style={{ alignItems: "flex-start", flexWrap: "nowrap", gap: 10 }}>
                    <Avatar id={c.authorId} name={r.nameOf(c.authorId)} size="sm" />
                    <div><div style={{ fontWeight: 600 }}>{r.nameOf(c.authorId)} <span className="muted" style={{ fontWeight: 400, fontSize: 12 }}>· {fmtDateTime(c.at)}</span></div><div>{c.text}</div></div>
                  </li>
                ))}
              </ul>
            )}
            {can(r.role, "task.comment") && <CommentBox id={t.id} />}
          </Card>
        </div>
        <div className="stack">
          {canEdit ? (
            <Card title="Update"><TaskControls id={t.id} status={t.status} priority={t.priority} due={t.due} assigneeId={t.assigneeId} loggedHrs={t.loggedHrs} people={people} today={r.today} canManage={manager} /></Card>
          ) : <Card><div className="notice"><span>Your role can view this task but not change it.</span></div></Card>}
        </div>
      </div>
    </>
  );
}
