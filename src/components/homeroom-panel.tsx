"use client";
import { useEffect, useState } from "react";
import { ArrowDownToLine, ArrowRight, Check, FileCheck2, Lock, Pencil, Sparkles } from "lucide-react";
import type { Boot, Classroom, Homeroom, Student } from "@/lib/types";
import { dimensions } from "@/lib/access";
import { decisionOptions, isEvenSemester } from "@/lib/domain";
import { AttendanceSummaryChart } from "./charts";
import { TablePaginationBar, useTablePagination } from "./table-pagination";

type HomeroomTab = "attendance" | "extracurricular" | "cocurricular" | "notes" | "summary";

interface HomeroomDraft {
  sick: number;
  permitted: number;
  absent: number;
  extracurricular: string;
  achievement: string;
  cocurricular: string;
  note: string;
  decision: string;
  rubric: Record<string, string>;
}

const DEFAULT_DECISIONS = ["", "Naik Kelas", "Tinggal di Kelas", "Lulus", "Belum Lulus", "Lanjut ke Semester Berikutnya", "Perlu Pembinaan"];

function buildDplNarrative(rubric: Record<string, string>) {
  const entries = dimensions
    .map(d => [d, rubric[d] || ""] as const)
    .filter(([, level]) => Boolean(level));
  if (!entries.length) return "";
  const consistent = entries.filter(([, l]) => l === "Konsisten").map(([d]) => d.toLowerCase());
  const mandiri = entries.filter(([, l]) => l === "Mandiri").map(([d]) => d.toLowerCase());
  const guided = entries.filter(([, l]) => l === "Dengan bimbingan").map(([d]) => d.toLowerCase());
  const joinId = (items: string[]) => items.length <= 1 ? (items[0] || "") : `${items.slice(0, -1).join(", ")} dan ${items[items.length - 1]}`;
  const parts: string[] = [];
  if (consistent.length) parts.push(`Menunjukkan perkembangan konsisten pada dimensi ${joinId(consistent)}.`);
  if (mandiri.length) parts.push(`Mampu menerapkan secara mandiri dimensi ${joinId(mandiri)}.`);
  if (guided.length) parts.push(`Masih memerlukan bimbingan pada dimensi ${joinId(guided)}.`);
  return parts.join(" ");
}

