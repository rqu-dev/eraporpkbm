import { createHash } from "node:crypto";
import { all, audit, db, get, institution, put, setSetting, setting, supplementSchoolSnapshot, transaction } from "./db";
import { hashPassword } from "./auth";
import { accountRoles, buildCleanUsername, initialPassword, staffRoles, dimensions, habitCodes, habitRatings } from "./access";
import { z } from "zod";
import { activityText } from "./extracurricular";
import type { CurriculumVersion, DapodikLesson, GradeCalculation, StageDiffItem, StageDiffSummary } from "./types";
import { canAccessClass, canTeach, formatPersonName, KM_REPORT_TEMPLATE, matchesObjectivePhase, validateDecision, validateReport, weightedScore } from "./domain";
import { listJobs } from "./jobs";
import { getAiConfig, getRoleAiPolicy } from "./ai";
import { classMappingInput, gtkRecordSchema, institutionSchema, rasterDataUri, schemas, studentTransferSchema } from "./validation";
import { classMapping, saveClassMapping, subjectsForReport } from "./class-mapping";
import { gradingLockReason as gradingLockReasonShared } from "./grading-lock";
import type { Account, Assessment, AssessmentScore, Assignment, AttendanceSession, Audit, Base, Boot, CentralSyncConfirmation, Classroom, Connection, ExtracurricularAssignment, Grade, GradingLock, Homeroom, KktpConfig, LearningMedia, LessonPlan, MidtermGrade, Objective, Report, Role, Student, StudentTransfer, Subject } from "./types";

export const DEFAULT_EXTRACURRICULAR_CATALOG = [
  "Pramuka",
  "Keterampilan Komputer & TIK",
  "Keterampilan Tata Boga",
  "Kewirausahaan",
  "Olahraga",
  "Seni & Budaya",
  "Keagamaan / Rohis",
  "Palang Merah Remaja (PMR)"
];

export function currentGradingLock(): GradingLock {
  return setting<GradingLock>("gradingLock", { locked: false, openDate: "", closeDate: "", lockDate: "", lockedClassIds: [], note: "" });
}

export function gradingLockReason(classroomId: string, lock = currentGradingLock()): string | null {
  return gradingLockReasonShared(lock, classroomId);
}

export function isGradingLockedForClass(classroomId: string, lock = currentGradingLock()): boolean {
  return gradingLockReason(classroomId, lock) !== null;
}

