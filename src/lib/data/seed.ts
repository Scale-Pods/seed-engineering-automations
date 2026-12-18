import { addDays, diffDays } from "../dates";
import type {
  Approval, AuditEvent, ChainTier, Client, Db, Department, Discipline, ExtractedAction, GovernanceConfig, Lead, LeadStage,
  Leave, Note, Office, Person, Priority, Project, ProjectStatus, Role, StageKey, StagePlan, Task, TaskStatus, Thread, Training, User,
} from "../types";
import { STAGE_KEYS } from "../types";

// ───────────────────────── deterministic randomness ─────────────────────────
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DEFAULT_CONFIG: GovernanceConfig = {
  chains: [
    { band: "Standard", minInr: 0, maxInr: 5_000_000, tiers: ["design_engineer", "senior_engineer", "project_manager"] },
    { band: "Major", minInr: 5_000_000, maxInr: 30_000_000, tiers: ["design_engineer", "senior_engineer", "technical_lead", "project_manager"] },
    { band: "Strategic", minInr: 30_000_000, maxInr: null, tiers: ["design_engineer", "senior_engineer", "technical_lead", "project_manager"] },
  ],
  escalationDays: 2,
  reminderLeadDays: 2,
  lowConfidenceThreshold: 0.75,
  aiBudgets: {
    Engineering: { monthlyTokenCap: 6_000_000, costCapInr: 12000 },
    Management: { monthlyTokenCap: 1_500_000, costCapInr: 3000 },
    "Business Development": { monthlyTokenCap: 1_000_000, costCapInr: 2000 },
    "People & Culture": { monthlyTokenCap: 800_000, costCapInr: 1500 },
  },
};

export const COST_PER_M_IN_INR = 250;
export const COST_PER_M_OUT_INR = 1250;

const TIER_LABEL: Record<ChainTier["role"], string> = {
  design_engineer: "Design Engineer",
  senior_engineer: "Senior Engineer",
  technical_lead: "Technical Lead",
  project_manager: "Project Manager",
};
export const tierLabel = (r: ChainTier["role"]) => TIER_LABEL[r];

export const STAGE_LABEL: Record<StageKey, string> = {
  initiation: "Project Initiation",
  concept: "Concept Design",
  schematic: "Schematic Design",
  detailed: "Detailed Design",
  tender: "Tender Documentation",
  site: "Site Supervision",
};
export const STAGE_BLURB: Record<StageKey, string> = {
  initiation: "Scope, baseline schedule & team setup",
  concept: "Feasibility studies & preliminary options",
  schematic: "Spatial layouts & system architectures",
  detailed: "Technical calculations & verified models",
  tender: "Specifications, bills of quantities & bid packs",
  site: "Quality audits, RFIs & commissioning sign-off",
};
const STAGE_DAYS = [14, 35, 56, 84, 42, 120];
const DELIVERABLES: Record<StageKey, string[]> = {
  initiation: ["Scope of services & fee schedule", "Baseline programme", "Team & responsibility matrix"],
  concept: ["Feasibility study", "Load & demand estimate", "Concept options report"],
  schematic: ["Schematic layouts", "System architecture schematics", "Preliminary calculations"],
  detailed: ["Detailed calculation pack", "Coordinated BIM model", "Equipment schedules", "Detailed drawing set"],
  tender: ["Technical specifications", "Bills of quantities", "Tender drawing pack", "Bid evaluation criteria"],
  site: ["Method statement reviews", "Site inspection reports", "RFI responses", "Commissioning sign-off"],
};
const CRITERIA: Record<StageKey, string> = {
  initiation: "Scope signed off by client; baseline programme issued; team allocated and briefed.",
  concept: "Feasibility confirmed; preferred option agreed with the client and design team.",
  schematic: "System layouts coordinated with architect; preliminary sizing verified by Senior Engineer.",
  detailed: "Calculations checked and signed through all four review tiers; model clash-free.",
  tender: "Specifications and BoQs reconciled to drawings; tender pack released by Project Manager.",
  site: "All RFIs closed; inspection findings resolved; commissioning certificates issued.",
};

const TASKS_BY_STAGE: Record<StageKey, string[]> = {
  initiation: ["Confirm scope of services with client", "Prepare baseline programme", "Set up project folder & naming convention", "Issue responsibility matrix", "Kick-off meeting minutes"],
  concept: ["Feasibility study for primary systems", "Estimate connected load and demand", "Prepare concept options comparison", "Review architect massing for plant space", "Outline energy strategy", "Preliminary budget input"],
  schematic: ["Develop schematic riser diagrams", "Size main plant and distribution", "Coordinate shafts and ceiling zones", "Prepare preliminary calculations", "Issue schematic layouts for architect review", "Draft design basis memorandum"],
  detailed: ["Complete heat load calculations", "Model coordinated services in BIM", "Prepare equipment schedules", "Size cables and protection devices", "Detailed drainage and pressure calculations", "Run clash detection and resolve", "Produce detailed drawing set", "Fire strategy cross-check"],
  tender: ["Draft technical specifications", "Prepare bills of quantities", "Assemble tender drawing pack", "Prepare bid evaluation criteria", "Respond to tender clarifications", "Reconcile BoQ to drawings"],
  site: ["Review contractor method statements", "Carry out site inspection", "Respond to RFIs", "Witness pressure and functional tests", "Review as-built markups", "Prepare commissioning checklist"],
};

// ───────────────────────── people ─────────────────────────
type PRow = [string, string, string, Role, Department, Discipline | "—", Office, string | null, string, string];
// id, name, title, role, dept, discipline, office, manager, joined, band
const P: PRow[] = [
  ["P01", "Sanu", "Master Admin", "master", "Management", "—", "Dubai", null, "2005-04-01", "Principal"],
  ["P02", "Rohan Malhotra", "Director, Operations", "management", "Management", "—", "Dubai", "P01", "2011-02-14", "Director"],
  ["P03", "Priya Nair", "Project Manager", "project_manager", "Engineering", "—", "Dubai", "P02", "2015-06-01", "M3"],
  ["P04", "Arvind Pillai", "Technical Lead, Mechanical", "technical_lead", "Engineering", "Mechanical", "Dubai", "P02", "2012-09-10", "M4"],
  ["P05", "Meera Krishnan", "Senior Engineer, Mechanical", "senior_engineer", "Engineering", "Mechanical", "Dubai", "P04", "2017-01-16", "E4"],
  ["P06", "Faisal Rahman", "Design Engineer, Mechanical", "design_engineer", "Engineering", "Mechanical", "Dubai", "P05", "2022-03-07", "E2"],
  ["P07", "Neha Kapoor", "Business Development Manager", "business_development", "Business Development", "—", "Dubai", "P02", "2016-08-22", "M2"],
  ["P08", "Anjali Sharma", "HR Manager", "hr", "People & Culture", "—", "Mumbai", "P02", "2014-05-12", "M2"],
  ["P09", "Vikram Desai", "Project Manager", "project_manager", "Engineering", "—", "Mumbai", "P02", "2013-11-04", "M3"],
  ["P10", "Lina Haddad", "Project Manager", "project_manager", "Engineering", "—", "Riyadh", "P02", "2018-02-19", "M3"],
  ["P11", "Suresh Iyer", "Technical Lead, Electrical", "technical_lead", "Engineering", "Electrical", "Mumbai", "P02", "2010-07-26", "M4"],
  ["P12", "Omar Khalid", "Technical Lead, Public Health & Fire", "technical_lead", "Engineering", "Public Health & Fire", "Dubai", "P02", "2014-10-13", "M4"],
  ["P13", "Deepa Thomas", "Technical Lead, ELV & Smart Systems", "technical_lead", "Engineering", "ELV & Smart Systems", "Kochi", "P02", "2016-04-18", "M4"],
  ["P14", "Rahul Verma", "Senior Engineer, Electrical", "senior_engineer", "Engineering", "Electrical", "Mumbai", "P11", "2018-06-25", "E4"],
  ["P15", "Sana Qureshi", "Senior Engineer, Public Health & Fire", "senior_engineer", "Engineering", "Public Health & Fire", "Dubai", "P12", "2019-01-07", "E4"],
  ["P16", "Joseph Mathew", "Senior Engineer, ELV & Smart Systems", "senior_engineer", "Engineering", "ELV & Smart Systems", "Kochi", "P13", "2019-09-02", "E4"],
  ["P17", "Aditi Rao", "Senior Engineer, Sustainability", "senior_engineer", "Engineering", "Sustainability", "Mumbai", "P04", "2020-02-17", "E4"],
  ["P18", "Nikhil Joshi", "Design Engineer, Mechanical", "design_engineer", "Engineering", "Mechanical", "Mumbai", "P05", "2021-07-12", "E2"],
  ["P19", "Zara Ahmed", "Design Engineer, Electrical", "design_engineer", "Engineering", "Electrical", "Dubai", "P14", "2022-01-24", "E2"],
  ["P20", "Manu Varghese", "Design Engineer, Electrical", "design_engineer", "Engineering", "Electrical", "Kochi", "P14", "2023-05-15", "E1"],
  ["P21", "Ibrahim Saleh", "Design Engineer, Public Health & Fire", "design_engineer", "Engineering", "Public Health & Fire", "Dubai", "P15", "2021-10-04", "E2"],
  ["P22", "Kavya Menon", "Design Engineer, Public Health & Fire", "design_engineer", "Engineering", "Public Health & Fire", "Kochi", "P15", "2023-02-06", "E1"],
  ["P23", "Tariq Aziz", "Design Engineer, ELV & Smart Systems", "design_engineer", "Engineering", "ELV & Smart Systems", "Riyadh", "P16", "2022-08-29", "E2"],
  ["P24", "Shreya Patil", "Design Engineer, Sustainability", "design_engineer", "Engineering", "Sustainability", "Mumbai", "P17", "2023-09-11", "E1"],
  ["P25", "Dev Anand", "Design Engineer, Mechanical", "design_engineer", "Engineering", "Mechanical", "Kochi", "P05", "2022-11-21", "E2"],
  ["P26", "Hanan Yousef", "Design Engineer, Mechanical", "design_engineer", "Engineering", "Mechanical", "Riyadh", "P05", "2024-01-08", "E1"],
  ["P27", "Ritu Bansal", "Business Development Executive", "business_development", "Business Development", "—", "Mumbai", "P07", "2021-03-15", "E3"],
  ["P28", "Karan Mehta", "HR Executive", "hr", "People & Culture", "—", "Mumbai", "P08", "2022-06-20", "E2"],
];

