"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle, ArrowRight, ArrowUpDown, Award, BarChart3, BookMarked,
  CalendarClock, CheckCircle2, ClipboardCheck, Download, FileCheck2,
  LoaderCircle, RotateCcw, Search, Sparkles, TrendingUp, Users
} from "lucide-react";
import type { Boot, Classroom, LearningAnalysisReport, Student, Subject } from "@/lib/types";
import { canTeach, mappedSubjects, scoreDisplay } from "@/lib/domain";
import { dimensions } from "@/lib/access";
import {
  AnalyticsDistributionChart,
  DimensionRadarChart,
  HorizontalCompareChart,
  StackedRatioBar
} from "./charts";
import { TablePaginationBar, useTablePagination } from "./table-pagination";
import { AiExecutiveBriefCard } from "./ai-executive-brief-card";

type AnalyticsTab = "subjects" | "objectives" | "atRisk" | "students";
type MainGroupTab = "academic" | "students";
type StudentRiskFilter = "all" | "risk" | "high";
type CompareMode = "classrooms" | "subjects";
type SubjectSort = "avg_desc" | "avg_asc" | "fill_asc" | "name_asc";
type ExpFilter = "ALL" | "Memahami" | "Mengaplikasi" | "Merefleksi";

const SHORT_DPL: Record<string, string> = {
  "Keimanan dan ketakwaan terhadap Tuhan Yang Maha Esa": "Keimanan",
  "Kewargaan": "Kewargaan",
  "Penalaran kritis": "Nalar Kritis",
  "Kreativitas": "Kreativitas",
  "Kolaborasi": "Kolaborasi",
  "Kemandirian": "Kemandirian",
  "Kesehatan": "Kesehatan",
  "Komunikasi": "Komunikasi"
};

function rubricScore(val: string | undefined): number | null {
  if (!val) return null;
  const v = val.trim().toLowerCase();
  if (v === "konsisten" || v === "sb" || v.includes("sangat")) return 4;
  if (v === "mandiri" || v === "bsh" || v.includes("sesuai harapan")) return 3;
  if (v === "dengan bimbingan" || v === "mb" || v.includes("mulai")) return 2;
  if (v === "bb" || v.includes("belum")) return 1;
  return null;
}

function subjectTitle(s: Subject) {
  return (s.reportName || "").trim() || s.name;
}

