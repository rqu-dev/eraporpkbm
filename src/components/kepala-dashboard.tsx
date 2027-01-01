"use client";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  FolderOpen,
  GraduationCap,
  LayoutGrid,
  Printer,
  Sparkles,
  TrendingUp,
  Users
} from "lucide-react";
import type { Boot, Classroom, Grade, Report, Student, Subject } from "@/lib/types";
import { matchesObjectivePhase, scoreDisplay } from "@/lib/domain";
import { ReportStatusDonut } from "./charts";
import { PbdDashboardCard } from "./pbd-dashboard-card";

type KepalaTab = "overview" | "learning" | "grading" | "rombel";

export function KepalaDashboard({
  data,
  semester,
  programs,
  activeClasses,
  activeStudents,
  activeSubjects,
  activeGrades,
  activeReports,
  mappedIdsFor,
  classroomOfStudent,
  onNavigate,
  onOpenClassReports,
  onOpenClassPrint
}: {
  data: Boot;
  semester: string;
  programs: string[];
  activeClasses: Classroom[];
  activeStudents: Student[];
  activeSubjects: Subject[];
  activeGrades: Grade[];
  activeReports: Report[];
  mappedIdsFor: (classroomId: string) => Set<string>;
  classroomOfStudent: Map<string, string>;
  onNavigate: (view: string) => void;
  onOpenClassReports: (classroomId: string) => void;
  onOpenClassPrint: (classroomId: string) => void;
}) {
  const [tab, setTab] = useState<KepalaTab>("overview");

  const stats = useMemo(() => {
    const studentIds = new Set(activeStudents.map(s => s.id));
    const maleCount = activeStudents.filter(s => s.gender === "L").length;
    const femaleCount = activeStudents.filter(s => s.gender === "P").length;
    const activeTutors = data.users.filter(u => u.active && ["tutor", "wali"].includes(u.role)).length;

    // Grading stats
    const expectedCount = activeStudents.reduce((n, s) => n + mappedIdsFor(s.classroomId).size, 0);
    const filledCount = activeGrades.length;
    const completionPct = expectedCount ? Math.min(100, Math.round((filledCount / expectedCount) * 100)) : 0;
    const validScores = activeGrades.map(g => g.score).filter((v): v is number => v !== null && Number.isFinite(v));
    const avgScore = validScores.length ? Math.round((validScores.reduce((a, b) => a + b, 0) / validScores.length) * 10) / 10 : null;
    const masteryPct = validScores.length ? Math.round((validScores.filter(v => v >= 70).length / validScores.length) * 100) : 0;
    const midtermCount = (data.midtermGrades || []).filter(g => g.semester === semester && studentIds.has(g.studentId) && g.score !== null).length;

    const publishedIds = new Set(activeReports.filter(r => r.status === "PUBLISHED").map(r => r.studentId));
    const publishedCount = activeStudents.filter(s => publishedIds.has(s.id)).length;
    const publishedPct = activeStudents.length ? Math.round((publishedCount / activeStudents.length) * 100) : 0;

    const reportCounts = activeStudents.reduce(
      (acc, s) => {
        const rev = data.revisions?.[s.id];
        const rep = activeReports.filter(r => r.studentId === s.id).sort((a, b) => b.revision - a.revision)[0];
        if (rev) acc.revision++;
        else if (!rep) acc.draft++;
        else if (rep.status === "PUBLISHED") acc.published++;
        else if (rep.status === "REVIEWED") acc.reviewed++;
        else acc.submitted++;
        return acc;
      },
      { published: 0, reviewed: 0, submitted: 0, revision: 0, draft: 0 }
    );

    // Learning monitoring stats
    const totalTp = data.objectives.filter(o => activeSubjects.some(s => s.id === o.subjectId)).length;
    const plans = (data.lessonPlans || []).filter(p => p.semester === semester);
    const sessions = (data.attendanceSessions || []).filter(a => a.semester === semester);
    const media = (data.learningMedia || []).filter(m => m.semester === semester);
    const mediaPublished = media.filter(m => m.publishedToStudent).length;

    const homeroomNoted = activeStudents.filter(s => data.homeroom.some(h => h.studentId === s.id && h.semester === semester && h.note.trim())).length;

    // Per-class executive matrix
    const classRows = activeClasses
      .map(c => {
        const members = activeStudents.filter(s => s.classroomId === c.id);
        const subjIds = mappedIdsFor(c.id);
        const exp = members.length * subjIds.size;
        const cGrades = activeGrades.filter(g => classroomOfStudent.get(g.studentId) === c.id);
        const cScores = cGrades.map(g => g.score).filter((v): v is number => v !== null);
        const cAvg = cScores.length ? Math.round((cScores.reduce((a, b) => a + b, 0) / cScores.length) * 10) / 10 : null;
        const gradePct = exp ? Math.min(100, Math.round((cGrades.length / exp) * 100)) : 0;
        const pub = members.filter(s => publishedIds.has(s.id)).length;
        const cTp = data.objectives.filter(o => subjIds.has(o.subjectId) && matchesObjectivePhase(o.phase, c.phase)).length;
        const cPlans = plans.filter(p => p.classroomId === c.id).length;
        const cSessions = sessions.filter(a => a.classroomId === c.id).length;
        const cMedia = media.filter(m => m.classroomId === c.id).length;
        const wali = data.users.find(u => u.id === c.waliId);
        const needsAttention = members.length > 0 && (gradePct < 100 || pub < members.length || cPlans === 0);
        return {
          classroom: c,
          waliName: wali?.name || "Belum ditetapkan",
          members: members.length,
          subjects: subjIds.size,
          gradePct,
          avgScore: cAvg,
          pub,
          tpCount: cTp,
          planCount: cPlans,
          sessionCount: cSessions,
          mediaCount: cMedia,
          needsAttention
        };
      })
      .sort((a, b) => a.classroom.name.localeCompare(b.classroom.name, "id", { numeric: true }));

    const attentionCount = classRows.filter(r => r.needsAttention).length;

    return {
      maleCount,
      femaleCount,
      activeTutors,
      expectedCount,
      filledCount,
      completionPct,
      avgScore,
      masteryPct,
      midtermCount,
      publishedCount,
      publishedPct,
      reportCounts,
      totalTp,
      planCount: plans.length,
      sessionCount: sessions.length,
      mediaCount: media.length,
      mediaPublished,
      homeroomNoted,
      classRows,
      attentionCount
    };
  }, [data, semester, activeClasses, activeStudents, activeSubjects, activeGrades, activeReports, mappedIdsFor, classroomOfStudent]);

  return (
    <div className="adm-root">
      {/* Compact Executive Tab Bar */}
      <div className="adm-tabbar-wrap">
        <nav className="adm-tabs" role="tablist" aria-label="Monitoring Kepala PKBM">
          <button type="button" role="tab" aria-selected={tab === "overview"} className={tab === "overview" ? "is-active" : ""} onClick={() => setTab("overview")}>
            <LayoutGrid size={14} /><span>Ringkasan</span>
          </button>
          <button type="button" role="tab" aria-selected={tab === "learning"} className={tab === "learning" ? "is-active" : ""} onClick={() => setTab("learning")}>
            <BookOpen size={14} /><span>Pembelajaran</span>
          </button>
          <button type="button" role="tab" aria-selected={tab === "grading"} className={tab === "grading" ? "is-active" : ""} onClick={() => setTab("grading")}>
            <ClipboardCheck size={14} /><span>Penilaian</span>
          </button>
          <button type="button" role="tab" aria-selected={tab === "rombel"} className={tab === "rombel" ? "is-active" : ""} onClick={() => setTab("rombel")}>
            <GraduationCap size={14} /><span>Rombel</span>
            <em className={`adm-tab-badge${stats.attentionCount > 0 ? " is-warn" : ""}`}>{activeClasses.length}</em>
          </button>
        </nav>

        <div className="td-top-actions">
          <button type="button" className="button tiny primary" onClick={() => onNavigate("pbd")}>
            <TrendingUp size={13} />Rapor Pendidikan
          </button>
          <button type="button" className="button tiny secondary" onClick={() => onNavigate("reports")}>
            <FileCheck2 size={13} />Status Rapor
          </button>
          <button type="button" className="button tiny secondary" onClick={() => onNavigate("printReports")}>
            <Printer size={13} />Cetak
          </button>
        </div>
      </div>

      {/* TAB 1: RINGKASAN EKSEKUTIF */}
      {tab === "overview" && (
        <div className="adm-panel">
          <section className="adm-kpi-grid">
            <article className="adm-kpi">
              <div className="adm-kpi-top"><span>Warga Belajar</span><span className="adm-kpi-ic blue"><Users size={14} /></span></div>
              <strong className="adm-kpi-val">{activeStudents.length}</strong>
              <small className="adm-kpi-sub">{stats.maleCount}L / {stats.femaleCount}P · {activeClasses.length} rombel</small>
            </article>
            <article className="adm-kpi">
              <div className="adm-kpi-top"><span>Tutor Aktif</span><span className="adm-kpi-ic purple"><GraduationCap size={14} /></span></div>
              <strong className="adm-kpi-val">{stats.activeTutors}</strong>
              <small className="adm-kpi-sub">{programs.length ? programs.map(p => `Paket ${p}`).join(", ") : "—"}</small>
            </article>
            <button type="button" className="adm-kpi" onClick={() => setTab("learning")}>
              <div className="adm-kpi-top"><span>Perangkat RPP</span><span className="adm-kpi-ic indigo"><FolderOpen size={14} /></span></div>
              <strong className="adm-kpi-val">{stats.planCount}</strong>
              <small className="adm-kpi-sub">{stats.totalTp} TP · {stats.mediaCount} media</small>
            </button>
            <button type="button" className="adm-kpi" onClick={() => setTab("grading")}>
              <div className="adm-kpi-top"><span>Nilai Akhir</span><span className="adm-kpi-ic amber"><ClipboardCheck size={14} /></span></div>
              <strong className="adm-kpi-val">{stats.completionPct}%</strong>
              <div className="adm-mini-track"><span style={{ width: `${stats.completionPct}%`, background: stats.completionPct >= 100 ? "var(--green)" : "var(--amber)" }} /></div>
              <small className="adm-kpi-sub">Ø {stats.avgScore !== null ? scoreDisplay(stats.avgScore) : "—"} · ≥70: {stats.masteryPct}%</small>
            </button>
            <button type="button" className="adm-kpi" onClick={() => onNavigate("reports")}>
              <div className="adm-kpi-top"><span>Rapor Terbit</span><span className="adm-kpi-ic green"><CheckCircle2 size={14} /></span></div>
              <strong className="adm-kpi-val">{stats.publishedPct}%</strong>
              <div className="adm-mini-track"><span style={{ width: `${stats.publishedPct}%`, background: "var(--green)" }} /></div>
              <small className="adm-kpi-sub">{stats.publishedCount}/{activeStudents.length} warga</small>
            </button>
            <button type="button" className="adm-kpi" onClick={() => onNavigate("pbd")}>
              <div className="adm-kpi-top"><span>Mutu (PBD)</span><span className="adm-kpi-ic teal"><TrendingUp size={14} /></span></div>
              <strong className="adm-kpi-val" style={{ fontSize: 16 }}>RKT / RKAS</strong>
              <small className="adm-kpi-sub">Rapor Pendidikan → ARKAS</small>
            </button>
          </section>

          <div className="adm-two-col">
            <section className="card">
              <div className="card-heading">
                <div><h2>Status Penerbitan Rapor</h2><p>Ringkasan seluruh warga belajar semester ini.</p></div>
                <button type="button" className="text-button" onClick={() => onNavigate("reports")}>Detail <ArrowRight size={13} /></button>
              </div>
              {activeStudents.length ? (
                <div className="chart-panel"><ReportStatusDonut counts={stats.reportCounts} /></div>
              ) : (
                <p className="muted padded">Belum ada data siswa aktif.</p>
              )}
            </section>

            <section className="card">
              <div className="card-heading">
                <div><h2>Kesiapan Pembelajaran &amp; Mutu</h2><p>Pantauan dokumen guru dan kelengkapan wali.</p></div>
                <button type="button" className="text-button" onClick={() => setTab("learning")}>Pantau <ArrowRight size={13} /></button>
              </div>
              <div className="form-panel stack" style={{ gap: 10 }}>
                <div className="rom-progress">
                  <div className="rom-progress-head"><span>Jurnal &amp; Presensi Pertemuan</span><strong>{stats.sessionCount} sesi</strong></div>
                  <div className="progress-track"><span style={{ width: `${Math.min(100, stats.sessionCount ? 100 : 0)}%`, background: "var(--blue)" }} /></div>
                </div>
                <div className="rom-progress">
                  <div className="rom-progress-head"><span>Media Pembelajaran (Portal)</span><strong>{stats.mediaPublished}/{stats.mediaCount}</strong></div>
                  <div className="progress-track"><span style={{ width: `${stats.mediaCount ? Math.round((stats.mediaPublished / stats.mediaCount) * 100) : 0}%`, background: "var(--primary)" }} /></div>
                </div>
                <div className="rom-progress">
                  <div className="rom-progress-head"><span>Catatan Wali Kelas</span><strong>{stats.homeroomNoted}/{activeStudents.length}</strong></div>
                  <div className="progress-track"><span style={{ width: `${activeStudents.length ? Math.round((stats.homeroomNoted / activeStudents.length) * 100) : 0}%`, background: "var(--green)" }} /></div>
                </div>
                <div className="rom-progress">
                  <div className="rom-progress-head"><span>Nilai PTS Terisi</span><strong>{stats.midtermCount} slot</strong></div>
                  <div className="progress-track"><span style={{ width: `${stats.expectedCount ? Math.min(100, Math.round((stats.midtermCount / stats.expectedCount) * 100)) : 0}%`, background: "#6366f1" }} /></div>
                </div>
              </div>
            </section>
          </div>

          {stats.attentionCount > 0 && (
            <section className="card adm-attention-card">
              <div className="adm-attention-inline">
                <div className="adm-attention-head">
                  <AlertTriangle size={15} />
                  <strong>{stats.attentionCount} rombel memerlukan supervisi (nilai belum 100%, rapor belum terbit, atau RPP belum dibuat).</strong>
                </div>
                <button type="button" className="button tiny secondary" onClick={() => setTab("rombel")}>Lihat Rombel <ArrowRight size={13} /></button>
              </div>
            </section>
          )}

          <PbdDashboardCard onNavigate={onNavigate} />
        </div>
      )}

      {/* TAB 2: MONITORING PEMBELAJARAN */}
      {tab === "learning" && (
        <section className="card">
          <div className="rpt-head">
            <strong style={{ fontSize: 13.5 }}>Monitoring Perangkat &amp; Jurnal Pembelajaran</strong>
            <button type="button" className="button tiny secondary" onClick={() => onNavigate("teaching")}>
              <CalendarCheck size={13} />Buka Jurnal &amp; Presensi
            </button>
          </div>
          <div className="table-scroll">
            <table className="stu-table">
              <thead>
                <tr>
                  <th>Rombel</th>
                  <th>Wali Kelas</th>
                  <th style={{ textAlign: "center" }}>TP</th>
                  <th style={{ textAlign: "center" }}>RPP</th>
                  <th style={{ textAlign: "center" }}>Jurnal / Absen</th>
                  <th style={{ textAlign: "center" }}>Media</th>
                </tr>
              </thead>
              <tbody>
                {stats.classRows.map(r => (
                  <tr key={r.classroom.id}>
                    <td><strong>{r.classroom.name}</strong><small className="cell-sub">Paket {r.classroom.program} · {r.subjects} mapel</small></td>
                    <td>{r.waliName}</td>
                    <td style={{ textAlign: "center" }}><span className={`badge ${r.tpCount > 0 ? "green" : "amber"}`}>{r.tpCount}</span></td>
                    <td style={{ textAlign: "center" }}><span className={`badge ${r.planCount > 0 ? "green" : "amber"}`}>{r.planCount}</span></td>
                    <td style={{ textAlign: "center" }}><span className={`badge ${r.sessionCount > 0 ? "blue" : "neutral"}`}>{r.sessionCount}</span></td>
                    <td style={{ textAlign: "center" }}><span className={`badge ${r.mediaCount > 0 ? "blue" : "neutral"}`}>{r.mediaCount}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: MONITORING PENILAIAN */}
      {tab === "grading" && (
        <section className="card">
          <div className="rpt-head">
            <strong style={{ fontSize: 13.5 }}>Monitoring Nilai &amp; Penerbitan Rapor</strong>
            <button type="button" className="button tiny secondary" onClick={() => onNavigate("analytics")}>
              <BarChart3 size={13} />Buka Analisis &amp; Leger
            </button>
          </div>
          <div className="table-scroll">
            <table className="stu-table">
              <thead>
                <tr>
                  <th>Rombel</th>
                  <th>Warga</th>
                  <th style={{ width: 140 }}>Kelengkapan Nilai</th>
                  <th style={{ textAlign: "center" }}>Rerata</th>
                  <th style={{ textAlign: "center" }}>Rapor Terbit</th>
                  <th style={{ textAlign: "right" }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {stats.classRows.map(r => (
                  <tr key={r.classroom.id}>
                    <td><strong>{r.classroom.name}</strong><small className="cell-sub">Paket {r.classroom.program}</small></td>
                    <td>{r.members}</td>
                    <td>
                      <div className="rom-progress">
                        <div className="rom-progress-head"><strong>{r.gradePct}%</strong></div>
                        <div className="progress-track"><span style={{ width: `${r.gradePct}%`, background: r.gradePct >= 100 ? "var(--green)" : "var(--amber)" }} /></div>
                      </div>
                    </td>
                    <td style={{ textAlign: "center" }}><strong>{r.avgScore !== null ? scoreDisplay(r.avgScore) : "—"}</strong></td>
                    <td style={{ textAlign: "center" }}>
                      <span className={`badge ${r.pub === r.members && r.members > 0 ? "green" : "amber"}`}>{r.pub}/{r.members}</span>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <div className="stu-row-actions">
                        <button type="button" className="button tiny secondary" onClick={() => onOpenClassReports(r.classroom.id)}>Status</button>
                        <button type="button" className="button tiny primary" onClick={() => onOpenClassPrint(r.classroom.id)}>Cetak</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 4: ROMBEL & MUTU */}
      {tab === "rombel" && (
        <section className="card">
          <div className="rpt-head">
            <strong style={{ fontSize: 13.5 }}>Daftar Rombel &amp; Status Supervisi</strong>
            <button type="button" className="button tiny secondary" onClick={() => onNavigate("pbd")}>
              <Sparkles size={13} />Rapor Pendidikan
            </button>
          </div>
          <div className="stu-mobile-list" style={{ display: "flex" }}>
            {stats.classRows.map(r => (
              <article key={r.classroom.id} className="stu-card">
                <div className="rom-card-top">
                  <div className="pts-student-head">
                    <strong>{r.classroom.name} · Paket {r.classroom.program}</strong>
                    <small className="muted">Wali: {r.waliName} · {r.members} warga · {r.subjects} mapel</small>
                  </div>
                  <span className={`badge ${r.needsAttention ? "amber" : "green"}`}>
                    {r.needsAttention ? "Perlu Tinjau" : "Lengkap"}
                  </span>
                </div>
                <div className="stu-card-tags">
                  <span className="stu-dot-tag is-muted">TP {r.tpCount}</span>
                  <span className="stu-dot-tag is-muted">RPP {r.planCount}</span>
                  <span className="stu-dot-tag is-muted">Jurnal {r.sessionCount}</span>
                  <span className="stu-dot-tag is-blue">Nilai {r.gradePct}%</span>
                  <span className="stu-dot-tag is-ok">Terbit {r.pub}/{r.members}</span>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
