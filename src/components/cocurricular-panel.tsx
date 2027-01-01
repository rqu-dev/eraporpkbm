"use client";
import { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, ChevronUp, Lock, RefreshCw, Search, Settings2, Sparkles, Wand2, X } from "lucide-react";
import type { Boot, Classroom, HabitCode, HabitRating, Objective, Student } from "@/lib/types";
import { dimensions, HABIT_RATING_LABELS, HABITS_7KAIH, habitRatings } from "@/lib/access";
import { TablePaginationBar, useTablePagination } from "./table-pagination";
import { canTeach, composeCompetencyDescription, mappedSubjects } from "@/lib/domain";

type CocurricularMode = "7kaih" | "lintas" | "mandiri";
type StudentStatusFilter = "all" | "empty" | "filled" | "dirty";

interface ThemePreset {
  id: string;
  mode: CocurricularMode;
  title: string;
  summary: string;
  defaultDimensions: string[];
}

const MODE_OPTIONS: { id: CocurricularMode; title: string; desc: string }[] = [
  { id: "7kaih", title: "7 KAIH", desc: "Gerakan 7 Kebiasaan Anak Indonesia Hebat" },
  { id: "lintas", title: "Lintas Disiplin", desc: "Pembelajaran kolaboratif lintas mapel" },
  { id: "mandiri", title: "Tema Mandiri", desc: "Susun judul & ringkasan khas PKBM" }
];

const SHORT_DIM_LABEL: Record<string, string> = {
  "Keimanan dan ketakwaan terhadap Tuhan Yang Maha Esa": "Keimanan & Takwa",
  "Kewargaan": "Kewargaan",
  "Penalaran kritis": "Penalaran Kritis",
  "Kreativitas": "Kreativitas",
  "Kolaborasi": "Kolaborasi",
  "Kemandirian": "Kemandirian",
  "Kesehatan": "Kesehatan",
  "Komunikasi": "Komunikasi"
};

const THEME_PRESETS: ThemePreset[] = [
  {
    id: "kaih-1",
    mode: "7kaih",
    title: "Gerakan 7 Kebiasaan Anak Indonesia Hebat: Bangun Pagi & Manajemen Waktu",
    summary: "membiasakan kedisiplinan bangun pagi, pengelolaan jadwal belajar mandiri, dan tanggung jawab harian",
    defaultDimensions: ["Kemandirian", "Kesehatan"]
  },
  {
    id: "kaih-2",
    mode: "7kaih",
    title: "Gerakan 7 Kebiasaan Anak Indonesia Hebat: Beribadah & Akhlak Mulia",
    summary: "menguatkan pembiasaan beribadah sesuai keyakinan, kejujuran, dan sikap santun dalam kehidupan sehari-hari",
    defaultDimensions: ["Keimanan dan ketakwaan terhadap Tuhan Yang Maha Esa", "Kewargaan"]
  },
  {
    id: "kaih-3",
    mode: "7kaih",
    title: "Gerakan 7 Kebiasaan Anak Indonesia Hebat: Berolahraga & Makan Sehat Bergizi",
    summary: "menerapkan pola hidup sehat, aktivitas fisik rutin, dan pemilihan gizi seimbang untuk kebugaran belajar",
    defaultDimensions: ["Kesehatan", "Kemandirian"]
  },
  {
    id: "kaih-4",
    mode: "7kaih",
    title: "Gerakan 7 Kebiasaan Anak Indonesia Hebat: Gemar Belajar & Literasi",
    summary: "menumbuhkan budaya membaca, rasa ingin tahu, dan eksplorasi pengetahuan secara berkelanjutan",
    defaultDimensions: ["Penalaran kritis", "Kreativitas", "Kemandirian"]
  },
  {
    id: "kaih-5",
    mode: "7kaih",
    title: "Gerakan 7 Kebiasaan Anak Indonesia Hebat: Bermasyarakat & Gotong Royong",
    summary: "mengembangkan kepedulian sosial, empati, komunikasi santun, dan kerja sama di lingkungan masyarakat",
    defaultDimensions: ["Kewargaan", "Kolaborasi", "Komunikasi"]
  },
  {
    id: "lintas-1",
    mode: "lintas",
    title: "Kewirausahaan & Kemandirian Ekonomi Kesetaraan",
    summary: "merancang ide usaha kontekstual, pengelolaan keuangan sederhana, dan pemasaran produk secara kolaboratif",
    defaultDimensions: ["Kreativitas", "Kemandirian", "Kolaborasi"]
  },
  {
    id: "lintas-2",
    mode: "lintas",
    title: "Literasi Digital, Etika Bermedia & Keamanan Siber",
    summary: "memilah informasi secara kritis, berkomunikasi secara etis di ruang digital, dan menghasilkan karya digital bermanfaat",
    defaultDimensions: ["Penalaran kritis", "Komunikasi", "Kreativitas"]
  },
  {
    id: "lintas-3",
    mode: "lintas",
    title: "Peduli Lingkungan & Gaya Hidup Berkelanjutan",
    summary: "menganalisis persoalan lingkungan sekitar serta melakukan aksi nyata pengurangan sampah dan pelestarian alam",
    defaultDimensions: ["Kewargaan", "Penalaran kritis", "Kolaborasi"]
  },
  {
    id: "lintas-4",
    mode: "lintas",
    title: "Kearifan Lokal, Budaya Nusantara & Kebinekaan",
    summary: "mengenali potensi budaya daerah, menghargai keberagaman, dan mempresentasikan karya berbasis kearifan lokal",
    defaultDimensions: ["Kewargaan", "Komunikasi", "Kreativitas"]
  },
  {
    id: "lintas-5",
    mode: "lintas",
    title: "Keterampilan Hidup & Kesiapan Dunia Kerja",
    summary: "mengasah keterampilan vokasional, pemecahan masalah nyata, dan etos kerja profesional di masyarakat",
    defaultDimensions: ["Kemandirian", "Kolaborasi", "Komunikasi"]
  }
];

