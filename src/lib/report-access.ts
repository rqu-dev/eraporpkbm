import { all, get, institution, supplementSchoolSnapshot } from "./db";
import { visibleClasses } from "./service";
import { classMapping, subjectsForReport } from "./class-mapping";
import { formatPersonName, KM_REPORT_TEMPLATE } from "./domain";
import type { Account, Classroom, Grade, Homeroom, MidtermGrade, Report, Student, Subject } from "./types";

export function liveWaliNamesMap(): Record<string, string> {
  const map: Record<string, string> = {};
  for (const u of all<Account>("users")) {
    map[u.id] = formatPersonName(u);
  }
  return map;
}

// Terapkan mapping tampilan rapor (kelompok/nama/urutan/SKK) saat menampilkan/cetak,
// tanpa mengubah nilai/deskripsi/identitas snapshot.
function applyDisplayMapping(report: Report): Report {
  const mapping = classMapping(report.snapshot.classroom);
  const subjects = mapping.subjects || {};
  if (!Object.keys(subjects).length) return report;
  return {
    ...report,
    snapshot: {
      ...report.snapshot,
      grades: report.snapshot.grades.map(g => {
        const m = subjects[g.subject.id];
        if (!m) return g;
        return {
          ...g,
          subject: {
            ...g.subject,
            ...(m.group ? { group: m.group } : {}),
            ...(m.reportName !== undefined ? { reportName: m.reportName } : {}),
            ...(m.shortName !== undefined ? { shortName: m.shortName } : {}),
            ...(m.order !== undefined ? { order: m.order } : {}),
            ...(m.skk !== undefined ? { skk: m.skk } : {}),
          }
        };
      })
    }
  };
}

export function buildDraftReport(student: Student, classroom: Classroom): Report {
  const profile = institution();
  const semester = profile.semester;
  const subjects = subjectsForReport(all<Subject>("subjects"), classroom, semester);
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
      templateVersion: KM_REPORT_TEMPLATE,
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
  if (user.role === "siswa") return [] as Classroom[];
  const classes = visibleClasses(user);
  if (user.role !== "tutor" && user.role !== "wali") return classes;
  const waliOnly = classes.filter(c => c.waliId === user.id);
  if (!waliOnly.length) throw new Error("Tutor tidak memiliki akses dokumen rapor lengkap.");
  return waliOnly;
}

