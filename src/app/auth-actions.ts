"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { isoDate } from "@/lib/dates";
import { create, getDb, nextId } from "@/lib/data/store";
import { COOKIE, SESSION_HOURS, createToken, safeEqual } from "@/lib/session";

// Failed-attempt throttle (per email, in memory). Supabase Auth replaces this later.
const MAX_FAILS = 5;
const WINDOW_MS = 10 * 60 * 1000;
const g = globalThis as unknown as { __fails?: Map<string, { n: number; first: number }> };
const fails = (g.__fails ??= new Map());

export type SignInResult = { ok: true } | { ok: false; error: string };

export async function signIn(emailRaw: string, password: string): Promise<SignInResult> {
  const email = String(emailRaw ?? "").trim().toLowerCase();
  const pass = String(password ?? "");
  if (!email || !pass) return { ok: false, error: "Enter your email and password." };

  const now = new Date().getTime();
  const rec = fails.get(email);
  if (rec && now - rec.first > WINDOW_MS) fails.delete(email);
  const cur = fails.get(email);
  if (cur && cur.n >= MAX_FAILS) {
    const mins = Math.ceil((WINDOW_MS - (now - cur.first)) / 60000);
    return { ok: false, error: `Too many attempts. Try again in ${mins} minute${mins === 1 ? "" : "s"}.` };
  }

  const db = getDb(isoDate(new Date()));
  const user = db.users.find((u) => u.email.toLowerCase() === email);
  // Always compare, so response time does not reveal whether the email exists.
  const good = safeEqual(pass, user?.password ?? "no-such-user-password") && !!user;
  if (!good || !user) {
    const f = fails.get(email) ?? { n: 0, first: now };
    f.n += 1;
    fails.set(email, f);
    return { ok: false, error: "That email and password do not match." };
  }
  fails.delete(email);

  const h = await headers();
  const secure = h.get("x-forwarded-proto") === "https";
  const jar = await cookies();
  jar.set(COOKIE, createToken(user.id, now), { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: SESSION_HOURS * 3600 });
  create("audit", { id: nextId("AU"), at: new Date().toISOString(), actorId: user.personId, role: user.role, action: "sign_in", entity: "session", entityId: "", detail: "Signed in" });
  return { ok: true };
}

export async function signOut() {
  const jar = await cookies();
  jar.delete(COOKIE);
  redirect("/");
}
