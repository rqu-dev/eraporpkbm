"use client";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, BookMarked, Check, LoaderCircle, Pencil, Plus, RotateCcw, Search, SlidersHorizontal, Sparkles, Trash2, Wand2, X } from "lucide-react";
import { canTeach, mappedSubjects, matchesObjectivePhase } from "@/lib/domain";
import type { Boot, Classroom, GeneratedTpDraft, KktpApproach, KktpConfig, KktpIntervalBand, Objective, Subject } from "@/lib/types";
import { confirmAction } from "./alpine-dialog";
import { TablePaginationBar, useTablePagination } from "./table-pagination";

interface QuickTpRow {
  code: string;
  description: string;
  criterion: string;
  experience: "Memahami" | "Mengaplikasi" | "Merefleksi";
  phase?: "A" | "B" | "C" | "D" | "E" | "F";
  kktpType?: KktpApproach;
  kktpMinScore?: string;
  learningOutcome?: string;
  reference?: string;
  curriculumVersionId?: string;
}

const DEFAULT_KKTP_INTERVALS: KktpIntervalBand[] = [
  { min: 0, max: 59, label: "Belum Mencapai", followUp: "Perlu bimbingan dan remedial di seluruh bagian" },
  { min: 60, max: 74, label: "Cukup / Perlu Penguatan", followUp: "Remedial di bagian yang belum tuntas" },
  { min: 75, max: 89, label: "Tuntas / Cakap", followUp: "Sudah mencapai ketuntasan, tidak perlu remedial" },
  { min: 90, max: 100, label: "Sangat Baik / Mahir", followUp: "Sudah mencapai ketuntasan, perlu pengayaan" }
];

const KKTP_APPROACH_LABELS: Record<KktpApproach, string> = {
  deskripsi: "Deskripsi Kriteria (Kualitatif)",
  rubrik: "Rubrik 4 Tingkat",
  interval: "Interval Nilai"
};

