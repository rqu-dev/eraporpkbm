"use client";
import { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, ChevronUp, Lock, RefreshCw, Search, Sparkles, Wand2 } from "lucide-react";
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

  const isPeriodLocked = (() => {
    if (data.user.role === "admin") return false;
    const lock = data.gradingLock;
    if (!lock) return false;
    if (lock.locked) return true;
    if (effectiveClassId && lock.lockedClassIds?.includes(effectiveClassId)) return true;
    if (lock.lockDate && /^\d{4}-\d{2}-\d{2}$/.test(lock.lockDate)) {
      const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
      if (today > lock.lockDate) return true;
    }
    return false;
  })();

  const canEdit = !isPeriodLocked && (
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
      {/* Pemilih Tab Kokurikuler vs Pemantauan 7 KAIH (v1.1) */}
      {optionalPrograms && <div className="card" style={{ padding: "8px 14px" }}>
        <div className="subtab-bar" style={{ border: 0, padding: 0, background: "transparent" }} role="tablist" aria-label="Bagian kokurikuler">
          <button type="button" role="tab" aria-selected={panelTab === "empowerment"} className={`subtab-btn ${panelTab === "empowerment" ? "active" : ""}`} onClick={() => setPanelTab("empowerment")}>Pemberdayaan</button>
          <button
            type="button"
            role="tab"
            aria-selected={panelTab === "program"}
            className={`subtab-btn ${panelTab === "program" ? "active" : ""}`}
            onClick={() => setPanelTab("program")}
          >
            1. Program Kokurikuler &amp; 8 DPL ({filledCount}/{allClassStudents.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={panelTab === "habits"}
            className={`subtab-btn ${panelTab === "habits" ? "active" : ""}`}
            onClick={() => setPanelTab("habits")}
          >
            2. Pemantauan 7 KAIH K1–K7 ({filledHabitsStudents}/{allClassStudents.length})
          </button>
        </div>
      </div>}

      {panelTab === "empowerment" ? (
        <>
          <section className="card">
            <div className="card-heading">
              <div>
                <h2>Pemberdayaan sesuai Dapodik</h2>
                <p>
                  Pilih rombel untuk melihat pembelajaran semester {semester}. Tiap warga belajar dinilai terhadap Tujuan
                  Pembelajaran yang sama, sehingga catatan capaian terbaca sebagai satu kesan utuh — bukan sekadar deretan
                  angka. Nilai dan deskripsi disusun di menu Input Nilai: selama masih draf, perubahan langsung terlihat di
                  sini; setelah rapor diterbitkan, teks yang tercetak tetap mengikuti isi saat penerbitan.
                </p>
              </div>
            </div>

            <div className="grade-selectors">
              <label>Rombel pemberdayaan
                <select value={effectiveClassId} onChange={e => setClassroom(e.target.value)}>
                  {!activeClasses.length && <option value="">Belum ada rombel aktif</option>}
                  {activeClasses.map(c => <option key={c.id} value={c.id}>{c.name} · Paket {c.program}</option>)}
                </select>
              </label>
              <span>
                {selectedClass
                  ? `${empowermentSubjects.length} kegiatan · ${allClassStudents.length} warga belajar`
                  : "Pilih rombel untuk memuat kegiatannya"}
              </span>
            </div>

            {selectedClass && (
              <div className="grade-context-bar" style={{ margin: "0 18px 18px" }}>
                <div className="grade-context-meta">
                  <span>Rombel: <strong>{selectedClass.name}</strong></span>
                  <span>Paket: <strong>{selectedClass.program}</strong></span>
                  <span>Kegiatan: <strong>{empowermentSubjects.length}</strong></span>
                  <span>Tujuan Pembelajaran: <strong>{Array.from(objectivesBySubject.values()).reduce((n, list) => n + list.length, 0)}</strong></span>
                  <span>Nilai terisi: <strong>{totalGradeCells ? `${filledGradeCells}/${totalGradeCells}` : "—"}</strong></span>
                </div>
              </div>
            )}
          </section>

          {!selectedClass && (
            <section className="card">
              <div className="empty"><p>Pilih rombel terlebih dahulu untuk memuat kegiatan pemberdayaannya.</p></div>
            </section>
          )}

          {selectedClass && !empowermentSubjects.length && (
            <section className="card">
              <div className="empty">
                <p>
                  Belum ada mapel pemberdayaan Dapodik yang digunakan di rombel ini. Periksa hasil sinkronisasi pembelajaran
                  dan mapping kelas, lalu pastikan kelompok rapornya bernama <strong>Pemberdayaan</strong>.
                </p>
              </div>
            </section>
          )}

          {empowermentSubjects.length > 0 && !allClassStudents.length && (
            <section className="card">
              <div className="empty"><p>Rombel ini belum memiliki warga belajar, sehingga belum ada yang bisa dinilai.</p></div>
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
                    <h3>{subject.reportName || subject.name}</h3>
                    <p>
                      {scored} dari {allClassStudents.length} warga belajar sudah dinilai · {objectives.length} Tujuan
                      Pembelajaran · semester {semester}
                    </p>
                  </div>
                  {canOpen && (
                    <button type="button" className="button primary" onClick={() => onOpenGrades!(effectiveClassId, subject.id)}>
                      Buka input nilai pemberdayaan
                    </button>
                  )}
                </div>

                {objectives.length ? (
                  <div className="tp-legend-bar" style={{ margin: "0 18px 14px" }}>
                    <div className="tp-legend-head">
                      <strong>Tujuan Pembelajaran ({objectives.length}):</strong>
                      <span className="muted">Menjadi rujukan kolom catatan capaian di bawah.</span>
                    </div>
                    <div className="tp-legend-items">
                      {objectives.map(o => (
                        <div key={o.id} className="tp-legend-pill" title={o.criterion ? `Kriteria: ${o.criterion}` : o.description}>
                          <code>{o.code}</code>
                          <span>{o.description}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="field-note" style={{ margin: "0 18px 14px" }}>
                    <Sparkles size={15} />
                    <span>
                      Kegiatan ini belum memiliki Tujuan Pembelajaran. Susun TP lewat menu Perencanaan Penilaian agar
                      catatan capaian tiap warga belajar bisa dirujuk secara tepat.
                    </span>
                  </div>
                )}

                {allClassStudents.length ? (
                  <div className="table-scroll">
                    <table className="responsive-table ta-table">
                      <thead>
                        <tr>
                          <th style={{ width: 48 }}>No</th>
                          <th>Warga belajar</th>
                          <th style={{ width: 112 }}>Nilai</th>
                          <th style={{ width: 240 }}>Tujuan Pembelajaran</th>
                          <th>Catatan capaian</th>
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
                            <td data-label="Warga belajar">
                              <span className="ta-user-name">{s.name}</span>
                              <small className="cell-sub">{s.nisn || s.nis || ""}</small>
                            </td>
                            <td data-label="Nilai">
                              {grade?.score != null ? <strong>{grade.score}</strong> : <span className="muted">Belum dinilai</span>}
                            </td>
                            <td data-label="Tujuan Pembelajaran">
                              {!grade && <span className="muted">Belum dinilai</span>}
                              {grade && !achieved.length && !improving.length && <span className="muted">Belum dipetakan</span>}
                              {!!achieved.length && (
                                <div style={{ display: "flex", flexWrap: "wrap", gap: 5, alignItems: "center" }}>
                                  <span className="badge green">Tercapai</span>
                                  {achieved.map(o => <span key={o.id} className="badge blue" title={o.description}>{o.code}</span>)}
                                </div>
                              )}
                              {!!improving.length && (
                                <div style={{ display: "flex", flexWrap: "wrap", gap: 5, alignItems: "center", marginTop: 5 }}>
                                  <span className="badge amber">Pendampingan</span>
                                  {improving.map(o => <span key={o.id} className="badge amber" title={o.description}>{o.code}</span>)}
                                </div>
                              )}
                            </td>
                            <td data-label="Catatan capaian" className="description-cell">
                              {savedNote ? savedNote
                                : previewNote ? (
                                  <span className="muted">
                                    <span className="badge neutral" style={{ marginRight: 6 }}>Belum disimpan</span>
                                    {previewNote}
                                  </span>
                                ) : <span className="muted">Belum ada catatan</span>}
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
          <div className="card-heading">
            <div>
              <h2>Pemantauan 7 Kebiasaan Anak Indonesia Hebat (K1–K7)</h2>
              <p>Rombel: <strong>{selectedClass?.name || "Pilih rombel"}</strong>. Skala opsional: <strong>SB</strong> Sangat Baik, <strong>B</strong> Baik, <strong>MB</strong> Mulai Berkembang, <strong>PB</strong> Perlu Bimbingan, <strong>BT</strong> Belum Teramati. <strong>BT</strong> tidak masuk nilai akademik.</p>
            </div>
            <div className="button-group">
              {canEdit && changedRecords.length > 0 && (
                <button type="button" className="button primary" disabled={busy} onClick={() => void saveAll()}>
                  <Check size={15} />Simpan ({changedRecords.length})
                </button>
              )}
            </div>
          </div>

          <div className="users-toolbar">
            <div className="users-toolbar-left">
              <label style={{ margin: 0, fontSize: 11, color: "var(--muted)", fontWeight: 600 }}>Rombel
                <select
                  aria-label="Pilih rombel 7 KAIH"
                  className="users-class-select"
                  value={effectiveClassId}
                  onChange={e => { setClassroom(e.target.value); setSearch(""); }}
                  style={{ marginTop: 4 }}
                >
                  {activeClasses.map(c => <option key={c.id} value={c.id}>{c.name} · Paket {c.program}</option>)}
                  {!activeClasses.length && <option value="">Belum ada rombel aktif</option>}
                </select>
              </label>
              {canEdit && (
                <div style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
                  <label style={{ margin: 0, fontSize: 11, color: "var(--muted)", fontWeight: 600 }}>Isi cepat (kosong saja)
                    <select
                      aria-label="Skala default pengisian cepat 7 KAIH"
                      className="users-size-select"
                      value={defaultHabitRating}
                      onChange={e => setDefaultHabitRating(e.target.value as HabitRating)}
                      style={{ marginTop: 4 }}
                    >
                      {habitRatings.map(r => <option key={r} value={r}>{r} — {HABIT_RATING_LABELS[r]}</option>)}
                    </select>
                  </label>
                  <button type="button" className="button tiny secondary" disabled={busy || !editableStudentsCount} onClick={fillEmptyHabits}>
                    <Wand2 size={13} />Terapkan
                  </button>
                </div>
              )}
            </div>
            <div className="users-toolbar-right">
              <div className="search-field users-search">
                <Search size={15} />
                <input
                  aria-label="Cari siswa 7 KAIH"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Cari nama atau NISN…"
                />
              </div>
            </div>
          </div>

          <div style={{ margin: "0 18px 12px", padding: "10px 12px", border: "1px solid var(--border)", borderRadius: 10, background: "var(--surface-alt)", display: "grid", gap: 8 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: ".03em" }}>Legenda Kebiasaan</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 6, fontSize: 12 }}>
              {HABITS_7KAIH.map(h => <div key={h.code} style={{ color: "var(--text)" }}><strong style={{ color: "var(--primary)" }}>{h.code}</strong> <span style={{ color: "var(--muted)" }}>{h.label}</span></div>)}
            </div>
          </div>

          {filteredStudents.length > 0 ? (
            <>
              <div className="table-scroll">
                <table className="responsive-table ta-table">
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
      {/* Alur 3 Tahap */}
      <section className="cocur-stepper card" aria-label="Tahapan pengisian kokurikuler">
        <div className={`cocur-step ${step1Done ? "is-done" : "is-active"}`}>
          <span className="cocur-step-num">{step1Done ? <Check size={14} /> : "1"}</span>
          <div>
            <strong>1. Pilih Rombel &amp; Tema</strong>
            <small>{selectedClass ? `${selectedClass.name} · ${activeModeLabel}` : "Pilih rombel aktif"}</small>
          </div>
        </div>
        <div className={`cocur-step ${step2Done ? "is-done" : step1Done ? "is-active" : ""}`}>
          <span className="cocur-step-num">{step2Done ? <Check size={14} /> : "2"}</span>
          <div>
            <strong>2. Fokus Dimensi &amp; Generate</strong>
            <small>{focusDims.length} dimensi · awal {defaultLevel}</small>
          </div>
        </div>
        <div className={`cocur-step ${step3Done ? "is-done" : filledCount > 0 ? "is-active" : ""}`}>
          <span className="cocur-step-num">{step3Done ? <Check size={14} /> : "3"}</span>
          <div>
            <strong>3. Tinjau &amp; Simpan Rapor</strong>
            <small>
              {changedRecords.length > 0
                ? `${changedRecords.length} perubahan belum disimpan`
                : `${filledCount}/${allClassStudents.length} siswa terisi`}
            </small>
          </div>
        </div>
      </section>

      {/* Tahap 1 & 2: Pengaturan Tema, Dimensi & Generate */}
      <section className="card">
        <div className="card-heading">
          <div>
            <h2>Pengaturan Kokurikuler · Semester {semester}</h2>
            <p>Acuan Permendikdasmen No. 13/2025 · otomatis tampil pada bagian <strong>B. Kokurikuler</strong> Cetak Rapor</p>
          </div>
          <div className="button-group">
            {canEdit && changedRecords.length > 0 && (
              <button type="button" className="button primary" disabled={busy} onClick={() => void saveAll()}>
                <Check size={15} />Simpan ({changedRecords.length})
              </button>
            )}
            <button
              type="button"
              className="button secondary"
              onClick={() => setSetupExpanded(v => !v)}
              aria-expanded={setupExpanded}
            >
              {setupExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              {setupExpanded ? "Ringkas" : "Ubah Tema & Dimensi"}
            </button>
          </div>
        </div>

        {setupExpanded && (
          <div className="cocur-setup-body">
            {/* Tahap 1 */}
            <div className="cocur-stage">
              <div className="cocur-stage-head">
                <span className="cocur-stage-badge">Tahap 1</span>
                <div>
                  <h3>Pilih Rombel &amp; Tema Kegiatan</h3>
                  <p>Tentukan kelas sasaran serta bentuk kegiatan kokurikuler pada semester ini.</p>
                </div>
              </div>

              <div className="cocur-stage-grid">
                <label>
                  Rombongan Belajar
                  <select value={effectiveClassId} onChange={e => { setClassroom(e.target.value); setSearch(""); setStatusFilter("all"); }}>
                    {activeClasses.map(c => <option key={c.id} value={c.id}>{c.name} · Paket {c.program}</option>)}
                    {!activeClasses.length && <option value="">Belum ada rombel aktif</option>}
                  </select>
                </label>

                <div className="cocur-mode-field">
                  <span className="cocur-field-label">Bentuk Kegiatan (BSKAP 2025)</span>
                  <div className="cocur-mode-grid" role="radiogroup" aria-label="Bentuk kegiatan kokurikuler">
                    {MODE_OPTIONS.map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={mode === opt.id}
                        className={`cocur-mode-card ${mode === opt.id ? "active" : ""}`}
                        onClick={() => handleSelectMode(opt.id)}
                      >
                        <strong>{opt.title}</strong>
                        <small>{opt.desc}</small>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {mode !== "mandiri" ? (
                <label style={{ marginTop: 12 }}>
                  Tema Kokurikuler
                  <select value={presetId} onChange={e => handleSelectPreset(e.target.value)}>
                    {modePresets.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
                  </select>
                  {activePreset && (
                    <small className="cocur-theme-preview">Fokus kegiatan: {activePreset.summary}.</small>
                  )}
                </label>
              ) : (
                <div className="form-grid" style={{ marginTop: 12 }}>
                  <label>
                    Judul Tema Mandiri PKBM
                    <input value={customTitle} onChange={e => setCustomTitle(e.target.value)} placeholder="Contoh: Projek Pengolahan Produk Lokal & Pemasaran Digital" />
                  </label>
                  <label>
                    Ringkasan Aktivitas (opsional)
                    <input value={customSummary} onChange={e => setCustomSummary(e.target.value)} placeholder="Contoh: merancang kemasan produk, menghitung biaya, dan presentasi karya" />
                  </label>
                </div>
              )}
            </div>

            {/* Tahap 2 */}
            <div className="cocur-stage">
              <div className="cocur-stage-head">
                <span className="cocur-stage-badge">Tahap 2</span>
                <div>
                  <h3>Fokus 8 Dimensi Profil Lulusan &amp; Generate Otomatis</h3>
                  <p>Pilih dimensi yang dinilai ({focusDims.length} dipilih), tentukan capaian awal, lalu generate draf narasi kelas.</p>
                </div>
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
                      {selected && <Check size={13} />}
                      <span>{SHORT_DIM_LABEL[dim] || dim}</span>
                    </button>
                  );
                })}
              </div>

              <div className="cocur-generate-bar">
                <label className="cocur-level-select">
                  Capaian Awal Default
                  <select value={defaultLevel} onChange={e => setDefaultLevel(e.target.value as typeof defaultLevel)}>
                    <option value="Konsisten">Konsisten (Berkembang Sangat Baik)</option>
                    <option value="Mandiri">Mandiri (Cakap)</option>
                    <option value="Dengan bimbingan">Dengan bimbingan (Berkembang)</option>
                  </select>
                </label>

                {canEdit && (
                  <div className="cocur-generate-action">
                    <button
                      type="button"
                      className="button primary"
                      disabled={busy || !resolvedTitle || !editableStudentsCount}
                      onClick={generateForClass}
                    >
                      <Wand2 size={15} />Generate ke Seluruh Kelas ({editableStudentsCount})
                    </button>
                    {lockedStudentsCount > 0 && (
                      <small className="muted">{lockedStudentsCount} siswa terkunci (rapor terbit) tidak diubah.</small>
                    )}
                  </div>
                )}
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

        {isPeriodLocked && (
          <div className="field-note" style={{ margin: "0 18px 12px", color: "#92400e", borderColor: "#f59e0b66", background: "#fffbeb" }}>
            <Lock size={15} />
            <span><strong>Periode input ditutup:</strong> {data.gradingLock?.note || "Administrator sedang mengunci pengisian data."}</span>
          </div>
        )}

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
                          <span className="ta-pill with-dot neutral"><Lock size={11} />Terkunci</span>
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
    </div>
  );
}
