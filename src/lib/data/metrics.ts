import { buckets, day, diffDays, inRange, type Range } from "../dates";
import { STAGE_KEYS, type Project } from "../types";
import type { Repo } from "./repo";

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

function countInto(r: Range, today: string, dates: (string | undefined)[]) {
  const b = buckets(r, today);
  const out = b.items.map(() => 0);
  for (const d of dates) {
    if (!d) continue;
    const dd = day(d);
    const i = b.items.findIndex((x) => dd >= x.from && dd <= x.to);
    if (i >= 0) out[i]++;
  }
  return { labels: b.items.map((x) => x.label), values: out };
}

export function delivery(r: Repo, range: Range) {
  const tasks = r.tasks();
  const open = tasks.filter((t) => t.status !== "done");
  const overdue = open.filter((t) => r.isOverdue(t));
  const closed = tasks.filter((t) => t.completedAt && inRange(t.completedAt, range));
  const onTime = closed.filter((t) => t.completedAt! <= t.due).length;
  const created = tasks.filter((t) => inRange(t.created, range)).length;
  const appr = r.approvals();
  const released = appr.filter((a) => a.releasedAt && inRange(a.releasedAt, range));
  const cycle = avg(released.map((a) => Math.max(0, diffDays(a.releasedAt!, a.submittedAt))));
  const submitted = appr.filter((a) => inRange(a.submittedAt, range));
  const returned = submitted.filter((a) => a.revision > 0 || a.status === "rejected" || a.events.some((e) => e.action === "rejected"));
  const inReview = appr.filter((a) => a.status === "in_review");
  const lateApprovals = inReview.filter((a) => a.due < r.today);
  const emailActions = r.actions().filter((a) => inRange(a.extractedAt, range));
  const verified = emailActions.filter((a) => a.status === "confirmed" || a.status === "published").length;
  const rejectedA = emailActions.filter((a) => a.status === "rejected").length;
  return {
    openTasks: open.length, overdue: overdue.length, closed: closed.length, onTimePct: closed.length ? (onTime / closed.length) * 100 : 0, created,
    closureRate: created ? Math.min(100, (closed.length / created) * 100) : 0,
    released: released.length, cycleDays: cycle, submitted: submitted.length, revisionPct: submitted.length ? (returned.length / submitted.length) * 100 : 0,
    inReview: inReview.length, lateApprovals: lateApprovals.length,
    emailExtracted: emailActions.length, emailVerified: verified, emailRejected: rejectedA,
    emailPrecision: verified + rejectedA ? (verified / (verified + rejectedA)) * 100 : 0,
    hoursSaved: Math.round(emailActions.filter((a) => a.status === "published").length * 0.6 * 10) / 10,
  };
}

export function taskSeries(r: Repo, range: Range) {
  const tasks = r.tasks();
  const c = countInto(range, r.today, tasks.map((t) => t.created));
  const d = countInto(range, r.today, tasks.map((t) => t.completedAt));
  return { labels: c.labels, created: c.values, completed: d.values };
}

export function approvalSeries(r: Repo, range: Range) {
  const appr = r.approvals();
  const rel = countInto(range, r.today, appr.map((a) => a.releasedAt));
  const ret = countInto(range, r.today, appr.flatMap((a) => a.events.filter((e) => e.action === "rejected").map((e) => e.at)));
  return { labels: rel.labels, released: rel.values, returned: ret.values };
}

export function cycleSeries(r: Repo, range: Range) {
  const b = buckets(range, r.today);
  const rel = r.approvals().filter((a) => a.releasedAt);
  const vals = b.items.map((x) => {
    const inB = rel.filter((a) => day(a.releasedAt!) >= x.from && day(a.releasedAt!) <= x.to);
    return Math.round(avg(inB.map((a) => Math.max(0, diffDays(a.releasedAt!, a.submittedAt)))) * 10) / 10;
  });
  return { labels: b.items.map((x) => x.label), values: vals };
}

export function leadMetrics(r: Repo, range: Range) {
  const leads = r.leads();
  const created = leads.filter((l) => inRange(l.created, range));
  const won = leads.filter((l) => l.stage === "won" && l.closedAt && inRange(l.closedAt, range));
  const lost = leads.filter((l) => l.stage === "lost" && l.closedAt && inRange(l.closedAt, range));
  const open = leads.filter((l) => l.stage !== "won" && l.stage !== "lost");
  const weighted = open.reduce((a, l) => a + (l.valueInr * l.probability) / 100, 0);
  return {
    created: created.length, won: won.length, lost: lost.length, openCount: open.length, openValue: open.reduce((a, l) => a + l.valueInr, 0), weighted,
    winRate: won.length + lost.length ? (won.length / (won.length + lost.length)) * 100 : 0, wonValue: won.reduce((a, l) => a + l.valueInr, 0),
  };
}

export function leadSeries(r: Repo, range: Range) {
  const leads = r.leads();
  const c = countInto(range, r.today, leads.map((l) => l.created));
  const w = countInto(range, r.today, leads.filter((l) => l.stage === "won").map((l) => l.closedAt));
  return { labels: c.labels, created: c.values, won: w.values };
}

export function aiSeries(r: Repo, range: Range) {
  const b = buckets(range, r.today);
  const rows = r.aiUsage();
  const vals = b.items.map((x) => rows.filter((u) => u.date >= x.from && u.date <= x.to).reduce((a, u) => a + u.tokensIn + u.tokensOut, 0) / 1000);
  const q = b.items.map((x) => rows.filter((u) => u.date >= x.from && u.date <= x.to).reduce((a, u) => a + u.queries, 0));
  return { labels: b.items.map((x) => x.label), tokensK: vals.map((v) => Math.round(v)), queries: q };
}

export function workforce(r: Repo) {
  const people = r.people().filter((p) => p.role !== "master" && p.role !== "management" && p.role !== "business_development" && p.role !== "hr");
  return people.map((p) => ({ p, w: r.workload(p.id) }));
}

/** 0–100. Completed stages count fully; the current stage counts by share of its tasks closed. */
export function projectProgress(r: Repo, p: Project) {
  if (p.status === "completed") return 100;
  const idx = STAGE_KEYS.indexOf(p.stage);
  const cur = r.db.tasks.filter((t) => t.projectId === p.id && t.stage === p.stage);
  const frac = cur.length ? cur.filter((t) => t.status === "done").length / cur.length : 0;
  return Math.round(((idx + frac) / STAGE_KEYS.length) * 100);
}

export function nextMilestone(p: Project) {
  return [...p.milestones].filter((m) => !m.done).sort((a, b) => (a.date < b.date ? -1 : 1))[0];
}

/** Why a project needs a look: used by the Control Tower intervention list. */
export function projectFlags(r: Repo, p: Project) {
  const flags: string[] = [];
  const od = r.db.tasks.filter((t) => t.projectId === p.id && r.isOverdue(t)).length;
  if (od) flags.push(`${od} overdue task${od > 1 ? "s" : ""}`);
  const late = r.db.approvals.filter((a) => a.projectId === p.id && a.status === "in_review" && a.due < r.today).length;
  if (late) flags.push(`${late} approval${late > 1 ? "s" : ""} past due`);
  const stageDue = p.stages.find((s) => s.stage === p.stage);
  if (stageDue && p.status !== "completed" && p.status !== "on_hold" && stageDue.due < r.today) flags.push(`${p.stage} stage ${diffDays(r.today, stageDue.due)}d late`);
  return flags;
}
