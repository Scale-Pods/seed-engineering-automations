import type { Metadata } from "next";
import { Suspense } from "react";
import { ConfigForm } from "@/components/forms/BizForms";
import { requireRepo } from "@/components/shell/server";
import { AccessDenied, Badge, Card, PageHead, PageSkeleton } from "@/components/ui/bits";
import { can } from "@/lib/access";
import { STAGE_BLURB, STAGE_LABEL } from "@/lib/data/seed";
import { inr } from "@/lib/format";
import { STAGE_KEYS } from "@/lib/types";

export const metadata: Metadata = { title: "Workflows & governance" };

export default function Page() {
  return (
    <>
      <PageHead eyebrow="Module 3 & 4" title="Workflows & Governance" lede="The six-stage engineering lifecycle and the approval chain applied to each project value band." />
      <Suspense fallback={<PageSkeleton />}>
        <Content />
      </Suspense>
    </>
  );
}

const TIER = { design_engineer: "Design Engineer", senior_engineer: "Senior Engineer", technical_lead: "Technical Lead", project_manager: "Project Manager" } as const;

async function Content() {
  const r = await requireRepo();
  if (!r.can("workflows")) return <AccessDenied what="workflow settings" />;
  const cfg = r.db.config;
  const editable = can(r.role, "config.edit");
  return (
    <>
      <Card title="Engineering lifecycle" sub="Each stage carries deliverables, a responsible engineer, reviewers, due dates and completion criteria.">
        <ol className="stages-list" style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 10 }}>
          {STAGE_KEYS.map((k, i) => (
            <li key={k} className="row" style={{ alignItems: "flex-start", gap: 12 }}>
              <span className="mono" style={{ color: "var(--brand)", fontWeight: 700 }}>{String(i + 1).padStart(2, "0")}</span>
              <div><b>{STAGE_LABEL[k]}</b><div className="muted" style={{ fontSize: 13 }}>{STAGE_BLURB[k]}</div></div>
            </li>
          ))}
        </ol>
      </Card>
      <Card title="Approval chains by project value" sub="Configurable by technical hierarchy, project value and discipline." flush>
        <div className="tablewrap"><table className="table stackable">
          <thead><tr><th>Band</th><th>Project value</th><th>Chain</th></tr></thead>
          <tbody>{cfg.chains.map((c) => (
            <tr key={c.band}>
              <td className="primary" data-label="Band"><b>{c.band}</b></td>
              <td data-label="Value">{inr(c.minInr)} – {c.maxInr == null ? "no limit" : inr(c.maxInr)}</td>
              <td data-label="Chain"><span className="row" style={{ flexWrap: "wrap", gap: 6 }}>{c.tiers.map((t, i) => <span key={t} className="row" style={{ gap: 6 }}>{i > 0 && <span className="muted">→</span>}<Badge tone="navy">{TIER[t]}</Badge></span>)}</span></td>
            </tr>))}</tbody>
        </table></div>
      </Card>
      {editable ? (
        <Card title="Rules" sub="Changes apply to new submissions and are written to the audit log."><ConfigForm config={cfg} /></Card>
      ) : (
        <Card title="Rules" sub="Read only">
          <dl className="kv">
            <dt>Escalate after</dt><dd>{cfg.escalationDays} days overdue</dd>
            <dt>Reminder lead time</dt><dd>{cfg.reminderLeadDays} days before due</dd>
            <dt>Low-confidence threshold</dt><dd>{Math.round(cfg.lowConfidenceThreshold * 100)}%</dd>
          </dl>
        </Card>
      )}
    </>
  );
}