export function midtermReports(user: Account, studentId?: string | null, classroomId?: string | null): Report[] {
  const classes = reportClassesFor(user);
  const classMap = new Map(classes.map(c => [c.id, c]));
  const profile = institution();
  const semester = profile.semester;
  const students = all<Student>("students")
    .filter(s => classMap.has(s.classroomId) && classMap.get(s.classroomId)!.semester === semester)
    .filter(s => (!studentId || s.id === studentId) && (!classroomId || s.classroomId === classroomId))
    .sort((a, b) => a.name.localeCompare(b.name, "id"));
  const allSubjects = all<Subject>("subjects");
  const allMidterm = all<MidtermGrade>("midtermGrades").filter(g => g.semester === semester);
  const allHomeroom = all<Homeroom>("homeroom").filter(h => h.semester === semester);
  return students.map(student => {
    const classroom = classMap.get(student.classroomId)!;
    const subjects = subjectsForReport(allSubjects, classroom, semester);
    const grades = allMidterm.filter(g => g.studentId === student.id);
    const hr = allHomeroom.find(h => h.studentId === student.id) || {
      id: `pts-hr:${student.id}`, version: 0, updatedAt: "", studentId: student.id, semester,
      sick: 0, permitted: 0, absent: 0, note: "", extracurricular: "", cocurricular: "", achievement: "", decision: ""
    };
    const wali = classroom.waliId ? get<Account>("users", classroom.waliId) : undefined;
    return {
      id: `midterm:${student.id}`,
      version: 0,
      updatedAt: new Date().toISOString(),
      studentId: student.id,
      semester,
      revision: 0,
      status: "SUBMITTED",
      reason: "",
      checksum: "laporan-pts",
      publishedAt: "",
      snapshot: {
        institution: profile,
        ...supplementSchoolSnapshot(student.source),
        student,
        classroom,
        homeroom: hr,
        waliName: formatPersonName(wali),
        waliNip: wali?.nip || "",
        templateVersion: KM_REPORT_TEMPLATE,
        grades: subjects.map(s => {
          const g = grades.find(item => item.subjectId === s.id);
          return {
            id: g?.id || `pts-g:${student.id}:${s.id}`,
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
  });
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
    return latestPub ? applyDisplayMapping(latestPub) : buildDraftReport(st, classMap.get(st.classroomId)!);
  });
}
export function accessibleReports(user: Account, id?: string | null, classroomId?: string | null) {
  if (user.role === "siswa") {
    if (!user.studentId) throw new Error("Akun warga belajar tidak valid.");
    const own = all<Report>("reports").filter(r => r.studentId === user.studentId && r.status === "PUBLISHED");
    if (id) {
      const report = own.find(r => r.id === id);
      if (!report) throw new Error("Rapor tidak ditemukan atau tidak dapat diakses.");
      return [report];
    }
    const reports = own.filter(r => r.semester === institution().semester && (!classroomId || r.snapshot.classroom.id === classroomId));
    const latest = new Map<string, Report>();
    for (const report of reports) if (!latest.has(report.studentId) || latest.get(report.studentId)!.revision < report.revision) latest.set(report.studentId, report);
    return [...latest.values()].sort((a, b) => a.semester.localeCompare(b.semester) || a.revision - b.revision);
  }
  const classes = new Set(reportClassesFor(user).map(c => c.id));
  const students = new Set(all<Student>("students").filter(s => classes.has(s.classroomId)).map(s => s.id));
  const accessible = all<Report>("reports").filter(r => students.has(r.studentId));
  if (id) {
    const report = accessible.find(r => r.id === id);
    if (!report) throw new Error("Rapor tidak ditemukan atau tidak dapat diakses.");
    return [applyDisplayMapping(report)];
  }
  const reports = accessible.filter(r => r.status === "PUBLISHED" && r.semester === institution().semester && (!classroomId || r.snapshot.classroom.id === classroomId));
  const latest = new Map<string, Report>();
  for (const report of reports) if (!latest.has(report.studentId) || latest.get(report.studentId)!.revision < report.revision) latest.set(report.studentId, report);
  return [...latest.values()].map(applyDisplayMapping).sort((a, b) => a.snapshot.classroom.name.localeCompare(b.snapshot.classroom.name) || a.snapshot.student.name.localeCompare(b.snapshot.student.name));
}
export function studentHistoryMap(reports: Report[]): Record<string, Report[]> {
  const studentIds = new Set(reports.map(r => r.studentId));
  const published = all<Report>("reports").filter(r => studentIds.has(r.studentId) && r.status === "PUBLISHED");
  const out: Record<string, Report[]> = {};
  for (const sid of studentIds) {
    const latestBySem = new Map<string, Report>();
    for (const r of published) {
      if (r.studentId !== sid) continue;
      if (!latestBySem.has(r.semester) || latestBySem.get(r.semester)!.revision < r.revision) {
        latestBySem.set(r.semester, r);
      }
    }
    out[sid] = [...latestBySem.values()].map(applyDisplayMapping).sort((a, b) => a.semester.localeCompare(b.semester));
  }
  return out;
}

export function studentTranscriptReports(user: Account, studentId: string) {
  if (user.role === "siswa") {
    if (!user.studentId || user.studentId !== studentId) throw new Error("Warga belajar tidak ditemukan atau tidak termasuk akses Anda.");
    const published = all<Report>("reports").filter(r => r.studentId === studentId && r.status === "PUBLISHED");
    const latestBySemester = new Map<string, Report>();
    for (const r of published) {
      if (!latestBySemester.has(r.semester) || latestBySemester.get(r.semester)!.revision < r.revision) {
        latestBySemester.set(r.semester, r);
      }
    }
    return [...latestBySemester.values()].map(applyDisplayMapping).sort((a, b) => a.semester.localeCompare(b.semester));
  }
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
  return [...latestBySemester.values()].map(applyDisplayMapping).sort((a, b) => a.semester.localeCompare(b.semester));
}