const PHASES: { value: "A" | "B" | "C" | "D" | "E" | "F"; label: string; program: "A" | "B" | "C" }[] = [
  { value: "A", label: "Fase A · Paket A (Kls 1–2)", program: "A" },
  { value: "B", label: "Fase B · Paket A (Kls 3–4)", program: "A" },
  { value: "C", label: "Fase C · Paket A (Kls 5–6)", program: "A" },
  { value: "D", label: "Fase D · Paket B (Kls 7–9)", program: "B" },
  { value: "E", label: "Fase E · Paket C", program: "C" },
  { value: "F", label: "Fase F · Paket C (Kls 11–12)", program: "C" }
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
  const canEdit = data.user.role === "admin" || activeSubjects.some(s => canTeach(data.user, s, null, data.assignments));
  const canAiTp = canEdit && Boolean(data.aiPolicy?.enabled && data.aiPolicy?.generateTp);
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<"fase" | "kode" | "mapel" | "pengalaman" | "status">("fase");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [programFilter, setProgramFilter] = useState<"" | "A" | "B" | "C">("");
  const [phaseFilter, setPhaseFilter] = useState<"" | "A" | "B" | "C" | "D" | "E" | "F">("");
  const [levelFilter, setLevelFilter] = useState("");
  const [expFilter, setExpFilter] = useState<"" | "Memahami" | "Mengaplikasi" | "Merefleksi">("");
  const [statusFilter, setStatusFilter] = useState<"" | "used" | "unused">("");
  const [quickOpen, setQuickOpen] = useState(false);
  const [kktpOpen, setKktpOpen] = useState(false);
  const [kktpApproach, setKktpApproach] = useState<KktpApproach>("interval");
  const [kktpPassThreshold, setKktpPassThreshold] = useState(75);
  const [kktpMinRubric, setKktpMinRubric] = useState<"Layak" | "Cakap" | "Mahir">("Cakap");
  const [kktpCriteriaText, setKktpCriteriaText] = useState("");
  const [kktpIntervals, setKktpIntervals] = useState<KktpIntervalBand[]>(DEFAULT_KKTP_INTERVALS);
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

  const isTutorRole = data.user.role === "tutor" || data.user.role === "wali" || (data.user.role === "kepala" && (data.assignments.some(a => a.userId === data.user.id) || activeSubjects.some(s => s.teacherId === data.user.id)));
  const subjectsByClass = useMemo(() => new Map(activeClasses.map(c => [
    c.id, mappedSubjects(activeSubjects, c, data.classMappings[c.id])
      .filter(s => !isTutorRole || canTeach(data.user, s, c, data.assignments))
  ])), [activeClasses, activeSubjects, data.classMappings, data.assignments, data.user, isTutorRole]);
  const taughtClasses = useMemo(() => {
    const base = !isTutorRole
      ? activeClasses
      : activeClasses.filter(c => subjectsByClass.get(c.id)?.length);
    return [...base].sort((a, b) => a.program.localeCompare(b.program) || a.name.localeCompare(b.name, "id", { numeric: true }));
  }, [activeClasses, subjectsByClass, isTutorRole]);

  const programs = useMemo(
    () => Array.from(new Set(taughtClasses.map(c => c.program))).sort(),
    [taughtClasses]
  );

  const filteredClasses = useMemo(
    () => taughtClasses.filter(c => !programFilter || c.program === programFilter),
    [programFilter, taughtClasses]
  );

  const selectedClass = filteredClasses.find(c => c.id === classroomId);
  const subjectMap = useMemo(() => {
    const map = new Map<string, Subject>();
    for (const c of selectedClass ? [selectedClass] : filteredClasses) {
      for (const s of subjectsByClass.get(c.id) || []) if (!map.has(s.id)) map.set(s.id, s);
    }
    return map;
  }, [filteredClasses, selectedClass, subjectsByClass]);
  const scopedSubjects = useMemo(() => [...subjectMap.values()].sort((a, b) =>
    a.program.localeCompare(b.program) || (a.reportName || a.name).localeCompare(b.reportName || b.name, "id")
  ), [subjectMap]);

  const scopedSubjectIds = useMemo(() => new Set(scopedSubjects.map(s => s.id)), [scopedSubjects]);

  const tpCountBySubject = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of data.objectives.filter(o => matchesObjectivePhase(o.phase, selectedClass?.phase))) {
      map.set(o.subjectId, (map.get(o.subjectId) || 0) + 1);
    }
    return map;
  }, [data.objectives, selectedClass]);

  const missingTpSubjects = useMemo(
    () => scopedSubjects.filter(s => (tpCountBySubject.get(s.id) || 0) === 0),
    [scopedSubjects, tpCountBySubject]
  );

  const usedObjectiveIds = useMemo(() => new Set<string>([
    ...data.assessments.map(a => a.objectiveId).filter(Boolean),
    ...data.grades.flatMap(g => [...(g.achievedObjectiveIds || []), ...(g.improvementObjectiveIds || [])])
  ]), [data.assessments, data.grades]);

  const allScopedObjectives = useMemo(
    () => data.objectives.filter(o => {
      if (!scopedSubjectIds.has(o.subjectId)) return false;
      if (!matchesObjectivePhase(o.phase, selectedClass?.phase)) return false;
      if (subjectId && o.subjectId !== subjectId) return false;
      return true;
    }),
    [data.objectives, scopedSubjectIds, subjectId, selectedClass]
  );

  const expSummary = useMemo(() => {
    let memahami = 0;
    let mengaplikasi = 0;
    let merefleksi = 0;
    for (const o of allScopedObjectives) {
      if (o.experience === "Memahami") memahami++;
      else if (o.experience === "Mengaplikasi") mengaplikasi++;
      else if (o.experience === "Merefleksi") merefleksi++;
    }
    const subjectsCovered = scopedSubjects.filter(s => (tpCountBySubject.get(s.id) || 0) > 0).length;
    return { memahami, mengaplikasi, merefleksi, subjectsCovered };
  }, [allScopedObjectives, scopedSubjects, tpCountBySubject]);

  const visibleObjectives = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allScopedObjectives
      .filter(o => {
        if (phaseFilter && (o.phase || phaseFromClassroom(selectedClass, subjectMap.get(o.subjectId)?.program)) !== phaseFilter) return false;
        if (levelFilter && (o.level || "") !== levelFilter) return false;
        if (expFilter && o.experience !== expFilter) return false;
        if (statusFilter === "used" && !usedObjectiveIds.has(o.id)) return false;
        if (statusFilter === "unused" && usedObjectiveIds.has(o.id)) return false;
        if (!q) return true;
        const subj = subjectMap.get(o.subjectId);
        return (
          o.code.toLowerCase().includes(q) ||
          o.description.toLowerCase().includes(q) ||
          (o.criterion || "").toLowerCase().includes(q) ||
          (o.learningOutcome || "").toLowerCase().includes(q) ||
          (subj?.name || "").toLowerCase().includes(q) ||
          (subj?.reportName || "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const pa = a.phase || phaseFromClassroom(selectedClass, subjectMap.get(a.subjectId)?.program) || "Z";
        const pb = b.phase || phaseFromClassroom(selectedClass, subjectMap.get(b.subjectId)?.program) || "Z";
        const sa = subjectMap.get(a.subjectId)?.name || "";
        const sb = subjectMap.get(b.subjectId)?.name || "";
        const ka = sortKey === "fase" ? pa : sortKey === "kode" ? (a.code || "") : sortKey === "mapel" ? sa : sortKey === "pengalaman" ? (a.experience || "") : (usedObjectiveIds.has(a.id) ? "1" : "0");
        const kb = sortKey === "fase" ? pb : sortKey === "kode" ? (b.code || "") : sortKey === "mapel" ? sb : sortKey === "pengalaman" ? (b.experience || "") : (usedObjectiveIds.has(b.id) ? "1" : "0");
        const cmp = ka.localeCompare(kb, "id", { numeric: true }) || pa.localeCompare(pb) || sa.localeCompare(sb, "id") || (a.code || "").localeCompare(b.code || "", "id", { numeric: true });
        return sortDir === "asc" ? cmp : -cmp;
      });
  }, [allScopedObjectives, expFilter, levelFilter, phaseFilter, search, selectedClass, sortDir, sortKey, statusFilter, subjectMap, usedObjectiveIds]);

  const pager = useTablePagination(visibleObjectives, 15);
  const selectedSubject = subjectMap.get(subjectId);
  useEffect(() => {
    if (subjectId && !subjectMap.has(subjectId)) {
      setSubject("");
      setQuickOpen(false);
      setAiOpen(false);
      setKktpOpen(false);
    }
  }, [subjectId, subjectMap, setSubject]);
  const hasActiveFilters = Boolean(programFilter || phaseFilter || levelFilter || classroomId || subjectId || expFilter || statusFilter || search.trim());

  function resetAllFilters() {
    setProgramFilter("");
    setPhaseFilter("");
    setLevelFilter("");
    setClassroom("");
    setSubject("");
    setExpFilter("");
    setStatusFilter("");
    setSearch("");
    setAiOpen(false);
    setQuickOpen(false);
  }

  function openQuickAdd(forSubjectId?: string) {
    const targetSubjectId = forSubjectId || selectedSubject?.id || missingTpSubjects[0]?.id || scopedSubjects[0]?.id || "";
    if (!targetSubjectId) return;
    if (subjectId !== targetSubjectId) setSubject(targetSubjectId);
    const existingCount = tpCountBySubject.get(targetSubjectId) || 0;
    setRows([
      { code: `TP-${existingCount + 1}`, description: "", criterion: "", experience: "Memahami", phase: phaseFromClassroom(selectedClass, subjectMap.get(targetSubjectId)?.program) }
    ]);
    setAiProviderUsed("");
    setAiOpen(false);
    setKktpOpen(false);
    setQuickOpen(true);
  }

  function openAiGenerator(forSubject?: Subject) {
    const targetSubject = forSubject || selectedSubject || missingTpSubjects[0] || scopedSubjects[0];
    if (!targetSubject) return;
    if (subjectId !== targetSubject.id) setSubject(targetSubject.id);
    setAiPhase(phaseFromClassroom(selectedClass, targetSubject.program));
    setAiVersionId("");
    setAiError("");
    setAiProviderUsed("");
    setQuickOpen(false);
    setKktpOpen(false);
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
        phase: aiPhase,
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

  const activeKktp: KktpConfig | undefined = subjectId ? data.kktpConfigs?.[subjectId] : undefined;

  useEffect(() => {
    if (!subjectId) return;
    const saved = data.kktpConfigs?.[subjectId];
    setKktpApproach(saved?.approach || "interval");
    setKktpPassThreshold(saved?.passThreshold ?? 75);
    setKktpMinRubric(saved?.minRubricLevel || "Cakap");
    setKktpCriteriaText(saved?.criteriaText || "");
    setKktpIntervals(saved?.intervals?.length ? saved.intervals : DEFAULT_KKTP_INTERVALS);
  }, [subjectId, data.kktpConfigs]);

  async function saveKktpSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!subjectId || !selectedSubject) return;
    const config: KktpConfig = {
      approach: kktpApproach,
      ...(kktpApproach === "interval" ? { passThreshold: kktpPassThreshold, intervals: kktpIntervals } : {}),
      ...(kktpApproach === "rubrik" ? { minRubricLevel: kktpMinRubric, criteriaText: kktpCriteriaText.trim() } : {}),
      ...(kktpApproach === "deskripsi" ? { criteriaText: kktpCriteriaText.trim() } : {})
    };
    if (await onAct({ action: "save-kktp-config", subjectId, config }, `Pengaturan KKTP ${selectedSubject.reportName || selectedSubject.name} berhasil disimpan.`)) {
      setKktpOpen(false);
    }
  }

  function openKktpPanel() {
    let targetSubjectId = subjectId;
    if (!targetSubjectId && scopedSubjects.length) {
      targetSubjectId = scopedSubjects[0].id;
      setSubject(targetSubjectId);
    }
    if (!targetSubjectId) return;
    setAiOpen(false);
    setQuickOpen(false);
    setKktpOpen(v => !v);
  }

  function addQuickRow() {
    if (rows.length >= 10) return;
    const existingCount = tpCountBySubject.get(subjectId) || 0;
    const phase = phaseFromClassroom(selectedClass, selectedSubject?.program);
    setRows(prev => [
      ...prev,
      {
        code: `TP-${existingCount + prev.length + 1}`,
        description: "",
        criterion: activeKktp?.criteriaText || "",
        experience: "Memahami",
        phase,
        kktpType: activeKktp?.approach || "deskripsi",
        kktpMinScore: activeKktp?.approach === "interval" ? String(activeKktp.passThreshold ?? 75) : ""
      }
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
        ...(r.phase ? { phase: r.phase } : {}),
        ...(r.kktpType ? { kktpType: r.kktpType } : {}),
        ...(r.kktpType === "interval" && r.kktpMinScore && r.kktpMinScore.trim() !== "" ? { kktpMinScore: Number(r.kktpMinScore) } : {}),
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
      <section className="card">
        <div className="card-heading">
          <div>
            <h2>Daftar TP <span className="count-pill">{visibleObjectives.length}</span></h2>
            <p>
              {expSummary.subjectsCovered} dari {scopedSubjects.length} mapel memiliki TP.
            </p>
          </div>
          <div className="button-group">
            {canEdit && scopedSubjects.length > 0 && (
              <button
                type="button"
                className={`button secondary ${kktpOpen ? "is-open" : ""}`}
                disabled={busy}
                onClick={openKktpPanel}
              >
                <SlidersHorizontal size={15} />Pengaturan KKTP
              </button>
            )}
            {canAiTp && scopedSubjects.length > 0 && (
              <button type="button" className="button secondary" disabled={busy || aiBusy} onClick={() => openAiGenerator()}>
                <Wand2 size={15} />Generate TP AI
              </button>
            )}
            {canEdit && scopedSubjects.length > 0 && (
              <button type="button" className="button primary" disabled={busy || aiBusy} onClick={() => openQuickAdd()}>
                <Plus size={15} />Tambah TP
              </button>
            )}
            {isTutorRole && <button type="button" className="text-button" onClick={() => onNavigate("grades")}>
              Input Nilai <ArrowRight size={15} />
            </button>}
          </div>
        </div>

        {/* Ringkasan KKTP Aktif Mapel (hanya saat 1 mapel dipilih) */}
        {selectedSubject && (
          <div className="print-summary-line">
            <span>
              <strong>KKTP {selectedSubject.reportName || selectedSubject.name}:</strong>{" "}
              {activeKktp
                ? activeKktp.approach === "interval"
                  ? `Interval Nilai (batas tuntas ≥ ${activeKktp.passThreshold ?? 75})`
                  : activeKktp.approach === "rubrik"
                    ? `Rubrik 4 Tingkat (minimal tuntas: ${activeKktp.minRubricLevel || "Cakap"})`
                    : `Deskripsi Kriteria Kualitatif${activeKktp.criteriaText ? ` — ${activeKktp.criteriaText.slice(0, 80)}` : ""}`
                : "Belum dikonfigurasi (klik Pengaturan KKTP untuk mengatur pendekatan Deskripsi / Rubrik / Interval)"}
            </span>
          </div>
        )}

        {/* Popup Modal Pengaturan KKTP */}
        {kktpOpen && selectedSubject && (
          <div className="pr-preview-backdrop" role="dialog" aria-modal="true" aria-label="Pengaturan KKTP" onClick={() => setKktpOpen(false)}>
            <div className="pr-preview-modal" style={{ height: "auto", maxHeight: "90vh", maxWidth: 820, overflowY: "auto" }} onClick={e => e.stopPropagation()}>
              <form className="quick-tp-panel" style={{ border: 0, margin: 0, borderRadius: 0 }} onSubmit={saveKktpSettings}>
            <div className="card-heading" style={{ padding: "0 0 12px" }}>
              <div>
                <h3 style={{ margin: 0, fontSize: "15px", display: "flex", alignItems: "center", gap: 6 }}>
                  <SlidersHorizontal size={16} />Pengaturan KKTP · {selectedSubject.reportName || selectedSubject.name}
                </h3>
                <p style={{ margin: "2px 0 0", fontSize: "12.5px", color: "var(--muted)" }}>
                  Paket {selectedSubject.program} · Pilih pendekatan KKTP sesuai Panduan Pembelajaran &amp; Asesmen (Deskripsi Kualitatif, Rubrik, atau Interval Nilai — bukan KKM 75 kaku).
                </p>
              </div>
              <button type="button" className="button tiny secondary" onClick={() => setKktpOpen(false)}>
                <X size={13} />Tutup
              </button>
            </div>

            <div className="cocur-mode-grid" role="radiogroup" aria-label="Pendekatan KKTP" style={{ marginBottom: 14 }}>
              {(["deskripsi", "rubrik", "interval"] as KktpApproach[]).map(mode => (
                <button
                  key={mode}
                  type="button"
                  role="radio"
                  aria-checked={kktpApproach === mode}
                  className={`cocur-mode-card ${kktpApproach === mode ? "active" : ""}`}
                  onClick={() => setKktpApproach(mode)}
                >
                  <strong>{KKTP_APPROACH_LABELS[mode]}</strong>
                  <small>
                    {mode === "deskripsi"
                      ? "Indikator memadai / belum memadai tanpa batas angka kaku"
                      : mode === "rubrik"
                        ? "4 tingkat (Baru Berkembang, Layak, Cakap, Mahir)"
                        : "Rentang interval nilai & tindak lanjut remedial/pengayaan"}
                  </small>
                </button>
              ))}
            </div>

            {kktpApproach === "deskripsi" && (
              <label>
                Standar Deskripsi Kriteria Ketercapaian (Kualitatif)
                <textarea
                  rows={3}
                  value={kktpCriteriaText}
                  onChange={e => setKktpCriteriaText(e.target.value)}
                  placeholder="Contoh: Peserta didik dianggap mencapai tujuan pembelajaran apabila memenuhi minimal 3 dari 4 indikator kriteria memadai pada asesmen sumatif."
                />
              </label>
            )}

            {kktpApproach === "rubrik" && (
              <div className="form-grid">
                <label>
                  Batas Minimal Kategori Tercapai
                  <select value={kktpMinRubric} onChange={e => setKktpMinRubric(e.target.value as "Layak" | "Cakap" | "Mahir")}>
                    <option value="Layak">Minimal Layak</option>
                    <option value="Cakap">Minimal Cakap (Disarankan)</option>
                    <option value="Mahir">Minimal Mahir</option>
                  </select>
                </label>
                <label>
                  Catatan Acuan Rubrik (Baru Berkembang → Mahir)
                  <input
                    value={kktpCriteriaText}
                    onChange={e => setKktpCriteriaText(e.target.value)}
                    placeholder="Contoh: Cakap = mampu menerapkan konsep secara mandiri pada konteks nyata"
                  />
                </label>
              </div>
            )}

            {kktpApproach === "interval" && (
              <div className="stack" style={{ gap: 10 }}>
                <label style={{ maxWidth: 260 }}>
                  Batas Minimal Ketercapaian (0–100)
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={kktpPassThreshold}
                    onChange={e => setKktpPassThreshold(Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
                  />
                </label>
                <div className="table-scroll">
                  <table className="responsive-table ta-table users-compact-table">
                    <thead>
                      <tr>
                        <th style={{ width: 90 }}>Min</th>
                        <th style={{ width: 90 }}>Maks</th>
                        <th style={{ width: 200 }}>Kategori</th>
                        <th>Tindak Lanjut (Remedial / Pengayaan)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {kktpIntervals.map((band, idx) => (
                        <tr key={idx}>
                          <td data-label="Min">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={band.min}
                              onChange={e => setKktpIntervals(prev => prev.map((b, i) => i === idx ? { ...b, min: Number(e.target.value) || 0 } : b))}
                            />
                          </td>
                          <td data-label="Maks">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={band.max}
                              onChange={e => setKktpIntervals(prev => prev.map((b, i) => i === idx ? { ...b, max: Number(e.target.value) || 0 } : b))}
                            />
                          </td>
                          <td data-label="Kategori">
                            <input
                              value={band.label}
                              onChange={e => setKktpIntervals(prev => prev.map((b, i) => i === idx ? { ...b, label: e.target.value } : b))}
                            />
                          </td>
                          <td data-label="Tindak Lanjut">
                            <input
                              value={band.followUp}
                              onChange={e => setKktpIntervals(prev => prev.map((b, i) => i === idx ? { ...b, followUp: e.target.value } : b))}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="bulk-save-bar" style={{ marginTop: 12, padding: "12px 0 0" }}>
              <span className="muted">Pengaturan KKTP disimpan per mata pelajaran dan menjadi acuan otomatis saat menambah TP baru.</span>
              <div className="button-group">
                <button type="button" className="button secondary" disabled={busy} onClick={() => setKktpOpen(false)}>Batal</button>
                <button type="submit" className="button primary" disabled={busy}>
                  <Check size={15} />Simpan Pengaturan KKTP
                </button>
              </div>
            </div>
              </form>
            </div>
          </div>
        )}

        {/* Baris filter rapi dalam 1 baris sejajar */}
        <fieldset className="tp-filters" disabled={aiBusy} aria-label="Filter tujuan pembelajaran" style={{ padding: "10px 14px" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))", gap: 8, alignItems: "end" }}>
            {programs.length > 1 && (
              <label style={{ margin: 0, fontSize: 11.5, fontWeight: 600, color: "var(--muted)" }}>
                Paket
                <select
                  aria-label="Filter paket"
                  value={programFilter}
                  onChange={e => {
                    const nextProg = e.target.value as "" | "A" | "B" | "C";
                    setProgramFilter(nextProg);
                    setPhaseFilter("");
                    setLevelFilter("");
                    if (nextProg) {
                      if (selectedClass && selectedClass.program !== nextProg) setClassroom("");
                      if (selectedSubject && selectedSubject.program !== nextProg) {
                        setSubject("");
                        setAiOpen(false);
                        setQuickOpen(false);
                      }
                    }
                  }}
                >
                  <option value="">Semua Paket</option>
                  {programs.map(p => <option key={p} value={p}>Paket {p}</option>)}
                </select>
              </label>
            )}

            <label style={{ margin: 0, fontSize: 11.5, fontWeight: 600, color: "var(--muted)" }}>
              Kelas
              <select
                aria-label="Filter kelas"
                value={classroomId}
                onChange={e => {
                  const nextClassId = e.target.value;
                  setClassroom(nextClassId);
                  setPhaseFilter("");
                  setLevelFilter("");
                  const nextCls = taughtClasses.find(c => c.id === nextClassId);
                  if (nextCls) {
                    setProgramFilter(nextCls.program);
                    setAiPhase(phaseFromClassroom(nextCls));
                    if (selectedSubject && selectedSubject.program !== nextCls.program) {
                      setSubject("");
                      setAiOpen(false);
                      setQuickOpen(false);
                    }
                  }
                }}
              >
                <option value="">Semua Kelas ({filteredClasses.length})</option>
                {filteredClasses.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name} · Paket {c.program}
                  </option>
                ))}
              </select>
            </label>

            <label style={{ margin: 0, fontSize: 11.5, fontWeight: 600, color: "var(--muted)" }}>
              Mapel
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
                <option value="">Semua Mapel ({scopedSubjects.length})</option>
                {scopedSubjects.map(s => {
                  const count = tpCountBySubject.get(s.id) || 0;
                  return (
                    <option key={s.id} value={s.id}>
                      {s.reportName || s.name} ({count})
                    </option>
                  );
                })}
              </select>
            </label>

            <label style={{ margin: 0, fontSize: 11.5, fontWeight: 600, color: "var(--muted)" }}>
              Fase
              <select
                aria-label="Filter fase"
                value={phaseFilter}
                onChange={e => setPhaseFilter(e.target.value as "" | "A" | "B" | "C" | "D" | "E" | "F")}
              >
                <option value="">Semua Fase</option>
                {PHASES.filter(p => (!programFilter || p.program === programFilter) && matchesObjectivePhase(p.value, selectedClass?.phase)).map(p => (
                  <option key={p.value} value={p.value}>{p.label}</option>
                ))}
              </select>
            </label>

            <label style={{ margin: 0, fontSize: 11.5, fontWeight: 600, color: "var(--muted)" }}>
              Tingkat
              <select
                aria-label="Filter Tingkat Kelas"
                value={levelFilter}
                onChange={e => setLevelFilter(e.target.value)}
              >
                <option value="">Semua Tingkat</option>
                {[...new Set(taughtClasses.filter(c => !programFilter || c.program === programFilter).map(c => c.level).filter(Boolean))]
                  .sort((a, b) => a.localeCompare(b, "id", { numeric: true }))
                  .map(lv => (
                    <option key={lv} value={lv}>Kelas {lv}</option>
                  ))}
              </select>
            </label>

            <label style={{ margin: 0, fontSize: 11.5, fontWeight: 600, color: "var(--muted)" }}>
              Cari
              <div className="search-field" style={{ marginTop: 4 }}>
                <Search size={14} />
                <input
                  aria-label="Cari tujuan pembelajaran"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Cari TP / kode…"
                />
              </div>
            </label>
          </div>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
            <div className="users-filter-chips" role="group" aria-label="Filter pengalaman belajar">
              {(["", "Memahami", "Mengaplikasi", "Merefleksi"] as const).map(exp => (
                <button key={exp || "all"} type="button" className={`users-chip ${expFilter === exp ? "active" : ""}`} onClick={() => setExpFilter(exp)}>
                  {exp || `Semua (${allScopedObjectives.length})`}
                </button>
              ))}
            </div>
            {hasActiveFilters && (
              <button type="button" className="text-button" onClick={resetAllFilters}>
                <RotateCcw size={13} />Reset filter
              </button>
            )}
          </div>
        </fieldset>

        {/* Popup Modal AI Generator TP */}
        {aiOpen && subjectId && selectedSubject && (
          <div className="pr-preview-backdrop" role="dialog" aria-modal="true" aria-label="Generate TP AI" onClick={() => setAiOpen(false)}>
            <div className="pr-preview-modal" style={{ height: "auto", maxHeight: "90vh", maxWidth: 740, overflowY: "auto" }} onClick={e => e.stopPropagation()}>
              <form className="quick-tp-panel ai-panel" style={{ border: 0, margin: 0, borderRadius: 0 }} onSubmit={runAiGenerate}>
            <div className="card-heading" style={{ padding: "0 0 12px" }}>
              <div>
                <h3 style={{ margin: 0, fontSize: "15px", display: "flex", alignItems: "center", gap: 6 }}>
                  <Wand2 size={16} />Generate TP AI · {selectedSubject.reportName || selectedSubject.name}
                </h3>
                <p style={{ margin: "2px 0 0", fontSize: "12.5px", color: "var(--muted)" }}>
                  Paket {selectedSubject.program} · Kelompok {selectedSubject.group} · Hasil draf dapat ditinjau sebelum disimpan.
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
                Referensi Kurikulum
                <select value={aiVersionId} onChange={e => setAiVersionId(e.target.value)}>
                  <option value="">Otomatis (Permendikdasmen 13/2025)</option>
                  {data.curriculumVersions.filter(v => v.program === selectedSubject.program).map(v => (
                    <option key={v.id} value={v.id}>{v.title} · {v.edition}</option>
                  ))}
                </select>
              </label>
              <label className="full-width">
                Topik / Materi Utama (opsional, pisahkan dengan koma)
                <input
                  value={aiTopic}
                  onChange={e => setAiTopic(e.target.value)}
                  placeholder="Contoh: teks eksposisi, teks argumentasi, presentasi gagasan kritis"
                />
              </label>
            </div>
            {aiError && <div className="field-note" style={{ marginTop: 10, color: "#b91c1c" }}>{aiError}</div>}
            <div className="bulk-save-bar" style={{ marginTop: 12, padding: "12px 0 0" }}>
              <span className="muted">Draf tidak otomatis tersimpan sebelum Anda meninjau &amp; menyimpannya.</span>
              <button type="submit" className="button primary" disabled={aiBusy || busy}>
                {aiBusy ? <LoaderCircle size={15} className="spin" /> : <Sparkles size={15} />}
                {aiBusy ? "Menyusun TP…" : "Buat Draf TP"}
              </button>
            </div>
              </form>
            </div>
          </div>
        )}

        {/* Popup Modal Tambah TP Cepat / Pratinjau Draf AI */}
        {quickOpen && subjectId && (
          <div className="pr-preview-backdrop" role="dialog" aria-modal="true" aria-label="Tambah Tujuan Pembelajaran" onClick={() => setQuickOpen(false)}>
            <div className="pr-preview-modal" style={{ height: "auto", maxHeight: "90vh", maxWidth: 1020, overflowY: "auto" }} onClick={e => e.stopPropagation()}>
              <form className="quick-tp-panel" style={{ border: 0, margin: 0, borderRadius: 0 }} onSubmit={submitQuickRows}>
            <div className="card-heading" style={{ padding: "0 0 12px" }}>
              <div>
                <h3 style={{ margin: 0, fontSize: "15px" }}>
                  {aiProviderUsed ? `Pratinjau Draf TP AI (${aiProviderUsed === "local" ? "Mesin Lokal" : aiProviderUsed.toUpperCase()})` : "Tambah TP"} · {selectedSubject?.reportName || selectedSubject?.name}
                </h3>
                <p style={{ margin: "2px 0 0", fontSize: "12.5px", color: "var(--muted)" }}>
                  Tulis deskripsi diawali huruf kecil tanpa kata &ldquo;Peserta didik dapat&rdquo; agar rapi pada deskripsi rapor.
                </p>
              </div>
              <div className="button-group">
                {aiProviderUsed && canAiTp && (
                  <button type="button" className="button tiny secondary" onClick={() => { setQuickOpen(false); setAiOpen(true); }}>
                    <Wand2 size={13} />Ubah Parameter AI
                  </button>
                )}
                {!aiProviderUsed && (
                  <button type="button" className="button tiny secondary" onClick={() => { setQuickOpen(false); onAddSingle(); }}>
                    Form Lengkap
                  </button>
                )}
                {rows.length < 10 && (
                  <button type="button" className="button tiny secondary" onClick={addQuickRow}>
                    <Plus size={13} />Baris ({rows.length}/10)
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
                    <th style={{ width: "96px" }}>Kode</th>
                    <th>Deskripsi Tujuan Pembelajaran</th>
                    <th style={{ width: "140px" }}>Pengalaman</th>
                    <th>KKTP (Kriteria Ketercapaian)</th>
                    <th style={{ width: "42px" }} />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, idx) => (
                    <tr key={idx}>
                      <td data-label="Kode">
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
                          placeholder="menganalisis struktur dan kebahasaan teks eksposisi"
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
                        <div style={{ display: "grid", gap: 6 }}>
                          <div style={{ display: "flex", gap: 6 }}>
                            <select
                              aria-label={`Pendekatan KKTP baris ${idx + 1}`}
                              style={{ minWidth: 110, fontSize: 11.5 }}
                              value={row.kktpType || activeKktp?.approach || "deskripsi"}
                              onChange={e => setRows(prev => prev.map((r, i) => i === idx ? { ...r, kktpType: e.target.value as KktpApproach } : r))}
                            >
                              <option value="deskripsi">Deskripsi</option>
                              <option value="rubrik">Rubrik</option>
                              <option value="interval">Interval</option>
                            </select>
                            {(row.kktpType || activeKktp?.approach) === "interval" && (
                              <input
                                type="number"
                                min={0}
                                max={100}
                                style={{ width: 76 }}
                                placeholder="≥ 75"
                                value={row.kktpMinScore ?? String(activeKktp?.passThreshold ?? 75)}
                                onChange={e => setRows(prev => prev.map((r, i) => i === idx ? { ...r, kktpMinScore: e.target.value } : r))}
                              />
                            )}
                          </div>
                          <input
                            value={row.criterion}
                            onChange={e => setRows(prev => prev.map((r, i) => i === idx ? { ...r, criterion: e.target.value } : r))}
                            placeholder="KKTP kualitatif / interval (cth: Cakap ≥ 75 atau mampu menjelaskan 3 konsep)"
                          />
                        </div>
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
                  <Check size={15} />Simpan TP
                </button>
              </div>
            </div>
              </form>
            </div>
          </div>
        )}

        {/* Tabel Daftar TP */}
        {visibleObjectives.length > 0 ? (
          <>
            <div className="table-scroll">
              <table className="responsive-table ta-table users-compact-table">
                <thead>
                  <tr>
                    <th style={{ width: 48 }}>NO</th>
                    <th style={{ width: selectedSubject ? 92 : 185 }}>
                      <button type="button" className={`table-sort ${sortKey === "kode" || sortKey === "mapel" ? "active" : ""}`} onClick={() => { const k = selectedSubject ? "kode" : "mapel"; if (sortKey === k) setSortDir(d => d === "asc" ? "desc" : "asc"); else { setSortKey(k); setSortDir("asc"); } }}>
                        {selectedSubject ? "Kode" : "Kode & Mapel"} <span className="sort-ind">{(sortKey === "kode" || sortKey === "mapel") ? (sortDir === "asc" ? "▲" : "▼") : "↕"}</span>
                      </button>
                    </th>
                    <th>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                        Tujuan Pembelajaran
                        <button type="button" className={`table-sort ${sortKey === "fase" ? "active" : ""}`} onClick={() => { if (sortKey === "fase") setSortDir(d => d === "asc" ? "desc" : "asc"); else { setSortKey("fase"); setSortDir("asc"); } }}>
                          Fase <span className="sort-ind">{sortKey === "fase" ? (sortDir === "asc" ? "▲" : "▼") : "↕"}</span>
                        </button>
                      </span>
                    </th>
                    <th style={{ width: 122 }}>
                      <button type="button" className={`table-sort ${sortKey === "pengalaman" ? "active" : ""}`} onClick={() => { if (sortKey === "pengalaman") setSortDir(d => d === "asc" ? "desc" : "asc"); else { setSortKey("pengalaman"); setSortDir("asc"); } }}>
                        Pengalaman <span className="sort-ind">{sortKey === "pengalaman" ? (sortDir === "asc" ? "▲" : "▼") : "↕"}</span>
                      </button>
                    </th>
                    <th style={{ width: 96 }}>
                      <button type="button" className={`table-sort ${sortKey === "status" ? "active" : ""}`} onClick={() => { if (sortKey === "status") setSortDir(d => d === "asc" ? "desc" : "asc"); else { setSortKey("status"); setSortDir("asc"); } }}>
                        Status <span className="sort-ind">{sortKey === "status" ? (sortDir === "asc" ? "▲" : "▼") : "↕"}</span>
                      </button>
                    </th>
                    {canEdit && <th style={{ width: 88 }}>Aksi</th>}
                  </tr>
                </thead>
                <tbody>
                  {(() => {
                    let lastGroup = "";
                    return pager.paged.flatMap((o, idx) => {
                      const isUsed = usedObjectiveIds.has(o.id);
                      const subj = subjectMap.get(o.subjectId);
                      const phase = (o.phase || phaseFromClassroom(selectedClass, subj?.program) || "").toUpperCase();
                      const phaseLabel = PHASES.find(p => p.value === phase)?.label || (phase ? `Fase ${phase}` : "Fase belum ditetapkan");
                      const lvLabel = o.level ? `Kelas ${o.level}` : "Semua Kelas";
                      const groupKey = `${phase}|${o.level || ""}`;
                      const showGroupHeader = groupKey !== lastGroup;
                      lastGroup = groupKey;
                      const phaseRow = showGroupHeader ? (
                        <tr key={`group-${groupKey}-${o.id}`} className="tp-phase-row">
                          <td colSpan={canEdit ? 6 : 5} style={{ background: "color-mix(in srgb, var(--primary) 8%, var(--surface-alt))", fontWeight: 700, fontSize: 12, color: "var(--primary)", padding: "7px 12px", borderTop: "1px solid var(--border)", borderLeft: "3px solid var(--primary)" }}>
                            {phaseLabel} · <span style={{ color: o.level ? "var(--text)" : "var(--muted)", fontWeight: o.level ? 700 : 600 }}>{lvLabel}</span>
                          </td>
                        </tr>
                      ) : null;
                      const detailTooltip = [
                        o.kktpType ? `KKTP: ${o.kktpType === "interval" ? `Interval${o.kktpMinScore != null ? ` >=${o.kktpMinScore}` : ""}` : o.kktpType === "rubrik" ? "Rubrik" : "Deskripsi"}` : "",
                        o.criterion ? `Kriteria: ${o.criterion}` : "",
                        o.learningOutcome ? `CP: ${o.learningOutcome}` : ""
                      ].filter(Boolean).join("\n");
                      const row = (
                        <tr key={o.id}>
                          <td data-label="No" className="ta-no-cell" style={{ padding: "8px 10px", verticalAlign: "top" }}>{pager.startIdx + idx + 1}</td>
                          <td data-label={selectedSubject ? "Kode" : "Kode & Mapel"} style={{ padding: "8px 10px", verticalAlign: "top", whiteSpace: "normal", overflowWrap: "anywhere" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
                              <code>{o.code}</code>
                              {o.level && <span className="badge blue" style={{ fontSize: 10 }}>Kls {o.level}</span>}
                            </div>
                            {!selectedSubject && (
                              <strong style={{ display: "block", marginTop: 2, fontSize: 12, lineHeight: 1.35 }}>
                                {subj?.reportName || subj?.name || "-"}
                              </strong>
                            )}
                          </td>
                          <td data-label="Tujuan Pembelajaran" className="description-cell" style={{ padding: "8px 10px", verticalAlign: "top", whiteSpace: "normal", overflowWrap: "break-word", wordBreak: "break-word", minWidth: 260, maxWidth: 520 }} title={detailTooltip || undefined}>
                            <div style={{ fontWeight: 500, color: "var(--text)", lineHeight: 1.48, fontSize: 12.5 }}>
                              {o.description}
                            </div>
                          </td>
                          <td data-label="Pengalaman" style={{ padding: "8px 10px", verticalAlign: "top" }}>
                            <span className={`badge ${o.experience === "Memahami" ? "blue" : o.experience === "Mengaplikasi" ? "green" : "purple"}`}>
                              {o.experience}
                            </span>
                          </td>
                          <td data-label="Status" style={{ padding: "7px 10px" }}>
                            <span className={`badge ${isUsed ? "green" : "neutral"}`}>
                              {isUsed ? "Dipakai" : "Siap"}
                            </span>
                          </td>
                          {canEdit && (
                            <td data-label="Aksi">
                              <div className="row-actions">
                                <button type="button" className="icon-button" title="Sunting TP" aria-label={`Sunting ${o.code}`} onClick={() => onEdit(o)}>
                                  <Pencil size={15} />
                                </button>
                                {!isUsed && (
                                  <button
                                    type="button"
                                    className="icon-button danger-icon"
                                    title="Hapus TP belum dipakai"
                                    aria-label={`Hapus ${o.code}`}
                                    disabled={busy}
                                    onClick={async () => {
                                      if (await confirmAction({
                                        title: `Hapus Tujuan Pembelajaran ${o.code}?`,
                                        description: "Tujuan pembelajaran yang belum digunakan pada penilaian ini akan dihapus permanen.",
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
                      return phaseRow ? [phaseRow, row] : [row];
                    });
                  })()}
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
            <h3>{allScopedObjectives.length ? "Tidak ada TP yang cocok dengan filter" : "Belum ada Tujuan Pembelajaran"}</h3>
            <p>
              {allScopedObjectives.length
                ? "Ubah kata kunci pencarian atau klik Reset untuk menampilkan seluruh TP."
                : "Tambahkan TP secara manual atau gunakan Generate TP AI sesuai fase untuk mengaktifkan checklist capaian di Input Nilai."}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
