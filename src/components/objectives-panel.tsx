"use client";
import { useMemo, useState } from "react";
import { ArrowRight, BookMarked, Check, LoaderCircle, Lock, Pencil, Plus, Search, Sparkles, Trash2, Wand2, X } from "lucide-react";
import type { Boot, Classroom, GeneratedTpDraft, Objective, Subject } from "@/lib/types";
import { confirmAction } from "./alpine-dialog";
import { TablePaginationBar, useTablePagination } from "./table-pagination";

interface QuickTpRow {
  code: string;
  description: string;
  criterion: string;
  experience: "Memahami" | "Mengaplikasi" | "Merefleksi";
  learningOutcome?: string;
  reference?: string;
  curriculumVersionId?: string;
}

const PHASES: { value: "A" | "B" | "C" | "D" | "E" | "F"; label: string; program: "A" | "B" | "C" }[] = [
  { value: "A", label: "Fase A · Paket A (Setara Kls 1–2)", program: "A" },
  { value: "B", label: "Fase B · Paket A (Setara Kls 3–4)", program: "A" },
  { value: "C", label: "Fase C · Paket A (Setara Kls 5–6)", program: "A" },
  { value: "D", label: "Fase D · Paket B (Setara Kls 7–9)", program: "B" },
  { value: "E", label: "Fase E · Paket C (Setara Kls 10)", program: "C" },
  { value: "F", label: "Fase F · Paket C (Setara Kls 11–12)", program: "C" }
];

function defaultPhaseForProgram(program?: "A" | "B" | "C"): "A" | "B" | "C" | "D" | "E" | "F" {
  if (program === "A") return "C";
  if (program === "B") return "D";
  return "E";
}

function phaseFromClassroom(classroom?: Classroom, fallbackProgram?: "A" | "B" | "C"): "A" | "B" | "C" | "D" | "E" | "F" {
  const raw = (classroom?.phase || "").trim().toUpperCase();
  if (raw === "A" || raw === "B" || raw === "C" || raw === "D" || raw === "E" || raw === "F") return raw;
  return defaultPhaseForProgram(classroom?.program || fallbackProgram);
}

