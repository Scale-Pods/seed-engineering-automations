"use server";

import { revalidatePath } from "next/cache";
import { can, type Action } from "@/lib/access";
import { addDays, diffDays, isoDate } from "@/lib/dates";
import { getRepo, type Repo } from "@/lib/data/repo";
import { newStagePlans } from "@/lib/data/seed";
import { create, nextId, patch, resetAll, setConfig } from "@/lib/data/store";
import type {
  Approval, ChainTier, Client, ExtractedAction, GovernanceConfig, Lead, LeadStage, Leave, Person, Priority, Project, Role, StageKey, Task, TaskStatus, Training,
} from "@/lib/types";

export type Res<T extends object = object> = ({ ok: true } & T) | { ok: false; error: string; field?: string };

class Denied extends Error {}
class Invalid extends Error {
  constructor(msg: string, readonly field?: string) { super(msg); }
}
const fail = (msg: string, field?: string): never => { throw new Invalid(msg, field); };

async function run<T extends object>(action: Action | null, fn: (r: Repo, nowIso: string) => T | Promise<T>): Promise<Res<T>> {
  try {
    const r = await getRepo();
    if (!r) return { ok: false, error: "Your session has expired. Please sign in again." };
    if (action && !can(r.role, action)) throw new Denied();
    const out = await fn(r, new Date().toISOString());
    revalidatePath("/portal", "layout");
    return { ok: true, ...out };
  } catch (e) {
    if (e instanceof Denied) return { ok: false, error: "Your role does not allow this action." };
    if (e instanceof Invalid) return { ok: false, error: e.message, field: e.field };
    console.error(e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}

const clean = (v: unknown, max = 200) => String(v ?? "").trim().slice(0, max);
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z"));
const email = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

function audit(r: Repo, nowIso: string, action: string, entity: string, entityId: string, detail: string) {
  create("audit", { id: nextId("AU"), at: nowIso, actorId: r.meId, role: r.role, action, entity, entityId, detail });
}

// ───────────────────────── tasks ─────────────────────────
export interface TaskInput { projectId: string; title: string; description?: string; assigneeId: string; reviewerId?: string; priority: Priority; due: string; estimateHrs: number }

export async function createTask(input: TaskInput) {
  return run("task.create", (r, now) => {
    const project = r.project(input.projectId) ?? fail("Choose a project you have access to.", "projectId");
    const title = clean(input.title, 140);
    if (title.length < 3) fail("Give the task a title of at least 3 characters.", "title");
    if (!isDate(input.due)) fail("Choose a due date.", "due");
    if (!r.db.people.some((p) => p.id === input.assigneeId)) fail("Choose an assignee.", "assigneeId");
    const est = Number(input.estimateHrs);
    if (!(est > 0 && est <= 400)) fail("Estimate must be between 1 and 400 hours.", "estimateHrs");
    const t: Task = {
      id: nextId("TSK"), projectId: project.id, stage: project.stage, title, description: clean(input.description, 1000), assigneeId: input.assigneeId,
      reviewerId: input.reviewerId || null, status: "todo", priority: input.priority, created: r.today, due: input.due, estimateHrs: est, loggedHrs: 0,
      source: { type: "manual" }, comments: [],
    };
    create("tasks", t);
    audit(r, now, "task.create", "task", t.id, `Created "${title}" on ${project.id}`);
    return { id: t.id };
  });
}

export async function updateTask(id: string, changes: { status?: TaskStatus; assigneeId?: string; due?: string; priority?: Priority; loggedHrs?: number }) {
  return run("task.update", (r, now) => {
    const t = r.task(id) ?? fail("Task not found.");
    const mine = t.assigneeId === r.meId || t.reviewerId === r.meId;
    const manager = ["master", "project_manager", "technical_lead"].includes(r.role);
    if (!manager && !mine) throw new Denied();
    if ((changes.assigneeId || changes.due || changes.priority) && !manager) throw new Denied();
    const p: Record<string, unknown> = {};
    if (changes.status) {
      if (!["todo", "in_progress", "in_review", "blocked", "done"].includes(changes.status)) fail("Unknown status.");
      p.status = changes.status;
      p.completedAt = changes.status === "done" ? r.today : undefined;
    }
    if (changes.assigneeId) { if (!r.db.people.some((x) => x.id === changes.assigneeId)) fail("Unknown assignee."); p.assigneeId = changes.assigneeId; }
    if (changes.due) { if (!isDate(changes.due)) fail("Invalid due date.", "due"); p.due = changes.due; }
    if (changes.priority) p.priority = changes.priority;
    if (changes.loggedHrs !== undefined) { const h = Number(changes.loggedHrs); if (!(h >= 0 && h <= 1000)) fail("Logged hours must be 0–1000.", "loggedHrs"); p.loggedHrs = h; }
    patch("tasks", id, p);
    audit(r, now, "task.update", "task", id, Object.entries(p).map(([k, v]) => `${k}=${v}`).join(", "));
    return {};
  });
}

export async function addTaskComment(id: string, text: string) {
  return run("task.comment", (r, now) => {
    const t = r.task(id) ?? fail("Task not found.");
    const body = clean(text, 1000);
    if (body.length < 2) fail("Write a comment first.", "text");
    patch("tasks", id, { comments: [...t.comments, { id: nextId("C"), authorId: r.meId, at: now, text: body }] });
    audit(r, now, "task.comment", "task", id, "Added a comment");
    return {};
  });
}

// ───────────────────────── email intelligence ─────────────────────────
export async function reviewAction(id: string, decision: "confirm" | "reject", edits?: { ownerId?: string; dueDate?: string; text?: string }) {
  return run("email.review", (r, now) => {
    const a = r.actions().find((x) => x.id === id) ?? fail("Action not found.");
    if (a.status === "published") fail("This action is already published as a task.");
    const p: Partial<ExtractedAction> = { reviewedById: r.meId, reviewedAt: now, status: decision === "confirm" ? "confirmed" : "rejected" };
    if (decision === "confirm") {
      if (edits?.ownerId) { if (!r.db.people.some((x) => x.id === edits.ownerId)) fail("Unknown owner.", "ownerId"); p.proposedOwnerId = edits.ownerId; }
      if (edits?.dueDate) { if (!isDate(edits.dueDate)) fail("Invalid due date.", "dueDate"); p.dueDate = edits.dueDate; }
      if (edits?.text) { const t = clean(edits.text, 240); if (t.length < 3) fail("Action text is too short.", "text"); p.text = t; }
    }
    patch("actions", id, p as Record<string, unknown>);
    audit(r, now, decision === "confirm" ? "email.confirm" : "email.reject", "action", id, `${decision === "confirm" ? "Confirmed" : "Rejected"} extracted action (confidence ${Math.round(a.confidence * 100)}%)`);
    return {};
  });
}

export async function publishAction(id: string) {
  return run("email.publish", (r, now) => {
    const a = r.actions().find((x) => x.id === id) ?? fail("Action not found.");
    if (a.status !== "confirmed") fail("Verify the action before publishing it as a task.");
    const project = r.project(a.projectId) ?? fail("Project not found.");
    const t: Task = {
      id: nextId("TSK"), projectId: a.projectId, stage: project.stage, title: a.text, description: `Extracted from client email. Quote: "${a.quote}".`,
      assigneeId: a.proposedOwnerId, reviewerId: project.techLeadId, status: "todo", priority: "high", created: r.today, due: a.dueDate, estimateHrs: 8, loggedHrs: 0,
      source: { type: "email", threadId: a.threadId, actionId: a.id }, comments: [],
    };
    create("tasks", t);
    patch("actions", id, { status: "published", taskId: t.id });
    audit(r, now, "email.publish", "action", id, `Published as ${t.id}, linked to ${a.threadId}`);
    return { taskId: t.id };
  });
}

// ───────────────────────── approvals ─────────────────────────
const TIER_META: Record<ChainTier["role"], { tier: ChainTier["tier"]; label: string }> = {
  design_engineer: { tier: 1, label: "Prepared by" },
  senior_engineer: { tier: 2, label: "Technical check" },
  technical_lead: { tier: 3, label: "Technical sign-off" },
  project_manager: { tier: 4, label: "Release & client issue" },
};

function canActOn(r: Repo, a: Approval) {
  if (r.role === "master") return true;
  const cur = a.chain.find((c) => c.tier === a.currentTier);
  return !!cur && (cur.assigneeId === r.meId || a.escalatedToId === r.meId);
}

export async function submitApproval(input: { projectId: string; title: string; stage?: StageKey }) {
  return run("approval.submit", (r, now) => {
    const project = r.project(input.projectId) ?? fail("Choose a project you are assigned to.", "projectId");
    const title = clean(input.title, 140);
    if (title.length < 3) fail("Name the deliverable (at least 3 characters).", "title");
    const band = r.db.config.chains.find((c) => project.feeInr >= c.minInr && (c.maxInr === null || project.feeInr < c.maxInr)) ?? r.db.config.chains[1];
    const seniors = project.teamIds.filter((id) => r.db.people.find((p) => p.id === id)?.role === "senior_engineer");
    const assignee: Record<ChainTier["role"], string> = {
      design_engineer: r.meId, senior_engineer: seniors[0] ?? project.techLeadId, technical_lead: project.techLeadId, project_manager: project.pmId,
    };
    const roles: ChainTier["role"][] = ["design_engineer", "senior_engineer", "technical_lead", "project_manager"];
    let first = true;
    const chain: ChainTier[] = roles.map((role) => {
      const inBand = band.tiers.includes(role);
      const m = TIER_META[role];
      const status: ChainTier["status"] = !inBand ? "skipped" : role === "design_engineer" ? "approved" : first ? ((first = false), "pending") : "waiting";
      return { ...m, role, assigneeId: assignee[role], status, at: status === "approved" ? now : undefined };
    });
    const cur = chain.find((c) => c.status === "pending")!;
    const a: Approval = {
      id: nextId("APR"), projectId: project.id, stage: input.stage ?? project.stage, title, makerId: r.meId, revision: 0, status: "in_review", currentTier: cur.tier, chain,
      submittedAt: now, due: addDays(r.today, 5), escalated: false, events: [{ id: nextId("E"), at: now, actorId: r.meId, action: "submitted", tier: 1 }], lineComments: [],
    };
    create("approvals", a);
    audit(r, now, "approval.submit", "approval", a.id, `Submitted "${title}" through the ${band.band} chain`);
    return { id: a.id };
  });
}

export async function decideApproval(id: string, decision: "approve" | "reject", comment: string, ref?: string) {
  return run("approval.decide", (r, now) => {
    const a = r.approval(id) ?? fail("Approval not found.");
    if (a.status !== "in_review") fail("This approval is not awaiting review.");
    if (!canActOn(r, a)) fail("This approval is not waiting on you.");
    const note = clean(comment, 600);
    const idx = a.chain.findIndex((c) => c.tier === a.currentTier);
    const chain = a.chain.map((c) => ({ ...c }));
    const ev = (action: Approval["events"][number]["action"], c?: string) => ({ id: nextId("E"), at: now, actorId: r.meId, action, tier: a.currentTier ?? undefined, comment: c });
    if (decision === "reject") {
      if (note.length < 5) fail("Rejections need a comment of at least 5 characters so the maker can correct it.", "comment");
      chain[idx] = { ...chain[idx], status: "rejected", at: now, comment: note };
      patch("approvals", id, {
        chain, status: "rejected", currentTier: 1, events: [...a.events, ev("rejected", note)],
        lineComments: [...a.lineComments, { id: nextId("LC"), ref: clean(ref, 60) || "General", text: note, byId: r.meId, at: now, resolved: false }],
      });
      audit(r, now, "approval.reject", "approval", id, `Rejected at tier ${a.currentTier}: ${note}`);
      return {};
    }
    chain[idx] = { ...chain[idx], status: "approved", at: now, comment: note || undefined };
    const next = chain.find((c, i) => i > idx && c.status !== "skipped");
    if (next) {
      next.status = "pending";
      patch("approvals", id, { chain, currentTier: next.tier, events: [...a.events, ev("approved", note || undefined)] });
    } else {
      patch("approvals", id, { chain, status: "released", currentTier: null, releasedAt: now, events: [...a.events, ev("released", note || undefined)] });
    }
    audit(r, now, next ? "approval.approve" : "approval.release", "approval", id, next ? `Approved tier ${a.currentTier}` : "Released baseline and issued to client");
    return {};
  });
}

export async function resolveLineComment(approvalId: string, commentId: string) {
  return run("approval.submit", (r, now) => {
    const a = r.approval(approvalId) ?? fail("Approval not found.");
    if (a.makerId !== r.meId && r.role !== "master") throw new Denied();
    patch("approvals", approvalId, { lineComments: a.lineComments.map((l) => (l.id === commentId ? { ...l, resolved: true } : l)) });
    audit(r, now, "approval.resolve", "approval", approvalId, "Resolved a line comment");
    return {};
  });
}

export async function resubmitApproval(id: string) {
  return run("approval.submit", (r, now) => {
    const a = r.approval(id) ?? fail("Approval not found.");
    if (a.status !== "rejected") fail("Only a returned approval can be resubmitted.");
    if (a.makerId !== r.meId && r.role !== "master") throw new Denied();
    if (a.lineComments.some((l) => !l.resolved)) fail("Resolve every line comment before resubmitting.");
    const chain = a.chain.map((c) => ({ ...c, comment: undefined as string | undefined }));
    chain.forEach((c) => { if (c.status === "rejected" || c.status === "approved") c.status = c.tier === 1 ? "approved" : "waiting"; });
    const first = chain.find((c) => c.tier > 1 && c.status !== "skipped");
    if (first) first.status = "pending";
    patch("approvals", id, {
      chain, status: "in_review", currentTier: first?.tier ?? 4, revision: a.revision + 1, due: addDays(r.today, 4), escalated: false, escalatedToId: undefined,
      events: [...a.events, { id: nextId("E"), at: now, actorId: r.meId, action: "resubmitted", tier: 1 }],
    });
    audit(r, now, "approval.resubmit", "approval", id, `Resubmitted as revision R${a.revision + 1}`);
    return {};
  });
}

export async function escalateApproval(id: string) {
  return run("approval.escalate", (r, now) => {
    const a = r.approval(id) ?? fail("Approval not found.");
    if (a.status !== "in_review") fail("Only approvals in review can be escalated.");
    if (a.escalated) fail("Already escalated.");
    const idx = a.chain.findIndex((c) => c.tier === a.currentTier);
    const up = a.chain.find((c, i) => i > idx && c.status !== "skipped");
    const to = up?.assigneeId ?? "P02";
    patch("approvals", id, { escalated: true, escalatedToId: to, events: [...a.events, { id: nextId("E"), at: now, actorId: r.meId, action: "escalated", tier: a.currentTier ?? undefined, comment: `Re-routed to ${r.nameOf(to)}` }] });
    audit(r, now, "approval.escalate", "approval", id, `Escalated to ${r.nameOf(to)}`);
    return {};
  });
}

// ───────────────────────── leads & clients ─────────────────────────
const STAGE_PROB: Record<LeadStage, number> = { new: 10, qualified: 30, proposal: 45, negotiation: 65, won: 100, lost: 0 };

export interface LeadInput { title: string; company: string; contactName: string; contactEmail: string; sector: string; source: Lead["source"]; valueCr: number; expectedClose: string; office: Lead["office"]; clientId?: string }

export async function createLead(input: LeadInput) {
  return run("lead.create", (r, now) => {
    const title = clean(input.title, 140);
    const company = clean(input.company, 120);
    if (title.length < 3) fail("Give the opportunity a title.", "title");
    if (company.length < 2) fail("Enter the company name.", "company");
    if (clean(input.contactName).length < 2) fail("Enter a contact name.", "contactName");
    if (!email(clean(input.contactEmail))) fail("Enter a valid contact email.", "contactEmail");
    const v = Number(input.valueCr);
    if (!(v > 0 && v <= 500)) fail("Estimated value must be between 0.01 and 500 crore.", "valueCr");
    if (!isDate(input.expectedClose)) fail("Choose an expected close date.", "expectedClose");
    const l: Lead = {
      id: nextId("LD"), title, company, clientId: input.clientId || undefined, contactName: clean(input.contactName), contactEmail: clean(input.contactEmail), sector: clean(input.sector, 60) || "General",
      source: input.source, stage: "new", valueInr: Math.round(v * 1e7), probability: STAGE_PROB.new, ownerId: r.meId, created: r.today, expectedClose: input.expectedClose, office: input.office,
    };
    create("leads", l);
    audit(r, now, "lead.create", "lead", l.id, `Created lead "${title}"`);
    return { id: l.id };
  });
}

export async function updateLead(id: string, changes: { stage?: LeadStage; probability?: number; expectedClose?: string; ownerId?: string }) {
  return run("lead.update", (r, now) => {
    const l = r.lead(id) ?? fail("Lead not found.");
    const p: Record<string, unknown> = {};
    if (changes.stage) {
      if (!(changes.stage in STAGE_PROB)) fail("Unknown stage.");
      if (l.convertedProjectId && changes.stage !== "won") fail("This lead has already been converted to a project.");
      p.stage = changes.stage;
      p.probability = STAGE_PROB[changes.stage];
      p.closedAt = changes.stage === "won" || changes.stage === "lost" ? r.today : undefined;
    }
    if (changes.probability !== undefined) { const n = Number(changes.probability); if (!(n >= 0 && n <= 100)) fail("Probability must be 0–100.", "probability"); p.probability = n; }
    if (changes.expectedClose) { if (!isDate(changes.expectedClose)) fail("Invalid date.", "expectedClose"); p.expectedClose = changes.expectedClose; }
    if (changes.ownerId) { if (!r.db.people.some((x) => x.id === changes.ownerId)) fail("Unknown owner."); p.ownerId = changes.ownerId; }
    patch("leads", id, p);
    audit(r, now, "lead.update", "lead", id, Object.entries(p).map(([k, v]) => `${k}=${v}`).join(", "));
    return {};
  });
}

export async function convertLead(id: string) {
  return run("project.create", (r, now) => {
    const l = r.lead(id) ?? fail("Lead not found.");
    if (l.stage !== "won") fail("Only a won lead can be converted to a project.");
    if (l.convertedProjectId) fail("Already converted.");
    let clientId = l.clientId;
    if (!clientId) {
      clientId = nextId("CL");
      const c: Client = { id: clientId, name: l.company, sector: l.sector, country: l.office === "Mumbai" || l.office === "Kochi" ? "India" : l.office === "Riyadh" ? "Saudi Arabia" : "UAE", accountOwnerId: l.ownerId, since: r.today, health: "steady", contacts: [{ name: l.contactName, title: "Primary contact", email: l.contactEmail }], summary: `Created from won lead ${l.id}.` };
      create("clients", c);
    }
    const pm = r.db.people.find((p) => p.role === "project_manager" && p.office === l.office) ?? r.db.people.find((p) => p.role === "project_manager")!;
    const tl = r.db.people.find((p) => p.role === "technical_lead" && p.office === l.office) ?? r.db.people.find((p) => p.role === "technical_lead")!;
    const plan = newStagePlans(r.today, pm.id, tl.id, []);
    const proj: Project = {
      id: nextId("PRJ"), name: l.title, clientId, sector: l.sector, office: l.office, disciplines: ["Mechanical", "Electrical"], stage: "initiation", status: "on_track", pmId: pm.id, techLeadId: tl.id, teamIds: [],
      feeInr: l.valueInr, start: r.today, end: plan.end, stages: plan.stages, milestones: plan.milestones, description: `Converted from won lead ${l.id}: ${l.title}.`, fromLeadId: l.id,
    };
    create("projects", proj);
    patch("leads", id, { convertedProjectId: proj.id });
    audit(r, now, "lead.convert", "lead", id, `Converted to project ${proj.id}`);
    return { projectId: proj.id };
  });
}

export async function addNote(entity: "client" | "lead" | "project", entityId: string, text: string) {
  return run(null, (r, now) => {
    const body = clean(text, 1000);
    if (body.length < 2) fail("Write a note first.", "text");
    const permitted = (entity === "client" && can(r.role, "client.note") && !!r.client(entityId)) || (entity === "lead" && can(r.role, "lead.update") && !!r.lead(entityId)) || (entity === "project" && can(r.role, "project.update") && !!r.project(entityId));
    if (!permitted) throw new Denied();
    create("notes", { id: nextId("N"), entity, entityId, authorId: r.meId, at: now, text: body });
    audit(r, now, "note.add", entity, entityId, "Added a note");
    return {};
  });
}

export interface ClientInput { name: string; sector: string; country: string; contactName: string; contactTitle: string; contactEmail: string; summary?: string }

export async function createClient(input: ClientInput) {
  return run("client.create", (r, now) => {
    const name = clean(input.name, 120);
    if (name.length < 2) fail("Enter the client name.", "name");
    if (r.db.clients.some((c) => c.name.toLowerCase() === name.toLowerCase())) fail("A client with this name already exists.", "name");
    if (clean(input.contactName).length < 2) fail("Enter a primary contact.", "contactName");
    if (!email(clean(input.contactEmail))) fail("Enter a valid contact email.", "contactEmail");
    const c: Client = {
      id: nextId("CL"), name, sector: clean(input.sector, 60) || "General", country: clean(input.country, 60) || "—", accountOwnerId: r.meId, since: r.today, health: "steady",
      contacts: [{ name: clean(input.contactName), title: clean(input.contactTitle, 80) || "Contact", email: clean(input.contactEmail) }], summary: clean(input.summary, 400) || "New client.",
    };
    create("clients", c);
    audit(r, now, "client.create", "client", c.id, `Created client "${name}"`);
    return { id: c.id };
  });
}

// ───────────────────────── people / HR ─────────────────────────
export interface PersonInput { name: string; email: string; title: string; role: Role; discipline: Person["discipline"]; office: Person["office"]; department: Person["department"]; joined: string }

export async function createPerson(input: PersonInput) {
  return run("person.create", (r, now) => {
    const name = clean(input.name, 100);
    if (name.length < 2) fail("Enter the employee's name.", "name");
    if (!email(clean(input.email))) fail("Enter a valid work email.", "email");
    if (r.db.people.some((p) => p.email.toLowerCase() === clean(input.email).toLowerCase())) fail("Someone already uses this email.", "email");
    if (clean(input.title).length < 2) fail("Enter a job title.", "title");
    if (!isDate(input.joined)) fail("Choose a joining date.", "joined");
    const p: Person = {
      id: nextId("P"), name, email: clean(input.email), phone: "—", title: clean(input.title, 80), role: input.role, department: input.department, discipline: input.discipline, office: input.office,
      managerId: null, joined: input.joined, status: "active", leaveBalance: 24, salaryBand: "E1", skills: [],
    };
    create("people", p);
    audit(r, now, "person.create", "person", p.id, `Added ${name} (${p.title})`);
    return { id: p.id };
  });
}

export async function updatePerson(id: string, changes: { status?: Person["status"]; office?: Person["office"]; title?: string; salaryBand?: string }) {
  return run("person.update", (r, now) => {
    if (!r.db.people.some((p) => p.id === id)) fail("Person not found.");
    const p: Record<string, unknown> = {};
    if (changes.status) p.status = changes.status;
    if (changes.office) p.office = changes.office;
    if (changes.title !== undefined) { const t = clean(changes.title, 80); if (t.length < 2) fail("Enter a job title.", "title"); p.title = t; }
    if (changes.salaryBand !== undefined) p.salaryBand = clean(changes.salaryBand, 10);
    patch("people", id, p);
    audit(r, now, "person.update", "person", id, Object.keys(p).join(", "));
    return {};
  });
}

export async function requestLeave(input: { type: Leave["type"]; from: string; to: string; reason: string }) {
  return run("leave.request", (r, now) => {
    if (!isDate(input.from) || !isDate(input.to)) fail("Choose both dates.", "from");
    if (input.to < input.from) fail("The end date must be on or after the start date.", "to");
    const days = diffDays(input.to, input.from) + 1;
    if (days > 60) fail("Leave requests are limited to 60 days.", "to");
    const l: Leave = { id: nextId("LV"), personId: r.meId, type: input.type, from: input.from, to: input.to, days, status: "pending", reason: clean(input.reason, 300), requestedAt: now };
    create("leaves", l);
    audit(r, now, "leave.request", "leave", l.id, `${input.type} leave, ${days} day(s)`);
    return { id: l.id };
  });
}

export async function decideLeave(id: string, decision: "approved" | "declined") {
  return run("leave.decide", (r, now) => {
    const l = r.db.leaves.find((x) => x.id === id) ?? fail("Request not found.");
    if (l.status !== "pending") fail("This request has already been decided.");
    patch("leaves", id, { status: decision, decidedById: r.meId });
    if (decision === "approved" && l.type === "Annual") {
      const p = r.db.people.find((x) => x.id === l.personId);
      if (p) patch("people", p.id, { leaveBalance: Math.max(0, p.leaveBalance - l.days) });
    }
    audit(r, now, "leave.decide", "leave", id, `${decision === "approved" ? "Approved" : "Declined"} ${r.nameOf(l.personId)}'s request`);
    return {};
  });
}

export async function enrolTraining(input: { personId: string; course: string; due: string }) {
  return run("training.enrol", (r, now) => {
    if (!r.db.people.some((p) => p.id === input.personId)) fail("Choose an employee.", "personId");
    if (clean(input.course).length < 3) fail("Choose a course.", "course");
    if (!isDate(input.due)) fail("Choose a due date.", "due");
    if (r.db.trainings.some((t) => t.personId === input.personId && t.course === input.course && t.status !== "completed")) fail("Already enrolled in this course.", "course");
    const t: Training = { id: nextId("TR"), personId: input.personId, course: clean(input.course, 120), status: "enrolled", due: input.due };
    create("trainings", t);
    audit(r, now, "training.enrol", "training", t.id, `Enrolled ${r.nameOf(input.personId)} in ${t.course}`);
    return { id: t.id };
  });
}

// ───────────────────────── governance ─────────────────────────
export async function updateConfig(input: { escalationDays: number; reminderLeadDays: number; lowConfidenceThreshold: number; chainTiers: Record<string, ChainTier["role"][]>; aiBudgets: GovernanceConfig["aiBudgets"] }) {
  return run("config.edit", (r, now) => {
    const e = Number(input.escalationDays), rem = Number(input.reminderLeadDays), th = Number(input.lowConfidenceThreshold);
    if (!(e >= 0 && e <= 14)) fail("Escalation window must be 0–14 days.", "escalationDays");
    if (!(rem >= 0 && rem <= 14)) fail("Reminder lead time must be 0–14 days.", "reminderLeadDays");
    if (!(th >= 0.3 && th <= 0.99)) fail("Confidence threshold must be between 0.30 and 0.99.", "lowConfidenceThreshold");
    const cfg = structuredClone(r.db.config);
    cfg.escalationDays = e; cfg.reminderLeadDays = rem; cfg.lowConfidenceThreshold = th;
    for (const band of cfg.chains) {
      const tiers = input.chainTiers[band.band];
      if (!tiers) continue;
      if (!tiers.includes("design_engineer") || !tiers.includes("project_manager")) fail(`${band.band}: the chain must start with the maker and end with the Project Manager.`);
      if (!tiers.includes("senior_engineer")) fail(`${band.band}: a Senior Engineer check is required in every chain.`);
      band.tiers = (["design_engineer", "senior_engineer", "technical_lead", "project_manager"] as const).filter((t) => tiers.includes(t));
    }
    for (const d of Object.keys(cfg.aiBudgets) as (keyof typeof cfg.aiBudgets)[]) {
      const b = input.aiBudgets[d];
      if (!b) continue;
      if (!(b.monthlyTokenCap >= 10000 && b.monthlyTokenCap <= 100_000_000)) fail(`${d}: token cap must be 10,000–100,000,000.`);
      if (!(b.costCapInr >= 100 && b.costCapInr <= 1_000_000)) fail(`${d}: cost cap must be ₹100–₹10,00,000.`);
      cfg.aiBudgets[d] = { monthlyTokenCap: Math.round(b.monthlyTokenCap), costCapInr: Math.round(b.costCapInr) };
    }
    setConfig(cfg);
    audit(r, now, "config.edit", "workflow", "config", `Escalation ${e}d, reminders ${rem}d, confidence ${th}`);
    return {};
  });
}

export async function resetDemo() {
  return run("demo.reset", () => {
    resetAll();
    return {};
  });
}

export async function todayServer() {
  return isoDate(new Date());
}