export const adminRoles = ["admin", "operator"];
export function assertRole(user: Account, roles: string[]) {
  if (!roles.includes(user.role)) throw new Error("Anda tidak memiliki izin untuk tindakan ini.");
}
function checkLoginAliases(account: Pick<Account, "email" | "nip" | "username">, id?: string) {
  const aliases = new Set([account.username, account.nip, account.email].filter(Boolean).map(value => value!.toLowerCase()));
  if (all<Account>("users").some(other => other.id !== id && [other.username, other.nip, other.email].some(value => value && aliases.has(value.toLowerCase())))) {
    throw new Error("Username, NIP atau email telah digunakan akun lain.");
  }
}
export function visibleClasses(user: Account) {
  const subjects = all<Subject>("subjects");
  const assignments = all<Assignment>("assignments");
  const coachSemesters = new Set(all<ExtracurricularAssignment>("extracurricularAssignments").filter(a => a.userId === user.id).map(a => a.semester));
  return all<Classroom>("classrooms").filter(c => canAccessClass(user, c) || coachSemesters.has(c.semester) || (["tutor", "wali"].includes(user.role) && (
    assignments.some(a => a.userId === user.id && a.classroomId === c.id) ||
    subjects.some(s => s.teacherId === user.id && s.program === c.program && s.semester === c.semester)
  )));
}
export function boot(user: Account): Boot {
  if (user.role === "siswa") throw new Error("Gunakan portal warga belajar.");
  const classrooms = visibleClasses(user);
  const teachingRole = user.role === "tutor" || user.role === "wali";
  const classMap = new Map(classrooms.map(c => [c.id, c]));
  const students = all<Student>("students").filter(s => classMap.has(s.classroomId));
  const studentMap = new Map(students.map(s => [s.id, s]));
  const assignments = all<Assignment>("assignments");
  const waliClassIds = new Set(classrooms.filter(c => c.waliId === user.id).map(c => c.id));
  const homeroomClassIds = new Set(classrooms.filter(c => c.waliId === user.id || c.tutorId === user.id).map(c => c.id));
  const waliPrograms = new Set(classrooms.filter(c => c.waliId === user.id).map(c => `${c.semester}:${c.program}`));
  const subjects = all<Subject>("subjects").filter(
    s => !teachingRole || s.teacherId === user.id || assignments.some(a => a.userId === user.id && a.subjectId === s.id) || waliPrograms.has(`${s.semester}:${s.program}`)
  );
  const subjectMap = new Map(subjects.map(s => [s.id, s]));
  const assessments = all<Assessment>("assessments").filter(a => {
    const c = classMap.get(a.classroomId);
    const s = subjectMap.get(a.subjectId);
    return !!c && !!s && (!teachingRole || canTeach(user, s, c, assignments));
  });
  const assessmentIds = new Set(assessments.map(a => a.id));
  const profile = institution();
  const lessons = setting<DapodikLesson[]>("dapodikLessons", []);
  const lessonCodesByClass = new Map<string, Map<string, string>>();
  for (const lesson of lessons) {
    const codes = lessonCodesByClass.get(lesson.classroomId) ?? new Map<string, string>();
    codes.set(lesson.subjectCode, lesson.subjectName);
    lessonCodesByClass.set(lesson.classroomId, codes);
  }
  const empowermentSubjectIds = Object.fromEntries(classrooms.filter(c => c.semester === profile.semester).map(c => {
    const codes = lessonCodesByClass.get(c.id.replace(/^dapodik:/, "")) ?? lessonCodesByClass.get(c.id);
    const matched = codes ? subjectsForReport(subjects, c, profile.semester).filter(s => {
      const code = s.dapodikId || (s.source === "dapodik" ? s.code.replace(/^DAP-/, "") : "");
      return codes.has(code) && (s.group === "Pemberdayaan" || /pemberdayaan/i.test(codes.get(code) || ""));
    }) : [];
    return [c.id, matched.map(s => s.id)];
  }));
  const reports = all<Report>("reports");
  const reportLockedStudentIds = new Set<string>();
  for (const r of reports) {
    if (r.semester !== profile.semester || !studentMap.has(r.studentId)) continue;
    // Kunci edit hanya setelah rapor TERBIT dan revisi belum dibuka.
    if (r.status === "PUBLISHED" && !setting(`revision:${r.studentId}:${r.semester}`, false)) {
      reportLockedStudentIds.add(r.studentId);
    }
  }
  const waliStudentIds = new Set(students.filter(s => waliClassIds.has(s.classroomId)).map(s => s.id));
  const homeroomStudentIds = new Set(students.filter(s => homeroomClassIds.has(s.classroomId)).map(s => s.id));
  const isEkskulCoach = all<ExtracurricularAssignment>("extracurricularAssignments").some(a => a.userId === user.id && a.semester === profile.semester);
  const canSeeHomeroom = !teachingRole || homeroomClassIds.size > 0 || isEkskulCoach;
  const revisions: Record<string, string> = {};
  if (canSeeHomeroom) {
    const revisionRows = db().prepare("SELECT key, value FROM settings WHERE key LIKE ? OR key LIKE ?").all(`revision:%:${profile.semester}`, `revision-reason:%:${profile.semester}`) as { key: string; value: string }[];
    const revMap = new Map(revisionRows.map(r => [r.key, r.value]));
    for (const s of students) {
      if (teachingRole && !homeroomStudentIds.has(s.id)) continue;
      const open = revMap.get(`revision:${s.id}:${profile.semester}`);
      if (open === "true" || open === "1") {
        const reasonRaw = revMap.get(`revision-reason:${s.id}:${profile.semester}`);
        revisions[s.id] = reasonRaw ? JSON.parse(reasonRaw) : "Revisi dibuka.";
      }
    }
  }
  const portalKeys = user.role === "admin"
    ? Object.fromEntries((db().prepare("SELECT student_id, expires FROM portal_keys WHERE expires > ?").all(Date.now()) as { student_id: string; expires: number }[]).map(r => [r.student_id, r.expires]))
    : undefined;
  const sentReceipts: Record<string, { sent: number; total: number }> | undefined = user.role === "admin" ? (() => {
    const map: Record<string, { sent: number; total: number }> = {};
    const receiptRows = db().prepare("SELECT key FROM settings WHERE key LIKE 'receipt:%' AND value='true'").all() as { key: string }[];
    const byChecksum = new Map<string, number>();
    for (const row of receiptRows) {
      const parts = row.key.split(":");
      if (parts.length >= 4) byChecksum.set(parts[2], (byChecksum.get(parts[2]) || 0) + 1);
    }
    for (const r of all<Report>("reports")) {
      if (r.status !== "PUBLISHED") continue;
      const sent = byChecksum.get(r.checksum) || 0;
      if (sent > 0) map[r.id] = { sent, total: r.snapshot.grades.length };
    }
    return map;
  })() : undefined;
  return {
    user, institution: profile, classrooms, students, subjects, empowermentSubjectIds, curriculumVersions: setting("curriculumVersions", []),
    classMappings: Object.fromEntries(classrooms.filter(c => c.semester === profile.semester).map(c => [c.id, classMapping(c)])),
    objectives: all<Objective>("objectives").filter(o => subjectMap.has(o.subjectId)),
    assessments, assessmentScores: all<AssessmentScore>("assessmentScores").filter(s => assessmentIds.has(s.assessmentId) && studentMap.has(s.studentId)),
    grades: all<Grade>("grades").filter(g => {
      const st = studentMap.get(g.studentId);
      const c = st ? classMap.get(st.classroomId) : undefined;
      const s = subjectMap.get(g.subjectId);
      return !!st && !!c && (!teachingRole || waliStudentIds.has(g.studentId) || (!!s && canTeach(user, s, c, assignments)));
    }),
    midtermGrades: all<MidtermGrade>("midtermGrades").filter(g => {
      const st = studentMap.get(g.studentId);
      const c = st ? classMap.get(st.classroomId) : undefined;
      const s = subjectMap.get(g.subjectId);
      return !!st && !!c && (!teachingRole || waliStudentIds.has(g.studentId) || (!!s && canTeach(user, s, c, assignments)));
    }),
    homeroom: !canSeeHomeroom ? [] : all<Homeroom>("homeroom").filter(h => teachingRole ? (homeroomStudentIds.has(h.studentId) || (isEkskulCoach && studentMap.has(h.studentId))) : studentMap.has(h.studentId)),
    reports: !canSeeHomeroom ? [] : reports
      .filter(r => teachingRole ? homeroomStudentIds.has(r.studentId) : studentMap.has(r.studentId))
      .map(r => r.snapshot?.institution?.logo
        ? { ...r, snapshot: { ...r.snapshot, institution: { ...r.snapshot.institution, logo: "" } } }
        : r),
    reportLockedStudentIds: [...reportLockedStudentIds],
    users: (() => {
      const credentialIds = new Set((db().prepare("SELECT user_id FROM credentials").all() as { user_id: string }[]).map(r => r.user_id));
      const lastSeenRows = db().prepare("SELECT actor, MAX(at) as at FROM audit GROUP BY actor").all() as { actor: string; at: string }[];
      const lastSeen = new Map(lastSeenRows.map(r => [r.actor, r.at]));
      return all<Account>("users").map(u => ({ ...u, email: adminRoles.includes(user.role) ? u.email : "", hasPassword: credentialIds.has(u.id), lastSeenAt: lastSeen.get(u.name) || "" }));
    })(),
    assignments: teachingRole
      ? assignments.filter(a => classMap.has(a.classroomId) && subjectMap.has(a.subjectId))
      : assignments,
    extracurricularAssignments: adminRoles.includes(user.role)
      ? all<ExtracurricularAssignment>("extracurricularAssignments")
      : all<ExtracurricularAssignment>("extracurricularAssignments").filter(a => a.userId === user.id),
    lessonPlans: all<LessonPlan>("lessonPlans").filter(lp => {
      const c = classMap.get(lp.classroomId);
      const s = subjectMap.get(lp.subjectId);
      if (!c || !s) return false;
      // Tutor (termasuk yang merangkap wali) hanya dapat mengakses RPP untuk mapel yang benar-benar diampunya.
      return !teachingRole || canTeach(user, s, c, assignments);
    }),
    learningMedia: all<LearningMedia>("learningMedia").filter(m => {
      const c = classMap.get(m.classroomId);
      const s = subjectMap.get(m.subjectId);
      if (!c || !s) return false;
      return !teachingRole || canTeach(user, s, c, assignments);
    }),
    attendanceSessions: all<AttendanceSession>("attendanceSessions").filter(att => {
      const c = classMap.get(att.classroomId);
      if (!c) return false;
      if (!teachingRole || c.waliId === user.id) return true;
      if (!att.subjectId) return c.waliId === user.id || c.tutorId === user.id;
      const s = subjectMap.get(att.subjectId);
      return !!s && canTeach(user, s, c, assignments);
    }),
    audit: adminRoles.includes(user.role)
      ? db().prepare("SELECT * FROM audit ORDER BY at DESC LIMIT 100").all().map(row => ({ ...row })) as unknown as Audit[]
      : db().prepare("SELECT * FROM audit WHERE actor=? ORDER BY at DESC LIMIT 100").all(user.name).map(row => ({ ...row })) as unknown as Audit[],
    connection: adminRoles.includes(user.role) ? setting<Connection>("connection", { url: "", status: "Belum terhubung", checkedAt: "", lastSync: "" }) : { url: "", status: "Akses operator", checkedAt: "", lastSync: "" },
    staged: adminRoles.includes(user.role) ? stageSummary() : null,
    ...(canSeeHomeroom ? { revisions } : {}),
    ...(portalKeys ? { portalKeys } : {}),
    ...(adminRoles.includes(user.role) ? { dapodikLessons: lessons } : {}),
    ...(canSeeHomeroom ? { jobs: listJobs(user) } : {}),
    ...(sentReceipts ? { sentReceipts } : {}),
    ...(adminRoles.includes(user.role) ? { centralSyncConfirmations: setting<Record<string, CentralSyncConfirmation>>("centralSyncConfirmations", {}) } : {}),
    aiPolicy: getRoleAiPolicy(user.role),
    ...(user.role === "admin" ? { aiConfig: getAiConfig() } : {}),
    ...(canSeeHomeroom ? { supplementVisibility: setting<Record<string, boolean>>("supplementVisibility", {}) } : {}),
    gradingLock: currentGradingLock(),
    extracurricularCatalog: setting<string[]>(`dapodikEkskulCatalog:${profile.semester}`, []),
    extracurricularResults: setting<NonNullable<Boot["extracurricularResults"]>>(`dapodikEkskulResults:${profile.semester}`, [])
      .map(({ studentId, name, score, description }) => ({ studentId: `dapodik:${studentId}`, name, score, description }))
      .filter(r => teachingRole ? waliStudentIds.has(r.studentId) : studentMap.has(r.studentId)),
    kktpConfigs: Object.fromEntries(
      Object.entries(setting<Record<string, KktpConfig>>("kktpConfigs", {})).filter(([sid]) => subjectMap.has(sid))
    )
  };
}
type StagedPayload = {
  classrooms: { id: string; name: string; program: string; phase: string; level: string; semester: string }[];
  students: Omit<Student, "version" | "updatedAt">[];
  gtk: { id: string; name: string; titlePrefix?: string; titleSuffix?: string; email: string; role: Role; nip: string }[];
};
function computeStageDiff(payload?: StagedPayload): StageDiffSummary | undefined {
  if (!payload) return undefined;
  const oldClasses = all<Classroom>("classrooms");
  const oldStudents = all<Student>("students");
  const oldUsers = all<Account>("users");
  const lockedStudents = new Set([...all<Grade>("grades"), ...all<MidtermGrade>("midtermGrades"), ...all<AssessmentScore>("assessmentScores"), ...all<Report>("reports")].map(row => row.studentId));
  const lockedClasses = new Set(oldStudents.filter(s => lockedStudents.has(s.id)).map(s => s.classroomId));
  const classNames = new Map(oldClasses.map(c => [c.id, c.name]));
  for (const c of payload.classrooms) classNames.set(`dapodik:${c.id}`, c.name);
  let newCount = 0, updatedCount = 0, unchangedCount = 0, missingCount = 0, conflictCount = 0;
  const items: StageDiffItem[] = [];
  const push = (item: StageDiffItem) => { if (items.length < 60) items.push(item); };
  for (const c of payload.classrooms) {
    const old = oldClasses.find(x => x.id === `dapodik:${c.id}`);
    if (!old) { newCount++; push({ entity: "classrooms", id: c.id, name: c.name, status: "new" }); continue; }
    if (lockedClasses.has(old.id) && (old.semester !== c.semester || old.program !== c.program)) {
      conflictCount++;
      push({ entity: "classrooms", id: c.id, name: c.name, status: "conflict", note: `Paket/semester rombel berubah (${old.program} ${old.semester} → ${c.program} ${c.semester}) pada rombel yang sudah dinilai.` });
      continue;
    }
    const changes = [
      ["name", "Nama rombel", old.name, c.name],
      ["program", "Paket", old.program, c.program],
      ["phase", "Fase", old.phase, c.phase],
      ["level", "Tingkat", old.level, c.level],
      ["semester", "Semester", old.semester, c.semester]
    ].filter(([, , a, b]) => String(a || "") !== String(b || "")).map(([field, label, before, after]) => ({ field, label, before: String(before || "—"), after: String(after || "—") }));
    if (changes.length) { updatedCount++; push({ entity: "classrooms", id: c.id, name: c.name, status: "updated", changes }); }
    else unchangedCount++;
  }
  for (const old of oldClasses) {
    if (old.source === "dapodik" && !payload.classrooms.some(p => `dapodik:${p.id}` === old.id)) {
      missingCount++;
      push({ entity: "classrooms", id: old.id, name: old.name, status: "missing", note: "Tidak ada di tarikan sumber; tetap dipertahankan." });
    }
  }
  for (const s of payload.students) {
    const old = oldStudents.find(x => x.id === `dapodik:${s.id}`);
    if (!old) { newCount++; push({ entity: "students", id: s.id, name: s.name, status: "new" }); continue; }
    if (lockedStudents.has(old.id) && old.classroomId !== `dapodik:${s.classroomId}`) {
      conflictCount++;
      push({ entity: "students", id: s.id, name: s.name, status: "conflict", note: `Perpindahan rombel (${classNames.get(old.classroomId) || old.classroomId} → ${classNames.get(`dapodik:${s.classroomId}`) || s.classroomId}) pada warga belajar yang sudah memiliki nilai.` });
      continue;
    }
    const changes = [
      ["name", "Nama", old.name, s.name],
      ["nisn", "NISN", old.nisn, s.nisn],
      ["nis", "NIS", old.nis, s.nis],
      ["gender", "Jenis kelamin", old.gender, s.gender],
      ["classroomId", "Rombel", classNames.get(old.classroomId) || old.classroomId, classNames.get(`dapodik:${s.classroomId}`) || s.classroomId],
      ["guardian", "Wali", old.guardian, s.guardian],
      ...Object.entries({
        birthPlace: "Tempat lahir", birthDate: "Tanggal lahir", religion: "Agama", familyStatus: "Status keluarga",
        childOrder: "Anak ke", address: "Alamat", phone: "Telepon", originSchool: "Sekolah asal",
        acceptedClass: "Kelas diterima", acceptedDate: "Tanggal diterima", fatherName: "Ayah", motherName: "Ibu",
        fatherJob: "Pekerjaan ayah", motherJob: "Pekerjaan ibu", guardianJob: "Pekerjaan wali",
        parentAddress: "Alamat orang tua", parentPhone: "Telepon orang tua", guardianAddress: "Alamat wali", guardianPhone: "Telepon wali"
      }).filter(([key]) => key in s).map(([key, label]) => [key, label, String(old[key as keyof Student] ?? ""), String(s[key as keyof typeof s] ?? "")])
    ].filter(([, , a, b]) => String(a || "") !== String(b || "")).map(([field, label, before, after]) => ({ field, label, before: String(before || "—"), after: String(after || "—") }));
    if (changes.length) { updatedCount++; push({ entity: "students", id: s.id, name: s.name, status: "updated", changes }); }
    else unchangedCount++;
  }
  for (const old of oldStudents) {
    if (old.source === "dapodik" && !payload.students.some(p => `dapodik:${p.id}` === old.id)) {
      missingCount++;
      push({ entity: "students", id: old.id, name: old.name, status: "missing", note: "Tidak ada di tarikan sumber; tetap dipertahankan." });
    }
  }
  for (const g of payload.gtk) {
    const linked = setting<string>(`gtk:${g.id}`, "");
    const old = oldUsers.find(u => u.id === linked || (g.nip && u.nip === g.nip) || u.email === g.email);
    if (!old) { newCount++; push({ entity: "gtk", id: g.id, name: g.name, status: "new" }); continue; }
    if (old.role === "admin") { unchangedCount++; continue; }
    const nip = g.nip || old.nip || "";
    const nextPrefix = (g.titlePrefix || "").trim() || old.titlePrefix || "";
    const nextSuffix = (g.titleSuffix || "").trim() || old.titleSuffix || "";
    const changes = [
      ["name", "Nama", old.name, g.name],
      ["titlePrefix", "Gelar depan", old.titlePrefix || "", nextPrefix],
      ["titleSuffix", "Gelar belakang", old.titleSuffix || "", nextSuffix],
      ["role", "Peran", old.role, g.role],
      ["nip", "NIP/NUPTK", old.nip || "", nip]
    ].filter(([, , a, b]) => String(a || "") !== String(b || "")).map(([field, label, before, after]) => ({ field, label, before: String(before || "—"), after: String(after || "—") }));
    if (changes.length) { updatedCount++; push({ entity: "gtk", id: g.id, name: g.name, status: "updated", changes }); }
    else unchangedCount++;
  }
  items.sort((a, b) => {
    const order = { conflict: 0, missing: 1, updated: 2, new: 3 };
    return order[a.status] - order[b.status];
  });
  return { newCount, updatedCount, unchangedCount, missingCount, conflictCount, items };
}
function stageSummary() {
  const stage = setting<{ id: string; at: string; counts: Record<string, number>; warnings?: string[]; payload?: StagedPayload } | null>("stage", null);
  if (!stage) return null;
  const diff = computeStageDiff(stage.payload);
  return { id: stage.id, at: stage.at, counts: stage.counts, ...(stage.warnings?.length ? { warnings: stage.warnings } : {}), ...(diff ? { diff } : {}) };
}
function studentClass(id: string) {
  const student = get<Student>("students", id);
  const classroom = student && get<Classroom>("classrooms", student.classroomId);
  if (!student || !classroom) throw new Error("Warga belajar/rombel tidak ditemukan.");
  return { student, classroom };
}
export function assertEditable(studentId: string, semester: string, user?: Account) {
  if (user?.role === "admin") return;
  const reports = all<Report>("reports").filter(r => r.studentId === studentId && r.semester === semester);
  if (!reports.length) return;
  const hasPublished = reports.some(r => r.status === "PUBLISHED");
  // Rapor yang sudah terbit terkunci sampai revisi dibuka; status non-terbit tetap bisa diedit.
  if (hasPublished && !setting(`revision:${studentId}:${semester}`, false)) {
    throw new Error("Nilai dikunci karena rapor sudah terbit. Buka revisi rapor terlebih dahulu untuk memperbaiki nilai/deskripsi.");
  }
}
export function saveRecord(user: Account, kind: string, raw: Record<string, unknown>, options?: { calculation?: GradeCalculation }) {
  if (!(kind in schemas)) throw new Error("Jenis data tidak didukung.");
  const key = kind as keyof typeof schemas;
  const parsed = schemas[key].parse(raw);
  const id = typeof raw.id === "string" ? raw.id : undefined;
  const previous = id ? get<Base & Record<string, unknown>>(key, id) : undefined;
  if (id && !previous) throw new Error("Data tidak ditemukan.");
  if (id && typeof raw.version !== "number") throw new Error("Versi data diperlukan.");
  let record = { ...(key === "students" ? previous : {}), ...parsed, id, source: previous?.source || "local" } as Record<string, unknown>;
  if (["classrooms", "students", "subjects", "users"].includes(key)) assertRole(user, adminRoles);
  if (previous?.source === "dapodik" && ["students", "classrooms", "subjects"].includes(key)) {
    const allowed =
      key === "classrooms"
        ? ["tutorId", "waliId"]
        : key === "subjects"
          ? ["teacherId", "skk", "group", "order", "reportName", "shortName", "dapodikId"]
          : ["religion", "familyStatus", "childOrder", "address", "phone", "originSchool", "acceptedClass", "acceptedDate", "fatherName", "motherName", "parentAddress", "parentPhone", "fatherJob", "motherJob", "guardianAddress", "guardianPhone", "guardianJob"];
    for (const [field, value] of Object.entries(parsed)) if (!allowed.includes(field) && JSON.stringify(value) !== JSON.stringify(previous[field])) throw new Error("Identitas sumber Dapodik diperbarui melalui sinkronisasi.");
  }
  if (key === "classrooms") {
    const c = parsed as Omit<Classroom, keyof Base>;
    for (const assigned of [c.tutorId, c.waliId]) if (assigned && !get("users", assigned)) throw new Error("Akun penugasan tidak ditemukan.");
    if (previous && (previous.semester !== c.semester || previous.program !== c.program) && all<Student>("students").some(s => s.classroomId === id)) throw new Error("Paket/semester rombel berisi warga belajar tidak dapat diubah. Buat rombel baru.");
  }
  if (key === "students") {
    const s = parsed as Omit<Student, keyof Base>;
    if (!get("classrooms", s.classroomId)) throw new Error("Rombel tidak ditemukan.");
    if (previous && previous.classroomId !== s.classroomId && (all<Grade>("grades").some(g => g.studentId === id) || all<MidtermGrade>("midtermGrades").some(g => g.studentId === id) || all<AssessmentScore>("assessmentScores").some(g => g.studentId === id))) throw new Error("Warga belajar yang sudah memiliki nilai tidak dapat dipindah langsung. Buat keanggotaan semester baru.");
    if (s.nisn && all<Student>("students").some(x => x.id !== id && x.nisn === s.nisn && x.classroomId === s.classroomId)) throw new Error("NISN sudah ada dalam rombel.");
  }
  if (key === "subjects") {
    const s = parsed as Omit<Subject, keyof Base>;
    if (s.teacherId && !get("users", s.teacherId)) throw new Error("Tutor tidak ditemukan.");
    if (previous && (previous.program !== s.program || previous.semester !== s.semester) && (all<Grade>("grades").some(g => g.subjectId === id) || all<MidtermGrade>("midtermGrades").some(g => g.subjectId === id))) throw new Error("Paket/semester mapel yang memiliki nilai tidak dapat diubah.");
    if (all<Subject>("subjects").some(x => x.id !== id && x.code === s.code && x.program === s.program && x.semester === s.semester)) throw new Error("Kode mapel sudah digunakan pada paket dan semester ini.");
  }
  if (key === "objectives") {
    const objective = parsed as Objective;
    if (previous && previous.subjectId !== objective.subjectId) {
      const oldSubject = get<Subject>("subjects", String(previous.subjectId));
      if (!oldSubject || !canTeach(user, oldSubject, null, all<Assignment>("assignments"))) throw new Error("Tidak memiliki penugasan mata pelajaran asal.");
      if (all<Assessment>("assessments").some(a => a.objectiveId === previous.id) || all<Grade>("grades").some(g => g.achievedObjectiveIds?.includes(previous.id) || g.improvementObjectiveIds?.includes(previous.id))) throw new Error("TP yang sudah dipakai tetap dapat disunting, tetapi tidak dapat dipindahkan ke mapel lain.");
    }
    const ref = z.string().max(80).parse(raw.curriculumVersionId ?? previous?.curriculumVersionId ?? "");
    if (ref) {
      const selected = setting<CurriculumVersion[]>("curriculumVersions",[]).find(v => v.id === ref);
      if (!selected || selected.program !== get<Subject>("subjects",objective.subjectId)?.program) throw new Error("Versi kurikulum tidak sesuai paket mapel.");
      record.reference = `${selected.title} · ${selected.edition}`;
    }
    record.curriculumVersionId = ref;
    const subject = get<Subject>("subjects", objective.subjectId);
    if (!subject || !canTeach(user, subject, null, all<Assignment>("assignments"))) throw new Error("Tidak memiliki penugasan mata pelajaran.");
  }
  if (key === "assessments" || key === "assessmentScores") {
    if (key === "assessmentScores") assertRole(user, ["tutor", "wali", "kepala"]);
    const assessment = key === "assessments" ? parsed as Assessment : get<Assessment>("assessments", (parsed as AssessmentScore).assessmentId);
    if (!assessment) throw new Error("Asesmen tidak ditemukan.");
    const subject = get<Subject>("subjects", assessment.subjectId);
    const classroom = get<Classroom>("classrooms", assessment.classroomId);
    if (!subject || !classroom || subject.program !== classroom.program || subject.semester !== classroom.semester) throw new Error("Rombel dan mapel asesmen tidak sesuai.");
    if (key === "assessmentScores" && user.role !== "admin") {
      const reason = gradingLockReason(classroom.id);
      if (reason) throw new Error(reason);
    };
    if (!canTeach(user, subject, classroom, all<Assignment>("assignments"))) throw new Error("Tidak memiliki penugasan asesmen.");
    if (key === "assessments") {
      if (assessment.objectiveId && get<Objective>("objectives", assessment.objectiveId)?.subjectId !== assessment.subjectId) throw new Error("Tujuan pembelajaran tidak sesuai mapel.");
      if (previous && (previous.classroomId !== assessment.classroomId || previous.subjectId !== assessment.subjectId)) throw new Error("Rombel dan mapel asesmen tidak dapat dipindah. Buat asesmen baru.");
      for (const s of all<Student>("students").filter(s => s.classroomId === classroom.id)) assertEditable(s.id, classroom.semester, user);
    } else {
      const value = parsed as AssessmentScore;
      if (get<Student>("students", value.studentId)?.classroomId !== classroom.id) throw new Error("Warga belajar bukan anggota rombel asesmen.");
      if (previous && (previous.studentId !== value.studentId || previous.assessmentId !== value.assessmentId)) throw new Error("Identitas hasil asesmen tidak dapat diubah.");
      const match = all<AssessmentScore>("assessmentScores").find(s => s.assessmentId === value.assessmentId && s.studentId === value.studentId);
      if (match && match.id !== id) throw new Error("Hasil asesmen sudah ada. Muat ulang.");
      assertEditable(value.studentId, classroom.semester, user);
    }
  }
  if (key === "grades" || key === "midtermGrades" || key === "homeroom") {
    if (key === "homeroom") {
      const home = parsed as Homeroom;
      if (home.activities && previous && home.extracurricular !== previous.extracurricular && JSON.stringify(home.activities) === JSON.stringify(previous.activities)) {
        // An older editor can change the text while echoing the original structured rows.
        delete record.activities;
      } else if (home.activities) record.extracurricular = z.string().max(3000).parse(activityText(home.activities));
      else if (home.extracurricular === previous?.extracurricular) record.activities = previous.activities;
      record.rubric = z.partialRecord(z.enum(dimensions), z.enum(["Dengan bimbingan", "Mandiri", "Konsisten"])).parse(raw.rubric ?? previous?.rubric ?? {});
      record.habits = z.partialRecord(z.enum(habitCodes), z.enum(habitRatings)).parse(raw.habits ?? previous?.habits ?? {});
    }
    const value = parsed as Grade | MidtermGrade | Homeroom;
    const { classroom } = studentClass(value.studentId);
    if (classroom.semester !== value.semester) throw new Error("Semester tidak sesuai dengan rombel.");
    if ((key === "grades" || key === "midtermGrades") && user.role !== "admin") {
      const reason = gradingLockReason(classroom.id);
      if (reason) throw new Error(reason);
    }
    if (key === "grades") {
      assertRole(user, ["tutor", "wali", "kepala"]);
      const grade = value as Grade;
      const subject = get<Subject>("subjects", grade.subjectId);
      if (!subject || subject.program !== classroom.program || subject.semester !== grade.semester) throw new Error("Mapel tidak sesuai paket/semester.");
      if (classMapping(classroom).subjects[subject.id]?.excluded) throw new Error("Mapel tidak digunakan pada mapping rombel ini.");
      if (!canTeach(user, subject, classroom, all<Assignment>("assignments"))) throw new Error("Tidak memiliki penugasan penilaian.");
      const prevGrade = previous as unknown as Grade | undefined;
      // Nilai yang sudah lengkap langsung masuk rekap wali kelas: tanpa tombol kirim
      // dan tanpa konfirmasi wali kelas, namun tetap boleh disunting selama rapor terkunci.
      const completed = grade.score !== null && grade.score !== undefined && Boolean(String(grade.description || "").trim());
      record.workflowStatus = completed ? "TERKIRIM" : "DRAF";
      if (completed) record.submittedAt = new Date().toISOString();
      record.reviewNote = "";
      record.reviewedBy = "";
      record.reviewedAt = "";
      if (grade.originalScore !== undefined) record.originalScore = grade.originalScore;
      else if (prevGrade?.originalScore !== undefined) record.originalScore = prevGrade.originalScore;
      if (grade.remedialScore !== undefined) record.remedialScore = grade.remedialScore;
      else if (prevGrade?.remedialScore !== undefined) record.remedialScore = prevGrade.remedialScore;
      if (grade.remedialPolicy !== undefined) record.remedialPolicy = grade.remedialPolicy;
      else if (prevGrade?.remedialPolicy !== undefined) record.remedialPolicy = prevGrade.remedialPolicy;
      if (grade.remedialNote !== undefined) record.remedialNote = grade.remedialNote;
      else if (prevGrade?.remedialNote !== undefined) record.remedialNote = prevGrade.remedialNote;
      const achieved = grade.achievedObjectiveIds ?? (previous?.achievedObjectiveIds as string[] | undefined);
      const improvement = grade.improvementObjectiveIds ?? (previous?.improvementObjectiveIds as string[] | undefined);
      if (achieved?.length || improvement?.length) {
        const subjectObjectives = new Map(all<Objective>("objectives").filter(o => o.subjectId === grade.subjectId).map(o => [o.id, o]));
        for (const oid of [...(achieved || []), ...(improvement || [])]) {
          const objective = subjectObjectives.get(oid);
          if (!objective) throw new Error("Tujuan pembelajaran yang dipilih tidak sesuai mata pelajaran.");
          if (!matchesObjectivePhase(objective.phase, classroom.phase) && !prevGrade?.achievedObjectiveIds?.includes(oid) && !prevGrade?.improvementObjectiveIds?.includes(oid)) throw new Error("Tujuan pembelajaran yang dipilih tidak sesuai fase rombel.");
        }
        const achievedSet = new Set(achieved || []);
        if ((improvement || []).some(oid => achievedSet.has(oid))) throw new Error("TP tercapai optimal dan TP perlu peningkatan tidak boleh sama.");
        record.achievedObjectiveIds = [...achievedSet];
        record.improvementObjectiveIds = [...new Set(improvement || [])];
      } else {
        record.achievedObjectiveIds = [];
        record.improvementObjectiveIds = [];
      }
      if (options?.calculation) record.calculation = options.calculation;
      else if (previous?.calculation && previous.score === grade.score) record.calculation = previous.calculation;
    } else if (key === "midtermGrades") {
      // PTS mengikuti hak penilaian yang sama dengan nilai rapor, tetapi disimpan terpisah:
      // tidak mengubah nilai akhir, tidak masuk snapshot rapor, dan nilai kosong tetap kosong.
      assertRole(user, ["tutor", "wali", "kepala"]);
      const midterm = value as MidtermGrade;
      const subject = get<Subject>("subjects", midterm.subjectId);
      if (!subject || subject.program !== classroom.program || subject.semester !== midterm.semester) throw new Error("Mapel tidak sesuai paket/semester.");
      if (classMapping(classroom).subjects[subject.id]?.excluded) throw new Error("Mapel tidak digunakan pada mapping rombel ini.");
      if (!canTeach(user, subject, classroom, all<Assignment>("assignments"))) throw new Error("Tidak memiliki penugasan penilaian.");
    } else {
      const isCoach = all<ExtracurricularAssignment>("extracurricularAssignments").some(a => a.userId === user.id && a.semester === value.semester);
      if (!(user.role === "admin" || ((user.role === "wali" || user.role === "tutor" || user.role === "kepala") && (classroom.waliId === user.id || classroom.tutorId === user.id || isCoach)))) throw new Error("Tidak memiliki penugasan wali kelas/tutor pendamping/pembina ekstrakurikuler.");
      const decErr = validateDecision((value as Homeroom).decision, value.semester, classroom.program, classroom.level);
      if (decErr) throw new Error(decErr);
    }
    const hasSubject = key === "grades" || key === "midtermGrades";
    if (previous && (previous.studentId !== value.studentId || previous.semester !== value.semester || (hasSubject && previous.subjectId !== (value as Grade).subjectId))) throw new Error("Identitas nilai tidak dapat diubah.");
    assertEditable(value.studentId, value.semester, user);
    const match = all<Grade & Homeroom>(key).find(g => g.studentId === value.studentId && g.semester === value.semester && (!hasSubject || g.subjectId === (value as Grade).subjectId));
    if (match && match.id !== id) throw new Error("Data sudah ada. Muat ulang untuk menyunting.");
  }
  if (key === "users") {
    assertRole(user, ["admin"]);
    const account = parsed as Omit<Account, keyof Base> & { password?: string };
    record.extraRoles = z.array(z.enum(staffRoles)).max(5).parse(raw.extraRoles ?? previous?.extraRoles ?? []).filter(r => r !== account.role);
    record.mustChangePassword = account.password ? account.password === initialPassword : previous?.mustChangePassword === true;
    checkLoginAliases(account,id);
    if (!id && !account.password) throw new Error("Kata sandi diperlukan untuk akun baru.");
    if (id === user.id && (!account.active || account.role !== "admin")) throw new Error("Anda tidak dapat menonaktifkan atau menurunkan peran akun sendiri.");
    delete record.password;
    const result = put("users", record, id ? raw.version as number : 0);
    if (account.password) {
      db().prepare("INSERT INTO credentials VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET email=excluded.email,password=excluded.password").run(result.id, account.email, hashPassword(account.password));
      db().prepare("DELETE FROM sessions WHERE user_id=?").run(result.id);
    } else db().prepare("UPDATE credentials SET email=? WHERE user_id=?").run(account.email, result.id);
    audit(user.name, id ? "Ubah akun" : "Tambah akun", account.email);
    return result;
  }
  if (key === "lessonPlans") {
    assertRole(user, ["admin", "tutor", "wali", "kepala"]);
    const lp = parsed as Omit<LessonPlan, keyof Base | "teacherId">;
    const classroom = get<Classroom>("classrooms", lp.classroomId);
    const subject = get<Subject>("subjects", lp.subjectId);
    if (!classroom || !subject) throw new Error("Rombel atau mata pelajaran tidak ditemukan.");
    if (classroom.semester !== lp.semester || subject.semester !== lp.semester || subject.program !== classroom.program) {
      throw new Error("Rombel, mapel, dan semester rencana pembelajaran tidak sesuai.");
    }
    if (["tutor", "wali"].includes(user.role) && !canTeach(user, subject, classroom, all<Assignment>("assignments"))) {
      throw new Error("Anda hanya dapat membuat atau menyunting rencana pembelajaran pada mata pelajaran yang Anda ampu.");
    }
    const validObjIds = new Set(all<Objective>("objectives").filter(o => o.subjectId === subject.id).map(o => o.id));
    if (lp.objectiveIds.some(oid => !validObjIds.has(oid))) {
      throw new Error("Tujuan pembelajaran yang dipilih tidak sesuai mata pelajaran.");
    }
    record.teacherId = (previous?.teacherId as string | undefined) || user.id;
  }
  if (key === "learningMedia") {
    assertRole(user, ["admin", "tutor", "wali", "kepala"]);
    const media = parsed as Omit<LearningMedia, keyof Base | "teacherId">;
    const classroom = get<Classroom>("classrooms", media.classroomId);
    const subject = get<Subject>("subjects", media.subjectId);
    if (!classroom || !subject) throw new Error("Rombel atau mata pelajaran tidak ditemukan.");
    if (classroom.semester !== media.semester || subject.semester !== media.semester || subject.program !== classroom.program) {
      throw new Error("Rombel, mapel, dan semester media pembelajaran tidak sesuai.");
    }
    if (["tutor", "wali"].includes(user.role) && !canTeach(user, subject, classroom, all<Assignment>("assignments"))) {
      throw new Error("Anda hanya dapat mengelola media pembelajaran pada mata pelajaran yang Anda ampu.");
    }
    record.teacherId = (previous?.teacherId as string | undefined) || user.id;
  }
  if (key === "attendanceSessions") {
    assertRole(user, ["admin", "tutor", "wali", "kepala"]);
    const att = parsed as Omit<AttendanceSession, keyof Base | "teacherId">;
    const classroom = get<Classroom>("classrooms", att.classroomId);
    if (!classroom || classroom.semester !== att.semester) throw new Error("Rombel atau semester absensi tidak sesuai.");
    if (att.subjectId) {
      const subject = get<Subject>("subjects", att.subjectId);
      if (!subject || subject.program !== classroom.program || subject.semester !== att.semester) {
        throw new Error("Mata pelajaran absensi tidak sesuai paket/semester.");
      }
      if (["tutor", "wali"].includes(user.role) && classroom.waliId !== user.id && !canTeach(user, subject, classroom, all<Assignment>("assignments"))) {
        throw new Error("Anda tidak memiliki penugasan untuk mencatat absensi pada rombel-mapel ini.");
      }
    } else if (["tutor", "wali"].includes(user.role) && classroom.waliId !== user.id && classroom.tutorId !== user.id) {
      throw new Error("Absensi harian rombel hanya dapat dicatat oleh wali kelas atau admin.");
    }
    const memberIds = new Set(all<Student>("students").filter(s => s.classroomId === classroom.id).map(s => s.id));
    const filteredRecords: AttendanceSession["records"] = {};
    for (const [sid, entry] of Object.entries(att.records || {})) {
      if (memberIds.has(sid)) filteredRecords[sid] = entry;
    }
    record.records = filteredRecords;
    record.teacherId = (previous?.teacherId as string | undefined) || user.id;
  }
  if (key === "assignments") {
    assertRole(user, ["admin"]);
    const a = parsed as Omit<Assignment, keyof Base>;
    const account = get<Account>("users", a.userId);
    if (!account) throw new Error("Akun tutor tidak ditemukan.");
    if (!accountRoles(account).some(r => r === "tutor" || r === "wali")) throw new Error("Penugasan hanya untuk akun tutor atau wali pengampu.");
    const subject = get<Subject>("subjects", a.subjectId);
    const classroom = get<Classroom>("classrooms", a.classroomId);
    if (!subject || !classroom) throw new Error("Mapel atau rombel tidak ditemukan.");
    if (subject.program !== classroom.program || subject.semester !== classroom.semester) throw new Error("Paket dan semester rombel harus sesuai dengan mapel.");
    if (all<Assignment>("assignments").some(x => x.id !== id && x.subjectId === a.subjectId && x.classroomId === a.classroomId)) throw new Error("Penugasan untuk rombel dan mapel ini sudah ada. Sunting penugasan yang ada.");
  }
  if (key === "extracurricularAssignments") {
    assertRole(user, adminRoles);
    const a = parsed as Omit<ExtracurricularAssignment, keyof Base>;
    const account = get<Account>("users", a.userId);
    if (!account) throw new Error("Akun pembina tidak ditemukan.");
    if (!accountRoles(account).some(r => r === "tutor" || r === "wali" || r === "kepala")) throw new Error("Penugasan pembina hanya untuk akun tutor/wali/kepala.");
    if (all<ExtracurricularAssignment>("extracurricularAssignments").some(x => x.id !== id && x.userId === a.userId && x.activity === a.activity && x.semester === a.semester)) {
      throw new Error("Pembina sudah ditugaskan pada kegiatan ini.");
    }
  }
  const result = put(key, record, id ? raw.version as number : 0);
  audit(user.name, id ? "Perbarui data" : "Tambah data", `${key} · ${result.id}`);
  return result;
}
export function saveInstitution(user: Account, value: unknown) {
  assertRole(user, adminRoles);
  const data = institutionSchema.parse(value);
  const old = institution();
  if (old.npsn && data.npsn !== old.npsn && all<Report>("reports").length) throw new Error("NPSN tidak dapat diganti setelah ada rapor. Gunakan instalasi baru untuk lembaga lain.");
  setSetting(`reportDate:${old.semester}`,old.reportDate);
  if (data.semester !== old.semester && data.reportDate === old.reportDate) data.reportDate = setting(`reportDate:${data.semester}`,data.reportDate);
  setSetting(`reportDate:${data.semester}`,data.reportDate);
  setSetting("institution", data);
  audit(user.name, "Perbarui profil", data.name);
}
export function submitReport(user: Account, studentId: string) {
  const { student, classroom } = studentClass(studentId);
  const isClassStaff = (user.role === "wali" || user.role === "tutor") && (classroom.waliId === user.id || classroom.tutorId === user.id);
  if (!(user.role === "admin" || isClassStaff)) {
    throw new Error("Hanya wali kelas/tutor rombel yang ditugaskan atau admin yang dapat menerbitkan rapor.");
  }
  const profile = institution();
  const subjects = all<Subject>("subjects");
  const grades = all<Grade>("grades");
  const homeroom = all<Homeroom>("homeroom").find(h => h.studentId === studentId && h.semester === profile.semester);
  const orderedSubjects = subjectsForReport(subjects, classroom, profile.semester);
  const issues = validateReport(profile, student, classroom, orderedSubjects, grades, homeroom);
  if (issues.length) throw new Error(issues.join("\n"));
  const waliAccount = get<Account>("users", classroom.waliId);
  if (!classroom.waliId || !waliAccount?.name) throw new Error("Tetapkan akun wali kelas pada rombel.");
  const earlier = all<Report>("reports").filter(r => r.studentId === studentId && r.semester === profile.semester);
  if (earlier.length && !setting(`revision:${studentId}:${profile.semester}`, false)) throw new Error("Rapor sudah diterbitkan. Buka revisi terlebih dahulu untuk membuat revisi baru.");
  // Pengajuan lama yang masih tertunda (data sebelum alur langsung) digantikan penerbitan terbaru.
  for (const pending of earlier.filter(r => r.status !== "PUBLISHED")) {
    db().prepare("DELETE FROM records WHERE kind='reports' AND id=?").run(pending.id);
  }
  const reason = setting(`revision-reason:${studentId}:${profile.semester}`, "");
  const snapshot = {
    institution: profile, student, classroom, homeroom: homeroom!,
    ...supplementSchoolSnapshot(student.source),
    grades: orderedSubjects.map(s => ({ ...grades.find(g => g.studentId === studentId && g.subjectId === s.id && g.semester === profile.semester)!, subject: s })),
    waliName: formatPersonName(waliAccount),
    waliNip: waliAccount.nip || "",
    templateVersion: KM_REPORT_TEMPLATE
  };
  const report = put("reports", { studentId, semester: profile.semester, revision: Math.max(0, ...earlier.map(r => r.revision)) + 1, status: "PUBLISHED" as const, reason, snapshot, checksum: createHash("sha256").update(JSON.stringify(snapshot)).digest("hex"), publishedAt: new Date().toISOString() });
  setSetting(`revision:${studentId}:${profile.semester}`, false);
  audit(user.name, "Terbitkan rapor", `${student.name} · revisi ${report.revision}`);
  return report;
}
export function generateReport(user: Account, studentId: string) {
  const { student, classroom } = studentClass(studentId);
  const isClassStaff = (user.role === "wali" || user.role === "tutor") && (classroom.waliId === user.id || classroom.tutorId === user.id);
  if (!(user.role === "admin" || user.role === "kepala" || isClassStaff)) {
    throw new Error("Hanya admin, kepala PKBM, atau wali kelas/tutor rombel yang ditugaskan yang dapat menerbitkan rapor.");
  }
  const profile = institution();
  const subjects = all<Subject>("subjects");
  const grades = all<Grade>("grades");
  const homeroom = all<Homeroom>("homeroom").find(h => h.studentId === studentId && h.semester === profile.semester);
  const orderedSubjects = subjectsForReport(subjects, classroom, profile.semester);
  const issues = validateReport(profile, student, classroom, orderedSubjects, grades, homeroom);
  if (issues.length) throw new Error(issues.join("\n"));
  const waliAccount = get<Account>("users", classroom.waliId);
  if (!classroom.waliId || !waliAccount?.name) throw new Error("Tetapkan akun wali kelas pada rombel.");
  const earlier = all<Report>("reports").filter(r => r.studentId === studentId && r.semester === profile.semester);
  const hasPublished = earlier.some(r => r.status === "PUBLISHED");
  if (hasPublished && !setting(`revision:${studentId}:${profile.semester}`, false)) {
    throw new Error("Rapor sudah diterbitkan. Buka revisi terlebih dahulu untuk membuat revisi baru.");
  }
  // Bersihkan pengajuan tertunda (SUBMITTED/REVIEWED) agar langsung digantikan snapshot terbit terbaru
  for (const pending of earlier.filter(r => r.status !== "PUBLISHED")) {
    db().prepare("DELETE FROM records WHERE kind='reports' AND id=?").run(pending.id);
  }
  const reason = setting(`revision-reason:${studentId}:${profile.semester}`, "");
  const snapshot = {
    institution: profile, student, classroom, homeroom: homeroom!,
    ...supplementSchoolSnapshot(student.source),
    grades: orderedSubjects.map(s => ({ ...grades.find(g => g.studentId === studentId && g.subjectId === s.id && g.semester === profile.semester)!, subject: s })),
    waliName: formatPersonName(waliAccount),
    waliNip: waliAccount.nip || "",
    templateVersion: KM_REPORT_TEMPLATE
  };
  const nextRevision = Math.max(0, ...earlier.filter(r => r.status === "PUBLISHED").map(r => r.revision)) + 1;
  const report = put("reports", {
    studentId,
    semester: profile.semester,
    revision: nextRevision,
    status: "PUBLISHED" as const,
    reason,
    snapshot,
    checksum: createHash("sha256").update(JSON.stringify(snapshot)).digest("hex"),
    publishedAt: new Date().toISOString()
  });
  setSetting(`revision:${studentId}:${profile.semester}`, false);
  audit(user.name, "Generate & terbitkan rapor", `${student.name} · revisi ${report.revision}`);
  return report;
}
function finalizeOpenRevisions(user: Account, lockedClassIds?: string[]) {
  const profile = institution();
  const classSet = lockedClassIds && lockedClassIds.length ? new Set(lockedClassIds) : null;
  const targetClasses = all<Classroom>("classrooms").filter(
    c => c.semester === profile.semester && (!classSet || classSet.has(c.id))
  );
  const classById = new Map(targetClasses.map(c => [c.id, c]));
  const students = all<Student>("students").filter(s => classById.has(s.classroomId));

  let completed = 0;
  const pending: { studentId: string; name: string; classroom: string; reason: string }[] = [];

  for (const student of students) {
    if (!setting(`revision:${student.id}:${profile.semester}`, false)) continue;
    try {
      generateReport(user, student.id);
      completed++;
    } catch (e) {
      const cls = classById.get(student.classroomId);
      pending.push({
        studentId: student.id,
        name: student.name,
        classroom: cls?.name || "",
        reason: e instanceof Error ? e.message.replace(/\n+/g, " · ") : "Data belum lengkap."
      });
    }
  }

  if (completed > 0 || pending.length > 0) {
    audit(
      user.name,
      "Finalisasi revisi otomatis saat tutup penilaian",
      `${completed} selesai${pending.length ? ` · ${pending.length} belum lengkap` : ""}`
    );
  }
  return { completed, pending };
}

