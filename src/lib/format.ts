import type { ExtractedAction, LeadStage, Priority, ProjectStatus, TaskStatus } from "./types";

export function inr(n: number, compact = true): string {
  if (!compact) return "₹" + Math.round(n).toLocaleString("en-IN");
  if (n >= 1e7) return `₹${(n / 1e7).toFixed(n >= 1e8 ? 1 : 2)} Cr`;
  if (n >= 1e5) return `₹${(n / 1e5).toFixed(n >= 1e6 ? 1 : 2)} L`;
  return "₹" + Math.round(n).toLocaleString("en-IN");
}
export const num = (n: number) => Math.round(n).toLocaleString("en-IN");
export const pct = (n: number, d = 0) => `${n.toFixed(d)}%`;
export const compactNum = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(n >= 1e5 ? 0 : 1)}K` : String(Math.round(n)));
export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
export const avatarTone = (id: string) => `t${(id.split("").reduce((a, c) => a + c.charCodeAt(0), 0) % 6) + 1}`;
export const plural = (n: number, w: string, p = w + "s") => `${n} ${n === 1 ? w : p}`;

export type Tone = "neutral" | "sky" | "navy" | "green" | "amber" | "red" | "solid";

export const PROJECT_STATUS: Record<ProjectStatus, { label: string; tone: Tone }> = {
  on_track: { label: "On track", tone: "green" },
  at_risk: { label: "At risk", tone: "amber" },
  delayed: { label: "Delayed", tone: "red" },
  on_hold: { label: "On hold", tone: "neutral" },
  completed: { label: "Completed", tone: "navy" },
};
export const TASK_STATUS: Record<TaskStatus, { label: string; tone: Tone }> = {
  todo: { label: "To do", tone: "neutral" },
  in_progress: { label: "In progress", tone: "sky" },
  in_review: { label: "In review", tone: "navy" },
  blocked: { label: "Blocked", tone: "red" },
  done: { label: "Done", tone: "green" },
};
export const PRIORITY: Record<Priority, { label: string; tone: Tone }> = {
  low: { label: "Low", tone: "neutral" },
  medium: { label: "Medium", tone: "sky" },
  high: { label: "High", tone: "amber" },
  critical: { label: "Critical", tone: "red" },
};
export const LEAD_STAGE: Record<LeadStage, { label: string; tone: Tone }> = {
  new: { label: "New", tone: "neutral" },
  qualified: { label: "Qualified", tone: "sky" },
  proposal: { label: "Proposal", tone: "navy" },
  negotiation: { label: "Negotiation", tone: "amber" },
  won: { label: "Won", tone: "green" },
  lost: { label: "Lost", tone: "red" },
};
export const ACTION_STATUS: Record<ExtractedAction["status"], { label: string; tone: Tone }> = {
  pending_review: { label: "Needs verification", tone: "amber" },
  confirmed: { label: "Verified", tone: "sky" },
  published: { label: "Published as task", tone: "green" },
  rejected: { label: "Rejected", tone: "neutral" },
};
export const APPROVAL_STATUS = {
  in_review: { label: "In review", tone: "sky" as Tone },
  rejected: { label: "Returned", tone: "red" as Tone },
  released: { label: "Released", tone: "green" as Tone },
};
export const HEALTH: Record<string, { label: string; tone: Tone }> = {
  strong: { label: "Strong", tone: "green" },
  steady: { label: "Steady", tone: "sky" },
  watch: { label: "Watch", tone: "amber" },
};
