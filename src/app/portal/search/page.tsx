import { Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireRepo } from "@/components/shell/server";
import { Card, Empty, PageHead, PageSkeleton } from "@/components/ui/bits";
import { one } from "@/components/ui/Pager";

export const metadata: Metadata = { title: "Search" };

export default function Page(props: PageProps<"/portal/search">) {
  return (
    <>
      <PageHead eyebrow="Search" title="Search" lede="Across everything your role can see." />
      <Suspense fallback={<PageSkeleton />}>
        <Content searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

const has = (q: string, ...f: (string | undefined)[]) => f.join(" ").toLowerCase().includes(q);

async function Content({ searchParams }: { searchParams: PageProps<"/portal/search">["searchParams"] }) {
  const r = await requireRepo();
  const sp = await searchParams;
  const q = one(sp.q).trim().toLowerCase();
  if (q.length < 2) return <Card><Empty title="Type at least two characters" icon={<Search />}>Search projects, tasks, approvals, leads, clients and people.</Empty></Card>;
  const groups: { title: string; hits: { href: string; t: string; m: string }[] }[] = [
    { title: "Projects", hits: r.projects().filter((p) => has(q, p.id, p.name, r.clientName(p.clientId))).slice(0, 8).map((p) => ({ href: `/portal/projects/${p.id}`, t: p.name, m: `${p.id} · ${r.clientName(p.clientId)}` })) },
    { title: "Tasks", hits: r.tasks().filter((t) => has(q, t.id, t.title)).slice(0, 8).map((t) => ({ href: `/portal/tasks/${t.id}`, t: t.title, m: `${t.id} · ${r.projectName(t.projectId)}` })) },
    { title: "Approvals", hits: r.approvals().filter((a) => has(q, a.id, a.title)).slice(0, 8).map((a) => ({ href: `/portal/approvals/${a.id}`, t: a.title, m: `${a.id} · ${r.projectName(a.projectId)}` })) },
    { title: "Email threads", hits: r.threads().filter((t) => has(q, t.id, t.subject)).slice(0, 8).map((t) => ({ href: `/portal/emails/${t.id}`, t: t.subject, m: `${t.id} · ${r.projectName(t.projectId)}` })) },
    { title: "Leads", hits: r.leads().filter((l) => has(q, l.id, l.title, l.company)).slice(0, 8).map((l) => ({ href: `/portal/leads/${l.id}`, t: l.title, m: `${l.id} · ${l.company}` })) },
    { title: "Clients", hits: r.clients().filter((c) => has(q, c.name, c.sector)).slice(0, 8).map((c) => ({ href: `/portal/clients/${c.id}`, t: c.name, m: `${c.sector} · ${c.country}` })) },
    { title: "People", hits: r.people().filter((p) => has(q, p.name, p.title)).slice(0, 8).map((p) => ({ href: `/portal/people/${p.id}`, t: p.name, m: p.title })) },
  ].filter((g) => g.hits.length);
  if (!groups.length) return <Card><Empty title={`No results for “${one(sp.q)}”`} icon={<Search />}>Try a project code, a client or a person’s name.</Empty></Card>;
  return (
    <div className="stack">
      {groups.map((g) => (
        <Card key={g.title} title={g.title} flush>
          <ul className="list">{g.hits.map((h) => <li key={h.href}><div><Link href={h.href} className="t rowlink" style={{ display: "block" }}>{h.t}</Link><div className="m">{h.m}</div></div></li>)}</ul>
        </Card>
      ))}
    </div>
  );
}
