"use client";
import { useEffect, useMemo, useState } from "react";
import {
  BookOpen, CalendarCheck, Check, Download, ExternalLink,
  Eye, FileText, FolderOpen, Globe, Link2, Pencil, Plus, RefreshCw, Save, Search, Sparkles, Trash2, Users, X
} from "lucide-react";
import type { AttendanceSession, AttendanceStatus, Boot, Classroom, LearningMedia, LearningMediaType, LessonPlan, MediaAttachment, Objective, Student, Subject } from "@/lib/types";
import { dimensions as ALL_DIMENSIONS } from "@/lib/access";
import { canTeach, mappedSubjects, matchesObjectivePhase } from "@/lib/domain";

type TeachingTab = "plans" | "attendance" | "media";
type AttendanceSubTab = "sessions" | "recap";
type PlanFormSection = "core" | "design" | "experience" | "assessment";

const MEDIA_TYPES: LearningMediaType[] = ["Video", "Dokumen/PDF", "Presentasi", "Tautan Web", "LKPD/Latihan", "Audio/Gambar"];

const SHORT_DIM: Record<string, string> = {
  "Keimanan dan ketakwaan terhadap Tuhan Yang Maha Esa": "Keimanan & Takwa",
  "Kewargaan": "Kewargaan",
  "Penalaran kritis": "Penalaran Kritis",
  "Kreativitas": "Kreativitas",
  "Kolaborasi": "Kolaborasi",
  "Kemandirian": "Kemandirian",
  "Kesehatan": "Kesehatan",
  "Komunikasi": "Komunikasi"
};

function subjectTitle(s: Subject) {
  return (s.reportName || "").trim() || s.name;
}

function emptyPlanDraft(classroomId: string, subjectId: string, semester: string): Omit<LessonPlan, "id" | "version" | "updatedAt" | "teacherId"> {
  return {
    classroomId,
    subjectId,
    semester,
    title: "",
    meetingCount: 2,
    durationJp: 4,
    learningMode: "Tatap Muka",
    objectiveIds: [],
    dimensions: ["Penalaran kritis", "Kemandirian", "Komunikasi"],
    studentReadiness: "",
    materialCharacteristics: "",
    pedagogicalPractice: "Pembelajaran berbasis proyek (PjBL) & diskusi kontekstual pendidikan kesetaraan",
    learningPartnership: "Kolaborasi tutor, warga belajar, orang tua/keluarga, dan lingkungan komunitas/kerja sekitar",
    learningEnvironment: "Ruang belajar PKBM yang inklusif, fleksibel, dan mendukung eksplorasi aktif (luring/daring)",
    digitalTools: "Modul digital kesetaraan, presentasi interaktif, dan perangkat gawai warga belajar",
    openingActivities: "",
    understandActivities: "",
    applyActivities: "",
    reflectActivities: "",
    closingActivities: "",
    diagnosticAssessment: "",
    formativeAssessment: "",
    summativeAssessment: "",
    lkpdNotes: "",
    readingMaterials: "",
    rubricNotes: "",
    reflectionNotes: "",
    mediaItems: [] as MediaAttachment[]
  };
}

function generateDraftFromObjectives(
  classroom: Classroom,
  subject: Subject,
  selectedObjectives: Objective[]
): Partial<Omit<LessonPlan, "id" | "version" | "updatedAt" | "teacherId">> {
  const sName = subjectTitle(subject);
  const tpSummary = selectedObjectives.map(o => `${o.code}: ${o.description}`).join("\n");
  const mainTitle = selectedObjectives[0]?.description
    ? selectedObjectives[0].description.replace(/\.$/, "").slice(0, 95)
    : `Pembelajaran ${sName} Paket ${classroom.program}`;
  const hasReflect = selectedObjectives.some(o => o.experience === "Merefleksi");
  const hasApply = selectedObjectives.some(o => o.experience === "Mengaplikasi");

  return {
    title: mainTitle,
    dimensions: [
      "Penalaran kritis",
      ...(hasApply ? ["Kreativitas", "Kolaborasi"] : ["Kemandirian"]),
      ...(hasReflect ? ["Komunikasi"] : ["Kewargaan"])
    ],
    studentReadiness: `Warga belajar Paket ${classroom.program} (${classroom.name}, Fase ${classroom.phase}) memiliki latar belakang usia, pengalaman kerja, dan gaya belajar beragam. Pemetaan awal dilakukan melalui tanya jawab kontekstual terkait pengalaman sehari-hari pada materi ${sName}.`,
    materialCharacteristics: `Materi ${sName} (${subject.skk} SKK) bersifat aplikatif dan relevan dengan kebutuhan hidup warga belajar kesetaraan, mencakup pemahaman konsep dasar hingga penerapan nyata pada lingkungan keluarga dan masyarakat.`,
    openingActivities: `1. Tutor menyapa warga belajar, berdoa bersama, dan mengecek kehadiran serta kesiapan belajar (berkesadaran/mindful).\n2. Apersepsi mengaitkan pengalaman nyata warga belajar dengan topik "${mainTitle}".\n3. Menyampaikan Tujuan Pembelajaran (${selectedObjectives.map(o => o.code).join(", ")}) dan manfaatnya dalam kehidupan sehari-hari.`,
    understandActivities: `1. Warga belajar menggali konsep utama terkait:\n${tpSummary}\n2. Tutor memfasilitasi bahan bacaan/studi kasus kontekstual dengan bahasa yang mudah dipahami dan menggembirakan (joyful).\n3. Warga belajar berdiskusi mengidentifikasi poin kunci dan mengajukan pertanyaan kritis.`,
    applyActivities: `1. Warga belajar menerapkan konsep yang dipelajari melalui latihan kontekstual / studi kasus / proyek mini secara individu maupun kelompok (bermakna/meaningful).\n2. Tutor mendampingi secara diferensiatif sesuai kecepatan belajar masing-masing warga belajar.\n3. Warga belajar mempresentasikan atau membagikan hasil penerapan di depan kelas/forum tutorial.`,
    reflectActivities: `1. Warga belajar menuliskan atau menyampaikan refleksi pribadi: hal baru yang dipahami, tantangan yang dihadapi, dan rencana penerapannya di kehidupan nyata.\n2. Tutor dan warga belajar saling memberikan umpan balik konstruktif untuk penguatan regulasi diri.`,
    closingActivities: `1. Tutor bersama warga belajar menyimpulkan inti pembelajaran.\n2. Menyampaikan tindak lanjut belajar mandiri / tugas tutorial berikutnya.\n3. Menutup kegiatan dengan apresiasi dan doa bersama.`,
    diagnosticAssessment: `Tanya jawab lisan singkat / kuis awal 3 pertanyaan pemantik untuk memetakan pemahaman awal warga belajar terhadap topik ${sName}.`,
    formativeAssessment: `Observasi keaktifan diskusi, lembar cek pemahaman pada tahap Memahami–Mengaplikasi–Merefleksi, serta umpan balik langsung selama proses tutorial.`,
    summativeAssessment: `Penilaian hasil karya / lembar kerja (LKPD) / tes uraian singkat yang mengukur ketercapaian TP (${selectedObjectives.map(o => o.code).join(", ")}).`,
    lkpdNotes: `LKPD berisi: (1) Studi kasus kontekstual, (2) Panduan langkah praktik/penerapan, dan (3) Lembar refleksi diri warga belajar.`,
    readingMaterials: `Modul Pendidikan Kesetaraan Paket ${classroom.program} Kemendikdasmen mata pelajaran ${sName}, bahan ajar tutor, serta sumber belajar kontekstual di lingkungan sekitar.`,
    rubricNotes: `Kriteria Ketercapaian Tujuan Pembelajaran (KKTP):\n- Perlu Bimbingan (<70): Belum menunjukkan penguasaan konsep inti, perlu pendampingan langsung.\n- Cakap (70–84): Mampu memahami dan menerapkan konsep sesuai TP dengan sedikit arahan.\n- Mahir (85–100): Mampu menerapkan secara mandiri, bernalar kritis, dan merefleksikan manfaatnya secara menyeluruh.`
  };
}

