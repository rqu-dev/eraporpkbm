"use client";
import { useEffect, useMemo, useState } from "react";
import { ArrowDownToLine, Camera, Check, FileCheck2, Lock, Pencil, Search, Sparkles, Upload } from "lucide-react";
import type { ActivityResult, Boot, Classroom, Homeroom, Student } from "@/lib/types";
import { activityRows, activityText } from "@/lib/extracurricular";
import { decisionOptions, isEvenSemester, isFinalLevel } from "@/lib/domain";
import { confirmAction } from "./alpine-dialog";
import { TablePaginationBar, useTablePagination } from "./table-pagination";

type HomeroomTab = "attendance" | "extracurricular" | "achievements" | "notes" | "photos" | "summary";
export type HomeroomFocus = "attendance" | "extracurricular" | "achievements" | "notes" | "all";

interface HomeroomDraft {
  sick: number;
  permitted: number;
  absent: number;
  activities: ActivityResult[];
  achievement: string;
  cocurricular: string;
  note: string;
  decision: string;
  rubric: Record<string, string>;
}

const DEFAULT_DECISIONS = ["", "Naik Kelas", "Tinggal di Kelas", "Lulus", "Belum Lulus", "Lanjut ke Semester Berikutnya", "Perlu Pembinaan"];
const NOTE_TEMPLATES = [
  "Ananda menunjukkan semangat belajar yang baik dan sikap santun. Pertahankan kedisiplinan serta terus tingkatkan kemandirian belajar pada semester berikutnya.",
  "Perkembangan belajar sudah baik dan aktif berpartisipasi. Diharapkan lebih konsisten menjaga kehadiran serta manajemen waktu belajar mandiri.",
  "Menunjukkan kemajuan yang positif. Terus kembangkan potensi diri dan jangan ragu berdiskusi dengan tutor apabila menemui kesulitan belajar."
];

function normalizeTab(t?: string): HomeroomTab {
  if (t === "extracurricular" || t === "notes" || t === "summary" || t === "achievements") return t as HomeroomTab;
  return "attendance";
}

