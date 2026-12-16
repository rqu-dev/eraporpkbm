"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowRight, BarChart3, BookMarked, CheckCircle2, ClipboardCheck, LoaderCircle, RotateCcw, Search, Sparkles, TrendingUp, Users } from "lucide-react";
import type { Boot, Classroom, LearningAnalysisReport, Student, Subject } from "@/lib/types";
import { canTeach, mappedSubjects, scoreDisplay } from "@/lib/domain";
import { ScoreDistributionChart } from "./charts";
import { TablePaginationBar, useTablePagination } from "./table-pagination";

type AnalyticsTab = "subjects" | "objectives" | "atRisk";

function subjectTitle(s: Subject) {
  return (s.reportName || "").trim() || s.name;
}

export function AnalyticsPanel({
  data,
  semester,
  activeClasses,
  activeStudents,
  activeSubjects,
  programs,
  program,
  classroomId,
  subjectId,
  setProgram,
  setClassroom,
  setSubject,
  className,
  onOpenGrades,
  onOpenHomeroom,
  onOpenObjectives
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
}) {
  const canAiAnalyze = Boolean(data.aiPolicy?.enabled && data.aiPolicy?.analyzeLearning);
  const [tab, setTab] = useState<AnalyticsTab>("subjects");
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
    () => activeClasses.filter(c => activeSubjects.some(s => eligiblePair(c, s))).sort((a, b) => a.program.localeCompare(b.program) || a.name.localeCompare(b.name, "id", { numeric: true })),
    [activeClasses, activeSubjects, eligiblePair]
  );
  const availablePrograms = [...new Set(sortedClasses.map(c => c.program))];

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

  const studentById = useMemo(() => new Map(scopedStudents.map(s => [s.id, s])), [scopedStudents]);
  const classById = useMemo(() => new Map(scopedClasses.map(c => [c.id, c])), [scopedClasses]);
  const scopedGrades = useMemo(
    () => data.grades.filter(g => {
      if (g.semester !== semester) return false;
      if (!scopedStudentIds.has(g.studentId) || !scopedSubjectIds.has(g.subjectId)) return false;
      const student = studentById.get(g.studentId);
      const cls = student ? classById.get(student.classroomId) : undefined;
      const subject = scopedSubjects.find(s => s.id === g.subjectId);
      return !!subject && eligiblePair(cls, subject);
    }),
    [data.grades, semester, scopedStudentIds, scopedSubjectIds, studentById, classById, scopedSubjects, eligiblePair]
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
    const cls = scopedClasses.find(c => c.id === s.classroomId);
    return n + scopedSubjects.filter(m => eligiblePair(cls, m)).length;
  }, 0), [scopedClasses, scopedStudents, scopedSubjects, eligiblePair]);
  const fillPct = expectedSlots ? Math.min(100, Math.round((scoredGrades.length / expectedSlots) * 100)) : 0;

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
    });
  }, [scopedClasses, scopedStudents, scoredGrades, scopedSubjects, eligiblePair]);

  // Per-subject breakdown
  const subjectRows = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return scopedSubjects.map(subj => {
      const eligibleStudents = scopedStudents.filter(st => eligiblePair(scopedClasses.find(c => c.id === st.classroomId), subj));
      const eligibleIds = new Set(eligibleStudents.map(s => s.id));
      const grades = scopedGrades.filter(g => g.subjectId === subj.id && eligibleIds.has(g.studentId));
      const vals = grades.filter(g => g.score !== null).map(g => g.score as number);
      const avg = vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100 : null;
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
        high: vals.filter(v => v >= 85).length,
        mid: vals.filter(v => v >= 70 && v < 85).length,
        low: vals.filter(v => v < 70).length
      };
    }).filter(r => !q || `${subjectTitle(r.subject)} ${r.subject.group} Paket ${r.subject.program}`.toLowerCase().includes(q));
  }, [data.objectives, scopedClasses, scopedGrades, scopedStudents, scopedSubjects, tableSearch, eligiblePair]);

  // Objective achievement breakdown (T vs R)
  const scopedObjectives = useMemo(() => data.objectives.filter(o => scopedSubjectIds.has(o.subjectId)), [data.objectives, scopedSubjectIds]);
  const objectiveRows = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return scopedObjectives.map(obj => {
      const achievedCount = scopedGrades.filter(g => g.subjectId === obj.subjectId && g.achievedObjectiveIds?.includes(obj.id)).length;
      const needCount = scopedGrades.filter(g => g.subjectId === obj.subjectId && g.improvementObjectiveIds?.includes(obj.id)).length;
      const subj = scopedSubjects.find(s => s.id === obj.subjectId);
      return {
        objective: obj,
        subjectName: subj ? subjectTitle(subj) : "—",
        achievedCount,
        needCount
      };
    })
      .filter(r => !q || `${r.objective.code} ${r.objective.description} ${r.subjectName}`.toLowerCase().includes(q))
      .sort((a, b) => b.needCount - a.needCount || b.achievedCount - a.achievedCount);
  }, [scopedGrades, scopedObjectives, scopedSubjects, tableSearch]);

  const expCounts = useMemo(() => ({
    Memahami: scopedObjectives.filter(o => o.experience === "Memahami").length,
    Mengaplikasi: scopedObjectives.filter(o => o.experience === "Mengaplikasi").length,
    Merefleksi: scopedObjectives.filter(o => o.experience === "Merefleksi").length
  }), [scopedObjectives]);

  // At-risk student detection
  const atRiskRows = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return scopedStudents.map(st => {
      const cls = scopedClasses.find(c => c.id === st.classroomId);
      const stSubjects = scopedSubjects.filter(m => m.program === cls?.program);
      const stGrades = scopedGrades.filter(g => g.studentId === st.id && g.score !== null);
      const stVals = stGrades.map(g => g.score as number);
      const avg = stVals.length ? Math.round((stVals.reduce((a, b) => a + b, 0) / stVals.length) * 100) / 100 : null;
      const lowSubjects = stGrades
        .filter(g => (g.score ?? 100) < 70)
        .map(g => {
          const s = scopedSubjects.find(x => x.id === g.subjectId);
          return s ? subjectTitle(s) : "Mapel";
        });
      const missingCount = Math.max(0, stSubjects.length - stGrades.length);
      const hr = data.homeroom.find(h => h.studentId === st.id && h.semester === semester);
      const absent = hr?.absent || 0;
      const totalAbsence = (hr?.sick || 0) + (hr?.permitted || 0) + absent;
      const reasons: string[] = [];
      if (lowSubjects.length) reasons.push(`${lowSubjects.length} mapel <70 (${lowSubjects.slice(0, 2).join(", ")}${lowSubjects.length > 2 ? "…" : ""})`);
      if (absent >= 3 || totalAbsence >= 8) reasons.push(`Ketidakhadiran tinggi (${hr?.sick || 0}S/${hr?.permitted || 0}I/${absent}A)`);
      if (missingCount > 0 && stSubjects.length > 0) reasons.push(`${missingCount} nilai belum terisi`);
      return { student: st, avg, lowCount: lowSubjects.length, missingCount, absent, totalAbsence, reasons };
    })
      .filter(r => r.reasons.length > 0)
      .filter(r => !q || `${r.student.name} ${r.student.nisn} ${className(r.student.classroomId)}`.toLowerCase().includes(q))
      .sort((a, b) => (b.lowCount - a.lowCount) || (b.absent - a.absent) || a.student.name.localeCompare(b.student.name, "id"));
  }, [className, data.homeroom, scopedClasses, scopedGrades, scopedStudents, scopedSubjects, semester, tableSearch]);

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

  const hasFilters = Boolean(program || classroomId || subjectId);
  const subjectPager = useTablePagination(subjectRows, 15);
  const objectivePager = useTablePagination(objectiveRows, 15);
  const atRiskPager = useTablePagination(atRiskRows, 15);

  return (
    <div className="stack">
      {/* Header + Filter Terstruktur */}
      <section className="card">
        <div className="card-heading">
          <div>
            <h2>Analisis Pembelajaran &amp; Capaian · {semester}</h2>
            <p>Dihitung langsung dari {scopedStudents.length} warga belajar pada {scopedClasses.length} rombel dan {scopedSubjects.length} mata pelajaran</p>
          </div>
          <div className="button-group">
            {hasFilters && (
              <button type="button" className="button secondary" onClick={() => { setProgram(""); setClassroom(""); setSubject(""); }}>
                <RotateCcw size={14} />Reset Filter
              </button>
            )}
            {canAiAnalyze ? (
              <button type="button" className="button primary" disabled={aiBusy} onClick={() => void runAiAnalysis()}>
                {aiBusy ? <LoaderCircle size={15} className="spin" /> : <Sparkles size={15} />}
                {aiBusy ? "Menganalisis…" : "Analisis AI"}
              </button>
            ) : (
              <span className="badge neutral">AI analisis nonaktif</span>
            )}
          </div>
        </div>

        <div style={{ padding: "12px 18px", borderTop: "1px solid var(--border)", background: "var(--surface-alt)", display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))" }}>
          <label style={{ margin: 0, fontSize: 12, fontWeight: 600, color: "var(--muted)" }}>
            Jenjang Paket
            <select value={program} onChange={e => { setProgram(e.target.value); setClassroom(""); setSubject(""); }}>
              <option value="">Semua Paket ({availablePrograms.length})</option>
              {availablePrograms.map(p => <option key={p} value={p}>Paket {p}</option>)}
            </select>
          </label>
          <label style={{ margin: 0, fontSize: 12, fontWeight: 600, color: "var(--muted)" }}>
            {data.user.role === "tutor" ? "Kelas yang Diampu" : "Rombongan Belajar"}
            <select value={classroomId} onChange={e => { setClassroom(e.target.value); setSubject(""); }}>
              <option value="">Semua Rombel ({sortedClasses.filter(c => !program || c.program === program).length})</option>
              {sortedClasses.filter(c => !program || c.program === program).map(c => (
                <option key={c.id} value={c.id}>{c.name} · Paket {c.program}</option>
              ))}
            </select>
          </label>
          <label style={{ margin: 0, fontSize: 12, fontWeight: 600, color: "var(--muted)" }}>
            Mata Pelajaran
            <select value={subjectId} onChange={e => setSubject(e.target.value)}>
              <option value="">Semua Mata Pelajaran</option>
              {activeSubjects
                .filter(s => scopedClasses.some(c => eligiblePair(c, s)))
                .sort((a, b) => a.program.localeCompare(b.program) || subjectTitle(a).localeCompare(subjectTitle(b), "id"))
                .map(s => (
                  <option key={s.id} value={s.id}>{subjectTitle(s)} · Paket {s.program}</option>
                ))}
            </select>
          </label>
        </div>
        {aiError && <div className="field-note" style={{ margin: "10px 18px 14px", color: "#b91c1c" }}>{aiError}</div>}
      </section>

      {/* 4 KPI Ringkas */}
      <section className="metrics" style={{ marginBottom: 0 }}>
        <article className="metric card">
          <div className="metric-top"><span>Rerata Nilai</span><span className="metric-icon blue"><TrendingUp size={19} /></span></div>
          <strong>{avgScore !== null ? scoreDisplay(avgScore) : "—"}</strong>
          <small>{medianScore !== null ? `Median ${scoreDisplay(medianScore)} · Rentang ${scoreDisplay(minScore)}–${scoreDisplay(maxScore)}` : "Belum ada nilai terisi"}</small>
        </article>
        <article className="metric card">
          <div className="metric-top"><span>Penguasaan ≥ 70</span><span className="metric-icon green"><CheckCircle2 size={19} /></span></div>
          <strong>{masteryPct}%</strong>
          <small>{highCount} sangat baik · {midCount} baik · {lowCount} perlu bimbingan</small>
        </article>
        <article className="metric card">
          <div className="metric-top"><span>Keterisian Nilai</span><span className="metric-icon purple"><ClipboardCheck size={19} /></span></div>
          <strong>{fillPct}%</strong>
          <small>{scoredGrades.length} dari {expectedSlots} slot nilai terisi</small>
        </article>
        <article
          className="metric card"
          style={{ cursor: "pointer" }}
          onClick={() => setTab("atRisk")}
          title="Klik untuk melihat daftar warga belajar perlu pendampingan"
        >
          <div className="metric-top"><span>Perlu Pendampingan</span><span className="metric-icon amber"><AlertTriangle size={19} /></span></div>
          <strong>{atRiskRows.length}</strong>
          <small>Dari {scopedStudents.length} warga belajar · Klik untuk detail</small>
        </article>
      </section>

      {/* Hasil Ringkasan AI */}
      {report && (
        <section className="card ai-report-card">
          <div className="card-heading">
            <div>
              <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}><Sparkles size={18} />Ringkasan Analisis AI</h2>
              <p>{report.scopeLabel} · {report.provider === "local" ? "Mesin Cerdas Lokal" : report.provider.toUpperCase()} · {new Date(report.generatedAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}</p>
            </div>
            <span className="badge green">Berbasis data nyata</span>
          </div>
          <div className="form-panel stack" style={{ gap: 14 }}>
            <p style={{ margin: 0, fontSize: "14px", lineHeight: 1.55 }}>{report.summary}</p>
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
              <div className="stack" style={{ gap: 8 }}>
                <h4 style={{ margin: 0, fontSize: 13 }}>Langkah langsung menyelesaikan penilaian</h4>
                <div className="stack" style={{ gap: 8 }}>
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
              </div>
            )}
          </div>
        </section>
      )}

      {/* Distribusi Nilai & Perbandingan Rombel */}
      {(scopedGrades.length > 0 || classSummary.length > 1) && (
        <div style={{ display: "grid", gap: 16, gridTemplateColumns: classSummary.length > 1 ? "repeat(auto-fit, minmax(300px, 1fr))" : "1fr" }}>
          {scopedGrades.length > 0 && (
            <section className="card">
              <div className="card-heading">
                <div>
                  <h2>Sebaran Nilai Rapor</h2>
                  <p>Distribusi rentang capaian pada cakupan aktif</p>
                </div>
                <span className="round-icon"><BarChart3 size={17} /></span>
              </div>
              <ScoreDistributionChart scores={scopedGrades.map(g => g.score)} />
            </section>
          )}
          {classSummary.length > 1 && (
            <section className="card">
              <div className="card-heading">
                <div>
                  <h2>Perbandingan per Rombel</h2>
                  <p>Rerata nilai &amp; progres pengisian tiap kelas</p>
                </div>
              </div>
              <div className="form-panel stack" style={{ gap: 10 }}>
                {classSummary.map(row => (
                  <div key={row.classroom.id} style={{ display: "grid", gap: 4 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 13 }}>
                      <button
                        type="button"
                        className="text-button"
                        style={{ padding: 0, fontWeight: 600 }}
                        onClick={() => setClassroom(row.classroom.id)}
                      >
                        {row.classroom.name} <span className="muted" style={{ fontWeight: 400 }}>· Paket {row.classroom.program} ({row.members} warga)</span>
                      </button>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                        <small className="muted">{row.pct}% terisi</small>
                        <strong style={{ minWidth: 38, textAlign: "right" }}>{row.avg !== null ? scoreDisplay(row.avg) : "—"}</strong>
                      </span>
                    </div>
                    <div className="progress-track">
                      <span style={{ width: `${row.avg !== null ? Math.min(100, row.avg) : row.pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Rincian Tabel dengan Tab + Pencarian */}
      <section className="card">
        <div className="subtab-bar" style={{ borderTop: 0, justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
            <button type="button" className={`subtab-btn ${tab === "subjects" ? "active" : ""}`} onClick={() => { setTab("subjects"); setTableSearch(""); }}>
              Capaian per Mapel ({subjectRows.length})
            </button>
            <button type="button" className={`subtab-btn ${tab === "objectives" ? "active" : ""}`} onClick={() => { setTab("objectives"); setTableSearch(""); }}>
              Ketercapaian TP ({objectiveRows.length})
            </button>
            <button type="button" className={`subtab-btn ${tab === "atRisk" ? "active" : ""}`} onClick={() => { setTab("atRisk"); setTableSearch(""); }}>
              Deteksi Dini ({atRiskRows.length})
            </button>
          </div>
          <div className="search-field" style={{ maxWidth: 260, minWidth: 180 }}>
            <Search size={14} />
            <input
              aria-label="Cari dalam tabel analisis"
              value={tableSearch}
              onChange={e => setTableSearch(e.target.value)}
              placeholder={tab === "subjects" ? "Cari mapel…" : tab === "objectives" ? "Cari kode/TP…" : "Cari warga belajar…"}
            />
          </div>
        </div>

        {tab === "subjects" && (
          <div className="table-scroll">
            <table className="responsive-table ta-table">
              <thead>
                <tr>
                  <th style={{ width: 48 }}>NO</th>
                  <th>Mata Pelajaran</th>
                  <th style={{ textAlign: "center", width: 84 }}>Rerata</th>
                  <th style={{ textAlign: "center", width: 155 }}>≥ 85 / 70–84 / &lt; 70</th>
                  <th style={{ width: 145 }}>Progres Nilai</th>
                  <th style={{ textAlign: "center", width: 70 }}>TP</th>
                  <th style={{ width: 88 }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {subjectPager.paged.map((row, idx) => (
                  <tr key={row.subject.id}>
                    <td data-label="No" className="ta-no-cell">{subjectPager.startIdx + idx + 1}</td>
                    <td data-label="Mapel">
                      <strong>{subjectTitle(row.subject)}</strong>
                      <small className="cell-sub">Paket {row.subject.program} · {row.subject.group} · {row.subject.skk} SKK</small>
                    </td>
                    <td data-label="Rerata" style={{ textAlign: "center" }}>
                      <span className={`score-value ${row.avg !== null && row.avg < 70 ? "score-low" : ""}`}>
                        {row.avg !== null ? scoreDisplay(row.avg) : "—"}
                      </span>
                    </td>
                    <td data-label="Sebaran" style={{ textAlign: "center" }}>
                      <span className="badge green">{row.high}</span>{" "}
                      <span className="badge blue">{row.mid}</span>{" "}
                      <span className={`badge ${row.low > 0 ? "amber" : "neutral"}`}>{row.low}</span>
                    </td>
                    <td data-label="Progres">
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 4 }}>
                        <span>{row.filledCount}/{row.eligibleCount}</span>
                        <span className="muted">{row.fill}%</span>
                      </div>
                      <div className="progress-track"><span style={{ width: `${row.fill}%` }} /></div>
                    </td>
                    <td data-label="TP" style={{ textAlign: "center" }}>{row.tpCount}</td>
                    <td data-label="Aksi">
                      {["tutor", "wali"].includes(data.user.role) && <button
                        type="button"
                        className="text-button"
                        onClick={() => onOpenGrades(classroomId || scopedClasses.find(c => canTeach(data.user, row.subject, c, data.assignments))?.id || "", row.subject.id)}
                      >
                        Nilai <ArrowRight size={13} />
                      </button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!subjectRows.length && <p className="muted padded">Belum ada mata pelajaran pada cakupan ini.</p>}
            <TablePaginationBar total={subjectPager.total} page={subjectPager.page} pageSize={subjectPager.pageSize} onPageChange={subjectPager.setPage} onPageSizeChange={subjectPager.setPageSize} label="mata pelajaran" />
          </div>
        )}

        {tab === "objectives" && (
          <>
            <div style={{ padding: "10px 18px", borderBottom: "1px solid var(--border)", display: "flex", flexWrap: "wrap", gap: 12, fontSize: 12.5, color: "var(--muted)" }}>
              <span>Pembelajaran Mendalam:</span>
              <span>Memahami: <strong style={{ color: "var(--text)" }}>{expCounts.Memahami} TP</strong></span>
              <span>Mengaplikasi: <strong style={{ color: "var(--text)" }}>{expCounts.Mengaplikasi} TP</strong></span>
              <span>Merefleksi: <strong style={{ color: "var(--text)" }}>{expCounts.Merefleksi} TP</strong></span>
            </div>
            <div className="table-scroll">
              <table className="responsive-table ta-table">
                <thead>
                  <tr>
                    <th style={{ width: 48 }}>NO</th>
                    <th style={{ width: 175 }}>Kode &amp; Mapel</th>
                    <th>Tujuan Pembelajaran</th>
                    <th style={{ width: 120 }}>Pengalaman</th>
                    <th style={{ textAlign: "center", width: 115 }}>Optimal (T)</th>
                    <th style={{ textAlign: "center", width: 125 }}>Penguatan (R)</th>
                  </tr>
                </thead>
                <tbody>
                  {objectivePager.paged.map((row, idx) => (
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
                      <td data-label="Optimal (T)" style={{ textAlign: "center" }}><span className="badge green">{row.achievedCount} warga</span></td>
                      <td data-label="Perlu penguatan (R)" style={{ textAlign: "center" }}><span className={`badge ${row.needCount > 0 ? "amber" : "neutral"}`}>{row.needCount} warga</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!objectiveRows.length && (
                <div className="empty">
                  <div className="empty-icon"><BookMarked size={24} strokeWidth={1.5} /></div>
                  <h3>Belum ada Tujuan Pembelajaran</h3>
                  <p>Tambahkan atau generate TP dengan AI di menu Tujuan Pembelajaran untuk melihat analisis ketercapaian per TP.</p>
                </div>
              )}
              <TablePaginationBar total={objectivePager.total} page={objectivePager.page} pageSize={objectivePager.pageSize} onPageChange={objectivePager.setPage} onPageSizeChange={objectivePager.setPageSize} label="tujuan pembelajaran" />
            </div>
          </>
        )}

        {tab === "atRisk" && (
          <div className="table-scroll">
            <table className="responsive-table ta-table">
              <thead>
                <tr>
                  <th style={{ width: 48 }}>NO</th>
                  <th>Warga Belajar</th>
                  <th style={{ width: 130 }}>Rombel</th>
                  <th style={{ textAlign: "center", width: 90 }}>Rerata</th>
                  <th>Indikator Perhatian</th>
                </tr>
              </thead>
              <tbody>
                {atRiskPager.paged.map((row, idx) => (
                  <tr key={row.student.id}>
                    <td data-label="No" className="ta-no-cell">{atRiskPager.startIdx + idx + 1}</td>
                    <td data-label="Warga belajar">
                      <strong>{row.student.name}</strong>
                      <small className="cell-sub">{row.student.nisn || "NISN kosong"}</small>
                    </td>
                    <td data-label="Rombel">{className(row.student.classroomId)}</td>
                    <td data-label="Rerata" style={{ textAlign: "center" }}>
                      <span className={`score-value ${row.avg !== null && row.avg < 70 ? "score-low" : ""}`}>
                        {row.avg !== null ? scoreDisplay(row.avg) : "—"}
                      </span>
                    </td>
                    <td data-label="Indikator" className="description-cell">{row.reasons.join(" · ")}</td>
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
      </section>
    </div>
  );
}
