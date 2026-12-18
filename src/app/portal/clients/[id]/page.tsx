import { Mail } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { NoteForm } from "@/components/forms/BizForms";
import { requireRepo } from "@/components/shell/server";
import { AccessDenied, Badge, Card, Empty, PageSkeleton, PersonLine, StageRuler } from "@/components/ui/bits";
import { can, canSeeFees } from "@/lib/access";
import { STAGE_LABEL } from "@/lib/data/seed";
import { fmtDate } from "@/lib/dates";
import { ACTION_STATUS, HEALTH, LEAD_STAGE, PROJECT_STATUS, inr } from "@/lib/format";

export const metadata: Metadata = { title: "Client" };

export default function Page(props: PageProps<"/portal/clients/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content params={props.params} />
    </Suspense>
  );
}

async function Content({ params }: { params: PageProps<"/portal/clients/[id]">["params"] }) {
  const { id } = await params;
  const r = await requireRepo();
  const c = r.client(id);
  if (!c) return <AccessDenied what="this client" />;
  const projects = r.clientProjects(id);
  const linkable = r.role !== "business_development"; // BD sees a summary only
  const leads = r.leads().filter((l) => l.clientId === id || l.company === c.name);
  const commitments = r.actions().filter((a) => a.status !== "rejected" && r.db.projects.find((p) => p.id === a.projectId)?.clientId === id);
  const notes = r.notes("client", id);

  return (
    <>
      <header className="page-head">
        <div>
          <div className="eyebrow"><Link href="/portal/clients">Clients</Link></div>
          <h1>{c.name}</h1>
          <p className="lede">{c.sector} · {c.country} · client since {fmtDate(c.since)}</p>
        </div>
        <div className="toolbar"><Badge tone={HEALTH[c.health].tone} dot>{HEALTH[c.health].label} account</Badge></div>
      </header>
      <div className="grid g-main">
        <div className="stack">
          <Card title="Summary"><p>{c.summary}</p><div style={{ marginTop: 12 }}><span className="muted" style={{ fontSize: 12.5 }}>Account owner</span><div style={{ marginTop: 4 }}><PersonLine id={c.accountOwnerId} name={r.nameOf(c.accountOwnerId)} /></div></div></Card>
          <Card title="Projects" sub={`${projects.length} with SEED`} flush>
            {projects.length === 0 ? <Empty title="No projects yet" /> : (
              <ul className="list">{projects.map((p) => (
                <li key={p.id}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {linkable ? <Link href={`/portal/projects/${p.id}`} className="t rowlink" style={{ display: "block" }}>{p.name}</Link> : <div className="t">{p.name}</div>}
                    <div className="m"><span className="mono">{p.id}</span> · {STAGE_LABEL[p.stage]}{canSeeFees(r.role) ? ` · ${inr(p.feeInr)}` : ""}</div>
                    <div style={{ maxWidth: 220, marginTop: 6 }}><StageRuler stages={p.stages} current={p.stage} /></div>
                  </div>
                  <Badge tone={PROJECT_STATUS[p.status].tone} dot>{PROJECT_STATUS[p.status].label}</Badge>
                </li>))}</ul>
            )}
          </Card>
          {r.can("emails") && (
            <Card title="Commitments from email" sub="Actions extracted from this client’s threads" flush>
              {commitments.length === 0 ? <Empty title="None recorded" icon={<Mail />} /> : (
                <ul className="list">{commitments.map((a) => <li key={a.id}><div><Link href={`/portal/emails/${a.threadId}`} className="t rowlink" style={{ display: "block" }}>{a.text}</Link><div className="m">{r.nameOf(a.proposedOwnerId)} · due {fmtDate(a.dueDate, false)}</div></div><Badge tone={ACTION_STATUS[a.status].tone}>{ACTION_STATUS[a.status].label}</Badge></li>)}</ul>
              )}
            </Card>
          )}
          {leads.length > 0 && (
            <Card title="Opportunities" flush>
              <ul className="list">{leads.map((l) => <li key={l.id}><div><Link href={`/portal/leads/${l.id}`} className="t rowlink" style={{ display: "block" }}>{l.title}</Link><div className="m">{fmtDate(l.expectedClose)} · {l.probability}%</div></div><span className="row"><b>{inr(l.valueInr)}</b><Badge tone={LEAD_STAGE[l.stage].tone}>{LEAD_STAGE[l.stage].label}</Badge></span></li>)}</ul>
            </Card>
          )}
        </div>
        <div className="stack">
          <Card title="Contacts" flush>
            <ul className="list">{c.contacts.map((p) => <li key={p.email}><div><div className="t">{p.name}</div><div className="m">{p.title}</div><a href={`mailto:${p.email}`} style={{ color: "var(--brand)", fontSize: 12.5 }}>{p.email}</a></div></li>)}</ul>
          </Card>
          <Card title="Notes" flush>
            {notes.length === 0 ? <Empty title="No notes yet" /> : <ul className="list">{notes.map((n) => <li key={n.id}><div><div style={{ fontWeight: 500 }}>{n.text}</div><div className="m">{r.nameOf(n.authorId)} · {fmtDate(n.at)}</div></div></li>)}</ul>}
          </Card>
          {can(r.role, "client.note") && <Card title="Add note"><NoteForm entity="client" id={id} /></Card>}
        </div>
      </div>
    </>
  );
}
