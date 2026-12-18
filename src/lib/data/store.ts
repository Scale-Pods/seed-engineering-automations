/**
 * Storage layer.
 *
 * Today: a deterministic seed (see seed.ts) plus a small JSON "overlay" that records every
 * create / patch made through the UI, persisted to ./.data/overlay.json.
 *
 * Later: replace this single file with a Supabase-backed implementation exposing the same
 * `getDb / create / patch / setConfig / nextId / resetAll` surface. Nothing outside
 * src/lib/data talks to storage directly — pages, actions and the assistant all go through repo.ts.
 */
import fs from "node:fs";
import path from "node:path";
import { buildSeed } from "./seed";
import type { Collection, Db, GovernanceConfig } from "../types";

interface Overlay {
  seq: number;
  created: Partial<Record<Collection, unknown[]>>;
  patched: Record<string, Record<string, unknown>>;
  config?: GovernanceConfig;
}

interface Cache {
  overlay: Overlay;
  version: number;
  base?: { today: string; db: Db };
  merged?: { today: string; version: number; db: Db };
}

const g = globalThis as unknown as { __seedStore?: Cache };
const dir = () => process.env.SEED_DATA_DIR || path.join(process.cwd(), ".data");
const file = () => path.join(dir(), "overlay.json");

function empty(): Overlay {
  return { seq: 5000, created: {}, patched: {} };
}

function state(): Cache {
  if (!g.__seedStore) {
    let overlay = empty();
    try {
      overlay = { ...empty(), ...JSON.parse(fs.readFileSync(file(), "utf8")) };
    } catch {
      /* first run, or read-only file system: start clean */
    }
    g.__seedStore = { overlay, version: 1 };
  }
  return g.__seedStore;
}

function persist(s: Cache) {
  s.version++;
  try {
    fs.mkdirSync(dir(), { recursive: true });
    fs.writeFileSync(file(), JSON.stringify(s.overlay));
  } catch {
    /* read-only host: changes live in memory for this process */
  }
}

export function getDb(today: string): Db {
  const s = state();
  if (s.merged && s.merged.today === today && s.merged.version === s.version) return s.merged.db;
  if (!s.base || s.base.today !== today) s.base = { today, db: buildSeed(today) };
  const base = s.base.db;
  const out = { ...base, config: s.overlay.config ?? base.config } as Db;
  (Object.keys(base) as (keyof Db)[]).forEach((k) => {
    if (k === "config") return;
    const created = (s.overlay.created[k as Collection] ?? []) as { id: string }[];
    const merged = [...(base[k] as { id: string }[]), ...created].map((r) => {
      const p = s.overlay.patched[`${k}:${r.id}`];
      return p ? { ...r, ...p } : r;
    });
    (out as unknown as Record<string, unknown>)[k] = merged;
  });
  s.merged = { today, version: s.version, db: out };
  return out;
}

export function nextId(prefix: string): string {
  const s = state();
  s.overlay.seq += 1;
  return `${prefix}-${s.overlay.seq}`;
}

export function create<T extends { id: string }>(coll: Collection, rec: T): T {
  const s = state();
  const list = (s.overlay.created[coll] ??= []) as T[];
  list.push(rec);
  persist(s);
  return rec;
}

export function patch(coll: Collection, id: string, changes: Record<string, unknown>) {
  const s = state();
  const key = `${coll}:${id}`;
  const createdList = s.overlay.created[coll] as { id: string }[] | undefined;
  const inCreated = createdList?.find((r) => r.id === id);
  if (inCreated) Object.assign(inCreated, changes); // created records are edited in place
  else s.overlay.patched[key] = { ...(s.overlay.patched[key] ?? {}), ...changes };
  persist(s);
}

export function setConfig(cfg: GovernanceConfig) {
  const s = state();
  s.overlay.config = cfg;
  persist(s);
}

export function resetAll() {
  const s = state();
  s.overlay = empty();
  persist(s);
}