const SKILLS: Record<string, string[]> = {
  Mechanical: ["HVAC design", "Revit MEP", "Load calculation", "Chilled water"],
  Electrical: ["LV distribution", "Short-circuit studies", "Lighting design", "Revit MEP"],
  "Public Health & Fire": ["Hydraulic design", "Fire suppression", "NFPA 13/14", "Drainage"],
  "ELV & Smart Systems": ["Fire alarm", "BMS integration", "Structured cabling", "CCTV & access"],
  Sustainability: ["LEED / Estidama", "Energy modelling", "Daylight analysis", "Lifecycle cost"],
  "—": ["Stakeholder management", "Programme control", "Commercials"],
};

function buildPeople(): Person[] {
  return P.map(([id, name, title, role, department, discipline, office, managerId, joined, salaryBand], i) => ({
    id, name, title, role, department, discipline, office, managerId, joined, salaryBand,
    email: `${name.split(" ")[0].toLowerCase()}@seed.demo`,
    phone: `+971 5${(i * 7919) % 10}${String(1000000 + ((i * 104729) % 8999999)).slice(0, 7)}`.replace(/(\d{2})(\d{3})(\d{4})$/, "$1 $2 $3"),
    status: id === "P22" || id === "P18" ? "on_leave" : "active",
    leaveBalance: 8 + ((i * 5) % 16),
    skills: SKILLS[discipline] ?? SKILLS["—"],
  }));
}

function buildUsers(): User[] {
  const logins = ["P01", "P02", "P03", "P04", "P05", "P06", "P07", "P08"];
  return logins.map((pid, i) => {
    const p = P.find((x) => x[0] === pid)!;
    return {
      id: `U0${i + 1}`,
      personId: pid,
      email: `${p[1].split(" ")[0].toLowerCase()}@seed.demo`,
      password: p[3] === "master" ? "Master@2026" : "Seed@2026",
      role: p[3],
    };
  });
}

// ───────────────────────── clients ─────────────────────────
function buildClients(today: string): Client[] {
  const c = (id: string, name: string, sector: string, country: string, owner: string, sinceOff: number, health: Client["health"], contacts: Client["contacts"], summary: string): Client => ({
    id, name, sector, country, accountOwnerId: owner, since: addDays(today, -sinceOff), health, contacts, summary,
  });
  return [
    c("CL-01", "Harrowgate Developments", "Real estate", "UAE", "P07", 1700, "strong", [{ name: "Imran Siddiqui", title: "Head of Design", email: "imran.siddiqui@harrowgate.example" }, { name: "Claire Whitfield", title: "Project Director", email: "claire.whitfield@harrowgate.example" }], "Long-standing developer client. Two live mandates; values early coordination and clear sign-off trails."),
    c("CL-02", "Cobalt Bay Hospitality", "Hospitality", "UAE", "P07", 1100, "watch", [{ name: "Rashid Al Noor", title: "VP Development", email: "rashid.alnoor@cobaltbay.example" }], "Resort and staff-village mandates. Sensitive to programme slippage on the resort schematic stage."),
    c("CL-03", "Veridian Healthcare", "Healthcare", "India", "P27", 900, "steady", [{ name: "Dr. Anita Rao", title: "Director, Facilities", email: "anita.rao@veridian.example" }, { name: "Sameer Joshi", title: "Capital Projects Lead", email: "sameer.joshi@veridian.example" }], "Hospital group expanding across two countries. Strict infection-control and redundancy requirements."),
    c("CL-04", "Northline Retail Holdings", "Retail & logistics", "Saudi Arabia", "P07", 760, "steady", [{ name: "Khalid Al Harbi", title: "Head of Projects", email: "khalid.alharbi@northline.example" }], "Mall retrofit plus a distribution hub. Procurement-driven; tender packs must reconcile cleanly."),
    c("CL-05", "Solace Residences", "Residential", "India", "P27", 520, "strong", [{ name: "Leena Thomas", title: "Managing Director", email: "leena.thomas@solace.example" }], "Premium residential developer in Kerala; heritage quarter currently on hold pending approvals."),
    c("CL-06", "Ironwood Logistics", "Industrial", "India", "P27", 640, "watch", [{ name: "Gaurav Kulkarni", title: "Programme Manager", email: "gaurav.kulkarni@ironwood.example" }], "Phase II on site. Contractor-side RFIs have been running late; relationship needs attention."),
    c("CL-07", "Quillon Education Trust", "Education", "UAE", "P07", 430, "strong", [{ name: "Maryam Haddad", title: "Estates Director", email: "maryam.haddad@quillon.example" }], "School campus and STEM annex. Reference client for sustainability-led design."),
    c("CL-08", "Lantern Hill Hotels", "Hospitality", "India", "P27", 360, "steady", [{ name: "Arjun Nambiar", title: "Owner's Representative", email: "arjun.nambiar@lanternhill.example" }], "Boutique hotel; compact team, quick decisions."),
    c("CL-09", "Orrin Partners", "Commercial", "UAE", "P07", 300, "steady", [{ name: "Tobias Brandt", title: "Development Manager", email: "tobias.brandt@orrin.example" }, { name: "Salma Farouk", title: "Technical Advisor", email: "salma.farouk@orrin.example" }], "Waterfront offices in tender; metro plaza at initiation."),
    c("CL-10", "Fenwick & Rae Architects", "Architecture (partner)", "UK", "P02", 2000, "strong", [{ name: "Helena Rae", title: "Partner", email: "helena.rae@fenwickrae.example" }], "Long-term architect partner. Source of repeat introductions."),
  ];
}