function joinId(items: string[]) {
  if (items.length <= 1) return items[0] || "";
  return `${items.slice(0, -1).join(", ")} dan ${items[items.length - 1]}`;
}

function buildAutoNarrative(
  studentName: string,
  themeTitle: string,
  themeSummary: string,
  rubric: Record<string, string>,
  focusDims: string[]
) {
  const activeDims = focusDims.length ? focusDims : dimensions;
  const entries = activeDims
    .map(d => [d, rubric[d] || ""] as const)
    .filter(([, level]) => Boolean(level));
  const consistent = entries.filter(([, l]) => l === "Konsisten").map(([d]) => d.toLowerCase());
  const mandiri = entries.filter(([, l]) => l === "Mandiri").map(([d]) => d.toLowerCase());
  const guided = entries.filter(([, l]) => l === "Dengan bimbingan").map(([d]) => d.toLowerCase());

  const parts: string[] = [];
  if (themeTitle.trim()) {
    parts.push(
      themeSummary.trim()
        ? `Melalui kegiatan kokurikuler "${themeTitle.trim()}" (${themeSummary.trim()}), ${studentName} menunjukkan partisipasi aktif.`
        : `Melalui kegiatan kokurikuler "${themeTitle.trim()}", ${studentName} menunjukkan partisipasi aktif dalam pembelajaran mendalam.`
    );
  }
  if (consistent.length) {
    parts.push(`Capaian berkembang sangat baik dan konsisten pada dimensi ${joinId(consistent)}.`);
  }
  if (mandiri.length) {
    parts.push(`Mampu menerapkan secara mandiri dimensi ${joinId(mandiri)} dalam aktivitas nyata.`);
  }
  if (guided.length) {
    parts.push(`Masih memerlukan penguatan dan bimbingan berkelanjutan pada dimensi ${joinId(guided)}.`);
  }
  return parts.join(" ");
}

interface CocurricularDraft {
  cocurricular: string;
  rubric: Record<string, string>;
  habits: Partial<Record<HabitCode, HabitRating>>;
}

