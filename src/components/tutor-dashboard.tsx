"use client";
import { useState } from "react";
import { AlertTriangle, ArrowRight, Award, BarChart3, BookMarked, BookOpen, CalendarCheck, CheckCircle2, ClipboardCheck, FileCheck2, FileSpreadsheet, FileText, GraduationCap, Printer, Sparkles, TrendingDown, TrendingUp } from "lucide-react";
import type { Boot, Classroom, Student, Subject } from "@/lib/types";
import { canTeach, formatPersonName, mappedSubjects, matchesObjectivePhase, scoreDisplay } from "@/lib/domain";
import { compareSubjectOrder } from "@/lib/referensi";
import { ScoreDistributionChart } from "./charts";
import { TablePaginationBar, useTablePagination } from "./table-pagination";

export type HomeroomStartTab = "attendance" | "extracurricular" | "cocurricular" | "notes";

export function TutorDashboard({
  data,
  semester,
  activeClasses,
  activeStudents,
  activeSubjects,
  activeReports,
  waliClasses,
  onOpenObjectives,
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
  onOpenGrades: (classroomId: string, subjectId: string) => void;
  onOpenAnalytics: () => void;
  onOpenHomeroom: (classroomId: string, tab: HomeroomStartTab) => void;
  onOpenReports: (classroomId: string) => void;
  onOpenPrint: (classroomId: string, mode: "report" | "supplement" | "leger") => void;
}) {
  const [selectedWaliClassId, setSelectedWaliClassId] = useState(waliClasses[0]?.id || "");
  const effectiveWaliClass = waliClasses.find(c => c.id === selectedWaliClassId) || waliClasses[0];

  // Hitung daftar pasangan Rombel x Mapel yang benar-benar diampu tutor ini
  const teachingSlots: {
    classroom: Classroom;
    subject: Subject;
    students: Student[];
    tpCount: number;
    sumatifCount: number;
    formatifCount: number;
    filledCount: number;
    avgScore: number | null;
    pct: number;
  }[] = [];

  for (const c of activeClasses) {
    const subjects = mappedSubjects(activeSubjects, c, data.classMappings[c.id]).sort((a, b) => compareSubjectOrder(a, b, c.phase));
    for (const s of subjects) {
      if (!canTeach(data.user, s, c, data.assignments)) continue;
      const members = activeStudents.filter(st => st.classroomId === c.id);
      const grades = members
        .map(st => data.grades.find(g => g.studentId === st.id && g.subjectId === s.id && g.semester === semester))
        .filter((g): g is NonNullable<typeof g> => Boolean(g));
      const filledCount = grades.filter(g => g.score !== null && g.description.trim()).length;
      const scores = grades.map(g => g.score).filter((v): v is number => v !== null);
      const avgScore = scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 100) / 100 : null;
      const assessments = data.assessments.filter(a => a.classroomId === c.id && a.subjectId === s.id);
      teachingSlots.push({
        classroom: c,
        subject: s,
        students: members,
        tpCount: data.objectives.filter(o => o.subjectId === s.id && matchesObjectivePhase(o.phase, c.phase)).length,
        sumatifCount: assessments.filter(a => a.type === "Sumatif").length,
        formatifCount: assessments.filter(a => a.type === "Formatif").length,
        filledCount,
        avgScore,
        pct: members.length ? Math.round((filledCount / members.length) * 100) : 0
      });
    }
  }

  const teachingSubjectIds = new Set(teachingSlots.map(t => t.subject.id));
  const totalSkk = teachingSlots.reduce((total, slot) => total + slot.subject.skk, 0);
  const totalExpected = teachingSlots.reduce((n, t) => n + t.students.length, 0);
  const totalFilled = teachingSlots.reduce((n, t) => n + t.filledCount, 0);
  const overallPct = totalExpected ? Math.round((totalFilled / totalExpected) * 100) : 0;
  const totalTp = data.objectives.filter(o => teachingSlots.some(slot =>
    slot.subject.id === o.subjectId && matchesObjectivePhase(o.phase, slot.classroom.phase)
  )).length;

  const allScores = teachingSlots.flatMap(t =>
    t.students.map(st => data.grades.find(g => g.studentId === st.id && g.subjectId === t.subject.id && g.semester === semester)?.score ?? null)
  );
  const numericScores = allScores.filter((v): v is number => v !== null);
  const overallAvg = numericScores.length ? Math.round((numericScores.reduce((a, b) => a + b, 0) / numericScores.length) * 100) / 100 : null;
  const lowCount = numericScores.filter(v => v < 70).length;

  // Data Pemantauan Perkembangan Wali Kelas untuk rombel perwalian terpilih
  const waliSubjects = effectiveWaliClass
    ? mappedSubjects(activeSubjects, effectiveWaliClass, data.classMappings[effectiveWaliClass.id])
    : [];
  const waliRoster = effectiveWaliClass
    ? activeStudents
        .filter(s => s.classroomId === effectiveWaliClass.id)
        .sort((a, b) => a.name.localeCompare(b.name, "id", { sensitivity: "base" }))
    : [];

  const waliProgressRows = waliRoster.map(st => {
    const stGrades = waliSubjects.map(m =>
      data.grades.find(g => g.studentId === st.id && g.subjectId === m.id && g.semester === semester)
    );
    const filledGrades = stGrades.filter(g => g && g.score !== null && g.description.trim()).length;
    const nums = stGrades.map(g => g?.score ?? null).filter((v): v is number => v !== null);
    const avg = nums.length ? Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 100) / 100 : null;
    // Bandingkan dengan rapor terbit semester sebelumnya bila ada
    const prevReport = data.reports
      .filter(r => r.studentId === st.id && r.status === "PUBLISHED" && r.semester !== semester)
      .sort((a, b) => b.semester.localeCompare(a.semester, "id") || b.revision - a.revision)[0];
    const prevNums = prevReport ? prevReport.snapshot.grades.map(g => g.score).filter((v): v is number => v !== null) : [];
    const prevAvg = prevNums.length ? Math.round((prevNums.reduce((a, b) => a + b, 0) / prevNums.length) * 100) / 100 : null;
    const trend = avg !== null && prevAvg !== null ? Math.round((avg - prevAvg) * 100) / 100 : null;
    const hr = data.homeroom.find(h => h.studentId === st.id && h.semester === semester);
    const published = activeReports.some(r => r.studentId === st.id && r.status === "PUBLISHED");
    const needsSupport = (avg !== null && avg < 70) || (hr?.absent ?? 0) >= 3;
    return {
      student: st,
      filledGrades,
      totalSubjects: waliSubjects.length,
      avg,
      trend,
      sick: hr?.sick ?? 0,
      permitted: hr?.permitted ?? 0,
      absent: hr?.absent ?? 0,
      hasCocurricular: Boolean(hr?.cocurricular?.trim()),
      hasNote: Boolean(hr?.note?.trim()),
      published,
      needsSupport
    };
  });

  const waliAllScores = waliRoster.flatMap(st =>
    waliSubjects.map(m => data.grades.find(g => g.studentId === st.id && g.subjectId === m.id && g.semester === semester)?.score ?? null)
  );
  const waliNumericScores = waliAllScores.filter((v): v is number => v !== null);
  const waliClassAvg = waliNumericScores.length
    ? Math.round((waliNumericScores.reduce((a, b) => a + b, 0) / waliNumericScores.length) * 100) / 100
    : null;
  const waliMasteryPct = waliNumericScores.length
    ? Math.round((waliNumericScores.filter(v => v >= 70).length / waliNumericScores.length) * 100)
    : 0;
  const waliSupportCount = waliProgressRows.filter(r => r.needsSupport).length;
  const waliCocurricularCount = waliProgressRows.filter(r => r.hasCocurricular).length;
  const waliNotedCount = waliProgressRows.filter(r => r.hasNote).length;
  const waliPublishedCount = waliProgressRows.filter(r => r.published).length;

  const waliPager = useTablePagination(waliProgressRows, 10);
  const slotsPager = useTablePagination(teachingSlots, 10);
  const displayName = formatPersonName(data.user);

  return (
    <div className="stack">
      {/* 1. HERO STRIP TUTOR / WALI KELAS */}
      <section className="card tutor-hero">
        <div className="tutor-hero-main">
          <div className="button-group" style={{ marginBottom: 6 }}>
            {data.user.role === "wali" ? (
              <span className="badge green"><GraduationCap size={12} />Wali Kelas</span>
            ) : (
              <span className="badge blue"><BookOpen size={12} />Tutor Pengampu</span>
            )}
            {waliClasses.length > 0 && (
              <span className="badge green"><GraduationCap size={12} />Perwalian: {waliClasses.map(c => c.name).join(", ")}</span>
            )}
            <span className="badge neutral">{semester}</span>
          </div>
          <h2>{data.user.role === "wali" ? `Dashboard Wali Kelas · ${displayName}` : `Ruang Mengajar ${displayName}`}</h2>
          <p className="muted">
            {teachingSlots.length > 0
              ? `${teachingSlots.length} penugasan kelas-mapel · ${totalSkk} SKK beban ajar · ${totalExpected} target penilaian warga belajar`
              : `${waliClasses.length} rombel perwalian · ${waliRoster.length} warga belajar dipantau pada semester ${semester}`}
          </p>
        </div>
        <div className="button-group">
          {teachingSlots[0] && (
            <button type="button" className="button primary" onClick={() => onOpenGrades(teachingSlots[0].classroom.id, teachingSlots[0].subject.id)}>
              <ClipboardCheck size={15} />Mulai Input Nilai
            </button>
          )}
          {effectiveWaliClass && !teachingSlots[0] && (
            <button type="button" className="button primary" onClick={() => onOpenHomeroom(effectiveWaliClass.id, "cocurricular")}>
              <FileCheck2 size={15} />Kelola Data Wali Kelas
            </button>
          )}
          <button type="button" className="button secondary" onClick={onOpenAnalytics}>
            <BarChart3 size={15} />Analisis Data
          </button>
        </div>
      </section>

      {/* 2. METRIK RINGKAS TUTOR (bila memiliki penugasan mengajar) */}
      {teachingSlots.length > 0 && (
        <section className="metrics" style={{ marginBottom: 0 }}>
          <article className="metric card">
            <div className="metric-top"><span>Beban Mengajar</span><span className="metric-icon blue"><BookOpen size={19} /></span></div>
            <strong>{teachingSlots.length}</strong>
            <small>{teachingSubjectIds.size} mapel · {totalSkk} SKK</small>
          </article>
          <article className="metric card">
            <div className="metric-top"><span>Tujuan Pembelajaran</span><span className="metric-icon purple"><BookMarked size={19} /></span></div>
            <strong>{totalTp}</strong>
            <small>TP siap checklist rapor</small>
          </article>
          <article className="metric card">
            <div className="metric-top"><span>Progres Penilaian</span><span className="metric-icon amber"><ClipboardCheck size={19} /></span></div>
            <strong>{overallPct}%</strong>
            <small>{totalFilled} dari {totalExpected} nilai + deskripsi</small>
          </article>
          <article className="metric card">
            <div className="metric-top"><span>Rerata Capaian</span><span className="metric-icon green"><Sparkles size={19} /></span></div>
            <strong>{overallAvg !== null ? scoreDisplay(overallAvg) : "—"}</strong>
            <small>{lowCount > 0 ? `${lowCount} nilai <70 perlu pendampingan` : "Capaian dalam jalur baik"}</small>
          </article>
        </section>
      )}

      {/* 3. DASHBOARD PEMANTAUAN PERKEMBANGAN WALI KELAS */}
      {waliClasses.length > 0 && effectiveWaliClass && (
        <section className="card wali-special-card">
          <div className="card-heading">
            <div>
              <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <GraduationCap size={18} />Pemantauan Perkembangan Wali Kelas · {effectiveWaliClass.name}
              </h2>
              <p>Pantau capaian nilai lintas mapel, kehadiran, kokurikuler, catatan wali, hingga cetak rapor &amp; leger rombel perwalian Anda</p>
            </div>
            <div className="button-group">
              {waliClasses.length > 1 && (
                <select
                  aria-label="Pilih rombel perwalian"
                  value={effectiveWaliClass.id}
                  onChange={e => setSelectedWaliClassId(e.target.value)}
                  style={{ width: "auto", minWidth: 160 }}
                >
                  {waliClasses.map(wc => (
                    <option key={wc.id} value={wc.id}>{wc.name} · Paket {wc.program}</option>
                  ))}
                </select>
              )}
              <span className={`badge ${waliPublishedCount === waliRoster.length && waliRoster.length > 0 ? "green" : "amber"}`}>
                {waliPublishedCount}/{waliRoster.length} rapor terbit
              </span>
            </div>
          </div>

          <div className="form-panel stack" style={{ gap: 14 }}>
            <div className="metrics" style={{ marginBottom: 0 }}>
              <article className="metric card">
                <div className="metric-top"><span>Rerata Kelas</span><span className="metric-icon blue"><TrendingUp size={18} /></span></div>
                <strong>{waliClassAvg !== null ? scoreDisplay(waliClassAvg) : "—"}</strong>
                <small>Ketuntasan ≥ 70: {waliMasteryPct}%</small>
              </article>
              <article className="metric card">
                <div className="metric-top"><span>Perlu Pendampingan</span><span className="metric-icon amber"><AlertTriangle size={18} /></span></div>
                <strong>{waliSupportCount}</strong>
                <small>Siswa rerata &lt; 70 atau alpha ≥ 3</small>
              </article>
              <article className="metric card">
                <div className="metric-top"><span>Kokurikuler &amp; Catatan</span><span className="metric-icon purple"><FileCheck2 size={18} /></span></div>
                <strong>{waliNotedCount}/{waliRoster.length}</strong>
                <small>Kokurikuler terisi: {waliCocurricularCount}/{waliRoster.length}</small>
              </article>
              <article className="metric card">
                <div className="metric-top"><span>Rapor Siap Cetak</span><span className="metric-icon green"><CheckCircle2 size={18} /></span></div>
                <strong>{waliPublishedCount}/{waliRoster.length}</strong>
                <small>{waliSubjects.length} mapel pada Paket {effectiveWaliClass.program}</small>
              </article>
            </div>

            <div className="wali-quick-actions">
              <button type="button" className="button tiny secondary" onClick={() => onOpenHomeroom(effectiveWaliClass.id, "attendance")}>
                <CalendarCheck size={14} />Kehadiran
              </button>
              <button type="button" className="button tiny secondary" onClick={() => onOpenHomeroom(effectiveWaliClass.id, "extracurricular")}>
                <Award size={14} />Ekstrakurikuler
              </button>
              <button type="button" className="button tiny secondary" onClick={() => onOpenHomeroom(effectiveWaliClass.id, "cocurricular")}>
                <Sparkles size={14} />Kokurikuler &amp; 8 DPL
              </button>
              <button type="button" className="button tiny secondary" onClick={() => onOpenHomeroom(effectiveWaliClass.id, "notes")}>
                <FileCheck2 size={14} />Catatan Wali &amp; Kenaikan
              </button>
              <button type="button" className="button tiny primary" onClick={() => onOpenReports(effectiveWaliClass.id)}>
                <CheckCircle2 size={14} />Status &amp; Generate Rapor
              </button>
              <button type="button" className="button tiny secondary" onClick={onOpenAnalytics}>
                <BarChart3 size={14} />Analisis Data
              </button>
              <button type="button" className="button tiny secondary" onClick={() => onOpenPrint(effectiveWaliClass.id, "report")}>
                <Printer size={14} />Cetak Rapor
              </button>
              <button type="button" className="button tiny secondary" onClick={() => onOpenPrint(effectiveWaliClass.id, "supplement")}>
                <FileText size={14} />Pelengkap Rapor
              </button>
              <button type="button" className="button tiny secondary" onClick={() => onOpenPrint(effectiveWaliClass.id, "leger")}>
                <FileSpreadsheet size={14} />Leger Kelas
              </button>
            </div>

            {waliProgressRows.length > 0 && (
              <>
                <div className="table-scroll">
                  <table className="responsive-table ta-table">
                    <thead>
                      <tr>
                        <th style={{ width: 46 }}>No</th>
                        <th>Nama Siswa</th>
                        <th>Mapel Terisi</th>
                        <th>Rerata</th>
                        <th>Tren</th>
                        <th>S / I / A</th>
                        <th>Kokurikuler</th>
                        <th>Catatan Wali</th>
                        <th>Status Rapor</th>
                      </tr>
                    </thead>
                    <tbody>
                      {waliPager.paged.map((row, idx) => (
                        <tr key={row.student.id}>
                          <td data-label="No" className="ta-no-cell">{waliPager.startIdx + idx + 1}</td>
                          <td data-label="Nama Siswa">
                            <strong>{row.student.name}</strong>
                            <small className="cell-sub">{row.student.nisn || "NISN kosong"}{row.needsSupport ? " · Perlu pendampingan" : ""}</small>
                          </td>
                          <td data-label="Mapel Terisi">
                            <span className={`badge ${row.filledGrades === row.totalSubjects && row.totalSubjects > 0 ? "green" : "amber"}`}>
                              {row.filledGrades}/{row.totalSubjects}
                            </span>
                          </td>
                          <td data-label="Rerata">
                            <span className="score-value">{row.avg !== null ? scoreDisplay(row.avg) : "—"}</span>
                          </td>
                          <td data-label="Tren">
                            {row.trend === null ? (
                              <span className="muted">—</span>
                            ) : (
                              <span className={`badge ${row.trend >= 0 ? "green" : "amber"}`}>
                                {row.trend >= 0 ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                                {row.trend > 0 ? "+" : ""}{scoreDisplay(row.trend)}
                              </span>
                            )}
                          </td>
                          <td data-label="S / I / A">{row.sick} / {row.permitted} / {row.absent}</td>
                          <td data-label="Kokurikuler">
                            <span className={`badge ${row.hasCocurricular ? "green" : "neutral"}`}>
                              {row.hasCocurricular ? "Terisi" : "Kosong"}
                            </span>
                          </td>
                          <td data-label="Catatan Wali">
                            <span className={`badge ${row.hasNote ? "green" : "amber"}`}>
                              {row.hasNote ? "Siap" : "Belum"}
                            </span>
                          </td>
                          <td data-label="Status Rapor">
                            <span className={`badge ${row.published ? "green" : "neutral"}`}>
                              {row.published ? "Terbit" : "Draf"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <TablePaginationBar
                  total={waliPager.total}
                  page={waliPager.page}
                  pageSize={waliPager.pageSize}
                  onPageChange={waliPager.setPage}
                  onPageSizeChange={waliPager.setPageSize}
                  label="siswa perwalian"
                />
              </>
            )}

            {waliNumericScores.length > 0 && !numericScores.length && (
              <ScoreDistributionChart scores={waliAllScores} />
            )}
          </div>
        </section>
      )}

      {/* 4. DAFTAR PENUGASAN MENGAJAR PER ROMBEL & MAPEL */}
      {(teachingSlots.length > 0 || data.user.role !== "wali") && (
        <section className="card">
          <div className="card-heading">
            <div>
              <h2>Kelas &amp; Mata Pelajaran yang Anda Ampu</h2>
              <p>Pilih kelas dan mata pelajaran untuk mengelola Tujuan Pembelajaran (TP) dan Input Nilai Rapor</p>
            </div>
            <span className="badge blue">{teachingSlots.length} penugasan</span>
          </div>

          {teachingSlots.length ? (
            <div className="table-scroll">
              <table className="responsive-table ta-table">
                <thead>
                  <tr>
                    <th>Mata Pelajaran</th>
                    <th>Rombel / Paket</th>
                    <th>SKK (Beban Belajar)</th>
                    <th>Tujuan Pembelajaran</th>
                    <th>Progres Nilai</th>
                    <th>Rerata</th>
                    <th>Aksi Cepat</th>
                  </tr>
                </thead>
                <tbody>
                  {slotsPager.paged.map(slot => (
                    <tr key={`${slot.classroom.id}-${slot.subject.id}`}>
                      <td data-label="Mapel">
                        <strong>{slot.subject.reportName || slot.subject.name}</strong>
                        <small className="cell-sub">{slot.subject.code} · {slot.subject.group}</small>
                      </td>
                      <td data-label="Rombel">
                        <strong>{slot.classroom.name}</strong>
                        <small className="cell-sub">Paket {slot.classroom.program} · {slot.students.length} warga</small>
                      </td>
                      <td data-label="SKK (Beban Belajar)">{slot.subject.skk}</td>
                      <td data-label="TP">
                        <span className="badge neutral">{slot.tpCount} TP</span>
                      </td>
                      <td data-label="Progres">
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <div className="progress-track" style={{ minWidth: 72 }}><span style={{ width: `${slot.pct}%` }} /></div>
                          <strong>{slot.filledCount}/{slot.students.length}</strong>
                        </div>
                      </td>
                      <td data-label="Rerata"><span className="score-value">{slot.avgScore !== null ? scoreDisplay(slot.avgScore) : "—"}</span></td>
                      <td data-label="Aksi">
                        <div className="row-actions">
                          <button type="button" className="button tiny secondary" onClick={() => onOpenObjectives(slot.classroom.id, slot.subject.id)}>TP</button>
                          <button type="button" className="button tiny primary" onClick={() => onOpenGrades(slot.classroom.id, slot.subject.id)}>
                            Input Nilai <ArrowRight size={12} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <TablePaginationBar total={slotsPager.total} page={slotsPager.page} pageSize={slotsPager.pageSize} onPageChange={slotsPager.setPage} onPageSizeChange={slotsPager.setPageSize} label="penugasan" />
            </div>
          ) : (
            <div className="empty">
              <div className="empty-icon"><BookOpen size={26} strokeWidth={1.5} /></div>
              <h3>Belum ada penugasan mengajar pada semester ini</h3>
              <p>Hubungi Administrator PKBM untuk menetapkan penugasan mata pelajaran atau rombel Anda pada semester {semester}.</p>
            </div>
          )}
        </section>
      )}

      {/* 5. DISTRIBUSI NILAI MAPEL DIAMPU */}
      {numericScores.length > 0 && (
        <section className="card">
          <div className="card-heading">
            <div>
              <h2>Sebaran Nilai Mapel yang Diampu</h2>
              <p>Distribusi capaian seluruh warga belajar pada mata pelajaran Anda semester {semester}</p>
            </div>
            <button type="button" className="text-button" onClick={onOpenAnalytics}>Analisis lengkap <ArrowRight size={13} /></button>
          </div>
          <ScoreDistributionChart scores={allScores} />
        </section>
      )}
    </div>
  );
}
