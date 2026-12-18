/**
 * Role-scoped repository. Every read in the app — server components, server actions
 * and the AI assistant — goes through this class, so a role can never see more through
 * one door than another. Replacing storage with Supabase only touches store.ts; the scoping
 * rules here would become row-level-security policies.
 */
import { cache } from "react";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { canSeeFees, canSeeHrData, canView, type ModuleKey } from "../access";
import { diffDays, isoDate } from "../dates";
import { COOKIE, readToken } from "../session";
import { getDb } from "./store";
import type {
  Approval, AuditEvent, Client, Db, ExtractedAction, Lead, Leave, Note, Person, Project, Session, Task, Thread, Training,
} from "../types";

export const getSession = cache(async (): Promise<Session | null> => {
  const jar = await cookies();
  await connection(); // the clock is only read for a real request, never while Next pre-renders
  const now = new Date().getTime();
  const uid = readToken(jar.get(COOKIE)?.value, now);
  if (!uid) return null;
  const db = getDb(isoDate(new Date()));
  const user = db.users.find((u) => u.id === uid);
  const person = user && db.people.find((p) => p.id === user.personId);
  if (!user || !person) return null;
  return { uid: user.id, personId: person.id, role: user.role, name: person.name, email: user.email };
});

export interface Notice {
  id: string;
  kind: "approval" | "task" | "email" | "leave" | "lead" | "rejected";
  level: "info" | "warn" | "danger";
  text: string;
  href: string;
}

export interface Workload {
  openTasks: number;
  overdue: number;
  remainingHrs: number;
  utilisation: number;
  projects: number;
}

export class Repo {
  constructor(readonly db: Db, readonly s: Session, readonly today: string) {}

  get role() { return this.s.role; }
  get meId() { return this.s.personId; }
  can(m: ModuleKey) { return canView(this.s.role, m); }

  /** Names are visible wherever a record is visible, whatever the role. */
  nameOf(id: string | undefined | null) { return this.db.people.find((p) => p.id === id)?.name ?? "Unassigned"; }
  personBrief(id: string) {
    const p = this.db.people.find((x) => x.id === id);
    return p ? { id: p.id, name: p.name, title: p.title, office: p.office, discipline: p.discipline } : undefined;
  }
  clientName(id: string | undefined) { return this.db.clients.find((c) => c.id === id)?.name ?? "—"; }
  projectName(id: string) { return this.db.projects.find((p) => p.id === id)?.name ?? id; }

  // ── projects ──
  private projectScope(p: Project): boolean {
    switch (this.role) {
      case "master": case "management": return true;
      case "project_manager": return p.pmId === this.meId;
      case "technical_lead": return p.techLeadId === this.meId || p.teamIds.includes(this.meId);
      case "senior_engineer": case "design_engineer": return p.teamIds.includes(this.meId);
      default: return false;
    }
  }
  private fee(p: Project): Project { return canSeeFees(this.role) ? p : { ...p, feeInr: 0 }; }
  projects(): Project[] { return this.db.projects.filter((p) => this.projectScope(p)).map((p) => this.fee(p)); }
  project(id: string) { return this.projects().find((p) => p.id === id); }
  projectIds() { return new Set(this.db.projects.filter((p) => this.projectScope(p)).map((p) => p.id)); }

  // ── tasks ──
  tasks(): Task[] {
    const ids = this.projectIds();
    const mine = this.role === "design_engineer" || this.role === "senior_engineer";
    return this.db.tasks.filter((t) => ids.has(t.projectId) && (!mine || t.assigneeId === this.meId || t.reviewerId === this.meId));
  }
  task(id: string) { return this.tasks().find((t) => t.id === id); }

  // ── approvals ──
  approvals(): Approval[] {
    const ids = this.projectIds();
    return this.db.approvals.filter((a) => {
      if (!ids.has(a.projectId)) return false;
      if (this.role === "senior_engineer") return a.chain.some((c) => c.assigneeId === this.meId);
      if (this.role === "design_engineer") return a.makerId === this.meId || a.chain.some((c) => c.assigneeId === this.meId);
      return true;
    });
  }
  approval(id: string) { return this.approvals().find((a) => a.id === id); }

  // ── email intelligence ──
  actions(): ExtractedAction[] {
    const ids = this.projectIds();
    const own = this.role === "design_engineer" || this.role === "senior_engineer";
    if (!this.can("emails")) return [];
    return this.db.actions.filter((a) => ids.has(a.projectId) && (!own || a.proposedOwnerId === this.meId));
  }
  threads(): Thread[] {
    const ids = new Set(this.actions().map((a) => a.threadId));
    const own = this.role === "design_engineer" || this.role === "senior_engineer";
    const pids = this.projectIds();
    if (!this.can("emails")) return [];
    return this.db.threads.filter((t) => pids.has(t.projectId) && (!own || ids.has(t.id)));
  }
  thread(id: string) { return this.threads().find((t) => t.id === id); }

  // ── business ──
  leads(): Lead[] { return this.can("leads") ? this.db.leads : []; }
  lead(id: string) { return this.leads().find((l) => l.id === id); }
  clients(): Client[] {
    if (!this.can("clients")) return [];
    if (this.role === "project_manager") {
      const cids = new Set(this.projects().map((p) => p.clientId));
      return this.db.clients.filter((c) => cids.has(c.id));
    }
    return this.db.clients;
  }
  client(id: string) { return this.clients().find((c) => c.id === id); }
  /** Projects of a client, as the current role may see them. BD sees a plain summary. */
  clientProjects(clientId: string): Project[] {
    if (this.role === "business_development") return this.db.projects.filter((p) => p.clientId === clientId).map((p) => this.fee(p));
    return this.projects().filter((p) => p.clientId === clientId);
  }

