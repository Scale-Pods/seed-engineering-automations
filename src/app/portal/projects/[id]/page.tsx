import { Check, Clock, Flag, Lock, Mail } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { NoteForm } from "@/components/forms/BizForms";
import { NewTaskButton, SubmitApprovalButton } from "@/components/forms/WorkForms";
import { requireRepo } from "@/components/shell/server";
import { AccessDenied, Avatar, Badge, Card, Empty, LinkTabs, PageSkeleton, PersonLine, StageRuler, TitleBlock } from "@/components/ui/bits";
import { can, canSeeFees } from "@/lib/access";
import { nextMilestone, projectFlags, projectProgress } from "@/lib/data/metrics";
import { STAGE_BLURB, STAGE_LABEL } from "@/lib/data/seed";
import { diffDays, fmtDate, relativeDays } from "@/lib/dates";
import { ACTION_STATUS, APPROVAL_STATUS, PRIORITY, PROJECT_STATUS, TASK_STATUS, inr } from "@/lib/format";
import { STAGE_KEYS } from "@/lib/types";

export const metadata: Metadata = { title: "Project" };

export default function Page(props: PageProps<"/portal/projects/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Content({ params, searchParams }: { params: PageProps<"/portal/projects/[id]">["params"]; searchParams: PageProps<"/portal/projects/[id]">["searchParams"] }) {
  const { id } = await params;
  const sp = await searchParams;
  const r = await requireRepo();
  const p = r.project(id);
  if (!p) return <AccessDenied what="this project" />;
  const tab = (Array.isArray(sp.tab) ? sp.tab[0] : sp.tab) ?? "overview";
  const tasks = r.tasks().filter((t) => t.projectId === id);
  const approvals = r.approvals().filter((a) => a.projectId === id);
  const actions = r.actions().filter((a) => a.projectId === id);
  const threads = r.threads().filter((t) => t.projectId === id);
  const flags = projectFlags(r, p);
  const m = nextMilestone(p);
  const progress = projectProgress(r, p);
  const open = tasks.filter((t) => t.status !== "done");
  const team = [...new Set([p.pmId, p.techLeadId, ...p.teamIds])];
  const canTask = can(r.role, "task.create");
  const peopleOpts = r.db.people.filter((x) => team.includes(x.id)).map((x) => ({ id: x.id, name: x.name, sub: x.title }));
  const tabs = [
    { key: "overview", label: "Overview" }, { key: "lifecycle", label: "Lifecycle" }, { key: "tasks", label: "Tasks", count: tasks.length },
    { key: "approvals", label: "Approvals", count: approvals.length }, ...(r.can("emails") ? [{ key: "emails", label: "Emails", count: threads.length }] : []),
    { key: "team", label: "Team", count: team.length }, { key: "notes", label: "Notes" },
  ];

  return (
    <>
      <header className="page-head">
        <div>
          <div className="eyebrow"><Link href="/portal/projects">Projects</Link> · <span className="mono">{p.id}</span></div>
          <h1>{p.name}</h1>
          <p className="lede">{r.clientName(p.clientId)} · {p.sector} · {p.office} office</p>
        </div>
        <div className="toolbar">
          <Badge tone={PROJECT_STATUS[p.status].tone} dot>{PROJECT_STATUS[p.status].label}</Badge>
          {canTask && p.status !== "completed" && <NewTaskButton projects={[{ id: p.id, name: p.name }]} people={peopleOpts} today={r.today} defaultProjectId={p.id} />}
          {can(r.role, "approval.submit") && p.status !== "completed" && <SubmitApprovalButton projects={[{ id: p.id, name: p.name }]} />}
        </div>
      </header>

      <TitleBlock cells={[
        { k: "Stage", v: <span style={{ fontSize: "0.62em" }}>{STAGE_LABEL[p.stage]}</span>, s: `${STAGE_KEYS.indexOf(p.stage) + 1} of 6` },
        { k: "Progress", v: <>{progress}<small>%</small></>, s: p.status === "completed" ? "Delivered" : "Stage-weighted" },
        { k: "Open tasks", v: open.length, s: `${open.filter((t) => r.isOverdue(t)).length} overdue`, tone: open.some((t) => r.isOverdue(t)) ? "bad" : "good" },
        { k: "Approvals", v: approvals.filter((a) => a.status !== "released").length, s: `${approvals.filter((a) => a.status === "released").length} released` },
        canSeeFees(r.role) ? { k: "Contract fee", v: inr(p.feeInr), s: `${fmtDate(p.start, false)} – ${fmtDate(p.end)}` } : { k: "Programme", v: <span style={{ fontSize: "0.55em" }}>{fmtDate(p.end)}</span>, s: "Planned completion" },
      ]} />

      {flags.length > 0 && (
        <div className="notice warn" role="status"><Flag aria-hidden /><span><b>Attention:</b> {flags.join(" · ")}</span></div>
      )}

      <LinkTabs base={`/portal/projects/${id}`} tabs={tabs} current={tab} />

      {tab === "overview" && (
        <div className="grid g-main">
          <div className="stack">
            <Card title="Lifecycle" sub="Six-stage engineering workflow">
              <StageRuler stages={p.stages} current={p.stage} large labels />
              <p className="muted" style={{ marginTop: 14 }}>{p.description}</p>
            </Card>
            <Card title="Milestones" flush>
              <ul className="list">
                {[...p.milestones].sort((a, b) => (a.date < b.date ? -1 : 1)).map((x) => (
                  <li key={x.id}>
                    <div className="row" style={{ gap: 10, flexWrap: "nowrap" }}>
                      <span className={`badge ${x.done ? "green" : x.date < r.today ? "red" : ""}`} style={{ width: 22, padding: 0, justifyContent: "center" }}>{x.done ? <Check /> : <Clock />}</span>
                      <div><div className="t">{x.name}</div><div className="m">{fmtDate(x.date)} · {x.done ? "Done" : relativeDays(x.date, r.today)}</div></div>
                    </div>
                    {m?.id === x.id && <Badge tone="sky">Next</Badge>}
                  </li>
                ))}
              </ul>
            </Card>
          </div>
          <Card title="Key people">
            <div className="stack">
              {[["Project Manager", p.pmId], ["Technical Lead", p.techLeadId]].map(([l, pid]) => (
                <div key={l}><div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>{l}</div><PersonLine id={pid} name={r.nameOf(pid)} /></div>
              ))}
              <dl className="kv" style={{ marginTop: 6 }}>
                <dt>Disciplines</dt><dd>{p.disciplines.join(" · ")}</dd>
                <dt>Client</dt><dd>{r.can("clients") && r.client(p.clientId) ? <Link href={`/portal/clients/${p.clientId}`} style={{ color: "var(--brand)", fontWeight: 600 }}>{r.clientName(p.clientId)}</Link> : r.clientName(p.clientId)}</dd>
                <dt>Start</dt><dd>{fmtDate(p.start)}</dd><dt>Planned end</dt><dd>{fmtDate(p.end)}</dd>
                {p.fromLeadId && r.can("leads") && <><dt>Origin</dt><dd><Link href={`/portal/leads/${p.fromLeadId}`} className="cite">{p.fromLeadId}</Link></dd></>}
              </dl>
              {!canSeeFees(r.role) && <div className="notice"><Lock aria-hidden /> Commercial figures are hidden for your role.</div>}
            </div>
          </Card>
        </div>
      )}

      {tab === "lifecycle" && (
        <div className="stack">
          {p.stages.map((s, i) => {
            const st = tasks.filter((t) => t.stage === s.stage);
            const late = s.status === "active" && s.due < r.today;
            return (
              <Card key={s.stage} className={s.status === "active" ? "" : ""}>
                <div className="row between" style={{ marginBottom: 10 }}>
                  <div className="row">
                    <span className={`badge ${s.status === "done" ? "green" : s.status === "active" ? "sky" : s.status === "blocked" ? "amber" : ""}`}>Stage {i + 1}</span>
                    <h3 className="serif" style={{ fontSize: 20, color: "var(--ink)" }}>{STAGE_LABEL[s.stage]}</h3>
                  </div>
                  <span className="muted">{s.status === "done" ? `Completed ${fmtDate(s.completedAt)}` : s.status === "blocked" ? "On hold" : `${fmtDate(s.start, false)} → ${fmtDate(s.due)}`}{late && <b style={{ color: "var(--red)" }}> · {diffDays(r.today, s.due)}d late</b>}</span>
                </div>
                <p className="muted" style={{ marginBottom: 12 }}>{STAGE_BLURB[s.stage]}</p>
                <div className="grid g3">
                  <div><div className="eyebrow" style={{ color: "var(--muted)" }}>Deliverables</div><ul style={{ marginTop: 6, display: "grid", gap: 4 }}>{s.deliverables.map((d) => <li key={d} style={{ display: "flex", gap: 8 }}><Check size={15} color={s.status === "done" ? "var(--green)" : "var(--line-strong)"} style={{ marginTop: 3, flex: "none" }} /> {d}</li>)}</ul></div>
                  <div><div className="eyebrow" style={{ color: "var(--muted)" }}>Responsible · Reviewer</div><div className="stack" style={{ marginTop: 6, gap: 8 }}><PersonLine id={s.responsibleId} name={r.nameOf(s.responsibleId)} /><PersonLine id={s.reviewerId} name={r.nameOf(s.reviewerId)} /></div></div>
                  <div><div className="eyebrow" style={{ color: "var(--muted)" }}>Completion criteria</div><p style={{ marginTop: 6 }}>{s.criteria}</p><p className="muted" style={{ marginTop: 6, fontSize: 12.5 }}>{st.filter((t) => t.status === "done").length} of {st.length} tasks closed</p></div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {tab === "tasks" && (
        <Card flush>
          {tasks.length === 0 ? <Empty title="No tasks">Nothing is assigned on this project for your role.</Empty> : (
            <div className="tablewrap"><table className="table stackable">
              <thead><tr><th>Task</th><th>Stage</th><th>Assignee</th><th>Priority</th><th>Status</th><th>Due</th></tr></thead>
              <tbody>{[...tasks].sort((a, b) => (a.due < b.due ? 1 : -1)).slice(0, 60).map((t) => (
                <tr key={t.id}>
                  <td className="primary" data-label="Task"><Link href={`/portal/tasks/${t.id}`} className="rowlink cell-main">{t.title}</Link><span className="cell-sub mono">{t.id}</span></td>
                  <td data-label="Stage">{STAGE_LABEL[t.stage]}</td><td data-label="Assignee">{r.nameOf(t.assigneeId)}</td>
                  <td data-label="Priority"><Badge tone={PRIORITY[t.priority].tone}>{PRIORITY[t.priority].label}</Badge></td>
                  <td data-label="Status"><Badge tone={r.isOverdue(t) ? "red" : TASK_STATUS[t.status].tone}>{r.isOverdue(t) ? "Overdue" : TASK_STATUS[t.status].label}</Badge></td>
                  <td data-label="Due">{fmtDate(t.due)}</td>
                </tr>))}</tbody>
            </table></div>
          )}
        </Card>
      )}

      {tab === "approvals" && (
        <Card flush>
          {approvals.length === 0 ? <Empty title="No approvals">No deliverables have been submitted.</Empty> : (
            <ul className="list">{[...approvals].sort((a, b) => (a.submittedAt < b.submittedAt ? 1 : -1)).slice(0, 40).map((a) => (
              <li key={a.id}>
                <div><Link href={`/portal/approvals/${a.id}`} className="t rowlink" style={{ display: "block" }}>{a.title}</Link><div className="m"><span className="mono">{a.id}</span> · R{a.revision} · {STAGE_LABEL[a.stage]} · submitted {fmtDate(a.submittedAt)}</div></div>
                <Badge tone={APPROVAL_STATUS[a.status].tone}>{APPROVAL_STATUS[a.status].label}</Badge>
              </li>))}</ul>
          )}
        </Card>
      )}

      {tab === "emails" && r.can("emails") && (
        <div className="stack">
          {threads.length === 0 ? <Card><Empty title="No email threads" icon={<Mail />}>No authorised threads are linked to this project.</Empty></Card> : threads.map((t) => (
            <Card key={t.id} title={t.subject} sub={`${t.id} · last message ${fmtDate(t.lastAt)}`} actions={<Link href={`/portal/emails/${t.id}`} className="btn secondary sm">Open thread</Link>} flush>
              <ul className="list">{actions.filter((a) => a.threadId === t.id).map((a) => (
                <li key={a.id}><div><div className="t">{a.text}</div><div className="m">{r.nameOf(a.proposedOwnerId)} · due {fmtDate(a.dueDate, false)} · {Math.round(a.confidence * 100)}%</div></div><Badge tone={ACTION_STATUS[a.status].tone}>{ACTION_STATUS[a.status].label}</Badge></li>
              ))}</ul>
            </Card>
          ))}
        </div>
      )}

      {tab === "team" && (
        <Card flush>
          <ul className="list">{team.map((pid) => {
            const person = r.db.people.find((x) => x.id === pid)!;
            const w = r.workload(pid);
            const mine = tasks.filter((t) => t.assigneeId === pid && t.status !== "done");
            return (
              <li key={pid}>
                <div className="people-card" style={{ flex: 1 }}>
                  <Avatar id={pid} name={person.name} size="md" />
                  <div>{r.can("people") && r.person(pid) ? <Link href={`/portal/people/${pid}`} className="t rowlink" style={{ display: "block" }}>{person.name}</Link> : <div className="t">{person.name}</div>}<div className="m">{person.title} · {person.office}</div></div>
                </div>
                <div style={{ textAlign: "right" }}><div><b>{mine.length}</b> open here</div><div className="m">{w.utilisation}% utilised overall</div></div>
              </li>
            );
          })}</ul>
        </Card>
      )}

      {tab === "notes" && (
        <div className="grid g-main">
          <Card title="Project notes" flush>
            {r.notes("project", id).length === 0 ? <Empty title="No notes yet" /> : <ul className="list">{r.notes("project", id).map((n) => <li key={n.id}><div><div className="t" style={{ fontWeight: 500 }}>{n.text}</div><div className="m">{r.nameOf(n.authorId)} · {fmtDate(n.at)}</div></div></li>)}</ul>}
          </Card>
          {can(r.role, "project.update") && <Card title="Add note"><NoteForm entity="project" id={id} /></Card>}
        </div>
      )}
    </>
  );
}
