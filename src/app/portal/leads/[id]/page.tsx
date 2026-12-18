import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LeadControls, NoteForm } from "@/components/forms/BizForms";
import { requireRepo } from "@/components/shell/server";
import { AccessDenied, Badge, Card, Empty, PageSkeleton, PersonLine } from "@/components/ui/bits";
import { can } from "@/lib/access";
import { fmtDate } from "@/lib/dates";
import { LEAD_STAGE, inr } from "@/lib/format";

export const metadata: Metadata = { title: "Lead" };

export default function Page(props: PageProps<"/portal/leads/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content params={props.params} />
    </Suspense>
  );
}

async function Content({ params }: { params: PageProps<"/portal/leads/[id]">["params"] }) {
  const { id } = await params;
  const r = await requireRepo();
  const l = r.lead(id);
  if (!l) return <AccessDenied what="this lead" />;
  const notes = r.notes("lead", id);
  const client = l.clientId ? r.client(l.clientId) : undefined;
  const proj = l.convertedProjectId ? r.project(l.convertedProjectId) : undefined;
  const canEdit = can(r.role, "lead.update");

  return (
    <>
      <header className="page-head">
        <div>
          <div className="eyebrow"><Link href="/portal/leads">Leads</Link> · <span className="mono">{l.id}</span></div>
          <h1>{l.title}</h1>
          <p className="lede">{client ? <Link href={`/portal/clients/${client.id}`} style={{ color: "var(--brand)", fontWeight: 600 }}>{l.company}</Link> : l.company} · {l.sector} · {l.office}</p>
        </div>
        <div className="toolbar"><Badge tone={LEAD_STAGE[l.stage].tone} dot>{LEAD_STAGE[l.stage].label}</Badge><b className="serif" style={{ fontSize: 26, color: "var(--ink)" }}>{inr(l.valueInr)}</b></div>
      </header>
      <div className="grid g-main">
        <div className="stack">
          <Card title="Opportunity">
            <dl className="kv">
              <dt>Owner</dt><dd><PersonLine id={l.ownerId} name={r.nameOf(l.ownerId)} /></dd>
              <dt>Source</dt><dd>{l.source}</dd>
              <dt>Created</dt><dd>{fmtDate(l.created)}</dd>
              <dt>{l.closedAt ? "Closed" : "Expected close"}</dt><dd>{fmtDate(l.closedAt ?? l.expectedClose)}</dd>
              <dt>Probability</dt><dd>{l.probability}% · weighted {inr((l.valueInr * l.probability) / 100)}</dd>
              <dt>Contact</dt><dd>{l.contactName} · <a href={`mailto:${l.contactEmail}`} style={{ color: "var(--brand)" }}>{l.contactEmail}</a></dd>
              {l.convertedProjectId && <><dt>Project</dt><dd>{proj ? <Link href={`/portal/projects/${proj.id}`} className="cite">{proj.id}</Link> : <span className="cite">{l.convertedProjectId}</span>}</dd></>}
            </dl>
          </Card>
          <Card title="Notes" flush>
            {notes.length === 0 ? <Empty title="No notes yet" /> : <ul className="list">{notes.map((n) => <li key={n.id}><div><div style={{ fontWeight: 500 }}>{n.text}</div><div className="m">{r.nameOf(n.authorId)} · {fmtDate(n.at)}</div></div></li>)}</ul>}
          </Card>
          {canEdit && <Card title="Add note"><NoteForm entity="lead" id={id} /></Card>}
        </div>
        <div className="stack">
          {canEdit ? <Card title="Manage"><LeadControls id={l.id} stage={l.stage} expectedClose={l.expectedClose} probability={l.probability} today={r.today} converted={l.convertedProjectId} /></Card> : <Card><div className="notice">Your role can view this lead but not change it.</div></Card>}
        </div>
      </div>
    </>
  );
}
