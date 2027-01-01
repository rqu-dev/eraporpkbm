"use client";
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowDownToLine, ArrowRight, BookMarked, Check, ClipboardCheck, FileSpreadsheet, Lock, Pencil, Search, Sparkles, Trash2 } from "lucide-react";
import type { Boot, Classroom, Student, Subject } from "@/lib/types";
import { autoSelectObjectivesForScore, canTeach, composeCompetencyDescription, composePtsNote, formatPersonName, gradePredicate, mappedSubjects, matchesObjectivePhase, scoreDisplay } from "@/lib/domain";
import { gradingLockReason, isGradingLocked } from "@/lib/grading-lock";
import { confirmAction } from "./alpine-dialog";
import { TablePaginationBar, useTablePagination } from "./table-pagination";

interface DraftValue {
  score: string;
  description: string;
  achieved: string[];
  improvement: string[];
  manualDescription?: boolean;
  manualTp?: boolean;
}

type GradeTab = "input" | "descriptions" | "saved" | "midterm";

export function GradesPanel({
  data,
  semester,
  activeClasses,
  activeSubjects,
  activeReports,
  filteredStudents,
  classroomId,
  subjectId,
  selectedClass,
  busy,
  setClassroom,
  setSubject,
  onNavigate,
  onTriggerImport,
  onAct
}: {
  data: Boot;
  semester: string;
  activeClasses: Classroom[];
  activeSubjects: Subject[];
  activeReports: Boot["reports"];
  filteredStudents: Student[];
  classroomId: string;
  subjectId: string;
  selectedClass?: Classroom;
  busy: boolean;
  setClassroom: (id: string) => void;
  setSubject: (id: string) => void;
  onNavigate: (view: "objectives" | "homeroom" | "reports" | "cocurricular") => void;
  onTriggerImport: () => void;
  onAct: (payload: Record<string, unknown>, message?: string) => Promise<boolean>;
}) {
  const isAdmin = data.user.role === "admin";
  const canRevise = ["admin", "kepala", "tutor", "wali"].includes(data.user.role);
  async function openRevisionClass() {
    if (!selectedClass) return;
    const reason = window.prompt("Alasan buka revisi untuk seluruh siswa terkunci di kelas ini:", "Perbaikan nilai/deskripsi rapor.");
    if (reason === null) return;
    if (!reason.trim()) {
      await confirmAction({ title: "Alasan revisi wajib diisi", description: "Tuliskan alasan revisi agar perubahan tercatat.", variant: "warning", confirmText: "Mengerti" });
      return;
    }
    await onAct({ action: "open-revision-class", classroomId: selectedClass.id, semester, reason: reason.trim() }, "Revisi rapor kelas dibuka. Nilai yang terkunci sekarang bisa diedit.");
  }
  const periodLockMessage = !isAdmin && ["tutor", "wali", "kepala"].includes(data.user.role) ? gradingLockReason(data.gradingLock, classroomId) : null;
  const isPeriodLocked = !!periodLockMessage;
  const canEdit = !isAdmin && !isPeriodLocked && ["tutor", "wali", "kepala"].includes(data.user.role);
  const closeDate = (data.gradingLock?.closeDate && /^\d{4}-\d{2}-\d{2}$/.test(data.gradingLock.closeDate) ? data.gradingLock.closeDate : "")
    || (data.gradingLock?.lockDate && /^\d{4}-\d{2}-\d{2}$/.test(data.gradingLock.lockDate) ? data.gradingLock.lockDate : "");
  const daysLeft = closeDate ? Math.ceil((new Date(closeDate + "T23:59:59+07:00").getTime() - Date.now()) / 86400000) : null;
  const deadlineLabel = closeDate
    ? new Date(closeDate + "T00:00:00+07:00").toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" })
    : "";
  const [tab, setTab] = useState<GradeTab>(canEdit ? "input" : "saved");
  const [tpCompact, setTpCompact] = useState(true);
  const [focusStudentId, setFocusStudentId] = useState("");
  useEffect(() => {
    if (tab !== "input" || !focusStudentId) return;
    document.getElementById(`grade-score-${focusStudentId}`)?.focus();
    setFocusStudentId("");
  }, [tab, focusStudentId]);
  const [drafts, setDrafts] = useState<Record<string, DraftValue>>({});
  const [midtermDrafts, setMidtermDrafts] = useState<Record<string, { score: string; description: string }>>({});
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

  const availableSubjects = selectedClass ? mappedSubjects(activeSubjects, selectedClass, data.classMappings[selectedClass.id])
    .filter(s => canTeach(data.user, s, selectedClass, data.assignments)) : [];

  const selectedSubject = availableSubjects.find(s => s.id === subjectId);
  const subjectObjectives = useMemo(() => data.objectives.filter(o => o.subjectId === subjectId), [data.objectives, subjectId]);
  const linkedObjectives = useMemo(() => subjectObjectives.filter(o => matchesObjectivePhase(o.phase, selectedClass?.phase))
    .sort((a, b) => a.code.localeCompare(b.code, "id", { numeric: true })), [subjectObjectives, selectedClass]);

  const isLocked = (studentId: string) => {
    if (isAdmin) return false;
    if (data.reportLockedStudentIds?.includes(studentId)) return true;
    const reports = activeReports.filter(r => r.studentId === studentId);
    if (!reports.length) return false;
    // Selama rapor belum terbit, tutor tetap bisa memperbaiki nilai/deskripsi.
    // Kunci hanya berlaku saat rapor sudah terbit dan revisi belum dibuka.
    const hasPublished = reports.some(r => r.status === "PUBLISHED");
    return hasPublished && !data.revisions?.[studentId];
  };

  useEffect(() => {
    if (!classroomId || !subjectId) {
      setDrafts({});
      return;
    }
    const next: Record<string, DraftValue> = {};
    for (const s of filteredStudents) {
      const g = data.grades.find(item => item.studentId === s.id && item.subjectId === subjectId && item.semester === semester);
      const hasSavedTp = Boolean((g?.achievedObjectiveIds?.length || 0) + (g?.improvementObjectiveIds?.length || 0));
      next[s.id] = {
        score: g?.score === null || g?.score === undefined ? "" : String(g.score),
        description: g?.description || "",
        achieved: g?.achievedObjectiveIds || [],
        improvement: g?.improvementObjectiveIds || [],
        manualDescription: Boolean(g?.description && !hasSavedTp),
        manualTp: hasSavedTp
      };
    }
    setDrafts(next);
  }, [classroomId, subjectId, semester, data.grades, filteredStudents]);

  useEffect(() => {
    if (!classroomId || !subjectId) {
      setMidtermDrafts({});
      return;
    }
    const list = data.midtermGrades || [];
    const next: Record<string, { score: string; description: string }> = {};
    for (const s of filteredStudents) {
      const m = list.find(item => item.studentId === s.id && item.subjectId === subjectId && item.semester === semester);
      next[s.id] = {
        score: m?.score === null || m?.score === undefined ? "" : String(m.score),
        description: m?.description || ""
      };
    }
    setMidtermDrafts(next);
  }, [classroomId, subjectId, semester, data.midtermGrades, filteredStudents]);

  function getDraft(studentId: string): DraftValue {
    if (drafts[studentId]) return drafts[studentId];
    const g = data.grades.find(item => item.studentId === studentId && item.subjectId === subjectId && item.semester === semester);
    return {
      score: g?.score === null || g?.score === undefined ? "" : String(g.score),
      description: g?.description || "",
      achieved: g?.achievedObjectiveIds || [],
      improvement: g?.improvementObjectiveIds || []
    };
  }

  function normalizeScoreInput(raw: string) {
    const mapArabic = (d: string) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d));
    const mapPersian = (d: string) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d));
    return raw
      .replace(/[٠-٩]/g, mapArabic)
      .replace(/[۰-۹]/g, mapPersian)
      .replace(/,/g, ".")
      .replace(/[^0-9.]/g, "")
      .replace(/(\..*)\./g, "$1");
  }

  function autoCompose(next: DraftValue) {
    if (!selectedSubject) return next.description;
    const scoreNum = next.score.trim() === "" ? null : Number(next.score);
    const achievedTexts = next.achieved
      .map(id => subjectObjectives.find(o => o.id === id)?.description || "")
      .filter(Boolean);
    const improvementTexts = next.improvement
      .map(id => subjectObjectives.find(o => o.id === id)?.description || "")
      .filter(Boolean);
    return composeCompetencyDescription(selectedSubject.name, achievedTexts, improvementTexts, Number.isFinite(scoreNum) ? scoreNum : null);
  }

  function updateScore(studentId: string, score: string) {
    const value = normalizeScoreInput(score);
    setDrafts(prev => {
      const cur = prev[studentId] || getDraft(studentId);
      const scoreNum = value.trim() === "" ? null : Number(value);
      const validScore = scoreNum !== null && Number.isFinite(scoreNum) ? Math.max(0, Math.min(100, scoreNum)) : null;
      const updated: DraftValue = { ...cur, score: value };
      if (!cur.manualTp && linkedObjectives.length > 0) {
        const autoTp = autoSelectObjectivesForScore(validScore, linkedObjectives);
        updated.achieved = autoTp.achieved;
        updated.improvement = autoTp.improvement;
      }
      if (!cur.manualDescription) {
        updated.description = validScore === null && !updated.achieved.length && !updated.improvement.length
          ? ""
          : autoCompose(updated);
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
        manualTp: true,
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
        achieved: [...cur.achieved.filter(id => !allIds.includes(id)), ...(alreadyAll ? [] : allIds)],
        improvement: cur.improvement.filter(id => !allIds.includes(id)),
        manualTp: true,
        manualDescription: false
      };
      updated.description = autoCompose(updated);
      return { ...prev, [studentId]: updated };
    });
  }

  function resetRowToAuto(studentId: string) {
    setDrafts(prev => {
      const cur = prev[studentId] || getDraft(studentId);
      const scoreNum = cur.score.trim() === "" ? null : Number(cur.score);
      const validScore = scoreNum !== null && Number.isFinite(scoreNum) ? Math.max(0, Math.min(100, scoreNum)) : null;
      const autoTp = autoSelectObjectivesForScore(validScore, linkedObjectives);
      const updated: DraftValue = {
        ...cur,
        achieved: autoTp.achieved,
        improvement: autoTp.improvement,
        manualTp: false,
        manualDescription: false
      };
      updated.description = validScore === null ? "" : autoCompose(updated);
      return { ...prev, [studentId]: updated };
    });
  }

  function updateDescription(studentId: string, description: string) {
    setDrafts(prev => {
      const cur = prev[studentId] || getDraft(studentId);
      return { ...prev, [studentId]: { ...cur, description, manualDescription: true } };
    });
  }

  function generateAllDescriptions(forceAutoTp = false) {
    if (!selectedSubject) return;
    setDrafts(prev => {
      const next = { ...prev };
      for (const s of filteredStudents) {
        if (isLocked(s.id)) continue;
        const cur = next[s.id] || getDraft(s.id);
        const scoreNum = cur.score.trim() === "" ? null : Number(cur.score);
        const validScore = scoreNum !== null && Number.isFinite(scoreNum) ? Math.max(0, Math.min(100, scoreNum)) : null;
        if (validScore === null && !cur.achieved.length && !cur.improvement.length) continue;
        let achieved = cur.achieved;
        let improvement = cur.improvement;
        let manualTp = cur.manualTp;
        if (linkedObjectives.length > 0 && validScore !== null && (forceAutoTp || !cur.manualTp || (!cur.achieved.length && !cur.improvement.length))) {
          const autoTp = autoSelectObjectivesForScore(validScore, linkedObjectives);
          achieved = autoTp.achieved;
          improvement = autoTp.improvement;
          manualTp = false;
        }
        const updated: DraftValue = { ...cur, achieved, improvement, manualTp, manualDescription: false };
        const composed = autoCompose(updated);
        if (composed) next[s.id] = { ...updated, description: composed };
      }
      return next;
    });
  }

  const sameList = (a: string[] = [], b: string[] = []) => a.length === b.length && a.every((v, i) => v === b[i]);

  const changedRecords = canEdit && selectedSubject && selectedClass ? filteredStudents.flatMap(s => {
    if (isLocked(s.id)) return [];
    const cur = drafts[s.id];
    if (!cur) return [];
    const old = data.grades.find(g => g.studentId === s.id && g.subjectId === subjectId && g.semester === semester);
    const nextScore = cur.score.trim() === "" ? null : Number(cur.score);
    const nextDesc = cur.description.trim();
    const oldScore = old?.score ?? null;
    const oldDesc = (old?.description || "").trim();
    const oldAch = old?.achievedObjectiveIds || [];
    const oldImp = old?.improvementObjectiveIds || [];
    if (nextScore === oldScore && nextDesc === oldDesc && sameList(cur.achieved, oldAch) && sameList(cur.improvement, oldImp)) return [];
    return [{
      ...(old ? { id: old.id, version: old.version } : {}),
      studentId: s.id,
      subjectId,
      semester,
      score: nextScore,
      description: nextDesc,
      achievedObjectiveIds: cur.achieved,
      improvementObjectiveIds: cur.improvement
    }];
  }) : [];

  async function saveChanges() {
    if (!changedRecords.length) return;
    await onAct({ action: "batch-grades", records: changedRecords }, `${changedRecords.length} nilai & deskripsi berhasil disimpan.`);
  }

  const midtermList = data.midtermGrades || [];
  const changedMidtermRecords = canEdit && selectedSubject && selectedClass ? filteredStudents.flatMap(s => {
    if (isLocked(s.id)) return [];
    const cur = midtermDrafts[s.id];
    if (!cur) return [];
    const old = midtermList.find(g => g.studentId === s.id && g.subjectId === subjectId && g.semester === semester);
    const nextScore = cur.score.trim() === "" ? null : Number(cur.score);
    const nextDesc = cur.description.trim();
    const oldScore = old?.score ?? null;
    const oldDesc = (old?.description || "").trim();
    if (nextScore === oldScore && nextDesc === oldDesc) return [];
    return [{
      ...(old ? { id: old.id, version: old.version } : {}),
      studentId: s.id,
      subjectId,
      semester,
      score: nextScore,
      description: nextDesc
    }];
  }) : [];

  async function saveMidtermChanges() {
    if (!changedMidtermRecords.length) return;
    await onAct({ action: "batch-midterm-grades", records: changedMidtermRecords }, `${changedMidtermRecords.length} nilai PTS berhasil disimpan.`);
  }

  const savedMidtermCount = classroomId && subjectId
    ? filteredStudents.filter(s => midtermList.some(item => item.studentId === s.id && item.subjectId === subjectId && item.semester === semester && item.score !== null)).length
    : 0;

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

  // Nilai yang sudah disimpan langsung masuk rekap wali kelas: tidak ada tombol
  // kirim dan tidak ada konfirmasi wali kelas sebelum rekap terisi.

  const isPtsMode = tab === "midterm";

  return (
    <section className="card">
      {/* Top Primary Mode Separation: Nilai Rapor vs Nilai PTS */}
      <div className="stu-tabbar">
        <nav className="stu-tabs" role="tablist" aria-label="Pilih jenis nilai">
          <button
            type="button"
            role="tab"
            aria-selected={!isPtsMode}
            className={!isPtsMode ? "is-active" : ""}
            onClick={() => setTab(canEdit ? "input" : "saved")}
          >
            <ClipboardCheck size={14} />
            <span>Nilai Rapor</span>
            {selectedSubject && <em className="stu-tab-count">{classCompleteCount}/{filteredStudents.length}</em>}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isPtsMode}
            className={isPtsMode ? "is-active" : ""}
            onClick={() => setTab("midterm")}
          >
            <BookMarked size={14} />
            <span>Nilai PTS</span>
            {selectedSubject && <em className="stu-tab-count">{savedMidtermCount}/{filteredStudents.length}</em>}
          </button>
        </nav>

        <div className="button-group">
          {!isPtsMode && (
            <>
              <a className="button tiny secondary" href={`/api/export?type=template&classroom=${encodeURIComponent(classroomId)}&subject=${encodeURIComponent(subjectId)}`}>
                <ArrowDownToLine size={13} />Template
              </a>
              {canEdit && (
                <button type="button" className="button tiny secondary" onClick={onTriggerImport} disabled={busy}>
                  <FileSpreadsheet size={13} />Impor Excel
                </button>
              )}
            </>
          )}
        </div>
      </div>

      <div className="grade-selectors">
        <label>
          Rombongan belajar
          <select value={classroomId} onChange={e => {
            const next = activeClasses.find(c => c.id === e.target.value);
            setClassroom(e.target.value);
            if (!next || !mappedSubjects(activeSubjects, next, data.classMappings[next.id]).some(s => s.id === subjectId && canTeach(data.user, s, next, data.assignments))) setSubject("");
            setStudentSearch("");
          }}>
            <option value="">Pilih rombel…</option>
            {activeClasses.map(c => <option key={c.id} value={c.id}>{c.name} · Paket {c.program}</option>)}
          </select>
        </label>
        <label>
          Mata pelajaran
          <select disabled={!selectedClass} value={subjectId} onChange={e => setSubject(e.target.value)}>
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
          <span><strong>Periode input nilai ditutup:</strong> {periodLockMessage}</span>
        </div>
      )}
      {!isPeriodLocked && filteredStudents.some(s => data.revisions?.[s.id]) && (
        <div className="field-note" style={{ margin: "0 18px 12px", color: "#6d28d9", borderColor: "#c4b5fd", background: "#f5f3ff" }}>
          <Pencil size={15} />
          <span>
            <strong>Revisi rapor sedang dibuka</strong> untuk sebagian siswa. Perbaiki nilai/TP lalu simpan. Setelah itu buka <button type="button" className="text-button" style={{ display: "inline", padding: 0 }} onClick={() => onNavigate("reports")}>Rapor &amp; Cetak</button> dan klik <strong>Generate Revisi</strong> agar perubahan masuk ke rapor wali kelas.
          </span>
        </div>
      )}

      {isAdmin && (
        <div className="field-note" role="status" style={{ margin: "0 18px 12px" }}>
          <Lock size={15} />
          <span>
            <strong>Mode Lihat (Administrator):</strong> Administrator tidak dapat menginput atau mengubah nilai secara langsung. Penginputan nilai dilakukan oleh Tutor/Wali Kelas.
          </span>
        </div>
      )}

      {!isPeriodLocked && canEdit && closeDate && daysLeft !== null && (
        <div
          className="field-note"
          style={{
            margin: "0 18px 12px",
            color: daysLeft <= 2 ? "#991b1b" : "#92400e",
            borderColor: daysLeft <= 2 ? "#fca5a5" : "#f59e0b66",
            background: daysLeft <= 2 ? "#fef2f2" : "#fffbeb"
          }}
        >
          <AlertTriangle size={15} />
          <span>
            <strong>Batas waktu pengisian nilai: {deadlineLabel}</strong>{" "}
            ({daysLeft < 0 ? "lewat batas" : daysLeft === 0 ? "hari ini" : `${daysLeft} hari lagi`}).
            {classroomId && subjectId && selectedSubject
              ? ` ${Math.max(0, filteredStudents.length - classCompleteCount)} nilai/deskripsi pada mapel ini belum lengkap.`
              : " Segera lengkapi nilai dan deskripsi yang masih kosong sebelum terkunci."}
          </span>
        </div>
      )}

      {classroomId && subjectId && selectedSubject && (
        <>
          {!isPtsMode && (
            <div className="grade-context-bar" style={{ margin: "0 18px 10px" }}>
              <div className="grade-context-meta">
                <span>Tutor: <strong>{assignedTutorName}</strong></span>
                <span>SKK: <strong>{selectedSubject.skk}</strong></span>
                <span>TP: <strong>{linkedObjectives.length}</strong></span>
                <span>Lengkap: <strong>{classCompleteCount}/{filteredStudents.length}</strong></span>
              </div>
              <div className="button-group">
                <button type="button" className="text-button" disabled={busy || !!changedRecords.length} title={changedRecords.length ? "Simpan perubahan nilai terlebih dahulu" : undefined} onClick={() => onNavigate("objectives")}><BookMarked size={13} />Kelola TP</button>
                {canRevise && selectedClass && filteredStudents.some(s => isLocked(s.id)) && (
                  <button type="button" className="text-button" disabled={busy} onClick={() => void openRevisionClass()}><Pencil size={13} />Buka Revisi</button>
                )}
                {data.empowermentSubjectIds[classroomId]?.includes(subjectId) &&
                  <button type="button" className="text-button" disabled={busy || !!changedRecords.length} onClick={() => onNavigate("cocurricular")}>Rekap Pemberdayaan</button>}
              </div>
            </div>
          )}

          {!isPtsMode && (
          <div className="subtab-bar">
            {canEdit && (
              <>
                <button type="button" className={`subtab-btn ${tab === "input" ? "active" : ""}`} onClick={() => setTab("input")}>
                  Edit Nilai &amp; TP
                </button>
                <button type="button" className={`subtab-btn ${tab === "descriptions" ? "active" : ""}`} onClick={() => setTab("descriptions")}>
                  Deskripsi Rapor
                </button>
              </>
            )}
            <button type="button" className={`subtab-btn ${tab === "saved" ? "active" : ""}`} onClick={() => setTab("saved")}>
              Tersimpan ({savedGradesCount})
            </button>
            {canEdit && tab === "input" && (
              <div className="button-group" style={{ marginLeft: "auto" }}>
                {linkedObjectives.length > 0 && (
                  <button
                    type="button"
                    className="button tiny secondary"
                    onClick={() => setTpCompact(v => !v)}
                    title="Ubah tampilan TP antara mode ringkas atau detail teks penuh"
                  >
                    {tpCompact ? "Tampilkan Teks TP" : "Mode TP Ringkas"}
                  </button>
                )}
                <button
                  type="button"
                  className="button tiny secondary"
                  disabled={busy}
                  onClick={() => generateAllDescriptions(true)}
                  title="Ceklist TP dan susun deskripsi otomatis sesuai grade nilai seluruh siswa"
                >
                  <Sparkles size={13} />Auto TP &amp; Deskripsi
                </button>
              </div>
            )}
            {canEdit && tab === "descriptions" && (
              <button type="button" className="button tiny secondary" style={{ marginLeft: "auto" }} disabled={busy} onClick={() => generateAllDescriptions(false)}>
                <Sparkles size={13} />Susun deskripsi otomatis
              </button>
            )}
          </div>
          )}
        </>
      )}

      {selectedClass && selectedSubject ? (
        <>
          {canEdit && tab === "input" && (
            <>
              {linkedObjectives.length > 0 ? (
                <details className="tp-legend-bar">
                  <summary>Referensi TP ({linkedObjectives.length}) · Ceklist T/R &amp; deskripsi terisi otomatis sesuai grade (A ≥85, B 75–84, C 65–74, D &lt;65) · klik T/R bila perlu ubah manual</summary>
                  <div className="tp-legend-items">
                    {linkedObjectives.map(o => (
                      <div key={o.id} className="tp-legend-pill" title={o.description}>
                        <code>{o.code}</code>
                        <span>{o.description}</span>
                      </div>
                    ))}
                  </div>
                </details>
              ) : (
                <div className="field-note" style={{ margin: "12px 18px 0" }}>
                  <BookMarked size={15} />
                  <span>
                    Belum ada TP untuk mapel dan fase ini. Gunakan Kelola TP untuk menambahkannya.
                  </span>
                </div>
              )}

              <div className="table-scroll">
                <table className="responsive-table ta-table">
                  <thead>
                    <tr>
                      <th style={{ width: 48 }}>No</th>
                      <th style={{ minWidth: 185 }}>Nama Siswa (A–Z)</th>
                      <th style={{ width: 120 }}>Nilai akhir (0–100)</th>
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
                      const scoreBand = hasScore ? gradePredicate(Number(draft.score)) : null;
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
                            ) : (
                              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                                <input
                                  id={`grade-score-${s.id}`}
                                  aria-label={`Nilai ${s.name}`}
                                  className="inline-score-input"
                                  type="text"
                                  inputMode="decimal"
                                  placeholder="Kosong"
                                  value={draft.score}
                                  onChange={e => updateScore(s.id, e.target.value)}
                                />
                                {scoreBand && (
                                  <span className={`badge ${scoreBand.tone}`} style={{ fontSize: 10.5, padding: "1px 6px", width: "fit-content" }}>
                                    Grade {scoreBand.letter} · {scoreBand.label}
                                  </span>
                                )}
                              </div>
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
                                {!locked && hasScore && draft.manualTp && (
                                  <button
                                    type="button"
                                    className="tp-all-btn"
                                    onClick={() => resetRowToAuto(s.id)}
                                    title="Kembalikan ceklist TP & deskripsi otomatis sesuai grade nilai"
                                  >
                                    Auto TP
                                  </button>
                                )}
                              </div>
                            ) : (
                              <span className="muted">Belum ada TP</span>
                            )}
                          </td>
                          <td data-label="Status">
                            {locked ? (
                              <div className="stack" style={{ gap: 6, alignItems: 'flex-start' }}>
                                <span className="badge neutral"><Lock size={11} />Terkunci rapor</span>
                                {canRevise && !data.revisions?.[s.id] ? (
                                  <button type="button" className="button tiny secondary" disabled={busy} onClick={() => void openRevisionClass()}>Buka Revisi Kelas</button>
                                ) : !data.revisions?.[s.id] ? (
                                  <small className="muted">Minta admin buka revisi</small>
                                ) : null}
                              </div>
                            ) : data.revisions?.[s.id] ? (
                              <span className="badge purple">Revisi dibuka</span>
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
                            <div className="stack" style={{ gap: 6, alignItems: 'flex-start' }}>
                              <span className="badge neutral"><Lock size={11} />Terkunci rapor</span>
                              {canRevise && !data.revisions?.[s.id] && <button type="button" className="button tiny secondary" disabled={busy} onClick={() => void openRevisionClass()}>Buka Revisi Kelas</button>}
                            </div>
                          ) : data.revisions?.[s.id] ? (
                            <span className="badge purple">Revisi dibuka</span>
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
                          {canEdit && !locked ? (
                            <div className="row-actions">
                              <button type="button" className="button tiny secondary" aria-label={`Edit nilai dan TP ${s.name}`} onClick={() => { setFocusStudentId(s.id); setTab("input"); }}>
                                <Pencil size={15} />Edit nilai &amp; TP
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
                          ) : locked && canRevise && !data.revisions?.[s.id] ? (
                            <button type="button" className="button tiny secondary" disabled={busy} onClick={() => void openRevisionClass()}>Buka Revisi Kelas</button>
                          ) : locked ? (
                            <span className="muted">Minta admin buka revisi</span>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {!sortedStudents.length && <div className="padded muted">Tidak ada siswa yang cocok pada rombel ini.</div>}
            </div>
          )}

          {tab === "midterm" && (
            <>
              <div className="field-note" style={{ margin: "12px 18px 0", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                  <ClipboardCheck size={15} />
                  <span>
                    <strong>Nilai PTS</strong> terpisah dari nilai rapor akhir. Nilai kosong berbeda dari 0.
                  </span>
                </span>
                {canEdit && selectedSubject && (
                  <button
                    type="button"
                    className="button tiny secondary"
                    disabled={busy}
                    title={`Susun catatan PTS otomatis berdasarkan grade nilai dan ${linkedObjectives.length} TP`}
                    onClick={() => {
                      const subjName = selectedSubject.reportName || selectedSubject.name;
                      setMidtermDrafts(prev => {
                        const next = { ...prev };
                        for (const s of filteredStudents) {
                          if (isLocked(s.id)) continue;
                          const saved = midtermList.find(g => g.studentId === s.id && g.subjectId === subjectId && g.semester === semester);
                          const cur = next[s.id] || {
                            score: saved?.score === null || saved?.score === undefined ? "" : String(saved.score),
                            description: saved?.description || ""
                          };
                          if (cur.score.trim() === "") continue;
                          const n = Number(cur.score);
                          if (!Number.isFinite(n) || n < 0 || n > 100) continue;
                          next[s.id] = { ...cur, description: composePtsNote(n, subjName, linkedObjectives) };
                        }
                        return next;
                      });
                    }}
                  >
                    <Sparkles size={13} />Generate Catatan PTS (TP)
                  </button>
                )}
              </div>
              <div className="table-scroll">
                <table className="responsive-table ta-table">
                  <thead>
                    <tr>
                      <th style={{ width: 52 }}>No</th>
                      <th>Nama Warga Belajar</th>
                      <th style={{ width: 130 }}>Nilai PTS</th>
                      <th>Catatan PTS (Opsional)</th>
                      <th style={{ width: 130 }}>Status</th>
                      <th style={{ width: 90 }}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {studentsPager.paged.map((s, idx) => {
                      const locked = isLocked(s.id);
                      const saved = midtermList.find(g => g.studentId === s.id && g.subjectId === subjectId && g.semester === semester);
                      const cur = midtermDrafts[s.id] || {
                        score: saved?.score === null || saved?.score === undefined ? "" : String(saved.score),
                        description: saved?.description || ""
                      };
                      const numScore = cur.score.trim() === "" ? null : Number(cur.score);
                      const invalidScore = numScore !== null && (!Number.isFinite(numScore) || numScore < 0 || numScore > 100);
                      return (
                        <tr key={s.id}>
                          <td data-label="No" className="muted">{studentsPager.startIdx + idx + 1}</td>
                          <td data-label="Warga Belajar">
                            <strong>{s.name}</strong>
                            <small className="muted" style={{ display: "block" }}>{s.nisn || s.nis || "—"}</small>
                          </td>
                          <td data-label="Nilai PTS">
                            {canEdit && !locked ? (
                              <input
                                aria-label={`Nilai PTS ${s.name}`}
                                inputMode="decimal"
                                value={cur.score}
                                placeholder="0–100"
                                className={invalidScore ? "input-invalid" : undefined}
                                style={{ width: 96 }}
                                onChange={e => {
                                  const val = normalizeScoreInput(e.target.value);
                                  setMidtermDrafts(prev => ({ ...prev, [s.id]: { ...cur, score: val } }));
                                }}
                              />
                            ) : (
                              <strong>{scoreDisplay(saved?.score ?? null)}</strong>
                            )}
                          </td>
                          <td data-label="Catatan PTS">
                            {canEdit && !locked ? (
                              <input
                                aria-label={`Catatan PTS ${s.name}`}
                                value={cur.description}
                                maxLength={1500}
                                placeholder="Catatan perkembangan tengah semester…"
                                onChange={e => {
                                  const val = e.target.value;
                                  setMidtermDrafts(prev => ({ ...prev, [s.id]: { ...cur, description: val } }));
                                }}
                              />
                            ) : (
                              saved?.description || <span className="muted">—</span>
                            )}
                          </td>
                          <td data-label="Status">
                            {locked ? (
                              <span className="badge neutral"><Lock size={11} />Terkunci rapor</span>
                            ) : saved?.score != null ? (
                              <span className="badge green">Tersimpan</span>
                            ) : (
                              <span className="badge amber">Belum diisi</span>
                            )}
                          </td>
                          <td data-label="Aksi">
                            {canEdit && !locked && saved ? (
                              <button
                                type="button"
                                className="icon-button danger-icon"
                                title="Hapus nilai PTS"
                                aria-label={`Hapus nilai PTS ${s.name}`}
                                disabled={busy}
                                onClick={async () => {
                                  if (await confirmAction({
                                    title: "Hapus Nilai PTS?",
                                    description: `Nilai PTS ${s.name} pada mata pelajaran ${selectedSubject?.name || ""} akan dihapus.`,
                                    detail: `${s.name} · Nilai PTS: ${scoreDisplay(saved.score)}`,
                                    variant: "danger",
                                    icon: "delete",
                                    confirmText: "Hapus Nilai PTS"
                                  })) {
                                    void onAct({ action: "delete", kind: "midtermGrades", id: saved.id }, "Nilai PTS dihapus.");
                                  }
                                }}
                              >
                                <Trash2 size={15} />
                              </button>
                            ) : null}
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
            {tab === "midterm"
              ? (changedMidtermRecords.length ? `${changedMidtermRecords.length} perubahan nilai PTS belum disimpan.` : "Seluruh nilai PTS sudah sesuai dengan server.")
              : (changedRecords.length ? `${changedRecords.length} perubahan belum disimpan.` : "Seluruh data sudah sesuai dengan server.")}
          </span>
          <div className="button-group">
            {tab === "input" && (
              <button type="button" className="button secondary" onClick={() => setTab("descriptions")}>
                Lanjut ke Deskripsi Rapor <ArrowRight size={14} />
              </button>
            )}
            {tab === "midterm" ? (
              <button type="button" className="button primary" disabled={busy || !changedMidtermRecords.length} onClick={() => void saveMidtermChanges()}>
                <Check size={15} />Simpan {changedMidtermRecords.length} nilai PTS
              </button>
            ) : (
              <button type="button" className="button primary" disabled={busy || !changedRecords.length} onClick={() => void saveChanges()}>
                <Check size={15} />Simpan {changedRecords.length} perubahan
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