export function transitionReport(user: Account, id: string, action: string, reason: string) {
  if (action === "revise") assertRole(user, ["admin", "kepala", "tutor", "wali"]);
  else assertRole(user, ["admin", "kepala"]);
  const report = get<Report>("reports", id);
  if (!report) throw new Error("Rapor tidak ditemukan.");
  if (action === "revise") {
    const { classroom } = studentClass(report.studentId);
    if (!canAccessClass(user, classroom)) throw new Error("Tidak memiliki akses ke rombel ini.");
  }
  // Penerbitan langsung: rapor yang sudah lengkap tidak menunggu konfirmasi kepala sekolah.
  if (action === "publish" && (report.status === "SUBMITTED" || report.status === "REVIEWED")) put("reports", { ...report, status: "PUBLISHED", publishedAt: new Date().toISOString() });
  else if (action === "return" && report.status !== "PUBLISHED") {
    if (!reason.trim()) throw new Error("Alasan pengembalian wajib diisi.");
    db().prepare("DELETE FROM records WHERE kind='reports' AND id=?").run(id);
    setSetting(`revision:${report.studentId}:${report.semester}`, true);
    setSetting(`revision-reason:${report.studentId}:${report.semester}`, reason);
  } else if (action === "revise" && report.status === "PUBLISHED") {
    if (!reason.trim()) throw new Error("Alasan revisi wajib diisi.");
    if (all<Report>("reports").some(r => r.studentId === report.studentId && r.semester === report.semester && r.status !== "PUBLISHED")) throw new Error("Masih ada revisi yang sedang diproses.");
    setSetting(`revision:${report.studentId}:${report.semester}`, true);
    setSetting(`revision-reason:${report.studentId}:${report.semester}`, reason);
  } else throw new Error("Transisi status tidak valid.");
  audit(user.name, `Rapor: ${action}`, `${id}${reason ? ` · ${reason}` : ""}`);
}
function importGtk(user: Account, raw: unknown) {
  assertRole(user, ["admin"]);
  if (!Array.isArray(raw) || !raw.length || raw.length > 500) throw new Error("Impor GTK memerlukan 1–500 akun per berkas.");
  const records = raw.map(r => gtkRecordSchema.parse(r));
  const seenEmails = new Set<string>();
  const seenPairs = new Set<string>();
  let created = 0, updated = 0, added = 0;
  for (const record of records) {
    if (seenEmails.has(record.email)) throw new Error(`Email duplikat pada berkas: ${record.email}`);
    seenEmails.add(record.email);
    const existing = all<Account>("users").find(u => u.email === record.email);
    if ((existing?.version || 0) !== record.version) throw new Error(`Versi akun ${record.email} telah berubah. Unduh template terbaru.`);
    checkLoginAliases({ ...existing, ...record },existing?.id);
    const saved = put("users", { ...(existing || {}), id: existing?.id, name: record.name, email: record.email, role: record.role, active: existing?.active ?? true, nip: record.nip }, record.version);
    if (existing) updated++; else created++;
    for (const assignment of record.assignments) {
      const pair = `${assignment.subjectId}:${assignment.classroomId}`;
      if (seenPairs.has(pair)) throw new Error("Pasangan rombel dan mapel duplikat pada berkas.");
      seenPairs.add(pair);
      const subject = get<Subject>("subjects", assignment.subjectId);
      const classroom = get<Classroom>("classrooms", assignment.classroomId);
      if (!subject || !classroom || subject.program !== classroom.program || subject.semester !== classroom.semester) throw new Error("Relasi penugasan rombel dan mapel tidak sesuai.");
      const taken = all<Assignment>("assignments").find(x => x.subjectId === assignment.subjectId && x.classroomId === assignment.classroomId);
      if (taken) {
        if (taken.userId !== saved.id) throw new Error("Penugasan rombel dan mapel sudah dimiliki tutor lain.");
        continue;
      }
      put("assignments", { userId: saved.id, subjectId: assignment.subjectId, classroomId: assignment.classroomId });
      added++;
    }
  }
  audit(user.name, "Impor GTK", `${created} akun baru · ${updated} diperbarui · ${added} penugasan`);
  return { created, updated, assignments: added };
}
// Penyelarasan GTK dari Web Service Dapodik (PTK). Pencocokan memakai NIP lalu email,
// bukan versi, karena sumber tidak mengirim versi akun kita. Akun administrator
// tidak pernah disentuh, dan akun baru dibuat tanpa kata sandi.
export function syncDapodikGtk(user: Account, records: { id: string; name: string; titlePrefix?: string; titleSuffix?: string; email: string; role: Role; extraRoles?: Role[]; nip: string }[]) {
  assertRole(user, ["admin"]);
  let created = 0, updated = 0, skipped = 0;
  for (const record of records) {
    const linkKey = `gtk:${record.id}`;
    const linked = setting<string>(linkKey,"");
    const candidates = all<Account>("users").filter(u => u.id === linked || (record.nip && u.nip === record.nip) || u.email === record.email);
    if (candidates.length > 1) throw new Error("Identitas GTK cocok dengan lebih dari satu akun. Periksa NIP dan email.");
    const existing = candidates[0];
    checkLoginAliases({ username:existing?.username, email:existing?.email || record.email, nip:record.nip },existing?.id);
    const titlePrefix = (record.titlePrefix || "").trim();
    const titleSuffix = (record.titleSuffix || "").trim();
    const incomingRoles = [...new Set([record.role, ...(record.extraRoles || [])])].filter(r => r !== "siswa");
    const role = record.role;
    const extraRoles = incomingRoles.filter(r => r !== role);
    if (!existing) {
      const createdAccount = put("users", { name: record.name, ...(titlePrefix ? { titlePrefix } : {}), ...(titleSuffix ? { titleSuffix } : {}), email: record.email, role, extraRoles, nip: record.nip, active: true });
      setSetting(linkKey,createdAccount.id);
      created++;
      continue;
    }
    if (existing.role === "admin") { skipped++; continue; }
    setSetting(linkKey,existing.id);
    const nip = record.nip || existing.nip;
    const nextPrefix = titlePrefix || existing.titlePrefix || "";
    const nextSuffix = titleSuffix || existing.titleSuffix || "";
    // Pertahankan peran ganda yang sudah ada (mis. kepala yang juga tutor) saat sinkron Dapodik.
    const mergedExtra = [...new Set([...(existing.extraRoles || []), ...extraRoles, ...(existing.role !== role ? [existing.role] : [])])]
      .filter((r): r is Role => r !== role && r !== "admin" && staffRoles.includes(r as typeof staffRoles[number]));
    const nextRoles = mergedExtra;
    const rolesChanged = JSON.stringify(nextRoles) !== JSON.stringify(existing.extraRoles || []);
    if (existing.name !== record.name || existing.role !== role || rolesChanged || nip !== existing.nip || (existing.titlePrefix || "") !== nextPrefix || (existing.titleSuffix || "") !== nextSuffix) {
      put("users", { ...existing, name: record.name, titlePrefix: nextPrefix, titleSuffix: nextSuffix, role, extraRoles: nextRoles, nip }, existing.version);
      updated++;
    }
  }
  return { created, updated, skipped };
}
export function mutate(user: Account, action: string, data: Record<string, unknown>): unknown {
  if (user.role === "siswa") throw new Error("Akun siswa tidak memiliki izin mengubah data sekolah.");
  return transaction(() => {
    if (action === "generate-account" || action === "reset-password") {
      assertRole(user, ["admin"]);
      const target = get<Account>("users", z.string().parse(data.id));
      if (!target?.active) throw new Error("Pilih akun aktif.");
      const hasPassword = !!db().prepare("SELECT 1 FROM credentials WHERE user_id=?").get(target.id);
      if (action === "generate-account" && hasPassword && target.username) throw new Error("Akun sudah memiliki username dan kata sandi. Gunakan reset.");
      let username = target.username;
      if (!username || data.reformatUsername === true) {
        const used = new Set(
          all<Account>("users")
            .filter(a => a.id !== target.id)
            .flatMap(a => [a.email, a.nip, a.username].filter(Boolean).map(v => v!.toLowerCase()))
        );
        username = buildCleanUsername(target.name, { nip: target.nip, preferNip: data.preferNip === true, used, fallback: "gtk" });
      }
      put("users", { ...target, username, mustChangePassword: true }, z.number().int().parse(data.version));
      db().prepare("INSERT INTO credentials VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET password=excluded.password,email=excluded.email").run(target.id, target.email, hashPassword(initialPassword));
      db().prepare("DELETE FROM sessions WHERE user_id=?").run(target.id);
      db().prepare("DELETE FROM attempts WHERE key=?").run(`auth:${target.id}`);
      audit(user.name, action === "generate-account" ? "Generate akun" : "Reset kata sandi", username);
      return { username };
    }
    if (action === "reformat-usernames") {
      assertRole(user, ["admin"]);
      const preferNip = data.preferNip === true;
      const allUsers = all<Account>("users");
      const taken = new Set(allUsers.flatMap(a => [a.email, a.nip].filter(Boolean).map(v => v!.toLowerCase())));
      let updated = 0;
      const items: { id: string; name: string; before: string; username: string }[] = [];
      // Reserve administrator own username if clean
      for (const u of allUsers) {
        if (u.id === user.id && u.username && !u.username.includes(".")) taken.add(u.username.toLowerCase());
      }
      for (const target of allUsers) {
        if (!target.active || !target.username) continue;
        if (target.id === user.id && !target.username.includes(".")) continue;
        const perUserTaken = new Set(taken);
        if (target.nip) perUserTaken.delete(target.nip.toLowerCase());
        if (target.email) perUserTaken.delete(target.email.toLowerCase());
        // Check other users' emails/nips
        for (const other of allUsers) {
          if (other.id === target.id) continue;
          if (other.email) perUserTaken.add(other.email.toLowerCase());
          if (other.nip) perUserTaken.add(other.nip.toLowerCase());
        }
        const clean = buildCleanUsername(target.name, { nip: target.nip, preferNip, used: perUserTaken, fallback: "user" });
        taken.add(clean.toLowerCase());
        if (clean !== target.username) {
          const before = target.username;
          put("users", { ...target, username: clean }, target.version);
          items.push({ id: target.id, name: target.name, before, username: clean });
          updated++;
        }
      }
      if (!updated) throw new Error("Seluruh username sudah mengikuti format tanpa titik pemisah.");
      audit(user.name, "Rapikan format username", `${updated} username diperbarui tanpa titik pemisah`);
      return { updated, items };
    }
    if (action === "generate-all-accounts") {
      assertRole(user, ["admin"]);
      const group = typeof data.group === "string" ? data.group : "all";
      const targetRole = typeof data.role === "string" && ["admin", "operator", "kepala", "tutor", "wali"].includes(data.role) ? (data.role as Role) : null;
      const includeReset = data.includeReset === true;
      const preferNip = data.preferNip === true;
      const reformatUsername = data.reformatUsername === true;
      const credentialIds = new Set((db().prepare("SELECT user_id FROM credentials").all() as { user_id: string }[]).map(r => r.user_id));
      const allUsers = all<Account>("users");
      const activeWaliIds = new Set(all<Classroom>("classrooms").filter(c => c.semester === institution().semester && c.waliId).map(c => c.waliId));
      const matchesTargetRole = (u: Account, r: Role) =>
        r === "wali" ? (accountRoles(u).includes("wali") || activeWaliIds.has(u.id)) : u.role === r;
      const assignedUsernames = new Map<string, string>();
      for (const a of allUsers) {
        if (a.username) assignedUsernames.set(a.id, a.username.toLowerCase());
      }
      let count = 0;
      const generated: { id: string; name: string; username: string; role: Role; usesInitialPassword: boolean }[] = [];
      for (const target of allUsers) {
        if (!target.active) continue;
        if (targetRole) {
          if (!matchesTargetRole(target, targetRole)) continue;
        } else {
          if (group === "admin" && !["admin", "operator", "kepala"].includes(target.role)) continue;
          if (group === "tutor" && !["tutor", "wali"].includes(target.role)) continue;
        }
        const hasPassword = credentialIds.has(target.id);
        const needsCleanFormat = reformatUsername && Boolean(target.username && target.username.includes("."));
        if (hasPassword && target.username && !includeReset && !needsCleanFormat) continue;
        if (includeReset && target.id === user.id && hasPassword && target.username && !needsCleanFormat) continue;
        let username = target.username;
        if (!username || needsCleanFormat) {
          const used = new Set<string>();
          for (const other of allUsers) {
            if (other.id === target.id) continue;
            if (other.email) used.add(other.email.toLowerCase());
            if (other.nip) used.add(other.nip.toLowerCase());
            const uName = assignedUsernames.get(other.id);
            if (uName) used.add(uName);
          }
          username = buildCleanUsername(target.name, { nip: target.nip, preferNip, used, fallback: "user" });
          assignedUsernames.set(target.id, username.toLowerCase());
        }
        const shouldSetInitialPwd = !hasPassword || (includeReset && target.id !== user.id);
        put("users", { ...target, username, ...(shouldSetInitialPwd ? { mustChangePassword: true } : {}) }, target.version);
        if (shouldSetInitialPwd) {
          db().prepare("INSERT INTO credentials VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET password=excluded.password,email=excluded.email").run(target.id, target.email, hashPassword(initialPassword));
          db().prepare("DELETE FROM sessions WHERE user_id=?").run(target.id);
          db().prepare("DELETE FROM attempts WHERE key=?").run(`auth:${target.id}`);
        }
        generated.push({ id: target.id, name: target.name, username, role: targetRole || target.role, usesInitialPassword: shouldSetInitialPwd || target.mustChangePassword === true });
        count++;
      }
      if (!count) throw new Error(includeReset ? "Tidak ada akun aktif lain pada role tersebut yang dapat digenerate/reset." : "Semua akun aktif pada role ini sudah memiliki username bersih dan kata sandi.");
      audit(user.name, "Generate user per role", `${count} akun (${targetRole || group}${includeReset ? " · termasuk reset sandi" : ""})`);
      return { count, generated };
    }
    if (action === "curriculum-version") {
      assertRole(user,adminRoles);
      const entry = z.object({title:z.string().trim().min(1).max(150),edition:z.string().trim().min(1).max(80),program:z.enum(["A","B","C"]),source:z.string().trim().min(1).max(500),content:z.string().trim().min(1).max(5000)}).parse(data);
      const versions = setting<CurriculumVersion[]>("curriculumVersions",[]);
      if (versions.some(v => v.program === entry.program && v.title === entry.title && v.edition === entry.edition)) throw new Error("Versi referensi sudah tersimpan. Buat edisi baru.");
      setSetting("curriculumVersions",[...versions,{...entry,id:crypto.randomUUID(),at:new Date().toISOString()}]);
      audit(user.name,"Tambah versi kurikulum",`${entry.title} · ${entry.edition}`); return;
    }
    if (action === "report-date") {
      assertRole(user, ["admin"]);
      const profile = institution();
      if (data.semester !== profile.semester || data.previous !== profile.reportDate) throw new Error("Semester atau tanggal telah berubah. Muat ulang referensi.");
      return saveInstitution(user, { ...profile, reportDate: data.date });
    }
    if (action === "switch-semester") {
      assertRole(user, adminRoles);
      const chosenSemester = z.string().trim().min(1).max(60).parse(data.semester);
      const cur = institution();
      if (chosenSemester === cur.semester) return cur;
      const validSemesters = new Set(
        [
          cur.semester,
          ...all<Classroom>("classrooms").map(c => c.semester),
          ...all<Subject>("subjects").map(s => s.semester),
          ...all<Report>("reports").map(r => r.semester)
        ].map(s => s.trim()).filter(Boolean)
      );
      if (!validSemesters.has(chosenSemester)) throw new Error("Semester tidak ditemukan pada data akademik.");
      setSetting(`reportDate:${cur.semester}`, cur.reportDate);
      const nextDate = setting(`reportDate:${chosenSemester}`, cur.reportDate);
      const next = { ...cur, semester: chosenSemester, reportDate: nextDate };
      setSetting("institution", next);
      audit(user.name, "Ganti semester aktif", `${cur.semester} → ${chosenSemester}`);
      return next;
    }
    if (action === "copy-semester") {
      assertRole(user, adminRoles);
      const sourceSemester = z.string().trim().min(1).max(60).parse(data.sourceSemester);
      const targetSemester = z.string().trim().min(1).max(60).parse(data.targetSemester);
      const switchActive = data.switchActive === true;
      if (sourceSemester === targetSemester) throw new Error("Semester sumber dan semester tujuan tidak boleh sama.");
      const allClasses = all<Classroom>("classrooms");
      const allSubjects = all<Subject>("subjects");
      const allAssignments = all<Assignment>("assignments");
      const srcClasses = allClasses.filter(c => c.semester === sourceSemester);
      const srcSubjects = allSubjects.filter(s => s.semester === sourceSemester);
      if (!srcClasses.length && !srcSubjects.length) throw new Error("Tidak ada rombel atau mata pelajaran pada semester sumber.");

      const targetClassByKey = new Map(
        allClasses.filter(c => c.semester === targetSemester).map(c => [`${c.program}:${c.name.trim().toLowerCase()}`, c])
      );
      const targetSubjByKey = new Map(
        allSubjects.filter(s => s.semester === targetSemester).map(s => [`${s.program}:${s.code.trim().toLowerCase()}`, s])
      );
      const classIdMap = new Map<string, Classroom>();
      const subjectIdMap = new Map<string, Subject>();
      let createdClassrooms = 0, skippedClassrooms = 0;
      let createdSubjects = 0, skippedSubjects = 0;
      let createdAssignments = 0, skippedAssignments = 0;

      for (const c of srcClasses) {
        const key = `${c.program}:${c.name.trim().toLowerCase()}`;
        const existing = targetClassByKey.get(key);
        if (existing) {
          classIdMap.set(c.id, existing);
          skippedClassrooms++;
        } else {
          const created = put<Omit<Classroom, "id" | "version" | "updatedAt">>("classrooms", {
            name: c.name,
            program: c.program,
            phase: c.phase,
            level: c.level,
            semester: targetSemester,
            tutorId: c.tutorId || "",
            waliId: c.waliId || "",
            source: "local"
          });
          classIdMap.set(c.id, created);
          targetClassByKey.set(key, created);
          createdClassrooms++;
        }
      }

      for (const s of srcSubjects) {
        const key = `${s.program}:${s.code.trim().toLowerCase()}`;
        const existing = targetSubjByKey.get(key);
        if (existing) {
          subjectIdMap.set(s.id, existing);
          skippedSubjects++;
        } else {
          const created = put<Omit<Subject, "id" | "version" | "updatedAt">>("subjects", {
            name: s.name,
            ...(s.shortName ? { shortName: s.shortName } : {}),
            code: s.code,
            ...(s.dapodikId ? { dapodikId: s.dapodikId } : {}),
            program: s.program,
            group: s.group,
            skk: s.skk,
            teacherId: s.teacherId || "",
            semester: targetSemester,
            ...(s.order !== undefined ? { order: s.order } : {}),
            ...(s.reportName ? { reportName: s.reportName } : {}),
            source: "local"
          });
          subjectIdMap.set(s.id, created);
          targetSubjByKey.set(key, created);
          createdSubjects++;
        }
      }

      // Salin classMapping rombel dengan memetakan ID mapel lama ke ID mapel baru
      for (const c of srcClasses) {
        const dstClass = classIdMap.get(c.id);
        if (!dstClass) continue;
        const srcMap = classMapping(c);
        if (!Object.keys(srcMap.subjects).length) continue;
        const dstMap = classMapping(dstClass);
        const nextSubjects = { ...dstMap.subjects };
        let changed = false;
        for (const [oldSid, display] of Object.entries(srcMap.subjects)) {
          const dstSubj = subjectIdMap.get(oldSid);
          if (dstSubj && !nextSubjects[dstSubj.id]) {
            nextSubjects[dstSubj.id] = display;
            changed = true;
          }
        }
        if (changed) saveClassMapping(dstClass, { version: dstMap.version + 1, subjects: nextSubjects });
      }

      // Salin penugasan tutor yang terhubung ke rombel & mapel baru
      const existingAssignPairs = new Set(allAssignments.map(a => `${a.classroomId}:${a.subjectId}`));
      for (const a of allAssignments) {
        const dstClass = classIdMap.get(a.classroomId);
        const dstSubj = subjectIdMap.get(a.subjectId);
        if (!dstClass || !dstSubj) continue;
        const pair = `${dstClass.id}:${dstSubj.id}`;
        if (existingAssignPairs.has(pair)) {
          skippedAssignments++;
          continue;
        }
        put<Omit<Assignment, "id" | "version" | "updatedAt">>("assignments", {
          userId: a.userId,
          classroomId: dstClass.id,
          subjectId: dstSubj.id,
          source: "local"
        });
        existingAssignPairs.add(pair);
        createdAssignments++;
      }

      if (switchActive) {
        const cur = institution();
        setSetting(`reportDate:${cur.semester}`, cur.reportDate);
        const nextDate = setting(`reportDate:${targetSemester}`, cur.reportDate);
        setSetting("institution", { ...cur, semester: targetSemester, reportDate: nextDate });
      }

      audit(
        user.name,
        "Salin struktur semester",
        `${sourceSemester} → ${targetSemester} · +${createdClassrooms} rombel, +${createdSubjects} mapel, +${createdAssignments} penugasan${switchActive ? " (diaktifkan)" : ""}`
      );
      return {
        sourceSemester,
        targetSemester,
        createdClassrooms,
        skippedClassrooms,
        createdSubjects,
        skippedSubjects,
        createdAssignments,
        skippedAssignments,
        switched: switchActive
      };
    }
    if (action === "open-revision") {
      assertRole(user, ["admin", "kepala", "tutor", "wali"]);
      const studentId = z.string().min(1).max(150).parse(data.studentId);
      const semester = z.string().min(1).max(20).parse(data.semester);
      const reason = z.string().trim().max(500).parse(data.reason ?? "Perbaikan nilai/deskripsi rapor.");
      if (!reason) throw new Error("Alasan revisi wajib diisi.");
      const { student, classroom } = studentClass(studentId);
      const hasClassAssignment = ["tutor","wali","kepala"].includes(user.role) && all<Assignment>("assignments").some(a => a.classroomId === classroom.id && a.userId === user.id);
      if (!canAccessClass(user, classroom) && !hasClassAssignment) throw new Error("Tidak memiliki akses ke rombel ini.");
      if (classroom.semester !== semester) throw new Error("Semester tidak sesuai rombel.");
      const reports = all<Report>("reports").filter(r => r.studentId === studentId && r.semester === semester);
      const published = reports.filter(r => r.status === "PUBLISHED").sort((a,b)=> b.revision - a.revision)[0];
      if (!published) throw new Error("Belum ada rapor terbit untuk dibuka revisinya.");
      if (reports.some(r => r.studentId === studentId && r.semester === semester && r.status !== "PUBLISHED")) throw new Error("Masih ada revisi yang sedang diproses.");
      setSetting(`revision:${studentId}:${semester}`, true);
      setSetting(`revision-reason:${studentId}:${semester}`, reason);
      audit(user.name, "Buka revisi rapor", `${student.name} ${semester} - ${reason}`);
      return { studentId, semester, revision: true };
    }
    if (action === "open-revision-class") {
      assertRole(user, ["admin", "kepala", "tutor", "wali"]);
      const classroomId = z.string().min(1).max(150).parse(data.classroomId);
      const semester = z.string().min(1).max(20).parse(data.semester);
      const reason = z.string().trim().max(500).parse(data.reason ?? "Perbaikan nilai/deskripsi rapor.");
      if (!reason) throw new Error("Alasan revisi wajib diisi.");
      const classroom = get<Classroom>("classrooms", classroomId);
      if (!classroom) throw new Error("Rombel tidak ditemukan.");
      const hasClassAssignment = ["tutor","wali","kepala"].includes(user.role) && all<Assignment>("assignments").some(a => a.classroomId === classroom.id && a.userId === user.id);
      if (!canAccessClass(user, classroom) && !hasClassAssignment) throw new Error("Tidak memiliki akses ke rombel ini.");
      if (classroom.semester !== semester) throw new Error("Semester tidak sesuai rombel.");
      let opened = 0;
      for (const s of all<Student>("students").filter(s => s.classroomId === classroom.id)) {
        const reports = all<Report>("reports").filter(r => r.studentId === s.id && r.semester === semester);
        const published = reports.some(r => r.status === "PUBLISHED");
        if (!published) continue;
        if (reports.some(r => r.status !== "PUBLISHED")) continue;
        if (setting(`revision:${s.id}:${semester}`, false)) continue;
        setSetting(`revision:${s.id}:${semester}`, true);
        setSetting(`revision-reason:${s.id}:${semester}`, reason);
        opened++;
      }
      audit(user.name, "Buka revisi rapor kelas", `${classroom.name} ${semester} - ${opened} siswa - ${reason}`);
      return { classroomId, semester, opened };
    }
    if (action === "save") return saveRecord(user, String(data.kind), data.record as Record<string, unknown>);
    if (action === "batch-grades") {
      if (!Array.isArray(data.records) || data.records.length > 2000) throw new Error("Maksimal 2.000 nilai per impor.");
      return data.records.map(r => saveRecord(user, "grades", r as Record<string, unknown>));
    }
    if (action === "save-student-transfer") {
      assertRole(user, adminRoles);
      const studentId = z.string().min(1).max(150).parse(data.studentId);
      const entry = studentTransferSchema.parse(data.transfer);
      const student = get<Student>("students", studentId);
      if (!student) throw new Error("Warga belajar tidak ditemukan.");
      const existing = student.transfers || [];
      if (!entry.id && existing.length >= 10) throw new Error("Maksimal 10 catatan mutasi per warga belajar.");
      const nextItem: StudentTransfer = {
        id: entry.id || crypto.randomUUID(),
        direction: entry.direction,
        date: entry.date,
        classLevel: entry.classLevel,
        schoolName: entry.schoolName || "",
        academicYear: entry.academicYear || "",
        reason: entry.reason || ""
      };
      const nextTransfers = entry.id
        ? existing.map(t => t.id === entry.id ? nextItem : t)
        : [...existing, nextItem];
      const updated = put<Student>("students", { ...student, transfers: nextTransfers }, student.version);
      audit(user.name, "Catat mutasi warga belajar", `${student.name} · ${entry.direction === "out" ? "Pindah Keluar" : "Pindah Masuk"} (${entry.date || "—"})`);
      return updated;
    }
    if (action === "delete-student-transfer") {
      assertRole(user, adminRoles);
      const studentId = z.string().min(1).max(150).parse(data.studentId);
      const transferId = z.string().min(1).max(100).parse(data.transferId);
      const student = get<Student>("students", studentId);
      if (!student) throw new Error("Warga belajar tidak ditemukan.");
      const existing = student.transfers || [];
      if (!existing.some(t => t.id === transferId)) throw new Error("Catatan mutasi tidak ditemukan.");
      const updated = put<Student>("students", { ...student, transfers: existing.filter(t => t.id !== transferId) }, student.version);
      audit(user.name, "Hapus catatan mutasi", `${student.name} · ${transferId}`);
      return updated;
    }
    if (action === "batch-decision") {
      assertRole(user, ["admin", "kepala", "wali", "tutor"]);
      const classroomId = z.string().min(1).max(150).parse(data.classroomId);
      const semester = z.string().trim().min(1).max(60).parse(data.semester);
      const decision = z.string().trim().max(300).parse(data.decision ?? "");
      const onlyEmpty = data.onlyEmpty === true;
      const requestedIds = Array.isArray(data.studentIds) ? new Set(z.array(z.string().min(1).max(150)).max(500).parse(data.studentIds)) : null;
      const classroom = get<Classroom>("classrooms", classroomId);
      if (!classroom) throw new Error("Rombel tidak ditemukan.");
      if (classroom.semester !== semester) throw new Error("Semester tidak sesuai dengan rombel.");
      const canDecide = user.role === "admin" || user.role === "kepala" || classroom.waliId === user.id || classroom.tutorId === user.id;
      if (!canDecide) throw new Error("Hanya admin, kepala PKBM, atau wali kelas rombel ini yang dapat menetapkan keputusan kolektif.");
      const decErr = validateDecision(decision, semester, classroom.program, classroom.level);
      if (decErr) throw new Error(decErr);
      const roster = all<Student>("students").filter(s => s.classroomId === classroom.id && (!requestedIds || requestedIds.has(s.id)));
      const existingHomerooms = all<Homeroom>("homeroom");
      let updated = 0;
      let skippedLocked = 0;
      let skippedFilled = 0;
      for (const st of roster) {
        const old = existingHomerooms.find(h => h.studentId === st.id && h.semester === semester);
        if (onlyEmpty && old?.decision?.trim()) { skippedFilled++; continue; }
        try {
          assertEditable(st.id, semester, user);
        } catch {
          skippedLocked++;
          continue;
        }
        saveRecord(user, "homeroom", {
          ...(old ? { id: old.id, version: old.version } : {}),
          studentId: st.id,
          semester,
          sick: old?.sick ?? 0,
          permitted: old?.permitted ?? 0,
          absent: old?.absent ?? 0,
          note: old?.note ?? "",
          extracurricular: old?.extracurricular ?? "",
          ...(old?.activities ? { activities: old.activities } : {}),
          cocurricular: old?.cocurricular ?? "",
          achievement: old?.achievement ?? "",
          decision,
          ...(old?.rubric ? { rubric: old.rubric } : {}),
          ...(old?.habits ? { habits: old.habits } : {})
        });
        updated++;
      }
      audit(user.name, "Tetapkan keputusan kolektif", `${classroom.name} · ${decision || "(dikosongkan)"} · ${updated} siswa${skippedLocked ? ` · ${skippedLocked} terkunci` : ""}`);
      return { classroomId, semester, decision, updated, skippedLocked, skippedFilled };
    }
    if (action === "batch-midterm-grades") {
      if (!Array.isArray(data.records) || !data.records.length || data.records.length > 500) throw new Error("Masukkan 1–500 nilai PTS sekaligus.");
      const saved = data.records.map(r => saveRecord(user, "midtermGrades", r as Record<string, unknown>));
      audit(user.name, "Simpan nilai PTS", `${saved.length} nilai tengah semester`);
      return saved;
    }
    if (action === "sync-attendance-homeroom") {
      assertRole(user, ["admin", "wali", "tutor", "kepala"]);
      const classroomId = z.string().min(1).parse(data.classroomId);
      const subjectId = typeof data.subjectId === "string" ? data.subjectId.trim() : "";
      const classroom = get<Classroom>("classrooms", classroomId);
      if (!classroom) throw new Error("Rombel tidak ditemukan.");
      if (["tutor", "wali"].includes(user.role) && classroom.waliId !== user.id) {
        throw new Error("Sinkronisasi rekap S/I/A ke catatan wali hanya dapat dilakukan oleh wali kelas atau admin.");
      }
      const semester = classroom.semester;
      const sessions = all<AttendanceSession>("attendanceSessions").filter(s =>
        s.classroomId === classroomId && s.semester === semester && (!subjectId || s.subjectId === subjectId)
      );
      if (!sessions.length) throw new Error("Belum ada catatan pertemuan absensi pada rombel ini.");
      const members = all<Student>("students").filter(s => s.classroomId === classroomId);
      let updated = 0;
      let skippedLocked = 0;
      for (const st of members) {
        try { assertEditable(st.id, semester, user); } catch { skippedLocked++; continue; }
        let sick = 0; let permitted = 0; let absent = 0;
        for (const ses of sessions) {
          const rec = ses.records[st.id];
          if (!rec) continue;
          if (rec.status === "S") sick++;
          else if (rec.status === "I") permitted++;
          else if (rec.status === "A") absent++;
        }
        const existing = all<Homeroom>("homeroom").find(h => h.studentId === st.id && h.semester === semester);
        saveRecord(user, "homeroom", {
          ...(existing || {
            studentId: st.id,
            semester,
            note: "",
            extracurricular: "",
            cocurricular: "",
            achievement: "",
            decision: ""
          }),
          sick,
          permitted,
          absent
        });
        updated++;
      }
      audit(user.name, "Sinkron rekap absensi ke wali", `${classroom.name} · ${sessions.length} pertemuan · ${updated} siswa${skippedLocked ? ` · ${skippedLocked} terkunci` : ""}`);
      return { classroomId, sessions: sessions.length, updated, skippedLocked };
    }
    if (action === "batch-assessment-scores") {
      if (!Array.isArray(data.records) || !data.records.length || data.records.length > 500) throw new Error("Masukkan 1–500 skor asesmen sekaligus.");
      return data.records.map(r => saveRecord(user, "assessmentScores", r as Record<string, unknown>));
    }
    if (action === "save-kktp-config") {
      const subjectId = z.string().min(1).parse(data.subjectId);
      const subject = get<Subject>("subjects", subjectId);
      if (!subject) throw new Error("Mata pelajaran tidak ditemukan.");
      if (!canTeach(user, subject, null, all<Assignment>("assignments"))) {
        throw new Error("Anda tidak memiliki izin mengubah pengaturan KKTP mata pelajaran ini.");
      }
      const config = z.object({
        approach: z.enum(["deskripsi", "rubrik", "interval"]),
        passThreshold: z.coerce.number().min(0).max(100).optional(),
        minRubricLevel: z.enum(["Layak", "Cakap", "Mahir"]).optional(),
        criteriaText: z.string().trim().max(1500).optional(),
        intervals: z.array(z.object({
          min: z.coerce.number().min(0).max(100),
          max: z.coerce.number().min(0).max(100),
          label: z.string().trim().min(1).max(80),
          followUp: z.string().trim().min(1).max(300)
        })).max(6).optional()
      }).parse(data.config);
      const current = { ...setting<Record<string, KktpConfig>>("kktpConfigs", {}) };
      const saved: KktpConfig = { ...config, updatedAt: new Date().toISOString() };
      current[subject.id] = saved;
      setSetting("kktpConfigs", current);
      audit(user.name, "Simpan pengaturan KKTP", `${subject.name} (Paket ${subject.program}) · pendekatan ${config.approach}`);
      return { subjectId: subject.id, config: saved };
    }
    if (action === "batch-objectives") {
      if (!Array.isArray(data.records) || !data.records.length || data.records.length > 20) throw new Error("Masukkan 1–20 tujuan pembelajaran sekaligus.");
      return data.records.map(r => saveRecord(user, "objectives", r as Record<string, unknown>));
    }
    if (action === "batch-homeroom") {
      if (!Array.isArray(data.records) || !data.records.length || data.records.length > 200) throw new Error("Masukkan 1–200 data wali kelas sekaligus.");
      return data.records.map(r => saveRecord(user, "homeroom", r as Record<string, unknown>));
    }
    if (action === "set-global-grading-lock") {
      assertRole(user, ["admin"]);
      const locked = z.boolean().parse(data.locked);
      const current = currentGradingLock();
      const next: GradingLock = locked
        ? { ...current, locked: true }
        : { ...current, locked: false, lockedClassIds: [], openDate: "", closeDate: "", lockDate: "" };
      setSetting("gradingLock", next);
      audit(user.name, locked ? "Tutup input nilai" : "Buka input nilai", locked ? "Seluruh rombel dikunci" : "Semua kunci periode dibuka");
      if (locked) {
        const autoFinalize = finalizeOpenRevisions(user);
        const notice = autoFinalize.pending.length
          ? `Penilaian ditutup. ${autoFinalize.completed} revisi diselesaikan otomatis, ${autoFinalize.pending.length} siswa belum lengkap: ${autoFinalize.pending.slice(0, 3).map(p => p.name).join(", ")}${autoFinalize.pending.length > 3 ? "…" : ""}.`
          : autoFinalize.completed > 0
            ? `Penilaian ditutup. Seluruh ${autoFinalize.completed} revisi rapor otomatis diselesaikan dan diterbitkan.`
            : "Penilaian ditutup. Tidak ada revisi rapor yang tertunda.";
        return { ...next, autoFinalize, message: notice };
      }
      return next;
    }
    if (action === "save-grading-lock") {
      assertRole(user, ["admin"]);
      const next = z.object({
        locked: z.boolean(),
        openDate: z.string().trim().regex(/^(\d{4}-\d{2}-\d{2})?$/, "Tanggal mulai harus YYYY-MM-DD atau kosong").optional().default(""),
        closeDate: z.string().trim().regex(/^(\d{4}-\d{2}-\d{2})?$/, "Tanggal batas harus YYYY-MM-DD atau kosong").optional().default(""),
        lockDate: z.string().trim().regex(/^(\d{4}-\d{2}-\d{2})?$/, "Tanggal batas harus YYYY-MM-DD atau kosong").optional().default(""),
        lockedClassIds: z.array(z.string().min(1).max(150)).max(200).optional().default([]),
        note: z.string().trim().max(300).optional().default("")
      }).parse(data.lock ?? data);
      if (!next.closeDate && next.lockDate) next.closeDate = next.lockDate;
      next.lockDate = next.closeDate || "";
      if (next.openDate && next.closeDate && next.openDate > next.closeDate) throw new Error("Tanggal mulai tidak boleh melewati tanggal batas.");
      setSetting("gradingLock", next);
      const closeDate = next.closeDate || next.lockDate;
      audit(user.name, next.locked ? "Tutup periode input nilai" : "Atur periode input nilai", next.locked ? "Seluruh rombel dikunci" : next.openDate || closeDate ? `Jadwal: ${next.openDate || "?"} s.d. ${closeDate || "?"}` : next.lockedClassIds.length ? `${next.lockedClassIds.length} rombel dikunci` : "Terbuka untuk seluruh rombel");
      const todayWib = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
      const periodEnded = next.locked || Boolean(closeDate && todayWib > closeDate);
      if (periodEnded || next.lockedClassIds.length > 0) {
        const autoFinalize = finalizeOpenRevisions(user, periodEnded ? undefined : next.lockedClassIds);
        const notice = autoFinalize.pending.length
          ? `${autoFinalize.completed} revisi diselesaikan otomatis, namun ${autoFinalize.pending.length} siswa belum lengkap: ${autoFinalize.pending.slice(0, 3).map(p => p.name).join(", ")}${autoFinalize.pending.length > 3 ? "…" : ""}.`
          : autoFinalize.completed > 0
            ? `Seluruh ${autoFinalize.completed} revisi rapor otomatis diselesaikan dan diterbitkan.`
            : undefined;
        return { ...next, autoFinalize, ...(notice ? { message: notice } : {}) };
      }
      return next;
    }
    if (action === "save-student-photo") {
      const studentId = z.string().min(1).max(150).parse(data.studentId);
      const photo = rasterDataUri.parse(data.photo ?? "");
      const { student, classroom } = studentClass(studentId);
      if (!(adminRoles.includes(user.role) || ((user.role === "wali" || user.role === "tutor") && classroom.waliId === user.id))) {
        throw new Error("Anda tidak memiliki izin mengubah pas foto warga belajar ini.");
      }
      const saved = put("students", { ...student, photo }, student.version);
      for (const account of all<Account>("users").filter(a => a.studentId === student.id)) {
        put("users", { ...account, photo: photo || undefined }, account.version);
      }
      audit(user.name, photo ? "Unggah pas foto siswa" : "Hapus pas foto siswa", `${student.name} · ${classroom.name}`);
      return saved;
    }
    if (action === "batch-student-photos") {
      const items = z.array(z.object({
        studentId: z.string().min(1).max(150),
        photo: rasterDataUri.refine(v => Boolean(v), "Foto tidak boleh kosong")
      })).min(1).max(200).parse(data.records);
      let updated = 0;
      for (const item of items) {
        const st = get<Student>("students", item.studentId);
        if (!st) continue;
        const classroom = get<Classroom>("classrooms", st.classroomId);
        if (!(adminRoles.includes(user.role) || (classroom && (user.role === "wali" || user.role === "tutor") && classroom.waliId === user.id))) {
          throw new Error("Anda tidak memiliki izin mengubah pas foto warga belajar ini.");
        }
        put("students", { ...st, photo: item.photo }, st.version);
        for (const account of all<Account>("users").filter(a => a.studentId === st.id)) {
          put("users", { ...account, photo: item.photo }, account.version);
        }
        updated++;
      }
      audit(user.name, "Unggah pas foto siswa massal", `${updated} pas foto disimpan`);
      return { updated };
    }
    if (action === "update-nis") {
      assertRole(user, adminRoles);
      const items = z.array(z.object({
        studentId: z.string().min(1).max(150),
        version: z.number().int().positive(),
        nis: z.string().trim().min(1).max(30)
      })).min(1).max(2000).parse(data.records);
      const targets = new Set(items.map(item => item.studentId));
      if (targets.size !== items.length) throw new Error("Ada siswa yang muncul lebih dari sekali.");
      const semester = institution().semester;
      const classes = new Set(all<Classroom>("classrooms").filter(c => c.semester === semester).map(c => c.id));
      const active = all<Student>("students").filter(s => classes.has(s.classroomId));
      const students = new Map(active.map(s => [s.id, s]));
      const used = new Set(active.filter(s => !targets.has(s.id)).map(s => s.nis?.trim()));
      let updated = 0;
      const changed: string[] = [];
      for (const item of items) {
        const st = students.get(item.studentId);
        if (!st || st.version !== item.version) throw new Error("Data siswa berubah atau bukan semester aktif. Muat ulang pratinjau.");
        const nextNis = item.nis.trim();
        if (used.has(nextNis)) throw new Error(`NIS ${nextNis} sudah digunakan pada semester aktif.`);
        used.add(nextNis);
        if ((st.nis || "") === nextNis) continue;
        put("students", { ...st, nis: nextNis }, st.version);
        updated++;
        if (changed.length < 8) changed.push(`${st.name}: ${st.nis || "-"} -> ${nextNis || "-"}`);
      }
      audit(user.name, "Perbarui NIS siswa", `${updated} data diperbarui${changed.length ? ` · ${changed.join("; ")}` : ""}`);
      return { updated };
    }
    if (action === "bulk-set-accepted-date") {
      assertRole(user, adminRoles);
      const classroomId = z.string().min(1).max(150).parse(data.classroomId);
      const acceptedDate = z.string().trim().max(20).parse(data.acceptedDate ?? "");
      const acceptedClass = z.string().trim().max(30).parse(data.acceptedClass ?? "");
      if (acceptedDate && !/^\d{4}-\d{2}-\d{2}$/.test(acceptedDate)) throw new Error("Format tanggal diterima tidak valid.");
      const classroom = get<Classroom>("classrooms", classroomId);
      if (!classroom) throw new Error("Rombel tidak ditemukan.");
      let updated = 0;
      for (const st of all<Student>("students").filter(s => s.classroomId === classroom.id)) {
        const nextDate = acceptedDate !== "" ? acceptedDate : (st.acceptedDate || "");
        const nextClass = acceptedClass !== "" ? acceptedClass : (st.acceptedClass || "");
        if ((st.acceptedDate || "") === nextDate && (st.acceptedClass || "") === nextClass) continue;
        put("students", { ...st, acceptedDate: nextDate, acceptedClass: nextClass }, st.version);
        updated++;
      }
      audit(user.name, "Set data diterima kelas", `${classroom.name}: kelas=${acceptedClass || "-"} tanggal=${acceptedDate || "-"} (${updated} siswa)`);
      return { updated };
    }
    if (action === "save-extracurricular-catalog") {
      assertRole(user, adminRoles);
      const list = z.array(z.string().trim().min(1).max(100)).max(50).parse(data.items);
      const unique = [...new Set(list)];
      setSetting("extracurricularCatalog", unique);
      audit(user.name, "Perbarui referensi ekstrakurikuler", `${unique.length} kegiatan`);
      return unique;
    }
    if (action === "toggle-supplement-visibility") {
      const visible = z.boolean().parse(data.visible);
      const map = { ...setting<Record<string, boolean>>("supplementVisibility", {}) };
      if (typeof data.classroomId === "string" && data.classroomId) {
        const classroom = get<Classroom>("classrooms", data.classroomId);
        if (!classroom) throw new Error("Rombongan belajar tidak ditemukan.");
        if (!(adminRoles.includes(user.role) || user.role === "kepala" || ((user.role === "wali" || user.role === "tutor") && classroom.waliId === user.id))) {
          throw new Error("Anda tidak memiliki izin mengubah visibilitas pelengkap rapor rombel ini.");
        }
        const members = all<Student>("students").filter(s => s.classroomId === classroom.id);
        for (const s of members) map[s.id] = visible;
        setSetting("supplementVisibility", map);
        audit(user.name, visible ? "Tampilkan pelengkap rapor kelas" : "Sembunyikan pelengkap rapor kelas", `${classroom.name} (${members.length} siswa)`);
        return { count: members.length, visible };
      }
      const studentId = z.string().min(1).parse(data.studentId);
      const { student, classroom } = studentClass(studentId);
      if (!(adminRoles.includes(user.role) || user.role === "kepala" || ((user.role === "wali" || user.role === "tutor") && classroom.waliId === user.id))) {
        throw new Error("Anda tidak memiliki izin mengubah visibilitas pelengkap rapor siswa ini.");
      }
      map[student.id] = visible;
      setSetting("supplementVisibility", map);
      audit(user.name, visible ? "Tampilkan pelengkap rapor siswa" : "Sembunyikan pelengkap rapor siswa", `${student.name} · ${classroom.name}`);
      return { studentId: student.id, visible };
    }
    if (action === "confirm-central-sync") {
      assertRole(user, adminRoles);
      const program = z.enum(["A", "B", "C"]).parse(data.program);
      const semester = z.string().trim().min(1).max(60).parse(data.semester ?? institution().semester);
      const status = z.enum(["unconfirmed", "confirmed", "failed"]).parse(data.status);
      const note = z.string().trim().max(400).optional().parse(data.note);
      const key = `${semester}:${program}`;
      const current = { ...setting<Record<string, CentralSyncConfirmation>>("centralSyncConfirmations", {}) };
      const entry: CentralSyncConfirmation = {
        status,
        actor: user.name,
        at: new Date().toISOString(),
        ...(note ? { note } : {})
      };
      current[key] = entry;
      setSetting("centralSyncConfirmations", current);
      audit(user.name, "Konfirmasi sinkron Dapodik pusat", `Paket ${program} · ${semester} · ${status}${note ? ` (${note})` : ""}`);
      return { key, entry };
    }
    if (action === "save-class-mapping") {
      assertRole(user, adminRoles);
      const input = classMappingInput.parse(data);
      const classroom = get<Classroom>("classrooms", input.classroomId);
      if (!classroom || classroom.semester !== institution().semester) throw new Error("Pilih rombel semester aktif.");
      const mapping = classMapping(classroom);
      if (input.version !== mapping.version) throw new Error("Mapping kelas telah berubah. Muat ulang sebelum menyimpan.");
      for (const row of input.records) {
        const subject = get<Subject>("subjects", row.id);
        if (!subject || subject.program !== classroom.program || subject.semester !== classroom.semester) throw new Error("Mapel tidak sesuai paket atau semester rombel.");
        if (subject.version !== row.version) throw new Error("Mapel telah berubah. Muat ulang sebelum menyimpan.");
        if (Object.keys(row.display).length) mapping.subjects[row.id] = row.display;
        else delete mapping.subjects[row.id];
      }
      mapping.version++;
      saveClassMapping(classroom, mapping);
      audit(user.name, "Simpan mapping kelas", `${classroom.name}: ${input.records.length} mapel`);
      return mapping;
    }
    if (action === "batch-subjects") {
      assertRole(user, adminRoles);
      if (!Array.isArray(data.records) || !data.records.length || data.records.length > 200) throw new Error("Masukkan 1–200 mapping mata pelajaran sekaligus.");
      const saved = data.records.map(r => saveRecord(user, "subjects", r as Record<string, unknown>));
      audit(user.name, "Simpan mapping rapor mapel", `${saved.length} mata pelajaran diperbarui`);
      return saved;
    }
    if (action === "batch-submit") {
      const classId = z.string().min(1).parse(data.classroomId);
      const classroom = get<Classroom>("classrooms", classId);
      if (!classroom) throw new Error("Rombongan belajar tidak ditemukan.");
      const isClassStaff = (user.role === "wali" || user.role === "tutor") && (classroom.waliId === user.id || classroom.tutorId === user.id);
      if (!(user.role === "admin" || isClassStaff)) throw new Error("Hanya wali kelas/tutor rombel yang ditugaskan atau admin yang dapat menerbitkan rapor rombel.");
      const profile = institution();
      const members = all<Student>("students").filter(s => s.classroomId === classId);
      if (!members.length) throw new Error("Rombel belum memiliki warga belajar.");
      const reports = all<Report>("reports").filter(r => r.semester === profile.semester);
      const candidates = members.filter(s => {
        const earlier = reports.filter(r => r.studentId === s.id);
        if (earlier.length && !setting(`revision:${s.id}:${profile.semester}`, false)) return false;
        return true;
      });
      if (!candidates.length) throw new Error("Seluruh warga belajar pada rombel ini sudah memiliki rapor terbit.");
      const submitted: Report[] = [];
      for (const s of candidates) submitted.push(submitReport(user, s.id));
      audit(user.name, "Terbitkan rapor massal", `${classroom.name} · ${submitted.length} warga belajar`);
      return submitted;
    }
    if (action === "batch-report") {
      assertRole(user, ["admin", "kepala"]);
      const classId = z.string().min(1).parse(data.classroomId);
      const transition = z.enum(["publish"]).parse(data.transition);
      const classroom = get<Classroom>("classrooms", classId);
      if (!classroom) throw new Error("Rombongan belajar tidak ditemukan.");
      const profile = institution();
      const memberIds = new Set(all<Student>("students").filter(s => s.classroomId === classId).map(s => s.id));
      // Rapor lama yang masih berstatus pengajuan/pemeriksaan diterbitkan langsung.
      const targets = all<Report>("reports").filter(r => r.semester === profile.semester && memberIds.has(r.studentId) && r.status !== "PUBLISHED");
      if (!targets.length) throw new Error("Tidak ada rapor yang menunggu penerbitan pada rombel ini.");
      for (const rep of targets) transitionReport(user, rep.id, transition, "");
      audit(user.name, "Rapor massal: terbit", `${classroom.name} · ${targets.length} rapor`);
      return { count: targets.length };
    }
    if (action === "calculate") {
      assertRole(user, ["tutor", "wali"]);
      const classroom = get<Classroom>("classrooms", String(data.classroomId));
      const subject = get<Subject>("subjects", String(data.subjectId));
      if (!classroom || !subject || subject.program !== classroom.program || subject.semester !== classroom.semester) throw new Error("Pilih rombel dan mapel yang sesuai.");
      if (!canTeach(user, subject, classroom, all<Assignment>("assignments"))) throw new Error("Tidak memiliki penugasan penilaian.");
      const assessments = all<Assessment>("assessments").filter(a => a.classroomId === classroom.id && a.subjectId === subject.id);
      const scores = all<AssessmentScore>("assessmentScores");
      const students = all<Student>("students").filter(s => s.classroomId === classroom.id);
      if (!students.length) throw new Error("Rombel belum memiliki warga belajar.");
      for (const student of students) {
        let score: number;
        try { score = weightedScore(assessments.map(a => ({ type: a.type, weight: a.weight, score: scores.find(s => s.assessmentId === a.id && s.studentId === student.id)?.score ?? null }))); }
        catch (e) { throw new Error(`${student.name}: ${(e as Error).message}`); }
        const old = all<Grade>("grades").find(g => g.studentId === student.id && g.subjectId === subject.id && g.semester === classroom.semester);
        const calculation: GradeCalculation = {
          formula: "weighted-sumative-v1",
          at: new Date().toISOString(),
          inputs: assessments.filter(a => a.type === "Sumatif").map(a => ({ assessmentId: a.id, version: a.version, weight: a.weight, score: scores.find(s => s.assessmentId === a.id && s.studentId === student.id) }))
        };
        saveRecord(user, "grades", { ...old, studentId: student.id, subjectId: subject.id, semester: classroom.semester, score, description: old?.description || "" }, { calculation });
      }
      audit(user.name, "Olah nilai sumatif", `${classroom.name} · ${subject.name} · pembulatan 2 desimal; formatif dikecualikan`);
      return;
    }
    if (action === "institution") return saveInstitution(user, data.record);
    if (action === "delete") {
      const kind = String(data.kind);
      const recordId = String(data.id);
      if (kind === "assignments") {
        assertRole(user, ["admin"]);
        if (!get("assignments", recordId)) throw new Error("Penugasan tidak ditemukan.");
        db().prepare("DELETE FROM records WHERE kind=? AND id=?").run(kind, recordId);
        audit(user.name, "Hapus penugasan", recordId);
        return;
      }
      if (kind === "extracurricularAssignments") {
        assertRole(user, ["admin"]);
        if (!get("extracurricularAssignments", recordId)) throw new Error("Penugasan pembina tidak ditemukan.");
        db().prepare("DELETE FROM records WHERE kind=? AND id=?").run(kind, recordId);
        audit(user.name, "Hapus penugasan pembina ekskul", recordId);
        return;
      }
      if (kind === "objectives") {
        const obj = get<Objective>("objectives", recordId);
        if (!obj) throw new Error("Tujuan pembelajaran tidak ditemukan.");
        const subject = get<Subject>("subjects", obj.subjectId);
        if (!subject || !canTeach(user, subject, null, all<Assignment>("assignments"))) throw new Error("Tidak memiliki izin menghapus tujuan pembelajaran ini.");
        if (all<Assessment>("assessments").some(a => a.objectiveId === recordId)) throw new Error("TP sudah digunakan pada asesmen dan tidak dapat dihapus.");
        if (all<Grade>("grades").some(g => g.achievedObjectiveIds?.includes(recordId) || g.improvementObjectiveIds?.includes(recordId))) throw new Error("TP sudah digunakan pada penilaian rapor dan tidak dapat dihapus.");
        db().prepare("DELETE FROM records WHERE kind='objectives' AND id=?").run(recordId);
        audit(user.name, "Hapus tujuan pembelajaran", `${obj.code} · ${recordId}`);
        return;
      }
      if (kind === "grades") {
        assertRole(user, ["tutor", "wali", "kepala"]);
        const grade = get<Grade>("grades", recordId);
        if (!grade) throw new Error("Nilai tidak ditemukan.");
        const { classroom } = studentClass(grade.studentId);
        const subject = get<Subject>("subjects", grade.subjectId);
        if (!subject || !canTeach(user, subject, classroom, all<Assignment>("assignments"))) throw new Error("Tidak memiliki izin menghapus nilai ini.");
        assertEditable(grade.studentId, grade.semester, user);
        if (user.role !== "admin") {
          const reason = gradingLockReason(classroom.id);
          if (reason) throw new Error(reason);
        }
        db().prepare("DELETE FROM records WHERE kind='grades' AND id=?").run(recordId);
        audit(user.name, "Hapus nilai draft", `${subject.name} · ${grade.studentId}`);
        return;
      }
      if (kind === "learningMedia") {
        assertRole(user, ["admin", "tutor", "wali", "kepala"]);
        const media = get<LearningMedia>("learningMedia", recordId);
        if (!media) throw new Error("Media pembelajaran tidak ditemukan.");
        const classroom = get<Classroom>("classrooms", media.classroomId);
        const subject = get<Subject>("subjects", media.subjectId);
        if (["tutor", "wali"].includes(user.role) && (!classroom || !subject || !canTeach(user, subject, classroom, all<Assignment>("assignments")))) {
          throw new Error("Tidak memiliki izin menghapus media pembelajaran ini.");
        }
        db().prepare("DELETE FROM records WHERE kind='learningMedia' AND id=?").run(recordId);
        audit(user.name, "Hapus media pembelajaran", media.title);
        return;
      }
      if (kind === "lessonPlans") {
        assertRole(user, ["admin", "tutor", "wali", "kepala"]);
        const lp = get<LessonPlan>("lessonPlans", recordId);
        if (!lp) throw new Error("Rencana pembelajaran tidak ditemukan.");
        const classroom = get<Classroom>("classrooms", lp.classroomId);
        const subject = get<Subject>("subjects", lp.subjectId);
        if (["tutor", "wali"].includes(user.role) && (!classroom || !subject || !canTeach(user, subject, classroom, all<Assignment>("assignments")))) {
          throw new Error("Tidak memiliki izin menghapus rencana pembelajaran ini.");
        }
        db().prepare("DELETE FROM records WHERE kind='lessonPlans' AND id=?").run(recordId);
        audit(user.name, "Hapus rencana pembelajaran", lp.title);
        return;
      }
      if (kind === "attendanceSessions") {
        assertRole(user, ["admin", "tutor", "wali", "kepala"]);
        const att = get<AttendanceSession>("attendanceSessions", recordId);
        if (!att) throw new Error("Sesi absensi tidak ditemukan.");
        const classroom = get<Classroom>("classrooms", att.classroomId);
        if (["tutor", "wali"].includes(user.role)) {
          const subject = att.subjectId ? get<Subject>("subjects", att.subjectId) : undefined;
          const allowed = classroom && (classroom.waliId === user.id || (subject && canTeach(user, subject, classroom, all<Assignment>("assignments"))));
          if (!allowed) throw new Error("Tidak memiliki izin menghapus sesi absensi ini.");
        }
        db().prepare("DELETE FROM records WHERE kind='attendanceSessions' AND id=?").run(recordId);
        audit(user.name, "Hapus sesi absensi", `${att.date} · ${att.topic}`);
        return;
      }
      if (kind === "midtermGrades") {
        assertRole(user, ["tutor", "wali", "kepala"]);
        const midterm = get<MidtermGrade>("midtermGrades", recordId);
        if (!midterm) throw new Error("Nilai PTS tidak ditemukan.");
        const { classroom } = studentClass(midterm.studentId);
        const subject = get<Subject>("subjects", midterm.subjectId);
        if (!subject || !canTeach(user, subject, classroom, all<Assignment>("assignments"))) throw new Error("Tidak memiliki izin menghapus nilai PTS ini.");
        assertEditable(midterm.studentId, midterm.semester, user);
        const reason = gradingLockReason(classroom.id);
        if (reason) throw new Error(reason);
        db().prepare("DELETE FROM records WHERE kind='midtermGrades' AND id=?").run(recordId);
        audit(user.name, "Hapus nilai PTS", `${subject.name} · ${midterm.studentId}`);
        return;
      }
      if (kind === "assessments") {
        const assessment = get<Assessment>("assessments", recordId);
        if (!assessment) throw new Error("Asesmen tidak ditemukan.");
        const subject = get<Subject>("subjects", assessment.subjectId);
        const classroom = get<Classroom>("classrooms", assessment.classroomId);
        if (!subject || !classroom || !canTeach(user, subject, classroom, all<Assignment>("assignments"))) {
          throw new Error("Tidak memiliki izin menghapus asesmen ini.");
        }
        for (const s of all<Student>("students").filter(st => st.classroomId === classroom.id)) {
          assertEditable(s.id, classroom.semester, user);
        }
        if (all<Grade>("grades").some(g => g.calculation?.inputs.some(inp => inp.assessmentId === recordId))) {
          throw new Error("Asesmen ini tercatat pada jejak perhitungan nilai akhir. Perbarui atau hapus nilai akhir terlebih dahulu.");
        }
        for (const sc of all<AssessmentScore>("assessmentScores").filter(x => x.assessmentId === recordId)) {
          db().prepare("DELETE FROM records WHERE kind='assessmentScores' AND id=?").run(sc.id);
        }
        db().prepare("DELETE FROM records WHERE kind='assessments' AND id=?").run(recordId);
        audit(user.name, "Hapus asesmen", `${assessment.name} · ${classroom.name}`);
        return;
      }
      if (kind === "students") {
        assertRole(user, adminRoles);
        const student = get<Student>("students", recordId);
        if (!student) throw new Error("Warga belajar tidak ditemukan.");
        if (student.source === "dapodik") throw new Error("Data warga belajar dari sumber Dapodik tidak dihapus manual agar sinkronisasi tetap konsisten.");
        if (all<Report>("reports").some(r => r.studentId === recordId)) throw new Error("Warga belajar sudah memiliki dokumen rapor dan tidak dapat dihapus.");
        if (all<Grade>("grades").some(g => g.studentId === recordId) || all<MidtermGrade>("midtermGrades").some(g => g.studentId === recordId) || all<AssessmentScore>("assessmentScores").some(a => a.studentId === recordId)) {
          throw new Error("Warga belajar sudah memiliki catatan nilai/asesmen dan tidak dapat dihapus.");
        }
        for (const hr of all<Homeroom>("homeroom").filter(h => h.studentId === recordId)) {
          db().prepare("DELETE FROM records WHERE kind='homeroom' AND id=?").run(hr.id);
        }
        db().prepare("DELETE FROM portal_keys WHERE student_id=?").run(recordId);
        db().prepare("DELETE FROM records WHERE kind='students' AND id=?").run(recordId);
        audit(user.name, "Hapus warga belajar lokal", `${student.name} · ${recordId}`);
        return;
      }
      if (kind === "classrooms") {
        assertRole(user, adminRoles);
        const classroom = get<Classroom>("classrooms", recordId);
        if (!classroom) throw new Error("Rombongan belajar tidak ditemukan.");
        if (classroom.source === "dapodik") throw new Error("Rombel dari sumber Dapodik tidak dihapus manual.");
        if (all<Student>("students").some(s => s.classroomId === recordId)) throw new Error("Rombel masih memiliki anggota warga belajar. Pindahkan atau hapus anggota terlebih dahulu.");
        if (all<Assessment>("assessments").some(a => a.classroomId === recordId)) throw new Error("Rombel masih memiliki data asesmen.");
        for (const asg of all<Assignment>("assignments").filter(a => a.classroomId === recordId)) {
          db().prepare("DELETE FROM records WHERE kind='assignments' AND id=?").run(asg.id);
        }
        db().prepare("DELETE FROM records WHERE kind='classrooms' AND id=?").run(recordId);
        audit(user.name, "Hapus rombel lokal", `${classroom.name} · ${recordId}`);
        return;
      }
      if (kind === "subjects") {
        assertRole(user, adminRoles);
        const subject = get<Subject>("subjects", recordId);
        if (!subject) throw new Error("Mata pelajaran tidak ditemukan.");
        if (all<Grade>("grades").some(g => g.subjectId === recordId) || all<MidtermGrade>("midtermGrades").some(g => g.subjectId === recordId)) throw new Error("Mata pelajaran sudah memiliki nilai tersimpan dan tidak dapat dihapus.");
        if (all<Objective>("objectives").some(o => o.subjectId === recordId)) throw new Error("Hapus tujuan pembelajaran pada mata pelajaran ini terlebih dahulu.");
        if (all<Assessment>("assessments").some(a => a.subjectId === recordId)) throw new Error("Hapus asesmen pada mata pelajaran ini terlebih dahulu.");
        for (const asg of all<Assignment>("assignments").filter(a => a.subjectId === recordId)) {
          db().prepare("DELETE FROM records WHERE kind='assignments' AND id=?").run(asg.id);
        }
        db().prepare("DELETE FROM records WHERE kind='subjects' AND id=?").run(recordId);
        audit(user.name, "Hapus mata pelajaran", `${subject.name} (${subject.code})`);
        return;
      }
      if (kind === "users") {
        assertRole(user, ["admin"]);
        const account = get<Account>("users", recordId);
        if (!account) throw new Error("Pengguna tidak ditemukan.");
        if (account.id === user.id) throw new Error("Anda tidak dapat menghapus akun yang sedang digunakan.");
        if (all<Classroom>("classrooms").some(c => c.waliId === recordId || c.tutorId === recordId)) {
          throw new Error("Pengguna masih ditugaskan sebagai wali/tutor pada rombel. Lepaskan penugasan rombel terlebih dahulu.");
        }
        if (all<Subject>("subjects").some(s => s.teacherId === recordId)) {
          throw new Error("Pengguna masih terdaftar sebagai tutor pengampu mata pelajaran. Ubah pengampu terlebih dahulu.");
        }
        for (const asg of all<Assignment>("assignments").filter(a => a.userId === recordId)) {
          db().prepare("DELETE FROM records WHERE kind='assignments' AND id=?").run(asg.id);
        }
        db().prepare("DELETE FROM sessions WHERE user_id=?").run(recordId);
        db().prepare("DELETE FROM credentials WHERE user_id=?").run(recordId);
        db().prepare("DELETE FROM attempts WHERE key=?").run(`auth:${recordId}`);
        db().prepare("DELETE FROM records WHERE kind='users' AND id=?").run(recordId);
        audit(user.name, "Hapus pengguna", `${account.name} (${account.username || account.role})`);
        return;
      }
      if (kind === "curriculumVersions") {
        assertRole(user, adminRoles);
        const versions = setting<CurriculumVersion[]>("curriculumVersions", []);
        const found = versions.find(v => v.id === recordId);
        if (!found) throw new Error("Versi referensi kurikulum tidak ditemukan.");
        if (all<Objective>("objectives").some(o => o.curriculumVersionId === recordId)) {
          throw new Error("Referensi ini sedang ditautkan pada Tujuan Pembelajaran dan tidak dapat dihapus.");
        }
        setSetting("curriculumVersions", versions.filter(v => v.id !== recordId));
        audit(user.name, "Hapus versi kurikulum", `${found.title} · ${found.edition}`);
        return;
      }
      throw new Error("Jenis data tidak dapat dihapus.");
    }
    if (action === "batch-gtk") return importGtk(user, data.records);
    if (action === "submit") return submitReport(user, String(data.studentId));
    if (action === "generate-report") return generateReport(user, String(data.studentId));
    if (action === "finish-all-reports") {
      assertRole(user, ["admin", "kepala", "wali", "tutor"]);
      const profile = institution();
      const progFilter = typeof data.program === "string" && ["A", "B", "C"].includes(data.program) ? data.program : "";
      const classFilter = typeof data.classroomId === "string" ? data.classroomId : "";
      const targetClasses = all<Classroom>("classrooms").filter(c => {
        if (c.semester !== profile.semester) return false;
        if (progFilter && c.program !== progFilter) return false;
        if (classFilter && c.id !== classFilter) return false;
        if (user.role === "admin" || user.role === "kepala") return true;
        return c.waliId === user.id || c.tutorId === user.id;
      });
      const classIds = new Set(targetClasses.map(c => c.id));
      const classById = new Map(targetClasses.map(c => [c.id, c]));
      const reports = all<Report>("reports").filter(r => r.semester === profile.semester);
      const candidates = all<Student>("students").filter(s => {
        if (!classIds.has(s.classroomId)) return false;
        const hasPub = reports.some(r => r.studentId === s.id && r.status === "PUBLISHED");
        if (hasPub && !setting(`revision:${s.id}:${profile.semester}`, false)) return false;
        return true;
      });
      if (!candidates.length) {
        return { completed: 0, pending: [], message: "Seluruh rapor warga belajar sudah terbit dan tuntas." };
      }
      let completed = 0;
      const pending: { studentId: string; name: string; classroom: string; reason: string }[] = [];
      for (const s of candidates) {
        try {
          generateReport(user, s.id);
          completed++;
        } catch (e) {
          pending.push({
            studentId: s.id,
            name: s.name,
            classroom: classById.get(s.classroomId)?.name || "",
            reason: e instanceof Error ? e.message.replace(/\n+/g, " · ") : "Data belum lengkap."
          });
        }
      }
      audit(
        user.name,
        "Selesaikan semua rapor",
        `${completed} diterbitkan${pending.length ? ` · ${pending.length} belum lengkap` : ""}`
      );
      const message = pending.length
        ? `${completed} rapor berhasil diselesaikan, ${pending.length} belum lengkap: ${pending.slice(0, 3).map(p => p.name).join(", ")}${pending.length > 3 ? "…" : ""}.`
        : `Seluruh ${completed} rapor berhasil digenerate & diselesaikan.`;
      return { completed, pending, message };
    }
    if (action === "batch-generate-reports") {
      const classId = z.string().min(1).parse(data.classroomId);
      const classroom = get<Classroom>("classrooms", classId);
      if (!classroom) throw new Error("Rombongan belajar tidak ditemukan.");
      if (!(user.role === "admin" || user.role === "kepala" || ((user.role === "wali" || user.role === "tutor") && classroom.waliId === user.id))) {
        throw new Error("Hanya admin, kepala PKBM, atau wali kelas yang ditugaskan dapat meng-generate rapor rombel.");
      }
      const profile = institution();
      const members = all<Student>("students").filter(s => s.classroomId === classId);
      if (!members.length) throw new Error("Rombel belum memiliki warga belajar.");
      const reports = all<Report>("reports").filter(r => r.semester === profile.semester);
      const candidates = members.filter(s => {
        const hasPub = reports.some(r => r.studentId === s.id && r.status === "PUBLISHED");
        if (hasPub && !setting(`revision:${s.id}:${profile.semester}`, false)) return false;
        return true;
      });
      if (!candidates.length) throw new Error("Seluruh warga belajar pada rombel ini sudah memiliki rapor terbit.");
      const generated: Report[] = [];
      const errors: string[] = [];
      for (const s of candidates) {
        try { generated.push(generateReport(user, s.id)); }
        catch (err) { errors.push(`${s.name}: ${(err as Error).message.split("\n")[0]}`); }
      }
      if (!generated.length) throw new Error(`Belum ada warga belajar yang siap digenerate.\n${errors.slice(0, 3).join("\n")}`);
      audit(user.name, "Generate rapor massal", `${classroom.name} · ${generated.length} terbit${errors.length ? ` · ${errors.length} belum lengkap` : ""}`);
      return { generated: generated.length, skipped: errors.length };
    }
    if (action === "report") return transitionReport(user, String(data.id), String(data.transition), String(data.reason || "").slice(0, 1000));
    throw new Error("Tindakan tidak dikenal.");
  });
}


