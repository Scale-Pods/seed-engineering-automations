import { redirect } from "next/navigation";
import { ROLE_BLURB, ROLE_LABEL, moduleLabel, navFor } from "@/lib/access";
import { getRepo } from "@/lib/data/repo";
import { Skeleton } from "@/components/ui/bits";
import { AssistantPanel } from "./AssistantPanel";
import { SidebarClient } from "./Sidebar";
import { TopbarClient } from "./TopbarClient";

/** Resolves the signed-in user's scoped repo, or sends them to sign in. Call inside <Suspense>. */
export async function requireRepo() {
  const r = await getRepo();
  if (!r) redirect("/signin");
  return r;
}

export async function Sidebar() {
  const r = await requireRepo();
  const mineApprovals = r.approvals().filter((a) => a.status === "in_review" && a.chain.find((c) => c.tier === a.currentTier)?.assigneeId === r.meId).length
    + r.approvals().filter((a) => a.status === "rejected" && a.makerId === r.meId).length;
  const overdue = r.tasks().filter((t) => t.assigneeId === r.meId && r.isOverdue(t)).length;
  const pendingActions = r.actions().filter((a) => a.status === "pending_review").length;
  const counts: Partial<Record<string, number>> = { approvals: mineApprovals, tasks: overdue, emails: pendingActions };
  const items = navFor(r.role).map((n) => ({ ...n, label: moduleLabel(r.role, n.key, n.label), count: counts[n.key] }));
  return <SidebarClient items={items} roleLabel={ROLE_LABEL[r.role]} roleBlurb={ROLE_BLURB[r.role]} name={r.s.name} />;
}

export function SidebarSkeleton() {
  return (
    <aside className="sidebar" aria-hidden>
      <div className="sb-brand"><div className="skel" style={{ height: 30, width: 120, opacity: 0.25 }} /></div>
      <div className="sb-nav" style={{ display: "grid", gap: 10, alignContent: "start" }}>
        {Array.from({ length: 8 }).map((_, i) => <div key={i} className="skel" style={{ height: 30, opacity: 0.15 }} />)}
      </div>
    </aside>
  );
}

export async function Topbar() {
  const r = await requireRepo();
  const notices = r.notices().map(({ id, level, text, href }) => ({ id, level, text, href }));
  return <TopbarClient today={r.today} name={r.s.name} personId={r.meId} roleLabel={ROLE_LABEL[r.role]} notices={notices} canSearch />;
}

export function TopbarSkeleton() {
  return (
    <header className="topbar" aria-hidden>
      <div className="tb-grow" />
      <Skeleton h={34} w={150} />
      <Skeleton h={34} w={34} r={17} />
    </header>
  );
}

export async function AssistantMount() {
  const r = await requireRepo();
  const mods = new Set<string>();
  const m = (k: Parameters<typeof r.can>[0], prefix: string[]) => { if (r.can(k)) prefix.forEach((p) => mods.add(p)); };
  m("projects", ["PRJ"]); m("tasks", ["TSK"]); m("approvals", ["APR"]); m("emails", ["THR"]); m("leads", ["LD"]); m("clients", ["CL"]); m("people", ["P"]);
  const nProj = r.projects().length;
  const scope = r.role === "master" ? "Everything across all offices" : r.role === "management" ? "Portfolio-wide, excluding audit & configuration" : r.role === "project_manager" ? `${nProj} project${nProj === 1 ? "" : "s"} you manage` : r.role === "technical_lead" ? `${nProj} project${nProj === 1 ? "" : "s"} you lead or sit on` : r.role === "senior_engineer" || r.role === "design_engineer" ? `Your ${nProj} project${nProj === 1 ? "" : "s"} and your own work` : r.role === "business_development" ? "Leads and clients" : "People, leave and training";
  return <AssistantPanel userKey={r.s.uid} name={r.s.name.split(" ")[0]} roleLabel={ROLE_LABEL[r.role]} scope={scope} linkable={[...mods]} suggestions={suggestionsFor(r.role)} />;
}

function suggestionsFor(role: string): string[] {
  switch (role) {
    case "design_engineer": return ["What is due from me this week?", "Which of my deliverables were returned with comments?", "What am I blocked on?"];
    case "senior_engineer": return ["Which approvals are waiting on my technical check?", "What critical tasks are overdue this week?", "What did the client ask for in the latest email threads?"];
    case "technical_lead": return ["Which approvals are pending my sign-off?", "What critical tasks are overdue this week?", "Which projects are currently at Detailed Design stage?"];
    case "project_manager": return ["Which approvals are currently pending on my projects?", "What critical tasks are overdue this week?", "What was agreed with the client in the last email thread?"];
    case "business_development": return ["Which leads are expected to close in the next 30 days?", "Which clients need attention?", "Summarise the pipeline by stage."];
    case "hr": return ["Who is over-allocated right now?", "Which leave requests are pending?", "Who has training due in the next 30 days?"];
    case "management": return ["Which projects are at risk and why?", "Where are the biggest bottlenecks in approvals?", "Which projects are currently at Detailed Design stage?"];
    default: return ["Which approvals are pending across the portfolio?", "What critical tasks are overdue this week?", "What was agreed with the client in the last email thread?", "Which projects are currently at Detailed Design stage?"];
  }
}
