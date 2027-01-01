import { cookies, headers } from "next/headers";
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { all, db, get } from "./db";
import type { Account, Role } from "./types";
import { accountRoles } from "./access";

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}
export function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = scryptSync(password, salt, 64);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
export async function currentSession(options?: { allowPasswordChange: true }): Promise<{ user: Account; impersonator: { id: string; name: string } | null } | null> {
  const token = (await cookies()).get("erapor_session")?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const row = db().prepare("SELECT user_id, impersonator_id FROM sessions WHERE token=? AND expires>?").get(digest(token), Date.now()) as { user_id: string; impersonator_id?: string | null } | undefined;
  const user = row ? get<Account>("users", row.user_id) : undefined;
  if (!user?.active) return null;
  let impersonator: { id: string; name: string } | null = null;
  if (row?.impersonator_id) {
    const imp = get<Account>("users", row.impersonator_id);
    if (!imp?.active || imp.role !== "admin" || imp.mustChangePassword) return null;
    impersonator = { id: imp.id, name: imp.name };
  } else if (user.mustChangePassword && !options?.allowPasswordChange) {
    return null;
  }
  const selected = (await cookies()).get("erapor_role")?.value as Role;
  const allowed = accountRoles(user);
  const resolved = selected && allowed.includes(selected) ? { ...user, role: selected, extraRoles: allowed.filter(r => r !== selected) } : user;
  return { user: resolved, impersonator };
}
export async function currentUser(): Promise<Account | null> {
  return (await currentSession())?.user ?? null;
}
export async function currentImpersonator(): Promise<{ id: string; name: string } | null> {
  return (await currentSession())?.impersonator ?? null;
}
export async function requireUser(roles?: Role[]) {
  const user = await currentUser();
  if (!user) throw new Error("Sesi berakhir. Silakan masuk kembali.");
  if (roles && !roles.includes(user.role)) throw new Error("Anda tidak memiliki izin untuk tindakan ini.");
  return user;
}
export async function createSession(id: string, impersonatorId?: string | null, remember = false) {
  const token = randomBytes(32).toString("hex");
  const now = Date.now();
  const maxAgeSec = remember ? 30 * 24 * 60 * 60 : 8 * 60 * 60;
  db().prepare("DELETE FROM sessions WHERE expires<?").run(now);
  // Batasi sesi aktif simultan per pengguna (maksimal 5 perangkat aktif terakhir)
  const existing = db().prepare("SELECT token FROM sessions WHERE user_id=? ORDER BY expires DESC").all(id) as { token: string }[];
  for (const old of existing.slice(4)) {
    db().prepare("DELETE FROM sessions WHERE token=?").run(old.token);
  }
  db().prepare("INSERT INTO sessions(token, user_id, expires, impersonator_id) VALUES(?,?,?,?)").run(digest(token), id, now + maxAgeSec * 1000, impersonatorId ?? null);
  const proto = ((await headers()).get("x-forwarded-proto") || "").split(",")[0].trim().toLowerCase();
  const isSecure = process.env.COOKIE_SECURE === "true" || proto === "https";
  const jar = await cookies();
  jar.set("erapor_session", token, { httpOnly: true, sameSite: "lax", secure: isSecure, path: "/", maxAge: maxAgeSec });
  jar.delete("erapor_role");
}
export async function removeSession() {
  const jar = await cookies();
  const token = jar.get("erapor_session")?.value;
  if (token) db().prepare("DELETE FROM sessions WHERE token=?").run(digest(token));
  jar.delete("erapor_session");
  jar.delete("erapor_role");
}
export function needsSetup() { return all<Account>("users").length === 0; }
export function rateLimit(key: string, maxAttempts = 10, windowMs = 15 * 60 * 1000) {
  const now = Date.now();
  db().prepare("DELETE FROM attempts WHERE until<?").run(now - windowMs);
  const row = db().prepare("SELECT count, until FROM attempts WHERE key=?").get(key) as { count: number; until: number } | undefined;
  if (row && row.until > now && row.count >= maxAttempts) throw new Error("Terlalu banyak percobaan. Coba lagi dalam 15 menit.");
  db().prepare("INSERT INTO attempts VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET count=excluded.count,until=excluded.until").run(
    key,
    row && row.until > now ? row.count + 1 : 1,
    row && row.until > now ? row.until : now + windowMs
  );
}