export function HomeroomPanel({
  data, semester, activeClasses, activeReports, filteredStudents, classroomId, initialTab, focus = "all", busy,
  setClassroom, className, onEditSingle, onNavigateCocurricular, onNavigateReports, onAct,
  waliPhotoClassIds, onUploadSinglePhoto, onUploadBatchPhotos
}: {
  data: Boot; semester: string; activeClasses: Classroom[]; activeReports: Boot["reports"]; filteredStudents: Student[];
  classroomId: string; initialTab?: HomeroomTab | "cocurricular"; focus?: HomeroomFocus; busy: boolean;
  setClassroom: (id: string) => void; className: (id: string) => string; onEditSingle: (record: object) => void;
  onNavigateCocurricular?: () => void; onNavigateReports: () => void;
  onAct: (payload: Record<string, unknown>, message?: string) => Promise<boolean>;
  waliPhotoClassIds?: Set<string>;
  onUploadSinglePhoto?: (s: Student, file?: File) => Promise<void>;
  onUploadBatchPhotos?: (files: FileList | null) => Promise<void>;
}) {
  const canEdit = ["admin", "wali"].includes(data.user.role) || (data.user.role === "tutor" && activeClasses.some(c => c.waliId === data.user.id));
  const canRevise = ["admin", "kepala", "tutor", "wali"].includes(data.user.role);
  async function openRevision(studentId: string) {
    const report = [...activeReports].filter(r => r.studentId === studentId && r.status === "PUBLISHED").sort((a,b)=> b.revision - a.revision)[0];
    if (!report) return;
    const reason = window.prompt("Alasan revisi rapor (wajib diisi):", "Perbaikan data rapor.");
    if (reason === null || !reason.trim()) return;
    await onAct({ action: "report", id: report.id, transition: "revise", reason: reason.trim() }, "Revisi rapor dibuka. Data dapat diperbaiki lalu rapor diterbitkan ulang.");
  }

  const [tab, setTab] = useState<HomeroomTab>(() => focus !== "all" ? (focus as HomeroomTab) : normalizeTab(initialTab));
  const [search, setSearch] = useState("");
  const [drafts, setDrafts] = useState<Record<string, HomeroomDraft>>({});
  const ekskulOptions = data.extracurricularCatalog || [];
  const [selectedEkskul, setEkskulName] = useState("");
  const ekskulName = ekskulOptions.includes(selectedEkskul) ? selectedEkskul : "";
  const [ekskulPredikat, setEkskulPredikat] = useState<"Sangat Baik" | "Baik" | "Cukup" | "Kurang">("Baik");
  const [ekskulKet, setEkskulKet] = useState("");
  const [noteTemplateIdx, setNoteTemplateIdx] = useState(0);
  const selectedClassObj = activeClasses.find(c => c.id === classroomId);
  const collectiveDecisionChoices = decisionOptions(semester, selectedClassObj?.level, selectedClassObj?.program);
  const [collectiveDecision, setCollectiveDecision] = useState("");
  useEffect(() => {
    setCollectiveDecision(prev => collectiveDecisionChoices.includes(prev) ? prev : (collectiveDecisionChoices[0] || ""));
  }, [classroomId, semester, selectedClassObj?.level, selectedClassObj?.program]);

  useEffect(() => { if (focus !== "all") setTab(focus as HomeroomTab); else if (initialTab) setTab(normalizeTab(initialTab)); }, [initialTab, focus]);

  const sortedStudents = useMemo(() => [...filteredStudents]
    .filter(s => !search.trim() || `${s.name} ${s.nisn} ${s.nis}`.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name, "id", { sensitivity: "base" })), [filteredStudents, search]);
  const inputPager = useTablePagination(sortedStudents, 25);

  const isLocked = (studentId: string) => {
    const reports = activeReports.filter(r => r.studentId === studentId);
    if (!reports.length) return false;
    if (reports.some(r => r.status !== "PUBLISHED")) return true;
    return !data.revisions?.[studentId];
  };
  const toDraft = (h?: Homeroom): HomeroomDraft => ({
    sick: h?.sick ?? 0, permitted: h?.permitted ?? 0, absent: h?.absent ?? 0,
    activities: activityRows(h), achievement: h?.achievement || "", cocurricular: h?.cocurricular || "",
    note: h?.note || "", decision: h?.decision || "", rubric: { ...(h?.rubric || {}) }
  });
  useEffect(() => {
    const next: Record<string, HomeroomDraft> = {};
    for (const s of filteredStudents) next[s.id] = toDraft(data.homeroom.find(item => item.studentId === s.id && item.semester === semester));
    setDrafts(next);
  }, [classroomId, semester, data.homeroom, filteredStudents.length]);

  const getDraft = (studentId: string) => drafts[studentId] || toDraft(data.homeroom.find(item => item.studentId === studentId && item.semester === semester));
  function patchDraft(studentId: string, patch: Partial<HomeroomDraft>) {
    setDrafts(prev => ({ ...prev, [studentId]: { ...(prev[studentId] || getDraft(studentId)), ...patch } }));
  }
  function isStudentDirty(studentId: string) {
    if (isLocked(studentId)) return false;
    const cur = drafts[studentId]; if (!cur) return false;
    const oldDraft = toDraft(data.homeroom.find(h => h.studentId === studentId && h.semester === semester));
    return cur.sick !== oldDraft.sick || cur.permitted !== oldDraft.permitted || cur.absent !== oldDraft.absent ||
      JSON.stringify(cur.activities) !== JSON.stringify(oldDraft.activities) || cur.achievement.trim() !== oldDraft.achievement.trim() ||
      cur.note.trim() !== oldDraft.note.trim() || cur.decision.trim() !== oldDraft.decision.trim();
  }
  const changedRecords = canEdit ? filteredStudents.flatMap(s => {
    if (!isStudentDirty(s.id)) return [];
    const cur = drafts[s.id]; const old = data.homeroom.find(h => h.studentId === s.id && h.semester === semester);
    return [{ ...(old ? { id: old.id, version: old.version } : {}), studentId: s.id, semester,
      sick: Number(cur.sick) || 0, permitted: Number(cur.permitted) || 0, absent: Number(cur.absent) || 0,
      ...(JSON.stringify(cur.activities) === JSON.stringify(activityRows(old))
        ? { extracurricular: old?.extracurricular || "" }
        : { activities: cur.activities, extracurricular: activityText(cur.activities) }),
      achievement: cur.achievement.trim(), cocurricular: (old?.cocurricular ?? cur.cocurricular).trim(),
      note: cur.note.trim(), decision: cur.decision.trim(), rubric: old?.rubric || cur.rubric }];
  }) : [];

  function fillEmptyNotesFromTemplate() {
    const template = NOTE_TEMPLATES[noteTemplateIdx] || NOTE_TEMPLATES[0];
    setDrafts(prev => { const next = { ...prev }; for (const s of sortedStudents) { if (isLocked(s.id)) continue; const cur = next[s.id] || getDraft(s.id); if (!cur.note.trim()) next[s.id] = { ...cur, note: template }; } return next; });
  }
  const missingActivityName = changedRecords.some(r => "activities" in r && r.activities.some(a => !a.name.trim()));
  async function saveAll() { if (!changedRecords.length || missingActivityName) return; await onAct({ action: "batch-homeroom", records: changedRecords }, `${changedRecords.length} data berhasil disimpan.`); }

  const totalCount = filteredStudents.length;
  const noteCount = filteredStudents.filter(s => Boolean(getDraft(s.id).note.trim())).length;
  const emptyNoteEditableCount = sortedStudents.filter(s => !isLocked(s.id) && !getDraft(s.id).note.trim()).length;
  const activeTab = focus !== "all" ? (focus as HomeroomTab) : tab;
  const titleMap: Record<string, string> = { attendance: "Input Kehadiran", extracurricular: "Ekstrakurikuler", achievements: "Prestasi", notes: "Catatan Wali Kelas" };
  const descMap: Record<string, string> = {
    attendance: "Isi jumlah hari sakit, izin, dan alpha per warga belajar.",
    extracurricular: "Isi kegiatan ekstrakurikuler dan predikat per warga belajar.",
    achievements: "Isi prestasi warga belajar (akademik/non-akademik).",
    notes: "Isi catatan wali kelas dan keputusan akhir semester."
  };

  return (
    <div className="stack cocur-view">
      <section className="card">
        <div className="rpt-head">
          {focus === "all" ? (
            <nav className="stu-tabs" role="tablist" aria-label="Kelengkapan wali kelas">
              <button type="button" role="tab" aria-selected={activeTab === "attendance"} className={activeTab === "attendance" ? "is-active" : ""} onClick={() => setTab("attendance")}>
                Kehadiran
              </button>
              <button type="button" role="tab" aria-selected={activeTab === "extracurricular"} className={activeTab === "extracurricular" ? "is-active" : ""} onClick={() => setTab("extracurricular")}>
                Ekstrakurikuler
              </button>
              <button type="button" role="tab" aria-selected={activeTab === "achievements"} className={activeTab === "achievements" ? "is-active" : ""} onClick={() => setTab("achievements")}>
                Prestasi
              </button>
              <button type="button" role="tab" aria-selected={activeTab === "notes"} className={activeTab === "notes" ? "is-active" : ""} onClick={() => setTab("notes")}>
                Catatan
              </button>
              {onUploadSinglePhoto && (
                <button type="button" role="tab" aria-selected={activeTab === "photos"} className={activeTab === "photos" ? "is-active" : ""} onClick={() => setTab("photos")}>
                  Foto Siswa
                </button>
              )}
            </nav>
          ) : (
            <strong style={{ fontSize: 14 }}>{titleMap[activeTab] || "Data Wali Kelas"}</strong>
          )}

          <div className="rpt-head-right">
            {activeTab === "attendance" && (
              <a className="button tiny secondary" href={`/api/export?type=attendance&classroom=${encodeURIComponent(classroomId)}`}>
                <ArrowDownToLine size={13} />Excel
              </a>
            )}
            {activeTab === "photos" && onUploadBatchPhotos && (
              <label className="button tiny primary" style={{ cursor: "pointer", margin: 0 }} title="Nama file sesuai NISN/NIS">
                <Upload size={13} />Foto Massal
                <input type="file" hidden multiple accept="image/png,image/jpeg,image/webp" onChange={e => { void onUploadBatchPhotos(e.target.files); e.target.value = ""; }} />
              </label>
            )}
            {canEdit && changedRecords.length > 0 && (
              <button type="button" className="button tiny primary" disabled={busy || missingActivityName} onClick={() => void saveAll()}>
                <Check size={13} />Simpan ({changedRecords.length})
              </button>
            )}
          </div>
        </div>

        <div className="pts-toolbar">
          <div className="pts-input-left">
            <select aria-label="Pilih rombongan belajar" value={classroomId} onChange={e => setClassroom(e.target.value)}>
              {activeClasses.length > 1 && <option value="">Semua rombel ({activeClasses.length})</option>}
              {activeClasses.map(c => <option key={c.id} value={c.id}>{c.name} · Paket {c.program}</option>)}
              {!activeClasses.length && <option value="">Belum ada rombel perwalian</option>}
            </select>
            <div className="stu-search">
              <Search size={14} />
              <input aria-label="Cari warga belajar" value={search} onChange={e => setSearch(e.target.value)} placeholder="Cari nama atau NISN…" />
            </div>
          </div>
          <span className="stu-tab-summary">{sortedStudents.length} warga</span>
        </div>

        {!sortedStudents.length ? (
          <div className="empty"><div className="empty-icon"><FileCheck2 size={26} strokeWidth={1.5} /></div><h3>Belum ada data</h3><p>Pilih rombel perwalian atau pastikan data warga belajar tersedia.</p></div>
        ) : (
          <div className="table-scroll">
            {activeTab === "attendance" && (
              <table className="responsive-table ta-table">
                <thead><tr><th style={{ width: 52 }}>No</th><th>Warga belajar</th><th>Rombel</th><th style={{ width: 110 }}>Sakit (hari)</th><th style={{ width: 110 }}>Izin (hari)</th><th style={{ width: 120 }}>Alpha (hari)</th><th style={{ width: 130 }}>Status</th><th style={{ width: 64 }} /></tr></thead>
                <tbody>{inputPager.paged.map((s, idx) => { const locked = isLocked(s.id); const dirty = isStudentDirty(s.id); const h = data.homeroom.find(item => item.studentId === s.id && item.semester === semester); const d = getDraft(s.id); return (
                  <tr key={s.id}>
                    <td data-label="No" className="ta-no-cell">{inputPager.startIdx + idx + 1}</td>
                    <td data-label="Warga belajar"><strong>{s.name}</strong><small className="cell-sub">{s.nisn || "NISN kosong"}</small></td>
                    <td data-label="Rombel">{className(s.classroomId)}</td>
                    <td data-label="Sakit">{canEdit && !locked ? <input className="inline-score-input" type="number" min={0} max={366} value={d.sick} onChange={e => patchDraft(s.id, { sick: Math.max(0, Number(e.target.value) || 0) })} /> : d.sick}</td>
                    <td data-label="Izin">{canEdit && !locked ? <input className="inline-score-input" type="number" min={0} max={366} value={d.permitted} onChange={e => patchDraft(s.id, { permitted: Math.max(0, Number(e.target.value) || 0) })} /> : d.permitted}</td>
                    <td data-label="Alpha">{canEdit && !locked ? <input className="inline-score-input" type="number" min={0} max={366} value={d.absent} onChange={e => patchDraft(s.id, { absent: Math.max(0, Number(e.target.value) || 0) })} /> : d.absent}</td>
                    <td data-label="Status">{locked ? <span className="ta-pill with-dot neutral"><Lock size={11} />Terkunci rapor</span> : dirty ? <span className="ta-pill with-dot amber"><i />Belum disimpan</span> : <span className="ta-pill with-dot green"><i />Tersimpan</span>}</td>
                    <td data-label="Aksi">{canEdit && !locked && <button className="icon-button" title="Sunting formulir tunggal" aria-label={`Sunting ${s.name}`} onClick={() => onEditSingle(h || { studentId: s.id, semester })}><Pencil size={15} /></button>}</td>
                  </tr>); })}</tbody>
              </table>
            )}

            {activeTab === "extracurricular" && (
              <>
                {canEdit && <div className="cocurricular-template-bar"><div className="cocurricular-template-head"><strong>Pilihan Cepat Ekstrakurikuler &amp; Predikat</strong><small className="muted">Pilih kegiatan, predikat, keterangan lalu klik <strong>+ Tambah</strong> di baris siswa.</small></div>
                  <div className="cocurricular-template-controls">
                    <select aria-label="Pilih kegiatan ekstrakurikuler" disabled={!ekskulOptions.length} value={ekskulName} onChange={e => setEkskulName(e.target.value)} style={{ maxWidth: 260 }}><option value="">Pilih kegiatan dari Dapodik</option>{ekskulOptions.map(item => <option key={item} value={item}>{item}</option>)}</select>
                    {!ekskulOptions.length && <small>Belum ada kegiatan Dapodik untuk semester ini. Minta operator menarik dan menerapkan data terbaru.</small>}
                    <select aria-label="Pilih predikat ekstrakurikuler" value={ekskulPredikat} onChange={e => setEkskulPredikat(e.target.value as typeof ekskulPredikat)} style={{ maxWidth: 150 }}><option value="Sangat Baik">Sangat Baik</option><option value="Baik">Baik</option><option value="Cukup">Cukup</option><option value="Kurang">Kurang</option></select>
                    <input aria-label="Keterangan ekstrakurikuler" value={ekskulKet} onChange={e => setEkskulKet(e.target.value)} placeholder="Keterangan singkat (opsional)" />
                  </div></div>}
                <table className="responsive-table ta-table">
                  <thead><tr><th>No</th><th>Warga belajar</th><th>Nama ekstrakurikuler</th><th>Predikat</th><th>Keterangan</th><th>Aksi</th></tr></thead>
                  <tbody>{inputPager.paged.map((s, idx) => {
                    const locked = isLocked(s.id);
                    const d = getDraft(s.id);
                    const editable = canEdit && !locked && !busy;
                    const addEntries = (entries: ActivityResult[]) => {
                      const activities = [...d.activities];
                      for (const entry of entries) if (!activities.some(a => a.name === entry.name && a.rating === entry.rating && a.description === entry.description)) activities.push(entry);
                      patchDraft(s.id, { activities });
                    };
                    const appendEkskul = () => addEntries([{ name: ekskulName, rating: ekskulPredikat, description: ekskulKet.trim() }]);
                    const results = (data.extracurricularResults || []).filter(r => r.studentId === s.id);
                    return (d.activities.length ? d.activities : [null]).map((activity, i) => {
                    const update = (fields: Partial<ActivityResult>) => patchDraft(s.id, { activities: d.activities.map((a, j) => j === i ? { ...a, ...fields } : a) });
                    return <tr key={`${s.id}:${i}`}>
                      <td data-label="No" className="ta-no-cell">{inputPager.startIdx + idx + 1}</td>
                      <td data-label="Warga belajar"><strong>{s.name}</strong><small className="cell-sub">{className(s.classroomId)}</small>{editable && i === 0 && <>
                        <button type="button" className="button tiny secondary" style={{ marginTop: 6 }} onClick={appendEkskul}>+ Tambah kegiatan</button>
                        {!!results.length && <button type="button" className="button tiny secondary" onClick={() => addEntries(results.map(r => ({ name: r.name, rating: r.score || "", description: r.description || "" })))}>Gunakan hasil Dapodik ({results.length})</button>}
                      </>}</td>
                      <td data-label="Nama ekstrakurikuler">{activity && editable ? <input aria-label={`Nama kegiatan ${s.name} ${i + 1}`} placeholder="Nama kegiatan" value={activity.name} onChange={e => update({ name: e.target.value })} /> : activity?.name || "Belum ada kegiatan"}</td>
                      <td data-label="Predikat">{activity && editable ? <select aria-label={`Predikat ${s.name} ${i + 1}`} value={activity.rating} onChange={e => update({ rating: e.target.value })}>
                        <option value="">Pilih predikat</option>
                        {[...new Set(["Sangat Baik", "Baik", "Cukup", "Kurang", activity.rating].filter(Boolean))].map(r => <option key={r}>{r}</option>)}
                      </select> : activity?.rating || "—"}</td>
                      <td data-label="Keterangan">{activity && editable ? <textarea aria-label={`Keterangan ${s.name} ${i + 1}`} className="inline-desc-input" rows={2} placeholder="Keterangan (opsional)" value={activity.description} onChange={e => update({ description: e.target.value })} /> : activity?.description || "—"}</td>
                      <td data-label="Aksi">{activity && editable && <button type="button" className="button tiny secondary" onClick={() => patchDraft(s.id, { activities: d.activities.filter((_, j) => j !== i) })}>Hapus kegiatan</button>}</td>
                    </tr>; }); })}</tbody>
                </table>
              </>
            )}

            {activeTab === "achievements" && (
              <table className="responsive-table ta-table">
                <thead><tr><th style={{ width: 52 }}>No</th><th style={{ width: 220 }}>Warga belajar</th><th>Prestasi</th></tr></thead>
                <tbody>{inputPager.paged.map((s, idx) => { const locked = isLocked(s.id); const d = getDraft(s.id); return (
                  <tr key={s.id}>
                    <td data-label="No" className="ta-no-cell">{inputPager.startIdx + idx + 1}</td>
                    <td data-label="Warga belajar"><strong>{s.name}</strong><small className="cell-sub">{className(s.classroomId)}</small></td>
                    <td data-label="Prestasi" className="description-cell">{canEdit && !locked ? <textarea className="inline-desc-input" rows={2} placeholder="Contoh: Juara 2 Lomba Keterampilan Kesetaraan" value={d.achievement} onChange={e => patchDraft(s.id, { achievement: e.target.value })} /> : (d.achievement || <span className="muted">?</span>)}</td>
                  </tr>); })}</tbody>
              </table>
            )}

            {activeTab === "notes" && (
              <>
                {canEdit && <div className="cocurricular-template-bar"><div className="cocurricular-template-head"><strong>Isi Cepat Catatan Wali Kelas</strong><small className="muted">Catatan wali wajib diisi sebelum penerbitan rapor.</small></div>
                  <div className="cocurricular-template-controls">
                    <select aria-label="Pilih template catatan wali" value={noteTemplateIdx} onChange={e => setNoteTemplateIdx(Number(e.target.value))} style={{ flex: "1 1 320px" }}>{NOTE_TEMPLATES.map((tpl, idx) => <option key={idx} value={idx}>Template {idx + 1}: {tpl.slice(0, 72)}…</option>)}</select>
                    <button type="button" className="button secondary" disabled={busy || emptyNoteEditableCount === 0} onClick={fillEmptyNotesFromTemplate}><Sparkles size={14} />Isi yang Kosong ({emptyNoteEditableCount})</button>
                  </div></div>}
                {canEdit && selectedClassObj && (() => {
                  const classRoster = filteredStudents.filter(s => s.classroomId === selectedClassObj.id && !isLocked(s.id));
                  const emptyDecCount = classRoster.filter(s => !getDraft(s.id).decision.trim()).length;
                  const modeHint = !isEvenSemester(semester)
                    ? "Semester Ganjil (lanjut semester / pembinaan)"
                    : isFinalLevel(selectedClassObj.level, selectedClassObj.program)
                      ? `Semester Genap · Tingkat Akhir Paket ${selectedClassObj.program} (Kelulusan)`
                      : `Semester Genap · Tingkat Non-Akhir Paket ${selectedClassObj.program} (Kenaikan Kelas)`;
                  return (
                    <div className="cocurricular-template-bar">
                      <div className="cocurricular-template-head">
                        <strong>Keputusan Kolektif Rombel ({selectedClassObj.name})</strong>
                        <small className="muted">{modeHint} · Keputusan selalu ditetapkan secara eksplisit oleh wali/kepala, bukan otomatis dari nilai.</small>
                      </div>
                      <div className="cocurricular-template-controls">
                        <select aria-label="Pilih keputusan kolektif" value={collectiveDecision} onChange={e => setCollectiveDecision(e.target.value)} style={{ flex: "1 1 240px" }}>
                          {collectiveDecisionChoices.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                        </select>
                        <button
                          type="button"
                          className="button secondary"
                          disabled={busy || !collectiveDecision || emptyDecCount === 0}
                          onClick={() => void onAct(
                            { action: "batch-decision", classroomId: selectedClassObj.id, semester, decision: collectiveDecision, onlyEmpty: true },
                            `Keputusan "${collectiveDecision}" diterapkan ke siswa yang belum memiliki keputusan.`
                          )}
                        >
                          <Check size={14} />Terapkan ke Kosong ({emptyDecCount})
                        </button>
                        <button
                          type="button"
                          className="button primary"
                          disabled={busy || !collectiveDecision || classRoster.length === 0}
                          onClick={async () => {
                            if (await confirmAction({
                              title: `Tetapkan "${collectiveDecision}" untuk Rombel ${selectedClassObj.name}?`,
                              description: `Keputusan akan diterapkan ke ${classRoster.length} warga belajar yang tidak terkunci rapor pada rombel ini.`,
                              variant: "warning",
                              confirmText: "Terapkan Keputusan"
                            })) {
                              await onAct(
                                { action: "batch-decision", classroomId: selectedClassObj.id, semester, decision: collectiveDecision, onlyEmpty: false },
                                `Keputusan kolektif "${collectiveDecision}" berhasil disimpan untuk ${selectedClassObj.name}.`
                              );
                            }
                          }}
                        >
                          <Check size={14} />Terapkan ke Semua ({classRoster.length})
                        </button>
                      </div>
                    </div>
                  );
                })()}
                <table className="responsive-table ta-table">
                  <thead><tr><th style={{ width: 52 }}>No</th><th style={{ width: 200 }}>Warga belajar</th><th>Catatan wali kelas</th><th style={{ width: 230 }}>Keputusan kenaikan / kelulusan</th></tr></thead>
                  <tbody>{inputPager.paged.map((s, idx) => { const locked = isLocked(s.id); const d = getDraft(s.id); const cls = activeClasses.find(c => c.id === (classroomId || s.classroomId)); const decisionChoices = decisionOptions(semester, cls?.level, cls?.program); const isCustomDecision = d.decision && !decisionChoices.includes(d.decision) && !DEFAULT_DECISIONS.includes(d.decision); return (
                    <tr key={s.id}>
                      <td data-label="No" className="ta-no-cell">{inputPager.startIdx + idx + 1}</td>
                      <td data-label="Warga belajar"><strong>{s.name}</strong><small className="cell-sub">{className(s.classroomId)}</small></td>
                      <td data-label="Catatan wali kelas" className="description-cell">{canEdit && !locked ? <textarea className="inline-desc-input" rows={2} placeholder="Tuliskan apresiasi perkembangan belajar dan saran pembinaan?" value={d.note} onChange={e => patchDraft(s.id, { note: e.target.value })} /> : (d.note || <span className="muted">Belum diisi</span>)}</td>
                      <td data-label="Keputusan">{canEdit && !locked ? <div className="stack" style={{ gap: 6 }}><select value={isCustomDecision ? "__custom__" : d.decision} onChange={e => { if (e.target.value !== "__custom__") patchDraft(s.id, { decision: e.target.value }); }}><option value="">Belum ditetapkan</option>{decisionChoices.map(opt => <option key={opt} value={opt}>{opt}</option>)}{isCustomDecision && <option value="__custom__">{d.decision}</option>}</select><input placeholder="Atau ketik keterangan khusus?" value={d.decision} onChange={e => patchDraft(s.id, { decision: e.target.value })} /></div> : (d.decision || <span className="muted">?</span>)}</td>
                    </tr>); })}</tbody>
                </table>
              </>
            )}
            {activeTab === "photos" && onUploadSinglePhoto && (() => {
          const isAdminUser = ["admin", "operator"].includes(data.user.role);
          const photoStudents = sortedStudents.filter(st => isAdminUser || !waliPhotoClassIds || waliPhotoClassIds.has(st.classroomId));
          const readyCount = photoStudents.filter(st => Boolean(st.photo)).length;
          return (
            <div>
              <div className="pr-meta-strip" style={{ padding: "8px 14px", borderBottom: "1px solid var(--border)" }}>
                <span><strong>{readyCount}/{photoStudents.length}</strong> pas foto 3×4 siap</span>
                <span className="muted">Otomatis tampil pada Pelengkap Rapor · Khusus rombel perwalian Anda</span>
              </div>
              {photoStudents.length ? (
                <>
                  <div className="stu-mobile-list">
                    {photoStudents.map(st => (
                      <article key={st.id} className="stu-card">
                        <div className="stu-card-main">
                          {st.photo ? (
                            <img src={st.photo} alt="" className="stu-photo" />
                          ) : (
                            <span className={`stu-avatar${st.gender === "P" ? " is-pink" : ""}`}>{st.name.slice(0, 2).toUpperCase()}</span>
                          )}
                          <div className="stu-card-info">
                            <strong>{st.name}</strong>
                            <div className="stu-card-meta">
                              <span>{st.nisn || st.nis || "—"}</span>
                              <span>·</span>
                              <span>{className(st.classroomId)}</span>
                            </div>
                            <div className="stu-card-tags">
                              <span className={`stu-dot-tag ${st.photo ? "is-ok" : "is-muted"}`}>{st.photo ? "Foto siap" : "Belum foto"}</span>
                            </div>
                          </div>
                          <label className="button tiny secondary stu-photo-btn">
                            <Camera size={13} /><span>Foto</span>
                            <input type="file" hidden accept="image/png,image/jpeg,image/webp" onChange={e => { void onUploadSinglePhoto(st, e.target.files?.[0]); e.target.value = ""; }} />
                          </label>
                        </div>
                      </article>
                    ))}
                  </div>
                  <div className="stu-desktop-table">
                    <table className="stu-table">
                      <thead>
                        <tr>
                          <th style={{ width: 46 }}>No</th>
                          <th>Warga Belajar</th>
                          <th>NISN / NIS</th>
                          <th>Rombel</th>
                          <th style={{ textAlign: "center", width: 110 }}>Status</th>
                          <th style={{ textAlign: "right", width: 110 }}>Aksi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {photoStudents.map((st, idx2) => (
                          <tr key={st.id}>
                            <td className="stu-no">{idx2 + 1}</td>
                            <td>
                              <div className="stu-person">
                                {st.photo ? <img src={st.photo} alt="" className="stu-photo-sm" /> : <span className={`stu-avatar-sm${st.gender === "P" ? " is-pink" : ""}`}>{st.name.slice(0, 2).toUpperCase()}</span>}
                                <strong>{st.name}</strong>
                              </div>
                            </td>
                            <td className="muted">{st.nisn || "—"} / {st.nis || "—"}</td>
                            <td>{className(st.classroomId)}</td>
                            <td style={{ textAlign: "center" }}><span className={`badge ${st.photo ? "green" : "neutral"}`}>{st.photo ? "Siap" : "Belum"}</span></td>
                            <td style={{ textAlign: "right" }}>
                              <label className="button tiny secondary stu-photo-btn">
                                <Camera size={13} /><span>Upload</span>
                                <input type="file" hidden accept="image/png,image/jpeg,image/webp" onChange={e => { void onUploadSinglePhoto(st, e.target.files?.[0]); e.target.value = ""; }} />
                              </label>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <p className="muted padded">Belum ada warga belajar pada rombel perwalian Anda.</p>
              )}
            </div>
          );
        })()}

        <TablePaginationBar total={inputPager.total} page={inputPager.page} pageSize={inputPager.pageSize} onPageChange={inputPager.setPage} onPageSizeChange={inputPager.setPageSize} label="warga belajar" />
          </div>
        )}

        {canEdit && sortedStudents.length > 0 && (
          <div className="bulk-save-bar">
            <span className="muted">{changedRecords.length ? `${changedRecords.length} perubahan belum disimpan.` : "Semua data sudah tersimpan."}</span>
            {missingActivityName && <span role="status">Isi nama kegiatan atau hapus baris kosong sebelum menyimpan.</span>}
            <button type="button" className="button primary" disabled={busy || missingActivityName || !changedRecords.length} onClick={() => void saveAll()}><Check size={15} />Simpan {changedRecords.length} perubahan</button>
          </div>
        )}
      </section>
    </div>
  );
}
