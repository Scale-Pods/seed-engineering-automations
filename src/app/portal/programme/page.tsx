import { KeyRound, Lock, PlugZap, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { ResetButton } from "@/components/forms/BizForms";
import { requireRepo } from "@/components/shell/server";
import { AccessDenied, Badge, Card, PageHead, PageSkeleton } from "@/components/ui/bits";
import { can } from "@/lib/access";

export const metadata: Metadata = { title: "Programme" };

export default function Page() {
  return (
    <>
      <PageHead eyebrow="Proposal" title="Programme & Rollout" lede="How the platform is delivered, what it costs, and how it is secured." />
      <Suspense fallback={<PageSkeleton />}>
        <Content />
      </Suspense>
    </>
  );
}

const PHASES = [
  { n: "01", name: "Discovery", wk: "Weeks 1–2", pts: ["Workshops with project, technical and business teams", "Map current email, task and approval practice", "Agree roles, governance bands and data sources"] },
  { n: "02", name: "Pilot Build", wk: "Weeks 3–5", pts: ["Control Tower and workflow engine on two live projects", "Email intelligence on authorised project inboxes", "Maker-checker chains configured per value band"] },
  { n: "03", name: "Validation", wk: "Weeks 6–8", pts: ["Run beside current practice and compare", "Tune extraction confidence and escalation rules", "Sign-off from engineering leadership"] },
  { n: "04", name: "Rollout", wk: "Weeks 9–12+", pts: ["Onboard remaining projects and offices", "Engineering assistant with department budgets", "Handover, training and support cadence"] },
];

async function Content() {
  const r = await requireRepo();
  if (!r.can("programme")) return <AccessDenied what="the programme overview" />;
  return (
    <>
      <div className="grid g4">
        {PHASES.map((p) => (
          <Card key={p.n} title={`${p.n} · ${p.name}`} sub={p.wk}>
            <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6, fontSize: 13.5 }}>{p.pts.map((x) => <li key={x}>{x}</li>)}</ul>
          </Card>
        ))}
      </div>
      <div className="grid g2">
        <Card title="Commercials" sub="Indicative, from the proposal">
          <dl className="kv">
            <dt>Platform fee</dt><dd>₹8,000 – ₹28,000 per month, by number of active projects and users</dd>
            <dt>Payment</dt><dd>Four milestones aligned to the four phases</dd>
            <dt>Recurring</dt><dd>Hosting, model usage (metered per department) and support</dd>
          </dl>
        </Card>
        <Card title="Security & governance">
          <ul className="list" style={{ border: 0 }}>
            {[[ShieldCheck, "Role-based access", "Every list, record and assistant answer is limited to what the role may see."], [Lock, "Encryption and audit logs", "Data encrypted in transit and at rest; every action is traceable."], [PlugZap, "API integration", "Connects to mail, calendar and document stores through scoped credentials."], [KeyRound, "Configurable AI budgets", "Token and spend caps per department, with usage reporting."]].map(([I, t, s]) => {
              const Ic = I as typeof ShieldCheck;
              return <li key={t as string}><Ic size={18} color="var(--sky-deep)" /><div><div className="t">{t as string}</div><div className="m">{s as string}</div></div></li>;
            })}
          </ul>
        </Card>
      </div>
      <Card title="Next step"><p style={{ margin: 0 }}>A discovery session and live demonstration with the engineering leadership team. <Badge tone="sky">Proposed by ScalePods</Badge></p></Card>
      {can(r.role, "demo.reset") && <Card title="Demo data" sub="Discards every change made in this demo and restores the starting data."><ResetButton /></Card>}
    </>
  );
}
