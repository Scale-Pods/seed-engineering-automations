"use client";

import { ArrowRightCircle, Check, Plus, RotateCcw, Save, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { addNote, convertLead, createClient, createLead, createPerson, decideLeave, enrolTraining, requestLeave, resetDemo, updateConfig, updateLead, updatePerson } from "@/app/actions";
import { DatePicker } from "@/components/ui/DatePicker";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { LEAD_STAGE } from "@/lib/format";
import type { GovernanceConfig, Lead, LeadStage, Leave, Person } from "@/lib/types";
import { F, fieldErr, formErr, opts, useRun } from "./kit";

const OFFICES = ["Dubai", "Mumbai", "Kochi", "Riyadh"].map((o) => ({ value: o, label: o }));
const SOURCES = ["Referral", "Architect partner", "Tender portal", "Repeat client", "Website enquiry"].map((o) => ({ value: o, label: o }));

// ───────────── notes ─────────────
export function NoteForm({ entity, id }: { entity: "client" | "lead" | "project"; id: string }) {
  const { run, pending, error } = useRun();
  const [text, setText] = useState("");
  return (
    <form noValidate className="stack" onSubmit={(e) => { e.preventDefault(); run(() => addNote(entity, id, text), "Note saved", () => setText("")); }}>
      <F label="Add a note" err={fieldErr(error, "text")}><textarea className="textarea" value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="Record a call, decision or follow-up…" /></F>
      {formErr(error)}
      <div className="form-actions"><button type="submit" className="btn" disabled={pending}><Save /> Save note</button></div>
    </form>
  );
}

// ───────────── leads ─────────────
export function NewLeadButton({ today, clients }: { today: string; clients: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const { run, pending, error, clear } = useRun();
  const blank = { title: "", company: "", clientId: "", contactName: "", contactEmail: "", sector: "", source: "Referral", valueCr: "", expectedClose: "", office: "Dubai" };
  const [f, setF] = useState(blank);
  const set = (k: string, v: string) => setF((s) => ({ ...s, [k]: v }));
  return (
    <>
      <button type="button" className="btn" onClick={() => { clear(); setOpen(true); }}><Plus /> <span>New lead</span></button>
      <Modal open={open} onClose={() => setOpen(false)} wide title="New lead" subtitle="Capture an opportunity at the start of the pipeline.">
        <form noValidate className="form-grid" onSubmit={(e) => { e.preventDefault(); run(() => createLead({ ...f, source: f.source as Lead["source"], office: f.office as Lead["office"], valueCr: Number(f.valueCr), clientId: f.clientId || undefined }), "Lead created", (r) => { setOpen(false); setF(blank); if ("id" in r && r.id) router.push(`/portal/leads/${r.id}`); }); }}>
          <F label="Opportunity" req err={fieldErr(error, "title")} className="span2"><input className="input" value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Marina Crest Residences – MEP design" maxLength={140} /></F>
          <F label="Existing client" hint="Optional — link to an account"><Select value={f.clientId} onChange={(v) => { set("clientId", v); const c = clients.find((x) => x.id === v); if (c) set("company", c.name); }} options={[{ value: "", label: "New company" }, ...opts(clients)]} /></F>
          <F label="Company" req err={fieldErr(error, "company")}><input className="input" value={f.company} onChange={(e) => set("company", e.target.value)} maxLength={120} /></F>
          <F label="Contact name" req err={fieldErr(error, "contactName")}><input className="input" value={f.contactName} onChange={(e) => set("contactName", e.target.value)} /></F>
          <F label="Contact email" req err={fieldErr(error, "contactEmail")}><input className="input" type="email" value={f.contactEmail} onChange={(e) => set("contactEmail", e.target.value)} /></F>
          <F label="Sector"><input className="input" value={f.sector} onChange={(e) => set("sector", e.target.value)} placeholder="Healthcare, Hospitality…" /></F>
          <F label="Source"><Select value={f.source} onChange={(v) => set("source", v)} options={SOURCES} /></F>
          <F label="Estimated value (₹ crore)" req err={fieldErr(error, "valueCr")}><input className="input" inputMode="decimal" value={f.valueCr} onChange={(e) => set("valueCr", e.target.value.replace(/[^\d.]/g, ""))} placeholder="2.5" /></F>
          <F label="Expected close" req err={fieldErr(error, "expectedClose")}><DatePicker value={f.expectedClose} onChange={(v) => set("expectedClose", v)} today={today} min={today} invalid={!!fieldErr(error, "expectedClose")} /></F>
          <F label="Office"><Select value={f.office} onChange={(v) => set("office", v)} options={OFFICES} /></F>
          <div className="span2">{formErr(error)}</div>
          <div className="form-actions span2"><button type="button" className="btn secondary" onClick={() => setOpen(false)}>Cancel</button><button className="btn" type="submit" disabled={pending}>{pending ? <span className="spin" /> : "Create lead"}</button></div>
        </form>
      </Modal>
    </>
  );
}

export function LeadControls({ id, stage, expectedClose, probability, today, converted }: { id: string; stage: LeadStage; expectedClose: string; probability: number; today: string; converted?: string }) {
  const { run, pending, error } = useRun();
  const router = useRouter();
  const [prob, setProb] = useState(String(probability));
  return (
    <div className="stack">
      <F label="Stage"><Select value={stage} label="Lead stage" onChange={(v) => run(() => updateLead(id, { stage: v as LeadStage }), `Moved to ${LEAD_STAGE[v as LeadStage].label}`)} options={(Object.keys(LEAD_STAGE) as LeadStage[]).map((s) => ({ value: s, label: LEAD_STAGE[s].label }))} /></F>
      <F label="Expected close"><DatePicker value={expectedClose} today={today} label="Expected close" onChange={(v) => v && run(() => updateLead(id, { expectedClose: v }), "Close date updated")} /></F>
      <F label="Probability (%)" err={fieldErr(error, "probability")}>
        <div className="row" style={{ flexWrap: "nowrap" }}>
          <input className="input" inputMode="numeric" value={prob} aria-label="Probability percent" onChange={(e) => setProb(e.target.value.replace(/\D/g, ""))} />
          <button type="button" className="btn secondary" disabled={pending || Number(prob) === probability} onClick={() => run(() => updateLead(id, { probability: Number(prob) }), "Probability saved")}>Save</button>
        </div>
      </F>
      {formErr(error)}
      {stage === "won" && !converted && <button type="button" className="btn sky" disabled={pending} onClick={() => run(() => convertLead(id), "Converted to a project", (r) => { if ("projectId" in r && r.projectId) router.push(`/portal/projects/${r.projectId}`); })}><ArrowRightCircle /> Convert to project</button>}
    </div>
  );
}

// ───────────── clients ─────────────
export function NewClientButton() {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const { run, pending, error, clear } = useRun();
  const blank = { name: "", sector: "", country: "", contactName: "", contactTitle: "", contactEmail: "", summary: "" };
  const [f, setF] = useState(blank);
  const set = (k: string, v: string) => setF((s) => ({ ...s, [k]: v }));
  return (
    <>
      <button type="button" className="btn" onClick={() => { clear(); setOpen(true); }}><Plus /> <span>New client</span></button>
      <Modal open={open} onClose={() => setOpen(false)} wide title="New client" subtitle="Create an account and its primary contact.">
        <form noValidate className="form-grid" onSubmit={(e) => { e.preventDefault(); run(() => createClient(f), "Client created", (r) => { setOpen(false); setF(blank); if ("id" in r && r.id) router.push(`/portal/clients/${r.id}`); }); }}>
          <F label="Client name" req err={fieldErr(error, "name")} className="span2"><input className="input" value={f.name} onChange={(e) => set("name", e.target.value)} maxLength={120} /></F>
          <F label="Sector"><input className="input" value={f.sector} onChange={(e) => set("sector", e.target.value)} /></F>
          <F label="Country"><input className="input" value={f.country} onChange={(e) => set("country", e.target.value)} /></F>
          <F label="Primary contact" req err={fieldErr(error, "contactName")}><input className="input" value={f.contactName} onChange={(e) => set("contactName", e.target.value)} /></F>
          <F label="Contact title"><input className="input" value={f.contactTitle} onChange={(e) => set("contactTitle", e.target.value)} /></F>
          <F label="Contact email" req err={fieldErr(error, "contactEmail")} className="span2"><input className="input" type="email" value={f.contactEmail} onChange={(e) => set("contactEmail", e.target.value)} /></F>
          <F label="Summary" className="span2"><textarea className="textarea" value={f.summary} onChange={(e) => set("summary", e.target.value)} maxLength={400} /></F>
          <div className="span2">{formErr(error)}</div>
          <div className="form-actions span2"><button type="button" className="btn secondary" onClick={() => setOpen(false)}>Cancel</button><button className="btn" type="submit" disabled={pending}>{pending ? <span className="spin" /> : "Create client"}</button></div>
        </form>
      </Modal>
    </>
  );
}

// ───────────── people / HR ─────────────
const ROLE_OPTS = [
  { value: "design_engineer", label: "Design Engineer" }, { value: "senior_engineer", label: "Senior Engineer" }, { value: "technical_lead", label: "Technical Lead" },
  { value: "project_manager", label: "Project Manager" }, { value: "business_development", label: "Business Development" }, { value: "hr", label: "People & Culture" },
];
const DISCIPLINES = ["Mechanical", "Electrical", "Public Health & Fire", "ELV & Smart Systems", "Sustainability", "—"].map((o) => ({ value: o, label: o === "—" ? "Not applicable" : o }));
const DEPTS = ["Engineering", "Management", "Business Development", "People & Culture"].map((o) => ({ value: o, label: o }));

export function NewPersonButton({ today }: { today: string }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const { run, pending, error, clear } = useRun();
  const blank = { name: "", email: "", title: "", role: "design_engineer", discipline: "Mechanical", office: "Dubai", department: "Engineering", joined: "" };
  const [f, setF] = useState(blank);
  const set = (k: string, v: string) => setF((s) => ({ ...s, [k]: v }));
  return (
    <>
      <button type="button" className="btn" onClick={() => { clear(); setOpen(true); }}><Plus /> <span>Add employee</span></button>
      <Modal open={open} onClose={() => setOpen(false)} wide title="Add employee" subtitle="Creates the staff record. Platform access is granted separately by the Master Admin.">
        <form noValidate className="form-grid" onSubmit={(e) => { e.preventDefault(); run(() => createPerson({ ...f, role: f.role as Person["role"], discipline: f.discipline as Person["discipline"], office: f.office as Person["office"], department: f.department as Person["department"] }), "Employee added", (r) => { setOpen(false); setF(blank); if ("id" in r && r.id) router.push(`/portal/people/${r.id}`); }); }}>
          <F label="Full name" req err={fieldErr(error, "name")}><input className="input" value={f.name} onChange={(e) => set("name", e.target.value)} /></F>
          <F label="Work email" req err={fieldErr(error, "email")}><input className="input" type="email" value={f.email} onChange={(e) => set("email", e.target.value)} /></F>
          <F label="Job title" req err={fieldErr(error, "title")}><input className="input" value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="Design Engineer, HVAC" /></F>
          <F label="Joining date" req err={fieldErr(error, "joined")}><DatePicker value={f.joined} onChange={(v) => set("joined", v)} today={today} invalid={!!fieldErr(error, "joined")} /></F>
          <F label="Role"><Select value={f.role} onChange={(v) => set("role", v)} options={ROLE_OPTS} /></F>
          <F label="Department"><Select value={f.department} onChange={(v) => set("department", v)} options={DEPTS} /></F>
          <F label="Discipline"><Select value={f.discipline} onChange={(v) => set("discipline", v)} options={DISCIPLINES} /></F>
          <F label="Office"><Select value={f.office} onChange={(v) => set("office", v)} options={OFFICES} /></F>
          <div className="span2">{formErr(error)}</div>
          <div className="form-actions span2"><button type="button" className="btn secondary" onClick={() => setOpen(false)}>Cancel</button><button className="btn" type="submit" disabled={pending}>{pending ? <span className="spin" /> : "Add employee"}</button></div>
        </form>
      </Modal>
    </>
  );
}

export function PersonControls({ id, status, office, title }: { id: string; status: Person["status"]; office: string; title: string }) {
  const { run, pending, error } = useRun();
  const [t, setT] = useState(title);
  return (
    <div className="stack">
      <F label="Availability"><Select value={status} label="Availability" onChange={(v) => run(() => updatePerson(id, { status: v as Person["status"] }), "Availability updated")} options={[{ value: "active", label: "Active" }, { value: "on_leave", label: "On leave" }]} /></F>
      <F label="Office"><Select value={office} label="Office" onChange={(v) => run(() => updatePerson(id, { office: v as Person["office"] }), "Office updated")} options={OFFICES} /></F>
      <F label="Job title" err={fieldErr(error, "title")}>
        <div className="row" style={{ flexWrap: "nowrap" }}>
          <input className="input" value={t} onChange={(e) => setT(e.target.value)} aria-label="Job title" />
          <button type="button" className="btn secondary" disabled={pending || t === title} onClick={() => run(() => updatePerson(id, { title: t }), "Title saved")}>Save</button>
        </div>
      </F>
    </div>
  );
}

export function LeaveRequestButton({ today }: { today: string }) {
  const [open, setOpen] = useState(false);
  const { run, pending, error, clear } = useRun();
  const blank = { type: "Annual", from: "", to: "", reason: "" };
  const [f, setF] = useState(blank);
  const set = (k: string, v: string) => setF((s) => ({ ...s, [k]: v }));
  return (
    <>
      <button type="button" className="btn secondary" onClick={() => { clear(); setOpen(true); }}><Plus /> <span>Request leave</span></button>
      <Modal open={open} onClose={() => setOpen(false)} title="Request leave" subtitle="Goes to People & Culture for a decision.">
        <form noValidate className="form-grid" onSubmit={(e) => { e.preventDefault(); run(() => requestLeave({ ...f, type: f.type as Leave["type"] }), "Leave requested", () => { setOpen(false); setF(blank); }); }}>
          <F label="Type" className="span2"><Select value={f.type} onChange={(v) => set("type", v)} options={["Annual", "Sick", "Compassionate", "Unpaid"].map((o) => ({ value: o, label: o }))} /></F>
          <F label="From" req err={fieldErr(error, "from")}><DatePicker value={f.from} onChange={(v) => set("from", v)} today={today} invalid={!!fieldErr(error, "from")} /></F>
          <F label="To" req err={fieldErr(error, "to")}><DatePicker value={f.to} onChange={(v) => set("to", v)} today={today} min={f.from || undefined} invalid={!!fieldErr(error, "to")} /></F>
          <F label="Reason" className="span2"><textarea className="textarea" value={f.reason} onChange={(e) => set("reason", e.target.value)} maxLength={300} /></F>
          <div className="span2">{formErr(error)}</div>
          <div className="form-actions span2"><button type="button" className="btn secondary" onClick={() => setOpen(false)}>Cancel</button><button className="btn" type="submit" disabled={pending}>{pending ? <span className="spin" /> : "Send request"}</button></div>
        </form>
      </Modal>
    </>
  );
}

export function LeaveDecision({ id }: { id: string }) {
  const { run, pending } = useRun();
  return (
    <span className="row" style={{ gap: 6, flexWrap: "nowrap" }}>
      <button type="button" className="btn sm green" disabled={pending} onClick={() => run(() => decideLeave(id, "approved"), "Leave approved")}><Check /> Approve</button>
      <button type="button" className="btn sm danger" disabled={pending} onClick={() => run(() => decideLeave(id, "declined"), "Leave declined")}><X /> Decline</button>
    </span>
  );
}

export function EnrolButton({ people, courses, today }: { people: { id: string; name: string; sub?: string }[]; courses: string[]; today: string }) {
  const [open, setOpen] = useState(false);
  const { run, pending, error, clear } = useRun();
  const [f, setF] = useState({ personId: "", course: "", due: "" });
  return (
    <>
      <button type="button" className="btn" onClick={() => { clear(); setOpen(true); }}><Plus /> <span>Enrol in training</span></button>
      <Modal open={open} onClose={() => setOpen(false)} title="Enrol in training" subtitle="Assign a course to an employee with a due date.">
        <form noValidate className="stack" onSubmit={(e) => { e.preventDefault(); run(() => enrolTraining(f), "Enrolled", () => { setOpen(false); setF({ personId: "", course: "", due: "" }); }); }}>
          <F label="Employee" req err={fieldErr(error, "personId")}><Select value={f.personId} onChange={(v) => setF((s) => ({ ...s, personId: v }))} options={opts(people)} placeholder="Choose an employee" invalid={!!fieldErr(error, "personId")} /></F>
          <F label="Course" req err={fieldErr(error, "course")}><Select value={f.course} onChange={(v) => setF((s) => ({ ...s, course: v }))} options={courses.map((c) => ({ value: c, label: c }))} placeholder="Choose a course" invalid={!!fieldErr(error, "course")} /></F>
          <F label="Due date" req err={fieldErr(error, "due")}><DatePicker value={f.due} onChange={(v) => setF((s) => ({ ...s, due: v }))} today={today} min={today} invalid={!!fieldErr(error, "due")} /></F>
          {formErr(error)}
          <div className="form-actions"><button type="button" className="btn secondary" onClick={() => setOpen(false)}>Cancel</button><button className="btn" type="submit" disabled={pending}>{pending ? <span className="spin" /> : "Enrol"}</button></div>
        </form>
      </Modal>
    </>
  );
}

// ───────────── governance ─────────────
type Role4 = "design_engineer" | "senior_engineer" | "technical_lead" | "project_manager";
const TIERS: { role: Role4; label: string; locked?: boolean }[] = [
  { role: "design_engineer", label: "Design Engineer (maker)", locked: true }, { role: "senior_engineer", label: "Senior Engineer (check)", locked: true },
  { role: "technical_lead", label: "Technical Lead (sign-off)" }, { role: "project_manager", label: "Project Manager (release)", locked: true },
];

export function ConfigForm({ config }: { config: GovernanceConfig }) {
  const { run, pending, error } = useRun();
  const [esc, setEsc] = useState(String(config.escalationDays));
  const [rem, setRem] = useState(String(config.reminderLeadDays));
  const [th, setTh] = useState(String(config.lowConfidenceThreshold));
  const [chains, setChains] = useState<Record<string, Role4[]>>(Object.fromEntries(config.chains.map((c) => [c.band, [...c.tiers] as Role4[]])));
  const [ai, setAi] = useState(Object.fromEntries(Object.entries(config.aiBudgets).map(([k, v]) => [k, { tok: String(v.monthlyTokenCap), cost: String(v.costCapInr) }])));
  const toggleTL = (band: string) => setChains((c) => ({ ...c, [band]: c[band].includes("technical_lead") ? c[band].filter((r) => r !== "technical_lead") : [...c[band], "technical_lead"] }));
  return (
    <form noValidate className="stack" style={{ gap: 22 }} onSubmit={(e) => {
      e.preventDefault();
      run(() => updateConfig({ escalationDays: Number(esc), reminderLeadDays: Number(rem), lowConfidenceThreshold: Number(th), chainTiers: chains, aiBudgets: Object.fromEntries(Object.entries(ai).map(([k, v]) => [k, { monthlyTokenCap: Number(v.tok), costCapInr: Number(v.cost) }])) as GovernanceConfig["aiBudgets"] }), "Configuration saved");
    }}>
      <div>
        <h3 className="serif" style={{ fontSize: 18, color: "var(--ink)", marginBottom: 4 }}>Approval chains by project value</h3>
        <p className="muted" style={{ marginBottom: 12 }}>The maker, senior check and Project Manager release are mandatory. The Technical Lead sign-off can be switched per value band.</p>
        <div className="stack">
          {config.chains.map((c) => (
            <div key={c.band} className="card card-body" style={{ background: "#fafaf6" }}>
              <div className="row between"><b>{c.band}</b><span className="muted">{c.maxInr === null ? `≥ ₹${c.minInr / 1e7} Cr` : `₹${c.minInr / 1e7} Cr – ₹${c.maxInr / 1e7} Cr`}</span></div>
              <div className="row" style={{ marginTop: 10, gap: 8 }}>
                {TIERS.map((t, i) => {
                  const on = chains[c.band].includes(t.role);
                  return (
                    <button key={t.role} type="button" role="switch" aria-checked={on} aria-label={`${c.band}: ${t.label}`} disabled={t.locked} onClick={() => !t.locked && toggleTL(c.band)} className={`badge ${on ? "navy" : ""}`} style={{ height: 28, padding: "0 10px", border: `1px solid ${on ? "var(--brand)" : "var(--line-strong)"}`, cursor: t.locked ? "default" : "pointer", background: on ? undefined : "#fff" }}>
                      {i + 1}. {t.label}{t.locked ? "" : on ? " ✓" : " — off"}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="form-grid">
        <F label="Auto-escalate after (days overdue)" err={fieldErr(error, "escalationDays")}><input className="input" inputMode="numeric" value={esc} onChange={(e) => setEsc(e.target.value.replace(/\D/g, ""))} /></F>
        <F label="Remind reviewers (days before due)" err={fieldErr(error, "reminderLeadDays")}><input className="input" inputMode="numeric" value={rem} onChange={(e) => setRem(e.target.value.replace(/\D/g, ""))} /></F>
        <F label="Low-confidence threshold (0.30–0.99)" hint="Extracted actions below this need human verification." err={fieldErr(error, "lowConfidenceThreshold")}><input className="input" inputMode="decimal" value={th} onChange={(e) => setTh(e.target.value.replace(/[^\d.]/g, ""))} /></F>
      </div>
      <div>
        <h3 className="serif" style={{ fontSize: 18, color: "var(--ink)", marginBottom: 4 }}>AI budgets per department</h3>
        <p className="muted" style={{ marginBottom: 12 }}>The assistant stops answering for a department once either cap is reached for the month.</p>
        <div className="form-grid">
          {Object.keys(ai).map((d) => (
            <div key={d} className="card card-body" style={{ background: "#fafaf6", display: "grid", gap: 10 }}>
              <b>{d}</b>
              <F label="Monthly token cap"><input className="input" inputMode="numeric" aria-label={`${d} token cap`} value={ai[d].tok} onChange={(e) => setAi((s) => ({ ...s, [d]: { ...s[d], tok: e.target.value.replace(/\D/g, "") } }))} /></F>
              <F label="Monthly cost cap (₹)"><input className="input" inputMode="numeric" aria-label={`${d} cost cap`} value={ai[d].cost} onChange={(e) => setAi((s) => ({ ...s, [d]: { ...s[d], cost: e.target.value.replace(/\D/g, "") } }))} /></F>
            </div>
          ))}
        </div>
      </div>
      {formErr(error)}
      <div className="form-actions"><button type="submit" className="btn" disabled={pending}>{pending ? <span className="spin" /> : <><Save /> Save configuration</>}</button></div>
    </form>
  );
}

export function ResetButton() {
  const [open, setOpen] = useState(false);
  const { run, pending } = useRun();
  return (
    <>
      <button type="button" className="btn danger sm" onClick={() => setOpen(true)}><RotateCcw /> Reset demo data</button>
      <Modal open={open} onClose={() => setOpen(false)} title="Reset demo data?" subtitle="Removes everything created or changed in this session and restores the original sample data.">
        <div className="form-actions"><button type="button" className="btn secondary" onClick={() => setOpen(false)}>Keep my changes</button><button type="button" className="btn danger" disabled={pending} onClick={() => run(() => resetDemo(), "Demo data restored", () => setOpen(false))}>Reset everything</button></div>
      </Modal>
    </>
  );
}
