"use client";
import { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Award,
  BarChart3,
  Check,
  ChevronRight,
  ClipboardCheck,
  Database,
  FileCheck2,
  FileText,
  GraduationCap,
  LayoutGrid,
  Printer,
  Settings2,
  Sparkles,
  UserCog,
  Users
} from "lucide-react";
import type { Boot, Classroom, Grade, Report, Student } from "@/lib/types";
import {
  AnalyticsDistributionChart,
  AttendanceSummaryChart,
  HorizontalCompareChart,
  PackageComparisonChart,
  ReportStatusDonut,
  StackedRatioBar
} from "./charts";
import { TablePaginationBar } from "./table-pagination";
import { AiExecutiveBriefCard } from "./ai-executive-brief-card";

type DashTab = "overview" | "charts" | "rombel" | "activity";

type AdminDashboardProps = {
  data: Boot;
  semester: string;
  programs: string[];
  activeClasses: Classroom[];
  activeStudents: Student[];
  activeGrades: Grade[];
  activeReports: Report[];
  mappedSubjectCount: number;
  mappedIdsFor: (classroomId: string) => Set<string>;
  classroomOfStudent: Map<string, string>;
  isAdmin: boolean;
  onNavigate: (view: string) => void;
  onOpenClassReports: (classroomId: string) => void;
  onOpenClassGrades: (classroomId: string) => void;
};