function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const esc = (v: string | number) => {
    const s = String(v ?? "");
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = "\uFEFF" + [headers.map(esc).join(","), ...rows.map(r => r.map(esc).join(","))].join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function AnalyticsPanel({
  data,
  semester,
  activeClasses,
  activeStudents,
  activeSubjects,
  program,
  classroomId,
  subjectId,
  setProgram,
  setClassroom,
  setSubject,
  className,
  onOpenGrades,
  onOpenHomeroom,
  onOpenObjectives,
  onOpenStudentProgress
}: {
  data: Boot;
  semester: string;
  activeClasses: Classroom[];
  activeStudents: Student[];
  activeSubjects: Subject[];
  programs: ("A" | "B" | "C")[];
  program: string;
  classroomId: string;
  subjectId: string;
  setProgram: (v: string) => void;
  setClassroom: (v: string) => void;
  setSubject: (v: string) => void;
  className: (id: string) => string;
  onOpenGrades: (cid: string, sid: string) => void;
  onOpenHomeroom: (cid: string) => void;
  onOpenObjectives: (subjectId?: string, classroomId?: string) => void;
  onOpenStudentProgress?: (studentId: string, classroomId: string) => void;
}) {
  const canAiAnalyze = Boolean(data.aiPolicy?.enabled && data.aiPolicy?.analyzeLearning);
  const [tab, setTab] = useState<AnalyticsTab>("subjects");
  const [riskFilter, setRiskFilter] = useState<StudentRiskFilter>("all");
  const mainGroup: MainGroupTab = tab === "subjects" || tab === "objectives" ? "academic" : "students";
  const [compareMode, setCompareMode] = useState<CompareMode>("classrooms");
  const [subjectSort, setSubjectSort] = useState<SubjectSort>("avg_desc");
  const [expFilter, setExpFilter] = useState<ExpFilter>("ALL");
  const [tableSearch, setTableSearch] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState("");
  const [report, setReport] = useState<LearningAnalysisReport | null>(null);

  const classSubjects = useCallback((c: Classroom | undefined) => {
    if (!c) return [] as Subject[];
    const mapped = mappedSubjects(activeSubjects, c, data.classMappings?.[c.id]).filter(s => s.semester === semester);
    return mapped.filter(s => (!["tutor", "wali"].includes(data.user.role) || canTeach(data.user, s, c, data.assignments)));
  }, [activeSubjects, semester, data.user, data.assignments, data.classMappings]);

  const eligiblePair = useCallback((c: Classroom | undefined, s: Subject) =>
    !!c && classSubjects(c).some(x => x.id === s.id),
  [classSubjects]);

  const sortedClasses = useMemo(
    () => activeClasses
      .filter(c => activeSubjects.some(s => eligiblePair(c, s)))
      .sort((a, b) => a.program.localeCompare(b.program) || a.name.localeCompare(b.name, "id", { numeric: true })),
    [activeClasses, activeSubjects, eligiblePair]
  );
  const availablePrograms = useMemo(() => [...new Set(sortedClasses.map(c => c.program))], [sortedClasses]);

  const scopedClasses = useMemo(
    () => sortedClasses.filter(c => (!program || c.program === program) && (!classroomId || c.id === classroomId)),
    [classroomId, program, sortedClasses]
  );
  const scopedClassIds = useMemo(() => new Set(scopedClasses.map(c => c.id)), [scopedClasses]);
  const scopedStudents = useMemo(
    () => activeStudents.filter(s => scopedClassIds.has(s.classroomId)).sort((a, b) => a.name.localeCompare(b.name, "id")),
    [activeStudents, scopedClassIds]
  );
  const scopedStudentIds = useMemo(() => new Set(scopedStudents.map(s => s.id)), [scopedStudents]);

  const scopedSubjects = useMemo(
    () => activeSubjects
      .filter(s => scopedClasses.some(c => eligiblePair(c, s)) && (!subjectId || s.id === subjectId))
      .sort((a, b) => a.program.localeCompare(b.program) || (a.order ?? 999) - (b.order ?? 999) || subjectTitle(a).localeCompare(subjectTitle(b), "id")),
    [activeSubjects, scopedClasses, subjectId, eligiblePair]
  );
  const scopedSubjectIds = useMemo(() => new Set(scopedSubjects.map(s => s.id)), [scopedSubjects]);

  useEffect(() => {
    if (program && !sortedClasses.some(c => c.program === program)) {
      setProgram(""); setClassroom(""); setSubject("");
    } else if (classroomId && !sortedClasses.some(c => c.id === classroomId && (!program || c.program === program))) {
      setClassroom(""); setSubject("");
    } else if (subjectId && !scopedSubjectIds.has(subjectId)) {
      setSubject("");
    }
    setReport(null);
    setAiError("");
  }, [program, classroomId, subjectId, sortedClasses, scopedSubjectIds, setProgram, setClassroom, setSubject]);

  // Auto switch compare mode if only 1 classroom is visible
  const effectiveCompareMode: CompareMode = scopedClasses.length <= 1 ? "subjects" : compareMode;

  const studentById = useMemo(() => new Map(scopedStudents.map(s => [s.id, s])), [scopedStudents]);
  const classById = useMemo(() => new Map(scopedClasses.map(c => [c.id, c])), [scopedClasses]);
  const subjectById = useMemo(() => new Map(scopedSubjects.map(s => [s.id, s])), [scopedSubjects]);

  const scopedGrades = useMemo(
    () => data.grades.filter(g => {
      if (g.semester !== semester) return false;
      if (!scopedStudentIds.has(g.studentId) || !scopedSubjectIds.has(g.subjectId)) return false;
      const student = studentById.get(g.studentId);
      const cls = student ? classById.get(student.classroomId) : undefined;
      const subject = subjectById.get(g.subjectId);
      return !!subject && eligiblePair(cls, subject);
    }),
    [data.grades, semester, scopedStudentIds, scopedSubjectIds, studentById, classById, subjectById, eligiblePair]
  );

  const scopedMidtermGrades = useMemo(
    () => (data.midtermGrades || []).filter(g => {
      if (g.semester !== semester) return false;
      if (!scopedStudentIds.has(g.studentId) || !scopedSubjectIds.has(g.subjectId)) return false;
      const student = studentById.get(g.studentId);
      const cls = student ? classById.get(student.classroomId) : undefined;
      const subject = subjectById.get(g.subjectId);
      return !!subject && eligiblePair(cls, subject);
    }),
    [data.midtermGrades, semester, scopedStudentIds, scopedSubjectIds, studentById, classById, subjectById, eligiblePair]
  );

  const scoredGrades = useMemo(() => scopedGrades.filter(g => g.score !== null), [scopedGrades]);
  const scores = useMemo(() => scoredGrades.map(g => g.score as number).sort((a, b) => a - b), [scoredGrades]);

  const avgScore = scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 100) / 100 : null;
  const medianScore = scores.length
    ? (scores.length % 2 === 1 ? scores[Math.floor(scores.length / 2)] : Math.round(((scores[scores.length / 2 - 1] + scores[scores.length / 2]) / 2) * 100) / 100)
    : null;
  const minScore = scores.length ? scores[0] : null;
  const maxScore = scores.length ? scores[scores.length - 1] : null;

  const highCount = scores.filter(s => s >= 85).length;
  const midCount = scores.filter(s => s >= 70 && s < 85).length;
  const lowCount = scores.filter(s => s < 70).length;
  const masteryPct = scores.length ? Math.round(((highCount + midCount) / scores.length) * 100) : 0;

  const expectedSlots = useMemo(() => scopedStudents.reduce((n, s) => {
    const cls = classById.get(s.classroomId);
    return n + scopedSubjects.filter(m => eligiblePair(cls, m)).length;
  }, 0), [classById, scopedStudents, scopedSubjects, eligiblePair]);
  const fillPct = expectedSlots ? Math.min(100, Math.round((scoredGrades.length / expectedSlots) * 100)) : 0;

  // Report status counts on scoped students
  const reportStats = useMemo(() => {
    let published = 0;
    let revision = 0;
    let draft = 0;
    for (const st of scopedStudents) {
      const latest = data.reports
        .filter(r => r.studentId === st.id && r.semester === semester)
        .sort((a, b) => b.revision - a.revision)[0];
      if (!latest) draft++;
      else if (latest.status === "PUBLISHED") published++;
      else revision++;
    }
    const total = scopedStudents.length;
    const publishedPct = total ? Math.round((published / total) * 100) : 0;
    return { published, revision, draft, total, publishedPct };
  }, [data.reports, scopedStudents, semester]);

  // Homeroom attendance & 8 DPL rubric aggregation
  const homeroomStats = useMemo(() => {
    const map = new Map(
      data.homeroom
        .filter(h => h.semester === semester && scopedStudentIds.has(h.studentId))
        .map(h => [h.studentId, h])
    );
    let sick = 0;
    let permitted = 0;
    let absent = 0;
    let rubricStudents = 0;
    const dimSums = new Map<string, { sum: number; count: number }>();
    for (const d of dimensions) dimSums.set(d, { sum: 0, count: 0 });

    for (const st of scopedStudents) {
      const hr = map.get(st.id);
      if (!hr) continue;
      sick += hr.sick || 0;
      permitted += hr.permitted || 0;
      absent += hr.absent || 0;
      const entries = Object.entries(hr.rubric || {});
      let hasRubric = false;
      for (const [k, v] of entries) {
        const sc = rubricScore(v);
        if (sc !== null && dimSums.has(k)) {
          const cur = dimSums.get(k)!;
          cur.sum += sc;
          cur.count += 1;
          hasRubric = true;
        }
      }
      if (hasRubric) rubricStudents++;
    }

    const dplItems = dimensions.map(d => {
      const st = dimSums.get(d) || { sum: 0, count: 0 };
      return {
        label: SHORT_DPL[d] || d,
        shortLabel: SHORT_DPL[d] || d,
        value: st.count ? Math.round((st.sum / st.count) * 100) / 100 : 0,
        count: st.count
      };
    });

    return { map, sick, permitted, absent, rubricStudents, dplItems };
  }, [data.homeroom, scopedStudentIds, scopedStudents, semester]);

  // Per-classroom comparison
  const classSummary = useMemo(() => {
    return scopedClasses.map(cls => {
      const members = scopedStudents.filter(s => s.classroomId === cls.id);
      const mIds = new Set(members.map(s => s.id));
      const vals = scoredGrades.filter(g => mIds.has(g.studentId)).map(g => g.score as number);
      const avg = vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : null;
      const clsSubjCount = scopedSubjects.filter(m => eligiblePair(cls, m)).length;
      const expected = members.length * clsSubjCount;
      const pct = expected ? Math.min(100, Math.round((vals.length / expected) * 100)) : 0;
      return { classroom: cls, members: members.length, avg, pct };
    }).sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1));
  }, [scopedClasses, scopedStudents, scoredGrades, scopedSubjects, eligiblePair]);

  // Per-subject breakdown
  const subjectRowsAll = useMemo(() => {
    return scopedSubjects.map(subj => {
      const eligibleStudents = scopedStudents.filter(st => eligiblePair(classById.get(st.classroomId), subj));
      const eligibleIds = new Set(eligibleStudents.map(s => s.id));
      const grades = scopedGrades.filter(g => g.subjectId === subj.id && eligibleIds.has(g.studentId));
      const vals = grades.filter(g => g.score !== null).map(g => g.score as number);
      const avg = vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100 : null;
      const midVals = scopedMidtermGrades
        .filter(g => g.subjectId === subj.id && eligibleIds.has(g.studentId) && g.score !== null)
        .map(g => g.score as number);
      const midAvg = midVals.length ? Math.round((midVals.reduce((a, b) => a + b, 0) / midVals.length) * 100) / 100 : null;
      const descCount = grades.filter(g => g.score !== null && g.description.trim()).length;
      const tpCount = data.objectives.filter(o => o.subjectId === subj.id).length;
      const fill = eligibleStudents.length ? Math.min(100, Math.round((vals.length / eligibleStudents.length) * 100)) : 0;
      return {
        subject: subj,
        eligibleCount: eligibleStudents.length,
        filledCount: vals.length,
        fill,
        descCount,
        tpCount,
        avg,
        midAvg,
        high: vals.filter(v => v >= 85).length,
        mid: vals.filter(v => v >= 70 && v < 85).length,
        low: vals.filter(v => v < 70).length
      };
    });
  }, [data.objectives, classById, scopedGrades, scopedMidtermGrades, scopedStudents, scopedSubjects, eligiblePair]);

  const subjectRows = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    const filtered = subjectRowsAll.filter(r =>
      !q || `${subjectTitle(r.subject)} ${r.subject.group} Paket ${r.subject.program}`.toLowerCase().includes(q)
    );
    return [...filtered].sort((a, b) => {
      if (subjectSort === "avg_desc") return (b.avg ?? -1) - (a.avg ?? -1) || subjectTitle(a.subject).localeCompare(subjectTitle(b.subject), "id");
      if (subjectSort === "avg_asc") return (a.avg ?? 999) - (b.avg ?? 999) || subjectTitle(a.subject).localeCompare(subjectTitle(b.subject), "id");
      if (subjectSort === "fill_asc") return a.fill - b.fill || subjectTitle(a.subject).localeCompare(subjectTitle(b.subject), "id");
      return subjectTitle(a.subject).localeCompare(subjectTitle(b.subject), "id");
    });
  }, [subjectRowsAll, tableSearch, subjectSort]);

  const hasAnyMidterm = useMemo(() => scopedMidtermGrades.some(g => g.score !== null), [scopedMidtermGrades]);

  // Objective achievement breakdown (T vs R)
  const scopedObjectives = useMemo(() => data.objectives.filter(o => scopedSubjectIds.has(o.subjectId)), [data.objectives, scopedSubjectIds]);
  const objectiveRows = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return scopedObjectives
      .filter(o => expFilter === "ALL" || o.experience === expFilter)
      .map(obj => {
        const achievedCount = scopedGrades.filter(g => g.subjectId === obj.subjectId && g.achievedObjectiveIds?.includes(obj.id)).length;
        const needCount = scopedGrades.filter(g => g.subjectId === obj.subjectId && g.improvementObjectiveIds?.includes(obj.id)).length;
        const subj = subjectById.get(obj.subjectId);
        return {
          objective: obj,
          subjectName: subj ? subjectTitle(subj) : "—",
          achievedCount,
          needCount
        };
      })
      .filter(r => !q || `${r.objective.code} ${r.objective.description} ${r.subjectName}`.toLowerCase().includes(q))
      .sort((a, b) => b.needCount - a.needCount || b.achievedCount - a.achievedCount);
  }, [scopedGrades, scopedObjectives, subjectById, tableSearch, expFilter]);

  const expCounts = useMemo(() => ({
    Memahami: scopedObjectives.filter(o => o.experience === "Memahami").length,
    Mengaplikasi: scopedObjectives.filter(o => o.experience === "Mengaplikasi").length,
    Merefleksi: scopedObjectives.filter(o => o.experience === "Merefleksi").length
  }), [scopedObjectives]);

  // Per-student ranking & at-risk detection
  const studentSummaryAll = useMemo(() => {
    return scopedStudents.map(st => {
      const cls = classById.get(st.classroomId);
      const stSubjects = scopedSubjects.filter(m => eligiblePair(cls, m));
      const stGrades = scopedGrades.filter(g => g.studentId === st.id && g.score !== null);
      const stVals = stGrades.map(g => g.score as number);
      const avg = stVals.length ? Math.round((stVals.reduce((a, b) => a + b, 0) / stVals.length) * 100) / 100 : null;
      const lowSubjects = stGrades
        .filter(g => (g.score ?? 100) < 70)
        .map(g => {
          const s = subjectById.get(g.subjectId);
          return s ? subjectTitle(s) : "Mapel";
        });
      const missingCount = Math.max(0, stSubjects.length - stGrades.length);
      const hr = homeroomStats.map.get(st.id);
      const sick = hr?.sick || 0;
      const permitted = hr?.permitted || 0;
      const absent = hr?.absent || 0;
      const totalAbsence = sick + permitted + absent;
      const latestReport = data.reports
        .filter(r => r.studentId === st.id && r.semester === semester)
        .sort((a, b) => b.revision - a.revision)[0];
      const reasons: string[] = [];
      if (lowSubjects.length) reasons.push(`${lowSubjects.length} mapel <70 (${lowSubjects.slice(0, 2).join(", ")}${lowSubjects.length > 2 ? "…" : ""})`);
      if (absent >= 3 || totalAbsence >= 8) reasons.push(`Absensi tinggi (${sick}S/${permitted}I/${absent}A)`);
      if (missingCount > 0 && stSubjects.length > 0) reasons.push(`${missingCount} nilai kosong`);
      const severity: "high" | "medium" | "none" =
        lowSubjects.length >= 2 || absent >= 5 || (avg !== null && avg < 65)
          ? "high"
          : reasons.length > 0
            ? "medium"
            : "none";
      return {
        student: st,
        avg,
        filledCount: stGrades.length,
        totalSubjects: stSubjects.length,
        lowCount: lowSubjects.length,
        missingCount,
        sick,
        permitted,
        absent,
        totalAbsence,
        reportStatus: (latestReport?.status as string) || "BELUM",
        reasons,
        severity
      };
    });
  }, [classById, data.reports, eligiblePair, homeroomStats.map, scopedGrades, scopedStudents, scopedSubjects, semester, subjectById]);

  const atRiskRows = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return studentSummaryAll
      .filter(r => r.reasons.length > 0)
      .filter(r => !q || `${r.student.name} ${r.student.nisn} ${className(r.student.classroomId)}`.toLowerCase().includes(q))
      .sort((a, b) =>
        (a.severity === "high" ? 0 : 1) - (b.severity === "high" ? 0 : 1)
        || (b.lowCount - a.lowCount)
        || (b.absent - a.absent)
        || a.student.name.localeCompare(b.student.name, "id")
      );
  }, [className, studentSummaryAll, tableSearch]);

  const highRiskCount = useMemo(() => studentSummaryAll.filter(r => r.severity === "high").length, [studentSummaryAll]);

  const studentRankRows = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return [...studentSummaryAll]
      .filter(r => !q || `${r.student.name} ${r.student.nisn} ${className(r.student.classroomId)}`.toLowerCase().includes(q))
      .sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1) || a.student.name.localeCompare(b.student.name, "id"));
  }, [className, studentSummaryAll, tableSearch]);

  async function runAiAnalysis() {
    setAiBusy(true);
    setAiError("");
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "analyze-learning", program, classroomId, subjectId })
      });
      const result = await res.json() as { error?: string; report?: LearningAnalysisReport };
      if (!res.ok) throw new Error(result.error || "Gagal menjalankan analisis AI.");
      if (result.report) setReport(result.report);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Gagal menjalankan analisis AI.");
    } finally {
      setAiBusy(false);
    }
  }

  function exportCurrentTabCsv() {
    const semSlug = semester.replace(/[^a-zA-Z0-9_-]+/g, "_");
    if (tab === "subjects") {
      downloadCsv(
        `analisis-mapel-${semSlug}.csv`,
        ["No", "Mata Pelajaran", "Paket", "Kelompok", "SKK", "Rerata Akhir", "Rerata PTS", ">=85", "70-84", "<70", "Terisi", "Total Siswa", "Progres %", "Jumlah TP"],
        subjectRows.map((r, i) => [
          i + 1, subjectTitle(r.subject), `Paket ${r.subject.program}`, r.subject.group, r.subject.skk,
          r.avg ?? "", r.midAvg ?? "", r.high, r.mid, r.low, r.filledCount, r.eligibleCount, r.fill, r.tpCount
        ])
      );
    } else if (tab === "objectives") {
      downloadCsv(
        `analisis-tp-${semSlug}.csv`,
        ["No", "Kode TP", "Mata Pelajaran", "Tujuan Pembelajaran", "Pengalaman Belajar", "Optimal (T)", "Perlu Penguatan (R)"],
        objectiveRows.map((r, i) => [
          i + 1, r.objective.code, r.subjectName, r.objective.description, r.objective.experience, r.achievedCount, r.needCount
        ])
      );
    } else if (tab === "atRisk") {
      downloadCsv(
        `deteksi-dini-${semSlug}.csv`,
        ["No", "Prioritas", "Nama Warga Belajar", "NISN", "Rombel", "Rerata", "Sakit", "Izin", "Alpha", "Indikator Perhatian"],
        atRiskRows.map((r, i) => [
          i + 1, r.severity === "high" ? "Tinggi" : "Sedang", r.student.name, r.student.nisn || "",
          className(r.student.classroomId), r.avg ?? "", r.sick, r.permitted, r.absent, r.reasons.join("; ")
        ])
      );
    } else {
      downloadCsv(
        `peringkat-siswa-${semSlug}.csv`,
        ["Peringkat", "Nama Warga Belajar", "NISN", "Rombel", "Rerata", "Nilai Terisi", "Total Mapel", "Sakit", "Izin", "Alpha", "Status Rapor"],
        studentRankRows.map((r, i) => [
          i + 1, r.student.name, r.student.nisn || "", className(r.student.classroomId),
          r.avg ?? "", r.filledCount, r.totalSubjects, r.sick, r.permitted, r.absent, r.reportStatus
        ])
      );
    }
  }

  const hasFilters = Boolean(program || classroomId || subjectId);
  const subjectPager = useTablePagination(subjectRows, 15);
  const objectivePager = useTablePagination(objectiveRows, 15);
  const atRiskPager = useTablePagination(atRiskRows, 15);
  const studentPager = useTablePagination(studentRankRows, 15);

  const compareItems = useMemo(() => {
    if (effectiveCompareMode === "classrooms") {
      return classSummary.map(row => ({
        id: row.classroom.id,
        label: row.classroom.name,
        sub: `Paket ${row.classroom.program} (${row.members} warga)`,
        value: row.avg,
        fillPct: row.pct,
        meta: `${row.pct}% terisi`
      }));
    }
    return [...subjectRowsAll]
      .sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1))
      .slice(0, 10)
      .map(row => ({
        id: row.subject.id,
        label: subjectTitle(row.subject),
        sub: `Paket ${row.subject.program}`,
        value: row.avg,
        fillPct: row.fill,
        meta: `${row.filledCount}/${row.eligibleCount} (${row.fill}%)`
      }));
  }, [effectiveCompareMode, classSummary, subjectRowsAll]);

  return (
    <div className="stack">
      {/* Unified Compact Header & Filter Toolbar */}
      <section className="card">
        <div className="users-toolbar">
          <div className="users-toolbar-left">
            <strong style={{ fontSize: 15 }}>Analisis Pembelajaran · {semester}</strong>
            <span className="badge neutral">{scopedStudents.length} warga</span>
            <span className="badge neutral">{scopedClasses.length} rombel</span>
            <span className="badge neutral">{scopedSubjects.length} mapel</span>
          </div>
          <div className="users-toolbar-right">
            {hasFilters && (
              <button type="button" className="button tiny secondary" onClick={() => { setProgram(""); setClassroom(""); setSubject(""); }}>
                <RotateCcw size={13} />Reset
              </button>
            )}
            <button type="button" className="button tiny secondary" onClick={exportCurrentTabCsv} title="Unduh data tabel aktif dalam format CSV Excel">
              <Download size={13} />CSV
            </button>
            {canAiAnalyze ? (
              <button type="button" className="button tiny primary" disabled={aiBusy} onClick={() => void runAiAnalysis()}>
                {aiBusy ? <LoaderCircle size={13} className="spin" /> : <Sparkles size={13} />}
                {aiBusy ? "Menganalisis…" : "Analisis AI"}
              </button>
            ) : (
              <span className="badge neutral">AI nonaktif</span>
            )}
          </div>
        </div>

        <div style={{ padding: "10px 14px", background: "var(--surface-alt)", display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))" }}>
          <select aria-label="Filter Jenjang Paket" value={program} onChange={e => { setProgram(e.target.value); setClassroom(""); setSubject(""); }}>
            <option value="">Semua Paket ({availablePrograms.length})</option>
            {availablePrograms.map(p => <option key={p} value={p}>Paket {p}</option>)}
          </select>
          <select aria-label="Filter Rombel" value={classroomId} onChange={e => { setClassroom(e.target.value); setSubject(""); }}>
            <option value="">{data.user.role === "tutor" ? "Semua Kelas Diampu" : "Semua Rombel"} ({sortedClasses.filter(c => !program || c.program === program).length})</option>
            {sortedClasses.filter(c => !program || c.program === program).map(c => (
              <option key={c.id} value={c.id}>{c.name} · Paket {c.program}</option>
            ))}
          </select>
          <select aria-label="Filter Mata Pelajaran" value={subjectId} onChange={e => setSubject(e.target.value)}>
            <option value="">Semua Mata Pelajaran</option>
            {activeSubjects
              .filter(s => scopedClasses.some(c => eligiblePair(c, s)))
              .sort((a, b) => a.program.localeCompare(b.program) || subjectTitle(a).localeCompare(subjectTitle(b), "id"))
              .map(s => (
                <option key={s.id} value={s.id}>{subjectTitle(s)} · Paket {s.program}</option>
              ))}
          </select>
        </div>
        {aiError && <div className="field-note" style={{ margin: "10px 14px 12px", color: "#b91c1c" }}>{aiError}</div>}
      </section>

      {/* 6 Compact Color-Accented KPI Cards */}
      <section className="an-kpi-grid">
        <article className="an-kpi-card tone-blue">
          <div className="an-kpi-head"><span>Rerata Nilai</span><TrendingUp size={15} color="var(--blue)" /></div>
          <div className="an-kpi-val">{avgScore !== null ? scoreDisplay(avgScore) : "—"}</div>
          <div className="an-kpi-sub">{medianScore !== null ? `Median ${scoreDisplay(medianScore)} · ${scoreDisplay(minScore)}–${scoreDisplay(maxScore)}` : "Belum ada nilai"}</div>
        </article>
        <article className="an-kpi-card tone-green">
          <div className="an-kpi-head"><span>Ketuntasan ≥ 70</span><CheckCircle2 size={15} color="#16a34a" /></div>
          <div className="an-kpi-val">{masteryPct}%</div>
          <div className="an-kpi-sub">{highCount} ≥85 · {midCount} baik · {lowCount} &lt;70</div>
        </article>
        <article className="an-kpi-card tone-purple">
          <div className="an-kpi-head"><span>Keterisian Nilai</span><ClipboardCheck size={15} color="var(--purple)" /></div>
          <div className="an-kpi-val">{fillPct}%</div>
          <div className="an-kpi-sub">{scoredGrades.length}/{expectedSlots} entri terisi</div>
        </article>
        <article className="an-kpi-card tone-indigo">
          <div className="an-kpi-head"><span>Rapor Terbit</span><FileCheck2 size={15} color="var(--primary)" /></div>
          <div className="an-kpi-val">{reportStats.publishedPct}%</div>
          <div className="an-kpi-sub">{reportStats.published}/{reportStats.total} warga terbit</div>
        </article>
        <article className="an-kpi-card tone-teal">
          <div className="an-kpi-head"><span>Absensi (Alpa)</span><CalendarClock size={15} color="#0284c7" /></div>
          <div className="an-kpi-val">{homeroomStats.absent} hr</div>
          <div className="an-kpi-sub">{homeroomStats.sick}S · {homeroomStats.permitted}I · {homeroomStats.rubricStudents} DPL</div>
        </article>
        <article
          className="an-kpi-card tone-amber is-clickable"
          onClick={() => setTab("atRisk")}
          title="Klik untuk melihat daftar warga belajar perlu pendampingan"
        >
          <div className="an-kpi-head"><span>Deteksi Dini</span><AlertTriangle size={15} color="#d97706" /></div>
          <div className="an-kpi-val" style={{ color: atRiskRows.length ? "#d97706" : undefined }}>{atRiskRows.length}</div>
          <div className="an-kpi-sub">{highRiskCount} prioritas tinggi · Klik detail</div>
        </article>
      </section>

      {/* Smart Automated Insights & Quick Actions */}
      {scoredGrades.length > 0 && (() => {
        const rankedSubjs = [...subjectRows].filter(r => r.avg !== null).sort((a, b) => (b.avg ?? 0) - (a.avg ?? 0));
        const topSubj = rankedSubjs[0];
        const lowSubj = rankedSubjs.length > 1 ? rankedSubjs[rankedSubjs.length - 1] : null;
        const recommendation = highRiskCount > 0
          ? `Prioritaskan pendampingan ${highRiskCount} warga belajar risiko tinggi dan evaluasi metode belajar pada ${lowSubj ? subjectTitle(lowSubj.subject) : "mapel nilai terendah"}.`
          : lowCount > 0
            ? `Fokuskan penguatan/remedial pada ${lowCount} capaian di bawah 70 untuk mengangkat ketuntasan ke 100%.`
            : fillPct < 100
              ? `Lengkapi sisa ${expectedSlots - scoredGrades.length} slot nilai agar analisis dan penerbitan rapor tuntas.`
              : `Seluruh capaian sangat baik (${masteryPct}% tuntas). Pertahankan konsistensi dan lanjutkan pengayaan.`;
        return (
          <section className="card" style={{ padding: "12px 14px", display: "grid", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <Sparkles size={15} color="var(--primary)" />
                <strong style={{ fontSize: 13 }}>Analisis Cerdas &amp; Rekomendasi</strong>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", fontSize: 11.5 }}>
                {topSubj && (
                  <span className="badge green">Terkuat: {subjectTitle(topSubj.subject)} ({scoreDisplay(topSubj.avg)})</span>
                )}
                {lowSubj && (
                  <span className="badge amber">Perlu Penguatan: {subjectTitle(lowSubj.subject)} ({scoreDisplay(lowSubj.avg)})</span>
                )}
                <span className="badge blue">Rentang {scoreDisplay(minScore)}–{scoreDisplay(maxScore)}</span>
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, padding: "8px 12px", borderRadius: 10, background: "var(--surface-alt)", fontSize: 12.5 }}>
              <span>{recommendation}</span>
              <div className="button-group">
                {lowSubj && (classroomId || scopedClasses[0]?.id) && (
                  <button type="button" className="button tiny secondary" onClick={() => onOpenGrades(classroomId || scopedClasses[0].id, lowSubj.subject.id)}>
                    Buka {subjectTitle(lowSubj.subject).slice(0, 14)} <ArrowRight size={12} />
                  </button>
                )}
                {atRiskRows.length > 0 && (
                  <button type="button" className="button tiny primary" onClick={() => { setTab("atRisk"); setRiskFilter("risk"); }}>
                    Tinjau {atRiskRows.length} Risiko
                  </button>
                )}
              </div>
            </div>
          </section>
        );
      })()}

      {/* System-Wide AI Core Executive Decision Brief */}
      {["admin", "kepala", "operator", "wali", "tutor"].includes(data.user.role) && (
        <AiExecutiveBriefCard
          semester={semester}
          program={program}
          onNavigate={view => {
            if (view === "homeroom" && classroomId) onOpenHomeroom(classroomId);
            else if (view === "grades" && classroomId && subjectId) onOpenGrades(classroomId, subjectId);
            else window.location.href = `/?view=${view}`;
          }}
        />
      )}

      {/* AI Analysis Result */}
      {report && (
        <section className="card ai-report-card">
          <div className="card-heading">
            <div>
              <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}><Sparkles size={17} />Ringkasan Analisis AI</h2>
              <p>{report.scopeLabel} · {report.provider === "local" ? "Mesin Cerdas Lokal" : report.provider.toUpperCase()} · {new Date(report.generatedAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}</p>
            </div>
            <span className="badge green">Berbasis data nyata</span>
          </div>
          <div className="form-panel stack" style={{ gap: 12 }}>
            <p style={{ margin: 0, fontSize: "13.5px", lineHeight: 1.55 }}>{report.summary}</p>
            <div className="ai-analysis-grid">
              <div className="ai-box good">
                <h4>Kekuatan Pembelajaran</h4>
                <ul>{report.strengths.map((item, i) => <li key={i}>{item}</li>)}</ul>
              </div>
              <div className="ai-box warn">
                <h4>Prioritas Perbaikan</h4>
                <ul>{report.priorities.map((item, i) => <li key={i}>{item}</li>)}</ul>
              </div>
              <div className="ai-box info">
                <h4>Rekomendasi Tindak Lanjut</h4>
                <ul>{report.recommendations.map((item, i) => <li key={i}>{item}</li>)}</ul>
              </div>
            </div>
            {!!report.actions?.length && (
              <div className="stack" style={{ gap: 6 }}>
                <h4 style={{ margin: 0, fontSize: 12.5 }}>Langkah langsung menyelesaikan penilaian</h4>
                {report.actions.map((action, i) => (
                  <div key={`${action.kind}-${action.classroomId || ""}-${action.subjectId || ""}-${i}`} className="list-row" style={{ alignItems: "center", gap: 10 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <strong style={{ display: "block", fontSize: 13 }}>{action.label}</strong>
                      <small className="muted">{action.reason}</small>
                    </div>
                    <button
                      type="button"
                      className="button tiny secondary"
                      onClick={() => {
                        if (action.kind === "grade") onOpenGrades(action.classroomId || "", action.subjectId || "");
                        else if (action.kind === "homeroom") onOpenHomeroom(action.classroomId || "");
                        else if (action.kind === "objective") onOpenObjectives(action.subjectId, action.classroomId || classroomId);
                      }}
                    >
                      Selesaikan <ArrowRight size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* 2-Column Interactive Analytics Charts */}
      <div className="an-charts-grid">
        <section className="card">
          <div className="card-heading">
            <div>
              <h2>Sebaran &amp; Statistik Nilai</h2>
              <p>Histogram 6 rentang capaian, simpangan baku, kuartil{hasAnyMidterm ? ", & perbandingan PTS" : ""}</p>
            </div>
            <span className="round-icon"><BarChart3 size={17} /></span>
          </div>
          <AnalyticsDistributionChart
            scores={scopedGrades.map(g => g.score)}
            midtermScores={hasAnyMidterm ? scopedMidtermGrades.map(g => g.score) : undefined}
          />
        </section>

        <section className="card">
          <div className="card-heading">
            <div>
              <h2>{effectiveCompareMode === "classrooms" ? "Perbandingan per Rombel" : "Perbandingan per Mapel (Top 10)"}</h2>
              <p>Rerata nilai terhadap ambang batas 70 · Klik baris untuk menyaring</p>
            </div>
            {scopedClasses.length > 1 && (
              <div className="button-group">
                <button
                  type="button"
                  className={`button tiny ${effectiveCompareMode === "classrooms" ? "primary" : "secondary"}`}
                  onClick={() => setCompareMode("classrooms")}
                >
                  Rombel
                </button>
                <button
                  type="button"
                  className={`button tiny ${effectiveCompareMode === "subjects" ? "primary" : "secondary"}`}
                  onClick={() => setCompareMode("subjects")}
                >
                  Mapel
                </button>
              </div>
            )}
          </div>
          <HorizontalCompareChart
            items={compareItems}
            threshold={70}
            onSelect={id => {
              if (effectiveCompareMode === "classrooms") setClassroom(id);
              else setSubject(id);
            }}
            emptyText="Belum ada nilai pada cakupan ini."
          />
        </section>
      </div>

      {/* Holistic Profile: 8 DPL Radar + Pembelajaran Mendalam + Kehadiran + Status Rapor */}
      <section className="card">
        <div className="card-heading">
          <div>
            <h2>Profil Holistik: 8 DPL, Pembelajaran Mendalam &amp; Kehadiran</h2>
            <p>Ringkasan rubrik kokurikuler 8 Dimensi Profil Lulusan, proporsi TP, absensi, dan status penerbitan rapor</p>
          </div>
          <span className="round-icon"><Award size={17} /></span>
        </div>
        <div className="an-holistic-grid">
          <div>
            <div className="an-section-label">
              <span>Radar 8 Dimensi Profil Lulusan (Skala 1–4)</span>
              <span className="muted" style={{ fontWeight: 500 }}>{homeroomStats.rubricStudents}/{scopedStudents.length} warga dinilai</span>
            </div>
            <DimensionRadarChart items={homeroomStats.dplItems} />
          </div>
          <div className="stack" style={{ gap: 14 }}>
            <div>
              <div className="an-section-label">
                <span>Pengalaman Belajar TP (Pembelajaran Mendalam)</span>
                <span className="muted" style={{ fontWeight: 500 }}>{scopedObjectives.length} TP</span>
              </div>
              <StackedRatioBar
                segments={[
                  { label: "Memahami", value: expCounts.Memahami, color: "#3b82f6" },
                  { label: "Mengaplikasi", value: expCounts.Mengaplikasi, color: "#14b8a6" },
                  { label: "Merefleksi", value: expCounts.Merefleksi, color: "#8b5cf6" }
                ]}
              />
            </div>
            <div>
              <div className="an-section-label">
                <span>Proporsi Ketidakhadiran Warga Belajar</span>
                <span className="muted" style={{ fontWeight: 500 }}>{homeroomStats.sick + homeroomStats.permitted + homeroomStats.absent} total hari</span>
              </div>
              <StackedRatioBar
                segments={[
                  { label: "Sakit", value: homeroomStats.sick, color: "#3b82f6" },
                  { label: "Izin", value: homeroomStats.permitted, color: "#f59e0b" },
                  { label: "Alpha", value: homeroomStats.absent, color: "#ef4444" }
                ]}
              />
            </div>
            <div>
              <div className="an-section-label">
                <span>Status Penerbitan Rapor Semester Ini</span>
                <span className="muted" style={{ fontWeight: 500 }}>{reportStats.publishedPct}% terbit</span>
              </div>
              <StackedRatioBar
                segments={[
                  { label: "Terbit", value: reportStats.published, color: "#16a34a" },
                  { label: "Revisi/Proses", value: reportStats.revision, color: "#8b5cf6" },
                  { label: "Belum Terbit", value: reportStats.draft, color: "#94a3b8" }
                ]}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Unified 2-Tab Analytics Table (Akademik: Mapel & TP | Siswa & Deteksi Dini) */}
      <section className="card">
        <div className="users-toolbar">
          <div className="users-toolbar-left" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <div className="subtab-bar" style={{ border: 0, padding: 0, background: "transparent" }}>
              <button type="button" className={`subtab-btn ${mainGroup === "academic" ? "active" : ""}`} onClick={() => { setTab("subjects"); setTableSearch(""); }}>
                Akademik ({subjectRows.length + objectiveRows.length})
              </button>
              <button type="button" className={`subtab-btn ${mainGroup === "students" ? "active" : ""}`} onClick={() => { setTab(riskFilter === "all" ? "students" : "atRisk"); setTableSearch(""); }}>
                Warga Belajar ({studentRankRows.length})
              </button>
            </div>
            {mainGroup === "academic" ? (
              <div className="adm-seg" role="tablist" aria-label="Tampilan akademik">
                <button type="button" role="tab" aria-selected={tab === "subjects"} className={tab === "subjects" ? "is-active" : ""} onClick={() => { setTab("subjects"); setTableSearch(""); }}>
                  Mapel ({subjectRows.length})
                </button>
                <button type="button" role="tab" aria-selected={tab === "objectives"} className={tab === "objectives" ? "is-active" : ""} onClick={() => { setTab("objectives"); setTableSearch(""); }}>
                  TP ({objectiveRows.length})
                </button>
              </div>
            ) : (
              <div className="adm-seg" role="tablist" aria-label="Filter risiko siswa">
                <button type="button" role="tab" aria-selected={tab === "students"} className={tab === "students" ? "is-active" : ""} onClick={() => { setRiskFilter("all"); setTab("students"); setTableSearch(""); }}>
                  Semua ({studentRankRows.length})
                </button>
                <button type="button" role="tab" aria-selected={tab === "atRisk"} className={tab === "atRisk" ? "is-active" : ""} onClick={() => { setRiskFilter("risk"); setTab("atRisk"); setTableSearch(""); }}>
                  Deteksi Dini ({atRiskRows.length})
                </button>
              </div>
            )}
          </div>
          <div className="users-toolbar-right">
            {tab === "subjects" && (
              <select aria-label="Urutkan mapel" value={subjectSort} onChange={e => setSubjectSort(e.target.value as SubjectSort)}>
                <option value="avg_desc">Rerata Tertinggi</option>
                <option value="avg_asc">Rerata Terendah</option>
                <option value="fill_asc">Progres Terendah</option>
                <option value="name_asc">Nama A–Z</option>
              </select>
            )}
            {tab === "objectives" && (
              <select aria-label="Filter pengalaman belajar" value={expFilter} onChange={e => setExpFilter(e.target.value as ExpFilter)}>
                <option value="ALL">Semua Pengalaman</option>
                <option value="Memahami">Memahami ({expCounts.Memahami})</option>
                <option value="Mengaplikasi">Mengaplikasi ({expCounts.Mengaplikasi})</option>
                <option value="Merefleksi">Merefleksi ({expCounts.Merefleksi})</option>
              </select>
            )}
            <div className="search-field" style={{ maxWidth: 240, minWidth: 165 }}>
              <Search size={14} />
              <input
                aria-label="Cari dalam tabel analisis"
                value={tableSearch}
                onChange={e => setTableSearch(e.target.value)}
                placeholder={tab === "subjects" ? "Cari mapel…" : tab === "objectives" ? "Cari kode/TP…" : "Cari warga belajar…"}
              />
            </div>
          </div>
        </div>

        {tab === "subjects" && (
          <div className="table-scroll">
            <table className="responsive-table ta-table users-compact-table">
              <thead>
                <tr>
                  <th style={{ width: 42 }}>No</th>
                  <th>
                    <button type="button" className="an-sort-btn" onClick={() => setSubjectSort(s => s === "name_asc" ? "avg_desc" : "name_asc")}>
                      Mata Pelajaran <ArrowUpDown size={12} />
                    </button>
                  </th>
                  <th style={{ textAlign: "center", width: 82 }}>
                    <button type="button" className="an-sort-btn" onClick={() => setSubjectSort(s => s === "avg_desc" ? "avg_asc" : "avg_desc")}>
                      Rerata <ArrowUpDown size={12} />
                    </button>
                  </th>
                  {hasAnyMidterm && <th style={{ textAlign: "center", width: 72 }}>PTS</th>}
                  <th style={{ textAlign: "center", width: 170 }}>Sebaran (≥85 / 70–84 / &lt;70)</th>
                  <th style={{ width: 130 }}>Progres Nilai</th>
                  <th style={{ textAlign: "center", width: 54 }}>TP</th>
                  <th style={{ width: 76 }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {subjectPager.paged.map((row, idx) => {
                  const totalRated = row.high + row.mid + row.low;
                  return (
                    <tr key={row.subject.id}>
                      <td data-label="No" className="ta-no-cell">{subjectPager.startIdx + idx + 1}</td>
                      <td data-label="Mapel">
                        <strong className="uc-name">{subjectTitle(row.subject)}</strong>
                        <small className="cell-sub">Paket {row.subject.program} · {row.subject.group} · {row.subject.skk} SKK</small>
                      </td>
                      <td data-label="Rerata" style={{ textAlign: "center" }}>
                        <span className={`score-value ${row.avg !== null && row.avg < 70 ? "score-low" : ""}`}>
                          {row.avg !== null ? scoreDisplay(row.avg) : "—"}
                        </span>
                      </td>
                      {hasAnyMidterm && (
                        <td data-label="PTS" style={{ textAlign: "center" }}>
                          <span className="muted">{row.midAvg !== null ? scoreDisplay(row.midAvg) : "—"}</span>
                        </td>
                      )}
                      <td data-label="Sebaran" style={{ textAlign: "center" }}>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                          <span className="an-mini-bar" title={`≥85: ${row.high}, 70-84: ${row.mid}, <70: ${row.low}`}>
                            {totalRated > 0 && (
                              <>
                                <span style={{ width: `${(row.high / totalRated) * 100}%`, background: "#16a34a" }} />
                                <span style={{ width: `${(row.mid / totalRated) * 100}%`, background: "#3b82f6" }} />
                                <span style={{ width: `${(row.low / totalRated) * 100}%`, background: "#f59e0b" }} />
                              </>
                            )}
                          </span>
                          <small className="muted">{row.high}/{row.mid}/{row.low}</small>
                        </div>
                      </td>
                      <td data-label="Progres">
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, marginBottom: 3 }}>
                          <span>{row.filledCount}/{row.eligibleCount}</span>
                          <span className="muted">{row.fill}%</span>
                        </div>
                        <div className="progress-track"><span style={{ width: `${row.fill}%` }} /></div>
                      </td>
                      <td data-label="TP" style={{ textAlign: "center" }}>{row.tpCount}</td>
                      <td data-label="Aksi">
                        {["tutor", "wali"].includes(data.user.role) ? (
                          <button
                            type="button"
                            className="text-button"
                            onClick={() => onOpenGrades(classroomId || scopedClasses.find(c => canTeach(data.user, row.subject, c, data.assignments))?.id || "", row.subject.id)}
                          >
                            Nilai <ArrowRight size={13} />
                          </button>
                        ) : (
                          <button type="button" className="text-button" onClick={() => setSubject(row.subject.id)}>
                            Saring
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!subjectRows.length && <p className="muted padded">Belum ada mata pelajaran pada cakupan ini.</p>}
            <TablePaginationBar total={subjectPager.total} page={subjectPager.page} pageSize={subjectPager.pageSize} onPageChange={subjectPager.setPage} onPageSizeChange={subjectPager.setPageSize} label="mata pelajaran" />
          </div>
        )}

        {tab === "objectives" && (
          <div className="table-scroll">
            <table className="responsive-table ta-table users-compact-table">
              <thead>
                <tr>
                  <th style={{ width: 42 }}>No</th>
                  <th style={{ width: 170 }}>Kode &amp; Mapel</th>
                  <th>Tujuan Pembelajaran</th>
                  <th style={{ width: 115 }}>Pengalaman</th>
                  <th style={{ textAlign: "center", width: 150 }}>Rasio T vs R</th>
                </tr>
              </thead>
              <tbody>
                {objectivePager.paged.map((row, idx) => {
                  const tot = row.achievedCount + row.needCount;
                  return (
                    <tr key={row.objective.id}>
                      <td data-label="No" className="ta-no-cell">{objectivePager.startIdx + idx + 1}</td>
                      <td data-label="Kode">
                        <code>{row.objective.code}</code>
                        <small className="cell-sub" style={{ display: "block", marginTop: 2 }}>{row.subjectName}</small>
                      </td>
                      <td data-label="TP" className="description-cell">{row.objective.description}</td>
                      <td data-label="Pengalaman">
                        <span className={`badge ${row.objective.experience === "Memahami" ? "blue" : row.objective.experience === "Mengaplikasi" ? "green" : "purple"}`}>
                          {row.objective.experience}
                        </span>
                      </td>
                      <td data-label="Rasio T/R" style={{ textAlign: "center" }}>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                          <span className="badge green">{row.achievedCount}T</span>
                          <span className="an-mini-bar" style={{ width: 48 }}>
                            {tot > 0 && (
                              <>
                                <span style={{ width: `${(row.achievedCount / tot) * 100}%`, background: "#16a34a" }} />
                                <span style={{ width: `${(row.needCount / tot) * 100}%`, background: "#f59e0b" }} />
                              </>
                            )}
                          </span>
                          <span className={`badge ${row.needCount > 0 ? "amber" : "neutral"}`}>{row.needCount}R</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!objectiveRows.length && (
              <div className="empty">
                <div className="empty-icon"><BookMarked size={24} strokeWidth={1.5} /></div>
                <h3>Belum ada Tujuan Pembelajaran</h3>
                <p>Tambahkan atau generate TP di menu Tujuan Pembelajaran untuk melihat analisis ketercapaian per TP.</p>
              </div>
            )}
            <TablePaginationBar total={objectivePager.total} page={objectivePager.page} pageSize={objectivePager.pageSize} onPageChange={objectivePager.setPage} onPageSizeChange={objectivePager.setPageSize} label="tujuan pembelajaran" />
          </div>
        )}

        {tab === "atRisk" && (
          <div className="table-scroll">
            <table className="responsive-table ta-table users-compact-table">
              <thead>
                <tr>
                  <th style={{ width: 42 }}>No</th>
                  <th style={{ width: 92 }}>Prioritas</th>
                  <th>Warga Belajar</th>
                  <th style={{ width: 120 }}>Rombel</th>
                  <th style={{ textAlign: "center", width: 82 }}>Rerata</th>
                  <th>Indikator Perhatian</th>
                  <th style={{ width: 86 }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {atRiskPager.paged.map((row, idx) => (
                  <tr key={row.student.id}>
                    <td data-label="No" className="ta-no-cell">{atRiskPager.startIdx + idx + 1}</td>
                    <td data-label="Prioritas">
                      <span className={`badge ${row.severity === "high" ? "amber" : "blue"}`}>
                        {row.severity === "high" ? "Tinggi" : "Sedang"}
                      </span>
                    </td>
                    <td data-label="Warga belajar">
                      <strong className="uc-name">{row.student.name}</strong>
                      <small className="cell-sub">{row.student.nisn || "NISN kosong"}</small>
                    </td>
                    <td data-label="Rombel">{className(row.student.classroomId)}</td>
                    <td data-label="Rerata" style={{ textAlign: "center" }}>
                      <span className={`score-value ${row.avg !== null && row.avg < 70 ? "score-low" : ""}`}>
                        {row.avg !== null ? scoreDisplay(row.avg) : "—"}
                      </span>
                    </td>
                    <td data-label="Indikator" className="description-cell">{row.reasons.join(" · ")}</td>
                    <td data-label="Aksi">
                      {onOpenStudentProgress ? (
                        <button type="button" className="text-button" onClick={() => onOpenStudentProgress(row.student.id, row.student.classroomId)}>
                          Detail <ArrowRight size={13} />
                        </button>
                      ) : (
                        <button type="button" className="text-button" onClick={() => onOpenHomeroom(row.student.classroomId)}>
                          Wali <ArrowRight size={13} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!atRiskRows.length && (
              <div className="empty">
                <div className="empty-icon"><Users size={24} strokeWidth={1.5} /></div>
                <h3>Tidak ada warga belajar berisiko</h3>
                <p>Seluruh warga belajar pada cakupan ini berada pada capaian baik dan kehadiran terjaga.</p>
              </div>
            )}
            <TablePaginationBar total={atRiskPager.total} page={atRiskPager.page} pageSize={atRiskPager.pageSize} onPageChange={atRiskPager.setPage} onPageSizeChange={atRiskPager.setPageSize} label="warga belajar" />
          </div>
        )}

        {tab === "students" && (() => {
          const riskByStudent = new Map(atRiskRows.map(r => [r.student.id, r]));
          const allMidterm = data.midtermGrades || [];
          return (
          <div className="table-scroll">
            <table className="responsive-table ta-table users-compact-table">
              <thead>
                <tr>
                  <th style={{ width: 42 }}>Rank</th>
                  <th>Warga Belajar</th>
                  <th style={{ width: 100 }}>Rombel</th>
                  <th style={{ textAlign: "center", width: 74 }}>PTS</th>
                  <th style={{ textAlign: "center", width: 78 }}>Semester</th>
                  <th style={{ textAlign: "center", width: 82 }}>Δ Tren</th>
                  <th style={{ minWidth: 145 }}>Kuat / Perlu Bantuan</th>
                  <th style={{ textAlign: "center", width: 78 }}>S/I/A</th>
                  <th style={{ textAlign: "center", width: 88 }}>Status</th>
                  <th style={{ width: 76 }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {studentPager.paged.map((row, idx) => {
                  const stClass = sortedClasses.find(c => c.id === row.student.classroomId);
                  const stSubjs = stClass ? classSubjects(stClass) : [];
                  const stSubjIds = new Set(stSubjs.map(s => s.id));
                  const ptsScores = allMidterm
                    .filter(m => m.studentId === row.student.id && m.semester === semester && stSubjIds.has(m.subjectId) && m.score !== null)
                    .map(m => m.score as number);
                  const ptsAvg = ptsScores.length ? ptsScores.reduce((a, b) => a + b, 0) / ptsScores.length : null;
                  const delta = ptsAvg !== null && row.avg !== null ? row.avg - ptsAvg : null;

                  const semEntries = data.grades
                    .filter(g => g.studentId === row.student.id && g.semester === semester && stSubjIds.has(g.subjectId) && g.score !== null)
                    .map(g => ({ name: subjectTitle(stSubjs.find(s => s.id === g.subjectId)!), score: g.score as number }))
                    .filter(e => Boolean(e.name))
                    .sort((a, b) => b.score - a.score);
                  const bestSubj = semEntries[0];
                  const weakSubj = semEntries.length > 1 ? semEntries[semEntries.length - 1] : null;
                  const risk = riskByStudent.get(row.student.id);

                  return (
                    <tr key={row.student.id}>
                      <td data-label="Rank" className="ta-no-cell">{studentPager.startIdx + idx + 1}</td>
                      <td data-label="Warga belajar">
                        <strong className="uc-name">{row.student.name}</strong>
                        <small className="cell-sub">{row.student.nisn || "NISN —"} · {row.filledCount}/{row.totalSubjects} mapel</small>
                      </td>
                      <td data-label="Rombel">{className(row.student.classroomId)}</td>
                      <td data-label="PTS" style={{ textAlign: "center" }}>
                        {ptsAvg !== null ? <span style={{ fontWeight: 700 }}>{ptsAvg.toFixed(1)}</span> : <span className="muted">—</span>}
                      </td>
                      <td data-label="Semester" style={{ textAlign: "center" }}>
                        {row.avg !== null ? (
                          <span className={`badge ${row.avg >= 85 ? "green" : row.avg >= 70 ? "blue" : "amber"}`}>
                            {scoreDisplay(row.avg)}
                          </span>
                        ) : "—"}
                      </td>
                      <td data-label="Δ Tren" style={{ textAlign: "center" }}>
                        {delta !== null ? (
                          <span
                            className={`badge ${delta > 0.5 ? "green" : delta < -0.5 ? "red" : "neutral"}`}
                            style={delta < -0.5 ? { background: "#fef2f2", color: "#dc2626", borderColor: "#fecaca" } : undefined}
                          >
                            {delta > 0 ? `+${delta.toFixed(1)} ↑` : delta < 0 ? `${delta.toFixed(1)} ↓` : "0.0 →"}
                          </span>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td data-label="Kuat / Perlu Bantuan">
                        <div style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: 11.5 }}>
                          {bestSubj && <span style={{ color: "#15803d" }}>▲ {bestSubj.name.slice(0, 14)} ({bestSubj.score})</span>}
                          {weakSubj && <span style={{ color: weakSubj.score < 70 ? "#dc2626" : "#b45309" }}>▼ {weakSubj.name.slice(0, 14)} ({weakSubj.score})</span>}
                          {!bestSubj && <span className="muted">—</span>}
                        </div>
                      </td>
                      <td data-label="S/I/A" style={{ textAlign: "center", fontSize: 12 }}>{row.sick}/{row.permitted}/{row.absent}</td>
                      <td data-label="Status" style={{ textAlign: "center" }}>
                        {risk ? (
                          <span className={`badge ${risk.severity === "high" ? "red" : "amber"}`} title={risk.reasons.join(" · ")}>
                            {risk.severity === "high" ? "Risiko" : "Pantau"}
                          </span>
                        ) : (
                          <span className={`badge ${row.reportStatus === "PUBLISHED" ? "green" : "blue"}`}>
                            {row.reportStatus === "PUBLISHED" ? "Terbit" : "Aman"}
                          </span>
                        )}
                      </td>
                      <td data-label="Aksi">
                        {onOpenStudentProgress && (
                          <button type="button" className="text-button" onClick={() => onOpenStudentProgress(row.student.id, row.student.classroomId)}>
                            Grafik <ArrowRight size={13} />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!studentRankRows.length && <p className="muted padded">Belum ada warga belajar pada cakupan ini.</p>}
            <TablePaginationBar total={studentPager.total} page={studentPager.page} pageSize={studentPager.pageSize} onPageChange={studentPager.setPage} onPageSizeChange={studentPager.setPageSize} label="warga belajar" />
          </div>
          );
        })()}
      </section>
    </div>
  );
}