// ───────────────────────── projects & stages ─────────────────────────
interface PDef {
  id: string; name: string; client: string; sector: string; office: Office; disc: Discipline[]; stage: number; status: ProjectStatus;
  pm: string; tl: string; team: string[]; feeCr: number; desc: string;
}
const PROJECTS: PDef[] = [
  { id: "PRJ-2401", name: "Harbour Point Mixed-Use Tower", client: "CL-01", sector: "Mixed-use", office: "Dubai", disc: ["Mechanical", "Electrical", "Public Health & Fire", "ELV & Smart Systems"], stage: 3, status: "on_track", pm: "P03", tl: "P04", team: ["P05", "P06", "P14", "P19", "P15", "P21"], feeCr: 6.4, desc: "52-storey mixed-use tower: residences, serviced apartments and retail podium. Full MEP and ELV scope." },
  { id: "PRJ-2402", name: "Cobalt Bay Resort & Spa", client: "CL-02", sector: "Hospitality", office: "Dubai", disc: ["Mechanical", "Public Health & Fire", "Sustainability"], stage: 2, status: "at_risk", pm: "P03", tl: "P12", team: ["P05", "P06", "P15", "P21", "P17", "P24"], feeCr: 3.8, desc: "320-key beachfront resort with spa and water-intensive leisure facilities. Pool plant and heat-recovery strategy under review." },
  { id: "PRJ-2403", name: "Veridian Cardiac Centre", client: "CL-03", sector: "Healthcare", office: "Mumbai", disc: ["Mechanical", "Electrical", "Public Health & Fire"], stage: 3, status: "delayed", pm: "P09", tl: "P11", team: ["P14", "P18", "P19", "P20", "P15"], feeCr: 4.9, desc: "240-bed cardiac hospital with hybrid theatres. Critical-power and pressure-cascade design." },
  { id: "PRJ-2404", name: "Northline Regional Mall Retrofit", client: "CL-04", sector: "Retail", office: "Riyadh", disc: ["Mechanical", "Electrical", "ELV & Smart Systems"], stage: 4, status: "on_track", pm: "P10", tl: "P04", team: ["P05", "P25", "P26", "P14", "P23"], feeCr: 2.6, desc: "Phased retrofit of an operating mall. Plant replacement without disrupting trading." },
  { id: "PRJ-2405", name: "Solace Riverside Residences", client: "CL-05", sector: "Residential", office: "Kochi", disc: ["Electrical", "Public Health & Fire", "ELV & Smart Systems"], stage: 1, status: "on_track", pm: "P09", tl: "P13", team: ["P16", "P22", "P25", "P20"], feeCr: 1.7, desc: "Three-tower riverside residential community with shared amenity deck." },
  { id: "PRJ-2406", name: "Ironwood Logistics Park – Phase II", client: "CL-06", sector: "Industrial", office: "Mumbai", disc: ["Electrical", "Public Health & Fire"], stage: 5, status: "at_risk", pm: "P09", tl: "P11", team: ["P14", "P20", "P15", "P22"], feeCr: 2.1, desc: "Phase II warehousing on site. Contractor RFIs and inspection backlog being managed weekly." },
  { id: "PRJ-2407", name: "Quillon International School Campus", client: "CL-07", sector: "Education", office: "Dubai", disc: ["Mechanical", "Electrical", "Sustainability"], stage: 2, status: "on_track", pm: "P03", tl: "P04", team: ["P05", "P06", "P17", "P24", "P16"], feeCr: 2.9, desc: "1,800-pupil campus targeting a high sustainability rating. Daylight and passive cooling studies drive layouts." },
  { id: "PRJ-2408", name: "Lantern Hill Boutique Hotel", client: "CL-08", sector: "Hospitality", office: "Kochi", disc: ["Mechanical", "Public Health & Fire"], stage: 3, status: "on_track", pm: "P09", tl: "P12", team: ["P15", "P22", "P05", "P25"], feeCr: 0.9, desc: "68-key heritage-adjacent boutique hotel. Compact plant; strong acoustic constraints." },
  { id: "PRJ-2409", name: "Orrin Waterfront Offices", client: "CL-09", sector: "Commercial", office: "Dubai", disc: ["Mechanical", "Electrical", "ELV & Smart Systems"], stage: 4, status: "at_risk", pm: "P03", tl: "P11", team: ["P14", "P19", "P05", "P06"], feeCr: 3.3, desc: "Grade-A office campus. Tender pack must be reconciled before bidder briefing." },
  { id: "PRJ-2410", name: "Veridian Day-Surgery Pavilion", client: "CL-03", sector: "Healthcare", office: "Riyadh", disc: ["Mechanical", "Public Health & Fire"], stage: 1, status: "on_track", pm: "P10", tl: "P12", team: ["P15", "P21", "P26", "P23"], feeCr: 1.2, desc: "Twelve-bay day-surgery pavilion. Concept options being priced." },
  { id: "PRJ-2411", name: "Harrowgate Data Hall Fit-out", client: "CL-01", sector: "Mission-critical", office: "Mumbai", disc: ["Mechanical", "Electrical", "ELV & Smart Systems"], stage: 0, status: "on_track", pm: "P09", tl: "P11", team: ["P14", "P19", "P16", "P23"], feeCr: 1.5, desc: "2 MW data hall fit-out with N+1 cooling. Scope and baseline in preparation." },
  { id: "PRJ-2412", name: "Cobalt Bay Staff Village", client: "CL-02", sector: "Residential", office: "Dubai", disc: ["Mechanical", "Electrical"], stage: 5, status: "on_track", pm: "P03", tl: "P04", team: ["P05", "P06", "P21"], feeCr: 0.6, desc: "Staff accommodation for the resort. On site; commissioning in progress." },
  { id: "PRJ-2413", name: "Northline Distribution Hub", client: "CL-04", sector: "Industrial", office: "Riyadh", disc: ["Electrical", "Public Health & Fire"], stage: 3, status: "delayed", pm: "P10", tl: "P11", team: ["P14", "P20", "P26"], feeCr: 1.8, desc: "Cold-chain distribution hub. Calculation pack waiting on revised client load schedule." },
  { id: "PRJ-2414", name: "Solace Heritage Quarter", client: "CL-05", sector: "Mixed-use", office: "Kochi", disc: ["Electrical", "ELV & Smart Systems"], stage: 2, status: "on_hold", pm: "P09", tl: "P13", team: ["P16", "P22", "P23"], feeCr: 1.1, desc: "Heritage-quarter regeneration. On hold pending municipal conservation approvals." },
  { id: "PRJ-2415", name: "Quillon STEM Annex", client: "CL-07", sector: "Education", office: "Mumbai", disc: ["Mechanical", "Electrical"], stage: 5, status: "completed", pm: "P09", tl: "P04", team: ["P05", "P18"], feeCr: 0.4, desc: "Delivered. Final commissioning certificates issued." },
  { id: "PRJ-2416", name: "Orrin Metro Station Plaza", client: "CL-09", sector: "Transport", office: "Dubai", disc: ["Mechanical", "Electrical", "Public Health & Fire"], stage: 0, status: "on_track", pm: "P03", tl: "P12", team: ["P15", "P21", "P06"], feeCr: 2.4, desc: "Interchange plaza above a metro station. Initiation underway following the won tender." },
];

