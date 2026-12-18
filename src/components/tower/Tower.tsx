import { LeaveRequestButton } from "@/components/forms/BizForms";
import { AlertTriangle, ArrowRight, CalendarClock, Mail, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { Avatar, Badge, Card, Empty, PageHead, Progress, StageRuler, TitleBlock } from "@/components/ui/bits";
import { BarChart, Donut, HBars, LineChart } from "@/components/charts";
import { can, canSeeFees } from "@/lib/access";
import { STAGE_LABEL } from "@/lib/data/seed";
import { aiSeries, approvalSeries, delivery, leadMetrics, leadSeries, nextMilestone, projectProgress, taskSeries, workforce } from "@/lib/data/metrics";
import type { Repo } from "@/lib/data/repo";
import { diffDays, fmtDate, rangeLabel, relativeDays, type Range } from "@/lib/dates";
import { HEALTH, LEAD_STAGE, PRIORITY, PROJECT_STATUS, TASK_STATUS, inr, plural } from "@/lib/format";
import { STAGE_KEYS } from "@/lib/types";

export function TowerHead({ r }: { r: Repo }) {
  const titles: Record<string, [string, string, string]> = {
    master: ["Module 1 of 5 · Master view", "Project Control Tower", "Every project, team, approval and commitment across all offices."],
    management: ["Module 1 of 5 · Leadership", "Project Control Tower", "Progress, bottlenecks and pending interventions at a glance."],
    project_manager: ["Module 1 of 5 · Project Manager", "Project Control Tower", "Your projects, the approvals waiting on you, and what is slipping."],
    technical_lead: ["Module 1 of 5 · Technical Lead", "Project Control Tower", "Technical sign-offs and delivery risk across your projects."],
    senior_engineer: ["My desk · Senior Engineer", "My Desk", "Technical checks waiting on you, and your own deliverables."],
    design_engineer: ["My desk · Design Engineer", "My Desk", "What is due from you, what was returned, and what is next in review."],
    business_development: ["Pipeline desk", "Pipeline Desk", "Open opportunities, expected closes and account health."],
    hr: ["People desk", "People Desk", "Allocation, leave and training across the organisation."],
  };
  const [e, t, l] = titles[r.role];
  return <PageHead eyebrow={e} title={t} lede={l} />;
}

export function Tower({ r, range }: { r: Repo; range: Range }) {
  // Roles that cannot open the People page still need a way to ask for leave.
  const leave = !r.can("people") && can(r.role, "leave.request") ? <div className="toolbar" style={{ justifyContent: "flex-end" }}><LeaveRequestButton today={r.today} /></div> : null;
  switch (r.role) {
    case "business_development": return <>{leave}<DeskBD r={r} range={range} /></>;
    case "hr": return <DeskHR r={r} />;
    case "senior_engineer": case "design_engineer": return <>{leave}<DeskEngineer r={r} range={range} /></>;
    default: return <Portfolio r={r} range={range} />;
  }
}

// ───────────────────────── portfolio (master / leadership / PM / TL) ─────────────────────────
function Portfolio({ r, range }: { r: Repo; range: Range }) {
  const projects = r.projects();
  const live = projects.filter((p) => p.status !== "completed");
  const d = delivery(r, range);
  const atRisk = live.filter((p) => p.status === "at_risk" || p.status === "delayed");
  const ts = taskSeries(r, range);
  const as = approvalSeries(r, range);
  const mineWaiting = r.approvals().filter((a) => a.status === "in_review" && a.chain.find((c) => c.tier === a.currentTier)?.assigneeId === r.meId);

  const interventions = [
    ...r.approvals().filter((a) => a.status === "in_review" && a.due < r.today).map((a) => ({
      key: a.id, tone: "red" as const, icon: <ShieldAlert />, href: `/portal/approvals/${a.id}`, title: `${a.id} · ${a.title}`,
      sub: `${diffDays(r.today, a.due)}d past due · waiting on ${r.nameOf(a.chain.find((c) => c.tier === a.currentTier)?.assigneeId)}${a.escalated ? " · escalated" : r.escalationDue(a) ? " · escalation due" : ""}`, weight: diffDays(r.today, a.due) + 20,
    })),
    ...r.tasks().filter((t) => r.isOverdue(t) && (t.priority === "critical" || t.priority === "high")).map((t) => ({
      key: t.id, tone: "amber" as const, icon: <AlertTriangle />, href: `/portal/tasks/${t.id}`, title: `${t.id} · ${t.title}`,
      sub: `${PRIORITY[t.priority].label} · ${diffDays(r.today, t.due)}d overdue · ${r.nameOf(t.assigneeId)}`, weight: diffDays(r.today, t.due) + (t.priority === "critical" ? 12 : 0),
    })),
    ...(r.can("emails") ? r.actions().filter((a) => a.status === "pending_review" && a.confidence < r.db.config.lowConfidenceThreshold).map((a) => ({
      key: a.id, tone: "sky" as const, icon: <Mail />, href: `/portal/emails/${a.threadId}`, title: `${a.id} · ${a.text}`,
      sub: `Low confidence (${Math.round(a.confidence * 100)}%) · needs human verification`, weight: 5,
    })) : []),
  ].sort((a, b) => b.weight - a.weight).slice(0, 8);

  return (
    <>
      <TitleBlock cells={[
        { k: "Live projects", v: live.length, s: `${projects.length - live.length} completed`, href: "/portal/projects" },
        { k: "At risk / delayed", v: atRisk.length, s: atRisk.length ? atRisk.map((p) => p.id.slice(4)).slice(0, 3).join(" · ") : "None", tone: atRisk.length ? "bad" : "good", href: "/portal/projects?status=at_risk" },
        { k: "Overdue tasks", v: d.overdue, s: `${d.openTasks} open in total`, tone: d.overdue ? "bad" : "good", href: "/portal/tasks?due=overdue" },
        { k: "Pending approvals", v: d.inReview, s: d.lateApprovals ? `${d.lateApprovals} past due` : "None late", tone: d.lateApprovals ? "bad" : "good", href: "/portal/approvals?status=in_review" },
        { k: "Approval cycle", v: <>{d.cycleDays ? d.cycleDays.toFixed(1) : "—"}<small>days</small></>, s: `${d.released} released · ${rangeLabel(range).toLowerCase()}` },
      ]} />

      {mineWaiting.length > 0 && (
        <div className="notice warn" role="status">
          <ShieldAlert aria-hidden />
          <span><b>{plural(mineWaiting.length, "approval")}</b> waiting on you: {mineWaiting.slice(0, 3).map((a) => <Link key={a.id} href={`/portal/approvals/${a.id}`} className="cite" style={{ background: "#fff" }}>{a.id}</Link>)}</span>
        </div>
      )}

      <div className="grid g-main">
        <Card title="Projects by stage" sub="Six-stage engineering lifecycle" flush actions={<Link href="/portal/projects" className="btn ghost sm">All projects <ArrowRight /></Link>}>
          {live.length === 0 ? <Empty title="No live projects">Nothing is assigned to you right now.</Empty> : (
            <div className="tablewrap">
              <table className="table stackable">
                <thead><tr><th>Project</th><th style={{ minWidth: 170 }}>Stage</th><th>Status</th><th>Next milestone</th></tr></thead>
                <tbody>
                  {live.slice(0, 10).map((p) => {
                    const m = nextMilestone(p);
                    const s = PROJECT_STATUS[p.status];
                    return (
                      <tr key={p.id}>
                        <td className="primary" data-label="Project">
                          <Link className="rowlink cell-main" href={`/portal/projects/${p.id}`}>{p.name}</Link>
                          <span className="cell-sub"><span className="mono">{p.id}</span> · {r.clientName(p.clientId)} · {p.office}</span>
                        </td>
                        <td data-label="Stage">
                          <div style={{ minWidth: 150, width: "100%" }}><StageRuler stages={p.stages} current={p.stage} /><span className="cell-sub" style={{ marginTop: 4 }}>{STAGE_LABEL[p.stage]} · {projectProgress(r, p)}%</span></div>
                        </td>
                        <td data-label="Status"><Badge tone={s.tone} dot>{s.label}</Badge></td>
                        <td data-label="Next milestone">{m ? <><span className="cell-main" style={{ fontWeight: 600 }}>{m.name}</span><span className="cell-sub">{fmtDate(m.date)} · {relativeDays(m.date, r.today)}</span></> : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Needs intervention" sub="Overdue approvals, critical tasks and unverified commitments" flush>
          {interventions.length === 0 ? <Empty title="Nothing is slipping">No overdue approvals or critical tasks.</Empty> : (
            <ul className="list">
              {interventions.map((i) => (
                <li key={i.key}>
                  <div style={{ minWidth: 0 }}>
                    <Link href={i.href} className="t rowlink" style={{ display: "block" }}>{i.title}</Link>
                    <div className="m">{i.sub}</div>
                  </div>
                  <Badge tone={i.tone}>{i.tone === "red" ? "Approval" : i.tone === "amber" ? "Task" : "Email"}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid g2">
        <Card title="Throughput" sub={`Tasks created and closed · ${rangeLabel(range)}`}>
          <BarChart labels={ts.labels} series={[{ name: "Created", values: ts.created, color: "#43AADD" }, { name: "Closed", values: ts.completed, color: "#2D327E" }]} ariaLabel="Tasks created and closed over time" />
        </Card>
        <Card title="Approvals" sub={`Released vs. returned with comments · ${rangeLabel(range)}`}>
          <LineChart area labels={as.labels} series={[{ name: "Released", values: as.released, color: "#2C7A58" }, { name: "Returned", values: as.returned, color: "#F59E62" }]} ariaLabel="Approvals released and returned over time" />
        </Card>
      </div>

      <div className="grid g3">
        <Card title="Where the portfolio sits" sub="Live projects per stage">
          <HBars rows={STAGE_KEYS.map((k) => ({ label: STAGE_LABEL[k], value: live.filter((p) => p.stage === k).length }))} />
        </Card>
        <Card title="Approval chain" sub="Where in-review items are waiting">
          <Donut size={132} center={d.inReview} sub="in review" slices={[
            { label: "Technical check", value: r.approvals().filter((a) => a.status === "in_review" && a.currentTier === 2).length, color: "#43AADD" },
            { label: "Technical sign-off", value: r.approvals().filter((a) => a.status === "in_review" && a.currentTier === 3).length, color: "#2D327E" },
            { label: "Release & issue", value: r.approvals().filter((a) => a.status === "in_review" && a.currentTier === 4).length, color: "#2B597A" },
            { label: "Returned to maker", value: r.approvals().filter((a) => a.status === "rejected").length, color: "#F59E62" },
          ]} />
        </Card>
        <Card title="Team allocation" sub="Open work against capacity" actions={r.can("people") ? <Link href="/portal/people" className="btn ghost sm">Team <ArrowRight /></Link> : undefined}>
          {r.can("people") ? (
            <HBars fmt={(n) => `${n}%`} rows={workforce(r).sort((a, b) => b.w.utilisation - a.w.utilisation).slice(0, 6).map(({ p, w }) => ({ label: p.name, value: w.utilisation, color: w.utilisation > 100 ? "var(--red)" : w.utilisation > 80 ? "var(--orange)" : "var(--brand)" }))} />
          ) : <Empty title="Not available">Team allocation is outside your role.</Empty>}
        </Card>
      </div>
      {canSeeFees(r.role) && r.role !== "project_manager" && (
        <Card title="Contract value in delivery" sub="Live projects by status">
          <HBars fmt={(n) => inr(n)} rows={(["on_track", "at_risk", "delayed", "on_hold"] as const).map((s) => ({ label: PROJECT_STATUS[s].label, value: live.filter((p) => p.status === s).reduce((a, p) => a + p.feeInr, 0), color: s === "on_track" ? "var(--green)" : s === "at_risk" ? "var(--orange)" : s === "delayed" ? "var(--red)" : "var(--faint)" }))} />
        </Card>
      )}
      {r.role === "master" && <AiStrip r={r} range={range} />}
    </>
  );
}

function AiStrip({ r, range }: { r: Repo; range: Range }) {
  const s = aiSeries(r, range);
  return (
    <Card title="Assistant usage" sub={`Tokens (thousands) per period · ${rangeLabel(range)}`} actions={<Link href="/portal/ai-usage" className="btn ghost sm">Budgets <ArrowRight /></Link>}>
      <BarChart labels={s.labels} series={[{ name: "Tokens (K)", values: s.tokensK, color: "#2B597A" }]} height={140} unit="K" ariaLabel="Assistant token usage over time" />
    </Card>
  );
}

// ───────────────────────── Senior / Design engineer ─────────────────────────
function DeskEngineer({ r, range }: { r: Repo; range: Range }) {
  const mine = r.tasks().filter((t) => t.assigneeId === r.meId);
  const open = mine.filter((t) => t.status !== "done");
  const overdue = open.filter((t) => r.isOverdue(t));
  const week = open.filter((t) => diffDays(t.due, r.today) >= 0 && diffDays(t.due, r.today) <= 7);
  const appr = r.approvals();
  const awaiting = appr.filter((a) => a.status === "in_review" && a.chain.find((c) => c.tier === a.currentTier)?.assigneeId === r.meId);
  const returned = appr.filter((a) => a.status === "rejected" && a.makerId === r.meId);
  const inFlight = appr.filter((a) => a.status === "in_review" && a.makerId === r.meId);
  const d = delivery(r, range);
  const emailMine = r.actions().filter((a) => a.proposedOwnerId === r.meId && a.status !== "rejected");
  const isSenior = r.role === "senior_engineer";

  return (
    <>
      <TitleBlock cells={[
        { k: "My open tasks", v: open.length, s: `${mine.length - open.length} closed`, href: "/portal/tasks" },
        { k: "Due in 7 days", v: week.length, s: week[0] ? `Next: ${fmtDate(week.sort((a, b) => (a.due < b.due ? -1 : 1))[0].due, false)}` : "Nothing due" },
        { k: "Overdue", v: overdue.length, s: overdue.length ? "Needs attention" : "All on time", tone: overdue.length ? "bad" : "good", href: "/portal/tasks?due=overdue" },
        isSenior ? { k: "Awaiting my check", v: awaiting.length, s: awaiting.length ? "Technical check" : "Queue clear", tone: awaiting.length ? "bad" : "good", href: "/portal/approvals" } : { k: "Returned to me", v: returned.length, s: returned.length ? "Correct & resubmit" : "Nothing returned", tone: returned.length ? "bad" : "good", href: "/portal/approvals?status=rejected" },
        { k: "On-time closure", v: <>{d.closed ? Math.round(d.onTimePct) : "—"}<small>%</small></>, s: `${d.closed} closed · ${rangeLabel(range).toLowerCase()}` },
      ]} />
      <div className="grid g-main">
        <Card title="My tasks" sub="Open work, soonest due first" flush actions={<Link href="/portal/tasks" className="btn ghost sm">All tasks <ArrowRight /></Link>}>
          {open.length === 0 ? <Empty title="You’re clear">No open tasks assigned to you.</Empty> : (
            <ul className="list">
              {[...open].sort((a, b) => (a.due < b.due ? -1 : 1)).slice(0, 8).map((t) => (
                <li key={t.id}>
                  <div style={{ minWidth: 0 }}>
                    <Link href={`/portal/tasks/${t.id}`} className="t rowlink" style={{ display: "block" }}>{t.title}</Link>
                    <div className="m"><span className="mono">{t.id}</span> · {r.projectName(t.projectId)} · due {fmtDate(t.due, false)} ({relativeDays(t.due, r.today)})</div>
                  </div>
                  <span className="row" style={{ gap: 6, flexWrap: "nowrap" }}>{r.isOverdue(t) && <Badge tone="red">Overdue</Badge>}<Badge tone={TASK_STATUS[t.status].tone}>{TASK_STATUS[t.status].label}</Badge></span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <div className="stack">
          <Card title={isSenior ? "Technical checks" : "My deliverables"} sub={isSenior ? "Waiting on you" : "In review or returned"} flush>
            {(isSenior ? awaiting : [...returned, ...inFlight]).length === 0 ? <Empty title="Nothing here">No deliverables in the queue.</Empty> : (
              <ul className="list">
                {(isSenior ? awaiting : [...returned, ...inFlight]).slice(0, 6).map((a) => (
                  <li key={a.id}>
                    <div style={{ minWidth: 0 }}>
                      <Link href={`/portal/approvals/${a.id}`} className="t rowlink" style={{ display: "block" }}>{a.title}</Link>
                      <div className="m"><span className="mono">{a.id}</span> · R{a.revision} · due {fmtDate(a.due, false)}</div>
                    </div>
                    <Badge tone={a.status === "rejected" ? "red" : a.due < r.today ? "amber" : "sky"}>{a.status === "rejected" ? "Returned" : a.due < r.today ? "Overdue" : "In review"}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Commitments extracted for me" sub="From client email threads" flush>
            {emailMine.length === 0 ? <Empty title="None right now">No client actions are proposed for you.</Empty> : (
              <ul className="list">
                {emailMine.slice(0, 4).map((a) => (
                  <li key={a.id}>
                    <div style={{ minWidth: 0 }}>
                      <Link href={`/portal/emails/${a.threadId}`} className="t rowlink" style={{ display: "block" }}>{a.text}</Link>
                      <div className="m">Due {fmtDate(a.dueDate, false)} · {Math.round(a.confidence * 100)}% confidence</div>
                    </div>
                    <Badge tone={a.status === "pending_review" ? "amber" : "sky"}>{a.status === "pending_review" ? "To verify" : "Verified"}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
      <Card title="My projects" sub="Where you are on the team" flush>
        <div className="tablewrap">
          <table className="table stackable">
            <thead><tr><th>Project</th><th style={{ minWidth: 170 }}>Stage</th><th>Status</th><th className="num">Progress</th></tr></thead>
            <tbody>
              {r.projects().map((p) => (
                <tr key={p.id}>
                  <td className="primary" data-label="Project"><Link className="rowlink cell-main" href={`/portal/projects/${p.id}`}>{p.name}</Link><span className="cell-sub mono">{p.id}</span></td>
                  <td data-label="Stage"><div style={{ width: "100%", minWidth: 150 }}><StageRuler stages={p.stages} current={p.stage} /><span className="cell-sub" style={{ marginTop: 4 }}>{STAGE_LABEL[p.stage]}</span></div></td>
                  <td data-label="Status"><Badge tone={PROJECT_STATUS[p.status].tone} dot>{PROJECT_STATUS[p.status].label}</Badge></td>
                  <td className="num" data-label="Progress" style={{ minWidth: 110 }}><Progress value={projectProgress(r, p)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

// ───────────────────────── Business development ─────────────────────────
function DeskBD({ r, range }: { r: Repo; range: Range }) {
  const m = leadMetrics(r, range);
  const leads = r.leads();
  const open = leads.filter((l) => l.stage !== "won" && l.stage !== "lost");
  const ls = leadSeries(r, range);
  const closing = open.filter((l) => diffDays(l.expectedClose, r.today) >= 0 && diffDays(l.expectedClose, r.today) <= 30).sort((a, b) => (a.expectedClose < b.expectedClose ? -1 : 1));
  const clients = r.clients();
  return (
    <>
      <TitleBlock cells={[
        { k: "Open pipeline", v: inr(m.openValue), s: plural(m.openCount, "opportunity", "opportunities"), href: "/portal/leads" },
        { k: "Weighted value", v: inr(m.weighted), s: "Value × probability" },
        { k: "Win rate", v: <>{m.won + m.lost ? Math.round(m.winRate) : "—"}<small>%</small></>, s: `${m.won} won · ${m.lost} lost · ${rangeLabel(range).toLowerCase()}` },
        { k: "New leads", v: m.created, s: rangeLabel(range) },
        { k: "Won value", v: inr(m.wonValue), s: rangeLabel(range) },
      ]} />
      <div className="grid g-main">
        <Card title="Pipeline by stage" sub="Open value per stage">
          <HBars fmt={(n) => inr(n)} rows={(["new", "qualified", "proposal", "negotiation"] as const).map((s) => ({ label: `${LEAD_STAGE[s].label} (${open.filter((l) => l.stage === s).length})`, value: open.filter((l) => l.stage === s).reduce((a, l) => a + l.valueInr, 0) }))} />
        </Card>
        <Card title="Expected to close in 30 days" flush actions={<Link href="/portal/leads" className="btn ghost sm">Pipeline <ArrowRight /></Link>}>
          {closing.length === 0 ? <Empty title="Nothing closing soon" /> : (
            <ul className="list">
              {closing.slice(0, 6).map((l) => (
                <li key={l.id}>
                  <div style={{ minWidth: 0 }}><Link href={`/portal/leads/${l.id}`} className="t rowlink" style={{ display: "block" }}>{l.title}</Link><div className="m">{l.company} · {fmtDate(l.expectedClose, false)} · {l.probability}%</div></div>
                  <b>{inr(l.valueInr)}</b>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <div className="grid g2">
        <Card title="Leads created and won" sub={rangeLabel(range)}>
          <BarChart labels={ls.labels} series={[{ name: "Created", values: ls.created, color: "#43AADD" }, { name: "Won", values: ls.won, color: "#2C7A58" }]} ariaLabel="Leads created and won over time" />
        </Card>
        <Card title="Account health" sub="Clients you can see" flush actions={<Link href="/portal/clients" className="btn ghost sm">Clients <ArrowRight /></Link>}>
          <ul className="list">
            {clients.slice(0, 6).map((c) => (
              <li key={c.id}>
                <div><Link href={`/portal/clients/${c.id}`} className="t rowlink" style={{ display: "block" }}>{c.name}</Link><div className="m">{c.sector} · {r.clientProjects(c.id).length} projects</div></div>
                <Badge tone={HEALTH[c.health].tone} dot>{HEALTH[c.health].label}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}

// ───────────────────────── HR ─────────────────────────
function DeskHR({ r }: { r: Repo }) {
  const people = r.people();
  const w = workforce(r);
  const leaves = r.leaves();
  const pending = leaves.filter((l) => l.status === "pending");
  const trainings = r.trainings();
  const dueSoon = trainings.filter((t) => t.status !== "completed" && diffDays(t.due, r.today) <= 30);
  const over = w.filter((x) => x.w.utilisation > 100);
  const onLeave = people.filter((p) => p.status === "on_leave");
  const byOffice = ["Dubai", "Mumbai", "Kochi", "Riyadh"].map((o) => ({ label: o, value: people.filter((p) => p.office === o).length }));
  return (
    <>
      <TitleBlock cells={[
        { k: "Headcount", v: people.length, s: `${onLeave.length} on leave`, href: "/portal/people" },
        { k: "Over-allocated", v: over.length, s: over.length ? over.slice(0, 2).map((x) => x.p.name.split(" ")[0]).join(", ") : "Balanced", tone: over.length ? "bad" : "good", href: "/portal/people" },
        { k: "Leave pending", v: pending.length, s: pending.length ? "Awaiting decision" : "All decided", tone: pending.length ? "bad" : "good", href: "/portal/people?tab=leave" },
        { k: "Training due ≤30d", v: dueSoon.length, s: `${trainings.filter((t) => t.status === "completed").length} completed`, href: "/portal/people?tab=training" },
        { k: "Avg utilisation", v: <>{w.length ? Math.round(w.reduce((a, x) => a + x.w.utilisation, 0) / w.length) : 0}<small>%</small></>, s: "Engineering staff" },
      ]} />
      <div className="grid g-main">
        <Card title="Allocation" sub="Open work against capacity — highest first" flush actions={<Link href="/portal/people" className="btn ghost sm">All people <ArrowRight /></Link>}>
          <ul className="list">
            {[...w].sort((a, b) => b.w.utilisation - a.w.utilisation).slice(0, 8).map(({ p, w: x }) => (
              <li key={p.id}>
                <div className="people-card" style={{ flex: 1, minWidth: 0 }}>
                  <Avatar id={p.id} name={p.name} />
                  <div style={{ minWidth: 0 }}><Link href={`/portal/people/${p.id}`} className="t rowlink" style={{ display: "block" }}>{p.name}</Link><div className="m">{p.title} · {p.office}</div></div>
                </div>
                <div style={{ width: 140 }}><div className="row between" style={{ fontSize: 12, marginBottom: 3 }}><span>{x.openTasks} tasks</span><b>{x.utilisation}%</b></div><Progress value={Math.min(100, x.utilisation)} tone={x.utilisation > 100 ? "red" : x.utilisation > 80 ? "amber" : ""} /></div>
              </li>
            ))}
          </ul>
        </Card>
        <div className="stack">
          <Card title="Leave to decide" flush actions={<Link href="/portal/people?tab=leave" className="btn ghost sm">Review <ArrowRight /></Link>}>
            {pending.length === 0 ? <Empty title="All decided" /> : (
              <ul className="list">
                {pending.slice(0, 4).map((l) => <li key={l.id}><div><div className="t">{r.nameOf(l.personId)}</div><div className="m">{l.type} · {fmtDate(l.from, false)} – {fmtDate(l.to, false)} ({l.days}d)</div></div><Badge tone="amber">Pending</Badge></li>)}
              </ul>
            )}
          </Card>
          <Card title="Headcount by office">
            <Donut size={120} center={people.length} sub="people" slices={byOffice.map((b) => ({ label: b.label, value: b.value }))} />
          </Card>
        </div>
      </div>
      <Card title="Upcoming training" flush actions={<Link href="/portal/people?tab=training" className="btn ghost sm">Training <ArrowRight /></Link>}>
        {dueSoon.length === 0 ? <Empty title="No training due in 30 days" /> : (
          <ul className="list">
            {dueSoon.slice(0, 5).map((t) => <li key={t.id}><div><div className="t">{t.course}</div><div className="m">{r.nameOf(t.personId)} · due {fmtDate(t.due, false)}</div></div><Badge tone={t.status === "in_progress" ? "sky" : "neutral"}>{t.status === "in_progress" ? "In progress" : "Enrolled"}</Badge></li>)}
          </ul>
        )}
      </Card>
    </>
  );
}

export { CalendarClock };
