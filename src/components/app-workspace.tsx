"use client";
import { useEffect, useRef, useState } from "react";
import { Activity, Archive, ArrowDownToLine, ArrowRight, Award, BarChart3, BookMarked, BookOpen, Check, CheckCheck, ChevronDown, ChevronRight, CircleHelp, ClipboardCheck, Copy, Database, FileCheck2, FileSpreadsheet, FileText, GraduationCap, KeyRound, LayoutDashboard, LoaderCircle, LogOut, Menu, Pencil, Plus, Printer, RefreshCw, RotateCcw, Search, Settings2, ShieldCheck, Sparkles, Trash2, TriangleAlert, UserCog, Users, X } from "lucide-react";
import { AlpineDialogHost, AlpineModal, alertAction, confirmAction, promptAction } from "./alpine-dialog";
import type { LucideIcon } from "lucide-react";
import type { Account, Audit, Base, BatchJob, Boot, Classroom, Grade, Homeroom, Report, Student, Subject } from "@/lib/types";
import { formatPersonName, scoreDisplay } from "@/lib/domain";
import { ThemeToggle } from "./theme-toggle";
import { BrandIcon } from "./brand-mark";
import { APP_VERSION } from "@/lib/version";
import { accountRoles, buildCleanUsername, dimensions, initialPassword, staffRoles } from "@/lib/access";
import { ReferencePanel } from "./reference-panel";
import { SettingsPanel } from "./settings-panel";
import { SendGrades } from "./send-grades";
import { GradesPanel } from "./grades-panel";
import { ObjectivesPanel } from "./objectives-panel";
import { HomeroomPanel } from "./homeroom-panel";
import { CocurricularPanel } from "./cocurricular-panel";
import { AnalyticsPanel } from "./analytics-panel";
import { AiSettingsCard } from "./ai-settings-card";
import { ProgressPanel } from "./progress-panel";
import { PrintCenterPanel, type PrintCenterMode } from "./print-center-panel";
import { UsersPanel } from "./users-panel";
import { ReportsPanel } from "./reports-panel";
import { DapodikPanel } from "./dapodik-panel";
import { SubjectMappingPanel } from "./subject-mapping-panel";
import { TutorDashboard, type HomeroomStartTab } from "./tutor-dashboard";
import { PackageComparisonChart, ReportStatusDonut } from "./charts";
import { TablePaginationBar } from "./table-pagination";

type View = "dashboard" | "students" | "classrooms" | "subjects" | "objectives" | "assessments" | "grades" | "cocurricular" | "homeroom" | "extracurricular" | "achievements" | "waliNotes" | "analytics" | "reports" | "printReports" | "printSupplement" | "printLeger" | "printReceipt" | "dapodik" | "users" | "settings" | "audit" | "references" | "sendGrades";
const PRINT_VIEWS: View[] = ["printReports", "printSupplement", "printLeger", "printReceipt"];
const isPrintView = (v: string): v is "printReports" | "printSupplement" | "printLeger" | "printReceipt" => PRINT_VIEWS.includes(v as View);
type Field = { key: string; label: string; type?: string; options?: { value: string; label: string }[]; required?: boolean; hint?: string };
type Editor = { kind: string; title: string; fields: Field[]; record: Record<string, unknown> };
const roles: Record<string, string> = { admin: "Administrator", operator: "Operator", tutor: "Tutor", wali: "Wali Kelas", kepala: "Kepala PKBM" };
const titles: Record<View, [string, string]> = {
  references: ["Data referensi", "Pilih mata pelajaran untuk paket dan semester yang diselenggarakan."],
  sendGrades: ["Kirim nilai ke Dapodik", "Gunakan rapor terbit dan identitas pembelajaran dari Dapodik."],
  dashboard: ["Dashboard", "Gambaran kegiatan dan hasil belajar di PKBM Anda."],
  students: ["Warga belajar", "Satu tempat untuk mengenal setiap potensi."],
  classrooms: ["Rombongan belajar", "Kelola kelas, paket pendidikan, dan penugasan wali kelas."],
  subjects: ["Mata pelajaran", "Struktur pembelajaran sesuai paket dan semester."],
  objectives: ["Tujuan pembelajaran", "Hubungkan tujuan, ketercapaian, dan pengalaman belajar."],
  assessments: ["Asesmen pembelajaran", "Amati proses, beri umpan balik, dan ukur capaian belajar."],
  grades: ["Input Nilai", "Catat nilai rapor dan deskripsi capaian secara sederhana."],
  cocurricular: ["Kokurikuler", "Pilih tema resmi 7 KAIH / lintas disiplin, 8 Dimensi Profil Lulusan, dan generate narasi otomatis."],
  homeroom: ["Input Kehadiran", "Input kehadiran (sakit, izin, alpha) warga belajar per rombel."],
  extracurricular: ["Ekstrakurikuler", "Input kegiatan ekstrakurikuler warga belajar per rombel."],
  achievements: ["Prestasi", "Input prestasi warga belajar per rombel."],
  waliNotes: ["Catatan Wali Kelas", "Catatan wali kelas dan keputusan akhir semester per siswa."],
  analytics: ["Analisis & perkembangan", "Analisis pembelajaran berbasis AI, leger kelas, dan grafik perkembangan siswa lintas semester."],
  reports: ["Status penilaian", "Pantau progres penilaian per jenjang paket, kelas, guru, dan siswa serta generate rapor siap cetak."],
  printReports: ["Cetak Nilai Rapor", "Pengaturan kertas, margin, halaman pertama, tanda tangan, dan cetak PDF rapor siswa."],
  printSupplement: ["Cetak Pelengkap Rapor", "Cetak sampul rapor, identitas warga belajar, dan tanda terima rapor per rombel."],
  printLeger: ["Cetak Leger Rapor", "Pratinjau matriks leger nilai per kelas, cetak PDF leger, dan unduh Excel leger."],
  printReceipt: ["Cetak Tanda Terima Rapor", "Cetak daftar tanda terima rapor per rombel."],
  dapodik: ["Sinkronisasi Dapodik", "Ambil data dari Web Service Dapodik, tinjau, lalu terapkan."],
  users: ["Pengguna & akses", "Kelola username bersih tanpa titik pemisah nama, hak akses role, serta akses siswa & orang tua."],
  settings: ["Pengaturan", "Profil lembaga & aturan cetak, pengaturan AI per role, serta tab terpisah Backup & Restore aplikasi."],
  audit: ["Log aktivitas user", "Catatan lengkap seluruh perubahan, login, penilaian, rapor, Dapodik, dan backup."]
};
type NavItem = { id: View; keyId?: string; label: string; icon: LucideIcon; roles?: string[]; programScope?: "" | "A" | "B" | "C"; children?: { id: View; label: string }[] };
const PRINT_SUBITEMS: { id: View; label: string }[] = [
  { id: "printReports", label: "Nilai Rapor" },
  { id: "printSupplement", label: "Pelengkap Rapor" },
  { id: "printLeger", label: "Leger Rapor" }
];
const navigation: { group: string; items: NavItem[] }[] = [
  { group: "DASHBOARD", items: [{ id: "dashboard", label: "Dashboard", icon: LayoutDashboard }] },
  { group: "INTEGRASI DAPODIK", items: [
    { id: "dapodik", label: "Web Service Dapodik", icon: Database, roles: ["admin", "operator"] },
    { id: "references", label: "Data Referensi", icon: BookMarked, roles: ["admin", "operator"] }
  ] },
  { group: "AKADEMIK", items: [
    { id: "students", label: "Data Warga Belajar", icon: Users },
    { id: "classrooms", label: "Data Rombel", icon: GraduationCap },
    { id: "subjects", label: "Data Mata Pelajaran", icon: BookOpen },
    { id: "cocurricular", label: "Data Kokurikuler", icon: Sparkles },
    { id: "users", label: "Data Pengguna", icon: UserCog, roles: ["admin"] }
  ] },
  { group: "PENILAIAN & RAPOR", items: [
    { id: "reports", label: "Status Penilaian", icon: FileText, roles: ["admin", "wali", "kepala", "operator"] },
    { id: "printReports", label: "Cetak", icon: Printer, roles: ["admin", "wali", "kepala", "operator"] },
    { id: "analytics", label: "Analisis & Leger", icon: BarChart3 },
    { id: "sendGrades", label: "Kirim Nilai ke Dapodik", icon: FileCheck2, roles: ["admin", "operator"] }
  ] },
  { group: "SISTEM & AUDIT", items: [
    { id: "settings", label: "Pengaturan & Backup", icon: Settings2, roles: ["admin"] },
    { id: "audit", label: "Log Aktivitas", icon: Activity, roles: ["admin", "operator", "kepala"] }
  ] }
];
const values = (list: { id: string; name: string }[]) => [{ value: "", label: "Pilih…" }, ...list.map(i => ({ value: i.id, label: i.name }))];
const date = (v: string) => {
  if (!v) return "Belum tersedia";
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return new Date(`${v}T12:00:00Z`).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return new Date(v).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });
};
function Badge({ children, color = "neutral" }: { children: React.ReactNode; color?: string }) { return <span className={`badge ${color}`}>{children}</span>; }
function Empty({ icon: Icon = BookOpen, title, description, action }: { icon?: LucideIcon; title: string; description: string; action?: React.ReactNode }) { return <div className="empty"><div className="empty-icon"><Icon size={26} strokeWidth={1.5} /></div><h3>{title}</h3><p>{description}</p>{action}</div>; }
function Metric({ icon: Icon, label, value, subtitle, color }: { icon: LucideIcon; label: string; value: string | number; subtitle: string; color: string }) { return <article className="metric card"><div className="metric-top"><span>{label}</span><span className={`metric-icon ${color}`}><Icon size={17} strokeWidth={1.75} /></span></div><strong>{value}</strong><small>{subtitle}</small></article>; }

