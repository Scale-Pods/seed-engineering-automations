import type { Metadata } from "next";
import { Suspense } from "react";
import { requireRepo } from "@/components/shell/server";
import { BarChart, Donut, HBars, LineChart, PALETTE } from "@/components/charts";
import { AccessDenied, Card, PageHead, PageSkeleton, TitleBlock } from "@/components/ui/bits";
import { approvalSeries, cycleSeries, delivery, leadMetrics, leadSeries, taskSeries, workforce } from "@/lib/data/metrics";
import { rangeLabel, resolveRange } from "@/lib/dates";
import { LEAD_STAGE, inr, pct } from "@/lib/format";
import { STAGE_LABEL } from "@/lib/data/seed";
import { STAGE_KEYS } from "@/lib/types";

export const metadata: Metadata = { title: "Analytics" };

export default function Page(props: PageProps<"/portal/analytics">) {
  return (
    <>
      <PageHead eyebrow="Management visibility" title="Analytics" lede="Delivery, approvals, pipeline and capacity for the period selected above." />
      <Suspense fallback={<PageSkeleton />}>
        <Content searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/portal/analytics">["searchParams"] }) {
  const r = await requireRepo();
  if (!r.can("analytics")) return <AccessDenied what="analytics" />;
  const sp = await searchParams;
  const range = resolveRange(sp, r.today);
  const eng = r.can("tasks");
  const biz = r.can("leads");
  const ppl = r.role === "hr" || r.role === "master" || r.role === "management";
  const d = delivery(r, range);
  const ts = taskSeries(r, range);
  const as = approvalSeries(r, range);
  const cs = cycleSeries(r, range);
  const lm = leadMetrics(r, range);
  const ls = leadSeries(r, range);
  const projects = r.projects();
  const byStage = STAGE_KEYS.map((k, i) => ({ label: STAGE_LABEL[k], value: projects.filter((p) => p.stage === k && p.status !== "completed").length, color: PALETTE[i % PALETTE.length] }));
  const leads = r.leads();
  const funnel = (["new", "qualified", "proposal", "negotiation", "won"] as const).map((s) => ({ label: LEAD_STAGE[s].label, value: leads.filter((l) => l.stage === s).reduce((a, l) => a + l.valueInr, 0), sub: `${leads.filter((l) => l.stage === s).length}` }));
  const wf = workforce(r).sort((a, b) => b.w.utilisation - a.w.utilisation).slice(0, 10);
  const people = r.people();
  const byOffice = ["Dubai", "Mumbai", "Kochi", "Riyadh"].map((o, i) => ({ label: o, value: people.filter((p) => p.office === o).length, color: PALETTE[i] }));

  return (
    <>
      <p className="muted" style={{ margin: 0 }}>{rangeLabel(range)}</p>
      {eng && (
        <>
          <TitleBlock cells={[
            { k: "Tasks closed", v: d.closed, s: `${d.created} created` },
            { k: "On time", v: <>{d.closed ? Math.round(d.onTimePct) : "—"}<small>%</small></>, s: "Closed by due date" },
            { k: "Overdue now", v: d.overdue, s: `${d.openTasks} open`, tone: d.overdue ? "bad" : "good" },
            { k: "Approvals released", v: d.released, s: `${d.cycleDays ? d.cycleDays.toFixed(1) : "—"} days avg cycle` },
            { k: "Returned for revision", v: <>{d.submitted ? Math.round(d.revisionPct) : "—"}<small>%</small></>, s: `${d.submitted} submitted` },
          ]} />
          <div className="grid g2">
            <Card title="Task flow" sub="Created vs completed"><BarChart ariaLabel="Tasks created and completed" labels={ts.labels} series={[{ name: "Created", values: ts.created, color: PALETTE[1] }, { name: "Completed", values: ts.completed, color: PALETTE[0] }]} /></Card>
            <Card title="Approvals" sub="Released vs returned with comments"><BarChart ariaLabel="Approvals released and returned" labels={as.labels} series={[{ name: "Released", values: as.released, color: PALETTE[4] }, { name: "Returned", values: as.returned, color: PALETTE[3] }]} /></Card>
            <Card title="Approval cycle time" sub="Average days from submission to release"><LineChart ariaLabel="Approval cycle time in days" labels={cs.labels} unit="d" area series={[{ name: "Days", values: cs.values }]} /></Card>
            <Card title="Projects by stage" sub="Active projects in your scope"><Donut center={byStage.reduce((a, s) => a + s.value, 0)} sub="active" slices={byStage} /></Card>
          </div>
        </>
      )}
      {biz && (
        <>
          <TitleBlock cells={[
            { k: "Open pipeline", v: inr(lm.openValue), s: `${lm.openCount} open` },
            { k: "Weighted", v: inr(lm.weighted), s: "Value × probability" },
            { k: "Won in range", v: lm.won, s: inr(lm.wonValue) },
            { k: "Win rate", v: <>{lm.won + lm.lost ? Math.round(lm.winRate) : "—"}<small>%</small></>, s: `${lm.lost} lost` },
          ]} />
          <div className="grid g2">
            <Card title="Pipeline by stage" sub="Total value"><HBars rows={funnel} fmt={(n) => inr(n)} /></Card>
            <Card title="Leads in and won" sub={rangeLabel(range)}><BarChart ariaLabel="Leads created and won" labels={ls.labels} series={[{ name: "Created", values: ls.created, color: PALETTE[1] }, { name: "Won", values: ls.won, color: PALETTE[4] }]} /></Card>
          </div>
        </>
      )}
      {ppl && (
        <div className="grid g2">
          <Card title="Headcount by office"><Donut center={people.length} sub="people" slices={byOffice} /></Card>
          <Card title="Engineering workload" sub="Share of the 120-hour planning window"><HBars rows={wf.map(({ p, w }) => ({ label: p.name, value: w.utilisation, sub: `${w.openTasks} open`, color: w.utilisation > 100 ? "var(--red)" : undefined }))} fmt={(n) => pct(n)} /></Card>
        </div>
      )}
    </>
  );
}
