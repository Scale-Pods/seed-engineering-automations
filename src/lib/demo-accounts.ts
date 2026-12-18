import type { Role } from "./types";

/** Demo logins shown on the sign-in screen. Remove this list (and the passwords in seed.ts) when Supabase Auth goes live. */
export const DEMO_ACCOUNTS: { role: Role; name: string; email: string; password: string; blurb: string }[] = [
  { role: "master", name: "Sanu", email: "sanu@seed.demo", password: "Master@2026", blurb: "Sees everything" },
  { role: "management", name: "Rohan Malhotra", email: "rohan@seed.demo", password: "Seed@2026", blurb: "Leadership overview" },
  { role: "project_manager", name: "Priya Nair", email: "priya@seed.demo", password: "Seed@2026", blurb: "Project Manager" },
  { role: "technical_lead", name: "Arvind Pillai", email: "arvind@seed.demo", password: "Seed@2026", blurb: "Technical Lead" },
  { role: "senior_engineer", name: "Meera Krishnan", email: "meera@seed.demo", password: "Seed@2026", blurb: "Senior Engineer" },
  { role: "design_engineer", name: "Faisal Rahman", email: "faisal@seed.demo", password: "Seed@2026", blurb: "Design Engineer" },
  { role: "business_development", name: "Neha Kapoor", email: "neha@seed.demo", password: "Seed@2026", blurb: "Business Development" },
  { role: "hr", name: "Anjali Sharma", email: "anjali@seed.demo", password: "Seed@2026", blurb: "People & Culture" },
];