export function Workspace({ initial, initialView }: { initial: Boot; initialView: string }) {
  const [data, setData] = useState(initial);
  useEffect(() => { setData(initial); }, [initial]);
  const resolvedInitialView: View = initialView === "printCenter"
    ? "printReports"
    : initialView === "assessments"
      ? "grades"
      : initialView === "progress"
      ? "analytics"
      : (initialView in titles ? initialView as View : "dashboard");
  const [view, setView] = useState<View>(resolvedInitialView);
  const [openMenu, setOpenMenu] = useState<string>(isPrintView(resolvedInitialView) ? "printReports" : "");
  useEffect(() => {
    const syncFromUrl = () => {
      const v = new URLSearchParams(window.location.search).get("view") || "dashboard";
      const next: View = v === "printCenter" ? "printReports" : v === "assessments" ? "grades" : v === "progress" ? "analytics" : (v in titles ? v as View : "dashboard");
      setView(next);
    };
    window.addEventListener("popstate", syncFromUrl);
    return () => window.removeEventListener("popstate", syncFromUrl);
  }, []);
  const printMode: PrintCenterMode = view === "printLeger" ? "leger" : view === "printSupplement" ? "supplement" : "report";
  const viewForPrintMode = (m: PrintCenterMode): View => m === "leger" ? "printLeger" : m === "supplement" ? "printSupplement" : "printReports";
  const [analyticsSubTab, setAnalyticsSubTab] = useState<"ai" | "progress">(initialView === "progress" ? "progress" : "ai");
  const [subjectSubTab, setSubjectSubTab] = useState<"list" | "mapping">("list");
  const [homeroomStartTab, setHomeroomStartTab] = useState<HomeroomStartTab>("attendance");
  const [auditActorFilter, setAuditActorFilter] = useState("");
  const [auditCategoryFilter, setAuditCategoryFilter] = useState("");
  const restoreInput = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState(""); const [program, setProgram] = useState("");
  const [workspaceProgram, setWorkspaceProgram] = useState<"" | "A" | "B" | "C">("");
  const [classroomId, setClassroom] = useState(""); const [subjectId, setSubject] = useState("");
  const [assessmentId, setAssessment] = useState("");
  const [mobile, setMobile] = useState(false); const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ message: string; error?: boolean } | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [importRows, setImportRows] = useState<Record<string, unknown>[] | null>(null);
  const [gtkRows, setGtkRows] = useState<Record<string, unknown>[] | null>(null);
  const [assignmentSubject, setAssignmentSubject] = useState<Subject | null>(null);
  const [portalStudentTarget, setPortalStudentTarget] = useState<Student | null>(null);
  const [generatedPortalKey, setGeneratedPortalKey] = useState<string>("");
  const [passwordModal, setPasswordModal] = useState(false);
  const [studentPage, setStudentPage] = useState(1);
  const [studentPageSize, setStudentPageSize] = useState(25);
  const [subjectPage, setSubjectPage] = useState(1);
  const [subjectPageSize, setSubjectPageSize] = useState(25);
  const [assessmentPage, setAssessmentPage] = useState(1);
  const [assessmentPageSize, setAssessmentPageSize] = useState(10);
  const [assessmentScorePage, setAssessmentScorePage] = useState(1);
  const [assessmentScorePageSize, setAssessmentScorePageSize] = useState(25);
  const [dashClassPage, setDashClassPage] = useState(1);
  const [dashClassPageSize, setDashClassPageSize] = useState(10);
  const [auditLimit, setAuditLimit] = useState(25);
  const [jobs, setJobs] = useState<BatchJob[]>(initial.jobs || []);
  const [zipDocType, setZipDocType] = useState<"report" | "complete" | "cover">("report");
  const [auditQuery, setAuditQuery] = useState("");
  const [auditOffset, setAuditOffset] = useState(0);
  const [auditPage, setAuditPage] = useState<{ total: number; rows: Audit[] } | null>(null);
  const [syncMode, setSyncMode] = useState<"test" | "semester" | "all">(initial.connection.mode || "semester");
  const importInput = useRef<HTMLInputElement>(null);
  const gtkInput = useRef<HTMLInputElement>(null);
  const batchPhotoInput = useRef<HTMLInputElement>(null);
  async function uploadSinglePhoto(student: Student, file?: File) {
    if (!file) return;
    if (file.size > 350_000) { setToast({ message: `Pas foto ${student.name} maksimal 350 KB.`, error: true }); return; }
    const reader = new FileReader();
    reader.onload = () => { void act({ action: "save-student-photo", studentId: student.id, photo: String(reader.result || "") }, `Pas foto ${student.name} berhasil disimpan.`); };
    reader.readAsDataURL(file);
  }
  async function uploadBatchPhotos(files: FileList | null) {
    if (!files?.length) return;
    const byKey = new Map<string, Student>();
    for (const s of activeStudents) {
      if (s.nisn) byKey.set(s.nisn.trim().toLowerCase(), s);
      if (s.nis) byKey.set(s.nis.trim().toLowerCase(), s);
    }
    const readAsDataUrl = (f: File) => new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result || "")); r.onerror = () => reject(new Error("Gagal membaca berkas.")); r.readAsDataURL(f); });
    const records: { studentId: string; photo: string }[] = [];
    let skipped = 0;
    for (const file of Array.from(files).slice(0, 200)) {
      const stem = file.name.replace(/\.[^.]+$/, "").trim().toLowerCase();
      const target = byKey.get(stem);
      if (!target || file.size > 350_000) { skipped++; continue; }
      records.push({ studentId: target.id, photo: await readAsDataUrl(file) });
    }
    if (!records.length) { setToast({ message: "Tidak ada berkas foto cocok dengan NISN/NIS siswa aktif (maks 350 KB per foto).", error: true }); return; }
    await act({ action: "batch-student-photos", records }, `${records.length} pas foto disimpan${skipped ? ` (${skipped} berkas dilewati)` : ""}.`);
  }
  const isAdmin = ["admin", "operator"].includes(data.user.role);
  const semester = data.institution.semester;
  const allActiveClasses = data.classrooms.filter(c => c.semester === semester);
  const configuredPrograms = data.institution.enabledPrograms?.length ? data.institution.enabledPrograms : (["B", "C"] as ("A" | "B" | "C")[]);
  const hasPaketAClass = allActiveClasses.some(c => c.program === "A");
  const availableWorkspacePrograms: ("A" | "B" | "C")[] = [
    ...(configuredPrograms.includes("A") || hasPaketAClass ? (["A"] as const) : []),
    "B",
    "C"
  ];
  const activeClasses = workspaceProgram ? allActiveClasses.filter(c => c.program === workspaceProgram) : allActiveClasses;
  const activeClassIds = new Set(activeClasses.map(c => c.id));
  const activeStudents = data.students.filter(s => activeClassIds.has(s.classroomId)).sort((a, b) => a.name.localeCompare(b.name, "id", { sensitivity: "base" }));
  const waliClasses = activeClasses.filter(c => c.waliId === data.user.id);
  const waliClassIds = new Set(waliClasses.map(c => c.id));
  const waliStudents = activeStudents.filter(s => waliClassIds.has(s.classroomId));
  const isTutor = data.user.role === "tutor" || data.user.role === "wali";
  const isTutorWali = isTutor && waliClasses.length > 0;
  const canUseWaliTools = !isTutor || isTutorWali;
  const scopedWaliClasses = isTutor ? waliClasses : activeClasses;
  const scopedWaliStudents = isTutor ? waliStudents : activeStudents;
  const scopedWaliFilteredStudents = scopedWaliStudents.filter(s => (!classroomId || s.classroomId === classroomId) && (!program || data.classrooms.find(c => c.id === s.classroomId)?.program === program) && `${s.name} ${s.nisn} ${s.nis}`.toLowerCase().includes(search.toLowerCase()));
  const scopedWaliPrograms = [...new Set(scopedWaliClasses.map(c => c.program))].sort();
  const sidebarNav: { group: string; items: NavItem[] }[] = isTutor
    ? [
        { group: "UMUM", items: [{ id: "dashboard", label: "Dashboard", icon: LayoutDashboard }] },
        { group: "TUTOR", items: [{ id: "objectives", label: "Perencanaan Penilaian (TP)", icon: BookMarked }, { id: "grades", label: "Input Nilai", icon: ClipboardCheck }, { id: "analytics", label: "Rekap & Analisis Nilai", icon: BarChart3 }] },
        ...(isTutorWali ? [{ group: "WALI KELAS", items: [
          { id: "homeroom" as View, label: "1. Input Kehadiran", icon: FileCheck2 },
          { id: "cocurricular" as View, label: "2. Kokurikuler", icon: Sparkles },
          { id: "extracurricular" as View, label: "3. Ekstrakurikuler", icon: BookMarked },
          { id: "achievements" as View, label: "4. Prestasi", icon: Award },
          { id: "waliNotes" as View, label: "5. Catatan Wali Kelas", icon: FileText },
          { id: "reports" as View, label: "6. Status Penilaian", icon: ClipboardCheck },
          { id: "printReports" as View, label: "7. Cetak", icon: Printer }
        ] }] : [])
      ]
    : navigation;
  const programs = [...new Set(activeClasses.map(c => c.program))].sort();
  const activeSubjects = data.subjects.filter(s => s.semester === semester && (!workspaceProgram || s.program === workspaceProgram));
  const activeReports = data.reports.filter(r => r.semester === semester && (!workspaceProgram || r.snapshot.classroom.program === workspaceProgram));
  const published = new Set(activeReports.filter(r => r.status === "PUBLISHED").map(r => r.studentId)).size;
  const selectedClass = activeClasses.find(c => c.id === classroomId);
  const className = (id: string) => data.classrooms.find(c => c.id === id)?.name || "—";
  const personName = (id: string) => formatPersonName(data.users.find(u => u.id === id)) || "Belum ditugaskan";
  const coverageCounts = data.staged?.counts || data.connection.lastCounts || {};
  const hasPull = !!(data.staged || data.connection.lastSync);
  // Cakupan kategori menu Dapodik: status diverifikasi langsung terhadap Web Service
  // berjalan. Kategori tanpa endpoint tidak ditarik dan tidak diisi data karangan.
  const coverage: { category: string; source: string; available: boolean; count?: number; key?: string; note?: string }[] = [
    { category: "Data Sekolah", source: "getSekolah", available: true, count: 1 },
    { category: "Data Guru", source: "getGtk", available: true, key: "gtk" },
    { category: "Data Siswa", source: "getPesertaDidik", available: true, key: "students" },
    { category: "Data Kelas", source: "getRombonganBelajar", available: true, key: "classrooms" },
    { category: "Data Mata Pelajaran", source: "getMataPelajaran", available: true, note: "Kamus diperbarui lewat Data Referensi." },
    { category: "Data Pembelajaran", source: "getRombonganBelajar · relasi pembelajaran", available: true, key: "lessons" },
    { category: "Data Ekstra Kurikuler", source: "getNilai?table=ekskul", available: true, key: "eks" },
    { category: "Data Kelompok Mapel", source: "Tidak ada endpoint", available: false, note: "Dikelola lokal pada data mapel." },
    { category: "Gabung Mapel", source: "Tidak ada endpoint", available: false, note: "Dikelola lokal pada data mapel." },
    { category: "Data Mapping Rapor", source: "Tidak ada endpoint", available: false, note: "Pemetaan ID Dapodik diisi pada tiap mapel." },
    { category: "Data Logo dan TTD", source: "Tidak ada endpoint", available: false, note: "Atur pada Pengaturan." },
    { category: "Data Tanggal Rapor", source: "Tidak ada endpoint", available: false, note: "Diatur per semester pada Data Referensi." },
    { category: "Foto Siswa", source: "Tidak ada endpoint", available: false, note: "Tidak disediakan Web Service." }
  ];
  const filteredStudents = activeStudents.filter(s => (!classroomId || s.classroomId === classroomId) && (!program || data.classrooms.find(c => c.id === s.classroomId)?.program === program) && `${s.name} ${s.nisn} ${s.nis}`.toLowerCase().includes(search.toLowerCase())).sort((a,b)=>a.name.localeCompare(b.name,"id") || (a.nisn||"").localeCompare(b.nisn||""));
  const totalStudentPages = Math.max(1, Math.ceil(filteredStudents.length / studentPageSize));
  const safeStudentPage = Math.min(Math.max(1, studentPage), totalStudentPages);
  const studentStartIdx = (safeStudentPage - 1) * studentPageSize;
  const pagedStudents = filteredStudents.slice(studentStartIdx, studentStartIdx + studentPageSize);
  const activeGrades = data.grades.filter(g => g.semester === semester && g.score !== null);
  const expectedCount = activeStudents.reduce((n, s) => n + activeSubjects.filter(m => m.program === data.classrooms.find(c => c.id === s.classroomId)?.program).length, 0);
  const completion = expectedCount ? Math.min(100, Math.round(activeGrades.length / expectedCount * 100)) : 0;
  useEffect(() => { if (!toast || toast.error) return; const id = setTimeout(() => setToast(null), 5000); return () => clearTimeout(id); }, [toast]);
  useEffect(() => {
    if (!jobs.some(j => j.status === "queued" || j.status === "running")) return;
    const id = setInterval(async () => {
      try {
        const res = await fetch("/api/jobs");
        if (res.ok) { const body = await res.json(); if (Array.isArray(body.jobs)) setJobs(body.jobs); }
      } catch {}
    }, 1500);
    return () => clearInterval(id);
  }, [jobs]);
  useEffect(() => {
    if (view !== "audit") return;
    const controller = new AbortController();
    const params = new URLSearchParams({ kind: "audit", q: auditQuery, offset: String(auditOffset), limit: String(auditLimit) });
    fetch(`/api/records?${params}`, { signal: controller.signal })
      .then(r => r.ok ? r.json() : null)
      .then(body => { if (body && !controller.signal.aborted) setAuditPage(body); })
      .catch(() => {});
    return () => controller.abort();
  }, [view, auditQuery, auditOffset, auditLimit, data.audit]);
  useEffect(() => {
    if (!editor && !importRows && !gtkRows && !assignmentSubject && !portalStudentTarget && !passwordModal) return;
    const previous = document.activeElement as HTMLElement | null;
    const bodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setEditor(null); setImportRows(null); setGtkRows(null); setAssignmentSubject(null); setPortalStudentTarget(null); setGeneratedPortalKey(""); setPasswordModal(false); }
      if (e.key === "Tab") {
        const items = Array.from(document.querySelectorAll<HTMLElement>(".modal button:not(:disabled), .modal input:not([hidden]), .modal select, .modal textarea, .modal a[href]"));
        const first = items[0], last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
      }
    };
    window.addEventListener("keydown", handler);
    return () => { window.removeEventListener("keydown", handler); document.body.style.overflow = bodyOverflow; previous?.focus(); };
  }, [editor, importRows, gtkRows, assignmentSubject, portalStudentTarget, passwordModal]);
  function navigate(id: View, options?: { keepClass?: boolean }) {
    setView(id);
    setSearch("");
    if (!options?.keepClass) setClassroom("");
    setSubject("");
    setProgram("");
    setStudentPage(1);
    setSubjectPage(1);
    setMobile(false);
    window.history.pushState(null, "", `/?view=${id}`);
  }
  async function mutateWithResult(payload: Record<string, unknown>, message = "Perubahan berhasil disimpan."): Promise<{ ok: boolean; result?: unknown }> {
    setBusy(true);
    try {
      const response = await fetch("/api/app", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setData(result.data);
      if (Array.isArray(result.data.jobs)) setJobs(result.data.jobs);
      setToast({ message });
      return { ok: true, result: result.result };
    } catch (err) {
      setToast({ message: err instanceof Error ? err.message : "Tidak dapat menyimpan.", error: true });
      return { ok: false };
    } finally {
      setBusy(false);
    }
  }
  async function act(payload: Record<string, unknown>, message = "Perubahan berhasil disimpan.") {
    const res = await mutateWithResult(payload, message);
    return res.ok;
  }
  async function refresh() {
    setBusy(true);
    try { const r = await fetch("/api/app"); const result = await r.json(); if (!r.ok) throw new Error(result.error); setData(result); if (Array.isArray(result.jobs)) setJobs(result.jobs); setToast({ message: "Data sudah diperbarui." }); }
    catch (e) { setToast({ error: true, message: e instanceof Error ? e.message : "Koneksi gagal." }); } finally { setBusy(false); }
  }
  async function startZipJob(action: "create" | "retry", jobId?: string) {
    setBusy(true);
    try {
      const response = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action === "retry" ? { action, jobId } : { action, classroomId, docType: zipDocType })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      if (Array.isArray(result.jobs)) setJobs(result.jobs);
      setToast({ message: action === "retry" ? "Antrean ZIP dijalankan ulang." : "Arsip ZIP PDF ditambahkan ke antrean." });
    } catch (err) {
      setToast({ error: true, message: err instanceof Error ? err.message : "Gagal mengantrekan ZIP." });
    } finally { setBusy(false); }
  }
  function openEditor(kind: string, row?: object) {
    let fields: Field[] = []; let record: Record<string, unknown> = {}; let title = "";
    const programField: Field = { key: "program", label: "Paket pendidikan", type: "select", options: ["A", "B"].map(v => ({ value: v, label: `Paket ${v}` })) };
    if (kind === "classrooms") {
      title = "rombongan belajar"; record = { name: "", program: "A", phase: "A", level: "", semester, tutorId: "", waliId: "" };
      fields = [{ key: "name", label: "Nama rombel", required: true }, programField, { key: "phase", label: "Fase" }, { key: "level", label: "Tingkat / kelas" }, { key: "semester", label: "Semester", required: true }, { key: "tutorId", label: "Tutor pendamping", type: "select", options: values(data.users.filter(u => u.active)) }, { key: "waliId", label: "Wali kelas", type: "select", options: values(data.users.filter(u => u.active && accountRoles(u).some(role => ["admin","wali"].includes(role)))) }];
    } else if (kind === "students") {
      title = "warga belajar"; record = { name: "", nisn: "", nis: "", gender: "L", birthPlace: "", birthDate: "", guardian: "", classroomId: classroomId || activeClasses[0]?.id || "" };
      fields = [{ key: "name", label: "Nama lengkap", required: true }, { key: "nisn", label: "NISN", hint: "10 digit, boleh kosong selama belum final." }, { key: "nis", label: "Nomor induk lokal" }, { key: "gender", label: "Jenis kelamin", type: "select", options: [{ value: "L", label: "Laki-laki" }, { value: "P", label: "Perempuan" }] }, { key: "classroomId", label: "Rombongan belajar", type: "select", options: values(activeClasses), required: true }, { key: "birthPlace", label: "Tempat lahir" }, { key: "birthDate", label: "Tanggal lahir", type: "date" }, { key: "guardian", label: "Nama orang tua / wali" }];
      fields.push(...[
        ["religion", "Agama"], ["familyStatus", "Status dalam keluarga"], ["childOrder", "Anak ke"],
        ["address", "Alamat peserta didik"], ["phone", "Telepon peserta didik"], ["originSchool", "Sekolah asal"],
        ["acceptedClass", "Diterima di kelas"], ["fatherName", "Nama ayah"], ["motherName", "Nama ibu"],
        ["parentAddress", "Alamat orang tua"], ["parentPhone", "Telepon orang tua"],
        ["fatherJob", "Pekerjaan ayah"], ["motherJob", "Pekerjaan ibu"], ["guardianAddress", "Alamat wali"],
        ["guardianPhone", "Telepon wali"], ["guardianJob", "Pekerjaan wali"]
      ].map(([key, label]) => ({ key, label })), { key: "acceptedDate", label: "Tanggal diterima", type: "date" });
    } else if (kind === "subjects") {
      title = "mata pelajaran"; record = { name: "", code: "", program: programs[0] || "A", group: "Umum", skk: 0, order: 0, reportName: "", teacherId: "", semester };
      fields = [{ key: "name", label: "Nama mata pelajaran", required: true }, { key: "code", label: "Kode mapel", required: true }, programField, { key: "group", label: "Kelompok", type: "select", options: ["Umum", "Pilihan", "Pemberdayaan", "Keterampilan"].map(v => ({ value: v, label: v })) }, { key: "skk", label: "SKK (Satuan Kredit Kompetensi)", type: "number", hint: "Beban belajar mata pelajaran. Contoh: 2 SKK. Isi sesuai struktur kurikulum PKBM." }, { key: "order", label: "Urutan tampil di rapor & leger", type: "number", hint: "Angka kecil tampil lebih awal pada kelompok mapel." }, { key: "reportName", label: "Nama tampilan di rapor (opsional)", hint: "Kosongkan untuk memakai nama mata pelajaran utama." }, { key: "teacherId", label: "Tutor pengampu", type: "select", options: values(data.users.filter(u => u.active && accountRoles(u).some(role => ["admin","tutor"].includes(role)))) }, { key: "semester", label: "Semester", required: true }];
      fields.splice(2,0,{ key:"dapodikId",label:"ID mata pelajaran Dapodik (opsional)",hint:"Gunakan ID dari kamus Dapodik untuk pengiriman nilai." });
    } else if (kind === "objectives") {
      title = "tujuan pembelajaran"; record = { subjectId: subjectId || activeSubjects[0]?.id || "", code: "", phase: selectedClass?.phase || "", kktpType: "deskripsi", kktpMinScore: null, description: "", criterion: "", experience: "Memahami", learningOutcome: "", reference: "", curriculumVersionId: "" };
      fields = [{ key: "subjectId", label: "Mata pelajaran", type: "select", options: values(activeSubjects), required: true }, { key: "code", label: "Kode tujuan", required: true }, { key: "phase", label: "Fase kurikulum", type: "select", options: [{ value: "", label: "Sesuai rombel/paket" }, ...["A", "B", "C", "D", "E", "F"].map(v => ({ value: v, label: `Fase ${v}` }))] }, { key: "learningOutcome", label: "Capaian Pembelajaran (CP)", type: "textarea" }, { key: "reference", label: "Referensi / versi regulasi CP", hint: "Cantumkan nomor keputusan, fase, dan masa berlaku." }, { key: "description", label: "Tujuan pembelajaran", type: "textarea", required: true }, { key: "kktpType", label: "Pendekatan KKTP", type: "select", options: [{ value: "deskripsi", label: "Deskripsi Kriteria (Kualitatif)" }, { value: "rubrik", label: "Rubrik 4 Tingkat" }, { value: "interval", label: "Interval Nilai" }] }, { key: "kktpMinScore", label: "Batas minimal interval KKTP (opsional, 0–100)", type: "score", hint: "Diisi bila memakai pendekatan Interval Nilai; kosongkan jika kualitatif/rubrik." }, { key: "criterion", label: "Deskripsi KKTP (Kriteria Ketercapaian)", type: "textarea" }, { key: "experience", label: "Pengalaman belajar", type: "select", options: ["Memahami", "Mengaplikasi", "Merefleksi"].map(v => ({ value: v, label: v })) }];
    } else if (kind === "assessments") {
      title = "asesmen"; record = { name: "", classroomId: classroomId || activeClasses[0]?.id || "", subjectId: subjectId || activeSubjects[0]?.id || "", objectiveId: "", type: "Formatif", weight: 1, date: new Date().toISOString().slice(0, 10) };
      const objectiveOptions = data.objectives.map(o => ({ value: o.id, label: `${activeSubjects.find(s => s.id === o.subjectId)?.name || "Mapel"} · ${o.code} · ${o.description.slice(0, 50)}` }));
      fields = [{ key: "name", label: "Nama asesmen", required: true }, { key: "classroomId", label: "Rombongan belajar", type: "select", options: values(activeClasses), required: true }, { key: "subjectId", label: "Mata pelajaran", type: "select", options: values(activeSubjects), required: true }, { key: "objectiveId", label: "Tujuan pembelajaran (opsional)", type: "select", options: [{ value: "", label: "Tidak ditautkan" }, ...objectiveOptions], hint: "Pastikan TP berasal dari mata pelajaran yang sama." }, { key: "type", label: "Jenis asesmen", type: "select", options: ["Formatif", "Sumatif"].map(v => ({ value: v, label: v })) }, { key: "weight", label: "Bobot sumatif", type: "number", hint: "Proporsi relatif, misalnya 1:2. Bobot formatif tidak masuk pengolahan nilai akhir." }, { key: "date", label: "Tanggal asesmen", type: "date", required: true }];
    } else if (kind === "assessmentScores") {
      title = "hasil asesmen"; record = { assessmentId, studentId: "", score: null, feedback: "" };
      fields = [{ key: "score", label: "Nilai asesmen (0–100)", type: "score" }, { key: "feedback", label: "Umpan balik pembelajaran", type: "textarea", hint: "Catat bukti capaian, kebutuhan pendampingan, dan refleksi warga belajar." }];
    } else if (kind === "grades") {
      title = "nilai akhir"; record = { studentId: "", subjectId, semester, score: null, description: "" };
      fields = [{ key: "score", label: "Nilai akhir (0–100)", type: "score", hint: "Kosong berarti belum dinilai. Nilai 0 tetap dihitung sebagai nilai." }, { key: "description", label: "Deskripsi capaian kompetensi", type: "textarea", hint: "Tuliskan kompetensi yang sudah dikuasai dan yang perlu dikembangkan." }];
    } else if (kind === "homeroom") {
      title = "catatan wali kelas"; record = { studentId: "", semester, sick: 0, permitted: 0, absent: 0, note: "", extracurricular: "", cocurricular: "", achievement: "", decision: "" };
      fields = [{ key: "sick", label: "Sakit (hari)", type: "number" }, { key: "permitted", label: "Izin (hari)", type: "number" }, { key: "absent", label: "Tanpa keterangan (hari)", type: "number" }, { key: "cocurricular", label: "Kokurikuler & dimensi profil lulusan", type: "textarea" }, { key: "extracurricular", label: "Ekstrakurikuler", type: "textarea" }, { key: "achievement", label: "Prestasi", type: "textarea" }, { key: "note", label: "Catatan wali kelas", type: "textarea", required: true }, { key: "decision", label: "Keputusan kenaikan / kelulusan", hint: "Hanya diisi pada semester yang relevan." }];
    } else if (kind === "users") {
      title = "pengguna"; record = { name: "", titlePrefix: "", titleSuffix: "", email: "", role: "tutor", active: true };
      fields = [{ key: "name", label: "Nama lengkap (tanpa gelar)", required: true }, { key: "titlePrefix", label: "Gelar depan (opsional)", hint: "Contoh: Dr., H., Hj." }, { key: "titleSuffix", label: "Gelar belakang (opsional)", hint: "Contoh: S.Pd., M.Pd., S.Kom." }, { key: "username", label: "Username (untuk login)" }, { key: "email", label: "Email (opsional untuk tutor lokal)", type: "email", hint: "Boleh dikosongkan untuk tutor lokal; login memakai username." }, { key: "nip", label: "NIP / NUPTK (opsional)", hint: "Maksimal 30 karakter. Boleh kosong untuk tutor lokal non-Dapodik." }, { key: "role", label: "Peran", type: "select", options: Object.entries(roles).map(([value, label]) => ({ value, label })) }, { key: "password", label: row && "id" in row ? "Kata sandi baru (opsional)" : "Kata sandi", type: "password", required: !(row && "id" in row), hint: "Minimal 10 karakter (contoh default: pkbm123456)." }, { key: "active", label: "Akun aktif", type: "checkbox" }];
    }
    if (kind === "users") for (const role of staffRoles) {
      fields.push({key:`extra-${role}`,label:`Peran tambahan: ${roles[role]}`,type:"checkbox"});
      record[`extra-${role}`] = (row as Account)?.extraRoles?.includes(role) || false;
    }
    if (kind === "homeroom") for (const dimension of dimensions) {
      fields.push({key:dimension,label:`Rubrik: ${dimension}`,type:"select",options:["","Dengan bimbingan","Mandiri","Konsisten"].map(value => ({value,label:value || "Belum diamati"}))});
      record[dimension] = (row as Homeroom)?.rubric?.[dimension] || "";
    }
    if (kind === "objectives") fields.push({key:"curriculumVersionId",label:"Versi referensi kurikulum",type:"select",options:[{value:"",label:"Tanpa tautan"},...data.curriculumVersions.map(v => ({value:v.id,label:`Paket ${v.program} · ${v.title} · ${v.edition}`}))]});
    setEditor({ kind, title: `${row && "id" in row ? "Sunting" : "Tambah"} ${title}`, fields, record: { ...record, ...row } });
  }
  async function saveEditor(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!editor) return;
    const form = new FormData(e.currentTarget); const record = { ...editor.record };
    for (const field of editor.fields) {
      const value = form.get(field.key);
      if (field.type === "checkbox") record[field.key] = value === "on";
      else if (field.type === "number") record[field.key] = Number(value);
      else if (field.type === "score") record[field.key] = value === "" ? null : Number(value);
      else if (field.type === "password" && !value) delete record[field.key];
      else record[field.key] = value;
    }
    if (editor.kind === "users") {
      record.extraRoles = staffRoles.filter(role => role !== record.role && record[`extra-${role}`]);
      if (!String(record.username || "").trim() && String(record.name || "").trim()) {
        record.username = buildCleanUsername(String(record.name));
      }
      const rawEmail = String(record.email || "").trim();
      if (!rawEmail) {
        const stem = buildCleanUsername(String(record.username || record.name || "tutor"), { fallback: "tutor" }).slice(0, 32);
        record.email = `${stem}.${Date.now().toString(36)}@lokal.invalid`;
      }
    }
    if (editor.kind === "homeroom") record.rubric = Object.fromEntries(dimensions.filter(d => record[d]).map(d => [d,record[d]]));
    if (await act({ action: "save", kind: editor.kind, record })) setEditor(null);
  }
  async function previewImport(file?: File, kind: "grades" | "gtk" = "grades") {
    if (!file) return; setBusy(true);
    try {
      const form = new FormData(); form.set("file", file); form.set("semester", semester);
      if (kind === "gtk") form.set("kind", "gtk");
      const response = await fetch("/api/import", { method: "POST", body: form });
      const result = await response.json(); if (!response.ok) throw new Error(result.error);
      if (kind === "gtk") setGtkRows(result.records); else setImportRows(result.records);
    } catch (e) { setToast({ error: true, message: e instanceof Error ? e.message : "Impor gagal." }); }
    finally { setBusy(false); const input = kind === "gtk" ? gtkInput.current : importInput.current; if (input) input.value = ""; }
  }
  function filters(showClass = true) {
    const hasFilter = Boolean(search || program || (showClass && classroomId));
    return <div className="filters"><div className="search-field"><Search size={17} /><input aria-label="Cari data" value={search} onChange={e => { setSearch(e.target.value); setStudentPage(1); setSubjectPage(1); }} placeholder="Cari nama / NISN / kata kunci?" /></div><div className="filter-right"><select aria-label="Filter paket" value={program} onChange={e => { setProgram(e.target.value); setClassroom(""); setStudentPage(1); setSubjectPage(1); }}><option value="">Semua paket</option>{programs.map(p => <option key={p} value={p}>Paket {p}</option>)}</select>{showClass && <select aria-label="Filter rombel" value={classroomId} onChange={e => { setClassroom(e.target.value); setSubject(""); setStudentPage(1); }}><option value="">Semua rombel</option>{activeClasses.filter(c => !program || c.program === program).sort((a,b)=>a.name.localeCompare(b.name,"id",{numeric:true})).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}{hasFilter && <button type="button" className="button tiny secondary" onClick={() => { setSearch(""); setProgram(""); setClassroom(""); setSubject(""); setStudentPage(1); setSubjectPage(1); }}>Reset</button>}</div></div>;
  }
  const addButton = (kind: string, label: string) => <button className="button primary" onClick={() => openEditor(kind)}><Plus size={17} />{label}</button>;
  const editButton = (kind: string, row: object) => <button className="icon-button" title="Sunting" aria-label="Sunting" onClick={() => openEditor(kind, row)}><Pencil size={16} /></button>;
  async function confirmDeleteRecord(kind: string, id: string, title: string, description: string, detail?: string, successMsg = "Data berhasil dihapus.") {
    if (await confirmAction({ title, description, detail, variant: "danger", icon: "delete", confirmText: "Ya, Hapus" })) {
      await act({ action: "delete", kind, id }, successMsg);
    }
  }
  const progress = <div className="progress-track"><span style={{ width: `${completion}%` }} /></div>;
  async function reportAction(report: Report, transition: string) {
    let reason = "";
    if (["return", "revise"].includes(transition)) {
      const isRevise = transition === "revise";
      const response = await promptAction({
        title: isRevise ? "Buka Revisi Rapor Terbit" : "Kembalikan Pengajuan Rapor",
        description: isRevise
          ? "Snapshot rapor lama tetap diarsipkan. Nilai akan dibuka kembali agar dapat diperbaiki dan diterbitkan sebagai revisi baru."
          : "Pengajuan rapor akan dikembalikan untuk diperbaiki oleh wali kelas/tutor.",
        detail: `${report.snapshot.student.name} · Revisi ${report.revision}`,
        variant: "warning",
        icon: "edit",
        inputLabel: isRevise ? "Alasan pembukaan revisi rapor" : "Alasan pengembalian rapor",
        inputPlaceholder: "Contoh: Perbaikan deskripsi capaian atau koreksi kehadiran…",
        confirmText: isRevise ? "Buka Revisi" : "Kembalikan Rapor"
      });
      if (!response) return;
      reason = response;
    }
    void act({ action: "report", id: report.id, transition, reason }, "Status rapor berhasil diperbarui.");
  }
  return <div className="app-layout">
    <AlpineDialogHost />
    {mobile && <div className="sidebar-overlay" onClick={() => setMobile(false)} />}
    <aside className={`sidebar ${mobile ? "open" : ""}`}>
      <button className="brand" onClick={() => navigate("dashboard")}>
        <BrandIcon size={40} />
        <span className="brand-wordmark">e-Rapor</span>
      </button>
      <div className="institution-mini" role="button" tabIndex={0} style={{ cursor: "pointer" }} title="Lihat identitas lengkap PKBM & ganti semester" onClick={() => { window.location.href = "/?view=select-pkbm"; }} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") window.location.href = "/?view=select-pkbm"; }}>
        <span className="institution-avatar">
          {data.institution.logo ? (
            <img src={data.institution.logo} alt="" style={{ width: 20, height: 20, objectFit: "contain" }} />
          ) : (
            <GraduationCap size={16} strokeWidth={1.75} />
          )}
        </span>
        <span>
          <strong>{data.institution.name}</strong>
          <small>{data.institution.npsn ? `NPSN ${data.institution.npsn}` : "Pendidikan Kesetaraan"}</small>
        </span>
      </div>
      <nav>{sidebarNav.map(group => {
        const items = group.items.filter(item => !item.roles || item.roles.includes(data.user.role));
        if (!items.length) return null;
        return (
          <div className="nav-group" key={group.group}>
            <p>{group.group}</p>
            {items.map(item => {
              const hasChildren = Boolean(item.children?.length);
              const isProgramItem = item.programScope !== undefined;
              const active = hasChildren
                ? item.children!.some(c => c.id === view)
                : isProgramItem
                  ? item.programScope === ""
                    ? view === "dashboard" && workspaceProgram === ""
                    : workspaceProgram === item.programScope
                  : item.id === "printReports"
                    ? isPrintView(view)
                    : view === item.id;
              const isOpen = openMenu === item.id || active;
              if (hasChildren) {
                return (
                  <div className="nav-parent" key={item.id}>
                    <button type="button" aria-expanded={isOpen} onClick={() => setOpenMenu(isOpen && !active ? "" : item.id)} className={`nav-item nav-parent-btn ${active ? "parent-active" : ""}`}>
                      <item.icon size={16} strokeWidth={active ? 2 : 1.6} />
                      <span>{item.label}</span>
                      <ChevronDown size={14} strokeWidth={1.75} className={`nav-chevron nav-caret ${isOpen ? "open" : ""}`} />
                    </button>
                    {isOpen && (
                      <div className="nav-sub">
                        {item.children!.map(sub => {
                          const subActive = view === sub.id;
                          return (
                            <button key={sub.id} type="button" aria-current={subActive ? "page" : undefined} onClick={() => navigate(sub.id)} className={`nav-sub-item ${subActive ? "active" : ""}`}>
                              <span className={`nav-sub-dot ${subActive ? "active" : ""}`} />
                              <span>{sub.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              }
              return (
                <button key={item.keyId || item.id} type="button" aria-current={active ? "page" : undefined} onClick={() => { if (isProgramItem) { const nextProg = item.programScope || ""; setWorkspaceProgram(nextProg); setProgram(""); setClassroom(""); setSubject(""); setStudentPage(1); const keepViews: View[] = ["dashboard", "students", "classrooms", "subjects", "cocurricular", "reports", "printReports", "printSupplement", "printLeger", "analytics", "sendGrades"]; if (nextProg === "" || !keepViews.includes(view)) navigate("dashboard"); setMobile(false); return; } navigate(item.id); }} className={`nav-item ${active ? "active" : ""}`}>
                  <item.icon size={16} strokeWidth={active ? 2 : 1.6} />
                  <span>{item.label}</span>
                  {item.programScope === "B" && <span className="nav-pkg-dot pkg-b" />}
                  {item.programScope === "C" && <span className="nav-pkg-dot pkg-c" />}
                  {item.id === "dapodik" && <span className={`nav-dot ${data.connection.lastSync ? "connected" : ""}`} />}
                  {active && <ChevronRight size={13} strokeWidth={1.75} className="nav-chevron" />}
                </button>
              );
            })}
          </div>
        );
      })}</nav>
      <div className="sidebar-footer"><span className="user-avatar">{data.user.name.slice(0, 2).toUpperCase()}</span><span><strong title={formatPersonName(data.user)}>{formatPersonName(data.user)}</strong><small>{roles[data.user.role]}</small></span><button className="icon-button" aria-label="Ganti kata sandi" title="Ganti kata sandi" onClick={() => setPasswordModal(true)}><KeyRound size={16} /></button><button className="icon-button" aria-label="Keluar" title="Keluar" onClick={async () => { await fetch("/api/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"action":"logout"}' }); window.location.href = "/"; }}><LogOut size={17} /></button></div>
    </aside>
    <div className="main-wrap"><header className="topbar"><div className="topbar-left"><button className="icon-button mobile-menu" aria-label="Buka menu" onClick={() => setMobile(true)}><Menu size={20} /></button><div className="breadcrumbs"><span className="breadcrumbs-brand">e-Rapor <span className="breadcrumbs-ver">v{APP_VERSION}</span></span><ChevronRight size={14} className="breadcrumbs-sep" /><strong className="breadcrumbs-current">{titles[view][0]}</strong></div></div><div className="topbar-right">{accountRoles(data.user).length > 1 && <select aria-label="Peran aktif" className="role-switcher" value={data.user.role} onChange={async e => { const r = await fetch("/api/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "switch-role", role: e.target.value }) }); if (r.ok) location.assign("/"); else setToast({ message: "Tidak dapat berganti peran.", error: true }); }}>{accountRoles(data.user).map(role => <option key={role} value={role}>{roles[role]}</option>)}</select>}<span className="semester-chip" title={semester}><span className="live-dot" />{semester}</span><ThemeToggle /><button className="icon-button topbar-help" title="Panduan aplikasi" onClick={() => window.open("/panduan", "_blank")}><CircleHelp size={18} /></button><span className="user-avatar small topbar-avatar">{data.user.name.slice(0, 2).toUpperCase()}</span></div></header>
      <main className="main-content">{data.impersonator && <div className="impersonate-banner"><div className="impersonate-banner-info"><ShieldCheck size={17} /><span><strong>Mode Login As:</strong> Anda masuk sebagai <strong>{formatPersonName(data.user)}</strong> ({roles[data.user.role]}) · Admin asal: {data.impersonator.name}</span></div><button type="button" className="button tiny primary" onClick={async () => { const r = await fetch("/api/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"action":"stop-impersonate"}' }); if (r.ok) window.location.href = "/?view=users"; else setToast({ message: "Gagal kembali ke Administrator.", error: true }); }}><RotateCcw size={13} />Kembali ke Administrator</button></div>}<div className="page-heading"><div><div className="eyebrow">{view === "dashboard" ? "SELAMAT DATANG DI E-RAPOR" : "E-RAPOR PENDIDIKAN KESETARAAN"}</div><h1>{view === "dashboard" ? `Selamat datang, ${data.user.name.split(" ")[0]} 👋` : titles[view][0]}</h1><p>{titles[view][1]}</p></div><div className="heading-actions">{view === "dashboard" ? <button className="button secondary" onClick={() => navigate("reports")}><FileText size={17} />Lihat rapor<ArrowRight size={15} /></button> : <button className="button secondary" disabled={busy} onClick={refresh}><RefreshCw size={16} className={busy ? "spin" : ""} />Perbarui</button>}</div></div>
      {!isTutor && (["dashboard", "students", "classrooms", "subjects", "cocurricular", "reports", "analytics", "sendGrades"] as View[]).includes(view) && (
        <div className="card" style={{ padding: "8px 14px", marginBottom: 14 }}>
          <div className="subtab-bar" style={{ border: 0, padding: 0, background: "transparent" }} role="tablist" aria-label="Tab jenjang paket pendidikan kesetaraan">
            {([
              { id: "" as const, label: "Semua Paket", count: allActiveClasses.length },
              { id: "A" as const, label: "Paket A (I–VI)", count: allActiveClasses.filter(c => c.program === "A").length },
              { id: "B" as const, label: "Paket B (VII–IX)", count: allActiveClasses.filter(c => c.program === "B").length },
            ]).map(t => (
              <button
                key={t.id || "all"}
                type="button"
                role="tab"
                aria-selected={workspaceProgram === t.id}
                className={`subtab-btn ${workspaceProgram === t.id ? "active" : ""}`}
                onClick={() => {
                  setWorkspaceProgram(t.id);
                  setProgram("");
                  setClassroom("");
                  setSubject("");
                  setStudentPage(1);
                }}
              >
                {t.label} ({t.count})
              </button>
            ))}
          </div>
        </div>
      )}

      {view === "assessments" && <>
        <div className="info-banner"><Sparkles size={22} /><div><strong>Asesmen menjadi bagian dari proses belajar.</strong><p>Formatif membantu memberi umpan balik. Nilai akhir dihitung hanya dari sumatif dengan bobot yang ditetapkan tutor, lalu ditinjau sebelum diterbitkan.</p></div></div>
        <section className="card"><div className="card-heading"><div><h2>Perencanaan asesmen</h2><p>Tautkan asesmen pada tujuan pembelajaran yang relevan</p></div>{["admin", "tutor"].includes(data.user.role) && addButton("assessments", "Tambah asesmen")}</div>
          <div className="grade-selectors"><label>Filter rombel<select value={classroomId} onChange={e => setClassroom(e.target.value)}><option value="">Semua rombel</option>{activeClasses.map(c => <option key={c.id} value={c.id}>{c.name} · Paket {c.program}</option>)}</select></label><label>Filter mapel<select value={subjectId} onChange={e => setSubject(e.target.value)}><option value="">Semua mapel</option>{activeSubjects.filter(s => !selectedClass || s.program === selectedClass.program).map(s => <option key={s.id} value={s.id}>{s.name} · Paket {s.program}</option>)}</select></label></div>
          {(() => { const filteredAssessments = data.assessments.filter(a => activeClassIds.has(a.classroomId) && (!classroomId || a.classroomId === classroomId) && (!subjectId || a.subjectId === subjectId)); const totalPages = Math.max(1, Math.ceil(filteredAssessments.length / assessmentPageSize)); const safePage = Math.min(assessmentPage, totalPages); const pagedAssessments = filteredAssessments.slice((safePage - 1) * assessmentPageSize, safePage * assessmentPageSize); return <><div className="table-scroll"><table className="responsive-table"><thead><tr><th>Asesmen</th><th>Rombel / mapel</th><th>Jenis</th><th>Bobot</th><th>Tanggal</th><th /></tr></thead><tbody>{pagedAssessments.map(a => <tr key={a.id}><td data-label="Asesmen"><strong>{a.name}</strong><small className="cell-sub">{data.objectives.find(o => o.id === a.objectiveId)?.code || "Belum ditautkan ke TP"}</small></td><td data-label="Rombel / mapel">{className(a.classroomId)}<small className="cell-sub">{data.subjects.find(s => s.id === a.subjectId)?.name}</small></td><td data-label="Jenis"><Badge color={a.type === "Formatif" ? "green" : "blue"}>{a.type}</Badge></td><td data-label="Bobot">{a.type === "Sumatif" ? a.weight : "—"}</td><td data-label="Tanggal">{date(a.date)}</td><td data-label="Aksi"><div className="row-actions"><button className="button tiny secondary" onClick={() => { setAssessment(a.id); setAssessmentScorePage(1); }}>Hasil asesmen</button>{["admin", "tutor"].includes(data.user.role) && editButton("assessments", a)}{["admin", "tutor"].includes(data.user.role) && <button type="button" className="icon-button danger-icon" title="Hapus asesmen" aria-label={`Hapus asesmen ${a.name}`} disabled={busy} onClick={() => void confirmDeleteRecord("assessments", a.id, `Hapus Asesmen ${a.name}?`, "Asesmen beserta nilai hasil asesmen yang terkait akan dihapus.", `${className(a.classroomId)} · ${data.subjects.find(s => s.id === a.subjectId)?.name || ""} (${a.type})`, "Asesmen dihapus.")}><Trash2 size={15} /></button>}</div></td></tr>)}</tbody></table></div><TablePaginationBar total={filteredAssessments.length} page={safePage} pageSize={assessmentPageSize} onPageChange={setAssessmentPage} onPageSizeChange={n => { setAssessmentPageSize(n); setAssessmentPage(1); }} label="asesmen" /></>; })()}
          {!data.assessments.length && <Empty icon={BookOpen} title="Rancang asesmen yang bermakna" description="Buat asesmen formatif atau sumatif. Warga belajar dinilai berdasarkan rombel dan mapel yang ditetapkan." />}
        </section>
        {assessmentId && data.assessments.some(a => a.id === assessmentId) && (() => { const curAss = data.assessments.find(a => a.id === assessmentId)!; const assStudents = activeStudents.filter(s => s.classroomId === curAss.classroomId); const totalPages = Math.max(1, Math.ceil(assStudents.length / assessmentScorePageSize)); const safePage = Math.min(assessmentScorePage, totalPages); const pagedAssStudents = assStudents.slice((safePage - 1) * assessmentScorePageSize, safePage * assessmentScorePageSize); return <section className="card archive-card"><div className="card-heading"><div><h2>{curAss.name}</h2><p>Nilai dan umpan balik per warga belajar</p></div><Badge color="blue">{curAss.type}</Badge></div><div className="table-scroll"><table className="responsive-table"><thead><tr><th>Warga belajar</th><th>Nilai</th><th>Umpan balik</th><th /></tr></thead><tbody>{pagedAssStudents.map(s => { const score = data.assessmentScores.find(g => g.assessmentId === assessmentId && g.studentId === s.id); return <tr key={s.id}><td data-label="Warga belajar"><strong>{s.name}</strong></td><td data-label="Nilai"><span className="score-value">{scoreDisplay(score?.score ?? null)}</span></td><td data-label="Umpan balik" className="description-cell">{score?.feedback || "Belum ada umpan balik."}</td><td data-label="Aksi">{["admin", "tutor"].includes(data.user.role) && editButton("assessmentScores", score || { assessmentId, studentId: s.id })}</td></tr>; })}</tbody></table></div><TablePaginationBar total={assStudents.length} page={safePage} pageSize={assessmentScorePageSize} onPageChange={setAssessmentScorePage} onPageSizeChange={n => { setAssessmentScorePageSize(n); setAssessmentScorePage(1); }} label="warga belajar" /></section>; })()}
        {["admin", "tutor"].includes(data.user.role) && <section className="card archive-card"><div className="card-heading"><div><h2>Olah nilai akhir dari sumatif</h2><p>Rata-rata berbobot, pembulatan 2 desimal. Seluruh sumatif harus lengkap. Deskripsi tetap ditinjau tutor.</p></div></div><div className="grade-selectors"><label>Rombel pengolahan<select value={classroomId} onChange={e => { setClassroom(e.target.value); setSubject(""); }}><option value="">Pilih rombel</option>{activeClasses.map(c => <option value={c.id} key={c.id}>{c.name}</option>)}</select></label><label>Mapel pengolahan<select value={subjectId} onChange={e => setSubject(e.target.value)}><option value="">Pilih mapel</option>{activeSubjects.filter(s => !selectedClass || s.program === selectedClass.program).map(s => <option key={s.id} value={s.id}>{s.name} · Paket {s.program}</option>)}</select></label><button className="button primary" disabled={busy || !classroomId || !subjectId} onClick={async () => { if (await confirmAction({ title: "Olah Nilai Akhir dari Sumatif?", description: "Perbarui nilai akhir seluruh warga belajar pada rombel ini berdasarkan bobot asesmen sumatif? Deskripsi yang sudah ada tetap dipertahankan.", detail: `${className(classroomId)} · ${data.subjects.find(s => s.id === subjectId)?.name || ""}`, variant: "primary", icon: "generate", confirmText: "Olah Nilai Akhir" })) void act({ action: "calculate", classroomId, subjectId }, "Nilai sumatif berhasil diolah. Tinjau deskripsi di menu Penilaian."); }}><ClipboardCheck size={16} />Olah nilai akhir</button></div></section>}
      </>}

      {view === "sendGrades" && data.user.role === "admin" && (
        <SendGrades
          reports={activeReports}
          semester={semester}
          defaultProgram={workspaceProgram}
          sentReceipts={data.sentReceipts}
          centralSyncConfirmations={data.centralSyncConfirmations}
          onConfirmCentral={payload => act({ action: "confirm-central-sync", ...payload }, `Status sinkronisasi pusat Paket ${payload.program} diperbarui.`)}
          onSent={() => void refresh()}
        />
      )}
      {view === "references" && isAdmin && (
        <ReferencePanel
          data={data}
          semester={semester}
          activeClasses={activeClasses}
          activeStudents={activeStudents}
          activeSubjects={activeSubjects}
          busy={busy}
          onAct={act}
          useSubject={(row, dapodik) =>
            openEditor("subjects", {
              code: row.code,
              dapodikId: dapodik && /^[0-9]+$/.test(row.code) ? row.code : "",
              name: row.name,
              program: ["A", "B", "C"].includes(row.program) ? row.program : programs[0] || "A",
              group: /pemberdayaan/i.test(row.name) ? "Pemberdayaan" : /keterampilan/i.test(row.name) ? "Keterampilan" : "Umum"
            })
          }
          onNavigateSubjects={() => navigate("subjects")}
          onToast={(message, error) => setToast({ message, error })}
        />
      )}
      {view === "dashboard" && (isTutor ? (
        <TutorDashboard
          data={data}
          semester={semester}
          activeClasses={activeClasses}
          activeStudents={activeStudents}
          activeSubjects={activeSubjects}
          activeReports={activeReports}
          waliClasses={waliClasses}
          onOpenObjectives={sid => { navigate("objectives"); setSubject(sid); }}
          onOpenGrades={(cid, sid) => { navigate("grades"); setClassroom(cid); setSubject(sid); }}
          onOpenAnalytics={() => { setAnalyticsSubTab("ai"); navigate("analytics"); }}
          onOpenHomeroom={(cid, tab) => {
            if (tab === "cocurricular") {
              navigate("cocurricular");
              setClassroom(cid);
              return;
            }
            setHomeroomStartTab(tab);
            navigate("homeroom");
            setClassroom(cid);
          }}
          onOpenReports={cid => { navigate("reports"); setClassroom(cid); }}
          onOpenPrint={(cid, mode) => { navigate(viewForPrintMode(mode)); setClassroom(cid); }}
        />
      ) : (() => {
        const packageMetrics = programs.map(p => {
          const classes = activeClasses.filter(c => c.program === p);
          const students = activeStudents.filter(s => classes.some(c => c.id === s.classroomId));
          const pkgSubjects = activeSubjects.filter(m => m.program === p);
          const expected = students.length * pkgSubjects.length;
          const filled = expected ? activeGrades.filter(g => students.some(s => s.id === g.studentId) && pkgSubjects.some(m => m.id === g.subjectId)).length : 0;
          const pubCount = students.filter(s => activeReports.some(r => r.studentId === s.id && r.status === "PUBLISHED")).length;
          return {
            program: p,
            students: students.length,
            classrooms: classes.length,
            gradePct: expected ? Math.min(100, Math.round((filled / expected) * 100)) : 0,
            published: pubCount,
            publishedPct: students.length ? Math.round((pubCount / students.length) * 100) : 0
          };
        });
        const reportCounts = activeStudents.reduce((acc, s) => {
          const rev = data.revisions?.[s.id];
          const rep = activeReports.filter(r => r.studentId === s.id).sort((a, b) => b.revision - a.revision)[0];
          if (rev) acc.revision++;
          else if (!rep) acc.draft++;
          else if (rep.status === "PUBLISHED") acc.published++;
          else if (rep.status === "REVIEWED") acc.reviewed++;
          else acc.submitted++;
          return acc;
        }, { published: 0, reviewed: 0, submitted: 0, revision: 0, draft: 0 });
        const maleCount = activeStudents.filter(s => s.gender === "L").length;
        const femaleCount = activeStudents.filter(s => s.gender === "P").length;
        const homeroomDoneCount = activeStudents.filter(s => data.homeroom.some(h => h.studentId === s.id && h.semester === semester && h.note.trim())).length;
        const classProgressRows = activeClasses.slice(0, 8).map(c => {
          const members = activeStudents.filter(s => s.classroomId === c.id);
          const subjs = activeSubjects.filter(m => m.program === c.program);
          const exp = members.length * subjs.length;
          const filled = exp ? members.reduce((sum, s) => sum + subjs.filter(m => { const g = data.grades.find(x => x.studentId === s.id && x.subjectId === m.id && x.semester === semester); return g?.score != null && !!g.description.trim(); }).length, 0) : 0;
          const noted = members.filter(s => data.homeroom.some(h => h.studentId === s.id && h.semester === semester && h.note.trim())).length;
          const pub = members.filter(s => activeReports.some(r => r.studentId === s.id && r.status === "PUBLISHED")).length;
          return { classroom: c, members: members.length, gradePct: exp ? Math.round((filled / exp) * 100) : 0, noted, pub };
        });
        return <>
          <section className="status-strip card">
            <div className="status-strip-info">
              <Badge color={data.connection.lastSync ? "green" : "amber"}><Database size={12} />{data.connection.lastSync ? `Dapodik: ${date(data.connection.lastSync)}` : "Dapodik belum tersinkron"}</Badge>
              <span className="muted">{data.institution.name}{data.institution.npsn ? ` · NPSN ${data.institution.npsn}` : ""} · {programs.length ? programs.map(p => `Paket ${p}`).join(", ") : "Belum ada paket aktif"}</span>
            </div>
            <div className="button-group">
              <button className="button tiny primary" onClick={() => navigate(data.students.length ? "reports" : "students")}>{data.students.length ? "Status Penilaian" : "Kelola data"}<ArrowRight size={13} /></button>
              <button className="button tiny secondary" onClick={() => navigate("printReports")}><Printer size={13} />Cetak Rapor</button>
              <button className="button tiny secondary" onClick={() => navigate("grades")}>Penilaian</button>
            </div>
          </section>
          <section className="metrics">
            <Metric icon={Users} label="Warga belajar" value={activeStudents.length} subtitle={`${activeClasses.length} rombel · ${maleCount} L / ${femaleCount} P`} color="blue" />
            <Metric icon={GraduationCap} label="Struktur akademik" value={`${activeSubjects.length} Mapel`} subtitle={programs.length ? programs.map(p => `Paket ${p}`).join(" · ") : "Mengikuti rombel aktif"} color="purple" />
            <Metric icon={ClipboardCheck} label="Progres penilaian" value={`${completion}%`} subtitle={`${activeGrades.length}/${expectedCount} nilai · ${homeroomDoneCount} catatan wali`} color="amber" />
            <Metric icon={FileCheck2} label="Rapor siap cetak" value={published} subtitle={`${activeStudents.length ? Math.round((published / activeStudents.length) * 100) : 0}% dari ${activeStudents.length} warga belajar`} color="green" />
          </section>
          <div className="dashboard-columns"><section className="card academic-card"><div className="card-heading"><div><h2>Analitik paket &amp; capaian</h2><p>Perbandingan warga belajar, nilai, dan penerbitan semester ini</p></div><button className="text-button" onClick={() => navigate("analytics")}>Analisis lengkap <ArrowRight size={14} /></button></div>{programs.length ? <div className="chart-panel"><PackageComparisonChart items={packageMetrics} /></div> : <Empty icon={GraduationCap} title="Belum ada data rombel" description="Paket pendidikan dan grafik capaian akan tampil setelah data rombel tersedia." action={isAdmin && <button className="text-button" onClick={() => navigate("classrooms")}>Siapkan data akademik <ArrowRight size={14} /></button>} />}<div className="card-bottom"><span className="live-dot" />Semester {semester}<span>{programs.length} paket aktif</span></div></section>
          <section className="card checklist-card"><div className="card-heading"><div><h2>Status penerbitan</h2><p>Proporsi siklus rapor semester ini</p></div><span className="round-icon"><BarChart3 size={17} /></span></div>{activeStudents.length ? <div className="chart-panel"><ReportStatusDonut counts={reportCounts} /></div> : <div className="checklist compact-checklist">{[{ title: "Lengkapi profil PKBM", sub: "Identitas & penandatangan", done: !!data.institution.npsn && !!data.institution.head, to: "settings" }, { title: "Siapkan data akademik", sub: "Rombel, warga & mapel", done: !!activeStudents.length && !!activeSubjects.length, to: "classrooms" }, { title: "Lengkapi hasil belajar", sub: "Nilai & deskripsi capaian", done: completion === 100 && expectedCount > 0, to: "grades" }, { title: "Status & cetak rapor", sub: "Generate & cetak dokumen", done: published > 0 && published === activeStudents.length, to: "reports" }].map((item, i) => <button className="checklist-item" onClick={() => navigate(item.to as View)} key={item.title}><span className={`step-circle ${item.done ? "done" : ""}`}>{item.done ? <Check size={13} /> : i + 1}</span><span><strong>{item.title}</strong><small>{item.sub}</small></span><ChevronRight size={14} /></button>)}</div>}<div className="checklist-footer"><ShieldCheck size={15} /><button className="text-button" onClick={() => navigate("reports")}>Buka Status Penilaian <ArrowRight size={13} /></button></div></section></div>
          <div className="dashboard-columns bottom-columns">
            <section className="card">
              <div className="card-heading">
                <div><h2>Monitoring progres per kelas</h2><p>Kelengkapan nilai, catatan wali, dan rapor siap cetak</p></div>
                <button className="text-button" onClick={() => navigate("reports")}>Semua kelas <ArrowRight size={14} /></button>
              </div>
              {classProgressRows.length ? (<>
                <div className="table-scroll">
                  <table className="responsive-table">
                    <thead><tr><th>Rombel</th><th>Wali Kelas</th><th>Nilai</th><th>Wali</th><th>Rapor</th><th /></tr></thead>
                    <tbody>
                      {classProgressRows.slice((Math.min(dashClassPage, Math.max(1, Math.ceil(classProgressRows.length / dashClassPageSize))) - 1) * dashClassPageSize, Math.min(dashClassPage, Math.max(1, Math.ceil(classProgressRows.length / dashClassPageSize))) * dashClassPageSize).map(r => (
                        <tr key={r.classroom.id}>
                          <td data-label="Rombel"><strong>{r.classroom.name}</strong><small className="cell-sub">Paket {r.classroom.program} · {r.members} warga</small></td>
                          <td data-label="Wali">{personName(r.classroom.waliId)}</td>
                          <td data-label="Nilai"><strong>{r.gradePct}%</strong></td>
                          <td data-label="Catatan">{r.noted}/{r.members}</td>
                          <td data-label="Rapor"><Badge color={r.pub === r.members && r.members > 0 ? "green" : "amber"}>{r.pub}/{r.members}</Badge></td>
                          <td data-label="Aksi"><button type="button" className="text-button" onClick={() => { navigate("printReports"); setClassroom(r.classroom.id); }}>Cetak</button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              <TablePaginationBar total={classProgressRows.length} page={Math.min(dashClassPage, Math.max(1, Math.ceil(classProgressRows.length / dashClassPageSize)))} pageSize={dashClassPageSize} onPageChange={setDashClassPage} onPageSizeChange={n => { setDashClassPageSize(n); setDashClassPage(1); }} label="rombel" /></>) : <p className="muted padded">Belum ada rombongan belajar aktif.</p>}
            </section>
            <section className="card">
              <div className="card-heading"><div><h2>Aktivitas terbaru</h2><p>Jejak perubahan terakhir</p></div>{["admin", "operator", "kepala"].includes(data.user.role) && <button className="text-button" onClick={() => navigate("audit")}>Lihat semua <ArrowRight size={14} /></button>}</div>
              <div className="activity-list">{data.audit.slice(0, 5).map((a, i) => <div className="activity-item" key={a.id}><span className={`activity-dot dot-${i % 3}`} /><div><strong>{a.action}</strong><p>{a.actor} <span>·</span> {a.detail}</p></div><time suppressHydrationWarning>{new Date(a.at).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" })}</time></div>)}{!data.audit.length && <p className="muted padded">Aktivitas akan tampil sesuai hak akses Anda.</p>}</div>
            </section>
          </div>
        </>;
      })())}

      {view === "students" && <section className="card"><input ref={batchPhotoInput} type="file" hidden multiple accept="image/png,image/jpeg,image/webp" onChange={e => { void uploadBatchPhotos(e.target.files); e.target.value = ""; }} /><div className="card-heading"><div><h2>Daftar warga belajar <span className="count-pill">{activeStudents.length}</span></h2><p>Data pada semester aktif · urut abjad A–Z · pas foto 3×4 otomatis tampil pada Pelengkap Rapor</p></div>{isAdmin && <div className="button-group"><button type="button" className="button secondary" disabled={busy} onClick={() => batchPhotoInput.current?.click()} title="Nama file foto sesuai NISN/NIS, misal 0143776310.jpg"><Plus size={15} />Foto Massal (NISN)</button>{addButton("students", "Tambah lokal")}</div>}</div>{filters()}<div className="table-scroll"><table className="responsive-table ta-table"><thead><tr><th style={{ width: 58 }}>NO</th><th>Nama warga belajar</th><th>NISN / NIS</th><th>Paket</th><th>Rombel</th><th>Sumber</th><th /></tr></thead><tbody>{pagedStudents.map((s, idx) => <tr key={s.id}><td data-label="No" className="ta-no-cell">{studentStartIdx + idx + 1}</td><td data-label="Warga belajar"><div className="table-person">{s.photo ? <img src={s.photo} alt="" style={{ width: 34, height: 42, objectFit: "cover", borderRadius: 7, border: "1px solid var(--border)", flexShrink: 0 }} /> : <span className={`person-avatar ${s.gender === "P" ? "pink" : ""}`}>{s.name.slice(0, 2).toUpperCase()}</span>}<div><strong>{s.name}</strong><small>{s.gender === "L" ? "Laki-laki" : "Perempuan"}{s.photo ? " · Foto siap" : ""}</small></div></div></td><td data-label="NISN / NIS">{s.nisn || "Belum diisi"}<small className="cell-sub">{s.nis || "—"}</small></td><td data-label="Paket"><Badge color="blue">Paket {data.classrooms.find(c => c.id === s.classroomId)?.program}</Badge></td><td data-label="Rombel">{className(s.classroomId)}</td><td data-label="Sumber"><Badge color={s.source === "dapodik" ? "green" : "neutral"}>{s.source === "dapodik" ? "Dapodik" : "Input lokal"}</Badge></td><td data-label="Aksi">{isAdmin && <div className="row-actions"><label className="button tiny secondary" style={{ cursor: "pointer", margin: 0 }} title="Unggah pas foto 3×4 (maks 350 KB)">Foto<input type="file" hidden accept="image/png,image/jpeg,image/webp" onChange={e => { void uploadSinglePhoto(s, e.target.files?.[0]); e.target.value = ""; }} /></label>{editButton("students", s)}{s.source !== "dapodik" && <button type="button" className="icon-button danger-icon" title="Hapus warga belajar lokal" aria-label={`Hapus ${s.name}`} disabled={busy} onClick={() => void confirmDeleteRecord("students", s.id, `Hapus Warga Belajar ${s.name}?`, "Data warga belajar lokal yang belum memiliki catatan nilai atau rapor akan dihapus permanen.", `${s.name} · ${className(s.classroomId)}`, "Warga belajar lokal dihapus.")}><Trash2 size={15} /></button>}</div>}</td></tr>)}</tbody></table></div>{!filteredStudents.length && <Empty icon={Users} title="Belum ada warga belajar" description="Sinkronkan Dapodik atau tambahkan data lokal untuk memulai. Data lokal tidak dianggap sebagai hasil sinkronisasi." />}<TablePaginationBar total={filteredStudents.length} page={safeStudentPage} pageSize={studentPageSize} onPageChange={setStudentPage} onPageSizeChange={n => { setStudentPageSize(n); setStudentPage(1); }} label="warga belajar" /></section>}

      {view === "classrooms" && (() => {
        const filteredClasses = activeClasses.filter(c => (!program || c.program === program) && `${c.name} ${c.level} ${personName(c.waliId)}`.toLowerCase().includes(search.toLowerCase())).sort((a,b)=>a.program.localeCompare(b.program) || a.name.localeCompare(b.name,"id",{numeric:true}));
        const totalInView = filteredClasses.reduce((n, c) => n + activeStudents.filter(s => s.classroomId === c.id).length, 0);
        const lessons = data.dapodikLessons || [];
        const isElectiveStatusText = (s?: string) => { const v = String(s || "").trim(); return v === "11" || /pilihan|lintas\s*minat/i.test(v); };
        const electiveNamesFor = (cId: string) => {
          const raw = cId.replace(/^dapodik:/, "");
          const names = new Set<string>();
          for (const a of data.assignments) {
            if (a.classroomId !== cId) continue;
            const subj = activeSubjects.find(s => s.id === a.subjectId);
            if (subj && subj.group === "Pilihan") names.add(subj.reportName || subj.name);
          }
          for (const l of lessons) {
            if ((l.classroomId === raw || l.classroomId === cId) && isElectiveStatusText(l.statusKurikulum) && l.subjectName) names.add(l.subjectName);
          }
          return [...names];
        };
        const electiveOrphans = activeClasses.filter(c => {
          if (c.source !== "dapodik" || activeStudents.some(s => s.classroomId === c.id)) return false;
          const raw = c.id.replace(/^dapodik:/, "");
          const cLessons = lessons.filter(l => l.classroomId === raw || l.classroomId === c.id);
          return (cLessons.length > 0 && cLessons.every(l => isElectiveStatusText(l.statusKurikulum))) || /\b(?:mapel|matpel)\s+pilihan\b/i.test(c.name);
        });
        return <section className="card">
          <div className="card-heading">
            <div><h2>Rombongan belajar <span className="count-pill">{activeClasses.length}</span></h2><p>{totalInView} warga belajar · {programs.length ? programs.map(p => `Paket ${p}`).join(", ") : "Semester aktif"}</p></div>
            {isAdmin && <div className="button-group">{electiveOrphans.length > 0 && <button type="button" className="button secondary" disabled={busy} onClick={() => void act({ action: "dapodik", operation: "consolidate-electives" }, `${electiveOrphans.length} rombel mapel pilihan digabung ke kelas utama.`)}><Sparkles size={15} />Gabungkan Mapel Pilihan ({electiveOrphans.length})</button>}{addButton("classrooms", "Tambah rombel lokal")}</div>}
          </div>
          {filters(false)}
          {filteredClasses.length ? <div className="class-grid compact-class-grid">{filteredClasses.map(c => {
            const members = activeStudents.filter(s => s.classroomId === c.id);
            const memberIds = new Set(members.map(s => s.id));
            const pkgSubjects = activeSubjects.filter(m => m.program === c.program);
            const expected = members.length * pkgSubjects.length;
            const filled = expected ? activeGrades.filter(g => memberIds.has(g.studentId) && pkgSubjects.some(m => m.id === g.subjectId)).length : 0;
            const gradePct = expected ? Math.min(100, Math.round((filled / expected) * 100)) : 0;
            const pubCount = members.filter(s => activeReports.some(r => r.studentId === s.id && r.status === "PUBLISHED")).length;
            const electives = electiveNamesFor(c.id);
            return <article className="class-tile" key={c.id}>
              <div className="class-tile-head">
                <span className={`package-dot package-${c.program}`}>{c.program}</span>
                <div className="class-tile-title"><strong>{c.name}</strong><small>Paket {c.program} · Fase {c.phase || "—"} · Tingkat {c.level || "—"}</small></div>
                {isAdmin && <div className="row-actions">{editButton("classrooms", c)}{c.source !== "dapodik" && members.length === 0 && <button type="button" className="icon-button danger-icon" title="Hapus rombel lokal" aria-label={`Hapus rombel ${c.name}`} disabled={busy} onClick={() => void confirmDeleteRecord("classrooms", c.id, `Hapus Rombel ${c.name}?`, "Rombongan belajar lokal yang belum memiliki anggota warga belajar ini akan dihapus.", `${c.name} · Paket ${c.program}`, "Rombel lokal dihapus.")}><Trash2 size={15} /></button>}</div>}
              </div>
              <div className="class-tile-wali"><span><GraduationCap size={13} />{personName(c.waliId)}</span><Badge color={c.source === "dapodik" ? "green" : "neutral"}>{c.source === "dapodik" ? "Dapodik" : "Lokal"}</Badge></div>
              {electives.length > 0 && <div style={{ display: "flex", flexWrap: "wrap", gap: 4, alignItems: "center", fontSize: 11 }}><span className="muted" style={{ fontWeight: 600 }}>Pilihan:</span>{electives.map(name => <Badge key={name} color="amber">{name}</Badge>)}</div>}
              <div className="class-tile-stats">
                <div><strong>{members.length}</strong><span>Warga</span></div>
                <div><strong>{gradePct}%</strong><span>Nilai</span></div>
                <div><strong>{pubCount}/{members.length}</strong><span>Terbit</span></div>
              </div>
              <div className="progress-track"><span style={{ width: `${gradePct}%` }} /></div>
              <div className="class-tile-actions">
                <button className="text-button" onClick={() => { navigate("students"); setClassroom(c.id); }}>Warga</button>
                <button className="text-button" onClick={() => { navigate("grades"); setClassroom(c.id); }}>Nilai</button>
                {data.user.role !== "tutor" && <button className="text-button" onClick={() => { navigate("reports"); setClassroom(c.id); }}>Rapor</button>}
              </div>
            </article>;
          })}</div> : <Empty icon={GraduationCap} title="Belum ada rombongan belajar" description="Paket A, B, dan C akan aktif mengikuti rombel yang tersedia dari sinkronisasi Dapodik atau input lokal." />}
          <div className="table-footer"><span>Menampilkan {filteredClasses.length} dari {activeClasses.length} rombel</span><span>Semester {semester}</span></div>
        </section>;
      })()}

      {view === "subjects" && (
        <div className="stack">
          {isAdmin && (
            <div className="card" style={{ padding: "8px 14px" }}>
              <div className="subtab-bar" style={{ border: 0, padding: 0, background: "transparent" }}>
                <button type="button" className={`subtab-btn ${subjectSubTab === "list" ? "active" : ""}`} onClick={() => setSubjectSubTab("list")}>
                  1. Daftar Mata Pelajaran ({activeSubjects.length})
                </button>
                <button type="button" className={`subtab-btn ${subjectSubTab === "mapping" ? "active" : ""}`} onClick={() => setSubjectSubTab("mapping")}>
                  2. Mapping Tampilan Rapor &amp; Urutan
                </button>
              </div>
            </div>
          )}
          {subjectSubTab === "mapping" && isAdmin ? (
            <SubjectMappingPanel subjects={activeSubjects} programs={programs} busy={busy} onAct={act} />
          ) : (
            <section className="card"><div className="card-heading"><div><h2>Struktur mata pelajaran</h2><p>Mapel Dapodik &amp; mapel lokal non-Dapodik (Muatan Lokal, Pemberdayaan, Keterampilan)</p></div>{isAdmin && <div className="button-group">{((data.dapodikLessons?.length || 0) > 0 || data.connection.hasToken) && <button className="button secondary" disabled={busy} onClick={() => void act({ action: "dapodik", operation: "sync-subjects" }, "Mata pelajaran disinkronkan dari pembelajaran Dapodik.")}><RefreshCw size={15} className={busy ? "spin" : ""} />Sinkronkan mapel Dapodik</button>}{data.user.role === "admin" && <button type="button" className="button secondary" onClick={() => openEditor("users", { role: "tutor", password: initialPassword, active: true })}><Plus size={15} />Tutor lokal</button>}{addButton("subjects", "Tambah mapel lokal")}</div>}</div>
              {isAdmin && <div className="grade-context-bar" style={{ marginTop: 0 }}>
                <div className="grade-context-meta"><span>Template cepat mapel lokal (non-Dapodik):</span></div>
                <div className="button-group">
                  {[
                    { name: "Muatan Lokal / Bahasa Daerah", code: "MULOK", group: "Umum", skk: 2 },
                    { name: "Pemberdayaan Masyarakat", code: "PBD-LOK", group: "Pemberdayaan", skk: 2 },
                    { name: "Keterampilan Kewirausahaan", code: "KTR-KWR", group: "Keterampilan", skk: 2 },
                    { name: "Keterampilan Komputer / TIK", code: "KTR-TIK", group: "Keterampilan", skk: 2 },
                    { name: "Pendidikan Keagamaan / Tahfidz", code: "AGAMA-LOK", group: "Umum", skk: 2 }
                  ].map(preset => (
                    <button key={preset.code} type="button" className="button tiny secondary" onClick={() => openEditor("subjects", { ...preset, program: program || programs[0] || "B", semester })}>
                      <Plus size={12} />{preset.name}
                    </button>
                  ))}
                </div>
              </div>}
              {filters(false)}{(() => {
                const filteredSubjs = activeSubjects.filter(s => (!program || s.program === program) && s.name.toLowerCase().includes(search.toLowerCase()));
                const totalSubjPages = Math.max(1, Math.ceil(filteredSubjs.length / subjectPageSize));
                const safeSubjPage = Math.min(Math.max(1, subjectPage), totalSubjPages);
                const subjStart = (safeSubjPage - 1) * subjectPageSize;
                const pagedSubjs = filteredSubjs.slice(subjStart, subjStart + subjectPageSize);
                return <>
                  <div className="table-scroll"><table className="responsive-table ta-table"><thead><tr><th style={{ width: 58 }}>NO</th><th>Kode</th><th>Mata pelajaran</th><th>Paket</th><th>Kelompok</th><th>SKK (Beban Belajar)</th><th>Tutor</th><th /></tr></thead><tbody>{pagedSubjs.map((s, idx) => <tr key={s.id}><td data-label="No" className="ta-no-cell">{subjStart + idx + 1}</td><td data-label="Kode"><code>{s.code}</code>{s.dapodikId && <small className="cell-sub">Dapodik: {s.dapodikId}</small>}</td><td data-label="Mata pelajaran"><strong>{s.name}</strong><small className="cell-sub"><Badge color={s.source === "dapodik" ? "green" : "blue"}>{s.source === "dapodik" ? "Dapodik" : "Mapel Lokal"}</Badge></small></td><td data-label="Paket"><Badge color="blue">Paket {s.program}</Badge></td><td data-label="Kelompok">{s.group}</td><td data-label="SKK (Beban Belajar)">{s.skk}</td><td data-label="Tutor">{personName(s.teacherId)}</td><td data-label="Aksi"><div className="row-actions">{isAdmin && editButton("subjects", s)}{data.user.role === "admin" && <button className="button tiny secondary" onClick={() => setAssignmentSubject(s)}>Penugasan</button>}{isAdmin && <button type="button" className="icon-button danger-icon" title="Hapus mata pelajaran" aria-label={`Hapus ${s.name}`} disabled={busy} onClick={() => void confirmDeleteRecord("subjects", s.id, `Hapus Mata Pelajaran ${s.name}?`, "Mata pelajaran yang belum memiliki nilai, TP, atau asesmen akan dihapus permanen.", `${s.code} · Paket ${s.program} · ${s.group}`, "Mata pelajaran dihapus.")}><Trash2 size={15} /></button>}</div></td></tr>)}</tbody></table></div>
                  {!activeSubjects.length && <Empty icon={BookOpen} title="Susun struktur pembelajaran" description="Mata pelajaran dapat disinkronkan otomatis dari pembelajaran Dapodik atau ditambahkan secara lokal." />}
                  <TablePaginationBar total={filteredSubjs.length} page={safeSubjPage} pageSize={subjectPageSize} onPageChange={setSubjectPage} onPageSizeChange={n => { setSubjectPageSize(n); setSubjectPage(1); }} label="mata pelajaran" />
                </>;
              })()}</section>
          )}
        </div>
      )}

      {view === "objectives" && (
        <ObjectivesPanel
          activeClasses={activeClasses}
          classroomId={classroomId}
          setClassroom={setClassroom}
          data={data}
          activeSubjects={activeSubjects}
          subjectId={subjectId}
          busy={busy}
          setSubject={setSubject}
          onAddSingle={() => openEditor("objectives", subjectId ? { subjectId } : {})}
          onEdit={o => openEditor("objectives", o)}
          onNavigate={target => { const prevClass = classroomId; const prevSubj = subjectId; navigate(target); setClassroom(prevClass); setSubject(prevSubj); }}
          onAct={act}
        />
      )}

      {view === "grades" && <>
        <input ref={importInput} type="file" hidden accept=".xlsx" onChange={e => previewImport(e.target.files?.[0])} />
        <GradesPanel
          data={data}
          semester={semester}
          activeClasses={activeClasses}
          activeSubjects={activeSubjects}
          activeGrades={activeGrades}
          activeReports={activeReports}
          filteredStudents={filteredStudents}
          classroomId={classroomId}
          subjectId={subjectId}
          selectedClass={selectedClass}
          completion={completion}
          busy={busy}
          setClassroom={setClassroom}
          setSubject={setSubject}
          onNavigate={target => { const prevClass = classroomId; const prevSubj = subjectId; navigate(target); if (target === "reports" || target === "homeroom") setClassroom(prevClass); if (target === "objectives") setSubject(prevSubj); }}
          onEditGrade={record => openEditor("grades", record)}
          onTriggerImport={() => importInput.current?.click()}
          onAct={act}
        />
      </>}

      {view === "cocurricular" && canUseWaliTools && (
        <CocurricularPanel
          data={data}
          semester={semester}
          activeClasses={scopedWaliClasses}
          activeStudents={scopedWaliStudents}
          activeReports={activeReports}
          classroomId={classroomId}
          busy={busy}
          setClassroom={setClassroom}
          onAct={act}
        />
      )}

      {["homeroom","extracurricular","achievements","waliNotes"].includes(view) && canUseWaliTools && (
        <HomeroomPanel
          data={data}
          semester={semester}
          activeClasses={scopedWaliClasses}
          activeReports={activeReports}
          filteredStudents={scopedWaliFilteredStudents}
          classroomId={classroomId}
          focus={view === "extracurricular" ? "extracurricular" : view === "achievements" ? "achievements" : view === "waliNotes" ? "notes" : "attendance"}
          busy={busy}
          setClassroom={setClassroom}
          className={className}
          onEditSingle={record => openEditor("homeroom", record)}
          onNavigateCocurricular={() => { const prevClass = classroomId; navigate("cocurricular"); setClassroom(prevClass); }}
          onNavigateReports={() => { const prevClass = classroomId; navigate("reports"); setClassroom(prevClass); }}
          onAct={act}
        />
      )}

      {view === "analytics" && (
        <div className="stack">
          <div className="card" style={{ padding: "8px 14px" }}>
            <div className="subtab-bar" style={{ border: 0, padding: 0, background: "transparent" }}>
              <button type="button" className={`subtab-btn ${analyticsSubTab === "ai" ? "active" : ""}`} onClick={() => setAnalyticsSubTab("ai")}>
                1. Analisis Pembelajaran &amp; AI
              </button>
              <button type="button" className={`subtab-btn ${analyticsSubTab === "progress" ? "active" : ""}`} onClick={() => setAnalyticsSubTab("progress")}>
                2. Leger Kelas &amp; Perkembangan Siswa
              </button>
            </div>
          </div>
          {analyticsSubTab === "ai" ? (
            <AnalyticsPanel
              data={data}
              semester={semester}
              activeClasses={activeClasses}
              activeStudents={activeStudents}
              activeSubjects={activeSubjects}
              programs={programs}
              program={program}
              classroomId={classroomId}
              subjectId={subjectId}
              setProgram={setProgram}
              setClassroom={setClassroom}
              setSubject={setSubject}
              className={className}
              onOpenGrades={(cid, sid) => { navigate("grades"); setClassroom(cid); setSubject(sid); }}
            />
          ) : (
            <ProgressPanel
              data={data}
              semester={semester}
              activeClasses={activeClasses}
              activeStudents={activeStudents}
              activeSubjects={activeSubjects}
              classroomId={classroomId}
              setClassroom={setClassroom}
              onOpenPortal={student => { setPortalStudentTarget(student); setGeneratedPortalKey(""); }}
            />
          )}
        </div>
      )}

      {view === "reports" && canUseWaliTools && (
        <ReportsPanel
          data={data}
          semester={semester}
          programs={scopedWaliPrograms}
          activeClasses={scopedWaliClasses}
          activeStudents={scopedWaliStudents}
          activeSubjects={activeSubjects}
          activeReports={activeReports}
          classroomId={classroomId}
          busy={busy}
          jobs={jobs}
          zipDocType={zipDocType}
          setZipDocType={setZipDocType}
          setClassroom={setClassroom}
          className={className}
          personName={personName}
          formatDate={date}
          onStartZipJob={(action, jobId) => void startZipJob(action, jobId)}
          onOpenPortal={s => { setPortalStudentTarget(s); setGeneratedPortalKey(""); }}
          onNavigatePrint={cid => { navigate("printReports"); setClassroom(cid); }}
          onReportAction={reportAction}
          onAct={act}
        />
      )}

      {isPrintView(view) && canUseWaliTools && (
        <div className="stack">
          <div className="card" style={{ padding: "8px 14px" }}>
            <div className="subtab-bar" style={{ border: 0, padding: 0, background: "transparent" }}>
              <button type="button" className={`subtab-btn ${view === "printReports" ? "active" : ""}`} onClick={() => navigate("printReports", { keepClass: true })}>1. Cetak Rapor</button>
            <button type="button" className={`subtab-btn ${view === "printSupplement" ? "active" : ""}`} onClick={() => navigate("printSupplement", { keepClass: true })}>2. Cetak Pelengkap Rapor</button>
            <button type="button" className={`subtab-btn ${view === "printLeger" ? "active" : ""}`} onClick={() => navigate("printLeger", { keepClass: true })}>3. Cetak Leger</button>
            <button type="button" className={`subtab-btn ${view === "printReceipt" ? "active" : ""}`} onClick={() => navigate("printReceipt", { keepClass: true })}>4. Tanda Terima Rapor</button>
          </div>
          </div>
          <PrintCenterPanel
            mode={printMode}
            data={data}
            semester={semester}
            activeClasses={scopedWaliClasses}
            activeStudents={scopedWaliStudents}
            activeSubjects={activeSubjects}
            activeReports={activeReports}
            classroomId={classroomId}
            busy={busy}
            setClassroom={setClassroom}
            onNavigateReports={() => { const prevClass = classroomId; navigate("reports"); setClassroom(prevClass); }}
            onAct={act}
          />
        </div>
      )}

      {view === "dapodik" && (
        <DapodikPanel
          data={data}
          semester={semester}
          busy={busy}
          className={className}
          formatDate={date}
          onAct={act}
        />
      )}

      {(view === "settings" || view === "users" || view === "audit") && (isAdmin || ["operator","kepala"].includes(data.user.role)) && (
        <div className="card" style={{ padding: "8px 14px" }}>
          <div className="subtab-bar" style={{ border: 0, padding: 0, background: "transparent" }}>
            {isAdmin && <button type="button" className={`subtab-btn ${view === "settings" ? "active" : ""}`} onClick={() => navigate("settings")}>1. Lembaga & Kepala Sekolah</button>}
            {isAdmin && <button type="button" className={`subtab-btn ${view === "users" ? "active" : ""}`} onClick={() => navigate("users")}>2. Pengguna</button>}
            {["admin","operator","kepala"].includes(data.user.role) && <button type="button" className={`subtab-btn ${view === "audit" ? "active" : ""}`} onClick={() => navigate("audit")}>{isAdmin ? "3. Log Aktivitas" : "Log Aktivitas"}</button>}
          </div>
        </div>
      )}
      {view === "users" && data.user.role === "admin" && <>
        <input ref={gtkInput} type="file" hidden accept=".xlsx" onChange={e => previewImport(e.target.files?.[0], "gtk")} />
        <UsersPanel
          data={data}
          activeClasses={activeClasses}
          activeStudents={activeStudents}
          busy={busy}
          className={className}
          onAddUser={() => openEditor("users")}
          onAddLocalTutor={() => openEditor("users", { role: "tutor", password: initialPassword, active: true })}
          onEditUser={u => openEditor("users", u)}
          onTriggerGtkImport={() => gtkInput.current?.click()}
          onOpenPortal={s => { setPortalStudentTarget(s); setGeneratedPortalKey(""); }}
          onAct={act}
          onMutate={mutateWithResult}
          onRefresh={refresh}
          onToast={(message, error) => setToast({ message, error })}
        />
      </>}

      {view === "settings" && isAdmin && (
        <SettingsPanel
          data={data}
          busy={busy}
          setBusy={setBusy}
          onAct={act}
          onRefresh={refresh}
          onToast={(message, error) => setToast({ message, error })}
        />
      )}

      {view === "audit" && (() => {
        const baseRows = auditPage?.rows || data.audit;
        const actors = [...new Set(baseRows.map(a => a.actor).filter(Boolean))].sort();
        const rows = baseRows.filter(a => {
          if (auditActorFilter && a.actor !== auditActorFilter) return false;
          if (auditCategoryFilter) {
            const txt = `${a.action} ${a.detail}`.toLowerCase();
            if (auditCategoryFilter === "auth" && !/(masuk|keluar|sandi|peran|akun|generate)/.test(txt)) return false;
            if (auditCategoryFilter === "grade" && !/(nilai|asesmen|tujuan|grades|homeroom)/.test(txt)) return false;
            if (auditCategoryFilter === "report" && !/(rapor|pdf|zip|portal)/.test(txt)) return false;
            if (auditCategoryFilter === "dapodik" && !/(dapodik|sinkron|kamus)/.test(txt)) return false;
            if (auditCategoryFilter === "ai" && !/\bai\b/.test(txt)) return false;
            if (auditCategoryFilter === "system" && !/(backup|restore|profil|kurikulum)/.test(txt)) return false;
          }
          return true;
        });
        const total = auditPage?.total ?? data.audit.length;
        function downloadAuditCsv() {
          const esc = (v: string) => `"${String(v ?? "").replace(/"/g, '""')}"`;
          const csv = ["Waktu,Pengguna,Aktivitas,Detail", ...rows.map(a => [new Date(a.at).toLocaleString("id-ID"), a.actor, a.action, a.detail].map(esc).join(","))].join("\n");
          const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = url;
          link.download = `log-aktivitas-${new Date().toISOString().slice(0, 10)}.csv`;
          link.click();
          URL.revokeObjectURL(url);
        }
        return <section className="card"><div className="card-heading"><div><h2>Log aktivitas semua user</h2><p>Mencatat login, perubahan nilai, rapor, Dapodik, AI, akun, dan backup/restore secara rinci</p></div><div className="button-group"><button type="button" className="button tiny secondary" onClick={downloadAuditCsv}><ArrowDownToLine size={14} />Ekspor CSV</button><Badge><ShieldCheck size={13} />Tercatat di server</Badge></div></div><div className="filters"><div className="search-field"><Search size={17} /><input aria-label="Cari aktivitas" value={auditQuery} onChange={e => { setAuditQuery(e.target.value); setAuditOffset(0); }} placeholder="Cari pengguna, aksi, atau detail…" /></div><div className="filter-right"><select aria-label="Filter pengguna" value={auditActorFilter} onChange={e => setAuditActorFilter(e.target.value)}><option value="">Semua pengguna</option>{actors.map(name => <option key={name} value={name}>{name}</option>)}</select><select aria-label="Filter kategori" value={auditCategoryFilter} onChange={e => setAuditCategoryFilter(e.target.value)}><option value="">Semua kategori</option><option value="auth">Login &amp; Akun</option><option value="grade">Nilai &amp; Pembelajaran</option><option value="report">Rapor &amp; Cetak</option><option value="dapodik">Dapodik</option><option value="ai">Fitur AI</option><option value="system">Pengaturan &amp; Backup</option></select></div></div><div className="table-scroll"><table className="responsive-table ta-table"><thead><tr><th>Waktu</th><th>Pengguna</th><th>Aktivitas</th><th>Detail</th></tr></thead><tbody>{rows.map(a => <tr key={a.id}><td data-label="Waktu" className="nowrap" suppressHydrationWarning>{new Date(a.at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}</td><td data-label="Pengguna"><strong>{a.actor}</strong></td><td data-label="Aktivitas"><Badge color={/restore|hapus/i.test(a.action) ? "amber" : /terbit|generate/i.test(a.action) ? "green" : "blue"}>{a.action}</Badge></td><td data-label="Detail" className="description-cell">{a.detail}</td></tr>)}</tbody></table></div>{!rows.length && <Empty icon={Activity} title="Belum ada aktivitas cocok" description="Coba ubah filter pengguna, kategori, atau kata kunci pencarian." />}<TablePaginationBar total={total} page={Math.floor(auditOffset / auditLimit) + 1} pageSize={auditLimit} onPageChange={p => setAuditOffset((p - 1) * auditLimit)} onPageSizeChange={n => { setAuditLimit(n); setAuditOffset(0); }} label="entri log" /></section>;
      })()}
      <footer className="main-footer"><span>e-Rapor PKBM <span className="footer-dot">·</span> Pendidikan Kesetaraan</span><span className="version" aria-label={`Versi aplikasi ${APP_VERSION}`}>v{APP_VERSION}</span></footer>
      </main>
    </div>
    <nav className="mobile-dock" aria-label="Navigasi cepat seluler">
      <button type="button" className={view === "dashboard" ? "active" : ""} onClick={() => navigate("dashboard")}><LayoutDashboard size={18} /><span>Beranda</span></button>
      {isTutor ? (
        <>
          <button type="button" className={view === "objectives" ? "active" : ""} onClick={() => navigate("objectives")}><BookMarked size={18} /><span>TP</span></button>
          <button type="button" className={view === "grades" ? "active" : ""} onClick={() => navigate("grades")}><ClipboardCheck size={18} /><span>Nilai</span></button>
          {isTutorWali ? (
            <button type="button" className={view === "homeroom" ? "active" : ""} onClick={() => navigate("homeroom")}><FileCheck2 size={18} /><span>Wali</span></button>
          ) : (
            <button type="button" className={view === "analytics" ? "active" : ""} onClick={() => navigate("analytics")}><BarChart3 size={18} /><span>Analisis</span></button>
          )}
        </>
      ) : (
        <>
          <button type="button" className={view === "students" ? "active" : ""} onClick={() => navigate("students")}><Users size={18} /><span>Warga</span></button>
          <button type="button" className={isPrintView(view) ? "active" : ""} onClick={() => navigate("printReports")}><Printer size={18} /><span>Cetak</span></button>
          <button type="button" className={view === "reports" ? "active" : ""} onClick={() => navigate("reports")}><FileText size={18} /><span>Rapor</span></button>
        </>
      )}
      <button type="button" onClick={() => setMobile(true)}><Menu size={18} /><span>Menu</span></button>
    </nav>
    {toast && <div className={`toast ${toast.error ? "toast-error" : ""}`} role={toast.error ? "alert" : "status"}>{toast.error ? <CircleHelp size={20} /> : <CheckCheck size={20} />}<span>{toast.message}</span><button className="icon-button" aria-label="Tutup notifikasi" onClick={() => setToast(null)}><X size={17} /></button></div>}
    {busy && <div className="busy-indicator" aria-live="polite"><LoaderCircle size={16} className="spin" />Memproses…</div>}

    <AlpineModal
      open={Boolean(editor)}
      onClose={() => { if (!busy) setEditor(null); }}
      eyebrow="E-RAPOR"
      title={editor?.title || ""}
      tone="primary"
      icon={editor?.record && "id" in editor.record ? "edit" : "add"}
      busy={busy}
    >
      {editor && (
        <form onSubmit={saveEditor}>
          <div className="modal-body">
            <fieldset className="form-grid" style={{ margin: 0, padding: 0, border: 0 }} disabled={editor.kind === "students" && editor.record.source === "dapodik"}>
              {editor.fields.map((f, i) => {
                const options = editor.kind === "assessments" && f.key === "objectiveId"
                  ? [{ value: "", label: "Tidak ditautkan" }, ...data.objectives.filter(o => !editor.record.subjectId || o.subjectId === editor.record.subjectId).map(o => ({ value: o.id, label: `${o.code} · ${o.description.slice(0, 60)}` }))]
                  : f.options;
                return (
                  <label className={f.type === "textarea" ? "full-width" : ""} key={f.key}>
                    {f.label}{f.required && <span className="required"> *</span>}
                    {f.type === "select" ? (
                      <select name={f.key} defaultValue={String(editor.record[f.key] ?? "")} required={f.required} autoFocus={i === 0} onChange={editor.kind === "assessments" && f.key === "subjectId" ? e => setEditor(prev => prev ? { ...prev, record: { ...prev.record, subjectId: e.target.value, objectiveId: "" } } : prev) : undefined}>
                        {options?.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    ) : f.type === "textarea" ? (
                      <textarea name={f.key} defaultValue={String(editor.record[f.key] ?? "")} rows={4} maxLength={3000} required={f.required} autoFocus={i === 0} />
                    ) : f.type === "checkbox" ? (
                      <input type="checkbox" name={f.key} defaultChecked={Boolean(editor.record[f.key])} />
                    ) : (
                      <input name={f.key} type={f.type === "score" ? "number" : f.type || "text"} defaultValue={editor.record[f.key] == null ? "" : String(editor.record[f.key])} required={f.required} min={["number", "score"].includes(f.type || "") ? 0 : undefined} max={f.type === "score" ? 100 : undefined} step={f.type === "score" ? "0.01" : undefined} minLength={f.type === "password" ? 10 : undefined} autoFocus={i === 0} autoComplete={f.type === "password" ? "new-password" : undefined} />
                    )}
                    {f.hint && <small>{f.hint}</small>}
                  </label>
                );
              })}
            </fieldset>
            {editor.record.source === "dapodik" && <div className="field-note">Identitas resmi mengikuti sumber Dapodik. Hanya penugasan dan pengaturan lokal yang dapat diubah di sini.</div>}
          </div>
          <div className="modal-footer">
            <button type="button" className="button secondary" disabled={busy} onClick={() => setEditor(null)}>Batal</button>
            {!(editor.kind === "students" && editor.record.source === "dapodik") && <button className="button primary" disabled={busy}>{busy ? <LoaderCircle size={16} className="spin" /> : <Check size={16} />}Simpan perubahan</button>}
          </div>
        </form>
      )}
    </AlpineModal>

    <AlpineModal
      open={Boolean(importRows)}
      onClose={() => setImportRows(null)}
      eyebrow="IMPOR DATA · E-RAPOR"
      title="Pratinjau Impor Nilai"
      tone="primary"
      icon="generate"
      busy={busy}
    >
      {importRows && (
        <>
          <div className="modal-body">
            <div className="alert">{importRows.length} nilai tervalidasi. Perubahan diterapkan dalam satu transaksi; bila ada konflik, seluruh impor dibatalkan.</div>
            <div className="table-scroll"><table><thead><tr><th>Warga belajar</th><th>Mapel</th><th>Nilai</th></tr></thead><tbody>{importRows.slice(0, 30).map((r, i) => <tr key={i}><td>{data.students.find(s => s.id === r.studentId)?.name}</td><td>{data.subjects.find(s => s.id === r.subjectId)?.name}</td><td>{String(r.score ?? "—")}</td></tr>)}</tbody></table></div>
            {importRows.length > 30 && <p className="muted">Pratinjau menampilkan 30 baris pertama.</p>}
          </div>
          <div className="modal-footer">
            <button className="button secondary" onClick={() => setImportRows(null)}>Batal</button>
            <button disabled={busy} className="button primary" onClick={async () => { if (await act({ action: "batch-grades", records: importRows }, "Seluruh nilai berhasil diimpor.")) setImportRows(null); }}>Terapkan {importRows.length} nilai</button>
          </div>
        </>
      )}
    </AlpineModal>

    <AlpineModal
      open={Boolean(gtkRows)}
      onClose={() => setGtkRows(null)}
      eyebrow="IMPOR GTK · E-RAPOR"
      title="Pratinjau Impor GTK"
      tone="primary"
      icon="generate"
      busy={busy}
    >
      {gtkRows && (
        <>
          <div className="modal-body">
            <div className="alert">{gtkRows.length} akun tervalidasi. Gunakan menu Generate User per Role setelah impor untuk membuat username &amp; sandi awal.</div>
            <div className="table-scroll"><table><thead><tr><th>Nama</th><th>Email</th><th>Peran</th><th>Penugasan</th></tr></thead><tbody>{gtkRows.slice(0, 30).map((r, i) => <tr key={i}><td><strong>{String(r.name)}</strong>{r.nip ? <small className="cell-sub">NIP {String(r.nip)}</small> : null}</td><td>{String(r.email)}</td><td><Badge color="blue">{roles[String(r.role)] || String(r.role)}</Badge></td><td>{(Array.isArray(r.assignments) ? r.assignments as { subjectId: string }[] : []).map(a => data.subjects.find(s => s.id === a.subjectId)?.code).filter(Boolean).join(", ") || "—"}</td></tr>)}</tbody></table></div>
            {gtkRows.length > 30 && <p className="muted">Pratinjau menampilkan 30 baris pertama.</p>}
          </div>
          <div className="modal-footer">
            <button className="button secondary" onClick={() => setGtkRows(null)}>Batal</button>
            <button disabled={busy} className="button primary" onClick={async () => { if (await act({ action: "batch-gtk", records: gtkRows }, "Impor GTK selesai.")) setGtkRows(null); }}>Terapkan {gtkRows.length} akun</button>
          </div>
        </>
      )}
    </AlpineModal>

    <AlpineModal
      open={Boolean(assignmentSubject && data.subjects.some(s => s.id === assignmentSubject.id))}
      onClose={() => { if (!busy) setAssignmentSubject(null); }}
      eyebrow="PENUGASAN TUTOR · E-RAPOR"
      title={assignmentSubject ? `${assignmentSubject.name} · ${assignmentSubject.code}` : ""}
      tone="primary"
      icon="edit"
      busy={busy}
    >
      {assignmentSubject && (() => {
        const subject = data.subjects.find(s => s.id === assignmentSubject.id);
        if (!subject) return null;
        const list = data.assignments.filter(a => a.subjectId === subject.id);
        const classes = activeClasses.filter(c => c.program === subject.program && c.semester === subject.semester);
        const tutors = data.users.filter(u => u.active && accountRoles(u).some(role => ["admin", "tutor"].includes(role)));
        return (
          <>
            <div className="modal-body stack">
              <div className="alert">Tutor pengampu utama: <strong>{personName(subject.teacherId)}</strong>. Penugasan per rombel di bawah memberi akses penilaian pada mapel ini tanpa mengubah tutor pengampu.</div>
              {list.length ? (
                <div className="table-scroll">
                  <table>
                    <thead><tr><th>Rombel</th><th>Tutor</th><th /></tr></thead>
                    <tbody>
                      {list.map(a => (
                        <tr key={a.id}>
                          <td>{className(a.classroomId)}</td>
                          <td>{personName(a.userId)}</td>
                          <td>
                            <button
                              type="button"
                              className="icon-button danger-icon"
                              aria-label={`Hapus penugasan ${personName(a.userId)}`}
                              disabled={busy}
                              onClick={() => void confirmDeleteRecord("assignments", a.id, "Hapus Penugasan Tutor?", `Akses penilaian ${personName(a.userId)} pada rombel ${className(a.classroomId)} untuk mapel ${subject.name} akan dicabut.`, `${className(a.classroomId)} · ${personName(a.userId)}`, "Penugasan dihapus.")}
                            >
                              <Trash2 size={15} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <p className="muted">Belum ada penugasan per rombel. Tutor pengampu utama tetap memiliki akses.</p>}
              <form className="form-panel" style={{ padding: 0 }} onSubmit={e => { e.preventDefault(); const form = e.currentTarget; const fd = new FormData(form); void act({ action: "save", kind: "assignments", record: { userId: String(fd.get("userId") || ""), subjectId: subject.id, classroomId: String(fd.get("classroomId") || "") } }, "Penugasan tutor ditambahkan.").then(ok => { if (ok) form.reset(); }); }}>
                <div className="form-grid">
                  <label>Rombel<select name="classroomId" required defaultValue=""><option value="">Pilih rombel</option>{classes.map(c => <option key={c.id} value={c.id}>{c.name} · Paket {c.program}</option>)}</select></label>
                  <label>Tutor<select name="userId" required defaultValue=""><option value="">Pilih tutor</option>{tutors.map(u => <option key={u.id} value={u.id}>{u.name} · {roles[u.role]}</option>)}</select></label>
                </div>
                <button className="button primary align-start" style={{ marginTop: 14 }} disabled={busy}><Plus size={16} />Tambah penugasan</button>
              </form>
            </div>
            <div className="modal-footer"><button className="button secondary" disabled={busy} onClick={() => setAssignmentSubject(null)}>Tutup</button></div>
          </>
        );
      })()}
    </AlpineModal>

    <AlpineModal
      open={Boolean(portalStudentTarget)}
      onClose={() => { if (!busy) { setPortalStudentTarget(null); setGeneratedPortalKey(""); } }}
      eyebrow="AKSES PORTAL SISWA & ORANG TUA"
      title={portalStudentTarget?.name || ""}
      tone="primary"
      icon="reset"
      busy={busy}
    >
      {portalStudentTarget && (() => {
        const expires = data.portalKeys?.[portalStudentTarget.id];
        async function handlePortal(action: "issue" | "revoke") {
          if (action === "revoke") {
            const ok = await confirmAction({
              title: `Cabut Akses Portal ${portalStudentTarget!.name}?`,
              description: "Kode akses portal 90 hari yang sedang aktif akan dinonaktifkan seketika.",
              variant: "danger",
              icon: "delete",
              confirmText: "Cabut Akses"
            });
            if (!ok) return;
          } else if (expires) {
            const ok = await confirmAction({
              title: `Reset & Buat Kode Baru untuk ${portalStudentTarget!.name}?`,
              description: "Kode akses sebelumnya akan otomatis digantikan dengan kode baru yang berlaku 90 hari.",
              variant: "warning",
              icon: "reset",
              confirmText: "Buat Kode Baru"
            });
            if (!ok) return;
          }
          setBusy(true);
          try {
            const response = await fetch("/api/portal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ studentId: portalStudentTarget!.id, action }) });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error);
            setGeneratedPortalKey(result.key || "");
            await refresh();
            setToast({ message: action === "issue" ? "Kode akses portal dibuat." : "Akses portal dicabut." });
          } catch (err) {
            setToast({ error: true, message: err instanceof Error ? err.message : "Gagal memperbarui portal." });
          } finally { setBusy(false); }
        }
        return (
          <>
            <div className="modal-body stack">
              <p className="muted">Kode akses resmi (berlaku 90 hari) untuk warga belajar dan orang tua/wali dalam memantau hasil belajar &amp; mengunduh rapor terbit.</p>
              {expires && !generatedPortalKey && <div className="alert">Portal saat ini aktif hingga {new Date(expires).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" })}. Membuat kode baru akan menggantikan kode sebelumnya.</div>}
              {generatedPortalKey && <div className="portal-key-box"><small>Salin kode akses ini sekarang (hanya ditampilkan sekali):</small><div><code>{generatedPortalKey}</code><button type="button" className="button tiny secondary" onClick={() => { void navigator.clipboard?.writeText(generatedPortalKey); setToast({ message: "Kode disalin." }); }}><Copy size={14} />Salin</button></div></div>}
              <div className="button-group">
                <button type="button" className="button primary" disabled={busy} onClick={() => void handlePortal("issue")}>{expires ? "Reset & Buat Kode Baru" : "Buat Akses Portal"}</button>
                {expires && <button type="button" className="button secondary" disabled={busy} onClick={() => void handlePortal("revoke")}>Cabut Akses</button>}
              </div>
            </div>
            <div className="modal-footer"><button type="button" className="button secondary" disabled={busy} onClick={() => { setPortalStudentTarget(null); setGeneratedPortalKey(""); }}>Tutup</button></div>
          </>
        );
      })()}
    </AlpineModal>

    <AlpineModal
      open={passwordModal}
      onClose={() => { if (!busy) setPasswordModal(false); }}
      eyebrow="KEAMANAN AKUN · E-RAPOR"
      title="Ganti Kata Sandi"
      tone="warning"
      icon="security"
      busy={busy}
    >
      <form onSubmit={async e => {
        e.preventDefault(); setBusy(true);
        try {
          const form = new FormData(e.currentTarget);
          const response = await fetch("/api/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "change-password", currentPassword: form.get("currentPassword"), newPassword: form.get("newPassword") }) });
          const result = await response.json();
          if (!response.ok) throw new Error(result.error);
          setPasswordModal(false);
          setToast({ message: "Kata sandi berhasil diperbarui." });
        } catch (err) {
          setToast({ error: true, message: err instanceof Error ? err.message : "Gagal mengganti kata sandi." });
        } finally { setBusy(false); }
      }}>
        <div className="modal-body stack">
          <label>Kata sandi saat ini<input name="currentPassword" type="password" required autoComplete="current-password" /></label>
          <label>Kata sandi baru<input name="newPassword" type="password" required minLength={10} maxLength={128} autoComplete="new-password" /><small>Minimal 10 karakter dan berbeda dari kata sandi saat ini.</small></label>
        </div>
        <div className="modal-footer">
          <button type="button" className="button secondary" disabled={busy} onClick={() => setPasswordModal(false)}>Batal</button>
          <button className="button primary" disabled={busy}><Check size={16} />Simpan kata sandi</button>
        </div>
      </form>
    </AlpineModal>
  </div>;
}
