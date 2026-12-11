"use client";
import { useState } from "react";
import { AlertTriangle, ArrowRight, BarChart3, BookMarked, CheckCircle2, ClipboardCheck, LoaderCircle, Sparkles, TrendingUp, Users } from "lucide-react";
import type { Boot, Classroom, LearningAnalysisReport, Student, Subject } from "@/lib/types";
import { scoreDisplay } from "@/lib/domain";
import { ScoreDistributionChart } from "./charts";
import { StudentDevelopmentPanel } from "./student-development-panel";
import { TablePaginationBar, useTablePagination } from "./table-pagination";

type AnalyticsTab = "subjects" | "objectives" | "atRisk";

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
  onOpenGrades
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
}) {
  const canAiAnalyze = Boolean(data.aiPolicy?.enabled && data.aiPolicy?.analyzeLearning);
  const [tab, setTab] = useState<AnalyticsTab>("subjects");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState("");
  const [report, setReport] = useState<LearningAnalysisReport | null>(null);

  const scopedClasses = activeClasses.filter(c => (!program || c.program === program) && (!classroomId || c.id === classroomId));
  const scopedClassIds = new Set(scopedClasses.map(c => c.id));
  const scopedStudents = activeStudents.filter(s => scopedClassIds.has(s.classroomId));
  const scopedStudentIds = new Set(scopedStudents.map(s => s.id));
  const scopedSubjects = activeSubjects.filter(s =>
    scopedClasses.some(c => c.program === s.program) && (!subjectId || s.id === subjectId)
  );
  const scopedSubjectIds = new Set(scopedSubjects.map(s => s.id));

  const scopedGrades = data.grades.filter(g => g.semester === semester && scopedStudentIds.has(g.studentId) && scopedSubjectIds.has(g.subjectId));
  const scoredGrades = scopedGrades.filter(g => g.score !== null);
  const scores = scoredGrades.map(g => g.score as number).sort((a, b) => a - b);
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

  const expectedSlots = scopedStudents.reduce((n, s) => {
    const cls = scopedClasses.find(c => c.id === s.classroomId);
    return n + scopedSubjects.filter(m => m.program === cls?.program).length;
  }, 0);
  const scopedAssessments = data.assessments.filter(a => scopedClassIds.has(a.classroomId) && scopedSubjectIds.has(a.subjectId));
  const formatifCount = scopedAssessments.filter(a => a.type === "Formatif").length;
  const sumatifCount = scopedAssessments.filter(a => a.type === "Sumatif").length;

  // Per-subject breakdown
  const subjectRows = scopedSubjects.map(subj => {
    const eligibleStudents = scopedStudents.filter(st => scopedClasses.find(c => c.id === st.classroomId)?.program === subj.program);
    const eligibleIds = new Set(eligibleStudents.map(s => s.id));
    const grades = scopedGrades.filter(g => g.subjectId === subj.id && eligibleIds.has(g.studentId));
    const vals = grades.filter(g => g.score !== null).map(g => g.score as number);
    const avg = vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100 : null;
    const descCount = grades.filter(g => g.score !== null && g.description.trim()).length;
    const tpCount = data.objectives.filter(o => o.subjectId === subj.id).length;
    return {
      subject: subj,
      eligibleCount: eligibleStudents.length,
      filledCount: vals.length,
      descCount,
      tpCount,
      avg,
      high: vals.filter(v => v >= 85).length,
      mid: vals.filter(v => v >= 70 && v < 85).length,
      low: vals.filter(v => v < 70).length
    };
  });

  // Objective achievement breakdown (T vs R)
  const scopedObjectives = data.objectives.filter(o => scopedSubjectIds.has(o.subjectId));
  const objectiveRows = scopedObjectives.map(obj => {
    const achievedCount = scopedGrades.filter(g => g.subjectId === obj.subjectId && g.achievedObjectiveIds?.includes(obj.id)).length;
    const needCount = scopedGrades.filter(g => g.subjectId === obj.subjectId && g.improvementObjectiveIds?.includes(obj.id)).length;
    return {
      objective: obj,
      subjectName: scopedSubjects.find(s => s.id === obj.subjectId)?.name || "—",
      achievedCount,
      needCount
    };
  }).sort((a, b) => b.needCount - a.needCount);

  const expCounts = {
    Memahami: scopedObjectives.filter(o => o.experience === "Memahami").length,
    Mengaplikasi: scopedObjectives.filter(o => o.experience === "Mengaplikasi").length,
    Merefleksi: scopedObjectives.filter(o => o.experience === "Merefleksi").length
  };

  // At-risk student detection
  const atRiskRows = scopedStudents.map(st => {
    const cls = scopedClasses.find(c => c.id === st.classroomId);
    const stSubjects = scopedSubjects.filter(m => m.program === cls?.program);
    const stGrades = scopedGrades.filter(g => g.studentId === st.id && g.score !== null);
    const stVals = stGrades.map(g => g.score as number);
    const avg = stVals.length ? Math.round((stVals.reduce((a, b) => a + b, 0) / stVals.length) * 100) / 100 : null;
    const lowSubjects = stGrades.filter(g => (g.score ?? 100) < 70).map(g => scopedSubjects.find(s => s.id === g.subjectId)?.name || "Mapel");
    const missingCount = Math.max(0, stSubjects.length - stGrades.length);
    const hr = data.homeroom.find(h => h.studentId === st.id && h.semester === semester);
    const absent = hr?.absent || 0;
    const totalAbsence = (hr?.sick || 0) + (hr?.permitted || 0) + absent;
    const reasons: string[] = [];
    if (lowSubjects.length) reasons.push(`${lowSubjects.length} mapel <70 (${lowSubjects.slice(0, 2).join(", ")}${lowSubjects.length > 2 ? "…" : ""})`);
    if (absent >= 3 || totalAbsence >= 8) reasons.push(`Ketidakhadiran tinggi (${hr?.sick || 0}S/${hr?.permitted || 0}I/${absent}A)`);
    if (missingCount > 0 && stSubjects.length > 0) reasons.push(`${missingCount} nilai belum terisi`);
    return { student: st, avg, lowCount: lowSubjects.length, missingCount, absent, totalAbsence, reasons };
  }).filter(r => r.reasons.length > 0).sort((a, b) => (b.lowCount - a.lowCount) || (b.absent - a.absent));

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

  const subjectPager = useTablePagination(subjectRows, 10);
  const objectivePager = useTablePagination(objectiveRows, 10);
  const atRiskPager = useTablePagination(atRiskRows, 10);

  return (
    <div className="stack">
      <section className="card">
        <div className="card-heading">
          <div>
            <h2>Filter analisis pembelajaran</h2>
            <p>Seluruh metrik dan analisis dihitung langsung dari data nyata semester {semester}</p>
          </div>
          {canAiAnalyze ? (
            <button type="button" className="button primary" disabled={aiBusy} onClick={() => void runAiAnalysis()}>
              {aiBusy ? <LoaderCircle size={15} className="spin" /> : <Sparkles size={15} />}
              {aiBusy ? "Menganalisis…" : "Jalankan Analisis AI"}
            </button>
          ) : (
            <span className="badge neutral">AI analisis dinonaktifkan untuk peran ini</span>
          )}
        </div>
        <div className="grade-selectors">
          <label>
            Paket pendidikan
            <select value={program} onChange={e => { setProgram(e.target.value); setClassroom(""); setSubject(""); }}>
              <option value="">Semua paket</option>
              {programs.map(p => <option key={p} value={p}>Paket {p}</option>)}
            </select>
          </label>
          <label>
            Rombongan belajar
            <select value={classroomId} onChange={e => { setClassroom(e.target.value); setSubject(""); }}>
              <option value="">Semua rombel</option>
              {activeClasses.filter(c => !program || c.program === program).map(c => <option key={c.id} value={c.id}>{c.name} · Paket {c.program}</option>)}
            </select>
          </label>
          <label>
            Mata pelajaran
            <select value={subjectId} onChange={e => setSubject(e.target.value)}>
              <option value="">Semua mata pelajaran</option>
              {activeSubjects.filter(s => (!program || s.program === program) && (!classroomId || activeClasses.find(c => c.id === classroomId)?.program === s.program)).map(s => (
                <option key={s.id} value={s.id}>{s.name} · Paket {s.program}</option>
              ))}
            </select>
          </label>
        </div>
        {aiError && <div className="field-note" style={{ margin: "0 22px 14px", color: "#b91c1c" }}>{aiError}</div>}
      </section>

      <section className="metrics">
        <article className="metric card">
          <div className="metric-top"><span>Rerata nilai</span><span className="metric-icon blue"><TrendingUp size={20} /></span></div>
          <strong>{avgScore !== null ? scoreDisplay(avgScore) : "—"}</strong>
          <small>{medianScore !== null ? `Median ${scoreDisplay(medianScore)} · Rentang ${scoreDisplay(minScore)}–${scoreDisplay(maxScore)}` : "Belum ada nilai terisi"}</small>
        </article>
        <article className="metric card">
          <div className="metric-top"><span>Penguasaan ≥ 70</span><span className="metric-icon green"><CheckCircle2 size={20} /></span></div>
          <strong>{masteryPct}%</strong>
          <small>{highCount} sangat baik · {midCount} baik · {lowCount} perlu pendampingan</small>
        </article>
        <article className="metric card">
          <div className="metric-top"><span>Keterisian nilai</span><span className="metric-icon purple"><ClipboardCheck size={20} /></span></div>
          <strong>{scoredGrades.length}/{expectedSlots}</strong>
          <small>Target pengisian nilai pada cakupan semester aktif</small>
        </article>
        <article className="metric card">
          <div className="metric-top"><span>Perlu pendampingan</span><span className="metric-icon amber"><AlertTriangle size={20} /></span></div>
          <strong>{atRiskRows.length}</strong>
          <small>Dari {scopedStudents.length} warga belajar pada cakupan</small>
        </article>
      </section>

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
          </div>
        </section>
      )}

      <section className="card">
        <div className="card-heading">
          <div>
            <h2>Distribusi &amp; rincian hasil belajar</h2>
            <p>Sebaran capaian nilai, ketercapaian Tujuan Pembelajaran (TP), dan deteksi dini warga belajar</p>
          </div>
          <span className="round-icon"><BarChart3 size={17} /></span>
        </div>

        {scopedGrades.length > 0 && (
          <ScoreDistributionChart scores={scopedGrades.map(g => g.score)} />
        )}

        <div className="subtab-bar">
          <button type="button" className={`subtab-btn ${tab === "subjects" ? "active" : ""}`} onClick={() => setTab("subjects")}>
            Capaian per Mapel ({subjectRows.length})
          </button>
          <button type="button" className={`subtab-btn ${tab === "objectives" ? "active" : ""}`} onClick={() => setTab("objectives")}>
            Ketercapaian TP ({objectiveRows.length})
          </button>
          <button type="button" className={`subtab-btn ${tab === "atRisk" ? "active" : ""}`} onClick={() => setTab("atRisk")}>
            Deteksi Dini Pendampingan ({atRiskRows.length})
          </button>
        </div>

        {tab === "subjects" && (
          <div className="table-scroll">
            <table className="responsive-table">
              <thead>
                <tr>
                  <th>Mata pelajaran</th>
                  <th>Rerata</th>
                  <th>≥ 85 / 70–84 / &lt; 70</th>
                  <th>Nilai terisi</th>
                  <th>Deskripsi</th>
                  <th>TP</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {subjectPager.paged.map(row => (
                  <tr key={row.subject.id}>
                    <td data-label="Mapel">
                      <strong>{row.subject.name}</strong>
                      <small className="cell-sub">Paket {row.subject.program} · {row.subject.group} · {row.subject.skk} SKK</small>
                    </td>
                    <td data-label="Rerata"><span className="score-value">{row.avg !== null ? scoreDisplay(row.avg) : "—"}</span></td>
                    <td data-label="Sebaran">
                      <span className="badge green">{row.high}</span>{" "}
                      <span className="badge blue">{row.mid}</span>{" "}
                      <span className={`badge ${row.low > 0 ? "amber" : "neutral"}`}>{row.low}</span>
                    </td>
                    <td data-label="Nilai">{row.filledCount}/{row.eligibleCount}</td>
                    <td data-label="Deskripsi">{row.descCount}/{row.eligibleCount}</td>
                    <td data-label="TP">{row.tpCount}</td>
                    <td data-label="Aksi">
                      <button type="button" className="text-button" onClick={() => onOpenGrades(classroomId || scopedClasses.find(c => c.program === row.subject.program)?.id || "", row.subject.id)}>
                        Nilai <ArrowRight size={13} />
                      </button>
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
            <div className="grade-context-bar" style={{ marginTop: 12 }}>
              <div className="grade-context-meta">
                <span>Pendekatan Pembelajaran Mendalam:</span>
                <span>Memahami: <strong>{expCounts.Memahami} TP</strong></span>
                <span>Mengaplikasi: <strong>{expCounts.Mengaplikasi} TP</strong></span>
                <span>Merefleksi: <strong>{expCounts.Merefleksi} TP</strong></span>
              </div>
            </div>
            <div className="table-scroll">
              <table className="responsive-table">
                <thead>
                  <tr>
                    <th>Kode &amp; Mapel</th>
                    <th>Tujuan Pembelajaran</th>
                    <th>Pengalaman</th>
                    <th>Tercapai Optimal (T)</th>
                    <th>Perlu Peningkatan (R)</th>
                  </tr>
                </thead>
                <tbody>
                  {objectivePager.paged.map(row => (
                    <tr key={row.objective.id}>
                      <td data-label="Kode">
                        <code>{row.objective.code}</code>
                        <small className="cell-sub">{row.subjectName}</small>
                      </td>
                      <td data-label="TP" className="description-cell">{row.objective.description}</td>
                      <td data-label="Pengalaman">
                        <span className={`badge ${row.objective.experience === "Memahami" ? "blue" : row.objective.experience === "Mengaplikasi" ? "green" : "purple"}`}>
                          {row.objective.experience}
                        </span>
                      </td>
                      <td data-label="Optimal (T)"><span className="badge green">{row.achievedCount} warga</span></td>
                      <td data-label="Perlu penguatan (R)"><span className={`badge ${row.needCount > 0 ? "amber" : "neutral"}`}>{row.needCount} warga</span></td>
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
            <table className="responsive-table">
              <thead>
                <tr>
                  <th>Warga belajar</th>
                  <th>Rombel</th>
                  <th>Rerata</th>
                  <th>Indikator perhatian</th>
                </tr>
              </thead>
              <tbody>
                {atRiskPager.paged.map(row => (
                  <tr key={row.student.id}>
                    <td data-label="Warga belajar"><strong>{row.student.name}</strong><small className="cell-sub">{row.student.nisn || "NISN kosong"}</small></td>
                    <td data-label="Rombel">{className(row.student.classroomId)}</td>
                    <td data-label="Rerata"><span className="score-value">{row.avg !== null ? scoreDisplay(row.avg) : "—"}</span></td>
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

      <StudentDevelopmentPanel data={data} />
    </div>
  );
}
