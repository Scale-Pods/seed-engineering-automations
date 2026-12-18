import crypto from "node:crypto";

export const COOKIE = "seed_session";
export const SESSION_HOURS = 12;

interface Payload {
  uid: string;
  exp: number; // epoch seconds
}

function secret() {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 16) return s;
  if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET is not set. Add it to .env.local.");
  return "dev-only-secret-not-for-production";
}

const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");
const sign = (body: string) => crypto.createHmac("sha256", secret()).update(body).digest("base64url");

export function createToken(uid: string, nowMs: number): string {
  const payload: Payload = { uid, exp: Math.floor(nowMs / 1000) + SESSION_HOURS * 3600 };
  const body = b64(JSON.stringify(payload));
  return `${body}.${sign(body)}`;
}

/** Returns the user id when the signature is valid and the token has not expired. */
export function readToken(token: string | undefined, nowMs: number): string | null {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = sign(body);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Payload;
    if (!p.uid || p.exp * 1000 < nowMs) return null;
    return p.uid;
  } catch {
    return null;
  }
}

export function safeEqual(a: string, b: string) {
  const x = crypto.createHash("sha256").update(a).digest();
  const y = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(x, y);
}
