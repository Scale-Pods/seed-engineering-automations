import { Columns3, List, Mail } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { NewTaskButton } from "@/components/forms/WorkForms";
import { requireRepo } from "@/components/shell/server";
import { AccessDenied, Badge, Card, Empty, PageHead, PageSkeleton, PersonLine } from "@/components/ui/bits";
import { FilterBar } from "@/components/ui/Filters";
import { Pager, one, paginate } from "@/components/ui/Pager";
import { can } from "@/lib/access";
import { diffDays, fmtDate, inRange, rangeLabel, relativeDays, resolveRange } from "@/lib/dates";
import { PRIORITY, TASK_STATUS } from "@/lib/format";
import type { TaskStatus } from "@/lib/types";

export const metadata: Metadata = { title: "Tasks" };

export default function Page(props: PageProps<"/portal/tasks">) {
  return (
    <>
      <PageHead eyebrow="Structured task allocation" title="Tasks" lede="Clear ownership and deadlines for every task — manual or extracted from client email." />
      <Suspense fallback={<PageSkeleton />}>
        <Content searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

const COLS: TaskStatus[] = ["todo", "in_progress", "in_review", "blocked", "done"];

async function Content({ searchParams }: { searchParams: PageProps<"/portal/tasks">["searchParams"] }) {
  const r = await requireRepo();
  if (!r.can("tasks")) return <AccessDenied what="task records" />;
  const sp = await searchParams;
  const range = resolveRange(sp, r.today);
  const all = r.tasks();
  // "Active in range": still open, or closed inside the range — and already created by the end of it.
  const inWindow = all.filter((t) => t.created <= range.to && (t.status !== "done" || inRange(t.completedAt, range)));
  const q = one(sp.q).toLowerCase();
  const due = one(sp.due);
  const rows = inWindow.filter((t) =>
    (!q || `${t.title} ${t.id} ${r.projectName(t.projectId)}`.toLowerCase().includes(q)) &&
    (!one(sp.status) || t.status === one(sp.status)) && (!one(sp.priority) || t.priority === one(sp.priority)) && (!one(sp.project) || t.projectId === one(sp.project)) &&
    (!one(sp.assignee) || t.assigneeId === one(sp.assignee)) &&
    (!due || (due === "overdue" ? r.isOverdue(t) : due === "week" ? t.status !== "done" && diffDays(t.due, r.today) >= 0 && diffDays(t.due, r.today) <= 7 : true)),
  ).sort((a, b) => (a.status === "done" ? 1 : 0) - (b.status === "done" ? 1 : 0) || (a.due < b.due ? -1 : 1));
  const view = one(sp.view) === "board" ? "board" : "list";
  const pg = paginate(rows, Number(one(sp.page)));
  const projects = r.projects();
  const assignees = [...new Set(all.map((t) => t.assigneeId))].map((id) => ({ value: id, label: r.nameOf(id) }));
  const teamIds = new Set(projects.flatMap((p) => [p.pmId, p.techLeadId, ...p.teamIds]));
  const peopleOpts = r.db.people.filter((x) => teamIds.has(x.id)).map((x) => ({ id: x.id, name: x.name, sub: x.title }));
  const qs = (v: string) => { const p = new URLSearchParams(Object.entries(sp).flatMap(([k, val]) => (k === "view" || k === "page" || !one(val) ? [] : [[k, one(val)]]))); if (v === "board") p.set("view", "board"); const s = p.toString(); return s ? `/portal/tasks?${s}` : "/portal/tasks"; };

  return (
    <>
      <div className="toolbar between" style={{ justifyContent: "space-between" }}>
        <div className="row" role="group" aria-label="View">
          <Link href={qs("list")} className={`btn sm ${view === "list" ? "" : "secondary"}`} aria-pressed={view === "list"}><List /> List</Link>
          <Link href={qs("board")} className={`btn sm ${view === "board" ? "" : "secondary"}`} aria-pressed={view === "board"}><Columns3 /> Board</Link>
          <span className="muted" style={{ fontSize: 12.5 }}>Work active in: {rangeLabel(range)}</span>
        </div>
        {can(r.role, "task.create") && <NewTaskButton projects={projects.filter((p) => p.status !== "completed").map((p) => ({ id: p.id, name: p.name, sub: p.id }))} people={peopleOpts} today={r.today} />}
      </div>
      <Card flush>
        <FilterBar noun="tasks" shown={rows.length} total={inWindow.length} search={{ key: "q", placeholder: "Search tasks, codes, projects" }} filters={[
          { key: "status", label: "Status", options: [{ value: "", label: "All statuses" }, ...COLS.map((s) => ({ value: s, label: TASK_STATUS[s].label }))] },
          { key: "due", label: "Due", options: [{ value: "", label: "Any time" }, { value: "overdue", label: "Overdue" }, { value: "week", label: "Next 7 days" }] },
          { key: "priority", label: "Priority", options: [{ value: "", label: "Any priority" }, ...Object.entries(PRIORITY).map(([v, s]) => ({ value: v, label: s.label }))] },
          { key: "project", label: "Project", options: [{ value: "", label: "All projects" }, ...projects.map((p) => ({ value: p.id, label: p.name, sub: p.id }))] },
          ...(assignees.length > 1 ? [{ key: "assignee", label: "Assignee", options: [{ value: "", label: "Anyone" }, ...assignees] }] : []),
        ]} />
        {rows.length === 0 ? <Empty title="No tasks match">Try a wider date range or clear a filter.</Empty> : view === "list" ? (
          <>
            <div className="tablewrap"><table className="table stackable">
              <thead><tr><th>Task</th><th>Project</th><th>Assignee</th><th>Priority</th><th>Status</th><th>Due</th></tr></thead>
              <tbody>{pg.rows.map((t) => (
                <tr key={t.id}>
                  <td className="primary" data-label="Task"><Link href={`/portal/tasks/${t.id}`} className="rowlink cell-main">{t.title}</Link><span className="cell-sub"><span className="mono">{t.id}</span>{t.source.type === "email" && <> · <Mail size={12} style={{ verticalAlign: "-1px" }} /> from email</>}</span></td>
                  <td data-label="Project">{r.projectName(t.projectId)}</td>
                  <td data-label="Assignee"><PersonLine id={t.assigneeId} name={r.nameOf(t.assigneeId)} /></td>
                  <td data-label="Priority"><Badge tone={PRIORITY[t.priority].tone}>{PRIORITY[t.priority].label}</Badge></td>
                  <td data-label="Status"><Badge tone={TASK_STATUS[t.status].tone}>{TASK_STATUS[t.status].label}</Badge></td>
                  <td data-label="Due" className="nowrap">{fmtDate(t.due)}<span className="cell-sub" style={{ color: r.isOverdue(t) ? "var(--red)" : undefined }}>{t.status === "done" ? `Closed ${fmtDate(t.completedAt, false)}` : r.isOverdue(t) ? `Overdue · ${relativeDays(t.due, r.today)}` : relativeDays(t.due, r.today)}</span></td>
                </tr>))}</tbody>
            </table></div>
            <Pager path="/portal/tasks" sp={sp} page={pg.page} pages={pg.pages} />
          </>
        ) : (
          <div className="card-body">
            <div className="kanban">
              {COLS.map((s) => {
                const col = rows.filter((t) => t.status === s);
                return (
                  <section key={s} className="kcol" aria-label={TASK_STATUS[s].label}>
                    <h3>{TASK_STATUS[s].label}<span>{col.length}</span></h3>
                    {col.slice(0, 12).map((t) => (
                      <article key={t.id} className="kcard">
                        <Link href={`/portal/tasks/${t.id}`} className="t rowlink">{t.title}</Link>
                        <div className="row between"><span className="mono faint">{t.id}</span><Badge tone={PRIORITY[t.priority].tone}>{PRIORITY[t.priority].label}</Badge></div>
                        <div className="row between" style={{ fontSize: 12 }}><span className="muted">{r.nameOf(t.assigneeId).split(" ")[0]}</span><span style={{ color: r.isOverdue(t) ? "var(--red)" : "var(--muted)", fontWeight: r.isOverdue(t) ? 700 : 400 }}>{fmtDate(t.due, false)}</span></div>
                      </article>
                    ))}
                    {col.length > 12 && <span className="muted" style={{ fontSize: 12, padding: 4 }}>+{col.length - 12} more — use filters or list view</span>}
                  </section>
                );
              })}
            </div>
          </div>
        )}
      </Card>
    </>
  );
}
