import { Mail, Phone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PersonControls } from "@/components/forms/BizForms";
import { requireRepo } from "@/components/shell/server";
import { AccessDenied, Badge, Card, Empty, PageSkeleton, Progress } from "@/components/ui/bits";
import { can, canSeeHrData, ROLE_LABEL } from "@/lib/access";
import { fmtDate } from "@/lib/dates";
import { PRIORITY, TASK_STATUS } from "@/lib/format";

export const metadata: Metadata = { title: "Person" };

export default function Page(props: PageProps<"/portal/people/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content params={props.params} />
    </Suspense>
  );
}

async function Content({ params }: { params: PageProps<"/portal/people/[id]">["params"] }) {
  const { id } = await params;
  const r = await requireRepo();
  const p = r.person(id);
  if (!p) return <AccessDenied what="this profile" />;
  const hr = canSeeHrData(r.role);
  const w = r.workload(p.id);
  const tasks = r.tasks().filter((t) => t.assigneeId === p.id && t.status !== "done").sort((a, b) => (a.due < b.due ? -1 : 1)).slice(0, 8);
  const projects = r.projects().filter((x) => x.teamIds.includes(p.id) || x.pmId === p.id || x.techLeadId === p.id);
  const leaves = r.leaves().filter((l) => l.personId === p.id);
  const trainings = r.trainings().filter((t) => t.personId === p.id);
  const manager = p.managerId ? r.person(p.managerId) ?? r.personBrief(p.managerId) : undefined;

  return (
    <>
      <header className="page-head">
        <div>
          <div className="eyebrow"><Link href="/portal/people">People</Link></div>
          <h1>{p.name}</h1>
          <p className="lede">{p.title} · {p.office}{p.discipline !== "—" ? ` · ${p.discipline}` : ""}</p>
        </div>
        <div className="toolbar"><Badge tone="navy">{ROLE_LABEL[p.role]}</Badge><Badge tone={p.status === "active" ? "green" : "amber"} dot>{p.status === "active" ? "Active" : "On leave"}</Badge></div>
      </header>
      <div className="grid g-main">
        <div className="stack">
          <Card title="Profile">
            <dl className="kv">
              <dt>Department</dt><dd>{p.department}</dd>
              <dt>Reports to</dt><dd>{manager ? manager.name : "—"}</dd>
              <dt>Joined</dt><dd>{fmtDate(p.joined)}</dd>
              <dt>Email</dt><dd><a href={`mailto:${p.email}`} style={{ color: "var(--brand)" }}><Mail size={13} style={{ verticalAlign: -2 }} /> {p.email}</a></dd>
              <dt>Phone</dt><dd><Phone size={13} style={{ verticalAlign: -2 }} /> {p.phone}</dd>
              {p.skills.length > 0 && <><dt>Skills</dt><dd className="row" style={{ flexWrap: "wrap", gap: 6 }}>{p.skills.map((s) => <Badge key={s}>{s}</Badge>)}</dd></>}
              {hr && <><dt>Salary band</dt><dd>{p.salaryBand}</dd><dt>Leave balance</dt><dd>{p.leaveBalance} days</dd></>}
            </dl>
          </Card>
          {p.department === "Engineering" && (
            <Card title="Open work" sub={`${w.openTasks} open · ${w.remainingHrs}h remaining`} flush>
              <div className="card-body" style={{ paddingBottom: 0 }}><Progress value={Math.min(100, w.utilisation)} tone={w.utilisation > 100 ? "red" : w.utilisation > 80 ? "amber" : "green"} /><div className="muted" style={{ fontSize: 12.5, margin: "6px 0 12px" }}>{w.utilisation}% of a 120-hour planning window across {w.projects} project{w.projects === 1 ? "" : "s"}</div></div>
              {tasks.length === 0 ? <Empty title="Nothing open you can see" /> : (
                <ul className="list">{tasks.map((t) => (
                  <li key={t.id}><div style={{ minWidth: 0 }}><Link href={`/portal/tasks/${t.id}`} className="t rowlink" style={{ display: "block" }}>{t.title}</Link><div className="m"><span className="mono">{t.id}</span> · due {fmtDate(t.due, false)}</div></div><span className="row"><Badge tone={PRIORITY[t.priority].tone}>{PRIORITY[t.priority].label}</Badge><Badge tone={TASK_STATUS[t.status].tone}>{TASK_STATUS[t.status].label}</Badge></span></li>))}</ul>
              )}
            </Card>
          )}
        </div>
        <div className="stack">
          {projects.length > 0 && <Card title="Projects" flush><ul className="list">{projects.map((x) => <li key={x.id}><Link href={`/portal/projects/${x.id}`} className="t rowlink">{x.name}</Link><span className="mono muted">{x.id}</span></li>)}</ul></Card>}
          <Card title="Leave" flush>{leaves.length === 0 ? <Empty title="No leave on record" /> : <ul className="list">{leaves.slice(0, 6).map((l) => <li key={l.id}><div><div className="t">{l.type} · {l.days}d</div><div className="m">{fmtDate(l.from, false)} → {fmtDate(l.to, false)}</div></div><Badge tone={l.status === "approved" ? "green" : l.status === "pending" ? "amber" : "red"}>{l.status}</Badge></li>)}</ul>}</Card>
          <Card title="Training" flush>{trainings.length === 0 ? <Empty title="No courses" /> : <ul className="list">{trainings.map((t) => <li key={t.id}><div><div className="t">{t.course}</div><div className="m">{t.status === "completed" ? `Completed ${fmtDate(t.completedAt, false)}` : `Due ${fmtDate(t.due, false)}`}</div></div><Badge tone={t.status === "completed" ? "green" : t.status === "in_progress" ? "sky" : "neutral"}>{t.status.replace("_", " ")}</Badge></li>)}</ul>}</Card>
          {can(r.role, "person.update") && <Card title="Manage"><PersonControls id={p.id} status={p.status} office={p.office} title={p.title} /></Card>}
        </div>
      </div>
    </>
  );
}