export function CocurricularPanel({
  data,
  semester,
  activeClasses,
  activeStudents,
  activeReports,
  classroomId,
  busy,
  setClassroom,
  onOpenGrades,
  onAct
}: {
  data: Boot;
  semester: string;
  activeClasses: Classroom[];
  activeStudents: Student[];
  activeReports: Boot["reports"];
  classroomId: string;
  busy: boolean;
  setClassroom: (id: string) => void;
  onOpenGrades?: (classId: string, subjectId: string) => void;
  onAct: (payload: Record<string, unknown>, message?: string) => Promise<boolean>;
}) {
  const effectiveClassId = activeClasses.find(c => c.id === classroomId)?.id || activeClasses[0]?.id || "";
  const selectedClass = activeClasses.find(c => c.id === effectiveClassId);

  const canEdit = (
    data.user.role === "admin" ||
    ((data.user.role === "wali" || data.user.role === "tutor") && Boolean(selectedClass && selectedClass.waliId === data.user.id))
  );

  const [mode, setMode] = useState<CocurricularMode>("7kaih");
  const [presetId, setPresetId] = useState(THEME_PRESETS[0].id);
  const [customTitle, setCustomTitle] = useState("");
  const [customSummary, setCustomSummary] = useState("");
  const [focusDims, setFocusDims] = useState<string[]>(THEME_PRESETS[0].defaultDimensions);
  const [defaultLevel, setDefaultLevel] = useState<"Konsisten" | "Mandiri" | "Dengan bimbingan">("Mandiri");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StudentStatusFilter>("all");
  const [setupExpanded, setSetupExpanded] = useState(true);
  const [selectedTab, setPanelTab] = useState<"empowerment" | "program" | "habits">("empowerment");
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [enableExtraDraft, setEnableExtraDraft] = useState(!!data.institution.enableCocurricularPrograms);
  const isAdmin = data.user.role === "admin";
  const teacherView = ["wali", "tutor"].includes(data.user.role);
  const optionalPrograms = !!data.institution.enableCocurricularPrograms && (!teacherView || selectedClass?.waliId === data.user.id);
  const panelTab = optionalPrograms ? selectedTab : "empowerment";
  const [defaultHabitRating, setDefaultHabitRating] = useState<HabitRating>("B");
  const [drafts, setDrafts] = useState<Record<string, CocurricularDraft>>({});

  const modePresets = THEME_PRESETS.filter(p => p.mode === mode);
  const activePreset = THEME_PRESETS.find(p => p.id === presetId) || modePresets[0];
  const resolvedTitle = mode === "mandiri" ? customTitle.trim() : (activePreset?.title || "");
  const resolvedSummary = mode === "mandiri" ? customSummary.trim() : (activePreset?.summary || "");

  const allClassStudents = useMemo(
    () =>
      activeStudents
        .filter(s => s.classroomId === effectiveClassId)
        .sort((a, b) => a.name.localeCompare(b.name, "id", { sensitivity: "base" })),
    [activeStudents, effectiveClassId]
  );

  const isLocked = (studentId: string) => {
    const reports = activeReports.filter(r => r.studentId === studentId);
    if (!reports.length) return false;
    if (reports.some(r => r.status !== "PUBLISHED")) return true;
    return !data.revisions?.[studentId];
  };

  useEffect(() => {
    const next: Record<string, CocurricularDraft> = {};
    for (const s of allClassStudents) {
      const h = data.homeroom.find(item => item.studentId === s.id && item.semester === semester);
      next[s.id] = {
        cocurricular: h?.cocurricular || "",
        rubric: { ...(h?.rubric || {}) },
        habits: { ...(h?.habits || {}) }
      };
    }
    setDrafts(next);
  }, [allClassStudents, semester, data.homeroom]);

  function getDraft(studentId: string): CocurricularDraft {
    if (drafts[studentId]) return drafts[studentId];
    const h = data.homeroom.find(item => item.studentId === studentId && item.semester === semester);
    return { cocurricular: h?.cocurricular || "", rubric: { ...(h?.rubric || {}) }, habits: { ...(h?.habits || {}) } };
  }

  function isStudentDirty(studentId: string) {
    if (isLocked(studentId)) return false;
    const cur = drafts[studentId];
    if (!cur) return false;
    const old = data.homeroom.find(h => h.studentId === studentId && h.semester === semester);
    const oldText = (old?.cocurricular || "").trim();
    const nextText = cur.cocurricular.trim();
    const oldRubric = JSON.stringify(old?.rubric || {});
    const nextRubric = JSON.stringify(cur.rubric || {});
    const oldHabits = JSON.stringify(old?.habits || {});
    const nextHabits = JSON.stringify(cur.habits || {});
    return oldText !== nextText || oldRubric !== nextRubric || oldHabits !== nextHabits;
  }

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allClassStudents.filter(s => {
      if (q && !`${s.name} ${s.nisn}`.toLowerCase().includes(q)) return false;
      const filled = Boolean(getDraft(s.id).cocurricular.trim());
      if (statusFilter === "empty" && filled) return false;
      if (statusFilter === "filled" && !filled) return false;
      if (statusFilter === "dirty" && !isStudentDirty(s.id)) return false;
      return true;
    });
  }, [allClassStudents, search, statusFilter, drafts, data.homeroom, semester]);

  const pager = useTablePagination(filteredStudents, 15);

  function handleSelectMode(nextMode: CocurricularMode) {
    setMode(nextMode);
    if (nextMode !== "mandiri") {
      const first = THEME_PRESETS.find(p => p.mode === nextMode);
      if (first) {
        setPresetId(first.id);
        setFocusDims(first.defaultDimensions);
      }
    }
  }

  function handleSelectPreset(nextId: string) {
    setPresetId(nextId);
    const found = THEME_PRESETS.find(p => p.id === nextId);
    if (found) setFocusDims(found.defaultDimensions);
  }

  function toggleDimension(dim: string) {
    setFocusDims(prev => prev.includes(dim) ? prev.filter(d => d !== dim) : [...prev, dim]);
  }

  const editableStudentsCount = allClassStudents.filter(s => !isLocked(s.id)).length;
  const lockedStudentsCount = allClassStudents.length - editableStudentsCount;

  function generateForClass() {
    if (!resolvedTitle) return;
    setDrafts(prev => {
      const next = { ...prev };
      for (const s of allClassStudents) {
        if (isLocked(s.id)) continue;
        const cur = next[s.id] || getDraft(s.id);
        const nextRubric = { ...cur.rubric };
        for (const dim of (focusDims.length ? focusDims : dimensions.slice(0, 3))) {
          if (!nextRubric[dim]) nextRubric[dim] = defaultLevel;
        }
        const narrative = buildAutoNarrative(s.name, resolvedTitle, resolvedSummary, nextRubric, focusDims);
        next[s.id] = { ...cur, cocurricular: narrative, rubric: nextRubric };
      }
      return next;
    });
  }

  function generateSingle(s: Student) {
    if (isLocked(s.id)) return;
    setDrafts(prev => {
      const cur = prev[s.id] || getDraft(s.id);
      const nextRubric = { ...cur.rubric };
      for (const dim of (focusDims.length ? focusDims : dimensions.slice(0, 3))) {
        if (!nextRubric[dim]) nextRubric[dim] = defaultLevel;
      }
      const narrative = buildAutoNarrative(s.name, resolvedTitle || "Kegiatan Kokurikuler PKBM", resolvedSummary, nextRubric, focusDims);
      return { ...prev, [s.id]: { ...cur, cocurricular: narrative, rubric: nextRubric } };
    });
  }

  function patchHabit(studentId: string, code: HabitCode, rating: HabitRating | "") {
    setDrafts(prev => {
      const cur = prev[studentId] || getDraft(studentId);
      const nextHabits = { ...cur.habits };
      if (rating) nextHabits[code] = rating;
      else delete nextHabits[code];
      return { ...prev, [studentId]: { ...cur, habits: nextHabits } };
    });
  }

  function fillEmptyHabits() {
    setDrafts(prev => {
      const next = { ...prev };
      for (const s of allClassStudents) {
        if (isLocked(s.id)) continue;
        const cur = next[s.id] || getDraft(s.id);
        const nextHabits = { ...cur.habits };
        for (const h of HABITS_7KAIH) {
          if (!nextHabits[h.code]) nextHabits[h.code] = defaultHabitRating;
        }
        next[s.id] = { ...cur, habits: nextHabits };
      }
      return next;
    });
  }

  const changedRecords = canEdit ? allClassStudents.flatMap(s => {
    if (!isStudentDirty(s.id)) return [];
    const cur = drafts[s.id];
    const old = data.homeroom.find(h => h.studentId === s.id && h.semester === semester);
    return [{
      ...(old ? { id: old.id, version: old.version } : {}),
      studentId: s.id,
      semester,
      sick: old?.sick ?? 0,
      permitted: old?.permitted ?? 0,
      absent: old?.absent ?? 0,
      extracurricular: old?.extracurricular || "",
      achievement: old?.achievement || "",
      cocurricular: cur.cocurricular.trim(),
      note: old?.note || "",
      decision: old?.decision || "",
      rubric: cur.rubric,
      habits: cur.habits
    }];
  }) : [];

  async function saveAll() {
    if (!changedRecords.length) return;
    await onAct({ action: "batch-homeroom", records: changedRecords }, `${changedRecords.length} data kokurikuler berhasil disimpan dan siap tercetak pada Rapor.`);
  }

  const filledCount = allClassStudents.filter(s => Boolean(getDraft(s.id).cocurricular.trim())).length;
  const emptyCount = allClassStudents.length - filledCount;
  const step1Done = Boolean(effectiveClassId && resolvedTitle);
  const step2Done = Boolean(step1Done && focusDims.length > 0 && filledCount > 0);
  const step3Done = Boolean(allClassStudents.length > 0 && filledCount === allClassStudents.length && changedRecords.length === 0);
  const activeModeLabel = MODE_OPTIONS.find(m => m.id === mode)?.title || mode;

  const filledHabitsStudents = allClassStudents.filter(s => Object.keys(getDraft(s.id).habits || {}).length > 0).length;
  const empowermentIds = data.empowermentSubjectIds[effectiveClassId] ?? [];
  const empowermentSubjects = selectedClass ? mappedSubjects(data.subjects, selectedClass, data.classMappings[effectiveClassId])
    .filter(s => empowermentIds.includes(s.id) && (!teacherView || selectedClass.waliId === data.user.id || canTeach(data.user, s, selectedClass, data.assignments))) : [];
  const empowermentGrades = new Map(data.grades.filter(g => g.semester === semester && empowermentIds.includes(g.subjectId))
    .map(g => [`${g.studentId}:${g.subjectId}`, g]));
  const objectivesBySubject = new Map(
    empowermentSubjects.map(s => [s.id, data.objectives.filter(o => o.subjectId === s.id)] as const)
  );
  const filledGradeCells = allClassStudents.reduce(
    (total, s) => total + empowermentSubjects.filter(sub => empowermentGrades.get(`${s.id}:${sub.id}`)?.score != null).length,
    0
  );
  const totalGradeCells = allClassStudents.length * empowermentSubjects.length;

  return (
    <div className="stack cocur-view">
      {/* Header terpadu & ringkas: Pemilih Rombel + Ringkasan + Tab + Simpan */}
      <div className="card" style={{ overflow: "hidden" }}>
        <div className="users-toolbar" style={{ padding: "8px 12px" }}>
          <div className="users-toolbar-left" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <select aria-label="Pilih rombel" className="users-class-select" value={effectiveClassId} onChange={e => { setClassroom(e.target.value); setSearch(""); }}>
              {!activeClasses.length && <option value="">Belum ada rombel aktif</option>}
              {activeClasses.map(c => <option key={c.id} value={c.id}>{c.name} · Paket {c.program}</option>)}
            </select>
            {selectedClass && (
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", fontSize: 11.5 }}>
                <span className="badge neutral">{allClassStudents.length} warga</span>
                <span className={`badge ${totalGradeCells > 0 && filledGradeCells === totalGradeCells ? "green" : "blue"}`}>
                  Nilai {totalGradeCells ? Math.round((filledGradeCells / totalGradeCells) * 100) : 0}%
                </span>
                {optionalPrograms && (
                  <>
                    <span className="badge green">8 DPL {filledCount}/{allClassStudents.length}</span>
                    <span className="badge amber">7 KAIH {filledHabitsStudents}/{allClassStudents.length}</span>
                  </>
                )}
              </div>
            )}
          </div>
          <div className="users-toolbar-right">
            {canEdit && changedRecords.length > 0 && (
              <button type="button" className="button tiny primary" disabled={busy} onClick={() => void saveAll()}>
                <Check size={13} />Simpan ({changedRecords.length})
              </button>
            )}
          </div>
        </div>
        {optionalPrograms && (
          <div className="subtab-bar" role="tablist" aria-label="Bagian kokurikuler" style={{ padding: "0 12px" }}>
            <button type="button" role="tab" aria-selected={panelTab === "empowerment"} className={`subtab-btn ${panelTab === "empowerment" ? "active" : ""}`} onClick={() => setPanelTab("empowerment")}>
              Pemberdayaan ({empowermentSubjects.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={panelTab === "program"}
              className={`subtab-btn ${panelTab === "program" ? "active" : ""}`}
              onClick={() => setPanelTab("program")}
            >
              8 DPL ({filledCount}/{allClassStudents.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={panelTab === "habits"}
              className={`subtab-btn ${panelTab === "habits" ? "active" : ""}`}
              onClick={() => setPanelTab("habits")}
            >
              7 KAIH ({filledHabitsStudents}/{allClassStudents.length})
            </button>
          </div>
        )}
      </div>

      {panelTab === "empowerment" ? (
        <>
          {!selectedClass && (
            <section className="card">
              <div className="empty"><p>Pilih rombel di atas untuk memuat kegiatan pemberdayaan.</p></div>
            </section>
          )}

          {selectedClass && !empowermentSubjects.length && (
            <section className="card">
              <div className="empty">
                <p>
                  Belum ada mapel pemberdayaan Dapodik pada <strong>{selectedClass.name}</strong>. Pastikan kelompok rapornya bernama <strong>Pemberdayaan</strong>.
                </p>
              </div>
            </section>
          )}

          {empowermentSubjects.length > 0 && !allClassStudents.length && (
            <section className="card">
              <div className="empty"><p>Rombel ini belum memiliki warga belajar.</p></div>
            </section>
          )}

          {empowermentSubjects.map(subject => {
            const objectives = objectivesBySubject.get(subject.id) || [];
            const objectiveById = new Map(objectives.map(o => [o.id, o]));
            const scored = allClassStudents.filter(s => empowermentGrades.get(`${s.id}:${subject.id}`)?.score != null).length;
            const canOpen = Boolean(onOpenGrades && selectedClass && canTeach(data.user, subject, selectedClass, data.assignments));
            const pick = (ids: string[] | undefined): Objective[] =>
              (ids || []).map(id => objectiveById.get(id)).filter((o): o is Objective => Boolean(o));

            return (
              <section key={subject.id} className="card">
                <div className="card-heading">
                  <div>
                    <h3>{subject.reportName || subject.name} <span className="count-pill">{scored}/{allClassStudents.length} dinilai</span></h3>
                    <p>{objectives.length} TP · Nilai &amp; deskripsi disusun melalui menu Input Nilai.</p>
                  </div>
                  {canOpen && (
                    <button type="button" className="button tiny primary" onClick={() => onOpenGrades!(effectiveClassId, subject.id)}>
                      Input Nilai
                    </button>
                  )}
                </div>

                {objectives.length > 0 && (
                  <details className="tp-legend-bar" style={{ margin: "0 14px 10px" }}>
                    <summary>Lihat rujukan Tujuan Pembelajaran ({objectives.length})</summary>
                    <div className="tp-legend-items">
                      {objectives.map(o => (
                        <div key={o.id} className="tp-legend-pill" title={o.criterion ? `Kriteria: ${o.criterion}` : o.description}>
                          <code>{o.code}</code>
                          <span>{o.description}</span>
                        </div>
                      ))}
                    </div>
                  </details>
                )}

                {allClassStudents.length ? (
                  <div className="table-scroll">
                    <table className="responsive-table ta-table users-compact-table">
                      <thead>
                        <tr>
                          <th style={{ width: 44 }}>No</th>
                          <th>Warga Belajar</th>
                          <th style={{ width: 76 }}>Nilai</th>
                          <th style={{ width: 190 }}>TP</th>
                          <th>Catatan Capaian</th>
                        </tr>
                      </thead>
                      <tbody>{allClassStudents.map((s, idx) => {
                        const grade = empowermentGrades.get(`${s.id}:${subject.id}`);
                        const achieved = pick(grade?.achievedObjectiveIds);
                        const improving = pick(grade?.improvementObjectiveIds);
                        const savedNote = (grade?.description || "").trim();
                        const previewNote = !savedNote && (achieved.length || improving.length)
                          ? composeCompetencyDescription(
                              subject.reportName || subject.name,
                              achieved.map(o => o.description),
                              improving.map(o => o.description),
                              grade?.score ?? null
                            )
                          : "";
                        return (
                          <tr key={s.id}>
                            <td data-label="No" className="ta-no-cell">{idx + 1}</td>
                            <td data-label="Warga Belajar"><span className="uc-name">{s.name}</span></td>
                            <td data-label="Nilai">
                              {grade?.score != null ? <strong>{grade.score}</strong> : <span className="muted">—</span>}
                            </td>
                            <td data-label="TP">
                              {!achieved.length && !improving.length ? (
                                <span className="muted">—</span>
                              ) : (
                                <div style={{ display: "inline-flex", flexWrap: "wrap", gap: 4 }}>
                                  {achieved.map(o => <span key={o.id} className="badge green" title={`Tercapai: ${o.description}`}>{o.code}</span>)}
                                  {improving.map(o => <span key={o.id} className="badge amber" title={`Pendampingan: ${o.description}`}>{o.code}</span>)}
                                </div>
                              )}
                            </td>
                            <td data-label="Catatan" style={{ whiteSpace: "normal", maxWidth: 420 }}>
                              {savedNote || (previewNote ? <span className="muted">(Pratinjau) {previewNote}</span> : <span className="muted">—</span>)}
                            </td>
                          </tr>
                        );
                      })}</tbody>
                    </table>
                  </div>
                ) : (
                  <div className="empty"><p>Belum ada warga belajar di rombel ini.</p></div>
                )}
              </section>
            );
          })}
        </>
      ) : panelTab === "habits" ? (
        <section className="card">
          <div className="users-toolbar">
            <div className="users-toolbar-left">
              {canEdit && (
                <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                  <select
                    aria-label="Skala default pengisian cepat 7 KAIH"
                    className="users-size-select"
                    value={defaultHabitRating}
                    onChange={e => setDefaultHabitRating(e.target.value as HabitRating)}
                  >
                    {habitRatings.map(r => <option key={r} value={r}>{r} — {HABIT_RATING_LABELS[r]}</option>)}
                  </select>
                  <button type="button" className="button tiny secondary" disabled={busy || !editableStudentsCount} onClick={fillEmptyHabits}>
                    <Wand2 size={13} />Isi Kosong
                  </button>
                </div>
              )}
              <details style={{ fontSize: 12 }}>
                <summary style={{ cursor: "pointer", color: "var(--muted)", fontWeight: 600 }}>Legenda K1–K7</summary>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 12px", paddingTop: 6 }}>
                  {HABITS_7KAIH.map(h => <span key={h.code}><strong style={{ color: "var(--primary)" }}>{h.code}</strong> {h.label}</span>)}
                </div>
              </details>
            </div>
            <div className="users-toolbar-right">
              <div className="search-field users-search">
                <Search size={15} />
                <input
                  aria-label="Cari siswa 7 KAIH"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Cari nama / NISN…"
                />
              </div>
            </div>
          </div>

          {filteredStudents.length > 0 ? (
            <>
              <div className="table-scroll">
                <table className="responsive-table ta-table users-compact-table">
                  <thead>
                    <tr>
                      <th style={{ width: 46 }}>No</th>
                      <th>Siswa</th>
                      {HABITS_7KAIH.map(h => (
                        <th key={h.code} style={{ textAlign: "center", minWidth: 74 }} title={h.label}>{h.code}</th>
                      ))}
                      <th style={{ width: 110, textAlign: "center" }}>Teramati</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pager.paged.map((s, idx) => {
                      const locked = isLocked(s.id);
                      const d = getDraft(s.id);
                      const observed = HABITS_7KAIH.filter(h => d.habits[h.code] && d.habits[h.code] !== "BT").length;
                      return (
                        <tr key={s.id}>
                          <td data-label="No" className="ta-no-cell">{pager.startIdx + idx + 1}</td>
                          <td data-label="Siswa">
                            <strong>{s.name}</strong>
                            <small className="cell-sub">{s.nisn || "—"}</small>
                          </td>
                          {HABITS_7KAIH.map(h => (
                            <td key={h.code} data-label={`${h.code} ${h.label}`} style={{ textAlign: "center" }}>
                              {canEdit && !locked ? (
                                <select
                                  aria-label={`${h.code} ${h.label} untuk ${s.name}`}
                                  style={{ minWidth: 64, padding: "4px 6px", fontSize: 11.5 }}
                                  value={d.habits[h.code] || ""}
                                  onChange={e => patchHabit(s.id, h.code, e.target.value as HabitRating | "")}
                                >
                                  <option value="">—</option>
                                  {habitRatings.map(r => (
                                    <option key={r} value={r} title={HABIT_RATING_LABELS[r]}>{r}</option>
                                  ))}
                                </select>
                              ) : (
                                <span className="badge neutral">{d.habits[h.code] || "BT"}</span>
                              )}
                            </td>
                          ))}
                          <td data-label="Teramati" style={{ textAlign: "center" }}>
                            <span className={`badge ${observed === 7 ? "green" : observed > 0 ? "blue" : "neutral"}`} title="Jumlah kebiasaan yang sudah diamati (bukan BT/kosong)">
                              {observed}/7
                            </span>
                          </td>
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
                label="siswa"
              />
            </>
          ) : (
            <div className="empty">
              <div className="empty-icon"><Sparkles size={26} strokeWidth={1.5} /></div>
              <h3>Belum ada siswa pada rombel ini</h3>
              <p>Pilih rombel di atas untuk mulai mencatat pemantauan 7 KAIH.</p>
            </div>
          )}

          {canEdit && allClassStudents.length > 0 && (
            <div className="bulk-save-bar">
              <span className="muted">
                {changedRecords.length ? `${changedRecords.length} perubahan 7 KAIH/kokurikuler belum disimpan.` : "Seluruh catatan 7 KAIH sudah tersimpan."}
              </span>
              <button type="button" className="button primary" disabled={busy || !changedRecords.length} onClick={() => void saveAll()}>
                <Check size={15} />Simpan {changedRecords.length} perubahan
              </button>
            </div>
          )}
        </section>
      ) : (
      <>
      {/* Pengaturan Tema & Generate Cepat (Compact & Profesional) */}
      <section className="card">
        <div className="rpt-head">
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", minWidth: 0 }}>
            <strong style={{ fontSize: 13.5 }}>Tema &amp; Generate Kokurikuler</strong>
            <span className="badge blue">{focusDims.length}/8 dimensi</span>
            {lockedStudentsCount > 0 && <span className="badge amber">{lockedStudentsCount} terkunci</span>}
          </div>
          <div className="rpt-head-right">
            {canEdit && (
              <button
                type="button"
                className="button tiny primary"
                disabled={busy || !resolvedTitle || !editableStudentsCount}
                onClick={generateForClass}
                title="Generate draf narasi & rubrik kokurikuler untuk seluruh siswa yang tidak terkunci"
              >
                <Wand2 size={13} />Generate Kelas ({editableStudentsCount})
              </button>
            )}
            <button
              type="button"
              className="button tiny secondary"
              onClick={() => setSetupExpanded(v => !v)}
              aria-expanded={setupExpanded}
            >
              {setupExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              {setupExpanded ? "Ringkas" : "Atur Tema"}
            </button>
          </div>
        </div>

        {setupExpanded && (
          <div className="form-panel stack" style={{ paddingTop: 12, gap: 12 }}>
            {/* Row 1: Bentuk + Tema + Capaian Default */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 10, alignItems: "end" }}>
              <div>
                <span className="cocur-field-label" style={{ display: "block", marginBottom: 6 }}>Bentuk Kegiatan</span>
                <div className="adm-seg" role="radiogroup" aria-label="Bentuk kegiatan kokurikuler" style={{ width: "100%", display: "grid", gridTemplateColumns: "repeat(3, 1fr)" }}>
                  {MODE_OPTIONS.map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={mode === opt.id}
                      className={mode === opt.id ? "is-active" : ""}
                      onClick={() => handleSelectMode(opt.id)}
                      title={opt.desc}
                    >
                      {opt.title}
                    </button>
                  ))}
                </div>
              </div>

              {mode !== "mandiri" ? (
                <label style={{ gridColumn: "span 2" }}>
                  Tema Kokurikuler
                  <select value={presetId} onChange={e => handleSelectPreset(e.target.value)}>
                    {modePresets.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
                  </select>
                </label>
              ) : (
                <label style={{ gridColumn: "span 2" }}>
                  Judul Tema Mandiri
                  <input value={customTitle} onChange={e => setCustomTitle(e.target.value)} placeholder="Contoh: Projek Pengolahan Produk Lokal" />
                </label>
              )}

              <label>
                Capaian Default
                <select value={defaultLevel} onChange={e => setDefaultLevel(e.target.value as typeof defaultLevel)}>
                  <option value="Konsisten">Konsisten (Sangat Baik)</option>
                  <option value="Mandiri">Mandiri (Cakap)</option>
                  <option value="Dengan bimbingan">Dengan bimbingan</option>
                </select>
              </label>
            </div>

            {mode === "mandiri" && (
              <label>
                Ringkasan Aktivitas (opsional)
                <input value={customSummary} onChange={e => setCustomSummary(e.target.value)} placeholder="Contoh: merancang kemasan produk, menghitung biaya, dan presentasi karya" />
              </label>
            )}

            {/* Row 2: 8 Dimensi Profil Lulusan Chips */}
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span className="cocur-field-label">Fokus 8 Dimensi Profil Lulusan ({focusDims.length} dipilih)</span>
                {activePreset && mode !== "mandiri" && (
                  <small className="muted" style={{ fontSize: 11 }}>{activePreset.summary}</small>
                )}
              </div>
              <div className="cocur-dim-chips">
                {dimensions.map(dim => {
                  const selected = focusDims.includes(dim);
                  return (
                    <button
                      key={dim}
                      type="button"
                      className={`cocur-dim-chip ${selected ? "active" : ""}`}
                      onClick={() => toggleDimension(dim)}
                      title={dim}
                    >
                      {selected && <Check size={12} />}
                      <span>{SHORT_DIM_LABEL[dim] || dim}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Tahap 3: Daftar Capaian Siswa */}
      <section className="card">
        <div className="card-heading">
          <div>
            <h2>
              Tahap 3 · Capaian Siswa {selectedClass ? `— ${selectedClass.name}` : ""}
              <span className="count-pill">{filledCount}/{allClassStudents.length}</span>
            </h2>
            <p>Periksa rubrik dimensi dan sunting narasi tiap warga belajar bila perlu, lalu klik Simpan.</p>
          </div>
          {canEdit && changedRecords.length > 0 && (
            <button type="button" className="button primary" disabled={busy} onClick={() => void saveAll()}>
              <Check size={15} />Simpan ({changedRecords.length})
            </button>
          )}
        </div>

        {/* Toolbar filter status & cari */}
        <div className="users-toolbar">
          <div className="users-toolbar-left">
            <div className="users-filter-chips" role="group" aria-label="Filter status kokurikuler">
              <button
                type="button"
                className={`users-chip ${statusFilter === "all" ? "active" : ""}`}
                onClick={() => setStatusFilter("all")}
              >
                Semua ({allClassStudents.length})
              </button>
              <button
                type="button"
                className={`users-chip ${statusFilter === "empty" ? "active" : ""}`}
                onClick={() => setStatusFilter("empty")}
              >
                Belum terisi ({emptyCount})
              </button>
              <button
                type="button"
                className={`users-chip ${statusFilter === "filled" ? "active" : ""}`}
                onClick={() => setStatusFilter("filled")}
              >
                Sudah terisi ({filledCount})
              </button>
              {changedRecords.length > 0 && (
                <button
                  type="button"
                  className={`users-chip amber ${statusFilter === "dirty" ? "active" : ""}`}
                  onClick={() => setStatusFilter("dirty")}
                >
                  Belum disimpan ({changedRecords.length})
                </button>
              )}
            </div>
          </div>
          <div className="users-toolbar-right">
            <div className="search-field users-search">
              <Search size={15} />
              <input
                aria-label="Cari siswa kokurikuler"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Cari nama siswa atau NISN…"
              />
            </div>
          </div>
        </div>

        {filteredStudents.length > 0 ? (
          <>
            <div className="cocur-student-list">
              {pager.paged.map((s, idx) => {
                const locked = isLocked(s.id);
                const d = getDraft(s.id);
                const dirty = isStudentDirty(s.id);
                const filled = Boolean(d.cocurricular.trim());
                const shownDims = focusDims.length ? focusDims : dimensions;
                return (
                  <article key={s.id} className={`cocur-student-card ${dirty ? "is-dirty" : ""} ${locked ? "is-locked" : ""}`}>
                    <div className="cocur-student-head">
                      <div className="cocur-student-id">
                        <span className="cocur-student-no">{pager.startIdx + idx + 1}</span>
                        <div>
                          <strong>{s.name}</strong>
                          <small className="cell-sub">NISN {s.nisn || "—"}</small>
                        </div>
                      </div>
                      <div className="cocur-student-actions">
                        {locked ? (
                          <span className="ta-pill with-dot neutral"><Lock size={11} />Terkunci rapor</span>
                        ) : dirty ? (
                          <span className="ta-pill with-dot amber"><i />Belum disimpan</span>
                        ) : filled ? (
                          <span className="ta-pill with-dot green"><i />Tersimpan</span>
                        ) : (
                          <span className="ta-pill with-dot neutral"><i />Belum diisi</span>
                        )}
                        {canEdit && !locked && (
                          <button
                            type="button"
                            className="button tiny secondary"
                            onClick={() => generateSingle(s)}
                            title="Susun ulang narasi berdasarkan tema dan rubrik siswa ini"
                          >
                            <RefreshCw size={12} />Generate Ulang
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="cocur-student-body">
                      <div className="cocur-rubric-box">
                        <span className="cocur-sub-label">Rubrik Dimensi Fokus</span>
                        <div className="cocur-rubric-grid">
                          {shownDims.map(dim => (
                            <label key={dim} className="cocur-rubric-item">
                              <span title={dim}>{SHORT_DIM_LABEL[dim] || dim}</span>
                              <select
                                disabled={!canEdit || locked}
                                value={d.rubric[dim] || ""}
                                onChange={e => {
                                  const val = e.target.value;
                                  setDrafts(prev => {
                                    const cur = prev[s.id] || getDraft(s.id);
                                    const nextRubric = { ...cur.rubric };
                                    if (val) nextRubric[dim] = val;
                                    else delete nextRubric[dim];
                                    return { ...prev, [s.id]: { ...cur, rubric: nextRubric } };
                                  });
                                }}
                              >
                                <option value="">— Pilih —</option>
                                <option value="Dengan bimbingan">Dengan bimbingan</option>
                                <option value="Mandiri">Mandiri</option>
                                <option value="Konsisten">Konsisten</option>
                              </select>
                            </label>
                          ))}
                        </div>
                      </div>

                      <div className="cocur-narrative-box">
                        <span className="cocur-sub-label">Narasi Kokurikuler (Tampil di B. Kokurikuler Rapor)</span>
                        {canEdit && !locked ? (
                          <textarea
                            className="inline-desc-input"
                            rows={3}
                            value={d.cocurricular}
                            onChange={e =>
                              setDrafts(prev => ({
                                ...prev,
                                [s.id]: { ...(prev[s.id] || getDraft(s.id)), cocurricular: e.target.value }
                              }))
                            }
                            placeholder="Klik Generate pada Tahap 2 atau tulis narasi capaian kokurikuler siswa ini…"
                          />
                        ) : (
                          <p className="cocur-readonly-text">
                            {d.cocurricular || <span className="muted">Belum ada narasi kokurikuler yang dilaporkan.</span>}
                          </p>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
            <TablePaginationBar
              total={pager.total}
              page={pager.page}
              pageSize={pager.pageSize}
              onPageChange={pager.setPage}
              onPageSizeChange={pager.setPageSize}
              label="siswa"
            />
          </>
        ) : (
          <div className="empty">
            <div className="empty-icon"><Sparkles size={26} strokeWidth={1.5} /></div>
            <h3>{allClassStudents.length ? "Tidak ada siswa pada filter ini" : "Belum ada warga belajar pada rombel ini"}</h3>
            <p>{allClassStudents.length ? "Ubah kata kunci pencarian atau pilih filter status lainnya." : "Pilih rombel pada Tahap 1 untuk mulai menyusun capaian kokurikuler."}</p>
          </div>
        )}

        {canEdit && allClassStudents.length > 0 && (
          <div className="bulk-save-bar">
            <span className="muted">
              {changedRecords.length
                ? `${changedRecords.length} perubahan kokurikuler belum disimpan.`
                : "Seluruh data kokurikuler kelas ini sudah tersimpan."}
            </span>
            <button type="button" className="button primary" disabled={busy || !changedRecords.length} onClick={() => void saveAll()}>
              <Check size={15} />Simpan {changedRecords.length} perubahan
            </button>
          </div>
        )}
      </section>
      </>
      )}

      {/* Popup Setting Modal: Kokurikuler & 8 DPL + 7 KAIH */}
      {showSettingsModal && isAdmin && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cocu-settings-title"
          onClick={e => { if (e.target === e.currentTarget) setShowSettingsModal(false); }}
          style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(15,23,42,.5)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, backdropFilter: "blur(3px)" }}
        >
          <section className="card" style={{ width: "100%", maxWidth: 460, overflow: "hidden" }}>
            <div className="rpt-head" style={{ justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <strong id="cocu-settings-title" style={{ fontSize: 14.5 }}>Pengaturan Kokurikuler</strong>
                <small className="cell-sub">Atur tab tambahan pada modul ini</small>
              </div>
              <button type="button" className="icon-button" aria-label="Tutup" onClick={() => setShowSettingsModal(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="form-panel stack" style={{ gap: 14, paddingTop: 14 }}>
              <label
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 10,
                  padding: "12px",
                  borderRadius: 10,
                  border: "1px solid var(--border)",
                  background: "var(--surface-alt)",
                  cursor: "pointer",
                  margin: 0
                }}
              >
                <input
                  type="checkbox"
                  checked={enableExtraDraft}
                  onChange={e => setEnableExtraDraft(e.target.checked)}
                  style={{ width: 17, height: 17, marginTop: 2, accentColor: "#005bbf", flexShrink: 0 }}
                />
                <span>
                  <strong style={{ display: "block", fontSize: 13 }}>
                    Aktifkan Program Kokurikuler &amp; 8 DPL dan Pemantauan 7 KAIH (K1–K7)
                  </strong>
                  <small className="muted" style={{ display: "block", marginTop: 4, lineHeight: 1.45 }}>
                    Pemberdayaan sesuai Dapodik tetap tampil. Menonaktifkan tab tambahan tidak menghapus catatan yang sudah tersimpan.
                  </small>
                </span>
              </label>

              <div className="button-group" style={{ justifyContent: "flex-end" }}>
                <button type="button" className="button secondary" onClick={() => setShowSettingsModal(false)}>
                  Batal
                </button>
                <button
                  type="button"
                  className="button primary"
                  disabled={busy}
                  onClick={() => void onAct(
                    {
                      action: "institution",
                      record: {
                        ...data.institution,
                        enableCocurricularPrograms: enableExtraDraft
                      }
                    },
                    enableExtraDraft
                      ? "Program Kokurikuler & 8 DPL serta 7 KAIH diaktifkan."
                      : "Tab tambahan dinonaktifkan. Catatan tersimpan tetap aman."
                  ).then(ok => {
                    if (ok) setShowSettingsModal(false);
                  })}
                >
                  <Check size={14} />Simpan Pengaturan
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