  // ── people ──
  private personScope(p: Person): boolean {
    switch (this.role) {
      case "master": case "management": case "hr": return true;
      case "project_manager": case "technical_lead": {
        if (p.id === this.meId) return true;
        return this.projects().some((pr) => pr.teamIds.includes(p.id) || pr.pmId === p.id || pr.techLeadId === p.id);
      }
      default: return p.id === this.meId;
    }
  }
  people(): Person[] {
    if (!this.can("people")) return [];
    return this.db.people.filter((p) => this.personScope(p)).map((p) => (canSeeHrData(this.role) ? p : { ...p, salaryBand: "", leaveBalance: 0 }));
  }
  person(id: string) { return this.people().find((p) => p.id === id); }
  leaves(): Leave[] {
    if (canSeeHrData(this.role)) return this.db.leaves;
    return this.db.leaves.filter((l) => l.personId === this.meId);
  }
  trainings(): Training[] {
    if (canSeeHrData(this.role) || this.role === "management") return this.db.trainings;
    return this.db.trainings.filter((t) => t.personId === this.meId);
  }
  notes(entity: Note["entity"], id: string): Note[] {
    const visible =
      (entity === "client" && !!this.client(id)) || (entity === "lead" && !!this.lead(id)) ||
      (entity === "project" && !!this.project(id)) || (entity === "person" && canSeeHrData(this.role)) || (entity === "task" && !!this.task(id));
    return visible ? this.db.notes.filter((n) => n.entity === entity && n.entityId === id).sort((a, b) => (a.at < b.at ? 1 : -1)) : [];
  }
  aiUsage() { return this.role === "master" || this.role === "management" ? this.db.aiUsage : []; }
  audit(): AuditEvent[] { return this.role === "master" ? this.db.audit : []; }

  /** Names of everyone, for display only. */
  directory() { return Object.fromEntries(this.db.people.map((p) => [p.id, p.name])); }

  // ── computed ──
  isOverdue(t: Task) { return t.status !== "done" && t.due < this.today; }
  workload(personId: string): Workload {
    const open = this.db.tasks.filter((t) => t.assigneeId === personId && t.status !== "done");
    const remaining = open.reduce((a, t) => a + Math.max(0, t.estimateHrs - t.loggedHrs), 0);
    const projects = new Set(open.map((t) => t.projectId)).size;
    return {
      openTasks: open.length,
      overdue: open.filter((t) => t.due < this.today).length,
      remainingHrs: remaining,
      utilisation: Math.min(140, Math.round((remaining / 120) * 100)),
      projects,
    };
  }
  /** An approval is due for escalation once it is overdue beyond the configured window. */
  escalationDue(a: Approval) {
    if (a.status !== "in_review" || a.escalated) return false;
    return diffDays(this.today, a.due) > this.db.config.escalationDays;
  }

  notices(): Notice[] {
    const out: Notice[] = [];
    const me = this.meId;
    for (const a of this.approvals()) {
      const t = a.chain.find((c) => c.tier === a.currentTier);
      if (a.status === "in_review" && t && t.assigneeId === me) {
        const late = a.due < this.today;
        out.push({ id: `n-${a.id}`, kind: "approval", level: late ? "danger" : "warn", text: `${a.id} awaits your ${t.label.toLowerCase()}${late ? " — overdue" : ""}`, href: `/portal/approvals/${a.id}` });
      }
      if (a.status === "rejected" && a.makerId === me) out.push({ id: `n-${a.id}-r`, kind: "rejected", level: "danger", text: `${a.id} was returned with comments`, href: `/portal/approvals/${a.id}` });
    }
    for (const t of this.tasks()) {
      if (t.assigneeId === me && this.isOverdue(t)) out.push({ id: `n-${t.id}`, kind: "task", level: "danger", text: `${t.id} is ${diffDays(this.today, t.due)} days overdue`, href: `/portal/tasks/${t.id}` });
    }
    const threshold = this.db.config.lowConfidenceThreshold;
    const pending = this.actions().filter((a) => a.status === "pending_review");
    const mineToReview = this.role === "project_manager" || this.role === "technical_lead" || this.role === "master" || this.role === "management";
    if (mineToReview && pending.length) out.push({ id: "n-emails", kind: "email", level: pending.some((a) => a.confidence < threshold) ? "warn" : "info", text: `${pending.length} extracted action${pending.length > 1 ? "s" : ""} need verification`, href: "/portal/emails?status=pending_review" });
    if (this.role === "hr" || this.role === "master") {
      const n = this.db.leaves.filter((l) => l.status === "pending").length;
      if (n) out.push({ id: "n-leave", kind: "leave", level: "info", text: `${n} leave request${n > 1 ? "s" : ""} pending`, href: "/portal/people?tab=leave" });
    }
    if (this.role === "business_development" || this.role === "master") {
      const soon = this.db.leads.filter((l) => !["won", "lost"].includes(l.stage) && diffDays(l.expectedClose, this.today) <= 14 && diffDays(l.expectedClose, this.today) >= 0);
      if (soon.length) out.push({ id: "n-leads", kind: "lead", level: "info", text: `${soon.length} lead${soon.length > 1 ? "s" : ""} expected to close within 14 days`, href: "/portal/leads" });
    }
    return out.slice(0, 12);
  }
}

/** One Repo per request. Reads cookies and the clock, so call it only inside <Suspense>. */
export const getRepo = cache(async (): Promise<Repo | null> => {
  const s = await getSession();
  if (!s) return null;
  await connection();
  const today = isoDate(new Date());
  return new Repo(getDb(today), s, today);
});
