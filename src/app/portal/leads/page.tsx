import { Columns3, List } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { NewLeadButton } from "@/components/forms/BizForms";
import { requireRepo } from "@/components/shell/server";
import { AccessDenied, Badge, Card, Empty, PageHead, PageSkeleton, PersonLine, TitleBlock } from "@/components/ui/bits";
import { FilterBar } from "@/components/ui/Filters";
import { Pager, one, paginate } from "@/components/ui/Pager";
import { can } from "@/lib/access";
import { leadMetrics } from "@/lib/data/metrics";
import { fmtDate, inRange, rangeLabel, resolveRange } from "@/lib/dates";
import { LEAD_STAGE, inr } from "@/lib/format";
import type { LeadStage } from "@/lib/types";

export const metadata: Metadata = { title: "Leads" };

export default function Page(props: PageProps<"/portal/leads">) {
  return (
    <>
      <PageHead eyebrow="Business" title="Leads & Pipeline" lede="Opportunities from first enquiry to won project." />
      <Suspense fallback={<PageSkeleton />}>
        <Content searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

const STAGES: LeadStage[] = ["new", "qualified", "proposal", "negotiation", "won", "lost"];

async function Content({ searchParams }: { searchParams: PageProps<"/portal/leads">["searchParams"] }) {
  const r = await requireRepo();
  if (!r.can("leads")) return <AccessDenied what="the sales pipeline" />;
  const sp = await searchParams;
  const range = resolveRange(sp, r.today);
  const m = leadMetrics(r, range);
  const all = r.leads();
  // in window: open ones, plus anything created or closed inside the range
  const win = all.filter((l) => (l.stage !== "won" && l.stage !== "lost") || inRange(l.created, range) || inRange(l.closedAt, range));
  const q = one(sp.q).toLowerCase();
  const rows = win.filter((l) =>
    (!q || `${l.title} ${l.company} ${l.id} ${l.contactName}`.toLowerCase().includes(q)) && (!one(sp.stage) || l.stage === one(sp.stage)) && (!one(sp.source) || l.source === one(sp.source)) &&
    (!one(sp.owner) || l.ownerId === one(sp.owner)) && (!one(sp.office) || l.office === one(sp.office)),
  ).sort((a, b) => (a.expectedClose < b.expectedClose ? -1 : 1));
  const view = one(sp.view) === "board" ? "board" : "list";
  const pg = paginate(rows, Number(one(sp.page)));
  const owners = [...new Set(all.map((l) => l.ownerId))].map((id) => ({ value: id, label: r.nameOf(id) }));
  const qs = (v: string) => { const p = new URLSearchParams(Object.entries(sp).flatMap(([k, val]) => (k === "view" || k === "page" || !one(val) ? [] : [[k, one(val)]]))); if (v === "board") p.set("view", "board"); const s = p.toString(); return s ? `/portal/leads?${s}` : "/portal/leads"; };

  return (
    <>
      <div className="toolbar" style={{ justifyContent: "space-between" }}>
        <div className="row" role="group" aria-label="View">
          <Link href={qs("list")} className={`btn sm ${view === "list" ? "" : "secondary"}`} aria-pressed={view === "list"}><List /> List</Link>
          <Link href={qs("board")} className={`btn sm ${view === "board" ? "" : "secondary"}`} aria-pressed={view === "board"}><Columns3 /> Pipeline</Link>
        </div>
        {can(r.role, "lead.create") && <NewLeadButton today={r.today} clients={r.clients().map((c) => ({ id: c.id, name: c.name }))} />}
      </div>
      <TitleBlock cells={[
        { k: "Open pipeline", v: inr(m.openValue), s: `${m.openCount} opportunities` },
        { k: "Weighted", v: inr(m.weighted), s: "Value × probability" },
        { k: "New in range", v: m.created, s: rangeLabel(range) },
        { k: "Won", v: m.won, s: inr(m.wonValue) },
        { k: "Win rate", v: <>{m.won + m.lost ? Math.round(m.winRate) : "—"}<small>%</small></>, s: `${m.lost} lost` },
      ]} />
      <Card flush>
        <FilterBar noun="leads" shown={rows.length} total={win.length} search={{ key: "q", placeholder: "Search title, company, contact" }} filters={[
          { key: "stage", label: "Stage", options: [{ value: "", label: "All stages" }, ...STAGES.map((s) => ({ value: s, label: LEAD_STAGE[s].label }))] },
          { key: "source", label: "Source", options: [{ value: "", label: "All sources" }, ...["Referral", "Architect partner", "Tender portal", "Repeat client", "Website enquiry"].map((s) => ({ value: s, label: s }))] },
          { key: "office", label: "Office", options: [{ value: "", label: "All offices" }, ...["Dubai", "Mumbai", "Kochi", "Riyadh"].map((s) => ({ value: s, label: s }))] },
          { key: "owner", label: "Owner", options: [{ value: "", label: "Anyone" }, ...owners] },
        ]} />
        {rows.length === 0 ? <Empty title="No leads match">Try a wider date range or clear a filter.</Empty> : view === "list" ? (
          <>
            <div className="tablewrap"><table className="table stackable">
              <thead><tr><th>Opportunity</th><th>Owner</th><th>Stage</th><th className="num">Value</th><th className="num">Prob.</th><th>Expected close</th></tr></thead>
              <tbody>{pg.rows.map((l) => (
                <tr key={l.id}>
                  <td className="primary" data-label="Opportunity"><Link href={`/portal/leads/${l.id}`} className="rowlink cell-main">{l.title}</Link><span className="cell-sub">{l.company} · <span className="mono">{l.id}</span> · {l.office}</span></td>
                  <td data-label="Owner"><PersonLine id={l.ownerId} name={r.nameOf(l.ownerId)} /></td>
                  <td data-label="Stage"><Badge tone={LEAD_STAGE[l.stage].tone}>{LEAD_STAGE[l.stage].label}</Badge></td>
                  <td className="num" data-label="Value">{inr(l.valueInr)}</td><td className="num" data-label="Probability">{l.probability}%</td>
                  <td data-label="Expected close" className="nowrap">{fmtDate(l.stage === "won" || l.stage === "lost" ? l.closedAt : l.expectedClose)}</td>
                </tr>))}</tbody>
            </table></div>
            <Pager path="/portal/leads" sp={sp} page={pg.page} pages={pg.pages} />
          </>
        ) : (
          <div className="card-body"><div className="kanban">
            {STAGES.map((s) => {
              const col = rows.filter((l) => l.stage === s);
              return (
                <section key={s} className="kcol" aria-label={LEAD_STAGE[s].label}>
                  <h3>{LEAD_STAGE[s].label}<span>{col.length} · {inr(col.reduce((a, l) => a + l.valueInr, 0))}</span></h3>
                  {col.map((l) => (
                    <article key={l.id} className="kcard">
                      <Link href={`/portal/leads/${l.id}`} className="t rowlink">{l.title}</Link>
                      <div className="muted" style={{ fontSize: 12 }}>{l.company}</div>
                      <div className="row between"><b>{inr(l.valueInr)}</b><span className="muted" style={{ fontSize: 12 }}>{fmtDate(l.expectedClose, false)}</span></div>
                    </article>
                  ))}
                </section>
              );
            })}
          </div></div>
        )}
      </Card>
    </>
  );
}
