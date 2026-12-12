import { createHash, randomBytes } from "node:crypto";
import { all, audit, db, get, institution, setting, transaction } from "./db";
import { assertRole } from "./service";
import type { Account, Classroom, Report, Student } from "./types";

const digest = (key: string) => createHash("sha256").update(key).digest("hex");

export function portalKey(user: Account, studentId: string, revoke: boolean) {
  assertRole(user, ["admin"]);
  if (!get<Student>("students", studentId)) throw new Error("Warga belajar tidak ditemukan.");
  return transaction(() => {
    db().prepare("DELETE FROM portal_keys WHERE student_id=?").run(studentId);
    audit(user.name, revoke ? "Cabut akses portal" : "Buat akses portal", studentId);
    if (revoke) return "";
    const key = randomBytes(24).toString("base64url");
    db().prepare("INSERT INTO portal_keys VALUES(?,?,?)").run(studentId, digest(key), Date.now() + 90 * 86400000);
    return key;
  });
}

export interface IssuedPortalCredential {
  studentId: string;
  studentName: string;
  nisn: string;
  guardian: string;
  classroomName: string;
  key: string;
}

export function batchPortalKeys(
  user: Account,
  options: { classroomId?: string; onlyMissing?: boolean; audience?: "students" | "parents" }
): { count: number; issued: IssuedPortalCredential[] } {
  assertRole(user, ["admin"]);
  const profile = institution();
  const activeClasses = new Map(
    all<Classroom>("classrooms")
      .filter(c => c.semester === profile.semester)
      .map(c => [c.id, c])
  );
  const existingIds = new Set(
    (db().prepare("SELECT student_id FROM portal_keys WHERE expires > ?").all(Date.now()) as { student_id: string }[]).map(r => r.student_id)
  );
  const candidates = all<Student>("students").filter(s => {
    const cls = activeClasses.get(s.classroomId);
    if (!cls) return false;
    if (options.classroomId && s.classroomId !== options.classroomId) return false;
    if (options.audience === "parents" && !s.guardian?.trim()) return false;
    if (options.onlyMissing !== false && existingIds.has(s.id)) return false;
    return true;
  });
  if (!candidates.length) {
    throw new Error(
      options.onlyMissing !== false
        ? "Seluruh akun pada cakupan tersebut sudah memiliki akses portal aktif. Pilih mode perbarui kode bila ingin membuat kode baru."
        : "Tidak ada data siswa/orang tua yang cocok pada cakupan tersebut."
    );
  }
  return transaction(() => {
    const expires = Date.now() + 90 * 86400000;
    const issued: IssuedPortalCredential[] = [];
    for (const s of candidates) {
      db().prepare("DELETE FROM portal_keys WHERE student_id=?").run(s.id);
      const key = randomBytes(24).toString("base64url");
      db().prepare("INSERT INTO portal_keys VALUES(?,?,?)").run(s.id, digest(key), expires);
      issued.push({
        studentId: s.id,
        studentName: s.name,
        nisn: s.nisn || "—",
        guardian: s.guardian || "—",
        classroomName: activeClasses.get(s.classroomId)?.name || "—",
        key
      });
    }
    audit(user.name, `Generate akses portal massal (${options.audience === "parents" ? "Orang Tua" : "Siswa"})`, `${issued.length} kode akses`);
    return { count: issued.length, issued };
  });
}

export function portalStudent(key: string) {
  const row = db().prepare("SELECT student_id FROM portal_keys WHERE hash=? AND expires>?").get(digest(key), Date.now()) as { student_id: string } | undefined;
  return row && get<Student>("students", row.student_id);
}

export function portalSupplementVisible(studentId: string) {
  const map = setting<Record<string, boolean>>("supplementVisibility", {});
  return map[studentId] !== false;
}

export function portalReports(student: Student) {
  const latest = new Map<string, Report>();
  for (const r of all<Report>("reports")) {
    if (r.studentId === student.id && r.status === "PUBLISHED" && r.revision > (latest.get(r.semester)?.revision || 0)) {
      latest.set(r.semester, r);
    }
  }
  return [...latest.values()];
}
