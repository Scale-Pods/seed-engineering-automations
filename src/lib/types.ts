// Domain model. Every collection here maps 1:1 to a Supabase table later.
// Dates are ISO strings: "YYYY-MM-DD" for dates, full ISO for timestamps.

export type Role =
  | "master"
  | "management"
  | "project_manager"
  | "technical_lead"
  | "senior_engineer"
  | "design_engineer"
  | "business_development"
  | "hr";

export const STAGE_KEYS = ["initiation", "concept", "schematic", "detailed", "tender", "site"] as const;
export type StageKey = (typeof STAGE_KEYS)[number];

export type ProjectStatus = "on_track" | "at_risk" | "delayed" | "on_hold" | "completed";
export type TaskStatus = "todo" | "in_progress" | "in_review" | "blocked" | "done";
export type Priority = "low" | "medium" | "high" | "critical";
export type Discipline = "Mechanical" | "Electrical" | "Public Health & Fire" | "ELV & Smart Systems" | "Sustainability";
export type Office = "Dubai" | "Mumbai" | "Kochi" | "Riyadh";

export interface Person {
  id: string;
  name: string;
  email: string;
  phone: string;
  title: string;
  role: Role;
  department: Department;
  discipline: Discipline | "—";
  office: Office;
  managerId: string | null;
  joined: string;
  status: "active" | "on_leave";
  leaveBalance: number;
  salaryBand: string; // HR only
  skills: string[];
}

export type Department = "Engineering" | "Management" | "Business Development" | "People & Culture";

export interface User {
  id: string;
  personId: string;
  email: string;
  password: string; // demo only. Supabase Auth replaces this.
  role: Role;
}

export interface Client {
  id: string;
  name: string;
  sector: string;
  country: string;
  accountOwnerId: string;
  since: string;
  health: "strong" | "steady" | "watch";
  contacts: { name: string; title: string; email: string }[];
  summary: string;
}

export interface StagePlan {
  stage: StageKey;
  status: "done" | "active" | "upcoming" | "blocked";
  start: string;
  due: string;
  completedAt?: string;
  responsibleId: string;
  reviewerId: string;
  deliverables: string[];
  criteria: string;
}

export interface Milestone {
  id: string;
  name: string;
  date: string;
  done: boolean;
}

export interface Project {
  id: string; // PRJ-2401
  name: string;
  clientId: string;
  sector: string;
  office: Office;
  disciplines: Discipline[];
  stage: StageKey;
  status: ProjectStatus;
  pmId: string;
  techLeadId: string;
  teamIds: string[];
  feeInr: number; // contract fee in INR
  start: string;
  end: string;
  stages: StagePlan[];
  milestones: Milestone[];
  description: string;
  fromLeadId?: string;
}

export interface Comment {
  id: string;
  authorId: string;
  at: string;
  text: string;
}

export interface Task {
  id: string; // TSK-1042
  projectId: string;
  stage: StageKey;
  title: string;
  description: string;
  assigneeId: string;
  reviewerId: string | null;
  status: TaskStatus;
  priority: Priority;
  created: string;
  due: string;
  completedAt?: string;
  estimateHrs: number;
  loggedHrs: number;
  source: { type: "manual" } | { type: "email"; threadId: string; actionId: string };
  comments: Comment[];
}

export interface EmailMessage {
  id: string;
  from: string;
  to: string[];
  at: string;
  body: string;
}

export interface Thread {
  id: string; // THR-310
  projectId: string;
  clientId: string;
  subject: string;
  inbox: string;
  lastAt: string;
  messages: EmailMessage[];
}

export interface ExtractedAction {
  id: string; // ACT-501
  threadId: string;
  messageId: string;
  projectId: string;
  text: string;
  quote: string;
  deliverable: string;
  proposedOwnerId: string;
  dueDate: string;
  confidence: number; // 0..1
  status: "pending_review" | "confirmed" | "rejected" | "published";
  extractedAt: string;
  reviewedById?: string;
  reviewedAt?: string;
  taskId?: string;
}

export interface ChainTier {
  tier: 1 | 2 | 3 | 4;
  role: "design_engineer" | "senior_engineer" | "technical_lead" | "project_manager";
  label: string;
  assigneeId: string;
  status: "waiting" | "pending" | "approved" | "rejected" | "skipped";
  at?: string;
  comment?: string;
}

export interface ReviewEvent {
  id: string;
  at: string;
  actorId: string;
  action: "submitted" | "approved" | "rejected" | "resubmitted" | "escalated" | "released" | "reminder";
  tier?: number;
  comment?: string;
}

export interface LineComment {
  id: string;
  ref: string;
  text: string;
  byId: string;
  at: string;
  resolved: boolean;
}

export interface Approval {
  id: string; // APR-210
  projectId: string;
  stage: StageKey;
  title: string;
  makerId: string;
  revision: number;
  status: "in_review" | "rejected" | "released";
  currentTier: 1 | 2 | 3 | 4 | null;
  chain: ChainTier[];
  submittedAt: string;
  due: string;
  releasedAt?: string;
  escalated: boolean;
  escalatedToId?: string;
  events: ReviewEvent[];
  lineComments: LineComment[];
}

export type LeadStage = "new" | "qualified" | "proposal" | "negotiation" | "won" | "lost";

export interface Lead {
  id: string; // LD-101
  title: string;
  company: string;
  clientId?: string;
  contactName: string;
  contactEmail: string;
  sector: string;
  source: "Referral" | "Architect partner" | "Tender portal" | "Repeat client" | "Website enquiry";
  stage: LeadStage;
  valueInr: number;
  probability: number;
  ownerId: string;
  created: string;
  expectedClose: string;
  closedAt?: string;
  office: Office;
  convertedProjectId?: string;
}

export interface Leave {
  id: string;
  personId: string;
  type: "Annual" | "Sick" | "Compassionate" | "Unpaid";
  from: string;
  to: string;
  days: number;
  status: "pending" | "approved" | "declined";
  reason: string;
  requestedAt: string;
  decidedById?: string;
}

export interface Training {
  id: string;
  personId: string;
  course: string;
  status: "enrolled" | "in_progress" | "completed";
  due: string;
  completedAt?: string;
}

export interface Note {
  id: string;
  entity: "client" | "lead" | "project" | "person" | "task";
  entityId: string;
  authorId: string;
  at: string;
  text: string;
}

export interface AiUsageRow {
  id: string;
  date: string;
  department: Department;
  personId: string;
  tokensIn: number;
  tokensOut: number;
  queries: number;
  model: string;
}

export interface AuditEvent {
  id: string;
  at: string;
  actorId: string;
  role: Role;
  action: string;
  entity: string;
  entityId: string;
  detail: string;
}

export interface GovernanceConfig {
  chains: { band: string; minInr: number; maxInr: number | null; tiers: ChainTier["role"][] }[];
  escalationDays: number;
  reminderLeadDays: number;
  lowConfidenceThreshold: number;
  aiBudgets: Record<Department, { monthlyTokenCap: number; costCapInr: number }>;
}

export interface Db {
  people: Person[];
  users: User[];
  clients: Client[];
  projects: Project[];
  tasks: Task[];
  threads: Thread[];
  actions: ExtractedAction[];
  approvals: Approval[];
  leads: Lead[];
  leaves: Leave[];
  trainings: Training[];
  notes: Note[];
  aiUsage: AiUsageRow[];
  audit: AuditEvent[];
  config: GovernanceConfig;
}

export type Collection = Exclude<keyof Db, "config">;

export interface Session {
  uid: string;
  personId: string;
  role: Role;
  name: string;
  email: string;
}
