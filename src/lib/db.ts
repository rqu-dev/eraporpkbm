import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import type { Base, Institution, Kind } from "./types";

const globalDb = globalThis as unknown as { eraporDb?: DatabaseSync; eraporSchemaVersion?: number };
export function db() {
  if (!globalDb.eraporDb) {
    const path = resolve(/* turbopackIgnore: true */ process.env.DATABASE_PATH || "data/erapor.sqlite");
    mkdirSync(dirname(path), { recursive: true });
    const connection = new DatabaseSync(path);
    connection.exec(`
      PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS records (kind TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(kind,id));
      CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS credentials (user_id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires INTEGER NOT NULL, impersonator_id TEXT);
      CREATE TABLE IF NOT EXISTS audit (id TEXT PRIMARY KEY, at TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL, device TEXT NOT NULL DEFAULT '');
      CREATE TABLE IF NOT EXISTS attempts (key TEXT PRIMARY KEY, count INTEGER NOT NULL, until INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires);
      CREATE TABLE IF NOT EXISTS portal_keys(student_id TEXT PRIMARY KEY,hash TEXT NOT NULL UNIQUE,expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY,kind TEXT NOT NULL,user_id TEXT NOT NULL,status TEXT NOT NULL,progress INTEGER NOT NULL,total INTEGER NOT NULL,params TEXT NOT NULL,result_path TEXT NOT NULL,error TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
      PRAGMA user_version=4;
    `);
    globalDb.eraporDb = connection;
    globalDb.eraporSchemaVersion = 0;
  }
  const currentVersion = ((globalDb.eraporDb.prepare("PRAGMA user_version").get() as { user_version?: number } | undefined)?.user_version) ?? 0;
  if (currentVersion < 3) {
    const cols = globalDb.eraporDb.prepare("PRAGMA table_info(sessions)").all() as { name: string }[];
    if (!cols.some(c => c.name === "impersonator_id")) {
      globalDb.eraporDb.exec("ALTER TABLE sessions ADD COLUMN impersonator_id TEXT");
    }
    globalDb.eraporDb.exec("PRAGMA user_version=3");
  }
  if (currentVersion < 4) {
    const cols = globalDb.eraporDb.prepare("PRAGMA table_info(audit)").all() as { name: string }[];
    if (!cols.some(c => c.name === "device")) {
      globalDb.eraporDb.exec("ALTER TABLE audit ADD COLUMN device TEXT NOT NULL DEFAULT ''");
    }
    globalDb.eraporDb.exec("PRAGMA user_version=4");
  }
  globalDb.eraporSchemaVersion = 4;
  return globalDb.eraporDb;
}
export function closeDb() {
  if (globalDb.eraporDb) {
    try { globalDb.eraporDb.close(); } catch {}
    globalDb.eraporDb = undefined;
    globalDb.eraporSchemaVersion = 0;
  }
}
export function all<T>(kind: Kind): T[] {
  return (db().prepare("SELECT data FROM records WHERE kind=? ORDER BY rowid").all(kind) as { data: string }[]).map(r => JSON.parse(r.data));
}
export function get<T>(kind: Kind, id: string): T | undefined {
  const row = db().prepare("SELECT data FROM records WHERE kind=? AND id=?").get(kind, id) as { data: string } | undefined;
  return row ? JSON.parse(row.data) : undefined;
}
export function put<T extends object>(kind: Kind, data: T & { id?: string }, expectedVersion?: number): T & Base {
  const id = data.id || randomUUID();
  const previous = get<Base>(kind, id);
  if (expectedVersion !== undefined && (previous?.version || 0) !== expectedVersion) throw new Error("Data telah berubah. Muat ulang sebelum menyimpan.");
  const record = { ...data, id, version: (previous?.version || 0) + 1, updatedAt: new Date().toISOString() } as T & Base;
  db().prepare("INSERT INTO records(kind,id,data) VALUES(?,?,?) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data").run(kind, id, JSON.stringify(record));
  return record;
}
export function setting<T>(key: string, fallback: T): T {
  const row = db().prepare("SELECT value FROM settings WHERE key=?").get(key) as { value: string } | undefined;
  return row ? JSON.parse(row.value) : fallback;
}
export function setSetting(key: string, value: unknown) {
  db().prepare("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(key, JSON.stringify(value));
}
export function transaction<T>(fn: () => T): T {
  db().exec("BEGIN IMMEDIATE");
  try { const result = fn(); db().exec("COMMIT"); return result; } catch (e) { db().exec("ROLLBACK"); throw e; }
}
export function audit(actor: string, action: string, detail: string, device = "") {
  db().prepare("INSERT INTO audit(id,at,actor,action,detail,device) VALUES(?,?,?,?,?,?)").run(randomUUID(), new Date().toISOString(), actor, action, detail, (device || "").slice(0, 240));
}
export const defaultInstitution: Institution = {
  name: "PKBM Anda", npsn: "", address: "", city: "", head: "", headNip: "", phone: "", email: "",
  semester: "2026/2027 Ganjil", reportDate: new Date().toISOString().slice(0, 10),
  curriculum: "Kurikulum Merdeka", logo: ""
};
export function institution() { return setting("institution", defaultInstitution); }
export function supplementSchoolSnapshot(source?: string) {
  if (source !== "dapodik") return {};
  const school = setting<Partial<Institution>>("dapodikSupplementSchool", {});
  return { supplementSchool: school.npsn === institution().npsn ? school : {} };
}
