import type { Metadata } from "next";
import { Suspense } from "react";
import { BarChart, HBars, PALETTE } from "@/components/charts";
import { requireRepo } from "@/components/shell/server";
import { AccessDenied, Badge, Card, PageHead, PageSkeleton, Progress, TitleBlock } from "@/components/ui/bits";
import { aiSeries } from "@/lib/data/metrics";
import { COST_PER_M_IN_INR, COST_PER_M_OUT_INR } from "@/lib/data/seed";
import { inRange, rangeLabel, resolveRange } from "@/lib/dates";
import { compactNum, inr, num } from "@/lib/format";
import type { Department } from "@/lib/types";

export const metadata: Metadata = { title: "AI usage" };

export default function Page(props: PageProps<"/portal/ai-usage">) {
  return (
    <>
      <PageHead eyebrow="Module 5 of 5" title="Assistant Usage & Budgets" lede="Metered per department, so spend is predictable and every query is attributable." />
      <Suspense fallback={<PageSkeleton />}>
        <Content searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

const cost = (i: number, o: number) => (i / 1e6) * COST_PER_M_IN_INR + (o / 1e6) * COST_PER_M_OUT_INR;

async function Content({ searchParams }: { searchParams: PageProps<"/portal/ai-usage">["searchParams"] }) {
  const r = await requireRepo();
  if (!r.can("aiusage")) return <AccessDenied what="assistant usage" />;
  const sp = await searchParams;
  const range = resolveRange(sp, r.today);
  const all = r.aiUsage();
  const month = r.today.slice(0, 7);
  const inMonth = all.filter((u) => u.date.startsWith(month));
  const inWin = all.filter((u) => inRange(u.date, range));
  const depts = Object.keys(r.db.config.aiBudgets) as Department[];
  const series = aiSeries(r, range);
  const winCost = inWin.reduce((a, u) => a + cost(u.tokensIn, u.tokensOut), 0);
  const winTok = inWin.reduce((a, u) => a + u.tokensIn + u.tokensOut, 0);
  const winQ = inWin.reduce((a, u) => a + u.queries, 0);
  const people = Object.values(Object.groupBy(inWin, (u) => u.personId)).map((rows) => ({ id: rows![0].personId, q: rows!.reduce((a, u) => a + u.queries, 0), t: rows!.reduce((a, u) => a + u.tokensIn + u.tokensOut, 0) })).sort((a, b) => b.q - a.q).slice(0, 8);

  return (
    <>
      <TitleBlock cells={[
        { k: "Queries", v: num(winQ), s: rangeLabel(range) },
        { k: "Tokens", v: compactNum(winTok), s: "In + out" },
        { k: "Spend", v: inr(winCost), s: "Estimated, INR" },
        { k: "Per query", v: winQ ? inr(winCost / winQ, false) : "—", s: "Average" },
      ]} />
      <Card title="Monthly budgets" sub="Current calendar month. Requests are refused when a department reaches its cap.">
        <div className="grid g2">
          {depts.map((d) => {
            const b = r.db.config.aiBudgets[d];
            const rows = inMonth.filter((u) => u.department === d);
            const tok = rows.reduce((a, u) => a + u.tokensIn + u.tokensOut, 0);
            const c = rows.reduce((a, u) => a + cost(u.tokensIn, u.tokensOut), 0);
            const used = Math.max(tok / b.monthlyTokenCap, c / b.costCapInr) * 100;
            return (
              <div key={d} data-testid={`budget-${d}`}>
                <div className="row between"><b>{d}</b><Badge tone={used >= 100 ? "red" : used >= 80 ? "amber" : "green"}>{Math.round(used)}% used</Badge></div>
                <Progress value={Math.min(100, used)} tone={used >= 100 ? "red" : used >= 80 ? "amber" : "green"} />
                <div className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>{compactNum(tok)} of {compactNum(b.monthlyTokenCap)} tokens · {inr(c)} of {inr(b.costCapInr)}</div>
              </div>
            );
          })}
        </div>
      </Card>
      <div className="grid g2">
        <Card title="Usage over time" sub="Thousand tokens"><BarChart ariaLabel="Assistant tokens over time" labels={series.labels} unit="K" series={[{ name: "Tokens (K)", values: series.tokensK, color: PALETTE[0] }]} /></Card>
        <Card title="Most active" sub="Queries in range"><HBars rows={people.map((p) => ({ label: r.nameOf(p.id), value: p.q, sub: `${compactNum(p.t)} tokens` }))} fmt={(n) => String(n)} /></Card>
      </div>
    </>
  );
}