export function HomeroomPanel({
  data,
  semester,
  activeClasses,
  activeReports,
  filteredStudents,
  classroomId,
  initialTab,
  busy,
  setClassroom,
  className,
  onEditSingle,
  onNavigateReports,
  onAct
}: {
  data: Boot;
  semester: string;
  activeClasses: Classroom[];
  activeReports: Boot["reports"];
  filteredStudents: Student[];
  classroomId: string;
  initialTab?: HomeroomTab;
  busy: boolean;
  setClassroom: (id: string) => void;
  className: (id: string) => string;
  onEditSingle: (record: object) => void;
  onNavigateReports: () => void;
  onAct: (payload: Record<string, unknown>, message?: string) => Promise<boolean>;
}) {
  const canEdit = ["admin", "wali"].includes(data.user.role) || (data.user.role === "tutor" && activeClasses.some(c => c.waliId === data.user.id));
  const [tab, setTab] = useState<HomeroomTab>(initialTab || "attendance");
  const [drafts, setDrafts] = useState<Record<string, HomeroomDraft>>({});
  const [cocurricularTheme, setCocurricularTheme] = useState("");
  const [cocurricularDefaultLevel, setCocurricularDefaultLevel] = useState<"" | "Dengan bimbingan" | "Mandiri" | "Konsisten">("Mandiri");
  const sortedStudents = [...filteredStudents].sort((a, b) => a.name.localeCompare(b.name, "id", { sensitivity: "base" }));
  const summaryPager = useTablePagination(sortedStudents, 10);
  const inputPager = useTablePagination(sortedStudents, 25);

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  const isLocked = (studentId: string) => {
    const reports = activeReports.filter(r => r.studentId === studentId);
    if (!reports.length) return false;
    if (reports.some(r => r.status !== "PUBLISHED")) return true;
    return !data.revisions?.[studentId];
  };

  const toDraft = (h?: Homeroom): HomeroomDraft => ({
    sick: h?.sick ?? 0,
    permitted: h?.permitted ?? 0,
    absent: h?.absent ?? 0,
    extracurricular: h?.extracurricular || "",
    achievement: h?.achievement || "",
    cocurricular: h?.cocurricular || "",
    note: h?.note || "",
    decision: h?.decision || "",
    rubric: { ...(h?.rubric || {}) }
  });

  useEffect(() => {
    const next: Record<string, HomeroomDraft> = {};
    for (const s of filteredStudents) {
      const h = data.homeroom.find(item => item.studentId === s.id && item.semester === semester);
      next[s.id] = toDraft(h);
    }
    setDrafts(next);
  }, [classroomId, semester, data.homeroom, filteredStudents.length]);

  const getDraft = (studentId: string) => {
    if (drafts[studentId]) return drafts[studentId];
    return toDraft(data.homeroom.find(item => item.studentId === studentId && item.semester === semester));
  };

  function patchDraft(studentId: string, patch: Partial<HomeroomDraft>) {
    setDrafts(prev => ({
      ...prev,
      [studentId]: { ...(prev[studentId] || getDraft(studentId)), ...patch }
    }));
  }

  function patchRubric(studentId: string, dim: string, value: string) {
    setDrafts(prev => {
      const cur = prev[studentId] || getDraft(studentId);
      const rubric = { ...cur.rubric };
      if (value) rubric[dim] = value;
      else delete rubric[dim];
      return { ...prev, [studentId]: { ...cur, rubric } };
    });
  }

  function generateDplAll() {
    setDrafts(prev => {
      const next = { ...prev };
      const themePrefix = cocurricularTheme.trim()
        ? `Pada kegiatan kokurikuler "${cocurricularTheme.trim()}", peserta didik `
        : "";
      for (const s of sortedStudents) {
        if (isLocked(s.id)) continue;
        const cur = next[s.id] || getDraft(s.id);
        const text = buildDplNarrative(cur.rubric);
        if (text) {
          const combined = themePrefix
            ? `${themePrefix}${text.charAt(0).toLowerCase()}${text.slice(1)}`
            : text;
          next[s.id] = { ...cur, cocurricular: combined };
        }
      }
      return next;
    });
  }

  function applyCocurricularTemplate() {
    const theme = cocurricularTheme.trim();
    if (!theme && !cocurricularDefaultLevel) return;
    setDrafts(prev => {
      const next = { ...prev };
      for (const s of sortedStudents) {
        if (isLocked(s.id)) continue;
        const cur = next[s.id] || getDraft(s.id);
        const nextRubric = { ...cur.rubric };
        if (cocurricularDefaultLevel) {
          for (const dim of dimensions) {
            if (!nextRubric[dim]) nextRubric[dim] = cocurricularDefaultLevel;
          }
        }
        const narrative = buildDplNarrative(nextRubric);
        const combined = theme
          ? (narrative
              ? `Pada kegiatan kokurikuler "${theme}", peserta didik ${narrative.charAt(0).toLowerCase()}${narrative.slice(1)}`
              : `Aktif mengikuti kegiatan kokurikuler "${theme}" sesuai program pendidikan kesetaraan semester ${semester}.`)
          : (narrative || cur.cocurricular);
        next[s.id] = { ...cur, rubric: nextRubric, cocurricular: combined };
      }
      return next;
    });
  }

  const changedRecords = canEdit ? filteredStudents.flatMap(s => {
    if (isLocked(s.id)) return [];
    const cur = drafts[s.id];
    if (!cur) return [];
    const old = data.homeroom.find(h => h.studentId === s.id && h.semester === semester);
    const oldDraft = toDraft(old);
    const sameRubric = JSON.stringify(cur.rubric) === JSON.stringify(oldDraft.rubric);
    const same =
      cur.sick === oldDraft.sick &&
      cur.permitted === oldDraft.permitted &&
      cur.absent === oldDraft.absent &&
      cur.extracurricular.trim() === oldDraft.extracurricular.trim() &&
      cur.achievement.trim() === oldDraft.achievement.trim() &&
      cur.cocurricular.trim() === oldDraft.cocurricular.trim() &&
      cur.note.trim() === oldDraft.note.trim() &&
      cur.decision.trim() === oldDraft.decision.trim() &&
      sameRubric;
    if (same) return [];
    return [{
      ...(old ? { id: old.id, version: old.version } : {}),
      studentId: s.id,
      semester,
      sick: Number(cur.sick) || 0,
      permitted: Number(cur.permitted) || 0,
      absent: Number(cur.absent) || 0,
      extracurricular: cur.extracurricular.trim(),
      achievement: cur.achievement.trim(),
      cocurricular: cur.cocurricular.trim(),
      note: cur.note.trim(),
      decision: cur.decision.trim(),
      rubric: cur.rubric
    }];
  }) : [];

  async function saveAll() {
    if (!changedRecords.length) return;
    await onAct({ action: "batch-homeroom", records: changedRecords }, `${changedRecords.length} data kelengkapan wali kelas berhasil disimpan.`);
  }

  return (
    <section className="card">
      <div className="card-heading">
        <div>
          <h2>Kelengkapan data rapor (Wali Kelas)</h2>
          <p>Input massal per rombel ala e-Rapor: Kehadiran, Ekstrakurikuler, Kokurikuler &amp; 8 DPL, Catatan Wali &amp; Kenaikan Kelas</p>
        </div>
        <div className="button-group">
          {canEdit && changedRecords.length > 0 && (
            <button type="button" className="button primary" disabled={busy} onClick={() => void saveAll()}>
              <Check size={15} />Simpan ({changedRecords.length})
            </button>
          )}
          <a className="button secondary" href={`/api/export?type=attendance&classroom=${encodeURIComponent(classroomId)}`}>
            <ArrowDownToLine size={15} />Rekap Kehadiran & Ekstrakurikuler
          </a>
          <button type="button" className="button secondary" onClick={onNavigateReports}>
            Cek Status &amp; Rapor <ArrowRight size={15} />
          </button>
        </div>
      </div>

      <div className="grade-selectors">
        <label>
          Rombongan belajar
          <select value={classroomId} onChange={e => setClassroom(e.target.value)}>
            <option value="">Semua rombel ({activeClasses.length})</option>
            {activeClasses.map(c => <option key={c.id} value={c.id}>{c.name} · Paket {c.program}</option>)}
          </select>
        </label>
        <div className="muted" style={{ alignSelf: "flex-end", paddingBottom: 8 }}>
          {filteredStudents.length} warga belajar · {filteredStudents.filter(s => data.homeroom.some(h => h.studentId === s.id && h.semester === semester && h.note.trim())).length} catatan wali terisi
        </div>
      </div>

      <div className="subtab-bar">
        <button type="button" className={`subtab-btn ${tab === "attendance" ? "active" : ""}`} onClick={() => setTab("attendance")}>
          1. Kehadiran
        </button>
        <button type="button" className={`subtab-btn ${tab === "extracurricular" ? "active" : ""}`} onClick={() => setTab("extracurricular")}>
          2. Ekskul &amp; Prestasi
        </button>
        <button type="button" className={`subtab-btn ${tab === "cocurricular" ? "active" : ""}`} onClick={() => setTab("cocurricular")}>
          3. Kokurikuler &amp; 8 DPL
        </button>
        <button type="button" className={`subtab-btn ${tab === "notes" ? "active" : ""}`} onClick={() => setTab("notes")}>
          4. Catatan Wali &amp; Kenaikan
        </button>
        <button type="button" className={`subtab-btn ${tab === "summary" ? "active" : ""}`} onClick={() => setTab("summary")}>
          5. Rekap Kelas
        </button>
        {canEdit && tab === "cocurricular" && (
          <button type="button" className="button tiny secondary" style={{ marginLeft: "auto" }} disabled={busy} onClick={generateDplAll}>
            <Sparkles size={13} />Susun narasi dari rubrik DPL
          </button>
        )}
      </div>

      {tab === "summary" ? (
        filteredStudents.length > 0 ? (
          <div className="stack" style={{ padding: "14px 18px 0", gap: 14 }}>
            <AttendanceSummaryChart
              items={sortedStudents.map(s => {
                const h = data.homeroom.find(item => item.studentId === s.id && item.semester === semester);
                return {
                  sick: h?.sick || 0,
                  permitted: h?.permitted || 0,
                  absent: h?.absent || 0,
                  rubricCount: Object.keys(h?.rubric || {}).length,
                  noted: !!h?.note?.trim()
                };
              })}
            />
            <div className="table-scroll" style={{ margin: "0 -18px" }}>
              <table className="responsive-table ta-table">
                <thead>
                  <tr>
                    <th style={{ width: 52 }}>No</th>
                    <th>Nama Siswa (A–Z)</th>
                    <th>Rombel</th>
                    <th>S</th>
                    <th>I</th>
                    <th>A</th>
                    <th>Ekstrakurikuler</th>
                    <th>Kokurikuler</th>
                    <th>Prestasi</th>
                    <th>Keputusan</th>
                  </tr>
                </thead>
                <tbody>
                  {summaryPager.paged.map((s, i) => {
                    const h = data.homeroom.find(item => item.studentId === s.id && item.semester === semester);
                    return (
                      <tr key={s.id}>
                        <td data-label="No" className="ta-no-cell">{summaryPager.startIdx + i + 1}</td>
                        <td data-label="Nama"><strong>{s.name}</strong><small className="cell-sub">{s.nisn || "NISN kosong"}</small></td>
                        <td data-label="Rombel">{className(s.classroomId)}</td>
                        <td data-label="Sakit">{h?.sick ?? 0}</td>
                        <td data-label="Izin">{h?.permitted ?? 0}</td>
                        <td data-label="Alpha">{h?.absent ?? 0}</td>
                        <td data-label="Ekstrakurikuler">{h?.extracurricular?.trim() || <span className="muted">—</span>}</td>
                        <td data-label="Kokurikuler">
                          <span className={`badge ${h?.cocurricular?.trim() ? "green" : "neutral"}`}>
                            {h?.cocurricular?.trim() ? "Terisi" : "Kosong"}
                          </span>
                        </td>
                        <td data-label="Prestasi">{h?.achievement?.trim() || <span className="muted">—</span>}</td>
                        <td data-label="Keputusan">{h?.decision?.trim() || <span className="muted">Belum ditetapkan</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <TablePaginationBar total={summaryPager.total} page={summaryPager.page} pageSize={summaryPager.pageSize} onPageChange={summaryPager.setPage} onPageSizeChange={summaryPager.setPageSize} label="warga belajar" />
            </div>
          </div>
        ) : (
          <div className="empty">
            <div className="empty-icon"><FileCheck2 size={26} strokeWidth={1.5} /></div>
            <h3>Belum ada data rekap kelas</h3>
            <p>Daftar rekap tampil setelah warga belajar tersedia pada rombel ini.</p>
          </div>
        )
      ) : filteredStudents.length ? (
        <div className="table-scroll">
          {tab === "attendance" && (
            <table className="responsive-table">
              <thead>
                <tr>
                  <th>Warga belajar</th>
                  <th>Rombel</th>
                  <th style={{ width: "110px" }}>Sakit (hari)</th>
                  <th style={{ width: "110px" }}>Izin (hari)</th>
                  <th style={{ width: "130px" }}>Tanpa ket. (Alpha)</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {inputPager.paged.map(s => {
                  const locked = isLocked(s.id);
                  const h = data.homeroom.find(item => item.studentId === s.id && item.semester === semester);
                  const d = getDraft(s.id);
                  return (
                    <tr key={s.id}>
                      <td data-label="Warga belajar"><strong>{s.name}</strong><small className="cell-sub">{s.nisn || "NISN kosong"}</small></td>
                      <td data-label="Rombel">{className(s.classroomId)}</td>
                      <td data-label="Sakit">
                        {canEdit && !locked ? (
                          <input className="inline-score-input" type="number" min={0} max={366} value={d.sick} onChange={e => patchDraft(s.id, { sick: Math.max(0, Number(e.target.value) || 0) })} />
                        ) : d.sick}
                      </td>
                      <td data-label="Izin">
                        {canEdit && !locked ? (
                          <input className="inline-score-input" type="number" min={0} max={366} value={d.permitted} onChange={e => patchDraft(s.id, { permitted: Math.max(0, Number(e.target.value) || 0) })} />
                        ) : d.permitted}
                      </td>
                      <td data-label="Alpha">
                        {canEdit && !locked ? (
                          <input className="inline-score-input" type="number" min={0} max={366} value={d.absent} onChange={e => patchDraft(s.id, { absent: Math.max(0, Number(e.target.value) || 0) })} />
                        ) : d.absent}
                      </td>
                      <td data-label="Status">
                        {locked ? <span className="badge neutral"><Lock size={11} />Terkunci</span> : <span className={`badge ${d.note.trim() ? "green" : "amber"}`}>{d.note.trim() ? "Catatan siap" : "Catatan kosong"}</span>}
                      </td>
                      <td data-label="Aksi">
                        {canEdit && !locked && (
                          <button className="icon-button" title="Sunting formulir lengkap" aria-label="Sunting" onClick={() => onEditSingle(h || { studentId: s.id, semester })}>
                            <Pencil size={15} />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {tab === "extracurricular" && (
            <table className="responsive-table">
              <thead>
                <tr>
                  <th>Warga belajar</th>
                  <th>Ekstrakurikuler (nama, predikat &amp; keterangan)</th>
                  <th>Prestasi</th>
                </tr>
              </thead>
              <tbody>
                {inputPager.paged.map(s => {
                  const locked = isLocked(s.id);
                  const d = getDraft(s.id);
                  return (
                    <tr key={s.id}>
                      <td data-label="Warga belajar"><strong>{s.name}</strong><small className="cell-sub">{className(s.classroomId)}</small></td>
                      <td data-label="Ekstrakurikuler" className="description-cell">
                        {canEdit && !locked ? (
                          <textarea className="inline-desc-input" rows={2} placeholder="Contoh: Pramuka (Baik) — aktif mengikuti kegiatan latihan rutin" value={d.extracurricular} onChange={e => patchDraft(s.id, { extracurricular: e.target.value })} />
                        ) : (d.extracurricular || <span className="muted">—</span>)}
                      </td>
                      <td data-label="Prestasi" className="description-cell">
                        {canEdit && !locked ? (
                          <textarea className="inline-desc-input" rows={2} placeholder="Contoh: Juara 2 Lomba Keterampilan Kesetaraan" value={d.achievement} onChange={e => patchDraft(s.id, { achievement: e.target.value })} />
                        ) : (d.achievement || <span className="muted">—</span>)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {tab === "cocurricular" && (
            <>
            {canEdit && (
              <div className="cocurricular-template-bar">
                <div className="cocurricular-template-head">
                  <strong>Template Pengisian Kokurikuler · Sesuai Bagian B. Kokurikuler pada Cetak Rapor</strong>
                  <small className="muted">Isi tema kegiatan kokurikuler semester {semester}, pilih capaian awal 8 DPL, lalu terapkan ke kelas dan sesuaikan per warga belajar.</small>
                </div>
                <div className="cocurricular-template-controls">
                  <input
                    aria-label="Tema kegiatan kokurikuler"
                    value={cocurricularTheme}
                    onChange={e => setCocurricularTheme(e.target.value)}
                    placeholder="Tema/Kegiatan Kokurikuler (cth: Projek Kemandirian & Kewirausahaan Kesetaraan)"
                  />
                  <select
                    aria-label="Capaian awal 8 DPL"
                    value={cocurricularDefaultLevel}
                    onChange={e => setCocurricularDefaultLevel(e.target.value as typeof cocurricularDefaultLevel)}
                    style={{ maxWidth: 220 }}
                  >
                    <option value="">Jangan ubah rubrik 8 DPL</option>
                    <option value="Dengan bimbingan">Default 8 DPL: Bimbingan</option>
                    <option value="Mandiri">Default 8 DPL: Mandiri</option>
                    <option value="Konsisten">Default 8 DPL: Konsisten</option>
                  </select>
                  <button type="button" className="button secondary" disabled={busy || (!cocurricularTheme.trim() && !cocurricularDefaultLevel)} onClick={applyCocurricularTemplate}>
                    <Sparkles size={14} />Terapkan ke Kelas
                  </button>
                </div>
              </div>
            )}
            <table className="responsive-table">
              <thead>
                <tr>
                  <th>Warga belajar</th>
                  <th>Rubrik 8 Dimensi Profil Lulusan (DPL)</th>
                  <th>Narasi Kokurikuler (Tampil di B. Kokurikuler Rapor)</th>
                </tr>
              </thead>
              <tbody>
                {inputPager.paged.map(s => {
                  const locked = isLocked(s.id);
                  const d = getDraft(s.id);
                  return (
                    <tr key={s.id}>
                      <td data-label="Warga belajar">
                        <strong>{s.name}</strong>
                        <small className="cell-sub">{Object.keys(d.rubric).length}/8 dimensi · {d.cocurricular.trim() ? "Siap cetak rapor" : "Belum diisi"}</small>
                      </td>
                      <td data-label="Rubrik 8 DPL">
                        <div className="dpl-mini-grid">
                          {dimensions.map(dim => (
                            <label key={dim} className="dpl-mini-item">
                              <span>{dim.split(" ")[0]}</span>
                              <select
                                disabled={!canEdit || locked}
                                value={d.rubric[dim] || ""}
                                onChange={e => patchRubric(s.id, dim, e.target.value)}
                                title={dim}
                              >
                                <option value="">—</option>
                                <option value="Dengan bimbingan">Bimbingan</option>
                                <option value="Mandiri">Mandiri</option>
                                <option value="Konsisten">Konsisten</option>
                              </select>
                            </label>
                          ))}
                        </div>
                      </td>
                      <td data-label="Kokurikuler" className="description-cell">
                        {canEdit && !locked ? (
                          <textarea className="inline-desc-input" rows={3} placeholder="Narasi kegiatan kokurikuler & ketercapaian 8 Dimensi Profil Lulusan yang akan tercetak di bagian B. Kokurikuler rapor…" value={d.cocurricular} onChange={e => patchDraft(s.id, { cocurricular: e.target.value })} />
                        ) : (d.cocurricular || <span className="muted">Belum ada kegiatan yang dilaporkan.</span>)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </>
          )}

          {tab === "notes" && (
            <table className="responsive-table">
              <thead>
                <tr>
                  <th>Warga belajar</th>
                  <th>Catatan wali kelas (wajib untuk pengajuan rapor)</th>
                  <th style={{ width: "220px" }}>Keputusan kenaikan / kelulusan</th>
                </tr>
              </thead>
              <tbody>
                {inputPager.paged.map(s => {
                  const locked = isLocked(s.id);
                  const d = getDraft(s.id);
                  const decisionChoices = decisionOptions(semester, activeClasses.find(c => c.id === (classroomId || s.classroomId))?.level);
                  const isCustomDecision = d.decision && !decisionChoices.includes(d.decision) && !DEFAULT_DECISIONS.includes(d.decision);
                  return (
                    <tr key={s.id}>
                      <td data-label="Warga belajar">
                        <strong>{s.name}</strong>
                        <small className="cell-sub">{className(s.classroomId)}</small>
                      </td>
                      <td data-label="Catatan wali kelas" className="description-cell">
                        {canEdit && !locked ? (
                          <textarea className="inline-desc-input" rows={2} placeholder="Tuliskan apresiasi perkembangan belajar dan saran pembinaan…" value={d.note} onChange={e => patchDraft(s.id, { note: e.target.value })} />
                        ) : (d.note || <span className="muted">Belum diisi</span>)}
                      </td>
                      <td data-label="Keputusan">
                        {canEdit && !locked ? (
                          <div className="stack" style={{ gap: 6 }}>
                            <select
                              value={isCustomDecision ? "__custom__" : d.decision}
                              onChange={e => {
                                if (e.target.value !== "__custom__") patchDraft(s.id, { decision: e.target.value });
                              }}
                            >
                              <option value="">Belum ditetapkan</option>
                              {decisionChoices.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                              {isCustomDecision && <option value="__custom__">{d.decision}</option>}
                            </select>
                            <input
                              placeholder="Atau ketik keterangan khusus…"
                              value={d.decision}
                              onChange={e => patchDraft(s.id, { decision: e.target.value })}
                            />
                          </div>
                        ) : (d.decision || <span className="muted">—</span>)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          <TablePaginationBar total={inputPager.total} page={inputPager.page} pageSize={inputPager.pageSize} onPageChange={inputPager.setPage} onPageSizeChange={inputPager.setPageSize} label="warga belajar" />
        </div>
      ) : (
        <div className="empty">
          <div className="empty-icon"><FileCheck2 size={26} strokeWidth={1.5} /></div>
          <h3>Belum ada data wali kelas</h3>
          <p>Daftar warga belajar tampil setelah data akademik tersedia dan penugasan wali kelas ditetapkan.</p>
        </div>
      )}

      {canEdit && filteredStudents.length > 0 && tab !== "summary" && (
        <div className="bulk-save-bar">
          <span className="muted">
            {changedRecords.length
              ? `${changedRecords.length} perubahan kelengkapan wali kelas belum disimpan.`
              : "Semua data kelengkapan wali kelas sudah tersimpan."}
          </span>
          <button type="button" className="button primary" disabled={busy || !changedRecords.length} onClick={() => void saveAll()}>
            <Check size={15} />Simpan {changedRecords.length} perubahan
          </button>
        </div>
      )}
    </section>
  );
}
