"use client";
import { useState } from "react";
import { Archive, ArrowDownToLine, ArrowRight, CheckCircle2, FileCheck2, FileText, KeyRound, Printer, RotateCcw, Search, Sparkles } from "lucide-react";
import type { BatchJob, Boot, Classroom, Report, Student, Subject } from "@/lib/types";
import { accountRoles } from "@/lib/access";
import { mappedSubjects, scoreDisplay } from "@/lib/domain";
import { compareSubjectOrder, orderGroup } from "@/lib/referensi";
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
  const canGenerate = ["admin", "wali", "kepala"].includes(data.user.role) || (data.user.role === "tutor" && activeClasses.some(c => c.waliId === data.user.id));
  const canRevise = ["admin", "kepala", "tutor", "wali"].includes(data.user.role);
  async function openRevisionClass(classroomIdTarget: string, classroomName: string) {
    const reason = window.prompt(`Alasan buka revisi untuk seluruh rapor terbit di ${classroomName}:`, "Perbaikan nilai/deskripsi rapor.");
    if (reason === null) return;
    if (!reason.trim()) {
      await confirmAction({ title: "Alasan revisi wajib diisi", description: "Tuliskan alasan revisi agar perubahan tercatat.", variant: "warning", confirmText: "Mengerti" });
      return;
    }
    await onAct({ action: "open-revision-class", classroomId: classroomIdTarget, semester, reason: reason.trim() }, `Revisi rapor kelas ${classroomName} dibuka. Nilai yang terkunci sekarang bisa diedit.`);
  }
  const packageClasses = activeClasses.filter(c => !programFilter || c.program === programFilter);
  const selectedClass = packageClasses.find(c => c.id === classroomId);
  const filteredClasses = packageClasses.filter(c => !classroomId || c.id === classroomId);
  const matrixClass = selectedClass || filteredClasses[0];
  const matrixStudents = matrixClass
    ? activeStudents.filter(s => s.classroomId === matrixClass.id).sort((a, b) => a.name.localeCompare(b.name, "id", { sensitivity: "base" }))
    : [];
  const byClass = new Map(activeClasses.map(c => [c.id, mappedSubjects(activeSubjects, c, data.classMappings[c.id])]));
  // Urutan yang sama persis dengan rapor/leger (lihat subjectsForReport): kelompok → nomor urut mapping → acuan kementerian.
  const matrixSubjects = matrixClass
    ? [...byClass.get(matrixClass.id)!].sort((a, b) => compareSubjectOrder(a, b, matrixClass.phase))
    : [];
  // Rekonsiliasi dengan Mapping Tampilan Rapor: perubahan pemakaian mapel ikut terlihat di sini.
  const mappingDigest = (c?: Classroom) => {
    if (!c) return { used: 0, excluded: 0, stray: 0, straySubjects: 0 };
    const mapping = data.classMappings[c.id];
    const scoped = activeSubjects.filter(s => s.program === c.program && s.semester === c.semester);
    const excluded = scoped.filter(s => mapping?.subjects[s.id]?.excluded);
    const memberIds = new Set(activeStudents.filter(s => s.classroomId === c.id).map(s => s.id));
    const stray = data.grades.filter(g =>
      g.semester === semester &&
      memberIds.has(g.studentId) &&
      (g.score != null || Boolean(g.description.trim())) &&
      excluded.some(s => s.id === g.subjectId)
    );
    return {
      used: (byClass.get(c.id) || []).length,
      excluded: excluded.length,
      stray: stray.length,
      straySubjects: new Set(stray.map(g => g.subjectId)).size
    };
  };
  const matrixDigest = mappingDigest(matrixClass);
  // Helper kelengkapan per siswa
  const studentStatus = (s: Student) => {
    const cls = activeClasses.find(c => c.id === s.classroomId);
    const expectedSubjs = byClass.get(s.classroomId) || [];
    // Kelengkapan dihitung dari daftar mapel hasil Mapping Tampilan Rapor, bukan seluruh mapel di database.
    const filledSet = new Set(expectedSubjs.filter(m => {
      const g = data.grades.find(item => item.studentId === s.id && item.subjectId === m.id && item.semester === semester);
      return g?.score != null && !!g.description.trim();
    }).map(m => m.id));
    const missing = expectedSubjs.filter(m => !filledSet.has(m.id)).map(m => m.reportName || m.name);
    const hr = data.homeroom.find(h => h.studentId === s.id && h.semester === semester);
    const hasNote = Boolean(hr?.note?.trim());
    const latestPublished = activeReports
      .filter(r => r.studentId === s.id && r.status === "PUBLISHED")
      .sort((a, b) => b.revision - a.revision)[0];
    const revisionReason = data.revisions?.[s.id];
    const readyToGenerate = expectedSubjs.length > 0 && filledSet.size === expectedSubjs.length && hasNote && Boolean(s.nisn) && (!latestPublished || Boolean(revisionReason));
    return { cls, expectedCount: expectedSubjs.length, filledGrades: filledSet.size, missing, hasNote, latestPublished, revisionReason, readyToGenerate };
  };

  // 1. Progres per Jenjang Paket
  const packageRows = programs.map(p => {
    const classes = activeClasses.filter(c => c.program === p);
    const students = activeStudents.filter(s => classes.some(c => c.id === s.classroomId));
    const statuses = students.map(studentStatus);
    const expected = statuses.reduce((sum, s) => sum + s.expectedCount, 0);
    const filled = statuses.reduce((sum, s) => sum + s.filledGrades, 0);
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
  const classRows = filteredClasses.map(c => {
    const members = activeStudents.filter(s => s.classroomId === c.id);
    const subjs = byClass.get(c.id) || [];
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
    .filter(u => u.active && accountRoles(u).some(r => ["tutor", "wali"].includes(r)))
    .map(u => {
      const pairs: { classroom: Classroom; subject: Subject }[] = [];
      for (const c of filteredClasses) {
        for (const s of byClass.get(c.id) || []) {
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
            <h2>Status Penilaian &amp; Rapor · {semester}</h2>
            <p>Pantau kelengkapan nilai, lalu generate rapor saat data sudah siap.</p>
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
            {canRevise && selectedClass && (
              <button
                type="button"
                className="button secondary"
                disabled={busy}
                onClick={() => void openRevisionClass(selectedClass.id, selectedClass.name)}
              >
                <RotateCcw size={15} />Buka Revisi Kelas
              </button>
            )}
            <button type="button" className="button secondary" onClick={() => onNavigatePrint(classroomId)}>
              <Printer size={15} />Pusat Cetak &amp; Leger
            </button>
          </div>
        </div>

        <div className="filters" style={{ paddingTop: 10, paddingBottom: 10, alignItems: "center", gap: 10 }}>
          <div className="subtab-bar" style={{ border: 0, padding: 0, background: "transparent", flex: "1 1 320px" }}>
            <button type="button" className={`subtab-btn ${tab === "students" ? "active" : ""}`} onClick={() => setTab("students")}>Siswa ({activeStudents.length})</button>
            <button type="button" className={`subtab-btn ${tab === "matrix" ? "active" : ""}`} onClick={() => setTab("matrix")}>Nilai per Mapel</button>
            {(!isWaliFocus || activeClasses.length > 1) && <button type="button" className={`subtab-btn ${tab === "classes" ? "active" : ""}`} onClick={() => setTab("classes")}>Rombel ({activeClasses.length})</button>}
            {!isWaliFocus && <button type="button" className={`subtab-btn ${tab === "tutors" ? "active" : ""}`} onClick={() => setTab("tutors")}>Tutor ({tutorRows.length})</button>}
          </div>
          {(!isWaliFocus || activeClasses.length > 1) && (
            <div className="filter-right" style={{ marginLeft: "auto" }}>
              {!isWaliFocus && <select aria-label="Filter paket" value={programFilter} onChange={e => { setProgramFilter(e.target.value); setClassroom(""); }}>
                <option value="">Semua paket</option>
                {programs.map(p => <option key={p} value={p}>Paket {p}</option>)}
              </select>}
              <select aria-label="Filter rombel" value={tab === "matrix" ? matrixClass?.id || "" : classroomId} onChange={e => setClassroom(e.target.value)}>
                {tab !== "matrix" && <option value="">Semua rombel</option>}
                {packageClasses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
          )}
        </div>

        {tab === "matrix" && (
          <div className="stack" style={{ padding: "14px 18px", gap: 16 }}>
            <div className="users-toolbar" style={{ padding: 0, border: 0 }}>
              <div className="users-toolbar-left">
                {matrixClass && (
                  <span className="muted" style={{ fontSize: 12 }}>
                    Wali Kelas: <strong>{personName(matrixClass.waliId)}</strong> · {matrixStudents.length} siswa · {matrixSubjects.length} mapel (hanya baca, nilai hanya diubah tutor pengampu)
                  </span>
                )}
              </div>
            </div>

            {matrixClass && (
              <div className="grade-context-bar" style={{ margin: 0 }}>
                <div className="grade-context-meta">
                  <span>Mapel dipakai: <strong>{matrixDigest.used}</strong></span>
                  <span>Dikecualikan dari rapor: <strong>{matrixDigest.excluded}</strong></span>
                  <span>Nilai di luar mapping: <strong>{matrixDigest.stray}</strong></span>
                  <span>Urutan &amp; nama: <strong>mengikuti Mapping Tampilan Rapor</strong></span>
                </div>
                <span className="muted" style={{ fontSize: 11 }}>
                  {matrixDigest.excluded > 0
                    ? `${matrixDigest.excluded} mapel tidak ikut tercetak.${matrixDigest.stray > 0
                        ? ` ${matrixDigest.stray} nilai pada ${matrixDigest.straySubjects} mapel tersebut tidak dihitung di sini.`
                        : " Tidak ada nilai tersimpan di luar mapping."}`
                    : "Seluruh mapel rombel ini ikut tercetak pada rapor."}
                </span>
              </div>
            )}

            {matrixClass && matrixSubjects.length > 0 && matrixStudents.length > 0 ? (
              <>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start", flexWrap: "wrap", marginBottom: 10 }}>
                    <div>
                      <strong style={{ display: "block", fontSize: 14, marginBottom: 4 }}>Status Penilaian Oleh Guru Mapel</strong>
                      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                        Nama, urutan, kelompok dan SKK diambil dari Mapping Tampilan Rapor, sehingga daftar ini sama persis
                        dengan yang akan tercetak pada rapor.
                      </p>
                    </div>
                    {matrixClass && <span className="badge neutral">{matrixClass.name}</span>}
                  </div>
                  <div className="table-scroll">
                    <table className="responsive-table ta-table">
                      <thead>
                        <tr>
                          <th style={{ width: 56 }}>No</th>
                          <th>Nama Mapel</th>
                          <th style={{ textAlign: "center", minWidth: 86 }} title="Nomor urut pada rapor">Posisi</th>
                          <th style={{ minWidth: 150 }}>Kelompok · SKK</th>
                          <th style={{ textAlign: "center", minWidth: 140 }}>Nilai Rapor</th>
                          <th style={{ textAlign: "center", minWidth: 140 }}>Deskripsi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {matrixSubjects.map((subj, i) => {
                          const grades = matrixStudents
                            .map(st => data.grades.find(g => g.studentId === st.id && g.subjectId === subj.id && g.semester === semester))
                            .filter((g): g is NonNullable<typeof g> => Boolean(g));
                          const nilaiCount = grades.filter(g => g.score !== null).length;
                          const descCount = grades.filter(g => Boolean(g.description?.trim())).length;
                          const total = matrixStudents.length;
                          const nilaiPct = total ? Math.round((nilaiCount / total) * 100) : 0;
                          const descPct = total ? Math.round((descCount / total) * 100) : 0;
                          const nilaiDone = total > 0 && nilaiCount === total;
                          const descDone = total > 0 && descCount === total;
                          return (
                            <tr key={subj.id}>
                              <td data-label="No" className="ta-no-cell">{i + 1}</td>
                              <td data-label="Nama Mapel">
                                <strong>{subj.reportName || subj.name}</strong>
                                <small className="cell-sub">
                                  {[
                                    subj.reportName && subj.reportName !== subj.name ? `Nama sumber: ${subj.name}` : "",
                                    subj.source === "dapodik" ? "Dapodik" : "Penambahan lokal",
                                    subj.code ? `Kode ${subj.code}` : ""
                                  ].filter(Boolean).join(" · ")}
                                </small>
                              </td>
                              <td data-label="Posisi" style={{ textAlign: "center" }}>
                                <strong style={{ fontSize: 14 }}>{i + 1}</strong>
                                <small className="cell-sub">{subj.order ? `urut mapping #${subj.order}` : "urut acuan kementerian"}</small>
                              </td>
                              <td data-label="Kelompok">
                                <span className="badge neutral">{orderGroup(subj)}</span>
                                <small className="cell-sub">SKK {subj.skk}</small>
                              </td>
                              <td data-label="Nilai Rapor" style={{ textAlign: "center" }}>
                                <div style={{ display: "grid", gap: 4, justifyItems: "center" }}>
                                  <span className={`badge ${nilaiDone ? "green" : "red"}`} style={!nilaiDone ? { background: "#fef2f2", color: "#dc2626", borderColor: "#fecaca" } : undefined}>{nilaiCount}/{total}</span>
                                  <div className="progress-track" style={{ width: "100%", maxWidth: 120 }}><span style={{ width: `${nilaiPct}%`, background: nilaiDone ? "#16a34a" : "#ef4444" }} /></div>
                                </div>
                              </td>
                              <td data-label="Deskripsi" style={{ textAlign: "center" }}>
                                <div style={{ display: "grid", gap: 4, justifyItems: "center" }}>
                                  <span className={`badge ${descDone ? "green" : "red"}`} style={!descDone ? { background: "#fef2f2", color: "#dc2626", borderColor: "#fecaca" } : undefined}>{descCount}/{total}</span>
                                  <div className="progress-track" style={{ width: "100%", maxWidth: 120 }}><span style={{ width: `${descPct}%`, background: descDone ? "#16a34a" : "#ef4444" }} /></div>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div style={{ marginTop: 16 }}>
                  <strong style={{ display: "block", fontSize: 13, marginBottom: 8 }}>2. Daftar Nilai Siswa (Baca Saja)</strong>
                  <div className="table-scroll">
                    <table className="ta-table">
                      <thead>
                        <tr>
                          <th style={{ width: 44 }}>No</th>
                          <th>Nama Siswa</th>
                          {matrixSubjects.map(s => <th key={s.id} style={{ textAlign: "center", minWidth: 72 }} title={s.reportName || s.name}>{(s.reportName || s.name).slice(0, 10)}</th>)}
                          <th style={{ textAlign: "center" }}>Rata-rata</th>
                        </tr>
                      </thead>
                      <tbody>
                        {matrixStudents.map((st, idx) => {
                          const vals = matrixSubjects.map(subj => data.grades.find(g => g.studentId === st.id && g.subjectId === subj.id && g.semester === semester)?.score ?? null);
                          const nums = vals.filter((v): v is number => v !== null);
                          const avg = nums.length ? (nums.reduce((a,b)=>a+b,0)/nums.length).toFixed(1) : "—";
                          return (
                            <tr key={st.id}>
                              <td>{idx + 1}</td>
                              <td><strong>{st.name}</strong><small className="cell-sub">{st.nisn || "?"}</small></td>
                              {vals.map((v,i)=><td key={matrixSubjects[i].id} style={{ textAlign:"center" }}>{v === null ? <span className="muted">?</span> : scoreDisplay(v)}</td>)}
                              <td style={{ textAlign:"center", fontWeight:700 }}>{avg}</td>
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
                <h3>
                  {!matrixClass ? "Belum ada data rombel atau mata pelajaran"
                    : !matrixSubjects.length ? "Rombel ini tidak memakai mata pelajaran apa pun"
                    : "Rombel ini belum memiliki warga belajar"}
                </h3>
                <p>
                  {!matrixClass
                    ? "Pilih rombel untuk melihat kelengkapan, urutan mapel, dan nilai siswa."
                    : !matrixSubjects.length
                      ? "Seluruh mata pelajaran rombel ini sedang dikecualikan dari rapor. Buka menu Mapping Tampilan Rapor untuk mengembalikan mapel yang dibutuhkan."
                      : "Tambahkan warga belajar pada rombel ini agar status penilaian dan progres rapornya bisa dihitung."}
                </p>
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
                        {canRevise && r.pubCount > 0 && (
                          <button
                            type="button"
                            className="button tiny secondary"
                            disabled={busy}
                            onClick={() => void openRevisionClass(r.classroom.id, r.classroom.name)}
                          >
                            <RotateCcw size={13} />Buka Revisi Kelas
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
            <div className="filters" style={{ paddingTop: 0 }}>
              <div className="search-field">
                <Search size={16} />
                <input aria-label="Cari siswa" value={search} onChange={e => setSearch(e.target.value)} placeholder="Cari nama siswa / NISN…" />
              </div>
              <div className="filter-right">
                {(search || programFilter || classroomId) && <button type="button" className="button tiny secondary" onClick={() => { setSearch(""); setProgramFilter(""); setClassroom(""); }}>Reset</button>}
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
                          <span
                            className={`badge ${st.filledGrades === st.expectedCount && st.expectedCount > 0 ? "green" : "amber"}`}
                            title={st.missing.length ? `Belum lengkap: ${st.missing.join(", ")}` : "Seluruh mapel pada mapping sudah lengkap"}
                          >
                            Mapel {st.filledGrades}/{st.expectedCount}
                          </span>{" "}
                          <span className={`badge ${st.hasNote ? "green" : "neutral"}`}>
                            {st.hasNote ? "Wali siap" : "Wali kosong"}
                          </span>
                          {!!st.missing.length && (
                            <small className="cell-sub">
                              Belum: {st.missing.slice(0, 3).join(", ")}{st.missing.length > 3 ? ` +${st.missing.length - 3} mapel lagi` : ""}
                            </small>
                          )}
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