function buildProjects(today: string, rand: () => number): Project[] {
  return PROJECTS.map((d) => {
    const cur = d.stage;
    const before = STAGE_DAYS.slice(0, cur).reduce((a, b) => a + b, 0);
    const frac = d.status === "completed" ? 1 : 0.35 + rand() * 0.45;
    let start = addDays(today, -Math.round(before + STAGE_DAYS[cur] * frac) - (d.status === "completed" ? 30 : 0));
    let cursor = start;
    const stages: StagePlan[] = STAGE_KEYS.map((k, i) => {
      const s = cursor;
      const slip = i === cur && (d.status === "delayed") ? 0 : 0;
      const due = addDays(s, STAGE_DAYS[i] + slip);
      cursor = due;
      let status: StagePlan["status"] = i < cur ? "done" : i === cur ? "active" : "upcoming";
      if (d.status === "completed") status = "done";
      if (i === cur && d.status === "on_hold") status = "blocked";
      const resp = i < 2 ? d.pm : d.team[i % d.team.length];
      const sp: StagePlan = {
        stage: k, status, start: s, due, responsibleId: i === 0 ? d.pm : i === 3 ? d.tl : resp, reviewerId: i < 2 ? d.tl : d.team.find((t) => P.find((p) => p[0] === t)?.[3] === "senior_engineer") ?? d.tl,
        deliverables: DELIVERABLES[k], criteria: CRITERIA[k],
      };
      if (status === "done") sp.completedAt = addDays(due, d.status === "delayed" ? 4 : -1);
      return sp;
    });
    // Delayed projects: the active stage's due date has already passed.
    if (d.status === "delayed" || d.status === "at_risk") {
      const a = stages[cur];
      const over = d.status === "delayed" ? 9 + Math.round(rand() * 6) : 2;
      const shift = diffDays(addDays(today, -over), a.due);
      a.due = addDays(today, d.status === "delayed" ? -over : 6);
      void shift;
    }
    start = stages[0].start;
    const end = stages[5].due;
    const ms = [
      { id: `${d.id}-M1`, name: "Baseline programme issued", date: addDays(start, 10), done: true },
      { id: `${d.id}-M2`, name: "Client concept sign-off", date: stages[1].due, done: cur > 1 || d.status === "completed" },
      { id: `${d.id}-M3`, name: "Schematic design approval", date: stages[2].due, done: cur > 2 || d.status === "completed" },
      { id: `${d.id}-M4`, name: "Tender issue", date: stages[4].due, done: cur > 4 || d.status === "completed" },
      { id: `${d.id}-M5`, name: "Commissioning sign-off", date: end, done: d.status === "completed" },
    ];
    return {
      id: d.id, name: d.name, clientId: d.client, sector: d.sector, office: d.office, disciplines: d.disc,
      stage: STAGE_KEYS[cur], status: d.status, pmId: d.pm, techLeadId: d.tl, teamIds: d.team, feeInr: Math.round(d.feeCr * 1e7),
      start, end, stages, milestones: ms, description: d.desc,
    };
  });
}

// ───────────────────────── tasks ─────────────────────────
function buildTasks(today: string, projects: Project[], rand: () => number): Task[] {
  const tasks: Task[] = [];
  let n = 1001;
  const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];
  const personRole = (id: string) => P.find((p) => p[0] === id)?.[3];
  for (const p of projects) {
    const curIdx = STAGE_KEYS.indexOf(p.stage);
    const workers = p.teamIds.filter((t) => personRole(t) === "design_engineer");
    const seniors = p.teamIds.filter((t) => personRole(t) === "senior_engineer");
    const assignable = workers.length ? workers : seniors.length ? seniors : [p.pmId];
    for (let si = 0; si <= curIdx; si++) {
      const stage = STAGE_KEYS[si];
      const plan = p.stages[si];
      const titles = TASKS_BY_STAGE[stage];
      const count = si < curIdx || p.status === "completed" ? 3 : 7;
      for (let k = 0; k < count; k++) {
        const isCurrent = si === curIdx && p.status !== "completed";
        const title = titles[(k + Math.floor(rand() * 3)) % titles.length];
        const assigneeId = pick(rand() < 0.2 && seniors.length ? seniors : assignable);
        const reviewerId = seniors.length ? pick(seniors) : p.techLeadId;
        let status: TaskStatus = "done";
        let due: string;
        let completedAt: string | undefined;
        const spanDays = Math.max(7, diffDays(plan.due, plan.start));
        if (!isCurrent) {
          due = addDays(plan.start, 4 + Math.floor((spanDays - 6) * ((k + 1) / (count + 0.5))));
          completedAt = addDays(due, Math.floor(rand() * 5) - 3);
        } else {
          const r = rand();
          status = r < 0.28 ? "done" : r < 0.5 ? "in_progress" : r < 0.66 ? "in_review" : r < 0.88 ? "todo" : "blocked";
          if (p.status === "on_hold") status = k % 3 === 0 ? "done" : "blocked";
          if (status === "done") {
            due = addDays(today, -Math.floor(rand() * 40) - 2);
            completedAt = addDays(due, Math.floor(rand() * 4) - 2);
          } else {
            const lateBias = p.status === "delayed" ? 0.5 : p.status === "at_risk" ? 0.3 : 0.12;
            due = rand() < lateBias ? addDays(today, -1 - Math.floor(rand() * 12)) : addDays(today, Math.floor(rand() * 30) - 1);
          }
        }
        const est = 8 + Math.floor(rand() * 10) * 4;
        const created = addDays(due, -(8 + Math.floor(rand() * 20)));
        tasks.push({
          id: `TSK-${n++}`, projectId: p.id, stage, title, description: `${title} for ${p.name}. Output feeds the "${plan.deliverables[k % plan.deliverables.length]}" deliverable.`,
          assigneeId, reviewerId, status, priority: pick<Priority>(["low", "medium", "medium", "high", "high", "critical"]),
          created: created > today ? today : created, due, completedAt, estimateHrs: est,
          loggedHrs: status === "done" ? Math.round(est * (0.8 + rand() * 0.5)) : status === "todo" ? 0 : Math.round(est * rand() * 0.8),
          source: { type: "manual" }, comments: [],
        });
      }
    }
  }
  return tasks;
}

