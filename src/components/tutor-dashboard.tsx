"use client";
import { Fragment, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  GraduationCap,
  LoaderCircle,
  Printer,
  Search,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X
} from "lucide-react";
import type { Boot, Classroom, PromotionAnalysisReport, Student, Subject } from "@/lib/types";
import { canTeach, isFinalLevel, mappedSubjects, matchesObjectivePhase, recommendPromotion, scoreDisplay } from "@/lib/domain";
import { compareSubjectOrder } from "@/lib/referensi";
import { ScoreDistributionChart } from "./charts";
import { TablePaginationBar, useTablePagination } from "./table-pagination";

export type HomeroomStartTab = "attendance" | "extracurricular" | "cocurricular" | "notes";
type TutorDashTab = "teaching" | "wali" | "distribution";
type WaliStudentFilter = "all" | "support" | "declining" | "unpublished";

function avgOf(nums: number[]): number | null {
  if (!nums.length) return null;
  return Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 100) / 100;
}

export function TutorDashboard({
  data,
  semester,
  activeClasses,
  activeStudents,
  activeSubjects,
  activeReports,
  waliClasses,
  onOpenObjectives,
  onOpenTeaching,
  onOpenGrades,
  onOpenAnalytics,
  onOpenHomeroom,
  onOpenReports,
  onOpenPrint
}: {
  data: Boot;
  semester: string;
  activeClasses: Classroom[];
  activeStudents: Student[];
  activeSubjects: Subject[];
  activeReports: Boot["reports"];
  waliClasses: Classroom[];
  onOpenObjectives: (classroomId: string, subjectId: string) => void;
  onOpenTeaching: (classroomId: string, subjectId: string) => void;
  onOpenGrades: (classroomId: string, subjectId: string) => void;
  onOpenAnalytics: () => void;
  onOpenHomeroom: (classroomId: string, tab: HomeroomStartTab) => void;
  onOpenReports: (classroomId: string) => void;
  onOpenPrint: (classroomId: string, mode: "report" | "midterm" | "supplement" | "leger" | "documents") => void;
}) {
  const [selectedWaliClassId, setSelectedWaliClassId] = useState(waliClasses[0]?.id || "");
  const [slotSearch, setSlotSearch] = useState("");
  const [waliSearch, setWaliSearch] = useState("");
  const [waliFilter, setWaliFilter] = useState<WaliStudentFilter>("all");
  const [expandedStudentId, setExpandedStudentId] = useState("");
  const [promoReport, setPromoReport] = useState<PromotionAnalysisReport | null>(null);
  const [promoLoading, setPromoLoading] = useState(false);
  const [promoError, setPromoError] = useState("");
  const effectiveWaliClass = waliClasses.find(c => c.id === selectedWaliClassId) || waliClasses[0];

  const teachingSlots = useMemo(() => {
    const out: {
      classroom: Classroom;
      subject: Subject;
      students: Student[];
      tpCount: number;
      rppCount: number;
      attendanceCount: number;
      mediaCount: number;
      publishedMediaCount: number;
      filledCount: number;
      ptsFilledCount: number;
      avgScore: number | null;
      pct: number;
      readinessPct: number;
    }[] = [];

    for (const c of activeClasses) {
      const subjects = mappedSubjects(activeSubjects, c, data.classMappings[c.id]).sort((a, b) => compareSubjectOrder(a, b, c.phase));
      const members = activeStudents.filter(st => st.classroomId === c.id);
      for (const s of subjects) {
        if (!canTeach(data.user, s, c, data.assignments)) continue;
        const grades = members
          .map(st => data.grades.find(g => g.studentId === st.id && g.subjectId === s.id && g.semester === semester))
          .filter((g): g is NonNullable<typeof g> => Boolean(g));
        const filledCount = grades.filter(g => g.score !== null && g.description.trim()).length;
        const ptsFilledCount = members.filter(st =>
          (data.midtermGrades || []).some(g => g.studentId === st.id && g.subjectId === s.id && g.semester === semester && g.score !== null)
        ).length;
        const avgScore = avgOf(grades.map(g => g.score).filter((v): v is number => v !== null));
        const tpCount = data.objectives.filter(o => o.subjectId === s.id && matchesObjectivePhase(o.phase, c.phase)).length;
        const rppCount = (data.lessonPlans || []).filter(p => p.classroomId === c.id && p.subjectId === s.id && p.semester === semester).length;
        const attendanceCount = (data.attendanceSessions || []).filter(a => a.classroomId === c.id && a.subjectId === s.id && a.semester === semester).length;
        const slotMedia = (data.learningMedia || []).filter(m => m.classroomId === c.id && m.subjectId === s.id && m.semester === semester);
        const pct = members.length ? Math.round((filledCount / members.length) * 100) : 0;
        const readinessPct = Math.round(
          (tpCount > 0 ? 20 : 0) +
          (rppCount > 0 ? 25 : 0) +
          (attendanceCount > 0 ? 20 : 0) +
          (slotMedia.length > 0 ? 15 : 0) +
          (pct * 0.2)
        );
        out.push({
          classroom: c,
          subject: s,
          students: members,
          tpCount,
          rppCount,
          attendanceCount,
          mediaCount: slotMedia.length,
          publishedMediaCount: slotMedia.filter(m => m.publishedToStudent).length,
          filledCount,
          ptsFilledCount,
          avgScore,
          pct,
          readinessPct
        });
      }
    }
    return out;
  }, [activeClasses, activeStudents, activeSubjects, data.assignments, data.attendanceSessions, data.classMappings, data.grades, data.learningMedia, data.lessonPlans, data.midtermGrades, data.objectives, data.user, semester]);

  const hasTeaching = teachingSlots.length > 0;
  const hasWali = waliClasses.length > 0 && Boolean(effectiveWaliClass);
  const [activeTab, setActiveTab] = useState<TutorDashTab>(hasTeaching ? "teaching" : "wali");
  const effectiveTab: TutorDashTab =
    activeTab === "distribution"
      ? "distribution"
      : hasTeaching && hasWali
        ? activeTab
        : hasWali && !hasTeaching
          ? "wali"
          : "teaching";

  const teachingSubjectIds = new Set(teachingSlots.map(t => t.subject.id));
  const totalSkk = teachingSlots.reduce((total, slot) => total + slot.subject.skk, 0);
  const totalExpected = teachingSlots.reduce((n, t) => n + t.students.length, 0);
  const totalFilled = teachingSlots.reduce((n, t) => n + t.filledCount, 0);
  const totalPtsFilled = teachingSlots.reduce((n, t) => n + t.ptsFilledCount, 0);
  const overallPct = totalExpected ? Math.round((totalFilled / totalExpected) * 100) : 0;
  const totalTp = data.objectives.filter(o =>
    teachingSlots.some(slot => slot.subject.id === o.subjectId && matchesObjectivePhase(o.phase, slot.classroom.phase))
  ).length;
  const slotCount = teachingSlots.length;
  const slotsWithTp = teachingSlots.filter(s => s.tpCount > 0).length;
  const slotsWithRpp = teachingSlots.filter(s => s.rppCount > 0).length;
  const slotsWithAttendance = teachingSlots.filter(s => s.attendanceCount > 0).length;
  const slotsWithMedia = teachingSlots.filter(s => s.mediaCount > 0).length;
  const avgReadinessPct = slotCount
    ? Math.round(teachingSlots.reduce((n, s) => n + s.readinessPct, 0) / slotCount)
    : 0;

  const allScores = teachingSlots.flatMap(t =>
    t.students.map(st => data.grades.find(g => g.studentId === st.id && g.subjectId === t.subject.id && g.semester === semester)?.score ?? null)
  );
  const numericScores = allScores.filter((v): v is number => v !== null);
  const overallAvg = avgOf(numericScores);
  const lowCount = numericScores.filter(v => v < 70).length;

  const filteredSlots = useMemo(() => {
    const q = slotSearch.trim().toLowerCase();
    if (!q) return teachingSlots;
    return teachingSlots.filter(s =>
      `${s.subject.reportName || s.subject.name} ${s.subject.code} ${s.classroom.name} Paket ${s.classroom.program}`.toLowerCase().includes(q)
    );
  }, [slotSearch, teachingSlots]);

  // Wali data
  const waliSubjects = effectiveWaliClass
    ? mappedSubjects(activeSubjects, effectiveWaliClass, data.classMappings[effectiveWaliClass.id])
    : [];
  const waliRoster = useMemo(() => (
    effectiveWaliClass
      ? activeStudents
          .filter(s => s.classroomId === effectiveWaliClass.id)
          .sort((a, b) => a.name.localeCompare(b.name, "id", { sensitivity: "base" }))
      : []
  ), [activeStudents, effectiveWaliClass]);

  const waliProgressRows = useMemo(() => waliRoster.map(st => {
    const stGrades = waliSubjects.map(m => ({
      subject: m,
      grade: data.grades.find(g => g.studentId === st.id && g.subjectId === m.id && g.semester === semester)
    }));
    const filledGrades = stGrades.filter(x => x.grade && x.grade.score !== null && x.grade.description.trim()).length;
    const nums = stGrades.map(x => x.grade?.score ?? null).filter((v): v is number => v !== null);
    const avg = avgOf(nums);
    const belowKktp = nums.filter(v => v < 70).length;

    const prevReport = data.reports
      .filter(r => r.studentId === st.id && r.status === "PUBLISHED" && r.semester !== semester)
      .sort((a, b) => b.semester.localeCompare(a.semester, "id") || b.revision - a.revision)[0];
    let prevAvg: number | null = null;
    let prevSemester: string | null = null;
    const prevSubjectScores = new Map<string, number>();

    if (prevReport) {
      prevSemester = prevReport.semester;
      for (const g of prevReport.snapshot.grades) {
        if (g.score !== null) prevSubjectScores.set((g.subject.reportName || g.subject.name).toLowerCase(), g.score);
      }
      prevAvg = avgOf(prevReport.snapshot.grades.map(g => g.score).filter((v): v is number => v !== null));
    } else {
      const otherGrades = data.grades.filter(g => g.studentId === st.id && g.semester !== semester && g.score !== null);
      if (otherGrades.length) {
        const latestPrevSem = [...new Set(otherGrades.map(g => g.semester))].sort((a, b) => b.localeCompare(a, "id"))[0];
        prevSemester = latestPrevSem;
        const latestList = otherGrades.filter(g => g.semester === latestPrevSem);
        prevAvg = avgOf(latestList.map(g => g.score as number));
        for (const g of latestList) {
          const subj = data.subjects.find(s => s.id === g.subjectId);
          if (subj && g.score !== null) prevSubjectScores.set((subj.reportName || subj.name).toLowerCase(), g.score);
        }
      }
    }

    const trend = avg !== null && prevAvg !== null ? Math.round((avg - prevAvg) * 100) / 100 : null;
    const hr = data.homeroom.find(h => h.studentId === st.id && h.semester === semester);
    const published = activeReports.some(r => r.studentId === st.id && r.status === "PUBLISHED");
    const needsSupport = (avg !== null && avg < 70) || (hr?.absent ?? 0) >= 3 || (trend !== null && trend <= -5);
    const promo = recommendPromotion([
      ...(prevSemester && prevAvg !== null ? [{ semester: prevSemester, average: prevAvg }] : []),
      { semester, average: avg }
    ], effectiveWaliClass?.level);

    const subjectComparisons = stGrades.map(({ subject, grade }) => {
      const label = subject.reportName || subject.name;
      const cur = grade?.score ?? null;
      const prev = prevSubjectScores.get(label.toLowerCase()) ?? null;
      const delta = cur !== null && prev !== null ? Math.round((cur - prev) * 100) / 100 : null;
      return { id: subject.id, name: label, cur, prev, delta };
    });

    return {
      student: st,
      filledGrades,
      totalSubjects: waliSubjects.length,
      avg,
      prevAvg,
      prevSemester,
      trend,
      belowKktp,
      sick: hr?.sick ?? 0,
      permitted: hr?.permitted ?? 0,
      absent: hr?.absent ?? 0,
      hasNote: Boolean(hr?.note?.trim()),
      decision: hr?.decision || "",
      published,
      needsSupport,
      promo,
      subjectComparisons
    };
  }), [activeReports, data.grades, data.homeroom, data.reports, data.subjects, effectiveWaliClass?.level, semester, waliRoster, waliSubjects]);

  const waliAllScores = waliRoster.flatMap(st =>
    waliSubjects.map(m => data.grades.find(g => g.studentId === st.id && g.subjectId === m.id && g.semester === semester)?.score ?? null)
  );
  const waliClassAvg = avgOf(waliAllScores.filter((v): v is number => v !== null));
  const waliPrevAvgs = waliProgressRows.map(r => r.prevAvg).filter((v): v is number => v !== null);
  const waliClassPrevAvg = avgOf(waliPrevAvgs);
  const waliClassDelta = waliClassAvg !== null && waliClassPrevAvg !== null
    ? Math.round((waliClassAvg - waliClassPrevAvg) * 100) / 100
    : null;
  const waliDeclinedCount = waliProgressRows.filter(r => r.trend !== null && r.trend < -0.5).length;
  const waliReadyPromoCount = waliProgressRows.filter(r => r.promo.tone === "green").length;
  const waliSupportCount = waliProgressRows.filter(r => r.needsSupport).length;
  const waliNotedCount = waliProgressRows.filter(r => r.hasNote).length;
  const waliPublishedCount = waliProgressRows.filter(r => r.published).length;

  const filteredWaliRows = useMemo(() => {
    const q = waliSearch.trim().toLowerCase();
    return waliProgressRows.filter(r => {
      if (waliFilter === "support" && !r.needsSupport) return false;
      if (waliFilter === "declining" && !(r.trend !== null && r.trend < -0.5)) return false;
      if (waliFilter === "unpublished" && r.published) return false;
      if (!q) return true;
      return `${r.student.name} ${r.student.nisn} ${r.student.nis}`.toLowerCase().includes(q);
    });
  }, [waliFilter, waliProgressRows, waliSearch]);

  const waliPager = useTablePagination(filteredWaliRows, 12);
  const slotsPager = useTablePagination(filteredSlots, 12);
  const canUseAiAnalyze = Boolean(data.aiPolicy?.enabled && data.aiPolicy?.analyzeLearning);
  const activePromoReport = promoReport && effectiveWaliClass && promoReport.classroomId === effectiveWaliClass.id ? promoReport : null;
  const isWaliFinalLevel = effectiveWaliClass ? isFinalLevel(effectiveWaliClass.level, effectiveWaliClass.program) : false;

  async function runPromotionAnalysis() {
    if (!effectiveWaliClass) return;
    setPromoLoading(true);
    setPromoError("");
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "analyze-promotion", classroomId: effectiveWaliClass.id })
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Gagal menjalankan analisa AI.");
      setPromoReport(body.report as PromotionAnalysisReport);
    } catch (err) {
      setPromoError(err instanceof Error ? err.message : "Gagal menjalankan analisa AI.");
    } finally {
      setPromoLoading(false);
    }
  }

  return (
    <div className="adm-root">
      {/* Compact Tab Bar — zero duplicate hero */}
      <div className="adm-tabbar-wrap">
        <nav className="adm-tabs" role="tablist" aria-label="Ruang kerja tutor">
          {hasTeaching && (
            <button type="button" role="tab" aria-selected={effectiveTab === "teaching"} className={effectiveTab === "teaching" ? "is-active" : ""} onClick={() => setActiveTab("teaching")}>
              <BookOpen size={14} /><span>Mengajar</span>
              <em className="adm-tab-badge">{teachingSlots.length}</em>
            </button>
          )}
          {hasWali && (
            <button type="button" role="tab" aria-selected={effectiveTab === "wali"} className={effectiveTab === "wali" ? "is-active" : ""} onClick={() => setActiveTab("wali")}>
              <GraduationCap size={14} /><span>Perwalian</span>
              <em className={`adm-tab-badge${waliSupportCount > 0 ? " is-warn" : ""}`}>{waliRoster.length}</em>
            </button>
          )}
          {numericScores.length > 0 && (
            <button type="button" role="tab" aria-selected={effectiveTab === "distribution"} className={effectiveTab === "distribution" ? "is-active" : ""} onClick={() => setActiveTab("distribution")}>
              <BarChart3 size={14} /><span>Sebaran Nilai</span>
            </button>
          )}
        </nav>

        <div className="td-top-actions">
          {teachingSlots[0] && (
            <button type="button" className="button tiny primary" onClick={() => onOpenGrades(teachingSlots[0].classroom.id, teachingSlots[0].subject.id)}>
              <ClipboardCheck size={13} />Input Nilai
            </button>
          )}
          <button type="button" className="button tiny secondary" onClick={onOpenAnalytics}>
            <BarChart3 size={13} />Analisis
          </button>
          {effectiveWaliClass && (
            <button type="button" className="button tiny secondary" onClick={() => onOpenPrint(effectiveWaliClass.id, "report")}>
              <Printer size={13} />Cetak
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: MENGAJAR */}
      {effectiveTab === "teaching" && (
        <div className="adm-panel">
          <section className="adm-kpi-grid td-kpi-4">
            <article className="adm-kpi">
              <div className="adm-kpi-top"><span>Penugasan</span><span className="adm-kpi-ic blue"><BookOpen size={14} /></span></div>
              <strong className="adm-kpi-val">{teachingSlots.length}</strong>
              <small className="adm-kpi-sub">{teachingSubjectIds.size} mapel · {totalSkk} SKK</small>
            </article>
            <article className="adm-kpi">
              <div className="adm-kpi-top"><span>Kesiapan</span><span className="adm-kpi-ic purple"><FolderOpen size={14} /></span></div>
              <strong className="adm-kpi-val">{avgReadinessPct}%</strong>
              <div className="adm-mini-track"><span style={{ width: `${avgReadinessPct}%`, background: avgReadinessPct >= 80 ? "var(--green)" : "var(--purple)" }} /></div>
              <small className="adm-kpi-sub">{totalTp} TP · {slotsWithRpp}/{slotCount} RPP</small>
            </article>
            <article className="adm-kpi">
              <div className="adm-kpi-top"><span>Nilai Akhir</span><span className="adm-kpi-ic amber"><ClipboardCheck size={14} /></span></div>
              <strong className="adm-kpi-val">{overallPct}%</strong>
              <div className="adm-mini-track"><span style={{ width: `${overallPct}%`, background: overallPct >= 100 ? "var(--green)" : "var(--amber)" }} /></div>
              <small className="adm-kpi-sub">{totalFilled}/{totalExpected} terisi</small>
            </article>
            <article className="adm-kpi">
              <div className="adm-kpi-top"><span>Rerata &amp; PTS</span><span className="adm-kpi-ic green"><Sparkles size={14} /></span></div>
              <strong className="adm-kpi-val">{overallAvg !== null ? scoreDisplay(overallAvg) : "—"}</strong>
              <small className="adm-kpi-sub">{totalPtsFilled} PTS · {lowCount > 0 ? `${lowCount} <70` : "baik"}</small>
            </article>
          </section>

          {/* Compact 5-Item Readiness Strip */}
          {slotCount > 0 && (
            <section className="td-readiness-grid" aria-label="Kelengkapan perangkat pembelajaran">
              {[
                { label: "TP", done: slotsWithTp, total: slotCount, fn: () => onOpenObjectives(teachingSlots[0].classroom.id, teachingSlots[0].subject.id) },
                { label: "RPP", done: slotsWithRpp, total: slotCount, fn: () => onOpenTeaching(teachingSlots[0].classroom.id, teachingSlots[0].subject.id) },
                { label: "Absensi", done: slotsWithAttendance, total: slotCount, fn: () => onOpenTeaching(teachingSlots[0].classroom.id, teachingSlots[0].subject.id) },
                { label: "Media", done: slotsWithMedia, total: slotCount, fn: () => onOpenTeaching(teachingSlots[0].classroom.id, teachingSlots[0].subject.id) },
                { label: "Nilai", done: totalFilled, total: totalExpected, fn: () => onOpenGrades(teachingSlots[0].classroom.id, teachingSlots[0].subject.id) }
              ].map(it => {
                const pct = it.total ? Math.round((it.done / it.total) * 100) : 0;
                return (
                  <button key={it.label} type="button" className="td-readiness-chip" onClick={it.fn}>
                    <div className="td-readiness-head">
                      <strong>{it.label}</strong>
                      <span>{it.done}/{it.total}</span>
                    </div>
                    <div className="adm-mini-track">
                      <span style={{ width: `${pct}%`, background: pct >= 80 ? "var(--green)" : pct > 0 ? "var(--blue)" : "var(--amber)" }} />
                    </div>
                  </button>
                );
              })}
            </section>
          )}

          {/* Classes & Subjects List */}
          <section className="card">
            <div className="pts-toolbar">
              <strong style={{ fontSize: 13.5 }}>Kelas &amp; Mapel Diampu <span className="count-pill">{teachingSlots.length}</span></strong>
              {teachingSlots.length > 4 && (
                <div className="stu-search">
                  <Search size={14} />
                  <input value={slotSearch} onChange={e => setSlotSearch(e.target.value)} placeholder="Cari mapel atau rombel…" />
                  {slotSearch && <button type="button" className="stu-clear-btn" onClick={() => setSlotSearch("")}><X size={12} /></button>}
                </div>
              )}
            </div>

            {filteredSlots.length ? (
              <>
                {/* Mobile Cards (< 768px) */}
                <div className="stu-mobile-list">
                  {slotsPager.paged.map(slot => (
                    <article key={`${slot.classroom.id}-${slot.subject.id}`} className="stu-card">
                      <div className="rom-card-top">
                        <div className="pts-student-head">
                          <strong>{slot.subject.reportName || slot.subject.name}</strong>
                          <small className="muted">{slot.classroom.name} · Paket {slot.classroom.program} · {slot.students.length} warga</small>
                        </div>
                        <span className={`badge ${slot.avgScore !== null && slot.avgScore < 70 ? "amber" : "blue"}`}>
                          Ø {slot.avgScore !== null ? scoreDisplay(slot.avgScore) : "—"}
                        </span>
                      </div>
                      <div className="stu-card-tags">
                        <span className={`stu-dot-tag ${slot.tpCount > 0 ? "is-ok" : "is-amber"}`}>{slot.tpCount} TP</span>
                        <span className={`stu-dot-tag ${slot.rppCount > 0 ? "is-ok" : "is-amber"}`}>{slot.rppCount} RPP</span>
                        <span className={`stu-dot-tag ${slot.attendanceCount > 0 ? "is-blue" : "is-muted"}`}>{slot.attendanceCount} Abs</span>
                        <span className={`stu-dot-tag ${slot.mediaCount > 0 ? "is-blue" : "is-muted"}`}>{slot.mediaCount} Media</span>
                        <span className="stu-dot-tag is-muted">PTS {slot.ptsFilledCount}/{slot.students.length}</span>
                      </div>
                      <div className="rom-progress">
                        <div className="rom-progress-head"><span>Nilai Akhir</span><strong>{slot.filledCount}/{slot.students.length} ({slot.pct}%)</strong></div>
                        <div className="progress-track"><span style={{ width: `${slot.pct}%`, background: slot.pct >= 100 ? "var(--green)" : "var(--amber)" }} /></div>
                      </div>
                      <div className="rom-card-actions">
                        <button type="button" className="button tiny secondary" onClick={() => onOpenObjectives(slot.classroom.id, slot.subject.id)}>TP</button>
                        <button type="button" className="button tiny secondary" onClick={() => onOpenTeaching(slot.classroom.id, slot.subject.id)}>RPP</button>
                        <button type="button" className="button tiny primary" onClick={() => onOpenGrades(slot.classroom.id, slot.subject.id)}>Nilai <ArrowRight size={12} /></button>
                      </div>
                    </article>
                  ))}
                </div>

                {/* Desktop Table (>= 768px) */}
                <div className="stu-desktop-table">
                  <table className="stu-table">
                    <thead>
                      <tr>
                        <th>Mata Pelajaran</th>
                        <th>Rombel</th>
                        <th>Perangkat</th>
                        <th style={{ width: 135 }}>Nilai Akhir</th>
                        <th style={{ textAlign: "center", width: 82 }}>PTS</th>
                        <th style={{ textAlign: "center", width: 76 }}>Rerata</th>
                        <th style={{ textAlign: "right", width: 185 }}>Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {slotsPager.paged.map(slot => (
                        <tr key={`${slot.classroom.id}-${slot.subject.id}`}>
                          <td>
                            <strong>{slot.subject.reportName || slot.subject.name}</strong>
                            <small className="cell-sub">{slot.subject.group} · {slot.subject.skk} SKK · Siap {slot.readinessPct}%</small>
                          </td>
                          <td>
                            <strong>{slot.classroom.name}</strong>
                            <small className="cell-sub">Paket {slot.classroom.program} · {slot.students.length} warga</small>
                          </td>
                          <td>
                            <div className="stu-status-cell">
                              <span className={`badge ${slot.tpCount > 0 ? "green" : "amber"}`}>{slot.tpCount} TP</span>
                              <span className={`badge ${slot.rppCount > 0 ? "green" : "amber"}`}>{slot.rppCount} RPP</span>
                              <span className={`badge ${slot.attendanceCount > 0 ? "blue" : "neutral"}`}>{slot.attendanceCount} Abs</span>
                              <span className={`badge ${slot.mediaCount > 0 ? "blue" : "neutral"}`}>{slot.mediaCount} Media</span>
                            </div>
                          </td>
                          <td>
                            <div className="rom-progress">
                              <div className="rom-progress-head"><span>{slot.filledCount}/{slot.students.length}</span><strong>{slot.pct}%</strong></div>
                              <div className="progress-track"><span style={{ width: `${slot.pct}%`, background: slot.pct >= 100 ? "var(--green)" : "var(--amber)" }} /></div>
                            </div>
                          </td>
                          <td style={{ textAlign: "center" }}><span className={`badge ${slot.ptsFilledCount > 0 ? "blue" : "neutral"}`}>{slot.ptsFilledCount}/{slot.students.length}</span></td>
                          <td style={{ textAlign: "center" }}><strong className={slot.avgScore !== null && slot.avgScore < 70 ? "score-low" : ""}>{slot.avgScore !== null ? scoreDisplay(slot.avgScore) : "—"}</strong></td>
                          <td>
                            <div className="stu-row-actions">
                              <button type="button" className="button tiny secondary" onClick={() => onOpenObjectives(slot.classroom.id, slot.subject.id)}>TP</button>
                              <button type="button" className="button tiny secondary" onClick={() => onOpenTeaching(slot.classroom.id, slot.subject.id)}>RPP</button>
                              <button type="button" className="button tiny primary" onClick={() => onOpenGrades(slot.classroom.id, slot.subject.id)}>Nilai <ArrowRight size={12} /></button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <TablePaginationBar total={slotsPager.total} page={slotsPager.page} pageSize={slotsPager.pageSize} onPageChange={slotsPager.setPage} onPageSizeChange={slotsPager.setPageSize} label="penugasan" />
              </>
            ) : (
              <p className="muted padded">{teachingSlots.length ? "Penugasan tidak ditemukan." : `Belum ada penugasan mengajar pada semester ${semester}.`}</p>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: PERWALIAN */}
      {effectiveTab === "wali" && hasWali && effectiveWaliClass && (
        <div className="adm-panel">
          <section className="adm-kpi-grid td-kpi-4">
            <article className="adm-kpi">
              <div className="adm-kpi-top"><span>Rerata Kelas</span><span className="adm-kpi-ic blue"><TrendingUp size={14} /></span></div>
              <div className="adm-kpi-val-row">
                <strong className="adm-kpi-val">{waliClassAvg !== null ? scoreDisplay(waliClassAvg) : "—"}</strong>
                {waliClassDelta !== null && (
                  <span className={`adm-delta ${waliClassDelta >= 0 ? "up" : "down"}`}>
                    {waliClassDelta >= 0 ? "+" : ""}{scoreDisplay(waliClassDelta)}
                  </span>
                )}
              </div>
              <small className="adm-kpi-sub">{waliClassPrevAvg !== null ? `Sem. lalu ${scoreDisplay(waliClassPrevAvg)}` : effectiveWaliClass.name}</small>
            </article>
            <button type="button" className="adm-kpi" onClick={() => setWaliFilter(f => f === "support" ? "all" : "support")}>
              <div className="adm-kpi-top"><span>Pendampingan</span><span className="adm-kpi-ic amber"><AlertTriangle size={14} /></span></div>
              <strong className="adm-kpi-val">{waliSupportCount}</strong>
              <small className="adm-kpi-sub">&lt;70, turun, atau alpha ≥3</small>
            </button>
            <article className="adm-kpi">
              <div className="adm-kpi-top"><span>Siap {isWaliFinalLevel ? "Lulus" : "Naik"}</span><span className="adm-kpi-ic purple"><GraduationCap size={14} /></span></div>
              <strong className="adm-kpi-val">{waliReadyPromoCount}/{waliRoster.length}</strong>
              <small className="adm-kpi-sub">Catatan wali: {waliNotedCount}/{waliRoster.length}</small>
            </article>
            <article className="adm-kpi">
              <div className="adm-kpi-top"><span>Rapor Terbit</span><span className="adm-kpi-ic green"><CheckCircle2 size={14} /></span></div>
              <strong className="adm-kpi-val">{waliPublishedCount}/{waliRoster.length}</strong>
              <small className="adm-kpi-sub">{waliSubjects.length} mapel · Paket {effectiveWaliClass.program}</small>
            </article>
          </section>

          {/* Compact Wali Quick Shortcuts */}
          <div className="td-wali-bar">
            <div className="td-wali-group">
              <button type="button" className="button tiny secondary" onClick={() => onOpenHomeroom(effectiveWaliClass.id, "attendance")}><CalendarCheck size={13} />Kehadiran</button>
              <button type="button" className="button tiny secondary" onClick={() => onOpenHomeroom(effectiveWaliClass.id, "extracurricular")}><Award size={13} />Ekstrakurikuler</button>
              <button type="button" className="button tiny secondary" onClick={() => onOpenHomeroom(effectiveWaliClass.id, "cocurricular")}><Sparkles size={13} />Kokurikuler</button>
              <button type="button" className="button tiny secondary" onClick={() => onOpenHomeroom(effectiveWaliClass.id, "notes")}><FileCheck2 size={13} />Catatan</button>
            </div>
            <div className="td-wali-group">
              {canUseAiAnalyze && (
                <button type="button" className="button tiny primary" disabled={promoLoading || !waliRoster.length} onClick={() => void runPromotionAnalysis()}>
                  {promoLoading ? <LoaderCircle size={13} className="spin" /> : <Sparkles size={13} />}Analisa AI
                </button>
              )}
              <button type="button" className="button tiny secondary" onClick={() => onOpenReports(effectiveWaliClass.id)}>Status Rapor</button>
              <button type="button" className="button tiny secondary" onClick={() => onOpenPrint(effectiveWaliClass.id, "midterm")}><FileText size={13} />PTS</button>
              <button type="button" className="button tiny secondary" onClick={() => onOpenPrint(effectiveWaliClass.id, "leger")}><FileSpreadsheet size={13} />Leger</button>
            </div>
          </div>

          {promoError && <div className="alert error" role="alert">{promoError}</div>}

          {activePromoReport && (
            <section className="card" style={{ padding: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 6 }}>
                <strong style={{ fontSize: 13.5 }}>Analisa AI {activePromoReport.isFinalLevel ? "Kelulusan" : "Kenaikan Kelas"} · {activePromoReport.classroomName}</strong>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <span className="badge green">Siap: {activePromoReport.metrics.readyCount}</span>
                  <span className="badge amber">Pembinaan: {activePromoReport.metrics.coachingCount}</span>
                  {activePromoReport.metrics.atRiskCount > 0 && <span className="badge red">Berisiko: {activePromoReport.metrics.atRiskCount}</span>}
                </div>
              </div>
              <p style={{ margin: "0 0 8px", fontSize: 12.5, lineHeight: 1.5 }}>{activePromoReport.summary}</p>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, lineHeight: 1.5 }}>
                {activePromoReport.recommendations.slice(0, 3).map((r, i) => <li key={i}>{r}</li>)}
              </ul>
            </section>
          )}

          {/* Roster Table / Mobile Cards */}
          <section className="card">
            <div className="pts-toolbar">
              <div className="pts-input-left">
                {waliClasses.length > 1 ? (
                  <select aria-label="Pilih rombel perwalian" value={effectiveWaliClass.id} onChange={e => { setSelectedWaliClassId(e.target.value); setExpandedStudentId(""); }}>
                    {waliClasses.map(wc => <option key={wc.id} value={wc.id}>{wc.name} · Paket {wc.program}</option>)}
                  </select>
                ) : (
                  <strong style={{ fontSize: 13.5 }}>{effectiveWaliClass.name}</strong>
                )}
                <div className="stu-search">
                  <Search size={14} />
                  <input value={waliSearch} onChange={e => setWaliSearch(e.target.value)} placeholder="Cari siswa…" />
                  {waliSearch && <button type="button" className="stu-clear-btn" onClick={() => setWaliSearch("")}><X size={12} /></button>}
                </div>
              </div>
              <div className="adm-seg" role="tablist">
                <button type="button" role="tab" aria-selected={waliFilter === "all"} className={waliFilter === "all" ? "is-active" : ""} onClick={() => setWaliFilter("all")}>Semua</button>
                <button type="button" role="tab" aria-selected={waliFilter === "support"} className={waliFilter === "support" ? "is-active" : ""} onClick={() => setWaliFilter("support")}>Perlu ({waliSupportCount})</button>
                <button type="button" role="tab" aria-selected={waliFilter === "declining"} className={waliFilter === "declining" ? "is-active" : ""} onClick={() => setWaliFilter("declining")}>Turun ({waliDeclinedCount})</button>
                <button type="button" role="tab" aria-selected={waliFilter === "unpublished"} className={waliFilter === "unpublished" ? "is-active" : ""} onClick={() => setWaliFilter("unpublished")}>Draf</button>
              </div>
            </div>

            {filteredWaliRows.length ? (
              <>
                {/* Mobile Cards (< 768px) */}
                <div className="stu-mobile-list">
                  {waliPager.paged.map(row => (
                    <article key={row.student.id} className="stu-card">
                      <div className="rom-card-top">
                        <div className="pts-student-head">
                          <strong>{row.student.name}</strong>
                          <small className="muted">{row.filledGrades}/{row.totalSubjects} mapel · S/I/A {row.sick}/{row.permitted}/{row.absent}</small>
                        </div>
                        <span className={`badge ${row.published ? "green" : "amber"}`}>{row.published ? "Terbit" : "Draf"}</span>
                      </div>
                      <div className="pts-card-foot">
                        <span style={{ fontSize: 12.5 }}>
                          {row.prevAvg !== null && <span className="muted">{scoreDisplay(row.prevAvg)} → </span>}
                          <strong>{row.avg !== null ? scoreDisplay(row.avg) : "—"}</strong>
                          {row.trend !== null && (
                            <span className={`adm-delta ${row.trend >= 0 ? "up" : "down"}`} style={{ marginLeft: 5 }}>
                              {row.trend > 0 ? "+" : ""}{scoreDisplay(row.trend)}
                            </span>
                          )}
                        </span>
                        <span className={`badge ${row.promo.tone}`}>{row.promo.label}</span>
                      </div>
                    </article>
                  ))}
                </div>

                {/* Desktop Table (>= 768px) */}
                <div className="stu-desktop-table">
                  <table className="stu-table">
                    <thead>
                      <tr>
                        <th style={{ width: 42 }}>No</th>
                        <th>Warga Belajar</th>
                        <th style={{ textAlign: "center", width: 82 }}>Mapel</th>
                        <th style={{ textAlign: "center", width: 150 }}>Tren Nilai</th>
                        <th style={{ textAlign: "center", width: 78 }}>S/I/A</th>
                        <th style={{ textAlign: "center", width: 140 }}>Rekomendasi</th>
                        <th style={{ textAlign: "center", width: 80 }}>Rapor</th>
                        <th style={{ width: 42 }} />
                      </tr>
                    </thead>
                    <tbody>
                      {waliPager.paged.map((row, idx) => {
                        const isExpanded = expandedStudentId === row.student.id;
                        return (
                          <Fragment key={row.student.id}>
                            <tr>
                              <td className="stu-no">{waliPager.startIdx + idx + 1}</td>
                              <td>
                                <strong>{row.student.name}</strong>
                                <small className="cell-sub">{row.student.nisn || "—"}{row.belowKktp > 0 ? ` · ${row.belowKktp} <70` : ""}</small>
                              </td>
                              <td style={{ textAlign: "center" }}><span className={`badge ${row.filledGrades === row.totalSubjects && row.totalSubjects > 0 ? "green" : "amber"}`}>{row.filledGrades}/{row.totalSubjects}</span></td>
                              <td style={{ textAlign: "center" }}>
                                {row.prevAvg !== null && <span className="muted" style={{ fontSize: 11.5 }}>{scoreDisplay(row.prevAvg)} → </span>}
                                <strong>{row.avg !== null ? scoreDisplay(row.avg) : "—"}</strong>
                                {row.trend !== null && (
                                  <span className={`adm-delta ${row.trend >= 0 ? "up" : "down"}`} style={{ marginLeft: 5 }}>
                                    {row.trend >= 0 ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
                                    {row.trend > 0 ? "+" : ""}{scoreDisplay(row.trend)}
                                  </span>
                                )}
                              </td>
                              <td style={{ textAlign: "center" }}>{row.sick}/{row.permitted}/{row.absent}</td>
                              <td style={{ textAlign: "center" }}><span className={`badge ${row.promo.tone}`}>{row.promo.label}</span></td>
                              <td style={{ textAlign: "center" }}><span className={`badge ${row.published ? "green" : "amber"}`}>{row.published ? "Terbit" : "Draf"}</span></td>
                              <td style={{ textAlign: "center" }}>
                                <button type="button" className="icon-button" aria-label={`Detail ${row.student.name}`} onClick={() => setExpandedStudentId(isExpanded ? "" : row.student.id)}>
                                  {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                </button>
                              </td>
                            </tr>
                            {isExpanded && (
                              <tr className="rom-detail-row">
                                <td colSpan={8}>
                                  <div className="rom-detail-grid">
                                    {row.subjectComparisons.map(sc => (
                                      <div key={sc.id}>
                                        <span>{sc.name}</span>
                                        <strong>
                                          {sc.prev !== null ? `${scoreDisplay(sc.prev)} → ` : ""}
                                          {scoreDisplay(sc.cur)}
                                        </strong>
                                      </div>
                                    ))}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <TablePaginationBar total={waliPager.total} page={waliPager.page} pageSize={waliPager.pageSize} onPageChange={waliPager.setPage} onPageSizeChange={waliPager.setPageSize} label="siswa" />
              </>
            ) : (
              <p className="muted padded">Tidak ada warga belajar pada filter ini.</p>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: SEBARAN NILAI */}
      {effectiveTab === "distribution" && numericScores.length > 0 && (
        <section className="card">
          <div className="card-heading">
            <div>
              <h2>Sebaran Nilai Mapel Diampu</h2>
              <p>Distribusi capaian seluruh warga belajar pada semester {semester}.</p>
            </div>
            <button type="button" className="text-button" onClick={onOpenAnalytics}>Analisis lengkap <ArrowRight size={13} /></button>
          </div>
          <ScoreDistributionChart scores={allScores} />
        </section>
      )}
    </div>
  );
}
