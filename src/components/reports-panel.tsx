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

function shortSubjectLabel(raw: string): string {
  const s = raw.trim();
  const l = s.toLowerCase();
  if (l.includes("agama islam")) return "PAI";
  if (l.includes("agama kristen")) return "PAK";
  if (l.includes("agama katolik")) return "PKat";
  if (l.includes("agama hindu")) return "PAH";
  if (l.includes("agama buddha")) return "PAB";
  if (l.includes("pancasila") || l.includes("kewarganegaraan")) return "PPKn";
  if (l.includes("bahasa indonesia")) return "B.Ind";
  if (l.includes("bahasa inggris")) return "B.Ing";
  if (l.includes("bahasa arab")) return "B.Arab";
  if (l.includes("bahasa daerah")) return "B.Dae";
  if (l.includes("matematika")) return "MTK";
  if (l.includes("ilmu pengetahuan alam") && l.includes("sosial")) return "IPAS";
  if (l.includes("ilmu pengetahuan alam") || l === "ipa") return "IPA";
  if (l.includes("ilmu pengetahuan sosial") || l === "ips") return "IPS";
  if (l.includes("jasmani") || l.includes("pjok") || l.includes("olahraga")) return "PJOK";
  if (l.includes("informatika") || l === "tik") return "Inf";
  if (l.includes("seni")) return "Seni";
  if (l.includes("prakarya")) return "Prak";
  if (l.includes("pemberdayaan")) return "Pbd";
  if (l.includes("keterampilan")) return "Ktr";
  if (l.includes("sejarah")) return "Sej";
  if (l.includes("geografi")) return "Geo";
  if (l.includes("ekonomi")) return "Eko";
  if (l.includes("sosiologi")) return "Sos";
  if (l.includes("fisika")) return "Fis";
  if (l.includes("kimia")) return "Kim";
  if (l.includes("biologi")) return "Bio";
  const words = s.split(/\s+/).filter(Boolean);
  if (words.length >= 2 && s.length > 8) return words.slice(0, 3).map(w => w[0]?.toUpperCase() || "").join("");
  return s.length > 7 ? s.slice(0, 7) : s;
}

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
  const [tab, setTab] = useState<ProgressTab>("matrix");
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

  // Ringkasan cepat untuk header Status Penilaian (khususnya fokus Wali Kelas)
  const scopedStudents = activeStudents.filter(s => (!classroomId || s.classroomId === classroomId) && (!programFilter || activeClasses.find(c => c.id === s.classroomId)?.program === programFilter));
  const scopedStatuses = scopedStudents.map(studentStatus);
  const kpiCompleteGrades = scopedStatuses.filter(s => s.expectedCount > 0 && s.filledGrades === s.expectedCount).length;
  const kpiNoted = scopedStatuses.filter(s => s.hasNote).length;
  const kpiPublished = scopedStatuses.filter(s => Boolean(s.latestPublished)).length;
  const kpiReady = scopedStatuses.filter(s => s.readyToGenerate).length;
  const hasPendingFinish = scopedStudents.length > 0 && scopedStatuses.some(s => !s.latestPublished || Boolean(s.revisionReason));

  return (
    <div className="stack">
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 8 }}>
        <a
          href="/?view=students"
          className="card"
          title="Buka Data Warga Belajar"
          style={{ padding: "10px 12px", borderLeft: "3px solid #2563eb", textDecoration: "none", color: "inherit", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}
        >
          <div>
            <div className="muted" style={{ fontSize: 11, fontWeight: 600 }}>Warga Belajar</div>
            <div style={{ fontSize: 18, fontWeight: 800, lineHeight: 1.2 }}>{scopedStudents.length}</div>
          </div>
          <span className="badge neutral" style={{ fontSize: 10.5 }}>{selectedClass ? selectedClass.name : `${activeClasses.length} rombel`}</span>
        </a>

        <a
          href="/?view=grades"
          className="card"
          title="Buka halaman Input Nilai"
          style={{ padding: "10px 12px", borderLeft: `3px solid ${kpiCompleteGrades === scopedStudents.length && scopedStudents.length > 0 ? "#16a34a" : "#d97706"}`, textDecoration: "none", color: "inherit", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}
        >
          <div>
            <div className="muted" style={{ fontSize: 11, fontWeight: 600 }}>Nilai Lengkap</div>
            <div style={{ fontSize: 18, fontWeight: 800, lineHeight: 1.2 }}>{kpiCompleteGrades}/{scopedStudents.length}</div>
          </div>
          <span className={`badge ${kpiCompleteGrades === scopedStudents.length && scopedStudents.length > 0 ? "green" : "amber"}`} style={{ fontSize: 10.5 }}>
            {scopedStudents.length ? `${Math.round((kpiCompleteGrades / scopedStudents.length) * 100)}%` : "—"}
          </span>
        </a>

        <a
          href="/?view=homeroom"
          className="card"
          title="Buka halaman Catatan Wali Kelas"
          style={{ padding: "10px 12px", borderLeft: `3px solid ${kpiNoted === scopedStudents.length && scopedStudents.length > 0 ? "#16a34a" : "#d97706"}`, textDecoration: "none", color: "inherit", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}
        >
          <div>
            <div className="muted" style={{ fontSize: 11, fontWeight: 600 }}>Catatan Wali</div>
            <div style={{ fontSize: 18, fontWeight: 800, lineHeight: 1.2 }}>{kpiNoted}/{scopedStudents.length}</div>
          </div>
          <span className={`badge ${kpiNoted === scopedStudents.length && scopedStudents.length > 0 ? "green" : "amber"}`} style={{ fontSize: 10.5 }}>
            {scopedStudents.length - kpiNoted > 0 ? `-${scopedStudents.length - kpiNoted}` : "Lengkap"}
          </span>
        </a>

        <button
          type="button"
          className="card"
          title="Buka halaman Cetak Rapor"
          onClick={() => onNavigatePrint(classroomId)}
          style={{ padding: "10px 12px", borderLeft: `3px solid ${kpiPublished === scopedStudents.length && scopedStudents.length > 0 ? "#16a34a" : "#7c3aed"}`, color: "inherit", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, textAlign: "left", cursor: "pointer", width: "100%" }}
        >
          <div>
            <div className="muted" style={{ fontSize: 11, fontWeight: 600 }}>Rapor Terbit</div>
            <div style={{ fontSize: 18, fontWeight: 800, lineHeight: 1.2 }}>{kpiPublished}/{scopedStudents.length}</div>
          </div>
          <span className={`badge ${kpiPublished === scopedStudents.length && scopedStudents.length > 0 ? "green" : "blue"}`} style={{ fontSize: 10.5 }}>
            {kpiReady > 0 ? `${kpiReady} siap` : kpiPublished === scopedStudents.length && scopedStudents.length > 0 ? "Selesai" : "Cetak"}
          </span>
        </button>
      </div>

      {!isWaliFocus && (
        <div
          className="card"
          style={{
            padding: "8px 14px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 8
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <Archive size={15} style={{ color: "var(--primary)" }} />
            <strong style={{ fontSize: 12.5 }}>Arsip ZIP Massal</strong>
            {jobs[0] && (
              <span className={`badge ${jobs[0].status === "done" ? "green" : jobs[0].status === "failed" ? "red" : "blue"}`} style={{ fontSize: 10.5 }}>
                {jobs[0].status === "done"
                  ? `Selesai (${jobs[0].total})`
                  : jobs[0].status === "failed"
                    ? "Gagal"
                    : `${jobs[0].progress}/${jobs[0].total}`}
              </span>
            )}
            {jobs[0]?.status === "done" && (
              <a className="button tiny secondary" href={`/api/jobs?id=${jobs[0].id}&download=1`}>
                <ArrowDownToLine size={13} />Unduh ZIP
              </a>
            )}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <select aria-label="Format ZIP PDF" className="users-size-select" value={zipDocType} onChange={e => setZipDocType(e.target.value as "report" | "complete" | "cover")}>
              <option value="report">Rapor semester</option>
              <option value="complete">Pelengkap + rapor</option>
              <option value="cover">Pelengkap (5 lbr)</option>
            </select>
            <button type="button" className="button tiny secondary" disabled={busy} onClick={() => onStartZipJob("create")}>
              <Archive size={13} />Buat ZIP
            </button>
          </div>
        </div>
      )}

      <section className="card">
        <div className="rpt-head">
          <div className="subtab-bar rpt-subtabs">
            <button type="button" className={`subtab-btn ${tab === "matrix" ? "active" : ""}`} onClick={() => setTab("matrix")}>Nilai Mapel</button>
            {(!isWaliFocus || activeClasses.length > 1) && <button type="button" className={`subtab-btn ${tab === "classes" ? "active" : ""}`} onClick={() => setTab("classes")}>Rombel ({activeClasses.length})</button>}
            {!isWaliFocus && <button type="button" className={`subtab-btn ${tab === "tutors" ? "active" : ""}`} onClick={() => setTab("tutors")}>Tutor ({tutorRows.length})</button>}
          </div>

          <div className="rpt-head-right">
            {(!isWaliFocus || activeClasses.length > 1) && (
              <>
                {!isWaliFocus && (
                  <select aria-label="Filter paket" value={programFilter} onChange={e => { setProgramFilter(e.target.value); setClassroom(""); }}>
                    <option value="">Semua paket</option>
                    {programs.map(p => <option key={p} value={p}>Paket {p}</option>)}
                  </select>
                )}
                <select aria-label="Filter rombel" value={tab === "matrix" ? matrixClass?.id || "" : classroomId} onChange={e => setClassroom(e.target.value)}>
                  {tab !== "matrix" && <option value="">Semua rombel</option>}
                  {packageClasses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </>
            )}
            {canGenerate && (
              <button
                type="button"
                className={`button tiny ${hasPendingFinish ? "primary" : "secondary"}`}
                disabled={busy || !hasPendingFinish}
                title={hasPendingFinish ? "Terbitkan seluruh rapor yang siap" : "Semua rapor sudah selesai diterbitkan"}
                onClick={() => void onAct(
                  { action: "finish-all-reports", program: programFilter || "", classroomId: classroomId || "" },
                  "Seluruh rapor siap terbit telah diselesaikan."
                )}
              >
                <Sparkles size={14} />{hasPendingFinish ? "Selesaikan Semua" : "Semua Selesai"}
              </button>
            )}
            {canRevise && selectedClass && (
              <button
                type="button"
                className="button tiny secondary"
                disabled={busy}
                onClick={() => void openRevisionClass(selectedClass.id, selectedClass.name)}
              >
                <RotateCcw size={14} />Revisi
              </button>
            )}
            <button type="button" className="button tiny secondary" onClick={() => onNavigatePrint(classroomId)}>
              <Printer size={14} />Cetak
            </button>
          </div>
        </div>

        {tab === "matrix" && (
          <div className="stack" style={{ padding: "10px 14px 14px", gap: 10 }}>
            {matrixClass && (
              <div className="rpt-matrix-meta" style={{ justifyContent: "space-between" }}>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                  <span><strong>{matrixClass.name}</strong> · {matrixStudents.length} siswa · {matrixSubjects.length} mapel</span>
                  {matrixDigest.stray > 0 && <span className="badge amber">{matrixDigest.stray} nilai luar mapping</span>}
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", fontSize: 11.5, fontWeight: 600 }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#15803d" }}>
                    <i style={{ width: 8, height: 8, borderRadius: 99, background: "#16a34a", display: "inline-block" }} />Nilai + Deskripsi
                  </span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#b45309" }}>
                    <i style={{ width: 8, height: 8, borderRadius: 99, background: "#f59e0b", display: "inline-block" }} />Tanpa Deskripsi
                  </span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#dc2626" }}>
                    <i style={{ width: 8, height: 8, borderRadius: 99, background: "#ef4444", display: "inline-block" }} />Belum Diisi
                  </span>
                </div>
              </div>
            )}

            {matrixClass && matrixSubjects.length > 0 && matrixStudents.length > 0 ? (
              <div className="table-scroll">
                <table className="ta-table">
                  <thead>
                    <tr>
                      <th style={{ width: 38 }}>No</th>
                      <th style={{ minWidth: 160 }}>Warga Belajar</th>
                      {matrixSubjects.map(s => {
                        const fullName = s.reportName || s.name;
                        return (
                          <th key={s.id} style={{ textAlign: "center", minWidth: 58, padding: "8px 4px", fontSize: 11.5 }} title={fullName}>
                            {shortSubjectLabel(fullName)}
                          </th>
                        );
                      })}
                      <th style={{ textAlign: "center", width: 64 }}>Rerata</th>
                    </tr>
                  </thead>
                  <tbody>
                    {matrixStudents.map((st, idx) => {
                      const entries = matrixSubjects.map(subj =>
                        data.grades.find(g => g.studentId === st.id && g.subjectId === subj.id && g.semester === semester)
                      );
                      const nums = entries.map(g => g?.score ?? null).filter((v): v is number => v !== null);
                      const avg = nums.length ? (nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(1) : "—";
                      return (
                        <tr key={st.id}>
                          <td className="ta-no-cell">{idx + 1}</td>
                          <td><strong>{st.name}</strong></td>
                          {entries.map((g, i) => {
                            const subj = matrixSubjects[i];
                            const fullName = subj.reportName || subj.name;
                            const hasScore = g?.score != null;
                            const hasDesc = Boolean(g?.description?.trim());
                            const cellBg = hasScore && hasDesc ? "#dcfce7" : hasScore ? "#fef3c7" : "#fee2e2";
                            const cellFg = hasScore && hasDesc ? "#166534" : hasScore ? "#92400e" : "#991b1b";
                            const statusTitle = `${fullName}: ${hasScore ? `Nilai ${scoreDisplay(g!.score)}` : "Nilai kosong"} · ${hasDesc ? "Deskripsi lengkap" : "Deskripsi kosong"}`;
                            return (
                              <td
                                key={subj.id}
                                title={statusTitle}
                                style={{ textAlign: "center", fontWeight: 700, padding: "6px 4px", background: cellBg, color: cellFg, borderLeft: "1px solid var(--border)" }}
                              >
                                {hasScore ? scoreDisplay(g!.score) : "—"}
                              </td>
                            );
                          })}
                          <td style={{ textAlign: "center", fontWeight: 800, borderLeft: "1px solid var(--border)" }}>{avg}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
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
    </div>
  );
}
