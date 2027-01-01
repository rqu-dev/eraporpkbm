"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ClipboardCheck,
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  Lock,
  Printer,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X
} from "lucide-react";
import type { Boot, Classroom, Student, Subject } from "@/lib/types";
import { isGradingLocked } from "@/lib/grading-lock";
import { canTeach, composePtsNote, matchesObjectivePhase, scoreDisplay } from "@/lib/domain";
import { confirmAction } from "./alpine-dialog";
import { TablePaginationBar, useTablePagination } from "./table-pagination";
import { PbdMarginRuler } from "./pbd-margin-ruler";

function applyPtsMargins(url: string, m: { top: number; right: number; bottom: number; left: number }) {
  try {
    const u = new URL(url, window.location.origin);
    u.searchParams.set("mt", String(m.top));
    u.searchParams.set("mr", String(m.right));
    u.searchParams.set("mb", String(m.bottom));
    u.searchParams.set("ml", String(m.left));
    return u.pathname + u.search;
  } catch {
    return url;
  }
}

type PtsTab = "print" | "input" | "matrix";
type FilterStatus = "all" | "complete" | "partial" | "empty";

function normalizeScore(raw: string): string {
  const cleaned = raw.replace(",", ".").replace(/[^0-9.]/g, "");
  const parts = cleaned.split(".");
  return parts.length > 2 ? `${parts[0]}.${parts.slice(1).join("")}` : cleaned;
}

