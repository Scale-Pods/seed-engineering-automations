import { ArrowRight, BarChart3, Check, GitBranch, KeyRound, LayoutDashboard, Lock, Mail, PlugZap, ScrollText, ShieldCheck, Sparkles, Users } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

function Frame({ src, alt, title, priority, sizes = "(max-width: 900px) 92vw, 640px" }: { src: string; alt: string; title: string; priority?: boolean; sizes?: string }) {
  return (
    <figure className="frame">
      <div className="frame-bar" aria-hidden><i /><i /><i /><span>{title}</span></div>
      <Image src={src} alt={alt} width={1800} height={1125} sizes={sizes} priority={priority} />
    </figure>
  );
}

const SHOWCASE = [
  {
    key: "tower", eyebrow: "Module 1 · Project Control Tower", title: "Every project, team and deadline on one screen",
    text: "See live projects, where each one sits in the six-stage lifecycle, who is allocated, what is overdue and which sign-offs are stuck, without chasing anyone for an update.",
    points: ["Status and stage for every project, across every office", "Overdue tasks and pending approvals surfaced first", "A different desk for each role: engineer, lead, manager, BD, HR"],
    img: "/shots/tower.webp", alt: "Project Control Tower showing live projects by stage, overdue tasks and items needing intervention", title2: "Project Control Tower",
  },
  {
    key: "email", eyebrow: "Module 2 · AI Email Intelligence", title: "Commitments found in the inbox, verified by people",
    text: "The platform reads authorised project threads, pulls out action items with a proposed owner and date, and flags anything it is unsure about. Nothing becomes a task until a person confirms it.",
    points: ["Scan, extract, verify, sync, with a link back to the source email", "Low-confidence items are flagged before they are confirmed", "AI assists, people decide"],
    img: "/shots/email-thread.webp", alt: "An email thread with the extracted action items, confidence scores and verify controls", title2: "Email Intelligence",
  },
  {
    key: "approvals", eyebrow: "Module 4 · Maker-Checker Approvals", title: "Sequential reviews with a clear chain and a clear trail",
    text: "Design Engineer, Senior Engineer, Technical Lead, Project Manager. Each tier signs off in turn, comments come back as line items, late reviews are reminded and then escalated automatically.",
    points: ["Chain adapts to project value and technical hierarchy", "Revision loops with line-by-line comments", "Every action recorded in the history"],
    img: "/shots/approval-chain.webp", alt: "An approval showing the four-tier review chain, line comments and history", title2: "Approval chain",
  },
  {
    key: "assistant", eyebrow: "Module 5 · Engineering Intelligence Assistant", title: "Ask in plain language. Get answers that cite their source.",
    text: "A Claude-powered assistant that only sees what your role may see. Ask about overdue approvals, what a client agreed, or who is over-allocated, and follow the citation straight to the record.",
    points: ["Permission-controlled: answers come only from your own records", "Every statement cites the record it came from", "Metered budgets per department keep spend predictable"],
    img: "/shots/assistant.webp", alt: "The assistant answering which approvals are past due and who they are waiting on, with record citations", title2: "Engineering Intelligence Assistant",
  },
  {
    key: "lifecycle", eyebrow: "Module 3 · Technical Workflow Management", title: "Six stages, each with owners, reviewers and completion criteria",
    text: "From project initiation to site supervision, every stage carries its deliverables, the responsible engineer, reviewers, due dates and the criteria that mean it is done.",
    points: ["Initiation, Concept, Schematic, Detailed, Tender, Site", "Tasks, approvals, emails and team in one project view", "Milestones tracked against the programme"],
    img: "/shots/project.webp", alt: "A project's six-stage lifecycle with deliverables and completion criteria", title2: "Project lifecycle",
  },
];

const MODULES = [
  { Icon: LayoutDashboard, name: "Project Control Tower", text: "Status, stage, team allocation, pending approvals and overdue tasks." },
  { Icon: Mail, name: "AI Email Intelligence", text: "Scan, extract, verify and trace action items to the source email." },
  { Icon: GitBranch, name: "Technical Workflow", text: "Six lifecycle stages with deliverables, reviewers and due dates." },
  { Icon: ShieldCheck, name: "Maker-Checker Approvals", text: "Four-tier review, revision loops, alerts and tiered escalation." },
  { Icon: Sparkles, name: "Intelligence Assistant", text: "Permission-controlled, cited answers with department budgets." },
];

const ROLES = [
  ["Master Admin", "Everything, across every office, plus governance and audit."],
  ["Leadership", "Portfolio, bottlenecks and interventions at a glance."],
  ["Project Manager", "Your projects, final release and client issue."],
  ["Technical Lead", "Cross-discipline technical sign-off."],
  ["Senior Engineer", "Technical checks and peer review."],
  ["Design Engineer", "Your tasks and deliverables."],
  ["Business Development", "Pipeline, clients and account health."],
  ["People & Culture", "Workforce, allocation, leave and training."],
];

const PHASES = [
  ["01", "Discovery", "Weeks 1–2", "Workshops, map current practice, agree roles and governance."],
  ["02", "Pilot Build", "Weeks 3–5", "Control Tower, workflows and email intelligence on live projects."],
  ["03", "Validation", "Weeks 6–8", "Run beside current practice, tune rules, leadership sign-off."],
  ["04", "Rollout", "Weeks 9–12+", "All projects and offices, assistant, handover and training."],
];