// ───────────────────────── approvals ─────────────────────────
function buildApprovals(today: string, projects: Project[], tasks: Task[], rand: () => number): Approval[] {
  void tasks;
  const out: Approval[] = [];
  let n = 201;
  const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];
  const roleOf = (id: string) => P.find((p) => p[0] === id)?.[3] as Role;
  const chainFor = (p: Project): ChainTier[] => {
    const makers = p.teamIds.filter((t) => roleOf(t) === "design_engineer");
    const seniors = p.teamIds.filter((t) => roleOf(t) === "senior_engineer");
    return [
      { tier: 1, role: "design_engineer", label: "Prepared by", assigneeId: makers[0] ?? seniors[0] ?? p.pmId, status: "waiting" },
      { tier: 2, role: "senior_engineer", label: "Technical check", assigneeId: seniors[0] ?? p.techLeadId, status: "waiting" },
      { tier: 3, role: "technical_lead", label: "Technical sign-off", assigneeId: p.techLeadId, status: "waiting" },
      { tier: 4, role: "project_manager", label: "Release & client issue", assigneeId: p.pmId, status: "waiting" },
    ];
  };
  const ev = (at: string, actorId: string, action: Approval["events"][number]["action"], tier?: number, comment?: string) => ({ id: `E${Math.floor(rand() * 1e9)}`, at: `${at}T${String(8 + Math.floor(rand() * 9)).padStart(2, "0")}:${String(Math.floor(rand() * 60)).padStart(2, "0")}:00Z`, actorId, action, tier, comment });

  // Historical, fully released approvals — drive the cycle-time analytics.
  for (const p of projects) {
    const curIdx = STAGE_KEYS.indexOf(p.stage);
    for (let si = 0; si <= curIdx; si++) {
      const plan = p.stages[si];
      const count = si < curIdx || p.status === "completed" ? 2 : 1;
      for (let k = 0; k < count; k++) {
        const chain = chainFor(p);
        const rejected = rand() < 0.28;
        const submitted = addDays(plan.start, 6 + Math.floor(rand() * Math.max(3, diffDays(plan.due, plan.start) - 12)));
        if (submitted > addDays(today, -3)) continue;
        const events = [ev(submitted, chain[0].assigneeId, "submitted", 1)];
        let t = submitted;
        let rev = 0;
        if (rejected) {
          t = addDays(t, 1 + Math.floor(rand() * 3));
          events.push(ev(t, chain[1].assigneeId, "rejected", 2, "Calculation basis inconsistent with design brief. Revise and resubmit."));
          t = addDays(t, 2 + Math.floor(rand() * 3));
          events.push(ev(t, chain[0].assigneeId, "resubmitted", 1));
          rev = 1;
        }
        for (const tier of [2, 3, 4] as const) {
          t = addDays(t, 1 + Math.floor(rand() * 3));
          events.push(ev(t, chain[tier - 1].assigneeId, tier === 4 ? "released" : "approved", tier));
        }
        if (t > today) continue;
        chain.forEach((c) => { c.status = "approved"; c.at = t; });
        out.push({
          id: `APR-${n++}`, projectId: p.id, stage: STAGE_KEYS[si], title: plan.deliverables[k % plan.deliverables.length], makerId: chain[0].assigneeId,
          revision: rev, status: "released", currentTier: null, chain, submittedAt: `${submitted}T09:00:00Z`, due: addDays(submitted, 8), releasedAt: `${t}T15:00:00Z`,
          escalated: false, events, lineComments: rejected ? [{ id: `LC${n}`, ref: "Sheet 4 · Note 2", text: "Diversity factor not justified in the design basis.", byId: chain[1].assigneeId, at: `${addDays(submitted, 2)}T10:00:00Z`, resolved: true }] : [],
        });
      }
    }
  }

  // Active approvals — the live queue. Crafted so each role has something real to do.
  type Act = { p: string; title: string; tier: 2 | 3 | 4 | 1; rej?: boolean; esc?: boolean; dueOff: number; subOff: number; maker?: string; comment?: string };
  const active: Act[] = [
    { p: "PRJ-2401", title: "Detailed calculation pack – chilled water", tier: 2, dueOff: 2, subOff: -2, maker: "P06" },
    { p: "PRJ-2401", title: "Equipment schedules – HVAC plant", tier: 3, dueOff: 1, subOff: -5 },
    { p: "PRJ-2401", title: "Coordinated BIM model – podium levels", tier: 4, dueOff: -1, subOff: -9, esc: true },
    { p: "PRJ-2402", title: "System architecture schematics – pool plant", tier: 1, rej: true, dueOff: 3, subOff: -6, maker: "P06", comment: "Heat-recovery loop omitted from the schematic. Add and resubmit with revised load table." },
    { p: "PRJ-2402", title: "Preliminary calculations – domestic hot water", tier: 2, dueOff: 4, subOff: -1, maker: "P21" },
    { p: "PRJ-2403", title: "Detailed calculation pack – critical power", tier: 3, dueOff: -3, subOff: -11, esc: true },
    { p: "PRJ-2403", title: "Detailed drawing set – theatre suite", tier: 2, dueOff: -1, subOff: -7, maker: "P19" },
    { p: "PRJ-2404", title: "Technical specifications – plant replacement", tier: 4, dueOff: 2, subOff: -4 },
    { p: "PRJ-2404", title: "Bills of quantities – electrical", tier: 2, dueOff: 5, subOff: -1, maker: "P26" },
    { p: "PRJ-2407", title: "Schematic layouts – classroom blocks", tier: 3, dueOff: 2, subOff: -3, maker: "P06" },
    { p: "PRJ-2409", title: "Tender drawing pack – tower A", tier: 4, dueOff: 1, subOff: -6 },
    { p: "PRJ-2409", title: "Bid evaluation criteria", tier: 2, dueOff: 6, subOff: 0, maker: "P06" },
    { p: "PRJ-2406", title: "Site inspection report – warehouse 3", tier: 3, dueOff: 0, subOff: -4 },
    { p: "PRJ-2412", title: "Commissioning sign-off – block B", tier: 4, dueOff: 3, subOff: -2 },
    { p: "PRJ-2413", title: "Detailed calculation pack – cold-chain loads", tier: 1, rej: true, dueOff: -2, subOff: -13, comment: "Awaiting revised client load schedule before the calculation can be corrected." },
  ];
  for (const a of active) {
    const p = projects.find((x) => x.id === a.p)!;
    const chain = chainFor(p);
    if (a.maker) chain[0].assigneeId = a.maker;
    const sub = addDays(today, a.subOff);
    const events = [ev(sub, chain[0].assigneeId, "submitted", 1)];
    chain[0].status = "approved";
    chain[0].at = sub;
    let currentTier: Approval["currentTier"] = a.tier;
    let status: Approval["status"] = "in_review";
    if (a.rej) {
      status = "rejected";
      currentTier = 1;
      chain[1].status = "rejected";
      chain[1].comment = a.comment;
      chain[1].at = addDays(sub, 2);
      events.push(ev(addDays(sub, 2), chain[1].assigneeId, "rejected", 2, a.comment));
    } else {
      for (let t = 2; t < a.tier; t++) {
        chain[t - 1].status = "approved";
        chain[t - 1].at = addDays(sub, t - 1);
        events.push(ev(addDays(sub, t - 1), chain[t - 1].assigneeId, "approved", t));
      }
      chain[a.tier - 1].status = "pending";
    }
    const esc = !!a.esc;
    if (esc) events.push(ev(addDays(a.dueOff < 0 ? addDays(today, a.dueOff) : today, 2), "P02", "escalated", a.tier, "Auto-escalated: approval overdue."));
    out.push({
      id: `APR-${n++}`, projectId: p.id, stage: p.stage, title: a.title, makerId: chain[0].assigneeId, revision: a.rej ? 0 : pick([0, 0, 1]),
      status, currentTier, chain, submittedAt: `${sub}T09:30:00Z`, due: addDays(today, a.dueOff), escalated: esc, escalatedToId: esc ? (a.tier === 4 ? "P02" : chain[a.tier].assigneeId) : undefined,
      events, lineComments: a.rej ? [{ id: `LC${n}`, ref: "Sheet 3 · Line 12", text: a.comment ?? "Revise.", byId: chain[1].assigneeId, at: `${addDays(sub, 2)}T11:00:00Z`, resolved: false }] : [],
    });
  }
  return out;
}