function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const esc = (v: string | number) => {
    const s = String(v ?? "");
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = "\uFEFF" + [headers.map(esc).join(","), ...rows.map(r => r.map(esc).join(","))].join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function MidtermPanel({
  data,
  semester,
  activeClasses,
  allClassStudents,
  classSubjects,
  effectiveClassId,
  selectedClass,
  busy,
  setClassroom,
  paper,
  setPaper,
  ml,
  setMl,
  mr,
  setMr,
  mt,
  setMt,
  mb,
  setMb,
  sigMode,
  setSigMode,
  ksPos,
  setKsPos,
  nipMode,
  setNipMode,
  buildParams,
  onAct
}: {
  data: Boot;
  semester: string;
  activeClasses: Classroom[];
  allClassStudents: Student[];
  classSubjects: Subject[];
  effectiveClassId: string;
  selectedClass?: Classroom;
  busy: boolean;
  setClassroom: (id: string) => void;
  paper: "a4" | "f4" | "letter";
  setPaper: (v: "a4" | "f4" | "letter") => void;
  ml: number; setMl: (v: number) => void;
  mr: number; setMr: (v: number) => void;
  mt: number; setMt: (v: number) => void;
  mb: number; setMb: (v: number) => void;
  sigMode: "none" | "image"; setSigMode: (v: "none" | "image") => void;
  ksPos: "sejajar" | "bawah-tengah" | ""; setKsPos: (v: "sejajar" | "bawah-tengah" | "") => void;
  nipMode: "hide" | "show"; setNipMode: (v: "hide" | "show") => void;
  buildParams: (extra: Record<string, string>) => string;
  onAct: (payload: Record<string, unknown>, message?: string) => Promise<boolean>;
}) {
  const [tab, setTab] = useState<PtsTab>("print");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<FilterStatus>("all");
  const [showSettings, setShowSettings] = useState(false);
  const [selectedSubjectId, setSelectedSubjectId] = useState(classSubjects[0]?.id || "");
  const [drafts, setDrafts] = useState<Record<string, { score: string; description: string }>>({});
  const [preview, setPreview] = useState<{ title: string; previewUrl: string; pdfUrl: string } | null>(null);
  const scoreInputsRef = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    if (!classSubjects.some(s => s.id === selectedSubjectId)) {
      setSelectedSubjectId(classSubjects[0]?.id || "");
    }
  }, [classSubjects, selectedSubjectId]);

  const allMidterm = useMemo(
    () => (data.midtermGrades || []).filter(g => g.semester === semester),
    [data.midtermGrades, semester]
  );
  const classSubjectIds = useMemo(() => new Set(classSubjects.map(s => s.id)), [classSubjects]);
  const selectedSubject = classSubjects.find(s => s.id === selectedSubjectId);

  const canEditSubject = useMemo(() => {
    if (!selectedClass || !selectedSubject) return false;
    if (["admin", "operator"].includes(data.user.role)) return false;
    if (isGradingLocked(data.gradingLock, selectedClass.id)) return false;
    return canTeach(data.user, selectedSubject, selectedClass, data.assignments);
  }, [data.user, data.gradingLock, data.assignments, selectedClass, selectedSubject]);

  const publishedStudentIds = useMemo(() => {
    const set = new Set<string>();
    for (const r of data.reports) {
      if (r.semester === semester && r.status === "PUBLISHED" && !data.revisions?.[r.studentId]) {
        set.add(r.studentId);
      }
    }
    return set;
  }, [data.reports, data.revisions, semester]);

  // Sync drafts when class / subject / midterm data changes
  useEffect(() => {
    const next: Record<string, { score: string; description: string }> = {};
    for (const s of allClassStudents) {
      const saved = allMidterm.find(g => g.studentId === s.id && g.subjectId === selectedSubjectId);
      next[s.id] = {
        score: saved?.score === null || saved?.score === undefined ? "" : String(saved.score),
        description: saved?.description || ""
      };
    }
    setDrafts(next);
  }, [effectiveClassId, selectedSubjectId, allMidterm, allClassStudents]);

  const rosterStats = useMemo(() => {
    let totalFilledSlots = 0;
    const totalSlots = allClassStudents.length * classSubjects.length;
    const rows = allClassStudents.map(st => {
      const studentGrades = allMidterm.filter(g => g.studentId === st.id && classSubjectIds.has(g.subjectId));
      const nums = studentGrades.map(g => g.score).filter((v): v is number => v !== null && Number.isFinite(v));
      const filled = nums.length;
      totalFilledSlots += filled;
      const avg = nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
      const status: FilterStatus = filled === 0 ? "empty" : filled >= classSubjects.length && classSubjects.length > 0 ? "complete" : "partial";
      return { student: st, filled, avg, status };
    });
    const completeCount = rows.filter(r => r.status === "complete").length;
    const pct = totalSlots ? Math.round((totalFilledSlots / totalSlots) * 100) : 0;
    return { rows, completeCount, totalFilledSlots, totalSlots, pct };
  }, [allClassStudents, allMidterm, classSubjects.length, classSubjectIds]);

  const filteredPrintRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rosterStats.rows.filter(r => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (q && !`${r.student.name} ${r.student.nisn} ${r.student.nis}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [rosterStats.rows, statusFilter, search]);

  const filteredInputStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allClassStudents.filter(s => !q || `${s.name} ${s.nisn} ${s.nis}`.toLowerCase().includes(q));
  }, [allClassStudents, search]);

  const printPager = useTablePagination(filteredPrintRows, 25);
  const inputPager = useTablePagination(filteredInputStudents, 30);

  const changedRecords = useMemo(() => {
    if (!canEditSubject || !selectedClass || !selectedSubject) return [];
    return allClassStudents.flatMap(s => {
      if (publishedStudentIds.has(s.id)) return [];
      const cur = drafts[s.id];
      if (!cur) return [];
      const trimmed = cur.score.trim();
      const score = trimmed === "" ? null : Number(trimmed);
      if (score !== null && (!Number.isFinite(score) || score < 0 || score > 100)) return [];
      const old = allMidterm.find(g => g.studentId === s.id && g.subjectId === selectedSubjectId);
      const oldScore = old?.score ?? null;
      const oldDesc = old?.description || "";
      if (score === oldScore && cur.description === oldDesc) return [];
      if (score === null && !cur.description.trim() && !old) return [];
      return [{
        id: old?.id,
        version: old?.version,
        studentId: s.id,
        subjectId: selectedSubjectId,
        semester,
        score,
        description: cur.description
      }];
    });
  }, [canEditSubject, selectedClass, selectedSubject, allClassStudents, publishedStudentIds, drafts, allMidterm, selectedSubjectId, semester]);

  const hasInvalidDraft = useMemo(() => {
    return Object.values(drafts).some(d => {
      const t = d.score.trim();
      if (!t) return false;
      const n = Number(t);
      return !Number.isFinite(n) || n < 0 || n > 100;
    });
  }, [drafts]);

  async function saveChanges() {
    if (!changedRecords.length || hasInvalidDraft) return;
    await onAct(
      { action: "batch-midterm-grades", records: changedRecords },
      `${changedRecords.length} nilai PTS berhasil disimpan.`
    );
  }

  function copyFromFinalGrades() {
    if (!canEditSubject || !selectedSubjectId) return;
    let copied = 0;
    setDrafts(prev => {
      const next = { ...prev };
      for (const s of allClassStudents) {
        if (publishedStudentIds.has(s.id)) continue;
        const cur = next[s.id] || { score: "", description: "" };
        if (cur.score.trim() !== "") continue;
        const finalG = data.grades.find(g => g.studentId === s.id && g.subjectId === selectedSubjectId && g.semester === semester);
        if (finalG && finalG.score !== null) {
          next[s.id] = { ...cur, score: String(finalG.score) };
          copied++;
        }
      }
      return next;
    });
    if (copied === 0) {
      void confirmAction({
        title: "Tidak ada nilai yang disalin",
        description: "Seluruh slot PTS kosong tidak memiliki nilai rapor akhir pada mapel ini, atau sudah terisi.",
        confirmText: "Mengerti"
      });
    }
  }

  function fillQuickNote() {
    if (!canEditSubject || !selectedSubject || !selectedClass) return;
    const tpList = data.objectives.filter(
      o => o.subjectId === selectedSubjectId && matchesObjectivePhase(o.phase, selectedClass.phase)
    );
    const subjName = selectedSubject.reportName || selectedSubject.name;
    setDrafts(prev => {
      const next = { ...prev };
      for (const s of allClassStudents) {
        if (publishedStudentIds.has(s.id)) continue;
        const cur = next[s.id];
        if (!cur || cur.score.trim() === "") continue;
        const n = Number(cur.score);
        if (!Number.isFinite(n) || n < 0 || n > 100) continue;
        next[s.id] = { ...cur, description: composePtsNote(n, subjName, tpList) };
      }
      return next;
    });
  }

  function resetDrafts() {
    const next: Record<string, { score: string; description: string }> = {};
    for (const s of allClassStudents) {
      const saved = allMidterm.find(g => g.studentId === s.id && g.subjectId === selectedSubjectId);
      next[s.id] = {
        score: saved?.score === null || saved?.score === undefined ? "" : String(saved.score),
        description: saved?.description || ""
      };
    }
    setDrafts(next);
  }

  function exportMatrixCsv() {
    const headers = ["No", "Nama", "NISN", ...classSubjects.map(s => s.reportName || s.name), "Rata-rata"];
    const rows = allClassStudents.map((st, i) => {
      const vals = classSubjects.map(subj => {
        const g = allMidterm.find(x => x.studentId === st.id && x.subjectId === subj.id);
        return g?.score !== null && g?.score !== undefined ? g.score : "";
      });
      const nums = vals.filter((v): v is number => typeof v === "number");
      const avg = nums.length ? (nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2) : "";
      return [i + 1, st.name, st.nisn || "", ...vals, avg];
    });
    downloadCsv(`rekap-pts-${(selectedClass?.name || "rombel").replace(/\s+/g, "-")}.csv`, headers, rows);
  }

  const hasRoster = allClassStudents.length > 0;
  const [selectedStudentId, setSelectedStudentId] = useState("");
  useEffect(() => {
    setSelectedStudentId("");
    setPreview(null);
  }, [effectiveClassId]);
  const activeStudent = allClassStudents.find(s => s.id === selectedStudentId) || allClassStudents[0] || null;
  const autoPreview = tab === "print" && effectiveClassId
    ? (preview || (activeStudent
        ? {
            title: `${activeStudent.name} · PTS`,
            previewUrl: `/cetak?${buildParams({ type: "midterm", student: activeStudent.id })}`,
            pdfUrl: `/api/pdf?${buildParams({ type: "midterm", student: activeStudent.id })}`
          }
        : {
            title: `PTS · ${selectedClass?.name || ""}`,
            previewUrl: `/cetak?${buildParams({ type: "midterm", classroom: effectiveClassId })}`,
            pdfUrl: `/api/pdf?${buildParams({ type: "midterm", classroom: effectiveClassId })}`
          }))
    : null;
  const hasLivePreview = Boolean(autoPreview);
  const paperLabel = paper === "f4" ? "F4" : paper === "letter" ? "Letter" : "A4";
  const applyPreset = (preset: "f4" | "a4") => {
    if (preset === "f4") { setPaper("f4"); setMl(15); setMr(15); setMt(15); setMb(10); }
    else { setPaper("a4"); setMl(15); setMr(15); setMt(12); setMb(12); }
  };

  return (
    <div className={`pr-split-layout${hasLivePreview ? " has-preview" : ""}`}>
      <div className="pr-split-main">
      <section className="card">
        {/* Compact Single-Row Header */}
        <div className="rpt-head" style={{ flexWrap: "wrap", gap: 8 }}>
          <div className="subtab-bar rpt-subtabs" role="tablist" aria-label="Menu Rapor PTS">
            <button type="button" role="tab" aria-selected={tab === "print"} className={`subtab-btn ${tab === "print" ? "active" : ""}`} onClick={() => setTab("print")}>
              <Printer size={13} />Cetak
            </button>
            <button type="button" role="tab" aria-selected={tab === "input"} className={`subtab-btn ${tab === "input" ? "active" : ""}`} onClick={() => setTab("input")}>
              <ClipboardCheck size={13} />Input
            </button>
            <button type="button" role="tab" aria-selected={tab === "matrix"} className={`subtab-btn ${tab === "matrix" ? "active" : ""}`} onClick={() => setTab("matrix")}>
              <FileSpreadsheet size={13} />Matriks
            </button>
          </div>

          <div className="rpt-head-right" style={tab === "print" ? { width: "100%" } : undefined}>
            <select aria-label="Pilih rombel" style={tab === "print" ? { width: "100%", fontWeight: 700 } : undefined} value={effectiveClassId} onChange={e => { setClassroom(e.target.value); setSearch(""); }}>
              {activeClasses.map(c => (
                <option key={c.id} value={c.id}>{c.name} · Paket {c.program}</option>
              ))}
              {!activeClasses.length && <option value="">Belum ada rombel</option>}
            </select>

            {tab === "matrix" && hasRoster && (
              <button type="button" className="button tiny secondary" onClick={exportMatrixCsv}>
                <Download size={13} />Export CSV
              </button>
            )}
          </div>
        </div>

        {/* Progress Meta Strip (only on Input / Matrix) */}
        {tab !== "print" && (
          <div className="pr-meta-strip" style={{ padding: "8px 14px", borderBottom: "1px solid var(--border)" }}>
            <span className="pr-prog-wrap">
              <span className="pr-prog-bar"><span style={{ width: `${rosterStats.pct}%` }} /></span>
              <strong>{rosterStats.pct}%</strong>
            </span>
            <span>{allClassStudents.length} siswa · {classSubjects.length} mapel</span>
            <span>{rosterStats.completeCount} lengkap · {rosterStats.totalFilledSlots}/{rosterStats.totalSlots} slot</span>
            <span>{paperLabel} · {ml}/{mr}/{mt}/{mb} mm</span>
          </div>
        )}

        {/* TAB 1: CETAK PTS (Minimalist 2-Panel Live Preview, identical to Rapor) */}
        {tab === "print" && (
          <>
            {allClassStudents.length ? (
              <>
                <div className="table-scroll">
                  <table className="responsive-table ta-table users-compact-table">
                    <thead>
                      <tr>
                        <th style={{ width: 36 }}>No</th>
                        <th>Warga Belajar</th>
                      </tr>
                    </thead>
                    <tbody>
                      {printPager.paged.map((r, idx) => {
                        const isSelected = activeStudent?.id === r.student.id && !preview;
                        return (
                          <tr
                            key={r.student.id}
                            className={`pr-row-selectable${isSelected ? " pr-row-active" : ""}`}
                            onClick={() => { setPreview(null); setSelectedStudentId(r.student.id); }}
                          >
                            <td data-label="No" className="ta-no-cell">{printPager.startIdx + idx + 1}</td>
                            <td data-label="Warga Belajar">
                              <strong className="uc-name">{r.student.name}</strong>
                              <small className="cell-sub">
                                NISN {r.student.nisn || "—"} · Mapel {r.filled}/{classSubjects.length} · Ø {r.avg !== null ? r.avg.toFixed(1) : "—"}
                              </small>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <TablePaginationBar total={allClassStudents.length} page={printPager.page} pageSize={printPager.pageSize} onPageChange={printPager.setPage} onPageSizeChange={printPager.setPageSize} label="siswa" />
              </>
            ) : (
              <p className="muted padded">Belum ada siswa pada rombel ini.</p>
            )}
          </>
        )}

        {/* TAB 2: INPUT NILAI PTS (Modern & Fast) */}
        {tab === "input" && (
          <>
            <div className="pts-input-bar">
              <div className="pts-input-left">
                <select aria-label="Pilih mata pelajaran" value={selectedSubjectId} onChange={e => setSelectedSubjectId(e.target.value)}>
                  {classSubjects.map(s => (
                    <option key={s.id} value={s.id}>{s.reportName || s.name}</option>
                  ))}
                  {!classSubjects.length && <option value="">Belum ada mapel</option>}
                </select>
                <div className="stu-search">
                  <Search size={15} />
                  <input aria-label="Cari siswa input PTS" value={search} onChange={e => setSearch(e.target.value)} placeholder="Cari siswa…" />
                </div>
              </div>

              {canEditSubject && (
                <div className="pts-input-actions">
                  <button type="button" className="button tiny secondary" disabled={busy} onClick={copyFromFinalGrades} title="Salin nilai akhir ke slot PTS yang masih kosong">
                    <Copy size={13} />Salin Akhir
                  </button>
                  <button type="button" className="button tiny secondary" disabled={busy} onClick={fillQuickNote} title="Isi catatan otomatis untuk nilai PTS yang sudah terisi">
                    <Sparkles size={13} />Catatan Cepat
                  </button>
                  {changedRecords.length > 0 && (
                    <button type="button" className="button tiny secondary" disabled={busy} onClick={resetDrafts}>
                      <RotateCcw size={13} />Batal
                    </button>
                  )}
                  <button type="button" className="button tiny primary" disabled={busy || !changedRecords.length || hasInvalidDraft} onClick={() => void saveChanges()}>
                    <Check size={13} />Simpan{changedRecords.length ? ` (${changedRecords.length})` : ""}
                  </button>
                </div>
              )}
            </div>

            {!canEditSubject && selectedSubject && (
              <div className="pts-lock-note">
                <Lock size={13} />
                <span>Mode baca saja. Hanya tutor pengampu, operator, atau admin saat periode terbuka yang dapat mengubah nilai PTS.</span>
              </div>
            )}

            {filteredInputStudents.length && selectedSubject ? (
              <>
                {/* Mobile-First Fast Input Cards (< 768px) */}
                <div className="stu-mobile-list">
                  {inputPager.paged.map(s => {
                    const locked = publishedStudentIds.has(s.id);
                    const saved = allMidterm.find(g => g.studentId === s.id && g.subjectId === selectedSubjectId);
                    const cur = drafts[s.id] || { score: "", description: "" };
                    const n = cur.score.trim() === "" ? null : Number(cur.score);
                    const invalid = n !== null && (!Number.isFinite(n) || n < 0 || n > 100);
                    return (
                      <article key={s.id} className="stu-card pts-input-card">
                        <div className="pts-input-card-top">
                          <div className="pts-student-head">
                            <strong>{s.name}</strong>
                            <small className="muted">{s.nisn || "—"}{locked ? " · Terkunci" : ""}</small>
                          </div>
                          {canEditSubject && !locked ? (
                            <input
                              inputMode="decimal"
                              value={cur.score}
                              placeholder="0–100"
                              aria-label={`Nilai PTS ${s.name}`}
                              className={`pts-score-input${invalid ? " input-invalid" : ""}`}
                              onChange={e => setDrafts(prev => ({ ...prev, [s.id]: { ...cur, score: normalizeScore(e.target.value) } }))}
                            />
                          ) : (
                            <strong>{scoreDisplay(saved?.score ?? null)}</strong>
                          )}
                        </div>
                        {canEditSubject && !locked ? (
                          <input
                            value={cur.description}
                            maxLength={1500}
                            placeholder="Catatan PTS (opsional)…"
                            aria-label={`Catatan PTS ${s.name}`}
                            className="pts-note-input"
                            onChange={e => setDrafts(prev => ({ ...prev, [s.id]: { ...cur, description: e.target.value } }))}
                          />
                        ) : (
                          saved?.description && <small className="muted">{saved.description}</small>
                        )}
                      </article>
                    );
                  })}
                </div>

                {/* Desktop Keyboard-Friendly Input Table (>= 768px) */}
                <div className="stu-desktop-table">
                  <table className="stu-table">
                    <thead>
                      <tr>
                        <th style={{ width: 46 }}>No</th>
                        <th>Warga Belajar</th>
                        <th style={{ width: 120 }}>Nilai PTS</th>
                        <th style={{ width: 96, textAlign: "center" }}>Akhir</th>
                        <th>Catatan PTS (Opsional)</th>
                        <th style={{ width: 112 }}>Status</th>
                        <th style={{ width: 52 }} />
                      </tr>
                    </thead>
                    <tbody>
                      {inputPager.paged.map((s, idx) => {
                        const locked = publishedStudentIds.has(s.id);
                        const saved = allMidterm.find(g => g.studentId === s.id && g.subjectId === selectedSubjectId);
                        const finalG = data.grades.find(g => g.studentId === s.id && g.subjectId === selectedSubjectId && g.semester === semester);
                        const cur = drafts[s.id] || { score: "", description: "" };
                        const n = cur.score.trim() === "" ? null : Number(cur.score);
                        const invalid = n !== null && (!Number.isFinite(n) || n < 0 || n > 100);
                        const dirty = (n !== (saved?.score ?? null)) || (cur.description !== (saved?.description || ""));
                        return (
                          <tr key={s.id}>
                            <td className="stu-no">{inputPager.startIdx + idx + 1}</td>
                            <td>
                              <strong>{s.name}</strong>
                              <small className="cell-sub">{s.nisn || s.nis || "—"}</small>
                            </td>
                            <td>
                              {canEditSubject && !locked ? (
                                <input
                                  ref={el => { scoreInputsRef.current[s.id] = el; }}
                                  inputMode="decimal"
                                  value={cur.score}
                                  placeholder="0–100"
                                  aria-label={`Nilai PTS ${s.name}`}
                                  className={`pts-score-input${invalid ? " input-invalid" : ""}`}
                                  onChange={e => setDrafts(prev => ({ ...prev, [s.id]: { ...cur, score: normalizeScore(e.target.value) } }))}
                                  onKeyDown={e => {
                                    if (e.key === "Enter") {
                                      e.preventDefault();
                                      const next = inputPager.paged[idx + 1];
                                      if (next) scoreInputsRef.current[next.id]?.focus();
                                    }
                                  }}
                                />
                              ) : (
                                <strong>{scoreDisplay(saved?.score ?? null)}</strong>
                              )}
                            </td>
                            <td style={{ textAlign: "center" }}>
                              <span className="muted">{finalG?.score != null ? scoreDisplay(finalG.score) : "—"}</span>
                            </td>
                            <td>
                              {canEditSubject && !locked ? (
                                <input
                                  value={cur.description}
                                  maxLength={1500}
                                  placeholder="Catatan perkembangan…"
                                  aria-label={`Catatan PTS ${s.name}`}
                                  className="pts-note-input"
                                  onChange={e => setDrafts(prev => ({ ...prev, [s.id]: { ...cur, description: e.target.value } }))}
                                />
                              ) : (
                                saved?.description || <span className="muted">—</span>
                              )}
                            </td>
                            <td>
                              {locked ? (
                                <span className="badge neutral"><Lock size={10} />Terkunci</span>
                              ) : dirty ? (
                                <span className="badge blue">Diubah</span>
                              ) : saved?.score != null ? (
                                <span className="badge green">Tersimpan</span>
                              ) : (
                                <span className="badge amber">Kosong</span>
                              )}
                            </td>
                            <td style={{ textAlign: "right" }}>
                              {canEditSubject && !locked && saved && (
                                <button
                                  type="button"
                                  className="icon-button danger-icon"
                                  aria-label={`Hapus nilai PTS ${s.name}`}
                                  disabled={busy}
                                  onClick={async () => {
                                    if (await confirmAction({
                                      title: "Hapus Nilai PTS?",
                                      description: `Nilai PTS ${s.name} pada mapel ${selectedSubject?.name || ""} akan dihapus.`,
                                      variant: "danger",
                                      icon: "delete",
                                      confirmText: "Hapus"
                                    })) {
                                      void onAct({ action: "delete", kind: "midtermGrades", id: saved.id }, "Nilai PTS dihapus.");
                                    }
                                  }}
                                >
                                  <Trash2 size={14} />
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <TablePaginationBar total={filteredInputStudents.length} page={inputPager.page} pageSize={inputPager.pageSize} onPageChange={inputPager.setPage} onPageSizeChange={inputPager.setPageSize} label="siswa" />
              </>
            ) : (
              <p className="muted padded">Pilih rombel dan mata pelajaran untuk mulai mengisi nilai PTS.</p>
            )}
          </>
        )}

        {/* TAB 3: REKAP MATRIKS PTS */}
        {tab === "matrix" && (
          hasRoster && classSubjects.length ? (
            <div className="table-scroll">
              <table className="stu-table">
                <thead>
                  <tr>
                    <th style={{ width: 42 }}>No</th>
                    <th>Warga Belajar</th>
                    {classSubjects.map(s => (
                      <th key={s.id} style={{ textAlign: "center", minWidth: 68 }} title={s.reportName || s.name}>
                        {(s.shortName || s.reportName || s.name).slice(0, 10)}
                      </th>
                    ))}
                    <th style={{ textAlign: "center", minWidth: 76 }}>Rerata</th>
                  </tr>
                </thead>
                <tbody>
                  {allClassStudents.map((st, idx) => {
                    const vals = classSubjects.map(subj => allMidterm.find(g => g.studentId === st.id && g.subjectId === subj.id)?.score ?? null);
                    const nums = vals.filter((v): v is number => v !== null);
                    const avg = nums.length ? (nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(1) : "—";
                    return (
                      <tr key={st.id}>
                        <td className="stu-no">{idx + 1}</td>
                        <td><strong>{st.name}</strong></td>
                        {vals.map((v, i) => (
                          <td key={classSubjects[i].id} style={{ textAlign: "center" }}>
                            {v === null ? <span className="muted">—</span> : scoreDisplay(v)}
                          </td>
                        ))}
                        <td style={{ textAlign: "center" }}><strong>{avg}</strong></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="muted padded">Belum ada data siswa atau mata pelajaran pada rombel ini.</p>
          )
        )}
      </section>
      </div>

      {/* Inline Preview Panel with Interactive Drag-and-Drop Margin Ruler (No Popup) */}
      {autoPreview && (() => {
        const curMargins = { top: mt, right: mr, bottom: mb, left: ml };
        const paperDims = paper === "a4" ? { w: 210, h: 297 } : paper === "letter" ? { w: 216, h: 279 } : { w: 215, h: 330 };
        const livePreviewUrl = applyPtsMargins(autoPreview.previewUrl, curMargins);
        const livePdfUrl = applyPtsMargins(autoPreview.pdfUrl, curMargins);
        return (
          <section className="card pr-split-preview" aria-label={autoPreview.title}>
            <div className="pr-preview-head" style={{ background: "var(--surface-alt)", borderBottom: "1px solid var(--border)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0, flexWrap: "wrap" }}>
                <strong style={{ fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 220 }}>{autoPreview.title}</strong>
                <span className="count-pill">{paper.toUpperCase()}</span>
              </div>
              <div className="button-group">
                <a className="button tiny primary" href={livePdfUrl}><Download size={13} />PDF</a>
                <a className="button tiny secondary" target="_blank" href={livePreviewUrl} title="Buka di tab baru"><Printer size={13} /></a>
              </div>
            </div>
            <PbdMarginRuler
              paperWidthMm={paperDims.w}
              paperHeightMm={paperDims.h}
              margins={curMargins}
              onChange={next => {
                setMt(next.top);
                setMr(next.right);
                setMb(next.bottom);
                setMl(next.left);
              }}
              onReset={() => { setMt(15); setMr(15); setMb(10); setMl(15); }}
            >
              <iframe key={livePreviewUrl} title={autoPreview.title} src={livePreviewUrl} className="pr-preview-frame" style={{ width: "100%", height: "100%", border: 0 }} />
            </PbdMarginRuler>
          </section>
        );
      })()}
    </div>
  );
}
