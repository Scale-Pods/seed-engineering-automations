"use client";

import { Check, ChevronsUp, MessageSquarePlus, Plus, RotateCcw, Send, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { addTaskComment, createTask, decideApproval, escalateApproval, publishAction, resolveLineComment, resubmitApproval, reviewAction, submitApproval, updateTask } from "@/app/actions";
import { DatePicker } from "@/components/ui/DatePicker";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import type { Priority, TaskStatus } from "@/lib/types";
import { F, fieldErr, formErr, opts, useRun } from "./kit";

interface P { id: string; name: string; sub?: string }

const PRIORITIES = [{ value: "low", label: "Low" }, { value: "medium", label: "Medium" }, { value: "high", label: "High" }, { value: "critical", label: "Critical" }];
export const STATUS_OPTS = [{ value: "todo", label: "To do" }, { value: "in_progress", label: "In progress" }, { value: "in_review", label: "In review" }, { value: "blocked", label: "Blocked" }, { value: "done", label: "Done" }];

// ───────────── tasks ─────────────
export function NewTaskButton({ projects, people, today, defaultProjectId }: { projects: P[]; people: P[]; today: string; defaultProjectId?: string }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const { run, pending, error, clear } = useRun();
  const [f, setF] = useState({ projectId: defaultProjectId ?? "", title: "", description: "", assigneeId: "", reviewerId: "", priority: "medium", due: "", estimateHrs: "16" });
  const set = (k: string, v: string) => setF((s) => ({ ...s, [k]: v }));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    run(() => createTask({ ...f, priority: f.priority as Priority, estimateHrs: Number(f.estimateHrs) }), "Task created", (r) => {
      setOpen(false);
      setF((s) => ({ ...s, title: "", description: "" }));
      if ("id" in r && r.id) router.push(`/portal/tasks/${r.id}`);
    });
  };
  return (
    <>
      <button type="button" className="btn" onClick={() => { clear(); setOpen(true); }}><Plus /> <span>New task</span></button>
      <Modal open={open} onClose={() => setOpen(false)} title="New task" subtitle="Assign work with a clear owner and deadline.">
        <form onSubmit={submit} className="form-grid" noValidate>
          <F label="Project" req err={fieldErr(error, "projectId")} className="span2"><Select value={f.projectId} onChange={(v) => set("projectId", v)} options={opts(projects)} placeholder="Choose a project" invalid={!!fieldErr(error, "projectId")} /></F>
          <F label="Title" req err={fieldErr(error, "title")} className="span2"><input className="input" value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Size chilled-water risers for podium levels" maxLength={140} /></F>
          <F label="Description" className="span2"><textarea className="textarea" value={f.description} onChange={(e) => set("description", e.target.value)} maxLength={1000} /></F>
          <F label="Assignee" req err={fieldErr(error, "assigneeId")}><Select value={f.assigneeId} onChange={(v) => set("assigneeId", v)} options={opts(people)} placeholder="Choose an owner" invalid={!!fieldErr(error, "assigneeId")} /></F>
          <F label="Reviewer"><Select value={f.reviewerId} onChange={(v) => set("reviewerId", v)} options={[{ value: "", label: "No reviewer" }, ...opts(people)]} placeholder="Optional" /></F>
          <F label="Priority"><Select value={f.priority} onChange={(v) => set("priority", v)} options={PRIORITIES} /></F>
          <F label="Due date" req err={fieldErr(error, "due")}><DatePicker value={f.due} onChange={(v) => set("due", v)} today={today} min={today} invalid={!!fieldErr(error, "due")} /></F>
          <F label="Estimate (hours)" err={fieldErr(error, "estimateHrs")}><input className="input" inputMode="numeric" value={f.estimateHrs} onChange={(e) => set("estimateHrs", e.target.value.replace(/[^\d.]/g, ""))} /></F>
          <div className="span2">{formErr(error)}</div>
          <div className="form-actions span2">
            <button type="button" className="btn secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" className="btn" disabled={pending}>{pending ? <span className="spin" /> : "Create task"}</button>
          </div>
        </form>
      </Modal>
    </>
  );
}

