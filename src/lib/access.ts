import type { Role } from "./types";

export type ModuleKey =
  | "tower"
  | "projects"
  | "tasks"
  | "emails"
  | "approvals"
  | "leads"
  | "clients"
  | "people"
  | "analytics"
  | "aiusage"
  | "workflows"
  | "audit"
  | "programme";

export const ROLE_LABEL: Record<Role, string> = {
  master: "Master Admin",
  management: "Leadership",
  project_manager: "Project Manager",
  technical_lead: "Technical Lead",
  senior_engineer: "Senior Engineer",
  design_engineer: "Design Engineer",
  business_development: "Business Development",
  hr: "People & Culture",
};

export const ROLE_BLURB: Record<Role, string> = {
  master: "Everything, across every office, plus governance and audit.",
  management: "Portfolio, bottlenecks and interventions at a glance.",
  project_manager: "Your projects, final release and client issue.",
  technical_lead: "Cross-discipline technical sign-off.",
  senior_engineer: "Technical checks and peer review.",
  design_engineer: "Your tasks and deliverables.",
  business_development: "Pipeline, clients and account health.",
  hr: "Workforce, allocation, leave and training.",
};

export const ROLES = Object.keys(ROLE_LABEL) as Role[];

const ALL: ModuleKey[] = [
  "tower", "projects", "tasks", "emails", "approvals", "leads", "clients", "people", "analytics", "aiusage", "workflows", "audit", "programme",
];

export const MODULES: Record<Role, ModuleKey[]> = {
  master: ALL,
  management: ["tower", "projects", "tasks", "emails", "approvals", "leads", "clients", "people", "analytics", "aiusage", "workflows", "programme"],
  project_manager: ["tower", "projects", "tasks", "emails", "approvals", "clients", "people", "analytics"],
  technical_lead: ["tower", "projects", "tasks", "emails", "approvals", "people", "analytics"],
  senior_engineer: ["tower", "projects", "tasks", "emails", "approvals"],
  design_engineer: ["tower", "projects", "tasks", "emails", "approvals"],
  business_development: ["tower", "leads", "clients", "analytics"],
  hr: ["tower", "people", "analytics"],
};

export const canView = (role: Role, m: ModuleKey) => MODULES[role].includes(m);

/** Write permissions. Anything not listed is denied. */
export type Action =
  | "task.create" | "task.update" | "task.comment"
  | "email.review" | "email.publish"
  | "approval.submit" | "approval.decide" | "approval.escalate"
  | "lead.create" | "lead.update"
  | "client.create" | "client.note"
  | "project.create" | "project.update"
  | "person.create" | "person.update" | "leave.decide" | "leave.request" | "training.enrol"
  | "config.edit" | "demo.reset";

const WRITE: Record<Role, Action[]> = {
  master: ["task.create", "task.update", "task.comment", "email.review", "email.publish", "approval.submit", "approval.decide", "approval.escalate", "lead.create", "lead.update", "client.create", "client.note", "project.create", "project.update", "person.create", "person.update", "leave.decide", "leave.request", "training.enrol", "config.edit", "demo.reset"],
  management: ["task.comment", "approval.escalate", "lead.update", "client.note", "leave.request"],
  project_manager: ["task.create", "task.update", "task.comment", "email.review", "email.publish", "approval.decide", "approval.escalate", "client.note", "project.update", "leave.request"],
  technical_lead: ["task.create", "task.update", "task.comment", "email.review", "approval.decide", "leave.request"],
  senior_engineer: ["task.update", "task.comment", "email.review", "approval.decide", "leave.request"],
  design_engineer: ["task.update", "task.comment", "approval.submit", "leave.request"],
  business_development: ["lead.create", "lead.update", "client.create", "client.note", "project.create", "leave.request"],
  hr: ["person.create", "person.update", "leave.decide", "leave.request", "training.enrol"],
};

export const can = (role: Role, a: Action) => WRITE[role].includes(a);

/** Roles that may see commercial figures (contract fees, lead values). */
export const canSeeFees = (role: Role) =>
  role === "master" || role === "management" || role === "project_manager" || role === "business_development";

/** Roles that may see HR-sensitive fields (salary band, leave detail). */
export const canSeeHrData = (role: Role) => role === "master" || role === "hr";

export interface NavItem {
  key: ModuleKey;
  label: string;
  href: string;
  group: string;
}

export const NAV: NavItem[] = [
  { key: "tower", label: "Control Tower", href: "/portal", group: "Operate" },
  { key: "projects", label: "Projects", href: "/portal/projects", group: "Operate" },
  { key: "tasks", label: "Tasks", href: "/portal/tasks", group: "Operate" },
  { key: "emails", label: "Email Intelligence", href: "/portal/emails", group: "Operate" },
  { key: "approvals", label: "Approvals", href: "/portal/approvals", group: "Operate" },
  { key: "leads", label: "Leads", href: "/portal/leads", group: "Business" },
  { key: "clients", label: "Clients", href: "/portal/clients", group: "Business" },
  { key: "people", label: "People", href: "/portal/people", group: "Organisation" },
  { key: "analytics", label: "Analytics", href: "/portal/analytics", group: "Insight" },
  { key: "aiusage", label: "AI Usage", href: "/portal/ai-usage", group: "Insight" },
  { key: "workflows", label: "Workflows", href: "/portal/workflows", group: "Governance" },
  { key: "audit", label: "Audit Log", href: "/portal/audit", group: "Governance" },
  { key: "programme", label: "Programme", href: "/portal/programme", group: "Governance" },
];

export const navFor = (role: Role) => NAV.filter((n) => canView(role, n.key));

/** Where the "label" for a module changes by role (the same module, a different lens). */
export function moduleLabel(role: Role, key: ModuleKey, base: string) {
  if (key === "tower" && role === "design_engineer") return "My Desk";
  if (key === "tower" && role === "senior_engineer") return "My Desk";
  if (key === "tower" && role === "business_development") return "Pipeline Desk";
  if (key === "tower" && role === "hr") return "People Desk";
  if (key === "people" && role === "hr") return "People & Allocation";
  if (key === "tasks" && role === "design_engineer") return "My Tasks";
  return base;
}