export function studentAccounts(user: Account) {
  assertRole(user, ["admin", "operator"]);
  const students = all<Student>("students");
  const accounts = all<Account>("users").filter(a => a.role === "siswa");
  const byStudent = new Map(accounts.map(a => [a.studentId || "", a]));
  return students.map(s => {
    const acc = byStudent.get(s.id);
    return {
      studentId: s.id,
      studentName: s.name,
      nisn: s.nisn || "",
      classroomId: s.classroomId,
      accountId: acc?.id || "",
      username: acc?.username || acc?.nip || acc?.email || "",
      active: acc?.active ?? false,
      hasAccount: !!acc,
      mustChangePassword: acc?.mustChangePassword ?? false,
      lastUpdated: acc?.updatedAt || ""
    };
  });
}

export function upsertStudentAccount(user: Account, input: { studentId: string; username?: string; resetPassword?: boolean; active?: boolean }) {
  assertRole(user, ["admin", "operator"]);
  const student = get<Student>("students", input.studentId);
  if (!student) throw new Error("Warga belajar tidak ditemukan.");
  const existing = all<Account>("users").find(a => a.role === "siswa" && a.studentId === student.id);
  const rawUsername = (input.username || student.nisn || buildCleanUsername(student.name, { fallback: "siswa" })).trim().toLowerCase();
  const username = rawUsername || ("siswa" + (student.nisn || student.id.slice(0,6)));
  return transaction(() => {
    const base = {
      name: student.name,
      email: existing?.email || (username + "@siswa.lokal.invalid"),
      role: "siswa" as const,
      active: input.active ?? existing?.active ?? true,
      nip: student.nisn || undefined,
      username,
      studentId: student.id,
      mustChangePassword: input.resetPassword ? true : (existing?.mustChangePassword ?? true),
    };
    if (existing) {
      checkLoginAliases({ email: base.email, nip: base.nip, username: base.username }, existing.id);
      const saved = put("users", { ...base, id: existing.id }, existing.version);
      if (input.resetPassword) {
        db().prepare("INSERT INTO credentials(user_id,email,password) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET email=excluded.email,password=excluded.password")
          .run(saved.id, base.email, hashPassword(initialPassword));
        db().prepare("DELETE FROM sessions WHERE user_id=?").run(saved.id);
      } else {
        db().prepare("UPDATE credentials SET email=? WHERE user_id=?").run(base.email, saved.id);
      }
      audit(user.name, input.resetPassword ? "Reset akun warga belajar" : "Perbarui akun warga belajar", student.name + " (" + username + ")");
      return saved;
    }
    checkLoginAliases({ email: base.email, nip: base.nip, username: base.username });
    const saved = put("users", base);
    db().prepare("INSERT INTO credentials(user_id,email,password) VALUES(?,?,?)").run(saved.id, base.email, hashPassword(initialPassword));
    audit(user.name, "Buat akun warga belajar", student.name + " (" + username + ")");
    return saved;
  });
}