export function TaskControls({ id, status, priority, due, assigneeId, loggedHrs, people, today, canManage }: { id: string; status: TaskStatus; priority: Priority; due: string; assigneeId: string; loggedHrs: number; people: P[]; today: string; canManage: boolean }) {
  const { run, pending, error } = useRun();
  const [hrs, setHrs] = useState(String(loggedHrs));
  return (
    <div className="stack" aria-busy={pending}>
      <F label="Status"><Select value={status} onChange={(v) => run(() => updateTask(id, { status: v as TaskStatus }), "Status updated")} options={STATUS_OPTS} label="Task status" /></F>
      {canManage && (
        <>
          <F label="Assignee"><Select value={assigneeId} onChange={(v) => run(() => updateTask(id, { assigneeId: v }), "Reassigned")} options={opts(people)} label="Assignee" /></F>
          <F label="Priority"><Select value={priority} onChange={(v) => run(() => updateTask(id, { priority: v as Priority }), "Priority updated")} options={PRIORITIES} label="Priority" /></F>
          <F label="Due date" err={fieldErr(error, "due")}><DatePicker value={due} onChange={(v) => v && run(() => updateTask(id, { due: v }), "Due date updated")} today={today} label="Due date" /></F>
        </>
      )}
      <F label="Hours logged" err={fieldErr(error, "loggedHrs")}>
        <div className="row" style={{ flexWrap: "nowrap" }}>
          <input className="input" inputMode="decimal" value={hrs} onChange={(e) => setHrs(e.target.value.replace(/[^\d.]/g, ""))} aria-label="Hours logged" />
          <button type="button" className="btn secondary" disabled={pending || Number(hrs) === loggedHrs} onClick={() => run(() => updateTask(id, { loggedHrs: Number(hrs) }), "Hours saved")}>Save</button>
        </div>
      </F>
      {formErr(error)}
    </div>
  );
}

export function CommentBox({ id }: { id: string }) {
  const { run, pending, error } = useRun();
  const [text, setText] = useState("");
  return (
    <form onSubmit={(e) => { e.preventDefault(); run(() => addTaskComment(id, text), "Comment added", () => setText("")); }} className="stack">
      <F label="Add a comment" err={fieldErr(error, "text")}><textarea className="textarea" value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="Update the team, ask a question, record a decision…" /></F>
      {formErr(error)}
      <div className="form-actions"><button className="btn" type="submit" disabled={pending}><MessageSquarePlus /> Comment</button></div>
    </form>
  );
}

// ───────────── email intelligence ─────────────
export function ActionControls({ id, status, canReview, canPublish, owners, ownerId, due, today, low }: { id: string; status: "pending_review" | "confirmed" | "published" | "rejected"; canReview: boolean; canPublish: boolean; owners: P[]; ownerId: string; due: string; today: string; low: boolean }) {
  const { run, pending, error } = useRun();
  const [edit, setEdit] = useState(false);
  const [owner, setOwner] = useState(ownerId);
  const [dueV, setDueV] = useState(due);
  if (status === "published" || status === "rejected") return null;
  return (
    <div className="stack" style={{ width: "100%" }}>
      {low && status === "pending_review" && <div className="notice warn" style={{ padding: "8px 12px" }}>Low-confidence assignment — confirm the owner and date before it becomes a commitment.</div>}
      {edit && (
        <div className="form-grid">
          <F label="Owner"><Select value={owner} onChange={setOwner} options={opts(owners)} label="Action owner" /></F>
          <F label="Due" err={fieldErr(error, "dueDate")}><DatePicker value={dueV} onChange={setDueV} today={today} label="Action due date" /></F>
        </div>
      )}
      {formErr(error)}
      <div className="row">
        {status === "pending_review" && canReview && (
          <>
            <button type="button" className="btn sm green" disabled={pending} onClick={() => run(() => reviewAction(id, "confirm", edit ? { ownerId: owner, dueDate: dueV } : undefined), "Action verified", () => setEdit(false))}><Check /> Verify{edit ? " with changes" : ""}</button>
            <button type="button" className="btn sm secondary" onClick={() => setEdit((e) => !e)}>{edit ? "Cancel edit" : "Edit owner / date"}</button>
            <button type="button" className="btn sm danger" disabled={pending} onClick={() => run(() => reviewAction(id, "reject"), "Action rejected")}><X /> Reject</button>
          </>
        )}
        {status === "confirmed" && canPublish && <button type="button" className="btn sm" disabled={pending} onClick={() => run(() => publishAction(id), "Published as a task")}><Send /> Publish as task</button>}
        {status === "confirmed" && !canPublish && <span className="muted" style={{ fontSize: 12.5 }}>Verified — a Project Manager publishes it as a task.</span>}
      </div>
    </div>
  );
}

