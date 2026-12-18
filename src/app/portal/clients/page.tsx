import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { NewClientButton } from "@/components/forms/BizForms";
import { requireRepo } from "@/components/shell/server";
import { AccessDenied, Badge, Card, Empty, PageHead, PageSkeleton, PersonLine } from "@/components/ui/bits";
import { FilterBar } from "@/components/ui/Filters";
import { Pager, one, paginate } from "@/components/ui/Pager";
import { can } from "@/lib/access";
import { fmtDate } from "@/lib/dates";
import { HEALTH } from "@/lib/format";

export const metadata: Metadata = { title: "Clients" };

export default function Page(props: PageProps<"/portal/clients">) {
  return (
    <>
      <PageHead eyebrow="Business" title="Clients" lede="Accounts, contacts, live projects and the commitments agreed with each client." />
      <Suspense fallback={<PageSkeleton />}>
        <Content searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/portal/clients">["searchParams"] }) {
  const r = await requireRepo();
  if (!r.can("clients")) return <AccessDenied what="client records" />;
  const sp = await searchParams;
  const all = r.clients();
  const q = one(sp.q).toLowerCase();
  const rows = all.filter((c) => (!q || `${c.name} ${c.sector} ${c.country}`.toLowerCase().includes(q)) && (!one(sp.health) || c.health === one(sp.health)) && (!one(sp.sector) || c.sector === one(sp.sector)) && (!one(sp.country) || c.country === one(sp.country)));
  const pg = paginate(rows, Number(one(sp.page)));
  const sectors = [...new Set(all.map((c) => c.sector))].sort();
  const countries = [...new Set(all.map((c) => c.country))].sort();
  return (
    <>
      {can(r.role, "client.create") && <div className="toolbar" style={{ justifyContent: "flex-end" }}><NewClientButton /></div>}
      <Card flush>
        <FilterBar noun="clients" shown={rows.length} total={all.length} search={{ key: "q", placeholder: "Search clients, sectors, countries" }} filters={[
          { key: "health", label: "Account health", options: [{ value: "", label: "Any" }, ...Object.entries(HEALTH).map(([v, s]) => ({ value: v, label: s.label }))] },
          { key: "sector", label: "Sector", options: [{ value: "", label: "All sectors" }, ...sectors.map((s) => ({ value: s, label: s }))] },
          { key: "country", label: "Country", options: [{ value: "", label: "All countries" }, ...countries.map((s) => ({ value: s, label: s }))] },
        ]} />
        {rows.length === 0 ? <Empty title="No clients match">Clear a filter to see more.</Empty> : (
          <>
            <div className="tablewrap"><table className="table stackable">
              <thead><tr><th>Client</th><th>Account owner</th><th>Health</th><th className="num">Projects</th><th>Client since</th></tr></thead>
              <tbody>{pg.rows.map((c) => {
                const ps = r.clientProjects(c.id);
                return (
                  <tr key={c.id}>
                    <td className="primary" data-label="Client"><Link href={`/portal/clients/${c.id}`} className="rowlink cell-main">{c.name}</Link><span className="cell-sub">{c.sector} · {c.country}</span></td>
                    <td data-label="Owner"><PersonLine id={c.accountOwnerId} name={r.nameOf(c.accountOwnerId)} /></td>
                    <td data-label="Health"><Badge tone={HEALTH[c.health].tone} dot>{HEALTH[c.health].label}</Badge></td>
                    <td className="num" data-label="Projects">{ps.length}</td><td data-label="Since">{fmtDate(c.since)}</td>
                  </tr>
                );
              })}</tbody>
            </table></div>
            <Pager path="/portal/clients" sp={sp} page={pg.page} pages={pg.pages} />
          </>
        )}
      </Card>
    </>
  );
}