export function ObjectivesPanel({
  data,
  activeClasses,
  activeSubjects,
  classroomId,
  subjectId,
  busy,
  setClassroom,
  setSubject,
  onAddSingle,
  onEdit,
  onNavigate,
  onAct
}: {
  data: Boot;
  activeClasses: Classroom[];
  activeSubjects: Subject[];
  classroomId: string;
  subjectId: string;
  busy: boolean;
  setClassroom: (id: string) => void;
  setSubject: (id: string) => void;
  onAddSingle: () => void;
  onEdit: (objective: Objective) => void;
  onNavigate: (view: "grades") => void;
  onAct: (payload: Record<string, unknown>, message?: string) => Promise<boolean>;
}) {
  const canEdit = ["admin", "tutor"].includes(data.user.role);
  const canAiTp = canEdit && Boolean(data.aiPolicy?.enabled && data.aiPolicy?.generateTp);
  const [search, setSearch] = useState("");
  const [programFilter, setProgramFilter] = useState<"" | "A" | "B" | "C">("");
  const [expFilter, setExpFilter] = useState<"" | "Memahami" | "Mengaplikasi" | "Merefleksi">("");
  const [quickOpen, setQuickOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState("");
  const [aiPhase, setAiPhase] = useState<"A" | "B" | "C" | "D" | "E" | "F">("E");
  const [aiTopic, setAiTopic] = useState("");
  const [aiCount, setAiCount] = useState(4);
  const [aiFocus, setAiFocus] = useState<"Semua" | "Memahami" | "Mengaplikasi" | "Merefleksi">("Semua");
  const [aiVersionId, setAiVersionId] = useState("");
  const [aiProviderUsed, setAiProviderUsed] = useState("");
  const [rows, setRows] = useState<QuickTpRow[]>([]);

  const isTutorRole = data.user.role === "tutor";
  const taughtClasses = useMemo(() => {
    if (!isTutorRole) return activeClasses;
    return activeClasses.filter(c =>
      data.assignments.some(a => a.userId === data.user.id && a.classroomId === c.id) ||
      activeSubjects.some(s => s.teacherId === data.user.id && s.program === c.program)
    );
  }, [activeClasses, activeSubjects, data.assignments, data.user.id, isTutorRole]);

  const selectedClass = taughtClasses.find(c => c.id === classroomId);
  const subjectMap = useMemo(() => new Map(activeSubjects.map(s => [s.id, s])), [activeSubjects]);
  const programs = useMemo(
    () => Array.from(new Set(taughtClasses.map(c => c.program))).sort(),
    [taughtClasses]
  );
  const scopedSubjects = useMemo(
    () => activeSubjects.filter(s => {
      if (programFilter && s.program !== programFilter) return false;
      if (selectedClass) {
        if (s.program !== selectedClass.program) return false;
        if (isTutorRole) {
          const explicit = data.assignments.some(a => a.userId === data.user.id && a.classroomId === selectedClass.id && a.subjectId === s.id);
          if (!explicit && s.teacherId !== data.user.id) return false;
        }
      } else if (isTutorRole) {
        const hasAny = taughtClasses.some(c =>
          c.program === s.program && (
            s.teacherId === data.user.id ||
            data.assignments.some(a => a.userId === data.user.id && a.classroomId === c.id && a.subjectId === s.id)
          )
        );
        if (!hasAny) return false;
      }
      return true;
    }),
    [activeSubjects, data.assignments, data.user.id, isTutorRole, programFilter, selectedClass, taughtClasses]
  );
  const scopedSubjectIds = useMemo(() => new Set(scopedSubjects.map(s => s.id)), [scopedSubjects]);

  const allScopedObjectives = useMemo(
    () => data.objectives.filter(o => {
      if (!scopedSubjectIds.has(o.subjectId)) return false;
      if (subjectId && o.subjectId !== subjectId) return false;
      return true;
    }),
    [data.objectives, scopedSubjectIds, subjectId]
  );

  const visibleObjectives = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allScopedObjectives.filter(o => {
      if (expFilter && o.experience !== expFilter) return false;
      if (!q) return true;
      const subj = subjectMap.get(o.subjectId);
      return (
        o.code.toLowerCase().includes(q) ||
        o.description.toLowerCase().includes(q) ||
        (o.criterion || "").toLowerCase().includes(q) ||
        (o.learningOutcome || "").toLowerCase().includes(q) ||
        (subj?.name || "").toLowerCase().includes(q)
      );
    });
  }, [allScopedObjectives, expFilter, search, subjectMap]);

  const pager = useTablePagination(visibleObjectives, 10);
  const selectedSubject = activeSubjects.find(s => s.id === subjectId);

  const usedObjectiveIds = useMemo(() => new Set<string>([
    ...data.assessments.map(a => a.objectiveId).filter(Boolean),
    ...data.grades.flatMap(g => [...(g.achievedObjectiveIds || []), ...(g.improvementObjectiveIds || [])])
  ]), [data.assessments, data.grades]);

  const expSummary = useMemo(() => {
    let memahami = 0;
    let mengaplikasi = 0;
    let merefleksi = 0;
    for (const o of allScopedObjectives) {
      if (o.experience === "Memahami") memahami++;
      else if (o.experience === "Mengaplikasi") mengaplikasi++;
      else if (o.experience === "Merefleksi") merefleksi++;
    }
    const subjectsCovered = new Set(allScopedObjectives.map(o => o.subjectId)).size;
    return { memahami, mengaplikasi, merefleksi, subjectsCovered };
  }, [allScopedObjectives]);

  function openQuickAdd() {
    const targetSubjectId = subjectId || scopedSubjects[0]?.id || activeSubjects[0]?.id || "";
    if (!targetSubjectId) return;
    if (!subjectId) setSubject(targetSubjectId);
    const existingCount = data.objectives.filter(o => o.subjectId === targetSubjectId).length;
    setRows([
      { code: `TP-${existingCount + 1}`, description: "", criterion: "", experience: "Memahami" },
      { code: `TP-${existingCount + 2}`, description: "", criterion: "", experience: "Mengaplikasi" },
      { code: `TP-${existingCount + 3}`, description: "", criterion: "", experience: "Merefleksi" }
    ]);
    setAiProviderUsed("");
    setAiOpen(false);
    setQuickOpen(true);
  }

  function openAiGenerator() {
    const targetSubject = selectedSubject || scopedSubjects[0] || activeSubjects[0];
    if (!targetSubject) return;
    if (!subjectId) setSubject(targetSubject.id);
    setAiPhase(phaseFromClassroom(selectedClass, targetSubject.program));
    setAiVersionId("");
    setAiError("");
    setAiProviderUsed("");
    setQuickOpen(false);
    setAiOpen(true);
  }

  async function runAiGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (!subjectId) return;
    setAiBusy(true);
    setAiError("");
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate-tp",
          subjectId,
          phase: aiPhase,
          topic: aiTopic,
          count: aiCount,
          focusExperience: aiFocus,
          curriculumVersionId: aiVersionId
        })
      });
      const result = await res.json() as { error?: string; provider?: string; drafts?: GeneratedTpDraft[] };
      if (!res.ok) throw new Error(result.error || "Gagal men-generate TP dengan AI.");
      const drafts = result.drafts || [];
      setRows(drafts.map(d => ({
        code: d.code,
        description: d.description,
        criterion: d.criterion,
        experience: d.experience,
        learningOutcome: d.learningOutcome,
        reference: d.reference,
        curriculumVersionId: aiVersionId || undefined
      })));
      setAiProviderUsed(result.provider || "local");
      setAiOpen(false);
      setQuickOpen(true);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Gagal men-generate TP.");
    } finally {
      setAiBusy(false);
    }
  }

  function addQuickRow() {
    if (rows.length >= 10) return;
    const existingCount = data.objectives.filter(o => o.subjectId === subjectId).length;
    setRows(prev => [
      ...prev,
      { code: `TP-${existingCount + prev.length + 1}`, description: "", criterion: "", experience: "Memahami" }
    ]);
  }

  async function submitQuickRows(e: React.FormEvent) {
    e.preventDefault();
    if (!subjectId) return;
    const valid = rows
      .filter(r => r.code.trim() && r.description.trim())
      .map(r => ({
        subjectId,
        code: r.code.trim(),
        description: r.description.trim(),
        criterion: r.criterion.trim(),
        experience: r.experience,
        ...(r.learningOutcome ? { learningOutcome: r.learningOutcome } : {}),
        ...(r.reference ? { reference: r.reference } : {}),
        ...(r.curriculumVersionId ? { curriculumVersionId: r.curriculumVersionId } : {})
      }));
    if (!valid.length) return;
    if (await onAct({ action: "batch-objectives", records: valid }, `${valid.length} tujuan pembelajaran berhasil disimpan.`)) {
      setQuickOpen(false);
      setAiOpen(false);
      setRows([]);
      setAiProviderUsed("");
    }
  }

  return (
    <div className="stack">
      <div className="info-banner" style={{ marginBottom: 0 }}>
        <Sparkles size={20} />
        <div>
          <strong>Langkah 1 Alur e-Rapor: Kelola Tujuan Pembelajaran (TP).</strong>
          <p>
            Susun TP secara manual atau gunakan <strong>Generate TP AI</strong> sesuai Fase (A–F). Tulis TP diawali huruf kecil tanpa kata &ldquo;Peserta didik dapat&rdquo; agar deskripsi rapor tersusun otomatis.
          </p>
        </div>
      </div>

      <section className="metrics" style={{ marginBottom: 0 }}>
        <article className="metric card">
          <div className="metric-top"><span>Total TP</span><span className="metric-icon blue"><BookMarked size={18} /></span></div>
          <strong>{allScopedObjectives.length}</strong>
          <small>{expSummary.subjectsCovered} dari {scopedSubjects.length} mapel memiliki TP</small>
        </article>
        <article className="metric card">
          <div className="metric-top"><span>Memahami</span><span className="badge blue">Fondasi</span></div>
          <strong>{expSummary.memahami}</strong>
          <small>Pengalaman belajar memahami</small>
        </article>
        <article className="metric card">
          <div className="metric-top"><span>Mengaplikasi</span><span className="badge green">Praktik</span></div>
          <strong>{expSummary.mengaplikasi}</strong>
          <small>Pengalaman belajar mengaplikasi</small>
        </article>
        <article className="metric card">
          <div className="metric-top"><span>Merefleksi</span><span className="badge purple">Refleksi</span></div>
          <strong>{expSummary.merefleksi}</strong>
          <small>Pengalaman belajar merefleksi</small>
        </article>
      </section>

      <section className="card">
        <div className="card-heading">
          <div>
            <h2>Daftar Tujuan Pembelajaran <span className="count-pill">{visibleObjectives.length}</span></h2>
            <p>Dasar penyusunan deskripsi capaian kompetensi rapor dan perencanaan asesmen</p>
          </div>
          <div className="button-group">
            {canAiTp && activeSubjects.length > 0 && (
              <button type="button" className="button primary" disabled={busy || aiBusy} onClick={openAiGenerator}>
                <Wand2 size={15} />Generate TP AI
              </button>
            )}
            {canEdit && activeSubjects.length > 0 && (
              <>
                <button type="button" className="button secondary" disabled={busy} onClick={openQuickAdd}>
                  <Plus size={15} />Tambah cepat
                </button>
                <button type="button" className="button secondary" disabled={busy} onClick={onAddSingle}>
                  Tambah lengkap
                </button>
              </>
            )}
            <button type="button" className="button secondary" onClick={() => onNavigate("grades")}>
              Nilai <ArrowRight size={15} />
            </button>
          </div>
        </div>

        <div className="filters">
          <div className="search-field">
            <Search size={16} />
            <input
              aria-label="Cari tujuan pembelajaran"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Cari kode, deskripsi TP, kriteria, atau mapel…"
            />
          </div>
          <div className="filter-right">
            <select
              aria-label="Filter kelas yang diampu"
              value={classroomId}
              onChange={e => {
                const nextClassId = e.target.value;
                setClassroom(nextClassId);
                const nextCls = taughtClasses.find(c => c.id === nextClassId);
                if (nextCls) {
                  setProgramFilter("");
                  setAiPhase(phaseFromClassroom(nextCls));
                  if (selectedSubject && selectedSubject.program !== nextCls.program) {
                    setSubject("");
                    setAiOpen(false);
                    setQuickOpen(false);
                  }
                }
              }}
            >
              <option value="">{isTutorRole ? `Semua kelas diampu (${taughtClasses.length})` : `Semua kelas (${taughtClasses.length})`}</option>
              {taughtClasses.map(c => (
                <option key={c.id} value={c.id}>
                  {c.name} · Paket {c.program}{c.phase ? ` (Fase ${c.phase})` : ""}
                </option>
              ))}
            </select>
            {programs.length > 1 && !classroomId && (
              <select
                aria-label="Filter paket"
                value={programFilter}
                onChange={e => {
                  const nextProg = e.target.value as "" | "A" | "B" | "C";
                  setProgramFilter(nextProg);
                  if (nextProg && selectedSubject && selectedSubject.program !== nextProg) {
                    setSubject("");
                    setAiOpen(false);
                    setQuickOpen(false);
                  }
                }}
              >
                <option value="">Semua paket</option>
                {programs.map(p => <option key={p} value={p}>Paket {p}</option>)}
              </select>
            )}
            <select
              aria-label="Filter mata pelajaran"
              value={subjectId}
              onChange={e => {
                const nextId = e.target.value;
                setSubject(nextId);
                const nextSubj = activeSubjects.find(s => s.id === nextId);
                if (nextSubj) {
                  setAiPhase(phaseFromClassroom(selectedClass, nextSubj.program));
                } else {
                  setAiOpen(false);
                }
                setQuickOpen(false);
              }}
            >
              <option value="">Semua mapel ({scopedSubjects.length})</option>
              {scopedSubjects.map(s => (
                <option key={s.id} value={s.id}>
                  {s.name} · Paket {s.program} ({data.objectives.filter(o => o.subjectId === s.id).length} TP)
                </option>
              ))}
            </select>
            <select
              aria-label="Filter pengalaman belajar"
              value={expFilter}
              onChange={e => setExpFilter(e.target.value as typeof expFilter)}
            >
              <option value="">Semua pengalaman</option>
              <option value="Memahami">Memahami</option>
              <option value="Mengaplikasi">Mengaplikasi</option>
              <option value="Merefleksi">Merefleksi</option>
            </select>
          </div>
        </div>

        {(selectedClass || selectedSubject) && (
          <div className="grade-context-bar" style={{ margin: "0 18px 14px" }}>
            <div className="grade-context-meta">
              {selectedClass && (
                <>
                  <strong>{selectedClass.name}</strong>
                  <span className="badge green">Fase {selectedClass.phase || phaseFromClassroom(selectedClass)}</span>
                </>
              )}
              {selectedSubject && (
                <>
                  <strong>{selectedSubject.reportName || selectedSubject.name}</strong>
                  <span className="badge blue">Paket {selectedSubject.program}</span>
                  <span>{selectedSubject.group} · {selectedSubject.skk} SKK</span>
                </>
              )}
            </div>
            <div className="button-group">
              <button type="button" className="text-button" onClick={() => onNavigate("grades")}>Input Nilai {selectedClass ? "Kelas Ini" : "Mapel Ini"} <ArrowRight size={13} /></button>
            </div>
          </div>
        )}

        {aiOpen && subjectId && selectedSubject && (
          <form className="quick-tp-panel ai-panel" onSubmit={runAiGenerate}>
            <div className="card-heading" style={{ padding: "0 0 12px" }}>
              <div>
                <h3 style={{ margin: 0, fontSize: "15px", display: "flex", alignItems: "center", gap: 6 }}>
                  <Wand2 size={16} />Generator TP berbasis AI · {selectedSubject.name}
                </h3>
                <p style={{ margin: "2px 0 0", fontSize: "12.5px", color: "var(--muted)" }}>
                  Menyesuaikan Fase A–F, kelompok {selectedSubject.group}, dan pendekatan Pembelajaran Mendalam. Hasil draf dapat ditinjau sebelum disimpan.
                </p>
              </div>
              <button type="button" className="button tiny secondary" onClick={() => setAiOpen(false)}>
                <X size={13} />Tutup
              </button>
            </div>
            <div className="form-grid">
              <label>
                Fase Kurikulum
                <select value={aiPhase} onChange={e => setAiPhase(e.target.value as "A" | "B" | "C" | "D" | "E" | "F")}>
                  {PHASES.map(p => (
                    <option key={p.value} value={p.value}>{p.label}</option>
                  ))}
                </select>
              </label>
              <label>
                Jumlah TP (1–10)
                <input type="number" min={1} max={10} value={aiCount} onChange={e => setAiCount(Math.min(10, Math.max(1, Number(e.target.value) || 4)))} />
              </label>
              <label>
                Fokus Pengalaman Belajar
                <select value={aiFocus} onChange={e => setAiFocus(e.target.value as typeof aiFocus)}>
                  <option value="Semua">Seimbang (Memahami, Mengaplikasi, Merefleksi)</option>
                  <option value="Memahami">Memahami</option>
                  <option value="Mengaplikasi">Mengaplikasi</option>
                  <option value="Merefleksi">Merefleksi</option>
                </select>
              </label>
              <label>
                Referensi versi kurikulum (opsional)
                <select value={aiVersionId} onChange={e => setAiVersionId(e.target.value)}>
                  <option value="">Otomatis (Permendikdasmen 13/2025)</option>
                  {data.curriculumVersions.filter(v => v.program === selectedSubject.program).map(v => (
                    <option key={v.id} value={v.id}>{v.title} · {v.edition}</option>
                  ))}
                </select>
              </label>
              <label className="full-width">
                Topik / Elemen / Fokus CP (opsional, pisahkan dengan koma)
                <input
                  value={aiTopic}
                  onChange={e => setAiTopic(e.target.value)}
                  placeholder="Contoh: teks eksposisi, teks argumentasi, presentasi gagasan kritis"
                />
              </label>
            </div>
            {aiError && <div className="field-note" style={{ marginTop: 10, color: "#b91c1c" }}>{aiError}</div>}
            <div className="bulk-save-bar" style={{ marginTop: 12, padding: "12px 0 0" }}>
              <span className="muted">Draf yang dihasilkan tidak otomatis tersimpan sebelum Anda meninjau &amp; menyimpannya.</span>
              <button type="submit" className="button primary" disabled={aiBusy || busy}>
                {aiBusy ? <LoaderCircle size={15} className="spin" /> : <Sparkles size={15} />}
                {aiBusy ? "Menyusun TP…" : "Generate draf TP"}
              </button>
            </div>
          </form>
        )}

        {quickOpen && subjectId && (
          <form className="quick-tp-panel" onSubmit={submitQuickRows}>
            <div className="card-heading" style={{ padding: "0 0 12px" }}>
              <div>
                <h3 style={{ margin: 0, fontSize: "15px" }}>
                  {aiProviderUsed ? `Pratinjau draf TP AI (${aiProviderUsed === "local" ? "Mesin Cerdas Lokal" : aiProviderUsed.toUpperCase()})` : "Tambah TP cepat"} · {selectedSubject?.name}
                </h3>
                <p style={{ margin: "2px 0 0", fontSize: "12.5px", color: "var(--muted)" }}>
                  Tinjau dan sunting draf TP di bawah ini sebelum menyimpan. Baris kosong akan diabaikan.
                </p>
              </div>
              <div className="button-group">
                {aiProviderUsed && canAiTp && (
                  <button type="button" className="button tiny secondary" onClick={() => { setQuickOpen(false); setAiOpen(true); }}>
                    <Wand2 size={13} />Ubah Parameter AI
                  </button>
                )}
                {rows.length < 10 && (
                  <button type="button" className="button tiny secondary" onClick={addQuickRow}>
                    <Plus size={13} />Tambah baris ({rows.length}/10)
                  </button>
                )}
                <button type="button" className="button tiny secondary" onClick={() => setQuickOpen(false)}>
                  <X size={13} />Tutup
                </button>
              </div>
            </div>
            <div className="table-scroll">
              <table className="responsive-table">
                <thead>
                  <tr>
                    <th style={{ width: "100px" }}>Kode TP</th>
                    <th>Tujuan Pembelajaran (diawali huruf kecil, tanpa &ldquo;Peserta didik dapat&rdquo;)</th>
                    <th style={{ width: "145px" }}>Pengalaman</th>
                    <th>Kriteria ketercapaian</th>
                    <th style={{ width: "44px" }} />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, idx) => (
                    <tr key={idx}>
                      <td data-label="Kode TP">
                        <input
                          value={row.code}
                          onChange={e => setRows(prev => prev.map((r, i) => i === idx ? { ...r, code: e.target.value } : r))}
                          placeholder="TP-1"
                        />
                      </td>
                      <td data-label="Tujuan Pembelajaran">
                        <input
                          value={row.description}
                          onChange={e => setRows(prev => prev.map((r, i) => i === idx ? { ...r, description: e.target.value } : r))}
                          placeholder="contoh: menganalisis struktur dan kebahasaan teks eksposisi"
                        />
                      </td>
                      <td data-label="Pengalaman">
                        <select
                          value={row.experience}
                          onChange={e => setRows(prev => prev.map((r, i) => i === idx ? { ...r, experience: e.target.value as QuickTpRow["experience"] } : r))}
                        >
                          <option value="Memahami">Memahami</option>
                          <option value="Mengaplikasi">Mengaplikasi</option>
                          <option value="Merefleksi">Merefleksi</option>
                        </select>
                      </td>
                      <td data-label="Kriteria">
                        <input
                          value={row.criterion}
                          onChange={e => setRows(prev => prev.map((r, i) => i === idx ? { ...r, criterion: e.target.value } : r))}
                          placeholder="Indikator ketercapaian"
                        />
                      </td>
                      <td data-label="Hapus">
                        {rows.length > 1 && (
                          <button
                            type="button"
                            className="icon-button danger-icon"
                            aria-label="Hapus baris"
                            onClick={() => setRows(prev => prev.filter((_, i) => i !== idx))}
                          >
                            <X size={15} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="bulk-save-bar" style={{ marginTop: 12, padding: "12px 0 0" }}>
              <span className="muted">{rows.filter(r => r.code.trim() && r.description.trim()).length} TP siap disimpan</span>
              <div className="button-group">
                <button type="button" className="button secondary" disabled={busy} onClick={() => setQuickOpen(false)}>Batal</button>
                <button type="submit" className="button primary" disabled={busy || !rows.some(r => r.code.trim() && r.description.trim())}>
                  <Check size={15} />Simpan ke daftar TP
                </button>
              </div>
            </div>
          </form>
        )}

        {visibleObjectives.length > 0 ? (
          <>
            <div className="table-scroll">
              <table className="responsive-table ta-table">
                <thead>
                  <tr>
                    <th style={{ width: 52 }}>NO</th>
                    <th style={{ width: 170 }}>Kode &amp; Mapel</th>
                    <th>Tujuan Pembelajaran &amp; Kriteria</th>
                    <th style={{ width: 125 }}>Pengalaman</th>
                    <th style={{ width: 105 }}>Status</th>
                    {canEdit && <th style={{ width: 92 }}>Aksi</th>}
                  </tr>
                </thead>
                <tbody>
                  {pager.paged.map((o, idx) => {
                    const isUsed = usedObjectiveIds.has(o.id);
                    const subj = subjectMap.get(o.subjectId);
                    return (
                      <tr key={o.id}>
                        <td data-label="No" className="ta-no-cell">{pager.startIdx + idx + 1}</td>
                        <td data-label="Kode & Mapel">
                          <code>{o.code}</code>
                          <strong style={{ display: "block", marginTop: 3 }}>{subj?.reportName || subj?.name || "—"}</strong>
                          {subj && <small className="cell-sub">Paket {subj.program} · {subj.group}</small>}
                        </td>
                        <td data-label="Tujuan Pembelajaran" className="description-cell">
                          <div style={{ fontWeight: 550, color: "var(--text)" }}>{o.description}</div>
                          {o.criterion && (
                            <small className="cell-sub"><strong>Kriteria:</strong> {o.criterion}</small>
                          )}
                          {o.learningOutcome && (
                            <small className="cell-sub"><strong>CP:</strong> {o.learningOutcome}</small>
                          )}
                          {o.reference && (
                            <small className="cell-sub"><strong>Referensi:</strong> {o.reference}</small>
                          )}
                        </td>
                        <td data-label="Pengalaman">
                          <span className={`badge ${o.experience === "Memahami" ? "blue" : o.experience === "Mengaplikasi" ? "green" : "purple"}`}>
                            {o.experience}
                          </span>
                        </td>
                        <td data-label="Status">
                          {isUsed ? (
                            <span className="badge green">Dipakai</span>
                          ) : (
                            <span className="badge neutral">Siap pakai</span>
                          )}
                        </td>
                        {canEdit && (
                          <td data-label="Aksi">
                            <div className="row-actions">
                              <button type="button" className="icon-button" title="Sunting TP" aria-label={`Sunting ${o.code}`} onClick={() => onEdit(o)}>
                                <Pencil size={15} />
                              </button>
                              {isUsed ? (
                                <button
                                  type="button"
                                  className="icon-button"
                                  disabled
                                  title="TP sedang dipakai pada asesmen atau nilai sehingga tidak dapat dihapus"
                                  aria-label="TP sedang dipakai"
                                >
                                  <Lock size={14} />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="icon-button danger-icon"
                                  title="Hapus TP belum dipakai"
                                  aria-label={`Hapus ${o.code}`}
                                  disabled={busy}
                                  onClick={async () => {
                                    if (await confirmAction({
                                      title: `Hapus Tujuan Pembelajaran ${o.code}?`,
                                      description: "Tujuan pembelajaran yang belum digunakan pada asesmen atau penilaian ini akan dihapus permanen.",
                                      detail: o.description.slice(0, 140),
                                      variant: "danger",
                                      icon: "delete",
                                      confirmText: "Hapus TP"
                                    })) {
                                      void onAct({ action: "delete", kind: "objectives", id: o.id }, "Tujuan pembelajaran dihapus.");
                                    }
                                  }}
                                >
                                  <Trash2 size={15} />
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <TablePaginationBar
              total={pager.total}
              page={pager.page}
              pageSize={pager.pageSize}
              onPageChange={pager.setPage}
              onPageSizeChange={pager.setPageSize}
              label="tujuan pembelajaran"
            />
          </>
        ) : (
          <div className="empty">
            <div className="empty-icon"><BookMarked size={26} strokeWidth={1.5} /></div>
            <h3>{allScopedObjectives.length ? "Tidak ada TP yang cocok dengan filter" : "Mulai dari Tujuan Pembelajaran"}</h3>
            <p>
              {allScopedObjectives.length
                ? "Coba ubah kata kunci pencarian atau filter pengalaman belajar di atas."
                : "Tambahkan TP secara manual atau gunakan Generate TP AI sesuai fase agar checklist ketercapaian di menu Penilaian aktif."}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