export function AdminDashboard({
  data,
  semester,
  programs,
  activeClasses,
  activeStudents,
  activeGrades,
  activeReports,
  mappedSubjectCount,
  mappedIdsFor,
  classroomOfStudent,
  isAdmin,
  onNavigate,
  onOpenClassReports,
  onOpenClassGrades
}: AdminDashboardProps) {
  const [tab, setTab] = useState<DashTab>("overview");
  const [classPage, setClassPage] = useState(1);
  const [classPageSize, setClassPageSize] = useState(8);
  const [rombelFilter, setRombelFilter] = useState<"all" | "attention" | "done">("all");

  const stats = useMemo(() => {
    const studentIds = new Set(activeStudents.map(s => s.id));
    const midterm = (data.midtermGrades || []).filter(
      g => g.semester === semester && studentIds.has(g.studentId)
    );
    const homeroom = data.homeroom.filter(
      h => h.semester === semester && studentIds.has(h.studentId)
    );

    const expectedCount = activeStudents.reduce((n, s) => n + mappedIdsFor(s.classroomId).size, 0);
    const filledCount = activeGrades.length;
    const completion = expectedCount ? Math.min(100, Math.round((filledCount / expectedCount) * 100)) : 0;

    const validScores = activeGrades.map(g => g.score).filter((v): v is number => v !== null && Number.isFinite(v));
    const avgScore = validScores.length
      ? Math.round((validScores.reduce((a, b) => a + b, 0) / validScores.length) * 10) / 10
      : null;

    const midtermScores = midterm.map(g => g.score).filter((v): v is number => v !== null && Number.isFinite(v));
    const avgMidterm = midtermScores.length
      ? Math.round((midtermScores.reduce((a, b) => a + b, 0) / midtermScores.length) * 10) / 10
      : null;

    const publishedIds = new Set(
      activeReports.filter(r => r.status === "PUBLISHED").map(r => r.studentId)
    );
    const publishedCount = activeStudents.filter(s => publishedIds.has(s.id)).length;
    const publishedPct = activeStudents.length ? Math.round((publishedCount / activeStudents.length) * 100) : 0;

    const reportCounts = activeStudents.reduce(
      (acc, s) => {
        const rev = data.revisions?.[s.id];
        const rep = activeReports
          .filter(r => r.studentId === s.id)
          .sort((a, b) => b.revision - a.revision)[0];
        if (rev) acc.revision++;
        else if (!rep) acc.draft++;
        else if (rep.status === "PUBLISHED") acc.published++;
        else if (rep.status === "REVIEWED") acc.reviewed++;
        else acc.submitted++;
        return acc;
      },
      { published: 0, reviewed: 0, submitted: 0, revision: 0, draft: 0 }
    );

    const maleCount = activeStudents.filter(s => s.gender === "L").length;
    const femaleCount = activeStudents.filter(s => s.gender === "P").length;

    const homeroomByStudent = new Map(homeroom.map(h => [h.studentId, h]));
    const homeroomDoneCount = activeStudents.filter(s => homeroomByStudent.get(s.id)?.note?.trim()).length;
    const attendanceItems = activeStudents.map(s => {
      const h = homeroomByStudent.get(s.id);
      return {
        sick: h?.sick ?? 0,
        permitted: h?.permitted ?? 0,
        absent: h?.absent ?? 0,
        rubricCount: h?.rubric ? Object.keys(h.rubric).length : 0,
        noted: Boolean(h?.note?.trim())
      };
    });

    const classRows = activeClasses
      .map(c => {
        const members = activeStudents.filter(s => s.classroomId === c.id);
        const subjs = mappedIdsFor(c.id);
        const exp = members.length * subjs.size;
        const cGrades = activeGrades.filter(g => classroomOfStudent.get(g.studentId) === c.id);
        const cScores = cGrades.map(g => g.score).filter((v): v is number => v !== null && Number.isFinite(v));
        const cAvg = cScores.length
          ? Math.round((cScores.reduce((a, b) => a + b, 0) / cScores.length) * 10) / 10
          : null;
        const noted = members.filter(s => homeroomByStudent.get(s.id)?.note?.trim()).length;
        const pub = members.filter(s => publishedIds.has(s.id)).length;
        const gradePct = exp ? Math.min(100, Math.round((cGrades.length / exp) * 100)) : 0;
        const isDone = members.length > 0 && gradePct >= 100 && pub >= members.length;
        return {
          classroom: c,
          members: members.length,
          subjects: subjs.size,
          gradePct,
          avgScore: cAvg,
          noted,
          pub,
          isDone
        };
      })
      .sort((a, b) => a.classroom.name.localeCompare(b.classroom.name, "id", { numeric: true }));

    return {
      midterm,
      expectedCount,
      filledCount,
      completion,
      validScores,
      avgScore,
      midtermScores,
      avgMidterm,
      publishedCount,
      publishedPct,
      reportCounts,
      maleCount,
      femaleCount,
      homeroomDoneCount,
      attendanceItems,
      classRows
    };
  }, [
    activeClasses,
    activeStudents,
    activeGrades,
    activeReports,
    data.midtermGrades,
    data.homeroom,
    data.revisions,
    semester,
    mappedIdsFor,
    classroomOfStudent
  ]);

  const packageMetrics = useMemo(() => {
    return programs.map(p => {
      const classes = activeClasses.filter(c => c.program === p);
      const classIds = new Set(classes.map(c => c.id));
      const students = activeStudents.filter(s => classIds.has(s.classroomId));
      const studentIds = new Set(students.map(s => s.id));
      const expected = students.reduce((n, s) => n + mappedIdsFor(s.classroomId).size, 0);
      const filled = expected ? activeGrades.filter(g => studentIds.has(g.studentId)).length : 0;
      const pubCount = students.filter(s =>
        activeReports.some(r => r.studentId === s.id && r.status === "PUBLISHED")
      ).length;
      return {
        program: p,
        students: students.length,
        classrooms: classes.length,
        gradePct: expected ? Math.min(100, Math.round((filled / expected) * 100)) : 0,
        published: pubCount,
        publishedPct: students.length ? Math.round((pubCount / students.length) * 100) : 0
      };
    });
  }, [programs, activeClasses, activeStudents, activeGrades, activeReports, mappedIdsFor]);

  const attentionCount = stats.classRows.filter(r => !r.isDone && r.members > 0).length;
  const filteredClassRows = stats.classRows.filter(r => {
    if (rombelFilter === "attention") return !r.isDone && r.members > 0;
    if (rombelFilter === "done") return r.isDone;
    return true;
  });
  const totalPages = Math.max(1, Math.ceil(filteredClassRows.length / classPageSize));
  const safePage = Math.min(classPage, totalPages);
  const pagedClassRows = filteredClassRows.slice((safePage - 1) * classPageSize, safePage * classPageSize);

  const nextActions = [
    { title: "Identitas Satuan", sub: "Profil & tanda tangan", done: !!data.institution.npsn && !!data.institution.head, to: "settings" },
    { title: "Struktur Akademik", sub: "Rombel, warga, mapel", done: !!activeStudents.length && mappedSubjectCount > 0, to: "classrooms" },
    { title: "Penilaian", sub: "Nilai & capaian", done: stats.filledCount === stats.expectedCount && stats.expectedCount > 0, to: isAdmin ? "reports" : "grades" },
    { title: "Penerbitan", sub: "Rapor & cetak", done: stats.publishedCount > 0 && stats.publishedCount === activeStudents.length, to: "reports" }
  ];
  const doneActions = nextActions.filter(a => a.done).length;
  const readinessPct = Math.round((doneActions / nextActions.length) * 100);

  const compareItems = stats.classRows.map(r => ({
    id: r.classroom.id,
    label: r.classroom.name,
    sub: `Paket ${r.classroom.program}`,
    value: r.avgScore,
    fillPct: r.gradePct,
    meta: `${r.gradePct}%`
  }));

  const deltaPts =
    stats.avgScore !== null && stats.avgMidterm !== null
      ? Math.round((stats.avgScore - stats.avgMidterm) * 10) / 10
      : null;

  return (
    <div className="adm-root">
      {/* Compact Tab Bar — zero duplicate header/package filter */}
      <div className="adm-tabbar-wrap">
        <nav className="adm-tabs" role="tablist" aria-label="Bagian dashboard">
          <button type="button" role="tab" aria-selected={tab === "overview"} className={tab === "overview" ? "is-active" : ""} onClick={() => setTab("overview")}>
            <LayoutGrid size={14} /><span>Ringkasan</span>
          </button>
          <button type="button" role="tab" aria-selected={tab === "charts"} className={tab === "charts" ? "is-active" : ""} onClick={() => setTab("charts")}>
            <BarChart3 size={14} /><span>Grafik &amp; Analisis</span>
          </button>
          <button type="button" role="tab" aria-selected={tab === "rombel"} className={tab === "rombel" ? "is-active" : ""} onClick={() => setTab("rombel")}>
            <GraduationCap size={14} /><span>Rombel</span>
            <em className={`adm-tab-badge${attentionCount > 0 ? " is-warn" : ""}`}>{activeClasses.length}</em>
          </button>
          <button type="button" role="tab" aria-selected={tab === "activity"} className={tab === "activity" ? "is-active" : ""} onClick={() => setTab("activity")}>
            <Activity size={14} /><span>Aktivitas</span>
          </button>
        </nav>

        <span className={`adm-status-pill${attentionCount > 0 ? " is-warn" : " is-ok"}`}>
          {attentionCount > 0 ? `${attentionCount} rombel dalam pemantauan` : "Seluruh rombel tuntas"}
        </span>
      </div>

      {/* TAB 1: RINGKASAN */}
      {tab === "overview" && (
        <div className="adm-panel">
          <section className="adm-kpi-grid" aria-label="Indikator capaian akademik">
            <button type="button" className="adm-kpi tone-blue" onClick={() => onNavigate("students")}>
              <div className="adm-kpi-top">
                <span>Warga Belajar</span>
                <span className="adm-kpi-ic blue"><Users size={14} /></span>
              </div>
              <strong className="adm-kpi-val">{activeStudents.length}</strong>
              <small className="adm-kpi-sub">{stats.maleCount} L · {stats.femaleCount} P · {activeClasses.length} rombel</small>
            </button>

            <button type="button" className="adm-kpi tone-purple" onClick={() => onNavigate("subjects")}>
              <div className="adm-kpi-top">
                <span>Mata Pelajaran</span>
                <span className="adm-kpi-ic purple"><GraduationCap size={14} /></span>
              </div>
              <strong className="adm-kpi-val">{mappedSubjectCount}</strong>
              <small className="adm-kpi-sub">{programs.length ? programs.map(p => `Paket ${p}`).join(" & ") : "—"}</small>
            </button>

            <button type="button" className="adm-kpi tone-amber" onClick={() => onNavigate("reports")}>
              <div className="adm-kpi-top">
                <span>Ketuntasan Nilai</span>
                <span className="adm-kpi-ic amber"><ClipboardCheck size={14} /></span>
              </div>
              <strong className="adm-kpi-val">{stats.completion}%</strong>
              <div className="adm-mini-track" aria-hidden="true">
                <span style={{ width: `${stats.completion}%`, background: stats.completion >= 100 ? "var(--green)" : "var(--amber)" }} />
              </div>
              <small className="adm-kpi-sub">{stats.filledCount.toLocaleString("id-ID")}/{stats.expectedCount.toLocaleString("id-ID")} entri</small>
            </button>

            <button type="button" className="adm-kpi tone-indigo" onClick={() => setTab("charts")}>
              <div className="adm-kpi-top">
                <span>Rerata Capaian</span>
                <span className="adm-kpi-ic indigo"><BarChart3 size={14} /></span>
              </div>
              <div className="adm-kpi-val-row">
                <strong className="adm-kpi-val">{stats.avgScore !== null ? stats.avgScore.toFixed(1) : "—"}</strong>
                {deltaPts !== null && (
                  <span className={`adm-delta ${deltaPts >= 0 ? "up" : "down"}`}>
                    {deltaPts >= 0 ? `+${deltaPts.toFixed(1)}` : deltaPts.toFixed(1)}
                  </span>
                )}
              </div>
              <small className="adm-kpi-sub">{stats.avgMidterm !== null ? `PTS ${stats.avgMidterm.toFixed(1)}` : `${stats.validScores.length.toLocaleString("id-ID")} nilai`}</small>
            </button>

            <button type="button" className="adm-kpi tone-green" onClick={() => onNavigate("printReports")}>
              <div className="adm-kpi-top">
                <span>Rapor Terbit</span>
                <span className="adm-kpi-ic green"><FileCheck2 size={14} /></span>
              </div>
              <strong className="adm-kpi-val">{stats.publishedPct}%</strong>
              <div className="adm-mini-track" aria-hidden="true">
                <span style={{ width: `${stats.publishedPct}%`, background: "var(--green)" }} />
              </div>
              <small className="adm-kpi-sub">{stats.publishedCount}/{activeStudents.length} warga</small>
            </button>

            <button type="button" className="adm-kpi tone-teal" onClick={() => onNavigate("homeroom")}>
              <div className="adm-kpi-top">
                <span>Catatan Wali Kelas</span>
                <span className="adm-kpi-ic teal"><Sparkles size={14} /></span>
              </div>
              <strong className="adm-kpi-val">{stats.homeroomDoneCount}</strong>
              <small className="adm-kpi-sub">dari {activeStudents.length} warga</small>
            </button>
          </section>

          <div className="adm-two-col">
            <article className="card">
              <div className="card-heading">
                <div><h2>Status Dokumen Rapor</h2><p>Distribusi status rapor semester aktif.</p></div>
              </div>
              {activeStudents.length ? (
                <div className="chart-panel"><ReportStatusDonut counts={stats.reportCounts} /></div>
              ) : (
                <p className="muted padded">Belum ada peserta didik aktif.</p>
              )}
            </article>

            {packageMetrics.length > 0 ? (
              <article className="card">
                <div className="card-heading">
                  <div><h2>Capaian per Program Paket</h2><p>Ketuntasan penilaian dan penerbitan rapor.</p></div>
                </div>
                <div className="form-panel" style={{ paddingTop: 2 }}>
                  <PackageComparisonChart items={packageMetrics} />
                </div>
              </article>
            ) : (
              <article className="card">
                <div className="card-heading"><div><h2>Kesiapan Semester</h2></div></div>
                <p className="muted padded">Belum ada program paket aktif.</p>
              </article>
            )}
          </div>

          <section className="card adm-ready-compact">
            <div className="adm-ready-head">
              <div className="adm-ready-title">
                <h2>Kesiapan Semester</h2>
                <span className={`badge ${readinessPct === 100 ? "green" : "blue"}`}>{doneActions}/{nextActions.length} · {readinessPct}%</span>
              </div>
              <div className="adm-ready-pills">
                {nextActions.map((item, i) => (
                  <button
                    type="button"
                    key={item.title}
                    className={`adm-ready-pill${item.done ? " is-done" : ""}`}
                    onClick={() => onNavigate(item.to)}
                  >
                    <span className={`step-circle ${item.done ? "done" : ""}`}>
                      {item.done ? <Check size={11} /> : i + 1}
                    </span>
                    <span>{item.title}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="adm-readiness-bar" style={{ margin: "10px 0 0" }}><span style={{ width: `${readinessPct}%` }} /></div>
          </section>

          {stats.reportCounts.revision > 0 && (
            <section className="card adm-attention-card" role="alert">
              <div className="adm-attention-inline">
                <div className="adm-attention-head">
                  <AlertTriangle size={15} />
                  <strong>{stats.reportCounts.revision} rapor masih dalam status revisi / belum difinalisasi</strong>
                </div>
                <button type="button" className="button tiny secondary" onClick={() => onNavigate("reports")}>
                  Tinjau &amp; Selesaikan <ArrowRight size={13} />
                </button>
              </div>
            </section>
          )}

          {attentionCount > 0 && (
            <section className="card adm-attention-card">
              <div className="adm-attention-inline">
                <div className="adm-attention-head">
                  <AlertTriangle size={15} />
                  <strong>{attentionCount} rombel perlu tindak lanjut</strong>
                </div>
                <button type="button" className="button tiny secondary" onClick={() => { setRombelFilter("attention"); setTab("rombel"); }}>
                  Lihat rombel <ArrowRight size={13} />
                </button>
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 2: GRAFIK & ANALISIS */}
      {tab === "charts" && (
        <div className="adm-panel">
          <div className="adm-charts-grid">
            <AiExecutiveBriefCard
              semester={semester}
              program={programs.length === 1 ? programs[0] : ""}
              onNavigate={onNavigate}
            />
            <article className="card adm-span-wide">
              <div className="card-heading">
                <div>
                  <h2>Distribusi Nilai Akhir</h2>
                  <p>Histogram 6 rentang nilai dengan perbandingan PTS.</p>
                </div>
                <button type="button" className="text-button" onClick={() => onNavigate("analytics")}>
                  Analisis lengkap <ArrowRight size={14} />
                </button>
              </div>
              <AnalyticsDistributionChart
                scores={activeGrades.map(g => g.score)}
                midtermScores={stats.midterm.map(g => g.score)}
              />
            </article>

            <article className="card">
              <div className="card-heading">
                <div>
                  <h2>Rata-rata per Rombel</h2>
                  <p>Ketuk rombel untuk membuka status penilaian.</p>
                </div>
              </div>
              <HorizontalCompareChart
                items={compareItems.slice(0, 10)}
                threshold={70}
                onSelect={onOpenClassReports}
                emptyText="Belum ada data nilai rombel."
              />
            </article>

            <article className="card">
              <div className="card-heading">
                <div>
                  <h2>Kehadiran &amp; Gender</h2>
                  <p>Akumulasi S/I/A &amp; proporsi warga belajar.</p>
                </div>
                <button type="button" className="text-button" onClick={() => onNavigate("homeroom")}>
                  Kelola <ArrowRight size={14} />
                </button>
              </div>
              <div className="adm-holistic-body">
                <AttendanceSummaryChart items={stats.attendanceItems} />
                <div className="adm-gender-block">
                  <span className="adm-mini-label">Komposisi Warga Belajar</span>
                  <StackedRatioBar
                    segments={[
                      { label: "Laki-laki", value: stats.maleCount, color: "var(--blue)" },
                      { label: "Perempuan", value: stats.femaleCount, color: "#ec4899" }
                    ]}
                  />
                </div>
              </div>
            </article>
          </div>
        </div>
      )}

      {/* TAB 3: ROMBEL */}
      {tab === "rombel" && (
        <div className="adm-panel">
          <section className="card">
            <div className="card-heading">
              <div>
                <h2>Progres per Rombel</h2>
                <p>{attentionCount > 0 ? `${attentionCount} rombel dalam pemantauan.` : "Seluruh rombel tuntas."}</p>
              </div>
              <div className="adm-seg" role="tablist" aria-label="Filter status rombel">
                <button type="button" role="tab" aria-selected={rombelFilter === "all"} className={rombelFilter === "all" ? "is-active" : ""} onClick={() => { setRombelFilter("all"); setClassPage(1); }}>Semua</button>
                <button type="button" role="tab" aria-selected={rombelFilter === "attention"} className={rombelFilter === "attention" ? "is-active" : ""} onClick={() => { setRombelFilter("attention"); setClassPage(1); }}>Proses</button>
                <button type="button" role="tab" aria-selected={rombelFilter === "done"} className={rombelFilter === "done" ? "is-active" : ""} onClick={() => { setRombelFilter("done"); setClassPage(1); }}>Tuntas</button>
              </div>
            </div>

            {pagedClassRows.length ? (
              <>
                <div className="adm-class-list">
                  <div className="adm-class-cols" aria-hidden="true">
                    <span>Rombel</span>
                    <span className="num">Rerata</span>
                    <span>Dokumen</span>
                    <span>Nilai</span>
                    <span />
                  </div>
                  {pagedClassRows.map(r => (
                    <button
                      type="button"
                      key={r.classroom.id}
                      className="adm-class-row is-clean"
                      onClick={() => (r.gradePct < 100 && !isAdmin ? onOpenClassGrades(r.classroom.id) : onOpenClassReports(r.classroom.id))}
                    >
                      <div className="adm-class-info">
                        <div className="adm-class-head">
                          <strong>{r.classroom.name}</strong>
                          <span className={`adm-pkg-chip pkg-${r.classroom.program.toLowerCase()}`}>Paket {r.classroom.program}</span>
                        </div>
                        <small className="adm-class-meta">{r.members} warga · {r.subjects} mapel</small>
                      </div>

                      <div className="adm-class-avg">
                        <span className="adm-class-mlabel">Rerata</span>
                        <strong>{r.avgScore !== null ? r.avgScore.toFixed(1) : "—"}</strong>
                      </div>

                      <div className="adm-class-docs">
                        <span className={`dash-pill ${r.pub === r.members && r.members > 0 ? "ok" : "warn"}`}>
                          Rapor {r.pub}/{r.members}
                        </span>
                        <span className="dash-pill">Wali {r.noted}/{r.members}</span>
                      </div>

                      <div className="adm-class-bar">
                        <div className="adm-class-bar-head"><span>Nilai</span><strong>{r.gradePct}%</strong></div>
                        <div className="progress-track">
                          <span style={{ width: `${r.gradePct}%`, background: r.gradePct >= 100 ? "var(--green)" : r.gradePct > 0 ? "var(--amber)" : "var(--border)" }} />
                        </div>
                      </div>
                      <ChevronRight size={15} className="dash-class-arrow" />
                    </button>
                  ))}
                </div>
                {filteredClassRows.length > classPageSize && (
                  <TablePaginationBar
                    total={filteredClassRows.length}
                    page={safePage}
                    pageSize={classPageSize}
                    onPageChange={setClassPage}
                    onPageSizeChange={n => { setClassPageSize(n); setClassPage(1); }}
                    label="rombel"
                  />
                )}
              </>
            ) : (
              <p className="muted padded">Tidak ada rombel pada filter ini.</p>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: AKTIVITAS & PINTASAN */}
      {tab === "activity" && (
        <div className="adm-panel">
          <div className="adm-two-col">
            <section className="card">
              <div className="card-heading">
                <div><h2>Akses Cepat</h2><p>Pintasan modul utama.</p></div>
              </div>
              <div className="adm-quick-grid">
                <button type="button" className="adm-quick-tile" onClick={() => onNavigate("printReports")}><span className="adm-qt-ic green"><Printer size={15} /></span><span>Cetak Rapor</span></button>
                <button type="button" className="adm-quick-tile" onClick={() => onNavigate("printDocuments")}><span className="adm-qt-ic amber"><Award size={15} /></span><span>Piagam &amp; Induk</span></button>
                <button type="button" className="adm-quick-tile" onClick={() => onNavigate("printMidterm")}><span className="adm-qt-ic indigo"><FileText size={15} /></span><span>Rapor PTS</span></button>
                <button type="button" className="adm-quick-tile" onClick={() => onNavigate("analytics")}><span className="adm-qt-ic blue"><BarChart3 size={15} /></span><span>Analisis &amp; Leger</span></button>
                <button type="button" className="adm-quick-tile" onClick={() => onNavigate("dapodik")}><span className="adm-qt-ic teal"><Database size={15} /></span><span>Dapodik</span></button>
                {isAdmin && (
                  <>
                    <button type="button" className="adm-quick-tile" onClick={() => onNavigate("users")}><span className="adm-qt-ic purple"><UserCog size={15} /></span><span>Pengguna</span></button>
                    <button type="button" className="adm-quick-tile" onClick={() => onNavigate("settings")}><span className="adm-qt-ic blue"><Settings2 size={15} /></span><span>Pengaturan</span></button>
                  </>
                )}
              </div>
            </section>

            <section className="card">
              <div className="card-heading">
                <div><h2>Aktivitas Terbaru</h2><p>Perubahan terakhir di sistem.</p></div>
                <button className="text-button" onClick={() => onNavigate("profile")}>Semua <ArrowRight size={14} /></button>
              </div>
              <div className="activity-list">
                {data.audit.slice(0, 6).map((a, i) => (
                  <div className="activity-item" key={a.id}>
                    <span className={`activity-dot dot-${i % 3}`} />
                    <div>
                      <strong>{a.action}</strong>
                      <p>{a.actor} <span>·</span> {a.detail}</p>
                    </div>
                    <time suppressHydrationWarning>
                      {new Date(a.at).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" })}
                    </time>
                  </div>
                ))}
                {!data.audit.length && <p className="muted padded">Belum ada aktivitas.</p>}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