// ───────────── approvals ─────────────
export function SubmitApprovalButton({ projects }: { projects: P[] }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const { run, pending, error, clear } = useRun();
  const [projectId, setProjectId] = useState("");
  const [title, setTitle] = useState("");
  return (
    <>
      <button type="button" className="btn" onClick={() => { clear(); setOpen(true); }}><Send /> <span>Submit deliverable</span></button>
      <Modal open={open} onClose={() => setOpen(false)} title="Submit a deliverable" subtitle="It enters the maker-checker chain configured for the project’s value band.">
        <form noValidate className="stack" onSubmit={(e) => { e.preventDefault(); run(() => submitApproval({ projectId, title }), "Submitted for review", (r) => { setOpen(false); setTitle(""); if ("id" in r && r.id) router.push(`/portal/approvals/${r.id}`); }); }}>
          <F label="Project" req err={fieldErr(error, "projectId")}><Select value={projectId} onChange={setProjectId} options={opts(projects)} placeholder="Choose a project" invalid={!!fieldErr(error, "projectId")} /></F>
          <F label="Deliverable" req err={fieldErr(error, "title")}><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Detailed calculation pack – ventilation" maxLength={140} /></F>
          {formErr(error)}
          <div className="form-actions"><button type="button" className="btn secondary" onClick={() => setOpen(false)}>Cancel</button><button className="btn" type="submit" disabled={pending}>{pending ? <span className="spin" /> : "Submit for review"}</button></div>
        </form>
      </Modal>
    </>
  );
}

export function ApprovalActions({ id, canDecide, canResubmit, canEscalate, tierLabel, unresolved }: { id: string; canDecide: boolean; canResubmit: boolean; canEscalate: boolean; tierLabel: string; unresolved: number }) {
  const { run, pending, error, clear } = useRun();
  const [mode, setMode] = useState<null | "approve" | "reject">(null);
  const [comment, setComment] = useState("");
  const [ref, setRef] = useState("");
  const close = () => { setMode(null); setComment(""); setRef(""); };
  return (
    <div className="row">
      {canDecide && (
        <>
          <button type="button" className="btn green" onClick={() => { clear(); setMode("approve"); }}><Check /> Approve</button>
          <button type="button" className="btn danger" onClick={() => { clear(); setMode("reject"); }}><X /> Return with comments</button>
        </>
      )}
      {canResubmit && <button type="button" className="btn" disabled={pending || unresolved > 0} title={unresolved ? "Resolve all line comments first" : undefined} onClick={() => run(() => resubmitApproval(id), "Resubmitted for review")}><RotateCcw /> Resubmit{unresolved ? ` (${unresolved} to resolve)` : ""}</button>}
      {canEscalate && <button type="button" className="btn secondary" disabled={pending} onClick={() => run(() => escalateApproval(id), "Escalated up the chain")}><ChevronsUp /> Escalate</button>}
      {!canDecide && !canResubmit && !canEscalate && null}
      <Modal open={mode !== null} onClose={close} title={mode === "approve" ? `Approve — ${tierLabel}` : "Return with comments"} subtitle={mode === "approve" ? "Your approval is recorded in the audit trail and passes the deliverable up the chain." : "The maker must resolve each comment before resubmitting."}>
        <form noValidate className="stack" onSubmit={(e) => { e.preventDefault(); run(() => decideApproval(id, mode!, comment, ref), mode === "approve" ? "Approved" : "Returned to the maker", close); }}>
          {mode === "reject" && <F label="Reference (sheet / line)" hint="Optional, e.g. Sheet 4 · Note 2"><input className="input" value={ref} onChange={(e) => setRef(e.target.value)} maxLength={60} /></F>}
          <F label={mode === "approve" ? "Comment (optional)" : "What needs to change?"} req={mode === "reject"} err={fieldErr(error, "comment")}><textarea className="textarea" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={600} /></F>
          <div className="form-actions"><button type="button" className="btn secondary" onClick={close}>Cancel</button><button type="submit" className={`btn ${mode === "approve" ? "green" : "danger"}`} disabled={pending}>{pending ? <span className="spin" /> : mode === "approve" ? "Confirm approval" : "Return to maker"}</button></div>
        </form>
      </Modal>
    </div>
  );
}

export function ResolveButton({ approvalId, commentId }: { approvalId: string; commentId: string }) {
  const { run, pending } = useRun();
  return <button type="button" className="btn sm secondary" disabled={pending} onClick={() => run(() => resolveLineComment(approvalId, commentId), "Comment resolved")}><Check /> Mark resolved</button>;
}
