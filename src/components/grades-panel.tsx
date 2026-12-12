"use client";
import { useEffect, useMemo, useState } from "react";
import { ArrowDownToLine, ArrowRight, BookMarked, Check, ClipboardCheck, FileSpreadsheet, Lock, Pencil, RotateCcw, Search, Send, Sparkles, Trash2 } from "lucide-react";
import type { Boot, Classroom, Grade, Student, Subject } from "@/lib/types";
import { composeCompetencyDescription, formatPersonName, scoreDisplay } from "@/lib/domain";
import { confirmAction } from "./alpine-dialog";
import { TablePaginationBar, useTablePagination } from "./table-pagination";

interface DraftValue {
  score: string;
  originalScore: string;
  remedialScore: string;
  remedialPolicy: "tertinggi" | "terbaru";
  description: string;
  achieved: string[];
  improvement: string[];
  manualDescription?: boolean;
}

type GradeTab = "input" | "descriptions" | "saved";

export function GradesPanel({
  data,
  semester,
  activeClasses,
  activeSubjects,
  activeGrades,
  activeReports,
  filteredStudents,
  classroomId,
  subjectId,
  selectedClass,
  completion,
  busy,
  setClassroom,
  setSubject,
  onNavigate,
  onEditGrade,
  onTriggerImport,
  onAct
}: {
  data: Boot;
  semester: string;
  activeClasses: Classroom[];
  activeSubjects: Subject[];
  activeGrades: Grade[];
  activeReports: Boot["reports"];
  filteredStudents: Student[];
  classroomId: string;
  subjectId: string;
  selectedClass?: Classroom;
  completion: number;
  busy: boolean;
  setClassroom: (id: string) => void;
  setSubject: (id: string) => void;
  onNavigate: (view: "objectives" | "homeroom" | "reports") => void;
  onEditGrade: (record: object) => void;
  onTriggerImport: () => void;
  onAct: (payload: Record<string, unknown>, message?: string) => Promise<boolean>;
}) {
  const isPeriodLocked = (() => {
    if (data.user.role === "admin") return false;
    const lock = data.gradingLock;
    if (!lock) return false;
    if (lock.locked) return true;
    if (classroomId && lock.lockedClassIds?.includes(classroomId)) return true;
    if (lock.lockDate && /^\d{4}-\d{2}-\d{2}$/.test(lock.lockDate)) {
      const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
      if (today > lock.lockDate) return true;
    }
    return false;
  })();
  const canEdit = !isPeriodLocked && ["admin", "tutor"].includes(data.user.role);
  const [tab, setTab] = useState<GradeTab>(canEdit ? "input" : "saved");
  const [tpCompact, setTpCompact] = useState(true);
  const [remedialMode, setRemedialMode] = useState(false);
  const [remedialPolicy, setRemedialPolicy] = useState<"tertinggi" | "terbaru">("tertinggi");
  const [drafts, setDrafts] = useState<Record<string, DraftValue>>({});
  const [studentSearch, setStudentSearch] = useState("");

  // Urutkan nama siswa sesuai abjad A-Z secara konsisten
  const sortedStudents = useMemo(
    () =>
      [...filteredStudents]
        .filter(s => !studentSearch.trim() || `${s.name} ${s.nisn} ${s.nis}`.toLowerCase().includes(studentSearch.trim().toLowerCase()))
        .sort((a, b) => a.name.localeCompare(b.name, "id", { sensitivity: "base" })),
    [filteredStudents, studentSearch]
  );
  const studentsPager = useTablePagination(sortedStudents, 25);

  const availableSubjects = activeSubjects.filter(s => {
    if (selectedClass && s.program !== selectedClass.program) return false;
    if (data.user.role !== "tutor") return true;
    if (s.teacherId === data.user.id) return true;
    return !selectedClass || data.assignments.some(a => a.userId === data.user.id && a.subjectId === s.id && a.classroomId === selectedClass.id);
  });

  const selectedSubject = availableSubjects.find(s => s.id === subjectId);
  const linkedObjectives = subjectId ? data.objectives.filter(o => o.subjectId === subjectId) : [];

  const isLocked = (studentId: string) => {
    if (data.user.role === "tutor" && subjectId) {
      const g = data.grades.find(item => item.studentId === studentId && item.subjectId === subjectId && item.semester === semester);
      if (g?.workflowStatus === "TERKIRIM" || g?.workflowStatus === "TERVERIFIKASI") return true;
    }
    const reports = activeReports.filter(r => r.studentId === studentId);
    if (!reports.length) return false;
    if (reports.some(r => r.status !== "PUBLISHED")) return true;
    return !data.revisions?.[studentId];
  };

  useEffect(() => {
    if (!classroomId || !subjectId) {
      setDrafts({});
      return;
    }
    const next: Record<string, DraftValue> = {};
    for (const s of filteredStudents) {
      const g = data.grades.find(item => item.studentId === s.id && item.subjectId === subjectId && item.semester === semester);
      next[s.id] = {
        score: g?.score === null || g?.score === undefined ? "" : String(g.score),
        originalScore: g?.originalScore === null || g?.originalScore === undefined ? (g?.score === null || g?.score === undefined ? "" : String(g.score)) : String(g.originalScore),
        remedialScore: g?.remedialScore === null || g?.remedialScore === undefined ? "" : String(g.remedialScore),
        remedialPolicy: g?.remedialPolicy || "tertinggi",
        description: g?.description || "",
        achieved: g?.achievedObjectiveIds || [],
        improvement: g?.improvementObjectiveIds || [],
        manualDescription: Boolean(g?.description && !(g.achievedObjectiveIds?.length || g.improvementObjectiveIds?.length))
      };
    }
    setDrafts(next);
  }, [classroomId, subjectId, semester, data.grades, filteredStudents]);

  function getDraft(studentId: string): DraftValue {
    if (drafts[studentId]) return drafts[studentId];
    const g = data.grades.find(item => item.studentId === studentId && item.subjectId === subjectId && item.semester === semester);
    return {
      score: g?.score === null || g?.score === undefined ? "" : String(g.score),
      originalScore: g?.originalScore === null || g?.originalScore === undefined ? (g?.score === null || g?.score === undefined ? "" : String(g.score)) : String(g.originalScore),
      remedialScore: g?.remedialScore === null || g?.remedialScore === undefined ? "" : String(g.remedialScore),
      remedialPolicy: g?.remedialPolicy || "tertinggi",
      description: g?.description || "",
      achieved: g?.achievedObjectiveIds || [],
      improvement: g?.improvementObjectiveIds || []
    };
  }

  function updateRemedial(studentId: string, field: "originalScore" | "remedialScore", raw: string) {
    setDrafts(prev => {
      const cur = prev[studentId] || getDraft(studentId);
      const next = { ...cur, [field]: raw, remedialPolicy };
      const origNum = next.originalScore.trim() === "" ? null : Number(next.originalScore);
      const remNum = next.remedialScore.trim() === "" ? null : Number(next.remedialScore);
      let finalScore: number | null = origNum;
      if (remNum !== null && !Number.isNaN(remNum)) {
        if (origNum === null || Number.isNaN(origNum)) finalScore = remNum;
        else finalScore = remedialPolicy === "tertinggi" ? Math.max(origNum, remNum) : remNum;
      }
      next.score = finalScore === null ? "" : String(finalScore);
      if (!next.manualDescription && (next.achieved.length || next.improvement.length)) {
        next.description = autoCompose(next);
      }
      return { ...prev, [studentId]: next };
    });
  }

  function autoCompose(next: DraftValue) {
    if (!selectedSubject) return next.description;
    const scoreNum = next.score.trim() === "" ? null : Number(next.score);
    const achievedTexts = next.achieved
      .map(id => linkedObjectives.find(o => o.id === id)?.description || "")
      .filter(Boolean);
    const improvementTexts = next.improvement
      .map(id => linkedObjectives.find(o => o.id === id)?.description || "")
      .filter(Boolean);
    return composeCompetencyDescription(selectedSubject.name, achievedTexts, improvementTexts, Number.isFinite(scoreNum) ? scoreNum : null);
  }

  function updateScore(studentId: string, score: string) {
    setDrafts(prev => {
      const cur = prev[studentId] || getDraft(studentId);
      const updated: DraftValue = { ...cur, score };
      if (!cur.manualDescription && (cur.achieved.length || cur.improvement.length)) {
        updated.description = autoCompose(updated);
      }
      return { ...prev, [studentId]: updated };
    });
  }

  function toggleTp(studentId: string, objectiveId: string, bucket: "achieved" | "improvement") {
    setDrafts(prev => {
      const cur = prev[studentId] || getDraft(studentId);
      const other = bucket === "achieved" ? "improvement" : "achieved";
      const exists = cur[bucket].includes(objectiveId);
      const nextBucket = exists ? cur[bucket].filter(id => id !== objectiveId) : [...cur[bucket], objectiveId];
      const nextOther = exists ? cur[other] : cur[other].filter(id => id !== objectiveId);
      const updated: DraftValue = {
        ...cur,
        [bucket]: nextBucket,
        [other]: nextOther,
        manualDescription: false
      };
      updated.description = autoCompose(updated);
      return { ...prev, [studentId]: updated };
    });
  }

  function markAllTpAchieved(studentId: string) {
    if (!linkedObjectives.length) return;
    setDrafts(prev => {
      const cur = prev[studentId] || getDraft(studentId);
      const allIds = linkedObjectives.map(o => o.id);
      const alreadyAll = allIds.every(id => cur.achieved.includes(id));
      const updated: DraftValue = {
        ...cur,
        achieved: alreadyAll ? [] : allIds,
        improvement: [],
        manualDescription: false
      };
      updated.description = autoCompose(updated);
      return { ...prev, [studentId]: updated };
    });
  }

  function updateDescription(studentId: string, description: string) {
    setDrafts(prev => {
      const cur = prev[studentId] || getDraft(studentId);
      return { ...prev, [studentId]: { ...cur, description, manualDescription: true } };
    });
  }

  function generateAllDescriptions() {
    if (!selectedSubject) return;
    setDrafts(prev => {
      const next = { ...prev };
      for (const s of filteredStudents) {
        if (isLocked(s.id)) continue;
        const cur = next[s.id] || getDraft(s.id);
        if (cur.score.trim() === "" && !cur.achieved.length && !cur.improvement.length) continue;
        const composed = autoCompose(cur);
        if (composed) next[s.id] = { ...cur, description: composed, manualDescription: false };
      }
      return next;
    });
  }

  const sameList = (a: string[] = [], b: string[] = []) => a.length === b.length && a.every((v, i) => v === b[i]);

  const changedRecords = canEdit && classroomId && subjectId ? filteredStudents.flatMap(s => {
    if (isLocked(s.id)) return [];
    const cur = drafts[s.id];
    if (!cur) return [];
    const old = data.grades.find(g => g.studentId === s.id && g.subjectId === subjectId && g.semester === semester);
    const nextScore = cur.score.trim() === "" ? null : Number(cur.score);
    const nextOrig = cur.originalScore.trim() === "" ? null : Number(cur.originalScore);
    const nextRem = cur.remedialScore.trim() === "" ? null : Number(cur.remedialScore);
    const nextDesc = cur.description.trim();
    const oldScore = old?.score ?? null;
    const oldOrig = old?.originalScore ?? null;
    const oldRem = old?.remedialScore ?? null;
    const oldDesc = (old?.description || "").trim();
    const oldAch = old?.achievedObjectiveIds || [];
    const oldImp = old?.improvementObjectiveIds || [];
    const remChanged = nextRem !== oldRem || (nextRem !== null && nextOrig !== oldOrig);
    if (nextScore === oldScore && !remChanged && nextDesc === oldDesc && sameList(cur.achieved, oldAch) && sameList(cur.improvement, oldImp)) return [];
    return [{
      ...(old ? { id: old.id, version: old.version } : {}),
      studentId: s.id,
      subjectId,
      semester,
      score: nextScore,
      ...(nextRem !== null ? { originalScore: nextOrig ?? oldScore, remedialScore: nextRem, remedialPolicy: cur.remedialPolicy } : {}),
      description: nextDesc,
      achievedObjectiveIds: cur.achieved,
      improvementObjectiveIds: cur.improvement
    }];
  }) : [];

  async function saveChanges() {
    if (!changedRecords.length) return;
    await onAct({ action: "batch-grades", records: changedRecords }, `${changedRecords.length} nilai & deskripsi berhasil disimpan.`);
  }

  const assignedTutorId = selectedClass && selectedSubject
    ? (data.assignments.find(a => a.classroomId === selectedClass.id && a.subjectId === selectedSubject.id)?.userId || selectedSubject.teacherId)
    : "";
  const assignedTutorName = formatPersonName(data.users.find(u => u.id === assignedTutorId)) || "Belum ditugaskan";
  const classCompleteCount = classroomId && subjectId
    ? filteredStudents.filter(s => {
        const g = data.grades.find(item => item.studentId === s.id && item.subjectId === subjectId && item.semester === semester);
        return g?.score != null && !!g.description.trim();
      }).length
    : 0;
  const savedGradesCount = classroomId && subjectId
    ? filteredStudents.filter(s => data.grades.some(item => item.studentId === s.id && item.subjectId === subjectId && item.semester === semester)).length
    : 0;

  const subjectClassGrades = classroomId && subjectId
    ? filteredStudents
        .map(s => data.grades.find(item => item.studentId === s.id && item.subjectId === subjectId && item.semester === semester))
        .filter((g): g is Grade => Boolean(g))
    : [];
  const workflowSummary = (() => {
    if (!subjectClassGrades.length) return { status: "BELUM_MULAI" as const, label: "Belum Mulai", tone: "neutral", note: "" };
    const rev = subjectClassGrades.find(g => g.workflowStatus === "PERLU_REVISI");
    if (rev) return { status: "PERLU_REVISI" as const, label: "Perlu Revisi", tone: "amber", note: rev.reviewNote || "" };
    if (subjectClassGrades.length === filteredStudents.length && subjectClassGrades.every(g => g.workflowStatus === "TERVERIFIKASI")) {
      return { status: "TERVERIFIKASI" as const, label: "Terverifikasi Wali", tone: "green", note: "" };
    }
    if (subjectClassGrades.length === filteredStudents.length && subjectClassGrades.every(g => g.workflowStatus === "TERKIRIM" || g.workflowStatus === "TERVERIFIKASI")) {
      return { status: "TERKIRIM" as const, label: "Terkirim ke Wali", tone: "blue", note: "" };
    }
    return { status: "DRAF" as const, label: "Draf", tone: "amber", note: "" };
  })();

  async function submitSubjectGrades() {
    if (!selectedClass || !selectedSubject) return;
    const ok = await confirmAction({
      title: `Kirim Nilai ${selectedSubject.name} ke Wali Kelas?`,
      description: `Seluruh ${filteredStudents.length} nilai pada rombel ${selectedClass.name} akan dikunci untuk tutor sampai diverifikasi atau dikembalikan oleh Wali Kelas.`,
      variant: "primary",
      icon: "info",
      confirmText: "Kirim Nilai"
    });
    if (!ok) return;
    await onAct(
      { action: "submit-subject-grades", classroomId: selectedClass.id, subjectId: selectedSubject.id },
      `Nilai ${selectedSubject.name} (${selectedClass.name}) berhasil dikirim ke Wali Kelas.`
    );
  }

  return (
    <section className="card">
      <div className="card-heading">
        <div>
          <h2>Input Nilai <span className="count-pill">{completion}%</span></h2>
          <p>{activeGrades.length} nilai terisi · urut abjad A–Z · nilai kosong berbeda dari nol</p>
        </div>
        <div className="button-group">
          {canEdit && classroomId && subjectId && changedRecords.length > 0 && (
            <button type="button" className="button primary" disabled={busy} onClick={() => void saveChanges()}>
              <Check size={15} />Simpan ({changedRecords.length})
            </button>
          )}
          <a className="button secondary" href={`/api/export?type=template&classroom=${encodeURIComponent(classroomId)}&subject=${encodeURIComponent(subjectId)}`}>
            <ArrowDownToLine size={15} />Template Excel
          </a>
          {canEdit && (
            <button type="button" className="button secondary" onClick={onTriggerImport} disabled={busy}>
              <FileSpreadsheet size={15} />Impor Excel
            </button>
          )}
        </div>
      </div>

      <div className="grade-selectors">
        <label>
          Rombongan belajar
          <select value={classroomId} onChange={e => { setClassroom(e.target.value); setSubject(""); setStudentSearch(""); }}>
            <option value="">Pilih rombel…</option>
            {activeClasses.map(c => <option key={c.id} value={c.id}>{c.name} · Paket {c.program}</option>)}
          </select>
        </label>
        <label>
          Mata pelajaran
          <select value={subjectId} onChange={e => setSubject(e.target.value)}>
            <option value="">Pilih mata pelajaran…</option>
            {availableSubjects.map(s => <option key={s.id} value={s.id}>{s.reportName || s.name} · Paket {s.program}</option>)}
          </select>
        </label>
        {classroomId && subjectId && (
          <label>
            Cari siswa
            <div className="search-field" style={{ maxWidth: "none" }}>
              <Search size={15} />
              <input value={studentSearch} onChange={e => setStudentSearch(e.target.value)} placeholder="Cari nama / NISN…" />
            </div>
          </label>
        )}
        {(classroomId || subjectId || studentSearch) && (
          <label style={{ width: "auto" }}>
            &nbsp;
            <button type="button" className="button secondary tiny" onClick={() => { setClassroom(""); setSubject(""); setStudentSearch(""); }}>Reset filter</button>
          </label>
        )}
      </div>

      {isPeriodLocked && (
        <div className="field-note" style={{ margin: "0 18px 12px", color: "#92400e", borderColor: "#f59e0b66", background: "#fffbeb" }}>
          <Lock size={15} />
          <span><strong>Periode input nilai ditutup:</strong> {data.gradingLock?.note || "Administrator sedang mengunci pengisian nilai. Hubungi Admin PKBM jika perlu perpanjangan."}</span>
        </div>
      )}

      {classroomId && subjectId && selectedSubject && (
        <>
          <div className="grade-context-bar" style={{ margin: "0 18px 12px" }}>
            <div className="grade-context-meta">
              <span>Tutor: <strong>{assignedTutorName}</strong></span>
              <span>SKK: <strong>{selectedSubject.skk}</strong></span>
              <span>TP: <strong>{linkedObjectives.length}</strong></span>
              <span>Lengkap: <strong>{classCompleteCount}/{filteredStudents.length}</strong></span>
              <span className={`ta-pill with-dot ${workflowSummary.tone}`}><i />{workflowSummary.label}</span>
            </div>
            <div className="button-group">
              {canEdit && (workflowSummary.status === "DRAF" || workflowSummary.status === "PERLU_REVISI") && classCompleteCount === filteredStudents.length && filteredStudents.length > 0 && changedRecords.length === 0 && (
                <button type="button" className="button tiny primary" disabled={busy} onClick={() => void submitSubjectGrades()}>
                  <Send size={13} />Kirim ke Wali
                </button>
              )}
              <button type="button" className="text-button" onClick={() => onNavigate("objectives")}><BookMarked size={13} />Kelola TP</button>
            </div>
          </div>

          {workflowSummary.status === "PERLU_REVISI" && (
            <div className="field-note" style={{ margin: "0 18px 12px", color: "#92400e", borderColor: "#f59e0b66", background: "#fffbeb" }}>
              <RotateCcw size={15} />
              <span><strong>Dikembalikan Wali Kelas (Perlu Revisi):</strong> {workflowSummary.note || "Silakan periksa kembali nilai/deskripsi lalu kirim ulang."}</span>
            </div>
          )}

          <div className="subtab-bar">
            {canEdit && (
              <>
                <button type="button" className={`subtab-btn ${tab === "input" ? "active" : ""}`} onClick={() => setTab("input")}>
                  1. Input Nilai{linkedObjectives.length > 0 ? ` & TP (${linkedObjectives.length})` : ""}
                </button>
                <button type="button" className={`subtab-btn ${tab === "descriptions" ? "active" : ""}`} onClick={() => setTab("descriptions")}>
                  2. Deskripsi Rapor
                </button>
              </>
            )}
            <button type="button" className={`subtab-btn ${tab === "saved" ? "active" : ""}`} onClick={() => setTab("saved")}>
              {canEdit ? "3. " : ""}Nilai Tersimpan ({savedGradesCount})
            </button>
            {canEdit && tab === "input" && (
              <div className="button-group" style={{ marginLeft: "auto" }}>
                <button
                  type="button"
                  className={`button tiny ${remedialMode ? "primary" : "secondary"}`}
                  onClick={() => setRemedialMode(v => !v)}
                  title="Aktifkan input nilai remedial dengan menyimpan histori nilai awal"
                >
                  <RotateCcw size={12} />{remedialMode ? "Mode Remedial: Aktif" : "Remedial"}
                </button>
                {remedialMode && (
                  <select
                    aria-label="Kebijakan remedial"
                    style={{ padding: "4px 8px", fontSize: 11.5, minHeight: 28 }}
                    value={remedialPolicy}
                    onChange={e => setRemedialPolicy(e.target.value as "tertinggi" | "terbaru")}
                  >
                    <option value="tertinggi">Ambil Tertinggi</option>
                    <option value="terbaru">Ambil Terbaru</option>
                  </select>
                )}
                {linkedObjectives.length > 0 && (
                  <>
                    <button
                      type="button"
                      className="button tiny secondary"
                      onClick={() => setTpCompact(v => !v)}
                      title="Ubah tampilan TP antara mode ringkas atau detail teks penuh"
                    >
                      {tpCompact ? "Tampilkan Teks TP" : "Mode TP Ringkas"}
                    </button>
                    <button type="button" className="button tiny secondary" disabled={busy} onClick={generateAllDescriptions}>
                      <Sparkles size={13} />Susun deskripsi otomatis
                    </button>
                  </>
                )}
              </div>
            )}
            {canEdit && tab === "descriptions" && (
              <button type="button" className="button tiny secondary" style={{ marginLeft: "auto" }} disabled={busy} onClick={generateAllDescriptions}>
                <Sparkles size={13} />Susun deskripsi otomatis
              </button>
            )}
          </div>
        </>
      )}

      {classroomId && subjectId ? (
        <>
          {canEdit && tab === "input" && (
            <>
              {linkedObjectives.length > 0 ? (
                <div className="tp-legend-bar">
                  <div className="tp-legend-head">
                    <strong>Daftar Tujuan Pembelajaran ({linkedObjectives.length}):</strong>
                    <span className="muted">
                      Klik <span className="tp-badge-mini good">T</span> untuk Tercapai Optimal atau <span className="tp-badge-mini need">R</span> untuk Perlu Peningkatan.
                    </span>
                  </div>
                  <div className="tp-legend-items">
                    {linkedObjectives.map(o => (
                      <div key={o.id} className="tp-legend-pill" title={o.description}>
                        <code>{o.code}</code>
                        <span>{o.description}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="field-note" style={{ margin: "12px 18px 0" }}>
                  <BookMarked size={15} />
                  <span>
                    Mata pelajaran ini belum memiliki Tujuan Pembelajaran (TP).{" "}
                    <button type="button" className="text-button" style={{ display: "inline" }} onClick={() => onNavigate("objectives")}>
                      Tambah atau Generate TP AI sekarang
                    </button>{" "}
                    agar pilihan TP Optimal (T) &amp; Perlu Peningkatan (R) tampil di samping nilai.
                  </span>
                </div>
              )}

              <div className="table-scroll">
                <table className="responsive-table ta-table">
                  <thead>
                    <tr>
                      <th style={{ width: 48 }}>No</th>
                      <th style={{ minWidth: 185 }}>Nama Siswa (A–Z)</th>
                      <th style={{ width: remedialMode ? 220 : 120 }}>{remedialMode ? "Awal / Remedial / Akhir" : "Nilai (0–100)"}</th>
                      <th>Ketercapaian Tujuan Pembelajaran (T / R)</th>
                      <th style={{ width: 115 }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {studentsPager.paged.map((s, idx) => {
                      const locked = isLocked(s.id);
                      const draft = getDraft(s.id);
                      const hasScore = draft.score.trim() !== "";
                      const hasDesc = Boolean(draft.description.trim());
                      const allAchieved = linkedObjectives.length > 0 && linkedObjectives.every(o => draft.achieved.includes(o.id));
                      return (
                        <tr key={s.id}>
                          <td data-label="No" className="ta-no-cell">{studentsPager.startIdx + idx + 1}</td>
                          <td data-label="Nama Siswa">
                            <strong>{s.name}</strong>
                            <small className="cell-sub">{s.nisn || "NISN kosong"}</small>
                          </td>
                          <td data-label="Nilai">
                            {locked ? (
                              <span className="score-value">{!hasScore ? "—" : scoreDisplay(Number(draft.score))}</span>
                            ) : remedialMode ? (
                              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 6, alignItems: "center" }}>
                                <input
                                  aria-label={`Nilai awal ${s.name}`}
                                  className="inline-score-input"
                                  type="number"
                                  min={0}
                                  max={100}
                                  step="0.01"
                                  placeholder="Awal"
                                  value={draft.originalScore}
                                  onChange={e => updateRemedial(s.id, "originalScore", e.target.value)}
                                />
                                <input
                                  aria-label={`Nilai remedial ${s.name}`}
                                  className="inline-score-input"
                                  type="number"
                                  min={0}
                                  max={100}
                                  step="0.01"
                                  placeholder="Rem"
                                  value={draft.remedialScore}
                                  onChange={e => updateRemedial(s.id, "remedialScore", e.target.value)}
                                />
                                <strong className="score-value" title="Nilai akhir">{hasScore ? scoreDisplay(Number(draft.score)) : "—"}</strong>
                              </div>
                            ) : (
                              <input
                                aria-label={`Nilai ${s.name}`}
                                className="inline-score-input"
                                type="number"
                                min={0}
                                max={100}
                                step="0.01"
                                placeholder="Kosong"
                                value={draft.score}
                                onChange={e => updateScore(s.id, e.target.value)}
                              />
                            )}
                          </td>
                          <td data-label="Ketercapaian TP">
                            {linkedObjectives.length ? (
                              <div className={tpCompact ? "tp-flex-grid" : "tp-detail-list"}>
                                {linkedObjectives.map(o => {
                                  const isGood = draft.achieved.includes(o.id);
                                  const isNeed = draft.improvement.includes(o.id);
                                  return (
                                    <div
                                      key={o.id}
                                      className={`tp-pill-control ${isGood ? "is-good" : isNeed ? "is-need" : ""}`}
                                      title={`${o.code}: ${o.description}`}
                                    >
                                      <div className="tp-pill-label">
                                        <code>{o.code}</code>
                                        {!tpCompact && <span>{o.description}</span>}
                                      </div>
                                      <div className="tp-tr-group">
                                        <button
                                          type="button"
                                          disabled={locked}
                                          className={`tp-tr-btn ${isGood ? "active-good" : ""}`}
                                          onClick={() => toggleTp(s.id, o.id, "achieved")}
                                          title={`Tandai ${o.code} Tercapai Optimal (T)`}
                                        >
                                          T
                                        </button>
                                        <button
                                          type="button"
                                          disabled={locked}
                                          className={`tp-tr-btn ${isNeed ? "active-need" : ""}`}
                                          onClick={() => toggleTp(s.id, o.id, "improvement")}
                                          title={`Tandai ${o.code} Perlu Peningkatan (R)`}
                                        >
                                          R
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                                {!locked && linkedObjectives.length > 1 && (
                                  <button
                                    type="button"
                                    className="tp-all-btn"
                                    onClick={() => markAllTpAchieved(s.id)}
                                    title={allAchieved ? "Kosongkan pilihan TP siswa ini" : "Tandai semua TP Optimal (T)"}
                                  >
                                    {allAchieved ? "Reset" : "Semua T"}
                                  </button>
                                )}
                              </div>
                            ) : (
                              <span className="muted">Belum ada TP</span>
                            )}
                          </td>
                          <td data-label="Status">
                            {locked ? (
                              <span className="badge neutral"><Lock size={11} />Terkunci</span>
                            ) : hasScore && hasDesc ? (
                              <span className="badge green">Lengkap</span>
                            ) : hasScore ? (
                              <span className="badge blue">Nilai terisi</span>
                            ) : (
                              <span className="badge amber">Kosong</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {!sortedStudents.length && <div className="padded muted">Tidak ada siswa yang cocok pada rombel ini.</div>}
              </div>
            </>
          )}

          {canEdit && tab === "descriptions" && (
            <div className="table-scroll">
              <table className="responsive-table ta-table">
                <thead>
                  <tr>
                    <th style={{ width: 52 }}>No</th>
                    <th style={{ width: 200 }}>Nama Siswa (A–Z)</th>
                    <th style={{ width: 90 }}>Nilai</th>
                    <th>Deskripsi Capaian Kompetensi (Tampil di Rapor)</th>
                    <th style={{ width: 110 }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {studentsPager.paged.map((s, idx) => {
                    const locked = isLocked(s.id);
                    const draft = getDraft(s.id);
                    const complete = draft.score.trim() !== "" && !!draft.description.trim();
                    return (
                      <tr key={s.id}>
                        <td data-label="No" className="ta-no-cell">{studentsPager.startIdx + idx + 1}</td>
                        <td data-label="Nama Siswa">
                          <strong>{s.name}</strong>
                          <small className="cell-sub">{draft.achieved.length} TP optimal · {draft.improvement.length} penguatan</small>
                        </td>
                        <td data-label="Nilai">
                          <span className="score-value">{draft.score === "" ? "—" : scoreDisplay(Number(draft.score))}</span>
                        </td>
                        <td data-label="Deskripsi" className="description-cell">
                          {locked ? (
                            draft.description || <span className="muted">Belum ada deskripsi</span>
                          ) : (
                            <textarea
                              aria-label={`Deskripsi ${s.name}`}
                              className="inline-desc-input"
                              rows={3}
                              maxLength={3000}
                              placeholder="Deskripsi capaian tertinggi dan yang perlu pendampingan…"
                              value={draft.description}
                              onChange={e => updateDescription(s.id, e.target.value)}
                            />
                          )}
                        </td>
                        <td data-label="Status">
                          {locked ? (
                            <span className="badge neutral"><Lock size={11} />Terkunci</span>
                          ) : (
                            <span className={`badge ${complete ? "green" : "amber"}`}>
                              {complete ? "Lengkap" : "Belum lengkap"}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {!sortedStudents.length && <div className="padded muted">Tidak ada siswa yang cocok pada rombel ini.</div>}
            </div>
          )}

          {tab === "saved" && (
            <div className="table-scroll">
              <table className="responsive-table ta-table">
                <thead>
                  <tr>
                    <th style={{ width: 52 }}>No</th>
                    <th>Nama Siswa (A–Z)</th>
                    <th>NISN</th>
                    <th>Nilai Tersimpan</th>
                    <th>Deskripsi Capaian</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {studentsPager.paged.map((s, idx) => {
                    const grade = data.grades.find(g => g.studentId === s.id && g.subjectId === subjectId && g.semester === semester);
                    const locked = isLocked(s.id);
                    return (
                      <tr key={s.id}>
                        <td data-label="No" className="ta-no-cell">{studentsPager.startIdx + idx + 1}</td>
                        <td data-label="Nama Siswa"><strong>{s.name}</strong></td>
                        <td data-label="NISN">{s.nisn || "—"}</td>
                        <td data-label="Nilai">
                          <span className="score-value">{scoreDisplay(grade?.score ?? null)}</span>
                        </td>
                        <td data-label="Deskripsi" className="description-cell">
                          {grade?.description || <span className="muted">Belum ada deskripsi</span>}
                        </td>
                        <td data-label="Status">
                          {locked ? (
                            <span className="badge neutral"><Lock size={11} />Terkunci rapor</span>
                          ) : data.revisions?.[s.id] ? (
                            <span className="badge purple">Revisi dibuka</span>
                          ) : (
                            <span className={`badge ${grade?.score != null && grade.description ? "green" : "amber"}`}>
                              {grade?.score != null && grade.description ? "Lengkap" : "Belum lengkap"}
                            </span>
                          )}
                        </td>
                        <td data-label="Aksi">
                          {canEdit && !locked && (
                            <div className="row-actions">
                              <button className="icon-button" title="Sunting satuan" aria-label="Sunting" onClick={() => onEditGrade(grade || { studentId: s.id, subjectId, semester })}>
                                <Pencil size={15} />
                              </button>
                              {grade && (
                                <button
                                  className="icon-button danger-icon"
                                  title="Hapus nilai tersimpan"
                                  aria-label={`Hapus nilai ${s.name}`}
                                  disabled={busy}
                                  onClick={async () => {
                                    if (await confirmAction({
                                      title: "Hapus Nilai Tersimpan?",
                                      description: `Nilai dan deskripsi capaian ${s.name} pada mata pelajaran ${selectedSubject?.name || ""} akan dihapus dari draft.`,
                                      detail: `${s.name} · Nilai saat ini: ${scoreDisplay(grade.score)}`,
                                      variant: "danger",
                                      icon: "delete",
                                      confirmText: "Hapus Nilai"
                                    })) {
                                      void onAct({ action: "delete", kind: "grades", id: grade.id }, "Nilai tersimpan dihapus.");
                                    }
                                  }}
                                >
                                  <Trash2 size={15} />
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {!sortedStudents.length && <div className="padded muted">Tidak ada siswa yang cocok pada rombel ini.</div>}
            </div>
          )}

          <TablePaginationBar
            total={studentsPager.total}
            page={studentsPager.page}
            pageSize={studentsPager.pageSize}
            onPageChange={studentsPager.setPage}
            onPageSizeChange={studentsPager.setPageSize}
            label="siswa"
          />
        </>
      ) : (
        <div className="empty">
          <div className="empty-icon"><ClipboardCheck size={26} strokeWidth={1.5} /></div>
          <h3>Pilih Rombel &amp; Mata Pelajaran</h3>
          <p>Pilih rombongan belajar dan mata pelajaran di atas untuk mengisi nilai, checklist TP, dan deskripsi rapor.</p>
        </div>
      )}

      {canEdit && classroomId && subjectId && tab !== "saved" && (
        <div className="bulk-save-bar">
          <span className="muted">
            {changedRecords.length
              ? `${changedRecords.length} perubahan belum disimpan.`
              : "Seluruh data sudah sesuai dengan server."}
          </span>
          <div className="button-group">
            {tab === "input" && (
              <button type="button" className="button secondary" onClick={() => setTab("descriptions")}>
                Lanjut ke Deskripsi Rapor <ArrowRight size={14} />
              </button>
            )}
            <button type="button" className="button primary" disabled={busy || !changedRecords.length} onClick={() => void saveChanges()}>
              <Check size={15} />Simpan {changedRecords.length} perubahan
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