// ───────────────────────── emails & extracted actions ─────────────────────────
interface TDef { id: string; proj: string; subject: string; contact: string; inbox: string; off: number; msgs: { out?: boolean; body: string }[]; actions: { text: string; quote: string; deliverable: string; owner: string; due: number; conf: number; status: ExtractedAction["status"]; msg: number }[] }
const THREADS: TDef[] = [
  { id: "THR-301", proj: "PRJ-2401", subject: "Podium chilled-water riser – revised architect levels", contact: "imran.siddiqui@harrowgate.example", inbox: "harbourpoint@seed.demo", off: -2, msgs: [
    { body: "Hi team, architect has moved the podium transfer level by 450 mm. Please confirm riser routing still clears the transfer beam and send us the updated riser diagram by next Thursday." },
    { out: true, body: "Thanks Imran, we will check the clearance today. Faisal will update the riser diagram and Meera will review it." },
    { body: "Great. Also we agreed on the call that the plantroom louvre sizes would be frozen at this issue. Please confirm in writing." },
  ], actions: [
    { text: "Issue updated chilled-water riser diagram reflecting revised podium levels", quote: "send us the updated riser diagram by next Thursday", deliverable: "Coordinated BIM model", owner: "P06", due: 5, conf: 0.93, status: "published", msg: 0 },
    { text: "Confirm podium transfer-beam clearance for riser routing", quote: "confirm riser routing still clears the transfer beam", deliverable: "Coordinated BIM model", owner: "P05", due: 2, conf: 0.88, status: "pending_review", msg: 0 },
    { text: "Confirm in writing that plantroom louvre sizes are frozen at this issue", quote: "plantroom louvre sizes would be frozen at this issue. Please confirm in writing", deliverable: "Equipment schedules", owner: "P03", due: 3, conf: 0.62, status: "pending_review", msg: 2 },
  ] },
  { id: "THR-302", proj: "PRJ-2402", subject: "Pool plant – heat recovery and DHW strategy", contact: "rashid.alnoor@cobaltbay.example", inbox: "cobaltbay@seed.demo", off: -1, msgs: [
    { body: "We are concerned about the schematic programme. Operator now wants heat recovery from the spa chillers to feed the pool. Can SEED confirm feasibility and the impact on programme by Monday? Also please share the DHW load assumptions." },
    { out: true, body: "Understood Rashid. We will assess feasibility and revert with a programme impact note." },
  ], actions: [
    { text: "Assess heat recovery from spa chillers to pool and report programme impact", quote: "confirm feasibility and the impact on programme by Monday", deliverable: "Preliminary calculations", owner: "P05", due: 4, conf: 0.9, status: "confirmed", msg: 0 },
    { text: "Share domestic hot-water load assumptions with the client", quote: "please share the DHW load assumptions", deliverable: "Preliminary calculations", owner: "P21", due: 4, conf: 0.71, status: "pending_review", msg: 0 },
  ] },
  { id: "THR-303", proj: "PRJ-2403", subject: "Critical power – generator redundancy query", contact: "sameer.joshi@veridian.example", inbox: "cardiac@seed.demo", off: -3, msgs: [
    { body: "Our infection-control consultant requires N+1 on the OT air handling and the hybrid theatre UPS. Please confirm if the current design reflects this. We need your response before the governance board on the 12th." },
    { out: true, body: "Confirming receipt. Suresh will review the critical-power basis and respond." },
    { body: "Following up — the board date has not moved. A clear statement of redundancy per theatre would help." },
  ], actions: [
    { text: "Respond on N+1 redundancy for OT air handling and hybrid theatre UPS", quote: "requires N+1 on the OT air handling and the hybrid theatre UPS", deliverable: "Detailed calculation pack", owner: "P11", due: -1, conf: 0.94, status: "published", msg: 0 },
    { text: "Provide redundancy statement per theatre before the governance board", quote: "A clear statement of redundancy per theatre would help", deliverable: "Detailed calculation pack", owner: "P14", due: 2, conf: 0.58, status: "pending_review", msg: 2 },
  ] },
  { id: "THR-304", proj: "PRJ-2404", subject: "Bid pack – plant replacement phasing", contact: "khalid.alharbi@northline.example", inbox: "mallretrofit@seed.demo", off: -4, msgs: [
    { body: "Please make sure the tender specification carries the phasing constraint — no plant outage in trading hours. Procurement wants the BoQ split by phase before issue." },
    { out: true, body: "Noted. We will split the BoQ by phase." },
  ], actions: [
    { text: "Add trading-hours outage restriction to the tender specification", quote: "the tender specification carries the phasing constraint — no plant outage in trading hours", deliverable: "Technical specifications", owner: "P05", due: 3, conf: 0.95, status: "published", msg: 0 },
    { text: "Split bills of quantities by construction phase before issue", quote: "Procurement wants the BoQ split by phase before issue", deliverable: "Bills of quantities", owner: "P26", due: 5, conf: 0.91, status: "confirmed", msg: 0 },
  ] },
  { id: "THR-305", proj: "PRJ-2406", subject: "RFI backlog – warehouse 3 sprinkler tests", contact: "gaurav.kulkarni@ironwood.example", inbox: "ironwood@seed.demo", off: 0, msgs: [
    { body: "Contractor says hydrant pressure tests on warehouse 3 are blocked until SEED responds to RFI-58 and RFI-61. Can your site team clear both this week? We also need the as-built markups reviewed." },
  ], actions: [
    { text: "Respond to RFI-58 and RFI-61 on warehouse 3 hydrant pressure tests", quote: "SEED responds to RFI-58 and RFI-61", deliverable: "RFI responses", owner: "P22", due: 3, conf: 0.9, status: "pending_review", msg: 0 },
    { text: "Review as-built markups for warehouse 3", quote: "We also need the as-built markups reviewed", deliverable: "Site inspection reports", owner: "P15", due: 6, conf: 0.67, status: "pending_review", msg: 0 },
  ] },
  { id: "THR-306", proj: "PRJ-2407", subject: "Daylight study and passive cooling options", contact: "maryam.haddad@quillon.example", inbox: "quillon@seed.demo", off: -5, msgs: [
    { body: "Trustees liked the courtyard concept. Could SEED prepare a short daylight and passive-cooling comparison for the next trustee meeting? Aditi mentioned this was possible." },
    { out: true, body: "Yes, Aditi will prepare it with Shreya. We will share a draft ahead of the meeting." },
  ], actions: [
    { text: "Prepare daylight and passive-cooling comparison for trustee meeting", quote: "prepare a short daylight and passive-cooling comparison for the next trustee meeting", deliverable: "Preliminary calculations", owner: "P17", due: 8, conf: 0.92, status: "confirmed", msg: 0 },
  ] },
  { id: "THR-307", proj: "PRJ-2409", subject: "Tender reconciliation – BoQ vs drawings", contact: "salma.farouk@orrin.example", inbox: "orrin@seed.demo", off: -1, msgs: [
    { body: "Our QS found a mismatch between the BoQ and tender drawings for the tower A plantroom. We would like a reconciled set before the bidder briefing on the 20th." },
  ], actions: [
    { text: "Reconcile tower A plantroom BoQ with tender drawings before bidder briefing", quote: "a reconciled set before the bidder briefing", deliverable: "Tender drawing pack", owner: "P14", due: 2, conf: 0.89, status: "pending_review", msg: 0 },
  ] },
  { id: "THR-308", proj: "PRJ-2413", subject: "Revised cold-chain load schedule", contact: "khalid.alharbi@northline.example", inbox: "hub@seed.demo", off: -6, msgs: [
    { body: "Revised load schedule attached — chiller loads increased by about 15%. We will need an updated electrical calculation pack. Sorry for the delay on our side." },
    { out: true, body: "Received. We will rework the calculation pack and confirm the programme effect." },
  ], actions: [
    { text: "Rework electrical calculation pack for revised cold-chain loads", quote: "We will need an updated electrical calculation pack", deliverable: "Detailed calculation pack", owner: "P20", due: 6, conf: 0.9, status: "confirmed", msg: 0 },
    { text: "Confirm programme effect of the revised load schedule", quote: "confirm the programme effect", deliverable: "Detailed calculation pack", owner: "P10", due: 2, conf: 0.55, status: "pending_review", msg: 1 },
  ] },
  { id: "THR-309", proj: "PRJ-2408", subject: "Acoustic limits for rooftop plant", contact: "arjun.nambiar@lanternhill.example", inbox: "lanternhill@seed.demo", off: -7, msgs: [
    { body: "Guests in the top floor suites must not hear the rooftop plant. Please document the acoustic criteria you are designing to and share the attenuator selections." },
  ], actions: [
    { text: "Document acoustic design criteria for rooftop plant", quote: "document the acoustic criteria you are designing to", deliverable: "Detailed calculation pack", owner: "P05", due: 4, conf: 0.87, status: "rejected", msg: 0 },
    { text: "Share attenuator selections for rooftop plant", quote: "share the attenuator selections", deliverable: "Equipment schedules", owner: "P25", due: 7, conf: 0.84, status: "confirmed", msg: 0 },
  ] },
  { id: "THR-310", proj: "PRJ-2411", subject: "Data hall – cooling concept and baseline programme", contact: "claire.whitfield@harrowgate.example", inbox: "datahall@seed.demo", off: -2, msgs: [
    { body: "Kicking off. We would like a baseline programme and responsibility matrix in the first fortnight. Also — can we agree who at SEED owns the cooling concept?" },
  ], actions: [
    { text: "Issue baseline programme and responsibility matrix", quote: "a baseline programme and responsibility matrix in the first fortnight", deliverable: "Baseline programme", owner: "P09", due: 8, conf: 0.93, status: "pending_review", msg: 0 },
    { text: "Name the SEED owner of the cooling concept", quote: "agree who at SEED owns the cooling concept", deliverable: "Team & responsibility matrix", owner: "P11", due: 4, conf: 0.52, status: "pending_review", msg: 0 },
  ] },
];

