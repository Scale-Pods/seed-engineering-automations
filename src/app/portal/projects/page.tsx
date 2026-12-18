import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireRepo } from "@/components/shell/server";
import { AccessDenied, Badge, Card, Empty, PageHead, PageSkeleton, PersonLine, Progress, StageRuler } from "@/components/ui/bits";
import { FilterBar } from "@/components/ui/Filters";
import { Pager, one, paginate } from "@/components/ui/Pager";
import { nextMilestone, projectProgress } from "@/lib/data/metrics";
import { STAGE_LABEL } from "@/lib/data/seed";
import { fmtDate } from "@/lib/dates";
import { PROJECT_STATUS, inr } from "@/lib/format";
import { canSeeFees } from "@/lib/access";
import { STAGE_KEYS } from "@/lib/types";

export const metadata: Metadata = { title: "Projects" };

export default function Page(props: PageProps<"/portal/projects">) {
  return (
    <>
      <PageHead eyebrow="Project Control Tower" title="Projects" lede="Every project with its lifecycle stage, owners and next milestone." />
      <Suspense fallback={<PageSkeleton />}>
        <Content searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/portal/projects">["searchParams"] }) {
  const r = await requireRepo();
  if (!r.can("projects")) return <AccessDenied what="project records" />;
  const sp = await searchParams;
  const all = r.projects();
  const q = one(sp.q).toLowerCase();
  const rows = all.filter((p) =>
    (!q || `${p.name} ${p.id} ${r.clientName(p.clientId)}`.toLowerCase().includes(q)) &&
    (!one(sp.status) || p.status === one(sp.status)) && (!one(sp.stage) || p.stage === one(sp.stage)) && (!one(sp.office) || p.office === one(sp.office)) && (!one(sp.pm) || p.pmId === one(sp.pm)),
  );
  const pg = paginate(rows, Number(one(sp.page)));
  const pms = [...new Set(all.map((p) => p.pmId))].map((id) => ({ value: id, label: r.nameOf(id) }));
  const fees = canSeeFees(r.role);
  return (
    <Card flush>
      <FilterBar noun="projects" shown={rows.length} total={all.length} search={{ key: "q", placeholder: "Search by name, code or client" }} filters={[
        { key: "status", label: "Status", options: [{ value: "", label: "All statuses" }, ...Object.entries(PROJECT_STATUS).map(([v, s]) => ({ value: v, label: s.label }))] },
        { key: "stage", label: "Stage", options: [{ value: "", label: "All stages" }, ...STAGE_KEYS.map((k) => ({ value: k, label: STAGE_LABEL[k] }))] },
        { key: "office", label: "Office", options: [{ value: "", label: "All offices" }, ...["Dubai", "Mumbai", "Kochi", "Riyadh"].map((o) => ({ value: o, label: o }))] },
        ...(pms.length > 1 ? [{ key: "pm", label: "Project Manager", options: [{ value: "", label: "Anyone" }, ...pms] }] : []),
      ]} />
      {pg.rows.length === 0 ? <Empty title="No projects match">Try clearing a filter.</Empty> : (
        <div className="tablewrap">
          <table className="table stackable">
            <thead><tr><th>Project</th><th style={{ minWidth: 180 }}>Lifecycle</th><th>Status</th><th>Manager</th><th>Next milestone</th>{fees && <th className="num">Fee</th>}<th style={{ minWidth: 100 }}>Progress</th></tr></thead>
            <tbody>
              {pg.rows.map((p) => {
                const m = nextMilestone(p);
                return (
                  <tr key={p.id}>
                    <td className="primary" data-label="Project"><Link className="rowlink cell-main" href={`/portal/projects/${p.id}`}>{p.name}</Link><span className="cell-sub"><span className="mono">{p.id}</span> · {r.clientName(p.clientId)} · {p.office}</span></td>
                    <td data-label="Lifecycle"><div style={{ width: "100%", minWidth: 160 }}><StageRuler stages={p.stages} current={p.stage} /><span className="cell-sub" style={{ marginTop: 4 }}>{STAGE_LABEL[p.stage]}</span></div></td>
                    <td data-label="Status"><Badge tone={PROJECT_STATUS[p.status].tone} dot>{PROJECT_STATUS[p.status].label}</Badge></td>
                    <td data-label="Manager"><PersonLine id={p.pmId} name={r.nameOf(p.pmId)} /></td>
                    <td data-label="Next milestone">{m ? <><span style={{ fontWeight: 600 }}>{m.name}</span><span className="cell-sub">{fmtDate(m.date)}</span></> : "—"}</td>
                    {fees && <td className="num" data-label="Fee">{inr(p.feeInr)}</td>}
                    <td data-label="Progress"><div style={{ width: "100%", minWidth: 90 }}><Progress value={projectProgress(r, p)} /><span className="cell-sub">{projectProgress(r, p)}%</span></div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Pager path="/portal/projects" sp={sp} page={pg.page} pages={pg.pages} />
    </Card>
  );
}