export function TeachingPanel({
  data,
  semester,
  activeClasses,
  activeStudents,
  activeSubjects,
  classroomId,
  subjectId,
  busy,
  setClassroom,
  setSubject,
  onSaveRecord,
  onDeleteRecord,
  onAct,
  onToast,
  scope = "all",
  initialTab,
  hideTabBar = false
}: {
  data: Boot;
  semester: string;
  activeClasses: Classroom[];
  activeStudents: Student[];
  activeSubjects: Subject[];
  classroomId: string;
  subjectId: string;
  busy: boolean;
  setClassroom: (id: string) => void;
  setSubject: (id: string) => void;
  onSaveRecord: (kind: "lessonPlans" | "attendanceSessions" | "learningMedia", body: Record<string, unknown>, msg?: string) => Promise<boolean>;
  onDeleteRecord: (kind: "lessonPlans" | "attendanceSessions" | "learningMedia", id: string, msg?: string) => Promise<boolean>;
  onAct: (payload: Record<string, unknown>, message?: string) => Promise<boolean>;
  onToast: (message: string, error?: boolean) => void;
  scope?: "all" | "planning" | "attendance";
  initialTab?: TeachingTab;
  hideTabBar?: boolean;
}) {
  const defaultTab: TeachingTab = initialTab || (scope === "attendance" ? "attendance" : "plans");
  const [tab, setTab] = useState<TeachingTab>(defaultTab);
  useEffect(() => {
    if (initialTab) setTab(initialTab);
    else if (scope === "attendance") setTab("attendance");
    else if (scope === "planning" && tab === "attendance") setTab("plans");
  }, [initialTab, scope]);
  const [attSubTab, setAttSubTab] = useState<AttendanceSubTab>("sessions");
  const [planSection, setPlanSection] = useState<PlanFormSection>("core");
  const [aiBusy, setAiBusy] = useState(false);
  const [attStudentSearch, setAttStudentSearch] = useState("");
  const [previewModal, setPreviewModal] = useState<{ title: string; htmlUrl: string; pdfUrl: string; docUrl: string } | null>(null);

  const isTeachingRole = ["tutor", "wali"].includes(data.user.role);
  const eligibleClasses = useMemo(() => {
    return activeClasses
      .filter(c => c.semester === semester)
      .filter(c => {
        if (!isTeachingRole) return true;
        if (c.waliId === data.user.id || c.tutorId === data.user.id) return true;
        return mappedSubjects(activeSubjects, c, data.classMappings[c.id]).some(s => canTeach(data.user, s, c, data.assignments));
      })
      .sort((a, b) => a.program.localeCompare(b.program) || a.name.localeCompare(b.name, "id", { numeric: true }));
  }, [activeClasses, activeSubjects, data.assignments, data.classMappings, data.user, isTeachingRole, semester]);

  const effectiveClassId = eligibleClasses.some(c => c.id === classroomId) ? classroomId : eligibleClasses[0]?.id || "";
  const selectedClass = eligibleClasses.find(c => c.id === effectiveClassId);

  const taughtSubjects = useMemo(() => {
    if (!selectedClass) return [] as Subject[];
    return mappedSubjects(activeSubjects, selectedClass, data.classMappings[selectedClass.id])
      .filter(s => s.semester === semester)
      .filter(s => !isTeachingRole || canTeach(data.user, s, selectedClass, data.assignments))
      .sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || subjectTitle(a).localeCompare(subjectTitle(b), "id"));
  }, [activeSubjects, data.assignments, data.classMappings, data.user, isTeachingRole, selectedClass, semester]);

  const classSubjects = useMemo(() => {
    if (tab !== "attendance") return taughtSubjects;
    if (!selectedClass) return [] as Subject[];
    return mappedSubjects(activeSubjects, selectedClass, data.classMappings[selectedClass.id])
      .filter(s => s.semester === semester)
      .filter(s => !isTeachingRole || selectedClass.waliId === data.user.id || canTeach(data.user, s, selectedClass, data.assignments))
      .sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || subjectTitle(a).localeCompare(subjectTitle(b), "id"));
  }, [activeSubjects, data.assignments, data.classMappings, data.user, isTeachingRole, selectedClass, semester, tab, taughtSubjects]);

  const effectiveSubjectId = classSubjects.some(s => s.id === subjectId) ? subjectId : classSubjects[0]?.id || "";
  const selectedSubject = classSubjects.find(s => s.id === effectiveSubjectId);
  const canManageSelectedSubjectPlan = Boolean(selectedClass && selectedSubject && (!isTeachingRole || canTeach(data.user, selectedSubject, selectedClass, data.assignments)));

  const classStudents = useMemo(() => (
    selectedClass
      ? activeStudents
          .filter(s => s.classroomId === selectedClass.id)
          .sort((a, b) => a.name.localeCompare(b.name, "id", { sensitivity: "base" }))
      : []
  ), [activeStudents, selectedClass]);

  const subjectObjectives = useMemo(() => {
    if (!selectedClass || !selectedSubject) return [] as Objective[];
    return data.objectives
      .filter(o => o.subjectId === selectedSubject.id && matchesObjectivePhase(o.phase, selectedClass.phase))
      .sort((a, b) => a.code.localeCompare(b.code, "id", { numeric: true }));
  }, [data.objectives, selectedClass, selectedSubject]);

  const scopedPlans = useMemo(() => (
    (data.lessonPlans || [])
      .filter(p => p.semester === semester && (!effectiveClassId || p.classroomId === effectiveClassId) && (!effectiveSubjectId || p.subjectId === effectiveSubjectId))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  ), [data.lessonPlans, effectiveClassId, effectiveSubjectId, semester]);

  const scopedSessions = useMemo(() => (
    (data.attendanceSessions || [])
      .filter(s => s.semester === semester && s.classroomId === effectiveClassId && (!effectiveSubjectId || s.subjectId === effectiveSubjectId || s.subjectId === ""))
      .sort((a, b) => b.date.localeCompare(a.date) || b.meetingNo - a.meetingNo)
  ), [data.attendanceSessions, effectiveClassId, effectiveSubjectId, semester]);

  const scopedMedia = useMemo(() => (
    (data.learningMedia || [])
      .filter(m => m.semester === semester && (!effectiveClassId || m.classroomId === effectiveClassId) && (!effectiveSubjectId || m.subjectId === effectiveSubjectId))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  ), [data.learningMedia, effectiveClassId, effectiveSubjectId, semester]);

  // Media Editor State
  const [mediaFormOpen, setMediaFormOpen] = useState(false);
  const [editingMediaId, setEditingMediaId] = useState<string | null>(null);
  const [editingMediaVersion, setEditingMediaVersion] = useState(0);
  const [mediaTypeFilter, setMediaTypeFilter] = useState<string>("ALL");
  const [mediaAiBusy, setMediaAiBusy] = useState(false);
  const [mediaAiItems, setMediaAiItems] = useState<{ type: LearningMediaType; title: string; description: string; url: string }[]>([]);
  const [mediaDraft, setMediaDraft] = useState<{
    title: string; type: LearningMediaType; url: string; description: string; lessonPlanId: string; publishedToStudent: boolean;
  }>({ title: "", type: "Video", url: "", description: "", lessonPlanId: "", publishedToStudent: true });

  function openNewMedia() {
    if (!canManageSelectedSubjectPlan) {
      onToast("Pilih rombel dan mata pelajaran yang Anda ampu terlebih dahulu.", true);
      return;
    }
    setEditingMediaId(null);
    setEditingMediaVersion(0);
    setMediaDraft({ title: "", type: "Video", url: "", description: "", lessonPlanId: scopedPlans[0]?.id || "", publishedToStudent: true });
    setMediaFormOpen(true);
  }

  function openEditMedia(m: LearningMedia) {
    setEditingMediaId(m.id);
    setEditingMediaVersion(m.version);
    setMediaDraft({
      title: m.title,
      type: m.type,
      url: m.url,
      description: m.description,
      lessonPlanId: m.lessonPlanId || "",
      publishedToStudent: m.publishedToStudent
    });
    setMediaFormOpen(true);
  }

  async function generateMediaAi() {
    if (!selectedClass || !selectedSubject) {
      onToast("Pilih rombel dan mata pelajaran terlebih dahulu.", true);
      return;
    }
    setMediaAiBusy(true);
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate-media",
          classroomId: selectedClass.id,
          subjectId: selectedSubject.id,
          lessonPlanId: mediaDraft.lessonPlanId || scopedPlans[0]?.id || "",
          topic: mediaDraft.title || scopedPlans[0]?.title || ""
        })
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Gagal membuat rekomendasi media AI.");
      setMediaAiItems(Array.isArray(body.items) ? body.items : []);
      onToast(body.note || "Rekomendasi media berhasil disusun AI.");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Gagal membuat rekomendasi media AI.", true);
    } finally {
      setMediaAiBusy(false);
    }
  }

  function applyMediaSuggestion(item: { type: LearningMediaType; title: string; description: string; url: string }) {
    setEditingMediaId(null);
    setEditingMediaVersion(0);
    setMediaDraft({
      title: item.title,
      type: item.type,
      url: item.url,
      description: item.description,
      lessonPlanId: scopedPlans[0]?.id || "",
      publishedToStudent: true
    });
    setMediaFormOpen(true);
  }

  async function saveAllMediaSuggestions() {
    if (!selectedClass || !selectedSubject || !mediaAiItems.length) return;
    let savedCount = 0;
    for (const item of mediaAiItems) {
      const ok = await onSaveRecord(
        "learningMedia",
        {
          classroomId: selectedClass.id,
          subjectId: selectedSubject.id,
          semester,
          lessonPlanId: scopedPlans[0]?.id || "",
          title: item.title,
          type: item.type,
          url: item.url,
          description: item.description,
          publishedToStudent: true
        },
        undefined
      );
      if (ok) savedCount++;
    }
    if (savedCount > 0) {
      onToast(`${savedCount} media pembelajaran rekomendasi AI ditambahkan.`);
      setMediaAiItems([]);
    }
  }

  async function toggleMediaPublish(m: LearningMedia) {
    await onSaveRecord(
      "learningMedia",
      {
        id: m.id,
        version: m.version,
        classroomId: m.classroomId,
        subjectId: m.subjectId,
        semester: m.semester,
        lessonPlanId: m.lessonPlanId || "",
        title: m.title,
        type: m.type,
        url: m.url,
        description: m.description,
        publishedToStudent: !m.publishedToStudent
      },
      !m.publishedToStudent ? "Media dibagikan ke Portal Siswa." : "Media diubah ke Internal."
    );
  }

  async function saveMedia(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedClass || !selectedSubject) return;
    if (!mediaDraft.title.trim() || !/^https?:\/\/.+/i.test(mediaDraft.url.trim())) {
      onToast("Judul dan tautan media (diawali http:// atau https://) wajib diisi.", true);
      return;
    }
    const ok = await onSaveRecord(
      "learningMedia",
      {
        classroomId: selectedClass.id,
        subjectId: selectedSubject.id,
        semester,
        title: mediaDraft.title.trim(),
        type: mediaDraft.type,
        url: mediaDraft.url.trim(),
        description: mediaDraft.description.trim(),
        lessonPlanId: mediaDraft.lessonPlanId || undefined,
        publishedToStudent: mediaDraft.publishedToStudent,
        ...(editingMediaId ? { id: editingMediaId, version: editingMediaVersion } : {})
      },
      editingMediaId ? "Media pembelajaran diperbarui." : "Media pembelajaran disimpan."
    );
    if (ok) {
      setMediaFormOpen(false);
      setEditingMediaId(null);
    }
  }

  // Lesson Plan Editor State
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [editingPlanVersion, setEditingPlanVersion] = useState<number>(0);
  const [planFormOpen, setPlanFormOpen] = useState(false);
  const [planDraft, setPlanDraft] = useState(() => emptyPlanDraft(effectiveClassId, effectiveSubjectId, semester));

  function openNewPlan() {
    if (!selectedClass || !selectedSubject) {
      onToast("Pilih rombel dan mata pelajaran terlebih dahulu.", true);
      return;
    }
    const base = emptyPlanDraft(selectedClass.id, selectedSubject.id, semester);
    if (subjectObjectives.length) {
      base.objectiveIds = [subjectObjectives[0].id];
    }
    setEditingPlanId(null);
    setEditingPlanVersion(0);
    setPlanSection("core");
    setPlanDraft(base);
    setPlanFormOpen(true);
  }

  function openEditPlan(plan: LessonPlan) {
    setEditingPlanId(plan.id);
    setEditingPlanVersion(plan.version);
    setPlanSection("core");
    setPlanDraft({
      classroomId: plan.classroomId,
      subjectId: plan.subjectId,
      semester: plan.semester,
      title: plan.title,
      meetingCount: plan.meetingCount,
      durationJp: plan.durationJp,
      learningMode: plan.learningMode,
      objectiveIds: [...plan.objectiveIds],
      dimensions: [...plan.dimensions],
      studentReadiness: plan.studentReadiness,
      materialCharacteristics: plan.materialCharacteristics,
      pedagogicalPractice: plan.pedagogicalPractice,
      learningPartnership: plan.learningPartnership,
      learningEnvironment: plan.learningEnvironment,
      digitalTools: plan.digitalTools,
      openingActivities: plan.openingActivities,
      understandActivities: plan.understandActivities,
      applyActivities: plan.applyActivities,
      reflectActivities: plan.reflectActivities,
      closingActivities: plan.closingActivities,
      diagnosticAssessment: plan.diagnosticAssessment,
      formativeAssessment: plan.formativeAssessment,
      summativeAssessment: plan.summativeAssessment,
      lkpdNotes: plan.lkpdNotes,
      readingMaterials: plan.readingMaterials,
      rubricNotes: plan.rubricNotes,
      reflectionNotes: plan.reflectionNotes || "",
      mediaItems: [...(plan.mediaItems || [])]
    });
    setPlanFormOpen(true);
  }

  function autoFillFromTp() {
    if (!selectedClass || !selectedSubject) return;
    const chosen = subjectObjectives.filter(o => planDraft.objectiveIds.includes(o.id));
    if (!chosen.length) {
      onToast("Centang minimal 1 Tujuan Pembelajaran (TP) terlebih dahulu.", true);
      return;
    }
    const generated = generateDraftFromObjectives(selectedClass, selectedSubject, chosen);
    setPlanDraft(prev => ({ ...prev, ...generated }));
    onToast("Draf RPP Pembelajaran Mendalam berhasil diisi otomatis dari TP terpilih.");
  }

  async function generatePlanWithAi() {
    if (!selectedClass || !selectedSubject) return;
    setAiBusy(true);
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate-lesson-plan",
          classroomId: selectedClass.id,
          subjectId: selectedSubject.id,
          title: planDraft.title,
          durationJp: planDraft.durationJp,
          meetingCount: planDraft.meetingCount,
          learningMode: planDraft.learningMode,
          objectiveIds: planDraft.objectiveIds
        })
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Gagal menyusun RPP dengan AI.");
      if (body.draft) {
        setPlanDraft(prev => ({
          ...prev,
          ...body.draft
        }));
      }
      onToast(body.note || "Draf RPP lengkap berhasil disusun AI.");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Gagal menyusun RPP dengan AI.", true);
    } finally {
      setAiBusy(false);
    }
  }

  async function savePlan(e: React.FormEvent) {
    e.preventDefault();
    if (!planDraft.objectiveIds.length) {
      onToast("Pilih minimal 1 Tujuan Pembelajaran (TP) acuan.", true);
      setPlanSection("core");
      return;
    }
    if (!planDraft.title.trim()) {
      onToast("Judul/Topik rencana pembelajaran wajib diisi.", true);
      setPlanSection("core");
      return;
    }
    const ok = await onSaveRecord(
      "lessonPlans",
      {
        ...planDraft,
        ...(editingPlanId ? { id: editingPlanId, version: editingPlanVersion } : {})
      },
      editingPlanId ? "Rencana pembelajaran berhasil diperbarui." : "Rencana pembelajaran berhasil disimpan."
    );
    if (ok) {
      setPlanFormOpen(false);
      setEditingPlanId(null);
    }
  }

  // Attendance Session Editor State
  const [attFormOpen, setAttFormOpen] = useState(false);
  const [editingAttId, setEditingAttId] = useState<string | null>(null);
  const [editingAttVersion, setEditingAttVersion] = useState<number>(0);
  const [attDate, setAttDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [attMeetingNo, setAttMeetingNo] = useState(1);
  const [attTopic, setAttTopic] = useState("");
  const [attLessonPlanId, setAttLessonPlanId] = useState("");
  const [attNotes, setAttNotes] = useState("");
  const [attRecords, setAttRecords] = useState<Record<string, { status: AttendanceStatus; note?: string }>>({});

  function openNewSession() {
    if (!selectedClass) {
      onToast("Pilih rombel terlebih dahulu.", true);
      return;
    }
    const nextNo = scopedSessions.length ? Math.max(...scopedSessions.map(s => s.meetingNo)) + 1 : 1;
    const initRecs: Record<string, { status: AttendanceStatus; note?: string }> = {};
    for (const st of classStudents) initRecs[st.id] = { status: "H", note: "" };
    setEditingAttId(null);
    setEditingAttVersion(0);
    setAttDate(new Date().toISOString().slice(0, 10));
    setAttMeetingNo(nextNo);
    setAttTopic(scopedPlans[0]?.title || "");
    setAttLessonPlanId(scopedPlans[0]?.id || "");
    setAttNotes("");
    setAttStudentSearch("");
    setAttRecords(initRecs);
    setAttFormOpen(true);
  }

  function openEditSession(ses: AttendanceSession) {
    const initRecs: Record<string, { status: AttendanceStatus; note?: string }> = {};
    for (const st of classStudents) {
      initRecs[st.id] = ses.records[st.id] ? { ...ses.records[st.id] } : { status: "H", note: "" };
    }
    setEditingAttId(ses.id);
    setEditingAttVersion(ses.version);
    setAttDate(ses.date);
    setAttMeetingNo(ses.meetingNo);
    setAttTopic(ses.topic);
    setAttLessonPlanId(ses.lessonPlanId || "");
    setAttNotes(ses.notes || "");
    setAttStudentSearch("");
    setAttRecords(initRecs);
    setAttFormOpen(true);
  }

  function setAllStatus(status: AttendanceStatus) {
    const next: Record<string, { status: AttendanceStatus; note?: string }> = {};
    for (const st of classStudents) next[st.id] = { status, note: attRecords[st.id]?.note || "" };
    setAttRecords(next);
  }

  async function saveSession(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedClass) return;
    if (!attTopic.trim()) {
      onToast("Materi / topik pertemuan wajib diisi.", true);
      return;
    }
    const ok = await onSaveRecord(
      "attendanceSessions",
      {
        classroomId: selectedClass.id,
        subjectId: effectiveSubjectId || "",
        semester,
        date: attDate,
        meetingNo: attMeetingNo,
        topic: attTopic.trim(),
        lessonPlanId: attLessonPlanId || undefined,
        notes: attNotes.trim() || undefined,
        records: attRecords,
        ...(editingAttId ? { id: editingAttId, version: editingAttVersion } : {})
      },
      editingAttId ? "Absensi pertemuan berhasil diperbarui." : "Absensi pertemuan berhasil disimpan."
    );
    if (ok) {
      setAttFormOpen(false);
      setEditingAttId(null);
    }
  }

  const recapRows = useMemo(() => classStudents.map(st => {
    let h = 0; let s = 0; let i = 0; let a = 0;
    for (const ses of scopedSessions) {
      const rec = ses.records[st.id];
      if (!rec) continue;
      if (rec.status === "H") h++;
      else if (rec.status === "S") s++;
      else if (rec.status === "I") i++;
      else if (rec.status === "A") a++;
    }
    const total = h + s + i + a;
    const pct = total ? Math.round((h / total) * 100) : 0;
    return { student: st, h, s, i, a, total, pct };
  }), [classStudents, scopedSessions]);

  const filteredAttStudents = useMemo(() => {
    const q = attStudentSearch.trim().toLowerCase();
    if (!q) return classStudents;
    return classStudents.filter(st => `${st.name} ${st.nisn}`.toLowerCase().includes(q));
  }, [attStudentSearch, classStudents]);

  const filteredMedia = useMemo(
    () => scopedMedia.filter(m => mediaTypeFilter === "ALL" || m.type === mediaTypeFilter),
    [mediaTypeFilter, scopedMedia]
  );

  const canSyncHomeroom = Boolean(
    selectedClass && (data.user.role === "admin" || data.user.role === "kepala" || selectedClass.waliId === data.user.id)
  );
  const attDocQuery = `type=attendance&classroom=${encodeURIComponent(effectiveClassId)}&subject=${encodeURIComponent(effectiveSubjectId)}`;

  return (
    <section className="card">
      {/* 1. Compact Single-Row Control Bar */}
      <div className="tch-bar">
        <div className="tch-bar-left">
          <select
            aria-label="Pilih Rombel"
            value={effectiveClassId}
            onChange={e => { setClassroom(e.target.value); setPlanFormOpen(false); setAttFormOpen(false); setMediaFormOpen(false); }}
          >
            {eligibleClasses.map(c => <option key={c.id} value={c.id}>{c.name} · Paket {c.program}</option>)}
            {!eligibleClasses.length && <option value="">Belum ada rombel aktif</option>}
          </select>
          <select
            aria-label="Pilih Mata Pelajaran"
            value={effectiveSubjectId}
            onChange={e => { setSubject(e.target.value); setPlanFormOpen(false); setAttFormOpen(false); setMediaFormOpen(false); }}
          >
            {classSubjects.map(s => <option key={s.id} value={s.id}>{subjectTitle(s)}</option>)}
            {!classSubjects.length && <option value="">Semua / Harian Rombel</option>}
          </select>
          <span className="tch-meta-pill">
            <strong>{subjectObjectives.length}</strong> TP · <strong>{scopedPlans.length}</strong> RPP · <strong>{scopedSessions.length}</strong> Sesi · <strong>{scopedMedia.length}</strong> Media
          </span>
        </div>

        <div className="tch-bar-right">
          {tab === "plans" && (
            <button type="button" className="button tiny primary" disabled={!canManageSelectedSubjectPlan} onClick={openNewPlan}>
              <Plus size={14} />Buat RPP
            </button>
          )}
          {tab === "attendance" && (
            <>
              <button type="button" className="button tiny primary" disabled={!selectedClass} onClick={openNewSession}>
                <Plus size={14} />Catat Pertemuan
              </button>
              {selectedClass && scopedSessions.length > 0 && (
                <>
                  <a className="button tiny secondary" href={`/api/teaching-doc?${attDocQuery}&format=doc`} title="Unduh rekap Word (.doc)">
                    <FileText size={13} />DOC
                  </a>
                  <a className="button tiny secondary" href={`/api/teaching-doc?${attDocQuery}&format=pdf`} title="Unduh rekap PDF">
                    <Download size={13} />PDF
                  </a>
                </>
              )}
            </>
          )}
          {tab === "media" && (
            <>
              <button type="button" className="button tiny secondary" disabled={!canManageSelectedSubjectPlan || mediaAiBusy || busy} onClick={() => void generateMediaAi()}>
                <Sparkles size={13} className={mediaAiBusy ? "spin" : ""} />{mediaAiBusy ? "Menyusun…" : "Rekomendasi AI"}
              </button>
              <button type="button" className="button tiny primary" disabled={!canManageSelectedSubjectPlan} onClick={openNewMedia}>
                <Plus size={14} />Tambah Media
              </button>
            </>
          )}
        </div>
      </div>

      {/* 2. Unified Tabs + Contextual Sub-Controls */}
      <div className="tch-tabs-row">
        {!hideTabBar ? (
          <div className="subtab-bar">
            {scope !== "attendance" && (
              <button type="button" className={`subtab-btn ${tab === "plans" ? "active" : ""}`} onClick={() => setTab("plans")}>
                <BookOpen size={14} />RPP ({scopedPlans.length})
              </button>
            )}
            {scope !== "planning" && (
              <button type="button" className={`subtab-btn ${tab === "attendance" ? "active" : ""}`} onClick={() => setTab("attendance")}>
                <CalendarCheck size={14} />Absensi &amp; Jurnal ({scopedSessions.length})
              </button>
            )}
            {scope !== "attendance" && (
              <button type="button" className={`subtab-btn ${tab === "media" ? "active" : ""}`} onClick={() => setTab("media")}>
                <FolderOpen size={14} />Media ({scopedMedia.length})
              </button>
            )}
          </div>
        ) : (
          <strong style={{ fontSize: 13 }}>
            {tab === "plans" ? `Rencana Pembelajaran (${scopedPlans.length})` : tab === "media" ? `Media Pembelajaran (${scopedMedia.length})` : `Jurnal & Presensi (${scopedSessions.length})`}
          </strong>
        )}

        {tab === "attendance" && (
          <div className="tch-sub-actions">
            <div className="users-filter-chips">
              <button type="button" className={`users-chip ${attSubTab === "sessions" ? "active" : ""}`} onClick={() => setAttSubTab("sessions")}>
                Pertemuan ({scopedSessions.length})
              </button>
              <button type="button" className={`users-chip ${attSubTab === "recap" ? "active" : ""}`} onClick={() => setAttSubTab("recap")}>
                Rekap Siswa ({classStudents.length})
              </button>
            </div>
            {canSyncHomeroom && scopedSessions.length > 0 && (
              <button
                type="button"
                className="button tiny secondary"
                disabled={busy}
                title="Salin total S/I/A dari pertemuan ke kehadiran rapor wali kelas"
                onClick={() => {
                  if (window.confirm(`Sinkronkan rekap S/I/A dari ${scopedSessions.length} pertemuan ke data kehadiran Wali Kelas untuk ${selectedClass?.name}?`)) {
                    void onAct({ action: "sync-attendance-homeroom", classroomId: effectiveClassId, subjectId: effectiveSubjectId }, "Rekap S/I/A berhasil disinkronkan ke data Wali Kelas.");
                  }
                }}
              >
                <RefreshCw size={12} />Sinkron Wali
              </button>
            )}
          </div>
        )}

        {tab === "media" && scopedMedia.length > 0 && (
          <div className="users-filter-chips">
            <button type="button" className={`users-chip ${mediaTypeFilter === "ALL" ? "active" : ""}`} onClick={() => setMediaTypeFilter("ALL")}>
              Semua ({scopedMedia.length})
            </button>
            {MEDIA_TYPES.map(t => {
              const cnt = scopedMedia.filter(m => m.type === t).length;
              if (!cnt) return null;
              return (
                <button key={t} type="button" className={`users-chip ${mediaTypeFilter === t ? "active" : ""}`} onClick={() => setMediaTypeFilter(t)}>
                  {t} ({cnt})
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* ================= TAB 1: RPP ================= */}
      {tab === "plans" && (
        <>
          {planFormOpen && selectedClass && selectedSubject && (
            <form className="tch-drawer" onSubmit={e => void savePlan(e)}>
              <div className="tch-drawer-head">
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <strong style={{ fontSize: 13.5 }}>{editingPlanId ? "Sunting RPP" : "Buat RPP Baru"}</strong>
                  <span className="badge blue">{selectedClass.name} · {subjectTitle(selectedSubject)}</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                  <button type="button" className="button tiny secondary" disabled={aiBusy || busy} onClick={() => void generatePlanWithAi()} title="Susun seluruh bagian Modul Ajar otomatis menggunakan AI (fallback lokal tersedia)">
                    <Sparkles size={13} className={aiBusy ? "spin" : ""} />{aiBusy ? "Menyusun AI…" : "Susun dengan AI"}
                  </button>
                  <button type="button" className="button tiny secondary" onClick={autoFillFromTp} title="Isi otomatis cepat dari TP terpilih">
                    Isi dari TP
                  </button>
                  <button type="button" className="button tiny secondary" onClick={() => setPlanFormOpen(false)}>
                    <X size={13} />Batal
                  </button>
                  <button type="submit" className="button tiny primary" disabled={busy}>
                    <Save size={13} />Simpan
                  </button>
                </div>
              </div>

              {/* 4 Compact Internal Form Tabs */}
              <div className="tch-drawer-tabs">
                {([
                  { id: "core" as const, label: `1. Ringkasan & TP (${planDraft.objectiveIds.length})` },
                  { id: "design" as const, label: "2. Identifikasi & Desain" },
                  { id: "experience" as const, label: "3. Pengalaman Belajar" },
                  { id: "assessment" as const, label: `4. Asesmen & Media (${(planDraft.mediaItems || []).length})` }
                ]).map(sec => (
                  <button
                    key={sec.id}
                    type="button"
                    className={`users-chip ${planSection === sec.id ? "active" : ""}`}
                    onClick={() => setPlanSection(sec.id)}
                  >
                    {sec.label}
                  </button>
                ))}
              </div>

              <div className="tch-drawer-body">
                {planSection === "core" && (
                  <>
                    <div className="tch-grid-4">
                      <label style={{ gridColumn: "span 2" }}>
                        Topik / Judul RPP
                        <input value={planDraft.title} onChange={e => setPlanDraft(p => ({ ...p, title: e.target.value }))} placeholder="Contoh: Teks Prosedur Kontekstual" required />
                      </label>
                      <label>
                        Pertemuan
                        <input type="number" min={1} max={40} value={planDraft.meetingCount} onChange={e => setPlanDraft(p => ({ ...p, meetingCount: Math.max(1, Number(e.target.value) || 1) }))} />
                      </label>
                      <label>
                        Alokasi (JP)
                        <input type="number" min={1} max={200} value={planDraft.durationJp} onChange={e => setPlanDraft(p => ({ ...p, durationJp: Math.max(1, Number(e.target.value) || 1) }))} />
                      </label>
                      <label>
                        Moda Belajar
                        <select value={planDraft.learningMode} onChange={e => setPlanDraft(p => ({ ...p, learningMode: e.target.value as LessonPlan["learningMode"] }))}>
                          <option value="Tatap Muka">Tatap Muka</option>
                          <option value="Tutorial">Tutorial</option>
                          <option value="Mandiri">Mandiri</option>
                          <option value="Campuran">Campuran</option>
                        </select>
                      </label>
                    </div>

                    <div>
                      <div className="an-section-label" style={{ marginBottom: 4 }}>
                        <span>TP Acuan · Fase {selectedClass.phase}</span>
                        <span className="muted">{planDraft.objectiveIds.length} dipilih</span>
                      </div>
                      {subjectObjectives.length ? (
                        <div className="tch-tp-box">
                          {subjectObjectives.map(o => {
                            const checked = planDraft.objectiveIds.includes(o.id);
                            return (
                              <label key={o.id} className="tch-tp-item">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={e => setPlanDraft(prev => ({
                                    ...prev,
                                    objectiveIds: e.target.checked ? [...prev.objectiveIds, o.id] : prev.objectiveIds.filter(id => id !== o.id)
                                  }))}
                                />
                                <span>
                                  <code>{o.code}</code>{" "}
                                  <span className="badge neutral" style={{ fontSize: 10 }}>{o.experience}</span>{" "}
                                  {o.description}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="field-note">Belum ada TP untuk mapel &amp; fase ini. Tambahkan TP di menu Tujuan Pembelajaran.</div>
                      )}
                    </div>

                    <div>
                      <div className="an-section-label" style={{ marginBottom: 4 }}><span>8 Dimensi Profil Lulusan</span></div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                        {ALL_DIMENSIONS.map(d => {
                          const active = planDraft.dimensions.includes(d);
                          return (
                            <button
                              key={d}
                              type="button"
                              className={`pr-preset-chip ${active ? "active" : ""}`}
                              onClick={() => setPlanDraft(prev => ({
                                ...prev,
                                dimensions: active ? prev.dimensions.filter(x => x !== d) : [...prev.dimensions, d]
                              }))}
                            >
                              {active ? "✓ " : ""}{SHORT_DIM[d] || d}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}

                {planSection === "design" && (
                  <div className="tch-grid-2">
                    <label>A.1 Kesiapan Warga Belajar<textarea rows={2} value={planDraft.studentReadiness} onChange={e => setPlanDraft(p => ({ ...p, studentReadiness: e.target.value }))} /></label>
                    <label>A.2 Karakteristik Materi<textarea rows={2} value={planDraft.materialCharacteristics} onChange={e => setPlanDraft(p => ({ ...p, materialCharacteristics: e.target.value }))} /></label>
                    <label>B.1 Praktik Pedagogis<textarea rows={2} value={planDraft.pedagogicalPractice} onChange={e => setPlanDraft(p => ({ ...p, pedagogicalPractice: e.target.value }))} /></label>
                    <label>B.2 Kemitraan Pembelajaran<textarea rows={2} value={planDraft.learningPartnership} onChange={e => setPlanDraft(p => ({ ...p, learningPartnership: e.target.value }))} /></label>
                    <label>B.3 Lingkungan Pembelajaran<textarea rows={2} value={planDraft.learningEnvironment} onChange={e => setPlanDraft(p => ({ ...p, learningEnvironment: e.target.value }))} /></label>
                    <label>B.4 Teknologi Digital<textarea rows={2} value={planDraft.digitalTools} onChange={e => setPlanDraft(p => ({ ...p, digitalTools: e.target.value }))} /></label>
                  </div>
                )}

                {planSection === "experience" && (
                  <div className="tch-grid-2">
                    <label>C.1 Pendahuluan (Berkesadaran)<textarea rows={2} value={planDraft.openingActivities} onChange={e => setPlanDraft(p => ({ ...p, openingActivities: e.target.value }))} /></label>
                    <label>C.2 Inti — Memahami<textarea rows={2} value={planDraft.understandActivities} onChange={e => setPlanDraft(p => ({ ...p, understandActivities: e.target.value }))} /></label>
                    <label>C.3 Inti — Mengaplikasi<textarea rows={2} value={planDraft.applyActivities} onChange={e => setPlanDraft(p => ({ ...p, applyActivities: e.target.value }))} /></label>
                    <label>C.4 Inti — Merefleksi<textarea rows={2} value={planDraft.reflectActivities} onChange={e => setPlanDraft(p => ({ ...p, reflectActivities: e.target.value }))} /></label>
                    <label style={{ gridColumn: "1 / -1" }}>C.5 Penutup &amp; Umpan Balik<textarea rows={2} value={planDraft.closingActivities} onChange={e => setPlanDraft(p => ({ ...p, closingActivities: e.target.value }))} /></label>
                  </div>
                )}

                {planSection === "assessment" && (
                  <>
                    <div className="tch-grid-2">
                      <label>D.1 Asesmen Awal (Diagnostik)<textarea rows={2} value={planDraft.diagnosticAssessment} onChange={e => setPlanDraft(p => ({ ...p, diagnosticAssessment: e.target.value }))} /></label>
                      <label>D.2 Asesmen Proses (Formatif)<textarea rows={2} value={planDraft.formativeAssessment} onChange={e => setPlanDraft(p => ({ ...p, formativeAssessment: e.target.value }))} /></label>
                      <label>D.3 Asesmen Akhir (Sumatif)<textarea rows={2} value={planDraft.summativeAssessment} onChange={e => setPlanDraft(p => ({ ...p, summativeAssessment: e.target.value }))} /></label>
                      <label>E.1 LKPD / Lembar Kerja<textarea rows={2} value={planDraft.lkpdNotes} onChange={e => setPlanDraft(p => ({ ...p, lkpdNotes: e.target.value }))} /></label>
                      <label>E.2 Bahan Bacaan<textarea rows={2} value={planDraft.readingMaterials} onChange={e => setPlanDraft(p => ({ ...p, readingMaterials: e.target.value }))} /></label>
                      <label>E.3 Rubrik Penilaian (KKTP)<textarea rows={2} value={planDraft.rubricNotes} onChange={e => setPlanDraft(p => ({ ...p, rubricNotes: e.target.value }))} /></label>
                    </div>

                    <div style={{ padding: 10, borderRadius: 9, border: "1px solid var(--border)", background: "var(--surface)", display: "grid", gap: 6 }}>
                      <div className="an-section-label" style={{ marginBottom: 0 }}>
                        <span>Media Terintegrasi di RPP ({(planDraft.mediaItems || []).length})</span>
                        <button
                          type="button"
                          className="button tiny secondary"
                          onClick={() => setPlanDraft(p => ({
                            ...p,
                            mediaItems: [...(p.mediaItems || []), { title: "", type: "Video", url: "", description: "" }]
                          }))}
                        >
                          <Plus size={12} />Tambah Media
                        </button>
                      </div>
                      {(planDraft.mediaItems || []).map((item, mIdx) => (
                        <div key={mIdx} style={{ display: "grid", gap: 6, gridTemplateColumns: "120px 1fr 1.2fr auto", alignItems: "center" }}>
                          <select value={item.type} onChange={e => setPlanDraft(p => ({ ...p, mediaItems: (p.mediaItems || []).map((x, i) => i === mIdx ? { ...x, type: e.target.value as LearningMediaType } : x) }))}>
                            {MEDIA_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                          </select>
                          <input placeholder="Judul media…" value={item.title} onChange={e => setPlanDraft(p => ({ ...p, mediaItems: (p.mediaItems || []).map((x, i) => i === mIdx ? { ...x, title: e.target.value } : x) }))} />
                          <input placeholder="https://…" value={item.url} onChange={e => setPlanDraft(p => ({ ...p, mediaItems: (p.mediaItems || []).map((x, i) => i === mIdx ? { ...x, url: e.target.value } : x) }))} />
                          <button type="button" className="button tiny secondary" aria-label="Hapus media" onClick={() => setPlanDraft(p => ({ ...p, mediaItems: (p.mediaItems || []).filter((_, i) => i !== mIdx) }))}>
                            <Trash2 size={13} />
                          </button>
                        </div>
                      ))}
                      {!(planDraft.mediaItems || []).length && (
                        <small className="muted">Opsional: lampirkan tautan video, PDF, atau LKPD agar ikut tercetak dalam RPP.</small>
                      )}
                    </div>
                  </>
                )}
              </div>
            </form>
          )}

          {scopedPlans.length ? (
            <div className="table-scroll">
              <table className="responsive-table ta-table users-compact-table">
                <thead>
                  <tr>
                    <th style={{ width: 38 }}>No</th>
                    <th>Topik / Judul RPP</th>
                    <th style={{ width: 130 }}>Waktu &amp; Moda</th>
                    <th style={{ textAlign: "center", width: 92 }}>TP / DPL</th>
                    <th style={{ textAlign: "right", width: 255 }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {scopedPlans.map((plan, idx) => {
                    const q = `type=lesson-plan&id=${encodeURIComponent(plan.id)}`;
                    return (
                      <tr key={plan.id}>
                        <td data-label="No" className="ta-no-cell">{idx + 1}</td>
                        <td data-label="Topik">
                          <strong className="uc-name">{plan.title}</strong>
                          <small className="cell-sub">{selectedClass?.name || ""} · {selectedSubject ? subjectTitle(selectedSubject) : ""}</small>
                        </td>
                        <td data-label="Waktu">
                          <span>{plan.durationJp} JP · {plan.meetingCount} pert.</span>
                          <small className="cell-sub">{plan.learningMode}</small>
                        </td>
                        <td data-label="TP / DPL" style={{ textAlign: "center" }}>
                          <span className="badge blue">{plan.objectiveIds.length} TP</span>{" "}
                          <span className="badge neutral">{plan.dimensions.length} DPL</span>
                        </td>
                        <td data-label="Aksi">
                          <div className="row-actions uc-actions" style={{ justifyContent: "flex-end" }}>
                            <button
                              type="button"
                              className="button tiny secondary"
                              title="Pratinjau"
                              onClick={() => setPreviewModal({
                                title: plan.title,
                                htmlUrl: `/api/teaching-doc?${q}&format=html`,
                                pdfUrl: `/api/teaching-doc?${q}&format=pdf`,
                                docUrl: `/api/teaching-doc?${q}&format=doc`
                              })}
                            >
                              <Eye size={13} />
                            </button>
                            <a className="button tiny secondary" href={`/api/teaching-doc?${q}&format=doc`} title="Unduh Word (.doc)">
                              <FileText size={13} />DOC
                            </a>
                            <a className="button tiny primary" href={`/api/teaching-doc?${q}&format=pdf`} title="Unduh PDF">
                              <Download size={13} />PDF
                            </a>
                            <button type="button" className="button tiny secondary" onClick={() => openEditPlan(plan)} title="Sunting">
                              <Pencil size={13} />
                            </button>
                            <button
                              type="button"
                              className="button tiny secondary"
                              disabled={busy}
                              title="Hapus"
                              onClick={() => {
                                if (window.confirm(`Hapus rencana pembelajaran "${plan.title}"?`)) {
                                  void onDeleteRecord("lessonPlans", plan.id, "Rencana pembelajaran dihapus.");
                                }
                              }}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : !planFormOpen ? (
            <div className="empty">
              <div className="empty-icon"><BookOpen size={24} strokeWidth={1.5} /></div>
              <h3>Belum ada RPP</h3>
              <p>Klik <strong>Buat RPP</strong> lalu gunakan <em>Isi Otomatis dari TP</em> untuk menyusun Modul Ajar Pembelajaran Mendalam dalam 1 klik.</p>
            </div>
          ) : null}
        </>
      )}

      {/* ================= TAB 2: ABSENSI & JURNAL ================= */}
      {tab === "attendance" && (
        <>
          {attFormOpen && selectedClass && (
            <form className="tch-drawer" onSubmit={e => void saveSession(e)}>
              <div className="tch-drawer-head">
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <strong style={{ fontSize: 13.5 }}>{editingAttId ? "Sunting Absensi" : "Catat Pertemuan"}</strong>
                  <span className="badge blue">{selectedClass.name}</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                  <button type="button" className="button tiny secondary" onClick={() => setAllStatus("H")}>
                    <Check size={13} />Hadir Semua
                  </button>
                  <button type="button" className="button tiny secondary" onClick={() => setAttFormOpen(false)}>
                    <X size={13} />Batal
                  </button>
                  <button type="submit" className="button tiny primary" disabled={busy}>
                    <Save size={13} />Simpan
                  </button>
                </div>
              </div>

              <div className="tch-drawer-body">
                <div className="tch-grid-4">
                  <label>Tanggal<input type="date" value={attDate} onChange={e => setAttDate(e.target.value)} required /></label>
                  <label>Pertemuan Ke-<input type="number" min={1} max={200} value={attMeetingNo} onChange={e => setAttMeetingNo(Math.max(1, Number(e.target.value) || 1))} required /></label>
                  <label style={{ gridColumn: "span 2" }}>
                    Tautkan RPP (Opsional)
                    <select value={attLessonPlanId} onChange={e => {
                      setAttLessonPlanId(e.target.value);
                      const found = scopedPlans.find(p => p.id === e.target.value);
                      if (found && !attTopic) setAttTopic(found.title);
                    }}>
                      <option value="">— Tanpa tautan —</option>
                      {scopedPlans.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
                    </select>
                  </label>
                  <label style={{ gridColumn: "span 2" }}>
                    Materi / Jurnal Pertemuan
                    <input value={attTopic} onChange={e => setAttTopic(e.target.value)} placeholder="Contoh: Diskusi & praktik teks prosedur" required />
                  </label>
                  <label style={{ gridColumn: "span 2" }}>
                    Catatan (Opsional)
                    <input value={attNotes} onChange={e => setAttNotes(e.target.value)} placeholder="Kendala atau tindak lanjut pertemuan" />
                  </label>
                </div>

                {classStudents.length > 8 && (
                  <div className="search-field" style={{ maxWidth: 240 }}>
                    <Search size={14} />
                    <input value={attStudentSearch} onChange={e => setAttStudentSearch(e.target.value)} placeholder="Cari siswa…" />
                  </div>
                )}

                <div className="table-scroll" style={{ maxHeight: 340, overflowY: "auto", border: "1px solid var(--border)", borderRadius: 8, background: "var(--surface)" }}>
                  <table className="responsive-table ta-table users-compact-table">
                    <thead>
                      <tr>
                        <th style={{ width: 38 }}>No</th>
                        <th>Nama Warga Belajar</th>
                        <th style={{ width: 155 }}>Status (H/S/I/A)</th>
                        <th>Keterangan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredAttStudents.map((st, idx) => {
                        const cur = attRecords[st.id] || { status: "H" as AttendanceStatus, note: "" };
                        return (
                          <tr key={st.id}>
                            <td data-label="No" className="ta-no-cell">{idx + 1}</td>
                            <td data-label="Siswa"><strong className="uc-name">{st.name}</strong></td>
                            <td data-label="Status">
                              <div style={{ display: "inline-flex", gap: 4 }}>
                                {(["H", "S", "I", "A"] as const).map(code => (
                                  <button
                                    key={code}
                                    type="button"
                                    className={`tch-att-chip ${cur.status === code ? `active-${code}` : ""}`}
                                    onClick={() => setAttRecords(prev => ({ ...prev, [st.id]: { ...cur, status: code } }))}
                                  >
                                    {code}
                                  </button>
                                ))}
                              </div>
                            </td>
                            <td data-label="Keterangan">
                              <input
                                value={cur.note || ""}
                                placeholder="Catatan…"
                                style={{ minHeight: 28, padding: "2px 8px" }}
                                onChange={e => setAttRecords(prev => ({ ...prev, [st.id]: { ...cur, note: e.target.value } }))}
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </form>
          )}

          {attSubTab === "sessions" ? (
            scopedSessions.length ? (
              <div className="table-scroll">
                <table className="responsive-table ta-table users-compact-table">
                  <thead>
                    <tr>
                      <th style={{ width: 64 }}>Pert.</th>
                      <th style={{ width: 105 }}>Tanggal</th>
                      <th>Materi / Jurnal Pertemuan</th>
                      <th style={{ textAlign: "center", width: 155 }}>H / S / I / A</th>
                      <th style={{ textAlign: "right", width: 100 }}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scopedSessions.map(ses => {
                      const vals = Object.values(ses.records || {});
                      const cH = vals.filter(v => v.status === "H").length;
                      const cS = vals.filter(v => v.status === "S").length;
                      const cI = vals.filter(v => v.status === "I").length;
                      const cA = vals.filter(v => v.status === "A").length;
                      return (
                        <tr key={ses.id}>
                          <td data-label="Pert."><strong>Ke-{ses.meetingNo}</strong></td>
                          <td data-label="Tanggal">{ses.date}</td>
                          <td data-label="Materi">
                            <strong className="uc-name">{ses.topic}</strong>
                            {ses.notes && <small className="cell-sub">{ses.notes}</small>}
                          </td>
                          <td data-label="H/S/I/A" style={{ textAlign: "center" }}>
                            <span className="badge green">{cH}H</span>{" "}
                            <span className="badge blue">{cS}S</span>{" "}
                            <span className="badge neutral">{cI}I</span>{" "}
                            <span className={`badge ${cA > 0 ? "amber" : "neutral"}`}>{cA}A</span>
                          </td>
                          <td data-label="Aksi">
                            <div className="row-actions uc-actions" style={{ justifyContent: "flex-end" }}>
                              <button type="button" className="button tiny secondary" onClick={() => openEditSession(ses)} title="Sunting">
                                <Pencil size={13} />
                              </button>
                              <button
                                type="button"
                                className="button tiny secondary"
                                disabled={busy}
                                title="Hapus"
                                onClick={() => {
                                  if (window.confirm(`Hapus catatan pertemuan ke-${ses.meetingNo} (${ses.date})?`)) {
                                    void onDeleteRecord("attendanceSessions", ses.id, "Sesi absensi dihapus.");
                                  }
                                }}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : !attFormOpen ? (
              <div className="empty">
                <div className="empty-icon"><CalendarCheck size={24} strokeWidth={1.5} /></div>
                <h3>Belum ada catatan pertemuan</h3>
                <p>Klik <strong>Catat Pertemuan</strong> untuk mencatat absensi H/S/I/A dan jurnal materi.</p>
              </div>
            ) : null
          ) : recapRows.length ? (
            <div className="table-scroll">
              <table className="responsive-table ta-table users-compact-table">
                <thead>
                  <tr>
                    <th style={{ width: 38 }}>No</th>
                    <th>Warga Belajar</th>
                    <th style={{ textAlign: "center", width: 48 }}>H</th>
                    <th style={{ textAlign: "center", width: 48 }}>S</th>
                    <th style={{ textAlign: "center", width: 48 }}>I</th>
                    <th style={{ textAlign: "center", width: 48 }}>A</th>
                    <th style={{ width: 145 }}>Kehadiran</th>
                  </tr>
                </thead>
                <tbody>
                  {recapRows.map((r, idx) => (
                    <tr key={r.student.id}>
                      <td data-label="No" className="ta-no-cell">{idx + 1}</td>
                      <td data-label="Warga Belajar">
                        <strong className="uc-name">{r.student.name}</strong>
                        <small className="cell-sub">{r.student.nisn || "NISN kosong"}</small>
                      </td>
                      <td data-label="H" style={{ textAlign: "center" }}><strong style={{ color: "#15803d" }}>{r.h}</strong></td>
                      <td data-label="S" style={{ textAlign: "center" }}>{r.s}</td>
                      <td data-label="I" style={{ textAlign: "center" }}>{r.i}</td>
                      <td data-label="A" style={{ textAlign: "center" }}><strong className={r.a >= 3 ? "score-low" : ""}>{r.a}</strong></td>
                      <td data-label="Hadir">
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <div className="progress-track" style={{ minWidth: 68 }}><span style={{ width: `${r.pct}%`, background: r.pct >= 80 ? "#16a34a" : "#f59e0b" }} /></div>
                          <strong style={{ fontSize: 12 }}>{r.total ? `${r.pct}%` : "—"}</strong>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty">
              <div className="empty-icon"><Users size={24} strokeWidth={1.5} /></div>
              <h3>Belum ada warga belajar</h3>
              <p>Pilih rombel yang memiliki warga belajar aktif.</p>
            </div>
          )}
        </>
      )}

      {/* ================= TAB 3: MEDIA PEMBELAJARAN ================= */}
      {tab === "media" && (
        <>
          {mediaAiItems.length > 0 && (
            <div style={{ padding: "12px 14px", borderBottom: "1px solid var(--border)", background: "color-mix(in srgb, var(--primary) 5%, var(--surface))" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <Sparkles size={14} color="var(--primary)" />
                  <strong style={{ fontSize: 13 }}>Rekomendasi Media AI ({mediaAiItems.length})</strong>
                </div>
                <div className="button-group">
                  <button type="button" className="button tiny primary" disabled={busy} onClick={() => void saveAllMediaSuggestions()}>
                    <Check size={13} />Simpan Semua
                  </button>
                  <button type="button" className="button tiny secondary" onClick={() => setMediaAiItems([])}>
                    <X size={13} />Tutup
                  </button>
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 8 }}>
                {mediaAiItems.map((item, idx) => (
                  <div key={idx} style={{ padding: "10px 12px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--surface)", display: "flex", flexDirection: "column", gap: 5 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                      <span className="badge blue">{item.type}</span>
                      <button type="button" className="button tiny secondary" onClick={() => applyMediaSuggestion(item)}>Pakai</button>
                    </div>
                    <strong style={{ fontSize: 12.5 }}>{item.title}</strong>
                    <small className="muted" style={{ fontSize: 11.5, lineHeight: 1.4 }}>{item.description}</small>
                  </div>
                ))}
              </div>
            </div>
          )}

          {mediaFormOpen && selectedClass && selectedSubject && (
            <form className="tch-drawer" onSubmit={e => void saveMedia(e)}>
              <div className="tch-drawer-head">
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <strong style={{ fontSize: 13.5 }}>{editingMediaId ? "Sunting Media" : "Tambah Media"}</strong>
                  <span className="badge blue">{selectedClass.name} · {subjectTitle(selectedSubject)}</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <button type="button" className="button tiny secondary" onClick={() => setMediaFormOpen(false)}><X size={13} />Batal</button>
                  <button type="submit" className="button tiny primary" disabled={busy}><Save size={13} />Simpan</button>
                </div>
              </div>

              <div className="tch-drawer-body">
                <div className="tch-grid-4">
                  <label>
                    Jenis
                    <select value={mediaDraft.type} onChange={e => setMediaDraft(p => ({ ...p, type: e.target.value as LearningMediaType }))}>
                      {MEDIA_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </label>
                  <label style={{ gridColumn: "span 2" }}>
                    Judul Media
                    <input value={mediaDraft.title} onChange={e => setMediaDraft(p => ({ ...p, title: e.target.value }))} placeholder="Contoh: Video Praktik Teks Prosedur" required />
                  </label>
                  <label>
                    Tautan RPP (Opsional)
                    <select value={mediaDraft.lessonPlanId} onChange={e => setMediaDraft(p => ({ ...p, lessonPlanId: e.target.value }))}>
                      <option value="">— Tanpa tautan —</option>
                      {scopedPlans.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
                    </select>
                  </label>
                  <label style={{ gridColumn: "span 2" }}>
                    URL Media (https://…)
                    <input type="url" value={mediaDraft.url} onChange={e => setMediaDraft(p => ({ ...p, url: e.target.value }))} placeholder="https://youtu.be/... atau Google Drive" required />
                  </label>
                  <label style={{ gridColumn: "span 2" }}>
                    Keterangan Singkat
                    <input value={mediaDraft.description} onChange={e => setMediaDraft(p => ({ ...p, description: e.target.value }))} placeholder="Panduan singkat penggunaan materi" />
                  </label>
                </div>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 7, cursor: "pointer" }}>
                  <input type="checkbox" checked={mediaDraft.publishedToStudent} onChange={e => setMediaDraft(p => ({ ...p, publishedToStudent: e.target.checked }))} />
                  <span>Bagikan ke Portal Siswa (<code>/siswa</code>) untuk {selectedClass.name}</span>
                </label>
              </div>
            </form>
          )}

          {filteredMedia.length ? (
            <div className="table-scroll">
              <table className="responsive-table ta-table users-compact-table">
                <thead>
                  <tr>
                    <th style={{ width: 38 }}>No</th>
                    <th style={{ width: 112 }}>Jenis</th>
                    <th>Judul &amp; Keterangan</th>
                    <th style={{ textAlign: "center", width: 110 }}>Portal Siswa</th>
                    <th style={{ textAlign: "right", width: 155 }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMedia.map((m, idx) => (
                    <tr key={m.id}>
                      <td data-label="No" className="ta-no-cell">{idx + 1}</td>
                      <td data-label="Jenis"><span className="badge blue">{m.type}</span></td>
                      <td data-label="Media">
                        <strong className="uc-name">{m.title}</strong>
                        <small className="cell-sub">
                          {m.description || m.url}
                          {m.lessonPlanId && scopedPlans.find(p => p.id === m.lessonPlanId)
                            ? ` · RPP: ${scopedPlans.find(p => p.id === m.lessonPlanId)!.title}`
                            : ""}
                        </small>
                      </td>
                      <td data-label="Portal Siswa" style={{ textAlign: "center" }}>
                        <button
                          type="button"
                          className={`badge ${m.publishedToStudent ? "green" : "neutral"}`}
                          style={{ border: 0, cursor: "pointer" }}
                          disabled={busy || !canManageSelectedSubjectPlan}
                          title="Klik untuk mengubah status tampil di Portal Siswa"
                          onClick={() => void toggleMediaPublish(m)}
                        >
                          {m.publishedToStudent ? <><Globe size={11} /> Tampil</> : "Internal"}
                        </button>
                      </td>
                      <td data-label="Aksi">
                        <div className="row-actions uc-actions" style={{ justifyContent: "flex-end" }}>
                          <a className="button tiny primary" href={m.url} target="_blank" rel="noopener noreferrer" title="Buka tautan">
                            <Link2 size={13} />Buka
                          </a>
                          <button type="button" className="button tiny secondary" onClick={() => openEditMedia(m)} title="Sunting">
                            <Pencil size={13} />
                          </button>
                          <button
                            type="button"
                            className="button tiny secondary"
                            disabled={busy}
                            title="Hapus"
                            onClick={() => {
                              if (window.confirm(`Hapus media "${m.title}"?`)) {
                                void onDeleteRecord("learningMedia", m.id, "Media pembelajaran dihapus.");
                              }
                            }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : !mediaFormOpen ? (
            <div className="empty">
              <div className="empty-icon"><FolderOpen size={24} strokeWidth={1.5} /></div>
              <h3>Belum ada Media Pembelajaran</h3>
              <p>Tambahkan tautan video, PDF, slide, atau LKPD untuk dibagikan ke Portal Warga Belajar.</p>
            </div>
          ) : null}
        </>
      )}

      {/* Quick Document Preview Modal */}
      {previewModal && (
        <div className="pr-preview-backdrop" role="dialog" aria-modal="true" aria-label={previewModal.title} onClick={() => setPreviewModal(null)}>
          <div className="pr-preview-modal" onClick={e => e.stopPropagation()}>
            <div className="pr-preview-head">
              <strong style={{ fontSize: 13.5 }}>{previewModal.title}</strong>
              <div className="button-group">
                <a className="button tiny secondary" href={previewModal.docUrl}><FileText size={13} />Word (.doc)</a>
                <a className="button tiny primary" href={previewModal.pdfUrl}><Download size={13} />Unduh PDF</a>
                <a className="button tiny secondary" target="_blank" href={previewModal.htmlUrl}><ExternalLink size={13} />Tab Baru</a>
                <button type="button" className="button tiny secondary" onClick={() => setPreviewModal(null)} aria-label="Tutup"><X size={14} /></button>
              </div>
            </div>
            <iframe src={previewModal.htmlUrl} title={previewModal.title} className="pr-preview-frame" />
          </div>
        </div>
      )}
    </section>
  );
}
