"use client";
import { useState } from "react";
import { Archive, ArrowDownToLine, ArrowRight, CheckCircle2, FileCheck2, FileText, KeyRound, Printer, RotateCcw, Search, Sparkles } from "lucide-react";
import type { BatchJob, Boot, Classroom, Report, Student, Subject } from "@/lib/types";
import { accountRoles } from "@/lib/access";
import { scoreDisplay } from "@/lib/domain";
import { confirmAction } from "./alpine-dialog";
import { TablePaginationBar, useTablePagination } from "./table-pagination";

type ProgressTab = "students" | "matrix" | "classes" | "packages" | "tutors";

export function ReportsPanel({
  data,
  semester,
  programs,
  activeClasses,
  activeStudents,
  activeSubjects,
  activeReports,
  classroomId,
  busy,
  jobs,
  zipDocType,
  setZipDocType,
  setClassroom,
  className,
  personName,
  formatDate,
  onStartZipJob,
  onOpenPortal,
  onNavigatePrint,
  onReportAction,
  onAct
}: {
  data: Boot;
  semester: string;
  programs: ("A" | "B" | "C")[];
  activeClasses: Classroom[];
  activeStudents: Student[];
  activeSubjects: Subject[];
  activeReports: Report[];
  classroomId: string;
  busy: boolean;
  jobs: BatchJob[];
  zipDocType: "report" | "complete" | "cover";
  setZipDocType: (v: "report" | "complete" | "cover") => void;
  setClassroom: (id: string) => void;
  className: (id: string) => string;
  personName: (id: string) => string;
  formatDate: (v: string) => string;
  onStartZipJob: (action: "create" | "retry", jobId?: string) => void;
  onOpenPortal: (s: Student) => void;
  onNavigatePrint: (cid: string) => void;
  onReportAction: (report: Report, transition: string) => void;
  onAct: (payload: Record<string, unknown>, message?: string) => Promise<boolean>;
}) {
  const canManageAll = ["admin", "operator", "kepala"].includes(data.user.role);
  const isWaliFocus = !canManageAll;
  const [tab, setTab] = useState<ProgressTab>("students");
  const [search, setSearch] = useState("");
  const [programFilter, setProgramFilter] = useState("");
  const [returnTarget, setReturnTarget] = useState<{ classroomId: string; subjectId: string; subjectName: string } | null>(null);
  const [returnReason, setReturnReason] = useState("");
  const canGenerate = ["admin", "wali", "kepala"].includes(data.user.role) || (data.user.role === "tutor" && activeClasses.some(c => c.waliId === data.user.id));
  const selectedClass = activeClasses.find(c => c.id === classroomId);
  const matrixClass = selectedClass || activeClasses[0];
  const matrixStudents = matrixClass
    ? activeStudents.filter(s => s.classroomId === matrixClass.id).sort((a, b) => a.name.localeCompare(b.name, "id", { sensitivity: "base" }))
    : [];
  const matrixSubjects = matrixClass
    ? activeSubjects.filter(s => s.program === matrixClass.program).sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || (a.reportName || a.name).localeCompare(b.reportName || b.name, "id"))
    : [];
  const canReviewMatrix = Boolean(
    matrixClass && (
      data.user.role === "admin" ||
      data.user.role === "kepala" ||
      ((data.user.role === "wali" || data.user.role === "tutor") && matrixClass.waliId === data.user.id)
    )
  );

  // Helper kelengkapan per siswa
  const studentStatus = (s: Student) => {
    const cls = activeClasses.find(c => c.id === s.classroomId);
    const expectedSubjs = cls ? activeSubjects.filter(m => m.program === cls.program) : [];
    const filledGrades = expectedSubjs.filter(m => {
      const g = data.grades.find(item => item.studentId === s.id && item.subjectId === m.id && item.semester === semester);
      return g?.score != null && !!g.description.trim();
    }).length;
    const hr = data.homeroom.find(h => h.studentId === s.id && h.semester === semester);
    const hasNote = Boolean(hr?.note?.trim());
    const latestPublished = activeReports
      .filter(r => r.studentId === s.id && r.status === "PUBLISHED")
      .sort((a, b) => b.revision - a.revision)[0];
    const revisionReason = data.revisions?.[s.id];
    const readyToGenerate = expectedSubjs.length > 0 && filledGrades === expectedSubjs.length && hasNote && Boolean(s.nisn) && (!latestPublished || Boolean(revisionReason));
    return { cls, expectedCount: expectedSubjs.length, filledGrades, hasNote, latestPublished, revisionReason, readyToGenerate };
  };

  // 1. Progres per Jenjang Paket
  const packageRows = programs.map(p => {
    const classes = activeClasses.filter(c => c.program === p);
    const students = activeStudents.filter(s => classes.some(c => c.id === s.classroomId));
    const subjs = activeSubjects.filter(m => m.program === p);
    const expected = students.length * subjs.length;
    const filled = expected ? students.reduce((sum, s) => sum + subjs.filter(m => {
      const g = data.grades.find(x => x.studentId === s.id && x.subjectId === m.id && x.semester === semester);
      return g?.score != null && !!g.description.trim();
    }).length, 0) : 0;
    const noted = students.filter(s => data.homeroom.some(h => h.studentId === s.id && h.semester === semester && h.note.trim())).length;
    const pub = students.filter(s => activeReports.some(r => r.studentId === s.id && r.status === "PUBLISHED")).length;
    return {
      program: p,
      classCount: classes.length,
      studentCount: students.length,
      gradePct: expected ? Math.round((filled / expected) * 100) : 0,
      notePct: students.length ? Math.round((noted / students.length) * 100) : 0,
      pubCount: pub,
      pubPct: students.length ? Math.round((pub / students.length) * 100) : 0
    };
  });

  // 2. Progres per Kelas
  const classRows = activeClasses.filter(c => !programFilter || c.program === programFilter).map(c => {
    const members = activeStudents.filter(s => s.classroomId === c.id);
    const subjs = activeSubjects.filter(m => m.program === c.program);
    const expected = members.length * subjs.length;
    const filled = expected ? members.reduce((sum, s) => sum + subjs.filter(m => {
      const g = data.grades.find(x => x.studentId === s.id && x.subjectId === m.id && x.semester === semester);
      return g?.score != null && !!g.description.trim();
    }).length, 0) : 0;
    const noted = members.filter(s => data.homeroom.some(h => h.studentId === s.id && h.semester === semester && h.note.trim())).length;
    const pub = members.filter(s => activeReports.some(r => r.studentId === s.id && r.status === "PUBLISHED")).length;
    return {
      classroom: c,
      memberCount: members.length,
      gradePct: expected ? Math.round((filled / expected) * 100) : 0,
      notePct: members.length ? Math.round((noted / members.length) * 100) : 0,
      pubCount: pub,
      pubPct: members.length ? Math.round((pub / members.length) * 100) : 0
    };
  });

  // 3. Progres per Guru / Tutor
  const tutorRows = data.users
    .filter(u => u.active && accountRoles(u).some(r => ["tutor", "admin"].includes(r)))
    .map(u => {
      const pairs: { classroom: Classroom; subject: Subject }[] = [];
      for (const c of activeClasses) {
        for (const s of activeSubjects.filter(m => m.program === c.program)) {
          const explicit = data.assignments.find(a => a.classroomId === c.id && a.subjectId === s.id);
          const ownerId = explicit?.userId || s.teacherId;
          if (ownerId === u.id) pairs.push({ classroom: c, subject: s });
        }
      }
      if (!pairs.length) return null;
      let expected = 0, scored = 0, described = 0;
      for (const { classroom, subject } of pairs) {
        const members = activeStudents.filter(st => st.classroomId === classroom.id);
        expected += members.length;
        for (const st of members) {
          const g = data.grades.find(x => x.studentId === st.id && x.subjectId === subject.id && x.semester === semester);
          if (g?.score != null) {
            scored++;
            if (g.description.trim()) described++;
          }
        }
      }
      return {
        user: u,
        pairCount: pairs.length,
        expected,
        scored,
        described,
        pct: expected ? Math.round((described / expected) * 100) : 0
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  // 4. Filter daftar siswa
  const filteredStudents = activeStudents.filter(s =>
    (!classroomId || s.classroomId === classroomId) &&
    (!programFilter || activeClasses.find(c => c.id === s.classroomId)?.program === programFilter) &&
    (!search.trim() || `${s.name} ${s.nisn} ${s.nis}`.toLowerCase().includes(search.trim().toLowerCase()))
  );
  const studentPag = useTablePagination(filteredStudents, 25);
  const classPag = useTablePagination(classRows, 10);
  const tutorPag = useTablePagination(tutorRows, 10);

  return (
    <div className="stack">
      <div className="info-banner">
        <Sparkles size={21} />
        <div>
          <strong>Alur Cepat Generate &amp; Cetak Rapor.</strong>
          <p>
            Pantau progres penilaian per <strong>Jenjang Paket</strong>, <strong>Kelas</strong>, <strong>Guru/Tutor</strong>, maupun <strong>Siswa</strong>. Begitu nilai, deskripsi, dan catatan wali kelas lengkap, klik <strong>Generate &amp; Terbitkan</strong> agar rapor langsung siap dicetak tanpa menunggu pengajuan bertahap.
          </p>
        </div>
      </div>

      <section className="card">
        <div className="card-heading">
          <div>
            <h2>Status Penilaian &amp; Generate Rapor · {semester}</h2>
            <p>Snapshot rapor terbit tersimpan permanen · koreksi setelah terbit melalui revisi baru</p>
          </div>
          <div className="button-group">
            {canGenerate && selectedClass && (
              <button
                type="button"
                className="button primary"
                disabled={busy}
                onClick={async () => {
                  if (await confirmAction({
                    title: `Generate Rapor Rombel ${selectedClass.name}?`,
                    description: "Seluruh warga belajar pada rombel ini yang nilai mata pelajaran dan catatan wali kelasnya sudah lengkap akan langsung diterbitkan snapshot rapornya dan siap dicetak.",
                    detail: `${selectedClass.name} · Paket ${selectedClass.program} · ${semester}`,
                    variant: "success",
                    icon: "generate",
                    confirmText: "Generate & Terbitkan"
                  })) {
                    void onAct({ action: "batch-generate-reports", classroomId: selectedClass.id }, `Rapor rombel ${selectedClass.name} berhasil digenerate & siap dicetak.`);
                  }
                }}
              >
                <CheckCircle2 size={15} />Generate Rapor Rombel
              </button>
            )}
            <button type="button" className="button secondary" onClick={() => onNavigatePrint(classroomId)}>
              <Printer size={15} />Pusat Cetak &amp; Leger
            </button>
          </div>
        </div>

        <div className="subtab-bar">
          <button type="button" className={`subtab-btn ${tab === "students" ? "active" : ""}`} onClick={() => setTab("students")}>
            {isWaliFocus ? `Siswa Rombel (${activeStudents.length})` : `Per Siswa / Warga (${activeStudents.length})`}
          </button>
          <button type="button" className={`subtab-btn ${tab === "matrix" ? "active" : ""}`} onClick={() => setTab("matrix")}>
            Review Nilai Kelas
          </button>
          {(!isWaliFocus || activeClasses.length > 1) && <button type="button" className={`subtab-btn ${tab === "classes" ? "active" : ""}`} onClick={() => setTab("classes")}>
            Per Kelas / Rombel ({activeClasses.length})
          </button>}
          {!isWaliFocus && <button type="button" className={`subtab-btn ${tab === "packages" ? "active" : ""}`} onClick={() => setTab("packages")}>
            Per Jenjang Paket ({programs.length})
          </button>}
          {!isWaliFocus && <button type="button" className={`subtab-btn ${tab === "tutors" ? "active" : ""}`} onClick={() => setTab("tutors")}>
            Per Guru / Tutor ({tutorRows.length})
          </button>}
        </div>

        {tab === "matrix" && (
          <div className="stack" style={{ padding: "14px 18px", gap: 16 }}>
            <div className="users-toolbar" style={{ padding: 0, border: 0 }}>
              <div className="users-toolbar-left">
                <select
                  aria-label="Pilih rombel matriks nilai"
                  className="users-class-select"
                  value={matrixClass?.id || ""}
                  onChange={e => { setClassroom(e.target.value); setReturnTarget(null); }}
                >
                  {activeClasses.map(c => <option key={c.id} value={c.id}>{c.name} · Paket {c.program}</option>)}
                  {!activeClasses.length && <option value="">Belum ada rombel</option>}
                </select>
                {matrixClass && (
                  <span className="muted" style={{ fontSize: 12 }}>
                    Wali Kelas: <strong>{personName(matrixClass.waliId)}</strong> · {matrixStudents.length} siswa · {matrixSubjects.length} mapel (hanya baca, nilai hanya diubah tutor pengampu)
                  </span>
                )}
              </div>
            </div>

            {returnTarget && (
              <div className="cocurricular-template-bar" style={{ margin: 0 }}>
                <div className="cocurricular-template-head">
                  <strong>Kembalikan Nilai ke Tutor: {returnTarget.subjectName}</strong>
                  <small className="muted">Tuliskan alasan revisi agar tutor dapat memperbaiki dan mengirim ulang nilai mapel ini.</small>
                </div>
                <div className="cocurricular-template-controls">
                  <input
                    aria-label="Alasan pengembalian nilai"
                    value={returnReason}
                    onChange={e => setReturnReason(e.target.value)}
                    placeholder="Contoh: Deskripsi capaian 2 siswa masih kosong / perlu penyesuaian nilai remedial…"
                  />
                  <button
                    type="button"
                    className="button primary"
                    disabled={busy || returnReason.trim().length < 3}
                    onClick={async () => {
                      const ok = await onAct(
                        {
                          action: "review-subject-grades",
                          classroomId: returnTarget.classroomId,
                          subjectId: returnTarget.subjectId,
                          decision: "PERLU_REVISI",
                          reason: returnReason.trim()
                        },
                        `Nilai ${returnTarget.subjectName} dikembalikan ke tutor untuk revisi.`
                      );
                      if (ok) {
                        setReturnTarget(null);
                        setReturnReason("");
                      }
                    }}
                  >
                    <RotateCcw size={14} />Kembalikan untuk Revisi
                  </button>
                  <button type="button" className="button secondary" onClick={() => { setReturnTarget(null); setReturnReason(""); }}>
                    Batal
                  </button>
                </div>
              </div>
            )}

            {matrixClass && matrixSubjects.length > 0 ? (
              <>
                <div>
                  <strong style={{ display: "block", fontSize: 13, marginBottom: 8 }}>1. Status &amp; Review per Mapel / Tutor</strong>
                  <div className="table-scroll">
                    <table className="responsive-table ta-table">
                      <thead>
                        <tr>
                          <th>Mata Pelajaran</th>
                          <th>Tutor Pengampu</th>
                          <th>Kelengkapan</th>
                          <th>Status Workflow</th>
                          <th style={{ textAlign: "right" }}>Review Wali Kelas</th>
                        </tr>
                      </thead>
                      <tbody>
                        {matrixSubjects.map(subj => {
                          const assignedTutorId = data.assignments.find(a => a.classroomId === matrixClass.id && a.subjectId === subj.id)?.userId || subj.teacherId;
                          const grades = matrixStudents
                            .map(st => data.grades.find(g => g.studentId === st.id && g.subjectId === subj.id && g.semester === semester))
                            .filter((g): g is NonNullable<typeof g> => Boolean(g));
                          const complete = grades.filter(g => g.score !== null && Boolean(g.description.trim())).length;
                          const rev = grades.find(g => g.workflowStatus === "PERLU_REVISI");
                          const allVerified = grades.length === matrixStudents.length && matrixStudents.length > 0 && grades.every(g => g.workflowStatus === "TERVERIFIKASI");
                          const allSubmitted = grades.length === matrixStudents.length && matrixStudents.length > 0 && grades.every(g => g.workflowStatus === "TERKIRIM" || g.workflowStatus === "TERVERIFIKASI");
                          const wf = !grades.length
                            ? { label: "Belum Mulai", tone: "neutral" }
                            : rev
                              ? { label: "Perlu Revisi", tone: "amber" }
                              : allVerified
                                ? { label: "Terverifikasi", tone: "green" }
                                : allSubmitted
                                  ? { label: "Terkirim", tone: "blue" }
                                  : { label: "Draf", tone: "amber" };
                          return (
                            <tr key={subj.id}>
                              <td data-label="Mapel"><strong>{subj.reportName || subj.name}</strong><small className="cell-sub">{subj.group} · {subj.skk} SKK</small></td>
                              <td data-label="Tutor">{personName(assignedTutorId)}</td>
                              <td data-label="Kelengkapan">
                                <span className={`badge ${complete === matrixStudents.length && matrixStudents.length > 0 ? "green" : "amber"}`}>
                                  {complete}/{matrixStudents.length} siswa
                                </span>
                              </td>
                              <td data-label="Status">
                                <span className={`ta-pill with-dot ${wf.tone}`}><i />{wf.label}</span>
                                {rev?.reviewNote && <small className="cell-sub">{rev.reviewNote}</small>}
                              </td>
                              <td data-label="Aksi" className="ta-actions-cell">
                                {canReviewMatrix && grades.length > 0 ? (
                                  <div className="row-actions" style={{ justifyContent: "flex-end" }}>
                                    {!allVerified && complete === matrixStudents.length && (
                                      <button
                                        type="button"
                                        className="button tiny primary"
                                        disabled={busy}
                                        onClick={() => void onAct(
                                          { action: "review-subject-grades", classroomId: matrixClass.id, subjectId: subj.id, decision: "TERVERIFIKASI" },
                                          `Nilai ${subj.name} berhasil diverifikasi.`
                                        )}
                                      >
                                        <CheckCircle2 size={13} />Verifikasi
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      className="button tiny secondary"
                                      disabled={busy}
                                      onClick={() => {
                                        setReturnTarget({ classroomId: matrixClass.id, subjectId: subj.id, subjectName: subj.reportName || subj.name });
                                        setReturnReason(rev?.reviewNote || "");
                                      }}
                                    >
                                      <RotateCcw size={13} />Kembalikan
                                    </button>
                                  </div>
                                ) : (
                                  <span className="muted">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>


              </>
            ) : (
              <div className="empty">
                <div className="empty-icon"><FileText size={26} strokeWidth={1.5} /></div>
                <h3>Belum ada data rombel atau mata pelajaran</h3>
                <p>Pilih rombel untuk memantau status review nilai per mapel.</p>
              </div>
            )}
          </div>
        )}

        {tab === "packages" && (
          <div className="table-scroll">
            <table className="responsive-table">
              <thead>
                <tr>
                  <th>Jenjang Paket</th>
                  <th>Rombel</th>
                  <th>Warga Belajar</th>
                  <th>Progres Nilai &amp; Deskripsi</th>
                  <th>Catatan Wali</th>
                  <th>Rapor Terbit</th>
                </tr>
              </thead>
              <tbody>
                {packageRows.map(r => (
                  <tr key={r.program}>
                    <td data-label="Paket"><span className="badge blue">Paket {r.program}</span></td>
                    <td data-label="Rombel">{r.classCount} rombel</td>
                    <td data-label="Warga">{r.studentCount} warga</td>
                    <td data-label="Nilai">
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <div className="progress-track" style={{ minWidth: 90 }}><span style={{ width: `${r.gradePct}%` }} /></div>
                        <strong>{r.gradePct}%</strong>
                      </div>
                    </td>
                    <td data-label="Wali"><strong>{r.notePct}%</strong></td>
                    <td data-label="Terbit">
                      <span className={`badge ${r.pubPct === 100 && r.studentCount > 0 ? "green" : "amber"}`}>
                        {r.pubCount}/{r.studentCount} ({r.pubPct}%)
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!packageRows.length && <p className="muted padded">Belum ada paket pendidikan aktif pada semester ini.</p>}
          </div>
        )}

        {tab === "classes" && (
          <>
          <div className="table-scroll">
            <table className="responsive-table">
              <thead>
                <tr>
                  <th>Rombel</th>
                  <th>Wali Kelas</th>
                  <th>Warga</th>
                  <th>Nilai Lengkap</th>
                  <th>Catatan Wali</th>
                  <th>Rapor Terbit</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {classPag.paged.map(r => (
                  <tr key={r.classroom.id}>
                    <td data-label="Rombel"><strong>{r.classroom.name}</strong><small className="cell-sub">Paket {r.classroom.program} · Fase {r.classroom.phase || "—"}</small></td>
                    <td data-label="Wali Kelas">{personName(r.classroom.waliId)}</td>
                    <td data-label="Warga">{r.memberCount}</td>
                    <td data-label="Nilai">
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <div className="progress-track" style={{ minWidth: 80 }}><span style={{ width: `${r.gradePct}%` }} /></div>
                        <strong>{r.gradePct}%</strong>
                      </div>
                    </td>
                    <td data-label="Catatan Wali">{r.notePct}%</td>
                    <td data-label="Terbit">
                      <span className={`badge ${r.pubPct === 100 && r.memberCount > 0 ? "green" : "amber"}`}>
                        {r.pubCount}/{r.memberCount} ({r.pubPct}%)
                      </span>
                    </td>
                    <td data-label="Aksi">
                      <div className="row-actions">
                        {canGenerate && r.memberCount > 0 && (
                          <button
                            type="button"
                            className="button tiny primary"
                            disabled={busy}
                            onClick={() => void onAct({ action: "batch-generate-reports", classroomId: r.classroom.id }, `Rapor rombel ${r.classroom.name} berhasil digenerate.`)}
                          >
                            Generate
                          </button>
                        )}
                        <button type="button" className="button tiny secondary" onClick={() => { setClassroom(r.classroom.id); setTab("students"); }}>
                          Detail siswa
                        </button>
                        <button type="button" className="button tiny secondary" onClick={() => onNavigatePrint(r.classroom.id)}>
                          Cetak
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!classRows.length && <p className="muted padded">Belum ada rombongan belajar pada semester aktif.</p>}
          </div>
          <TablePaginationBar total={classPag.total} page={classPag.page} pageSize={classPag.pageSize} onPageChange={classPag.setPage} onPageSizeChange={classPag.setPageSize} label="rombel" />
          </>
        )}

        {tab === "tutors" && (
          <>
          <div className="table-scroll">
            <table className="responsive-table">
              <thead>
                <tr>
                  <th>Guru / Tutor</th>
                  <th>Beban Rombel-Mapel</th>
                  <th>Nilai Terisi</th>
                  <th>Nilai + Deskripsi Lengkap</th>
                  <th>Progres</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {tutorPag.paged.map(r => (
                  <tr key={r.user.id}>
                    <td data-label="Tutor"><strong>{r.user.name}</strong><small className="cell-sub">{r.user.username || r.user.nip || "—"}</small></td>
                    <td data-label="Beban">{r.pairCount} kelas-mapel</td>
                    <td data-label="Nilai">{r.scored}/{r.expected}</td>
                    <td data-label="Lengkap">{r.described}/{r.expected}</td>
                    <td data-label="Progres">
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <div className="progress-track" style={{ minWidth: 90 }}><span style={{ width: `${r.pct}%` }} /></div>
                        <strong>{r.pct}%</strong>
                      </div>
                    </td>
                    <td data-label="Status">
                      <span className={`badge ${r.pct === 100 && r.expected > 0 ? "green" : "amber"}`}>
                        {r.pct === 100 && r.expected > 0 ? "Selesai" : "Berjalan"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!tutorRows.length && <p className="muted padded">Belum ada penugasan tutor pada semester aktif.</p>}
          </div>
          <TablePaginationBar total={tutorPag.total} page={tutorPag.page} pageSize={tutorPag.pageSize} onPageChange={tutorPag.setPage} onPageSizeChange={tutorPag.setPageSize} label="tutor" />
          </>
        )}

        {tab === "students" && (
          <>
            <div className="filters" style={{ paddingTop: 12 }}>
              <div className="search-field">
                <Search size={16} />
                <input aria-label="Cari siswa" value={search} onChange={e => setSearch(e.target.value)} placeholder="Cari nama warga belajar atau NISN…" />
              </div>
              <div className="filter-right">
                {!isWaliFocus && <select aria-label="Filter paket" value={programFilter} onChange={e => { setProgramFilter(e.target.value); setClassroom(""); }}>
                  <option value="">Semua paket</option>
                  {programs.map(p => <option key={p} value={p}>Paket {p}</option>)}
                </select>}
                <select aria-label="Filter rombel" value={classroomId} onChange={e => setClassroom(e.target.value)}>
                  <option value="">{isWaliFocus ? "Semua rombel perwalian" : "Semua rombel"}</option>
                  {activeClasses.filter(c => !programFilter || c.program === programFilter).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                {(search || programFilter || classroomId) && <button type="button" className="button tiny secondary" onClick={() => { setSearch(""); setProgramFilter(""); setClassroom(""); }}>Reset filter</button>}
              </div>
            </div>

            <div className="table-scroll">
              <table className="responsive-table">
                <thead>
                  <tr>
                    <th>Warga belajar</th>
                    <th>Rombel</th>
                    <th>Kelengkapan Nilai</th>
                    <th>Status Rapor</th>
                    <th>Tindakan</th>
                  </tr>
                </thead>
                <tbody>
                  {studentPag.paged.map(s => {
                    const st = studentStatus(s);
                    return (
                      <tr key={s.id}>
                        <td data-label="Warga belajar">
                          <strong>{s.name}</strong>
                          <small className="cell-sub">{s.nisn || "NISN belum diisi"}</small>
                        </td>
                        <td data-label="Rombel">{className(s.classroomId)}</td>
                        <td data-label="Kelengkapan">
                          <span className={`badge ${st.filledGrades === st.expectedCount && st.expectedCount > 0 ? "green" : "amber"}`}>
                            Mapel {st.filledGrades}/{st.expectedCount}
                          </span>{" "}
                          <span className={`badge ${st.hasNote ? "green" : "neutral"}`}>
                            {st.hasNote ? "Wali siap" : "Wali kosong"}
                          </span>
                        </td>
                        <td data-label="Status">
                          <span className={`badge ${st.revisionReason ? "amber" : st.latestPublished ? "green" : st.readyToGenerate ? "blue" : "neutral"}`}>
                            {st.revisionReason ? "Revisi dibuka" : st.latestPublished ? `Siap cetak (v${st.latestPublished.revision})` : st.readyToGenerate ? "Siap digenerate" : "Belum lengkap"}
                          </span>
                          {st.revisionReason && <small className="cell-sub">{st.revisionReason}</small>}
                        </td>
                        <td data-label="Tindakan">
                          <div className="row-actions">
                            {canGenerate && (!st.latestPublished || st.revisionReason) && (
                              <button
                                type="button"
                                className={`button tiny ${st.readyToGenerate ? "primary" : "secondary"}`}
                                disabled={busy}
                                onClick={() => void onAct({ action: "generate-report", studentId: s.id }, `Rapor ${s.name} berhasil digenerate & siap dicetak.`)}
                              >
                                <CheckCircle2 size={13} />{st.revisionReason ? "Generate Revisi" : "Generate Rapor"}
                              </button>
                            )}
                            {st.latestPublished && (
                              <>
                                <a className="button tiny primary" target="_blank" href={`/cetak?id=${st.latestPublished.id}`}>
                                  <Printer size={13} />Cetak
                                </a>
                                <a className="button tiny secondary" href={`/api/pdf?id=${st.latestPublished.id}`}>
                                  PDF
                                </a>
                                <a className="button tiny secondary" target="_blank" href={`/cetak?student=${s.id}&type=transcript`}>
                                  Transkrip
                                </a>
                                {["admin", "kepala"].includes(data.user.role) && !st.revisionReason && (
                                  <button type="button" className="button tiny secondary" disabled={busy} onClick={() => onReportAction(st.latestPublished!, "revise")}>
                                    Revisi
                                  </button>
                                )}
                              </>
                            )}
                            {data.user.role === "admin" && (
                              <button type="button" className="button tiny secondary" disabled={busy} onClick={() => onOpenPortal(s)}>
                                <KeyRound size={12} />{data.portalKeys?.[s.id] ? "Portal aktif" : "Portal"}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {!filteredStudents.length && (
                <div className="empty">
                  <div className="empty-icon"><FileText size={26} strokeWidth={1.5} /></div>
                  <h3>Belum ada warga belajar pada filter ini</h3>
                  <p>Lengkapi data warga belajar, nilai, dan catatan wali kelas untuk meng-generate rapor.</p>
                </div>
              )}
            </div>
            <TablePaginationBar total={studentPag.total} page={studentPag.page} pageSize={studentPag.pageSize} onPageChange={studentPag.setPage} onPageSizeChange={studentPag.setPageSize} label="warga belajar" />
          </>
        )}
      </section>

      {!isWaliFocus && <section className="card archive-card">
        <div className="card-heading">
          <div>
            <h2>Arsip ZIP PDF massal</h2>
            <p>Antrean persisten untuk mengemas rapor terbit ke berkas ZIP (mendukung &gt;100 rapor)</p>
          </div>
          <div className="button-group">
            <select aria-label="Format ZIP PDF" className="role-switcher" value={zipDocType} onChange={e => setZipDocType(e.target.value as "report" | "complete" | "cover")}>
              <option value="report">Rapor semester</option>
              <option value="complete">Pelengkap dan rapor semester</option>
              <option value="cover">Pelengkap rapor (5 lembar)</option>
            </select>
            <button type="button" className="button primary" disabled={busy} onClick={() => onStartZipJob("create")}>
              <Archive size={16} />Buat arsip ZIP
            </button>
          </div>
        </div>
        {jobs.length > 0 ? (
          <div className="archive-list">
            {jobs.map(job => {
              const pct = job.total ? Math.round((job.progress / job.total) * 100) : 0;
              return (
                <div key={job.id}>
                  <span className={`round-icon ${job.status === "done" ? "green" : job.status === "failed" ? "" : "blue"}`}><Archive size={18} /></span>
                  <span>
                    <strong>{job.classroomId ? className(job.classroomId) : "Semua rombel"} · {job.docType}</strong>
                    <small>{job.status === "done" ? `Selesai (${job.total} rapor)` : job.status === "failed" ? `Gagal: ${job.error || "Terhenti"}` : job.status === "running" ? `Memproses ${job.progress}/${job.total} (${pct}%)` : `Dalam antrean (${job.total} rapor)`}</small>
                    {(job.status === "running" || job.status === "queued") && <div className="progress-track" style={{ marginTop: 6, maxWidth: 220 }}><span style={{ width: `${pct}%` }} /></div>}
                  </span>
                  <div className="row-actions">
                    {job.status === "done" && <a className="button tiny primary" href={`/api/jobs?id=${job.id}&download=1`}><ArrowDownToLine size={14} />Unduh ZIP</a>}
                    {(job.status === "failed" || job.status === "done") && <button type="button" className="button tiny secondary" disabled={busy} onClick={() => onStartZipJob("retry", job.id)}><RotateCcw size={13} />Ulangi</button>}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="muted padded">Belum ada antrean arsip ZIP. Klik &ldquo;Buat arsip ZIP&rdquo; setelah rapor digenerate.</p>
        )}
      </section>}

      {!isWaliFocus && <section className="card archive-card">
        <div className="card-heading">
          <div>
            <h2>Arsip penerbitan</h2>
            <p>Semua semester dan revisi yang sudah digenerate &amp; diterbitkan</p>
          </div>
          <span className="badge neutral">{data.reports.filter(r => r.status === "PUBLISHED").length} dokumen</span>
        </div>
        <div className="archive-list">
          {data.reports.filter(r => r.status === "PUBLISHED").slice(0, 30).map(r => (
            <div key={r.id}>
              <span className="round-icon green"><FileCheck2 size={19} /></span>
              <span><strong>{r.snapshot.student.name}</strong><small>{r.semester} · revisi {r.revision} · {formatDate(r.publishedAt)}</small></span>
              <a className="button tiny secondary" href={`/api/pdf?id=${r.id}`}>Unduh PDF</a>
              <a className="icon-button" title="Cetak arsip" target="_blank" href={`/cetak?id=${r.id}`}><ArrowRight size={17} /></a>
            </div>
          ))}
          {!data.reports.some(r => r.status === "PUBLISHED") && <p className="muted padded">Dokumen yang sudah terbit akan tersimpan di sini.</p>}
        </div>
      </section>}
    </div>
  );
}
