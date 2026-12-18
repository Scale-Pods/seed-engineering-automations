import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EnrolButton, LeaveDecision, LeaveRequestButton, NewPersonButton } from "@/components/forms/BizForms";
import { requireRepo } from "@/components/shell/server";
import { AccessDenied, Badge, Card, Empty, PageHead, PageSkeleton, PersonLine, Progress, TitleBlock } from "@/components/ui/bits";
import { FilterBar, UrlTabs } from "@/components/ui/Filters";
import { Pager, one, paginate } from "@/components/ui/Pager";
import { can, canSeeHrData, ROLE_LABEL } from "@/lib/access";
import { COURSES } from "@/lib/data/seed";
import { fmtDate, inRange, resolveRange } from "@/lib/dates";

export const metadata: Metadata = { title: "People" };

export default function Page(props: PageProps<"/portal/people">) {
  return (
    <>
      <PageHead eyebrow="People & Culture" title="People" lede="Directory, workload, leave and learning." />
      <Suspense fallback={<PageSkeleton />}>
        <Content searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

const LEAVE_TONE = { pending: "amber", approved: "green", declined: "red" } as const;
const TRAIN_TONE = { enrolled: "neutral", in_progress: "sky", completed: "green" } as const;
const TRAIN_LABEL = { enrolled: "Enrolled", in_progress: "In progress", completed: "Completed" } as const;

async function Content({ searchParams }: { searchParams: PageProps<"/portal/people">["searchParams"] }) {
  const r = await requireRepo();
  if (!r.can("people")) return <AccessDenied what="the people directory" />;
  const sp = await searchParams;
  const tab = ["directory", "leave", "training"].includes(one(sp.tab)) ? one(sp.tab) : "directory";
  const hr = canSeeHrData(r.role);
  const range = resolveRange(sp, r.today);
  const people = r.people();
  const q = one(sp.q).toLowerCase();

  const tabs = [
    { key: "directory", label: "Directory", count: people.length },
    { key: "leave", label: "Leave", count: r.leaves().filter((l) => l.status === "pending").length || undefined },
    { key: "training", label: "Training" },
  ];

  let body;
  if (tab === "directory") {
    const rows = people.filter((p) => (!q || `${p.name} ${p.title} ${p.email}`.toLowerCase().includes(q)) && (!one(sp.office) || p.office === one(sp.office)) && (!one(sp.dept) || p.department === one(sp.dept)) && (!one(sp.discipline) || p.discipline === one(sp.discipline)) && (!one(sp.status) || p.status === one(sp.status)));
    const pg = paginate(rows, Number(one(sp.page)));
    body = (
      <Card flush>
        <FilterBar noun="people" shown={rows.length} total={people.length} search={{ key: "q", placeholder: "Search name, title, email" }} filters={[
          { key: "dept", label: "Department", options: [{ value: "", label: "All departments" }, ...["Engineering", "Management", "Business Development", "People & Culture"].map((s) => ({ value: s, label: s }))] },
          { key: "office", label: "Office", options: [{ value: "", label: "All offices" }, ...["Dubai", "Mumbai", "Kochi", "Riyadh"].map((s) => ({ value: s, label: s }))] },
          { key: "discipline", label: "Discipline", options: [{ value: "", label: "All disciplines" }, ...["Mechanical", "Electrical", "Public Health & Fire", "ELV & Smart Systems", "Sustainability"].map((s) => ({ value: s, label: s }))] },
          { key: "status", label: "Status", options: [{ value: "", label: "Any" }, { value: "active", label: "Active" }, { value: "on_leave", label: "On leave" }] },
        ]} />
        {rows.length === 0 ? <Empty title="Nobody matches">Clear a filter to see more.</Empty> : (
          <>
            <div className="tablewrap"><table className="table stackable">
              <thead><tr><th>Person</th><th>Role</th><th>Office</th><th style={{ minWidth: 130 }}>Workload</th><th>Status</th>{hr && <th className="num">Leave left</th>}</tr></thead>
              <tbody>{pg.rows.map((p) => {
                const w = r.workload(p.id);
                const eng = p.department === "Engineering";
                return (
                  <tr key={p.id}>
                    <td className="primary" data-label="Person"><Link href={`/portal/people/${p.id}`} className="rowlink cell-main">{p.name}</Link><span className="cell-sub">{p.title}{p.discipline !== "—" ? ` · ${p.discipline}` : ""}</span></td>
                    <td data-label="Role">{ROLE_LABEL[p.role]}<span className="cell-sub">{p.department}</span></td>
                    <td data-label="Office">{p.office}</td>
                    <td data-label="Workload">{eng ? <><Progress value={Math.min(100, w.utilisation)} tone={w.utilisation > 100 ? "red" : w.utilisation > 80 ? "amber" : "green"} /><span className="cell-sub">{w.openTasks} open · {w.remainingHrs}h left{w.overdue ? ` · ${w.overdue} overdue` : ""}</span></> : <span className="muted">—</span>}</td>
                    <td data-label="Status"><Badge tone={p.status === "active" ? "green" : "amber"} dot>{p.status === "active" ? "Active" : "On leave"}</Badge></td>
                    {hr && <td className="num" data-label="Leave left">{p.leaveBalance}d</td>}
                  </tr>
                );
              })}</tbody>
            </table></div>
            <Pager path="/portal/people" sp={sp} page={pg.page} pages={pg.pages} />
          </>
        )}
      </Card>
    );
  } else if (tab === "leave") {
    const all = r.leaves();
    const win = all.filter((l) => l.status === "pending" || inRange(l.from, range) || inRange(l.to, range));
    const rows = win.filter((l) => (!q || r.nameOf(l.personId).toLowerCase().includes(q)) && (!one(sp.status) || l.status === one(sp.status)) && (!one(sp.type) || l.type === one(sp.type))).sort((a, b) => (a.status === "pending" ? 0 : 1) - (b.status === "pending" ? 0 : 1) || (a.from < b.from ? 1 : -1));
    const pg = paginate(rows, Number(one(sp.page)));
    body = (
      <Card flush>
        <FilterBar noun="leave requests" shown={rows.length} total={win.length} search={{ key: "q", placeholder: "Search by person" }} filters={[
          { key: "status", label: "Status", options: [{ value: "", label: "All statuses" }, { value: "pending", label: "Pending" }, { value: "approved", label: "Approved" }, { value: "declined", label: "Declined" }] },
          { key: "type", label: "Type", options: [{ value: "", label: "All types" }, ...["Annual", "Sick", "Compassionate", "Unpaid"].map((s) => ({ value: s, label: s }))] },
        ]} />
        {rows.length === 0 ? <Empty title="No leave in this range">Widen the date range or clear a filter.</Empty> : (
          <>
            <div className="tablewrap"><table className="table stackable">
              <thead><tr><th>Person</th><th>Type</th><th>Dates</th><th className="num">Days</th><th>Status</th>{can(r.role, "leave.decide") && <th />}</tr></thead>
              <tbody>{pg.rows.map((l) => (
                <tr key={l.id}>
                  <td className="primary" data-label="Person"><PersonLine id={l.personId} name={r.nameOf(l.personId)} /><span className="cell-sub">{l.reason}</span></td>
                  <td data-label="Type">{l.type}</td>
                  <td className="nowrap" data-label="Dates">{fmtDate(l.from, false)} → {fmtDate(l.to, false)}</td>
                  <td className="num" data-label="Days">{l.days}</td>
                  <td data-label="Status"><Badge tone={LEAVE_TONE[l.status]}>{l.status[0].toUpperCase() + l.status.slice(1)}</Badge></td>
                  {can(r.role, "leave.decide") && <td>{l.status === "pending" ? <LeaveDecision id={l.id} /> : null}</td>}
                </tr>))}</tbody>
            </table></div>
            <Pager path="/portal/people" sp={sp} page={pg.page} pages={pg.pages} />
          </>
        )}
      </Card>
    );
  } else {
    const all = r.trainings();
    const win = all.filter((t) => t.status !== "completed" || inRange(t.completedAt, range));
    const rows = win.filter((t) => (!q || `${r.nameOf(t.personId)} ${t.course}`.toLowerCase().includes(q)) && (!one(sp.status) || t.status === one(sp.status)) && (!one(sp.course) || t.course === one(sp.course)));
    const pg = paginate(rows, Number(one(sp.page)));
    body = (
      <Card flush>
        <FilterBar noun="training records" shown={rows.length} total={win.length} search={{ key: "q", placeholder: "Search person or course" }} filters={[
          { key: "status", label: "Status", options: [{ value: "", label: "Any" }, ...Object.entries(TRAIN_LABEL).map(([v, l]) => ({ value: v, label: l }))] },
          { key: "course", label: "Course", options: [{ value: "", label: "All courses" }, ...COURSES.map((c) => ({ value: c, label: c }))] },
        ]} />
        {rows.length === 0 ? <Empty title="No training records">Widen the date range or clear a filter.</Empty> : (
          <>
            <div className="tablewrap"><table className="table stackable">
              <thead><tr><th>Person</th><th>Course</th><th>Status</th><th>Due</th></tr></thead>
              <tbody>{pg.rows.map((t) => (
                <tr key={t.id}>
                  <td className="primary" data-label="Person"><PersonLine id={t.personId} name={r.nameOf(t.personId)} /></td>
                  <td data-label="Course">{t.course}</td>
                  <td data-label="Status"><Badge tone={TRAIN_TONE[t.status]}>{TRAIN_LABEL[t.status]}</Badge></td>
                  <td data-label="Due" className="nowrap">{t.status === "completed" ? `Done ${fmtDate(t.completedAt, false)}` : fmtDate(t.due)}</td>
                </tr>))}</tbody>
            </table></div>
            <Pager path="/portal/people" sp={sp} page={pg.page} pages={pg.pages} />
          </>
        )}
      </Card>
    );
  }

  const onLeave = people.filter((p) => p.status === "on_leave").length;
  const pend = r.leaves().filter((l) => l.status === "pending").length;
  return (
    <>
      <div className="toolbar" style={{ justifyContent: "space-between" }}>
        <UrlTabs tabs={tabs} current={tab} />
        <div className="row">
          {can(r.role, "leave.request") && <LeaveRequestButton today={r.today} />}
          {can(r.role, "training.enrol") && <EnrolButton today={r.today} courses={COURSES} people={r.db.people.map((p) => ({ id: p.id, name: p.name, sub: p.title }))} />}
          {can(r.role, "person.create") && <NewPersonButton today={r.today} />}
        </div>
      </div>
      {hr && <TitleBlock cells={[
        { k: "Headcount", v: people.length, s: `${people.filter((p) => p.department === "Engineering").length} in engineering` },
        { k: "On leave", v: onLeave, s: "today" },
        { k: "Leave pending", v: pend, s: "awaiting a decision", tone: pend ? "bad" : "good" },
        { k: "Training open", v: r.trainings().filter((t) => t.status !== "completed").length, s: "enrolled or in progress" },
      ]} />}
      {body}
    </>
  );
}
