import { all, get, institution, supplementSchoolSnapshot } from "./db";
import { visibleClasses } from "./service";
import { formatPersonName } from "./domain";
import type { Account, Classroom, Grade, Homeroom, Report, Student, Subject } from "./types";

export function liveWaliNamesMap(): Record<string, string> {
  const map: Record<string, string> = {};
  for (const u of all<Account>("users")) {
    map[u.id] = formatPersonName(u);
  }
  return map;
}

export function buildDraftReport(student: Student, classroom: Classroom): Report {
  const profile = institution();
  const semester = profile.semester;
  const subjects = all<Subject>("subjects")
    .filter(s => s.program === classroom.program && s.semester === semester)
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || a.name.localeCompare(b.name, "id"));
  const grades = all<Grade>("grades").filter(g => g.studentId === student.id && g.semester === semester);
  const hr = all<Homeroom>("homeroom").find(h => h.studentId === student.id && h.semester === semester) || {
    id: `draft-hr:${student.id}`, version: 0, updatedAt: "", studentId: student.id, semester,
    sick: 0, permitted: 0, absent: 0, note: "", extracurricular: "", cocurricular: "", achievement: "", decision: ""
  };
  const wali = classroom.waliId ? get<Account>("users", classroom.waliId) : undefined;
  return {
    id: `draft:${student.id}`,
    version: 0,
    updatedAt: new Date().toISOString(),
    studentId: student.id,
    semester,
    revision: 0,
    status: "SUBMITTED",
    reason: "",
    checksum: "draf-pratinjau",
    publishedAt: "",
    snapshot: {
      institution: profile,
      ...supplementSchoolSnapshot(student.source),
      student,
      classroom,
      homeroom: hr,
      waliName: formatPersonName(wali),
      waliNip: wali?.nip || "",
      templateVersion: "kesetaraan-2025.1",
      grades: subjects.map(s => {
        const g = grades.find(item => item.subjectId === s.id);
        return {
          id: g?.id || `draft-g:${student.id}:${s.id}`,
          version: g?.version || 0,
          updatedAt: g?.updatedAt || "",
          studentId: student.id,
          subjectId: s.id,
          semester,
          score: g?.score ?? null,
          description: g?.description || "",
          subject: s
        };
      })
    }
  };
}

function reportClassesFor(user: Account) {
  const classes = visibleClasses(user);
  if (user.role !== "tutor") return classes;
  const waliOnly = classes.filter(c => c.waliId === user.id);
  if (!waliOnly.length) throw new Error("Tutor tidak memiliki akses dokumen rapor lengkap.");
  return waliOnly;
}

export function previewReports(user: Account, studentId?: string | null, classroomId?: string | null): Report[] {
  const classes = reportClassesFor(user);
  const classMap = new Map(classes.map(c => [c.id, c]));
  const profile = institution();
  const students = all<Student>("students")
    .filter(s => classMap.has(s.classroomId) && classMap.get(s.classroomId)!.semester === profile.semester)
    .filter(s => (!studentId || s.id === studentId) && (!classroomId || s.classroomId === classroomId))
    .sort((a, b) => a.name.localeCompare(b.name, "id"));
  const published = all<Report>("reports").filter(r => r.status === "PUBLISHED" && r.semester === profile.semester);
  return students.map(st => {
    const latestPub = published.filter(r => r.studentId === st.id).sort((a, b) => b.revision - a.revision)[0];
    return latestPub || buildDraftReport(st, classMap.get(st.classroomId)!);
  });
}
export function accessibleReports(user: Account, id?: string | null, classroomId?: string | null) {
  const classes = new Set(reportClassesFor(user).map(c => c.id));
  const students = new Set(all<Student>("students").filter(s => classes.has(s.classroomId)).map(s => s.id));
  const accessible = all<Report>("reports").filter(r => students.has(r.studentId));
  if (id) {
    const report = accessible.find(r => r.id === id);
    if (!report) throw new Error("Rapor tidak ditemukan atau tidak dapat diakses.");
    return [report];
  }
  const reports = accessible.filter(r => r.status === "PUBLISHED" && r.semester === institution().semester && (!classroomId || r.snapshot.classroom.id === classroomId));
  const latest = new Map<string, Report>();
  for (const report of reports) if (!latest.has(report.studentId) || latest.get(report.studentId)!.revision < report.revision) latest.set(report.studentId, report);
  return [...latest.values()].sort((a, b) => a.snapshot.classroom.name.localeCompare(b.snapshot.classroom.name) || a.snapshot.student.name.localeCompare(b.snapshot.student.name));
}
export function studentTranscriptReports(user: Account, studentId: string) {
  const classes = new Set(reportClassesFor(user).map(c => c.id));
  const student = all<Student>("students").find(s => s.id === studentId && classes.has(s.classroomId));
  if (!student) throw new Error("Warga belajar tidak ditemukan atau tidak termasuk akses Anda.");
  const published = all<Report>("reports").filter(r => r.studentId === studentId && r.status === "PUBLISHED");
  const latestBySemester = new Map<string, Report>();
  for (const r of published) {
    if (!latestBySemester.has(r.semester) || latestBySemester.get(r.semester)!.revision < r.revision) {
      latestBySemester.set(r.semester, r);
    }
  }
  return [...latestBySemester.values()].sort((a, b) => a.semester.localeCompare(b.semester));
}