function buildThreads(today: string, projects: Project[], tasks: Task[], rand: () => number): { threads: Thread[]; actions: ExtractedAction[]; tasks: Task[] } {
  const threads: Thread[] = [];
  const actions: ExtractedAction[] = [];
  const extra: Task[] = [];
  let a = 501;
  let t = 3001;
  for (const d of THREADS) {
    const p = projects.find((x) => x.id === d.proj)!;
    const last = addDays(today, d.off);
    const msgs = d.msgs.map((m, i) => ({
      id: `${d.id}-M${i + 1}`,
      from: m.out ? `${P.find((x) => x[0] === p.pmId)![1].toLowerCase().replace(" ", ".")}@seed.demo` : d.contact,
      to: m.out ? [d.contact] : [d.inbox],
      at: `${addDays(last, -(d.msgs.length - 1 - i))}T${String(7 + Math.floor(rand() * 10)).padStart(2, "0")}:${String(10 + Math.floor(rand() * 40))}:00Z`,
      body: m.body,
    }));
    threads.push({ id: d.id, projectId: p.id, clientId: p.clientId, subject: d.subject, inbox: d.inbox, lastAt: msgs[msgs.length - 1].at, messages: msgs });
    for (const ac of d.actions) {
      const id = `ACT-${a++}`;
      const act: ExtractedAction = {
        id, threadId: d.id, messageId: msgs[Math.min(ac.msg, msgs.length - 1)].id, projectId: p.id, text: ac.text, quote: ac.quote, deliverable: ac.deliverable,
        proposedOwnerId: ac.owner, dueDate: addDays(today, ac.due), confidence: ac.conf, status: ac.status, extractedAt: msgs[Math.min(ac.msg, msgs.length - 1)].at,
      };
      if (ac.status !== "pending_review") { act.reviewedById = p.pmId; act.reviewedAt = addDays(act.extractedAt.slice(0, 10), 1) + "T10:00:00Z"; }
      if (ac.status === "published") {
        const taskId = `TSK-${t++}`;
        act.taskId = taskId;
        extra.push({
          id: taskId, projectId: p.id, stage: p.stage, title: ac.text, description: `Extracted from client email "${d.subject}". Quote: "${ac.quote}".`, assigneeId: ac.owner,
          reviewerId: p.techLeadId, status: ac.due < 0 ? "in_progress" : "todo", priority: "high", created: addDays(today, d.off), due: act.dueDate, estimateHrs: 12, loggedHrs: 2,
          source: { type: "email", threadId: d.id, actionId: id }, comments: [],
        });
      }
      actions.push(act);
    }
  }
  return { threads, actions, tasks: [...tasks, ...extra] };
}

// ───────────────────────── leads ─────────────────────────
function buildLeads(today: string, rand: () => number): Lead[] {
  type L = [string, string, string, string, string, string, Lead["source"], LeadStage, number, number, string, number, number, Office, string?];
  // id, title, company, clientId, contact, sector, source, stage, valueCr, prob, owner, createdAgo, closeIn, office
  const rows: L[] = [
    ["LD-101", "Marina Crest Residences – MEP design", "Harrowgate Developments", "CL-01", "Imran Siddiqui", "Residential", "Repeat client", "negotiation", 5.2, 70, "P07", 62, 12, "Dubai"],
    ["LD-102", "Palm Terrace Hotel – full services", "Cobalt Bay Hospitality", "CL-02", "Rashid Al Noor", "Hospitality", "Repeat client", "proposal", 3.4, 45, "P07", 41, 25, "Dubai"],
    ["LD-103", "Veridian Oncology Wing", "Veridian Healthcare", "CL-03", "Dr. Anita Rao", "Healthcare", "Repeat client", "qualified", 4.1, 35, "P27", 28, 45, "Mumbai"],
    ["LD-104", "Al Sahel Business Park", "Sahel Estates", "", "Nadia Bakr", "Commercial", "Tender portal", "proposal", 2.8, 40, "P07", 36, 18, "Riyadh"],
    ["LD-105", "Greenfield Campus Phase 3", "Quillon Education Trust", "CL-07", "Maryam Haddad", "Education", "Repeat client", "new", 1.9, 20, "P07", 6, 60, "Dubai"],
    ["LD-106", "Kochi Tech Park Block C", "Backwater Realty", "", "Thomas Kurian", "Commercial", "Website enquiry", "new", 1.3, 15, "P27", 9, 75, "Kochi"],
    ["LD-107", "Orrin Metro Station Plaza", "Orrin Partners", "CL-09", "Tobias Brandt", "Transport", "Architect partner", "won", 2.4, 100, "P07", 118, -22, "Dubai"],
    ["LD-108", "Skyline Hospital Annex", "Meridian Care", "", "Dr. Faris Haddad", "Healthcare", "Architect partner", "lost", 2.2, 0, "P27", 150, -70, "Riyadh"],
    ["LD-109", "Harrowgate Data Hall Fit-out", "Harrowgate Developments", "CL-01", "Claire Whitfield", "Mission-critical", "Repeat client", "won", 1.5, 100, "P07", 95, -48, "Mumbai"],
    ["LD-110", "Coral Reef Villas", "Azure Coast Homes", "", "Mina Said", "Residential", "Referral", "qualified", 1.1, 30, "P27", 20, 50, "Dubai"],
    ["LD-111", "Textile Quarter Regeneration", "Mill Lane Trust", "", "Prakash Nene", "Mixed-use", "Architect partner", "negotiation", 3.9, 60, "P07", 70, 15, "Mumbai"],
    ["LD-112", "Northline Regional Mall – Phase 2", "Northline Retail Holdings", "CL-04", "Khalid Al Harbi", "Retail", "Repeat client", "proposal", 2.3, 50, "P07", 33, 22, "Riyadh"],
    ["LD-113", "Riverside Convention Hotel", "Lotus Hospitality", "", "Anil Bhatia", "Hospitality", "Tender portal", "lost", 3.0, 0, "P27", 130, -40, "Mumbai"],
    ["LD-114", "Desert Rose Wellness Retreat", "Sandrose Holdings", "", "Layla Qasim", "Hospitality", "Referral", "new", 2.0, 15, "P07", 3, 80, "Dubai"],
  ];
  return rows.map((r) => {
    const [id, title, company, clientId, contactName, sector, source, stage, v, prob, owner, ago, closeIn, office] = r;
    const created = addDays(today, -ago);
    const closed = stage === "won" || stage === "lost";
    return {
      id, title, company, clientId: clientId || undefined, contactName, contactEmail: `${contactName.toLowerCase().replace(/[^a-z ]/g, "").replace(/ +/g, ".")}@${company.toLowerCase().replace(/[^a-z]/g, "").slice(0, 12)}.example`,
      sector, source, stage, valueInr: Math.round(v * 1e7), probability: prob, ownerId: owner, created, expectedClose: addDays(today, closeIn), closedAt: closed ? addDays(today, closeIn) : undefined, office,
      convertedProjectId: id === "LD-107" ? "PRJ-2416" : id === "LD-109" ? "PRJ-2411" : undefined,
    } as Lead;
  }).map((l) => { void rand; return l; });
}