export default function Landing() {
  return (
    <div className="landing">
      <header className="landing-top">
        <Image src="/brand/seed-white.png" alt="SEED Engineering" width={190} height={50} priority style={{ height: 40, width: "auto" }} />
        <div className="lstage" aria-hidden>
          <span>Design</span><span>Integrate</span><span>Sustain</span>
        </div>
      </header>

      <main>
        <section className="hero">
          <div>
            <p className="eyebrow" style={{ color: "var(--sky)", marginBottom: 18 }}>Project Intelligence &amp; Technical Workflow Coordination</p>
            <h1>One live view of every project, <em>every sign-off</em>, every commitment.</h1>
            <p className="lede">
              A coordination layer for SEED’s engineering teams: project status, client email actions, six-stage workflows and maker-checker approvals in one place.
            </p>
            <div className="cta-row">
              <Link href="/signin" className="btn-hero">
                Sign in <ArrowRight size={18} aria-hidden />
              </Link>
            </div>
            <ul className="hero-facts" aria-label="At a glance">
              <li><b>5</b><span>connected modules</span></li>
              <li><b>6</b><span>lifecycle stages</span></li>
              <li><b>4</b><span>approval tiers</span></li>
              <li><b>8</b><span>role-based views</span></li>
            </ul>
          </div>
          <div className="hero-shots">
            <Frame src="/shots/tower.webp" alt="The Project Control Tower dashboard" title="Project Control Tower" priority sizes="(max-width: 900px) 92vw, 720px" />
            <div className="hero-float">
              <Frame src="/shots/approval-chain.webp" alt="An approval chain" title="Approvals" sizes="(max-width: 900px) 60vw, 340px" />
            </div>
          </div>
        </section>

        <section className="band" aria-labelledby="mods">
          <div className="wrap">
            <p className="eyebrow">What the platform does</p>
            <h2 id="mods">Five modules that work as one</h2>
            <div className="mod-grid">
              {MODULES.map(({ Icon, name, text }, i) => (
                <article key={name} className="mod">
                  <span className="mod-n">{String(i + 1).padStart(2, "0")}</span>
                  <Icon aria-hidden />
                  <h3>{name}</h3>
                  <p>{text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {SHOWCASE.map((s, i) => (
          <section key={s.key} className={`show ${i % 2 ? "alt" : ""}`} aria-labelledby={`h-${s.key}`}>
            <div className="wrap show-grid">
              <div className="show-text">
                <p className="eyebrow">{s.eyebrow}</p>
                <h2 id={`h-${s.key}`}>{s.title}</h2>
                <p className="show-lede">{s.text}</p>
                <ul className="ticks">{s.points.map((p) => <li key={p}><Check aria-hidden />{p}</li>)}</ul>
              </div>
              <Frame src={s.img} alt={s.alt} title={s.title2} />
            </div>
          </section>
        ))}

        <section className="band dark" aria-labelledby="more">
          <div className="wrap">
            <p className="eyebrow" style={{ color: "var(--sky)" }}>And more, built in</p>
            <h2 id="more">Leads, clients, people and insight</h2>
            <div className="more-grid">
              <div>
                <Frame src="/shots/leads.webp" alt="The sales pipeline board" title="Pipeline" sizes="(max-width: 900px) 92vw, 380px" />
                <h3><Users aria-hidden /> Pipeline and clients</h3>
                <p>Opportunities from first enquiry to won project, account health and the commitments agreed with each client.</p>
              </div>
              <div>
                <Frame src="/shots/analytics.webp" alt="Analytics for delivery, approvals and pipeline" title="Analytics" sizes="(max-width: 900px) 92vw, 380px" />
                <h3><BarChart3 aria-hidden /> Management analytics</h3>
                <p>Delivery, approval cycle time, pipeline and capacity for any date range, filtered to what your role can see.</p>
              </div>
              <div>
                <Frame src="/shots/approvals.webp" alt="The approvals register" title="Approvals register" sizes="(max-width: 900px) 92vw, 380px" />
                <h3><ScrollText aria-hidden /> A complete audit trail</h3>
                <p>Who approved what and when, every change recorded, and a master log for governance.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="band" aria-labelledby="roles">
          <div className="wrap">
            <p className="eyebrow">One platform, the right view for everyone</p>
            <h2 id="roles">Each role sees only what it needs</h2>
            <div className="role-grid">
              {ROLES.map(([n, t]) => (
                <div key={n} className="role"><b>{n}</b><span>{t}</span></div>
              ))}
            </div>
          </div>
        </section>

        <section className="band tint" aria-labelledby="roll">
          <div className="wrap">
            <p className="eyebrow">From first workshop to full rollout</p>
            <h2 id="roll">A four-phase rollout</h2>
            <ol className="phase-grid">
              {PHASES.map(([n, name, wk, t]) => (
                <li key={n}><span className="mono">{n}</span><h3>{name}</h3><em>{wk}</em><p>{t}</p></li>
              ))}
            </ol>
            <div className="sec-row">
              <span><ShieldCheck aria-hidden /> Role-based access</span>
              <span><Lock aria-hidden /> Encryption and audit logs</span>
              <span><PlugZap aria-hidden /> API integration</span>
              <span><KeyRound aria-hidden /> Configurable AI budgets</span>
            </div>
          </div>
        </section>
      </main>

      <div className="landing-bot">
        <a className="powered" href="https://scalepods.co" target="_blank" rel="noreferrer" aria-label="Powered by ScalePods">
          Powered by <Image src="/brand/scalepods-white.png" alt="ScalePods" width={468} height={88} style={{ height: 18, width: "auto" }} />
        </a>
      </div>
    </div>
  );
}