export function studentPortalBoot(user: Account) {
  if (user.role !== "siswa" || !user.studentId) throw new Error("Akun warga belajar tidak valid.");
  const student = get<Student>("students", user.studentId);
  if (!student) throw new Error("Data warga belajar tidak ditemukan.");
  const classroom = student.classroomId ? get<Classroom>("classrooms", student.classroomId) : undefined;
  const wali = classroom?.waliId ? get<Account>("users", classroom.waliId) : undefined;
  const reports = all<Report>("reports")
    .filter(r => r.studentId === student.id && r.status === "PUBLISHED")
    .sort((a,b)=> a.semester.localeCompare(b.semester) || a.revision - b.revision);
  const latestBySemester = new Map<string, Report>();
  for (const r of reports) latestBySemester.set(r.semester, r);
  const finalReports = [...latestBySemester.values()];
  const currentSemester = institution().semester;
  const supplementVisible = setting(`supplement-public:${student.id}`, false);
  const subjectById = new Map(all<Subject>("subjects").map(s => [s.id, s]));
  const learningMedia = classroom
    ? all<LearningMedia>("learningMedia")
        .filter(m => m.classroomId === classroom.id && m.semester === currentSemester && m.publishedToStudent)
        .map(m => ({ ...m, subjectName: subjectById.get(m.subjectId)?.reportName || subjectById.get(m.subjectId)?.name || "Mapel" }))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    : [];
  return {
    user: { id: user.id, name: user.name, role: user.role, username: user.username || user.nip || "", photo: student.photo || "" },
    institution: institution(),
    student,
    classroom,
    waliName: wali ? formatPersonName(wali) : "",
    reports: finalReports,
    homeroom: finalReports.map(r => r.snapshot.homeroom),
    grades: finalReports.flatMap(r => r.snapshot.grades),
    learningMedia,
    supplementVisible,
    currentSemester,
  };
}