// ───────────────────────── HR ─────────────────────────
function buildLeaves(today: string): Leave[] {
  const l = (id: string, pid: string, type: Leave["type"], f: number, days: number, status: Leave["status"], reason: string): Leave => ({
    id, personId: pid, type, from: addDays(today, f), to: addDays(today, f + days - 1), days, status, reason, requestedAt: addDays(today, Math.min(f, 0) - 6) + "T09:00:00Z", decidedById: status === "pending" ? undefined : "P08",
  });
  return [
    l("LV-01", "P06", "Annual", 12, 5, "pending", "Family wedding in Kochi"),
    l("LV-02", "P19", "Annual", 20, 8, "pending", "Annual travel"),
    l("LV-03", "P22", "Sick", -2, 4, "approved", "Recovering from surgery"),
    l("LV-04", "P18", "Annual", -1, 10, "approved", "Annual leave"),
    l("LV-05", "P14", "Annual", 30, 6, "pending", "Home visit"),
    l("LV-06", "P25", "Compassionate", -20, 3, "approved", "Family bereavement"),
    l("LV-07", "P24", "Annual", 45, 5, "pending", "Exam leave"),
    l("LV-08", "P05", "Annual", 60, 7, "approved", "Annual leave"),
    l("LV-09", "P20", "Unpaid", 15, 3, "declined", "Personal travel during tender deadline"),
  ];
}
export const COURSES = [
  "Revit MEP Advanced", "ISO 19650 Information Management", "Fire & Life Safety Codes (NFPA 72)", "LEED Green Associate",
  "Maker-Checker Practice at SEED", "HVAC Load Calculation (HAP / IES)", "Health & Safety on Site", "Electrical Design to IEC 60364", "Project Controls Fundamentals",
];
function buildTrainings(today: string): Training[] {
  const t = (id: string, pid: string, course: string, status: Training["status"], due: number): Training => ({ id, personId: pid, course, status, due: addDays(today, due), completedAt: status === "completed" ? addDays(today, due - 3) : undefined });
  return [
    t("TR-01", "P06", "Maker-Checker Practice at SEED", "in_progress", 14), t("TR-02", "P06", "HVAC Load Calculation (HAP / IES)", "completed", -30),
    t("TR-03", "P20", "Electrical Design to IEC 60364", "enrolled", 40), t("TR-04", "P22", "Fire & Life Safety Codes (NFPA 72)", "in_progress", 21),
    t("TR-05", "P24", "LEED Green Associate", "in_progress", 35), t("TR-06", "P26", "Revit MEP Advanced", "enrolled", 28),
    t("TR-07", "P18", "Maker-Checker Practice at SEED", "completed", -12), t("TR-08", "P25", "Health & Safety on Site", "completed", -50),
    t("TR-09", "P05", "ISO 19650 Information Management", "completed", -75), t("TR-10", "P03", "Project Controls Fundamentals", "completed", -90),
    t("TR-11", "P14", "Maker-Checker Practice at SEED", "completed", -20), t("TR-12", "P21", "Fire & Life Safety Codes (NFPA 72)", "enrolled", 30),
    t("TR-13", "P23", "Maker-Checker Practice at SEED", "enrolled", 12), t("TR-14", "P19", "Electrical Design to IEC 60364", "in_progress", 18),
  ];
}

function buildNotes(today: string): Note[] {
  const n = (id: string, entity: Note["entity"], entityId: string, author: string, ago: number, text: string): Note => ({ id, entity, entityId, authorId: author, at: addDays(today, -ago) + "T11:00:00Z", text });
  return [
    n("N-01", "client", "CL-02", "P07", 9, "Rashid asked for a fortnightly programme digest on the resort. Agreed to send every other Monday."),
    n("N-02", "client", "CL-06", "P27", 14, "Escalation call with Gaurav — RFI turnaround is the main concern. Priya Nair to take weekly RFI review."),
    n("N-03", "client", "CL-01", "P07", 30, "Harrowgate is considering a third mandate in Q2. Keep warm; invite to architect partner evening."),
    n("N-04", "lead", "LD-101", "P07", 6, "Client wants fee reduced by 4% in exchange for a 6-month programme commitment. Sent counter."),
    n("N-05", "lead", "LD-111", "P07", 12, "Site visit completed; trust requires heritage-compliance experience. Prepared references."),
    n("N-06", "project", "PRJ-2403", "P09", 5, "Programme re-baselined with client; calculation pack is the critical path. Weekly check-in with Suresh."),
    n("N-07", "person", "P06", "P08", 40, "Strong first-year review. Candidate for senior track after completing maker-checker training."),
  ];
}

// ───────────────────────── AI usage & audit ─────────────────────────
function buildAiUsage(today: string, rand: () => number, users: User[]): Db["aiUsage"] {
  const rows: Db["aiUsage"] = [];
  const dep: Record<Role, Department> = { master: "Management", management: "Management", project_manager: "Engineering", technical_lead: "Engineering", senior_engineer: "Engineering", design_engineer: "Engineering", business_development: "Business Development", hr: "People & Culture" };
  const weight: Record<Role, number> = { master: 0.4, management: 0.6, project_manager: 1.4, technical_lead: 1.1, senior_engineer: 1.0, design_engineer: 0.9, business_development: 0.8, hr: 0.5 };
  let n = 1;
  for (let d = 150; d >= 0; d--) {
    const date = addDays(today, -d);
    const dow = new Date(date + "T00:00:00Z").getUTCDay();
    if (dow === 5 || dow === 6) continue;
    for (const u of users) {
      if (rand() > 0.7) continue;
      const q = 1 + Math.floor(rand() * 6 * weight[u.role]);
      rows.push({ id: `AI-${n++}`, date, department: dep[u.role], personId: u.personId, tokensIn: Math.round(q * (4000 + rand() * 9000)), tokensOut: Math.round(q * (500 + rand() * 1500)), queries: q, model: "claude-sonnet-5-5" });
    }
  }
  return rows;
}

function buildAudit(today: string, users: User[], rand: () => number): AuditEvent[] {
  const events: AuditEvent[] = [];
  const acts: [string, string, string, string][] = [
    ["sign_in", "session", "", "Signed in"], ["approval.approve", "approval", "APR-2", "Approved tier 2 technical check"], ["task.update", "task", "TSK-1", "Moved task to In review"],
    ["email.confirm", "action", "ACT-5", "Confirmed extracted action"], ["lead.update", "lead", "LD-1", "Moved lead to Proposal"], ["leave.decide", "leave", "LV-0", "Approved leave request"],
    ["config.edit", "workflow", "chains", "Changed escalation window to 2 days"], ["assistant.query", "assistant", "", "Asked the assistant a question"],
  ];
  let n = 1;
  for (let i = 0; i < 70; i++) {
    const u = users[Math.floor(rand() * users.length)];
    const a = acts[Math.floor(rand() * acts.length)];
    events.push({ id: `AU-${n++}`, at: `${addDays(today, -Math.floor(rand() * 30))}T${String(6 + Math.floor(rand() * 13)).padStart(2, "0")}:${String(Math.floor(rand() * 60)).padStart(2, "0")}:00Z`, actorId: u.personId, role: u.role, action: a[0], entity: a[1], entityId: a[2], detail: a[3] });
  }
  return events.sort((x, y) => (x.at < y.at ? 1 : -1));
}

/** Fresh six-stage plan for a newly created project (used when a lead is converted). */
export function newStagePlans(start: string, pmId: string, techLeadId: string, team: string[]): { stages: StagePlan[]; end: string; milestones: Project["milestones"] } {
  let cursor = start;
  const stages: StagePlan[] = STAGE_KEYS.map((k, i) => {
    const s = cursor;
    const due = addDays(s, STAGE_DAYS[i]);
    cursor = due;
    return {
      stage: k, status: i === 0 ? "active" : "upcoming", start: s, due, responsibleId: i < 2 ? pmId : i === 3 ? techLeadId : team[0] ?? pmId, reviewerId: techLeadId,
      deliverables: DELIVERABLES[k], criteria: CRITERIA[k],
    };
  });
  return {
    stages, end: cursor,
    milestones: [
      { id: "M1", name: "Baseline programme issued", date: addDays(start, 10), done: false },
      { id: "M2", name: "Client concept sign-off", date: stages[1].due, done: false },
      { id: "M3", name: "Schematic design approval", date: stages[2].due, done: false },
      { id: "M4", name: "Tender issue", date: stages[4].due, done: false },
      { id: "M5", name: "Commissioning sign-off", date: cursor, done: false },
    ],
  };
}

// ───────────────────────── assemble ─────────────────────────
export function buildSeed(today: string): Db {
  const rand = rng(20260101);
  const people = buildPeople();
  const users = buildUsers();
  const clients = buildClients(today);
  const projects = buildProjects(today, rand);
  const baseTasks = buildTasks(today, projects, rand);
  const approvals = buildApprovals(today, projects, baseTasks, rand);
  const { threads, actions, tasks } = buildThreads(today, projects, baseTasks, rand);
  const leads = buildLeads(today, rand);
  const wonProj: Record<string, string> = { "PRJ-2416": "LD-107", "PRJ-2411": "LD-109" };
  projects.forEach((p) => { if (wonProj[p.id]) p.fromLeadId = wonProj[p.id]; });
  return {
    people, users, clients, projects, tasks, threads, actions, approvals, leads,
    leaves: buildLeaves(today), trainings: buildTrainings(today), notes: buildNotes(today),
    aiUsage: buildAiUsage(today, rand, users), audit: buildAudit(today, users, rand), config: structuredClone(DEFAULT_CONFIG),
  };
}
