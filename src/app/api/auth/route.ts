import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { all, audit, db, get, institution, put, setSetting, setting, defaultInstitution, transaction } from "@/lib/db";
import { createSession, currentSession, currentUser, hashPassword, needsSetup, rateLimit, removeSession, verifyPassword } from "@/lib/auth";
import { errorMessage } from "@/lib/validation";
import type { Account, Classroom, Report, Subject } from "@/lib/types";
import { clientIp, deviceFromRequest, isHttpsRequest, isSameOrigin, publicOrigin } from "@/lib/request";
import { accountRoles, initialPassword } from "@/lib/access";
import { cookies } from "next/headers";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const contentType = req.headers.get("content-type") || "";
  const isForm = contentType.includes("application/x-www-form-urlencoded") || contentType.includes("multipart/form-data");
  const redirectBack = (error?: string) => {
    const dest = new URL("/", publicOrigin(req));
    if (error) dest.searchParams.set("authError", error.slice(0, 180));
    return NextResponse.redirect(dest, 303);
  };
  try {
    if (!isSameOrigin(req)) {
      return isForm
        ? redirectBack("Origin tidak diizinkan.")
        : NextResponse.json({ error: "Origin tidak diizinkan." }, { status: 403 });
    }
    if (Number(req.headers.get("content-length") || 0) > 64_000) {
      throw new Error("Ukuran permintaan tidak valid.");
    }
    const device = deviceFromRequest(req);
    let body: Record<string, unknown>;
    if (isForm) {
      const fd = await req.formData();
      body = Object.fromEntries([...fd.entries()].map(([k, v]) => [k, typeof v === "string" ? v : ""]));
    } else {
      body = (await req.json()) as Record<string, unknown>;
    }

    if (body.action === "logout") {
      const activeUser = await currentUser();
      if (activeUser) audit(activeUser.name, "Keluar aplikasi", activeUser.role, device);
      await removeSession();
      return isForm ? NextResponse.redirect(new URL("/", publicOrigin(req)), 303) : NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    }

    if (body.action === "impersonate") {
      const session = await currentSession();
      if (!session || session.user.role !== "admin" || session.impersonator) {
        throw new Error("Hanya Administrator aktif yang dapat menggunakan fitur Login As.");
      }
      const targetId = z.string().min(1).max(150).parse(body.userId);
      const target = get<Account>("users", targetId);
      if (!target || !target.active) throw new Error("Akun pengguna target tidak ditemukan atau tidak aktif.");
      if (target.id === session.user.id) throw new Error("Anda sudah masuk dengan akun ini.");
      await removeSession();
      await createSession(target.id, session.user.id);
      audit(session.user.name, "Login As pengguna", `${target.name} (${target.role})`, device);
      return NextResponse.json({ ok: true, target: { id: target.id, name: target.name, role: target.role } }, { headers: { "Cache-Control": "no-store" } });
    }

    if (body.action === "stop-impersonate") {
      const session = await currentSession();
      if (!session?.impersonator) throw new Error("Tidak sedang dalam mode Login As.");
      const adminAccount = get<Account>("users", session.impersonator.id);
      if (!adminAccount?.active || adminAccount.role !== "admin") throw new Error("Akun Administrator asal tidak aktif.");
      await removeSession();
      await createSession(adminAccount.id, null);
      audit(adminAccount.name, "Kembali dari Login As", `Dari ${session.user.name} (${session.user.role})`, device);
      return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    }

    if (body.action === "switch-role") {
      const user = await currentUser();
      if (!user || !accountRoles(user).includes(body.role as Account["role"])) throw new Error("Peran tidak ditugaskan.");
      (await cookies()).set("erapor_role", String(body.role), {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: isHttpsRequest(req),
        maxAge: 8 * 60 * 60
      });
      audit(user.name, "Ganti peran aktif", String(body.role), device);
      return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    }

    if (body.action === "change-password") {
      const user = await currentUser();
      if (!user) throw new Error("Sesi berakhir. Silakan masuk kembali.");
      rateLimit(`pwd:${user.id}`, 8);
      const { currentPassword, newPassword } = z.object({
        currentPassword: z.string().min(1).max(128),
        newPassword: z.string().min(10).max(128)
      }).parse(body);
      if (newPassword === currentPassword || newPassword === initialPassword) {
        throw new Error("Pilih kata sandi baru yang berbeda dari kata sandi saat ini atau kata sandi awal.");
      }
      const row = db().prepare("SELECT password FROM credentials WHERE user_id=?").get(user.id) as { password: string } | undefined;
      if (!row || !verifyPassword(currentPassword, row.password)) throw new Error("Kata sandi saat ini tidak sesuai.");
      const stored = get<Account>("users", user.id);
      if (!stored) throw new Error("Akun tidak ditemukan.");
      transaction(() => {
        put("users", { ...stored, mustChangePassword: false }, stored.version);
        db().prepare("UPDATE credentials SET password=? WHERE user_id=?").run(hashPassword(newPassword), user.id);
        db().prepare("DELETE FROM sessions WHERE user_id=?").run(user.id);
        db().prepare("DELETE FROM attempts WHERE key=?").run(`pwd:${user.id}`);
        audit(stored.name, "Ganti kata sandi", stored.username || stored.email, device);
      });
      await createSession(user.id);
      return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    }

    const ip = clientIp(req);
    rateLimit(`auth-ip:${ip}`, 25);

    const input = z.object({
      password: z.string().min(10).max(128),
      name: z.string().trim().min(2).max(100).optional(),
      institution: z.string().trim().min(2).max(300).optional()
    }).parse(body);

    const identifier = body.action === "setup"
      ? z.email().max(254).parse(body.email).toLowerCase()
      : z.string().trim().min(1).max(254).parse(body.identifier ?? body.email).toLowerCase();

    const matches = body.action === "login"
      ? all<Account>("users").filter(account => [account.email, account.username, account.nip].some(value => value?.toLowerCase() === identifier))
      : [];
    const account = matches.length === 1 ? matches[0] : undefined;
    const key = `auth:${account?.id ?? identifier}`;
    rateLimit(key, 10);

    let user: Account;
    if (body.action === "setup") {
      user = transaction(() => {
        if (!needsSetup()) throw new Error("Instalasi sudah diaktifkan. Silakan masuk.");
        if (!input.name || !input.institution) throw new Error("Nama dan nama PKBM wajib diisi.");
        const created = put("users", { name: input.name, email: identifier, role: "admin" as const, active: true });
        db().prepare("INSERT INTO credentials VALUES(?,?,?)").run(created.id, identifier, hashPassword(input.password));
        setSetting("institution", { ...defaultInstitution, name: input.institution });
        audit(created.name, "Aktivasi aplikasi", input.institution);
        return created;
      });
    } else {
      const row = db().prepare("SELECT password FROM credentials WHERE user_id=?").get(account?.id ?? "") as { password: string } | undefined;
      // Jalankan scrypt juga untuk akun tidak dikenal agar waktu respons tidak langsung mengungkap keberadaan akun.
      const valid = verifyPassword(input.password, row?.password || "00000000000000000000000000000000:" + "00".repeat(64));
      if (!valid || !account?.active) {
        audit(identifier.slice(0, 80), "Percobaan masuk gagal", `IP: ${ip}`);
        throw new Error("Identitas masuk atau kata sandi salah.");
      }
      if (account.mustChangePassword) {
        if (!body.newPassword) return NextResponse.json({ changeRequired: true }, { headers: { "Cache-Control": "no-store" } });
        const password = z.string().min(10).max(128).parse(body.newPassword);
        if (password === initialPassword || password === input.password) throw new Error("Pilih kata sandi pribadi yang berbeda.");
        transaction(() => {
          put("users", { ...account, mustChangePassword: false }, account.version);
          db().prepare("UPDATE credentials SET password=? WHERE user_id=?").run(hashPassword(password), account.id);
          db().prepare("DELETE FROM sessions WHERE user_id=?").run(account.id);
          audit(account.name, "Ganti kata sandi awal", account.username || account.id, device);
        });
      }
      user = account;
      const chosenSemester = typeof body.semester === "string" ? body.semester.trim().slice(0, 60) : "";
      if (chosenSemester && ["admin", "operator"].includes(user.role)) {
        const cur = institution();
        const validSemesters = new Set(
          [
            cur.semester,
            ...all<Classroom>("classrooms").map(c => c.semester),
            ...all<Subject>("subjects").map(s => s.semester),
            ...all<Report>("reports").map(r => r.semester)
          ].map(s => s.trim()).filter(Boolean)
        );
        if (validSemesters.has(chosenSemester) && chosenSemester !== cur.semester) {
          setSetting(`reportDate:${cur.semester}`, cur.reportDate);
          const nextDate = setting(`reportDate:${chosenSemester}`, cur.reportDate);
          setSetting("institution", { ...cur, semester: chosenSemester, reportDate: nextDate });
        }
      }
      audit(user.name, "Masuk aplikasi", chosenSemester ? `Peran: ${user.role} · Semester: ${chosenSemester}` : `Peran: ${user.role}`, device);
    }

    db().prepare("DELETE FROM attempts WHERE key IN (?, ?)").run(key, `auth-ip:${ip}`);
    await createSession(user.id);
    (await cookies()).delete("erapor_role");
    const afterLogin = user.role === "siswa" ? "/siswa" : (body.action === "setup" ? "/" : "/?view=select-pkbm");
    return isForm ? NextResponse.redirect(new URL(afterLogin, publicOrigin(req)), 303) : NextResponse.json({ ok: true, redirect: afterLogin }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    const msg = errorMessage(e);
    return isForm ? redirectBack(msg) : NextResponse.json({ error: msg }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
}
