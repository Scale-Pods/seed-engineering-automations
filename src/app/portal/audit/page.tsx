import { ScrollText } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { requireRepo } from "@/components/shell/server";
import { AccessDenied, Card, Empty, PageHead, PageSkeleton, PersonLine } from "@/components/ui/bits";
import { FilterBar } from "@/components/ui/Filters";
import { Pager, one, paginate } from "@/components/ui/Pager";
import { ROLE_LABEL } from "@/lib/access";
import { fmtDateTime, inRange, resolveRange } from "@/lib/dates";

export const metadata: Metadata = { title: "Audit log" };

export default function Page(props: PageProps<"/portal/audit">) {
  return (
    <>
      <PageHead eyebrow="Security" title="Audit Log" lede="Who did what, and when. Role-based access with a complete trail." />
      <Suspense fallback={<PageSkeleton />}>
        <Content searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/portal/audit">["searchParams"] }) {
  const r = await requireRepo();
  if (!r.can("audit")) return <AccessDenied what="the audit log" />;
  const sp = await searchParams;
  const range = resolveRange(sp, r.today);
  const win = r.audit().filter((e) => inRange(e.at, range));
  const q = one(sp.q).toLowerCase();
  const rows = win.filter((e) => (!q || `${e.action} ${e.entityId} ${e.detail}`.toLowerCase().includes(q)) && (!one(sp.role) || e.role === one(sp.role)) && (!one(sp.entity) || e.entity === one(sp.entity)) && (!one(sp.actor) || e.actorId === one(sp.actor))).sort((a, b) => (a.at < b.at ? 1 : -1));
  const pg = paginate(rows, Number(one(sp.page)));
  const entities = [...new Set(r.audit().map((e) => e.entity))].sort();
  const actors = [...new Set(r.audit().map((e) => e.actorId))].map((id) => ({ value: id, label: r.nameOf(id) }));
  return (
    <Card flush>
      <FilterBar noun="events" shown={rows.length} total={win.length} search={{ key: "q", placeholder: "Search action, record or detail" }} filters={[
        { key: "role", label: "Role", options: [{ value: "", label: "All roles" }, ...Object.entries(ROLE_LABEL).map(([v, l]) => ({ value: v, label: l }))] },
        { key: "entity", label: "Record type", options: [{ value: "", label: "All records" }, ...entities.map((e) => ({ value: e, label: e }))] },
        { key: "actor", label: "Person", options: [{ value: "", label: "Anyone" }, ...actors] },
      ]} />
      {rows.length === 0 ? <Empty title="No events in this range" icon={<ScrollText />}>Widen the date range or clear a filter.</Empty> : (
        <>
          <div className="tablewrap"><table className="table stackable">
            <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Record</th><th>Detail</th></tr></thead>
            <tbody>{pg.rows.map((e) => (
              <tr key={e.id}>
                <td className="nowrap" data-label="When">{fmtDateTime(e.at)}</td>
                <td data-label="Who"><PersonLine id={e.actorId} name={r.nameOf(e.actorId)} sub={ROLE_LABEL[e.role]} /></td>
                <td data-label="Action"><span className="mono">{e.action}</span></td>
                <td data-label="Record">{e.entity} <span className="mono muted">{e.entityId}</span></td>
                <td data-label="Detail">{e.detail}</td>
              </tr>))}</tbody>
          </table></div>
          <Pager path="/portal/audit" sp={sp} page={pg.page} pages={pg.pages} />
        </>
      )}
    </Card>
  );
}
