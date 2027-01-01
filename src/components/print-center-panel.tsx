"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowDownToLine, ArrowRight, Award, BookOpen, Calendar, Check, CheckCircle2, ChevronDown, ChevronUp, Download, ExternalLink, Eye, EyeOff, FileCheck2, FileSpreadsheet, FileText, Printer, RotateCcw, Search, SlidersHorizontal, Users, X } from "lucide-react";
import type { Boot, Classroom, Student, Subject } from "@/lib/types";
import { mappedSubjects, scoreDisplay } from "@/lib/domain";
import { TablePaginationBar, useTablePagination } from "./table-pagination";
import { MidtermPanel } from "./midterm-panel";
import { PbdMarginRuler } from "./pbd-margin-ruler";

function applyMarginParams(url: string, m: { top: number; right: number; bottom: number; left: number }) {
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

export type PrintCenterMode = "leger" | "supplement" | "report" | "receipt" | "midterm" | "documents";

export function PrintCenterPanel({
  mode,
  data,
  semester,
  activeClasses,
  activeStudents,
  activeSubjects,
  activeReports,
  classroomId,
  busy,
  setClassroom,
  onNavigateReports,
  onAct,
  docTypeProp,
  hideDocSubtabs = false
}: {
  mode: PrintCenterMode;
  data: Boot;
  semester: string;
  activeClasses: Classroom[];
  activeStudents: Student[];
  activeSubjects: Subject[];
  activeReports: Boot["reports"];
  classroomId: string;
  busy: boolean;
  setClassroom: (id: string) => void;
  onNavigateReports: () => void;
  onAct: (payload: Record<string, unknown>, message?: string) => Promise<boolean>;
  docTypeProp?: "certificate" | "induk" | "active-letter";
  hideDocSubtabs?: boolean;
}) {
  const [paper, setPaper] = useState<"a4" | "f4" | "letter">("f4");
  const [format, setFormat] = useState("archive");
  const [ml, setMl] = useState(15);
  const [mr, setMr] = useState(15);
  const [mt, setMt] = useState(15);
  const [mb, setMb] = useState(10);
  const [pageStart, setPageStart] = useState(1);
  const [part, setPart] = useState("all");
  const [footer, setFooter] = useState(true);
  const [sigMode, setSigMode] = useState<"none" | "image">("none");
  const [ksPos, setKsPos] = useState<"sejajar" | "bawah-tengah" | "">("");
  const [waliNameMode, setWaliNameMode] = useState<"show" | "blank">("show");
  const [nipMode, setNipMode] = useState<"hide" | "show">("hide");
  const [watermark, setWatermark] = useState<"none" | "logo">("logo");
  const [search, setSearch] = useState("");
  const [reportTab, setReportTab] = useState<"print" | "calendar">("print");
  const [reportStatusFilter, setReportStatusFilter] = useState<"all" | "published" | "ready" | "incomplete">("all");
  const [showPrintSettings, setShowPrintSettings] = useState(false);
  const [showSupplementSettings, setShowSupplementSettings] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchPublishing, setBatchPublishing] = useState(false);
  const [previewModal, setPreviewModal] = useState<{ title: string; previewUrl: string; pdfUrl: string; completePdfUrl?: string } | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState<string>("");
  const [reportDocKind, setReportDocKind] = useState<"report" | "cover">("report");
  const previewRef = useRef<HTMLElement>(null);
  const [prefsLoaded, setPrefsLoaded] = useState(false);

  // Persist print preferences in localStorage
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("eraporpk_print_prefs_v1");
      if (raw) {
        const p = JSON.parse(raw) as Record<string, unknown>;
        if (p.paper === "a4" || p.paper === "f4" || p.paper === "letter") setPaper(p.paper);
        if (typeof p.format === "string") setFormat(p.format);
        if (typeof p.ml === "number") setMl(p.ml);
        if (typeof p.mr === "number") setMr(p.mr);
        if (typeof p.mt === "number") setMt(p.mt);
        if (typeof p.mb === "number") setMb(p.mb);
        if (typeof p.pageStart === "number") setPageStart(p.pageStart);
        if (typeof p.footer === "boolean") setFooter(p.footer);
        if (p.sigMode === "none" || p.sigMode === "image") setSigMode(p.sigMode);
        if (p.ksPos === "" || p.ksPos === "sejajar" || p.ksPos === "bawah-tengah") setKsPos(p.ksPos);
        if (p.waliNameMode === "show" || p.waliNameMode === "blank") setWaliNameMode(p.waliNameMode);
        if (p.nipMode === "hide" || p.nipMode === "show") setNipMode(p.nipMode);
        if (p.watermark === "none" || p.watermark === "logo") setWatermark(p.watermark);
      }
    } catch { /* ignore */ }
    setPrefsLoaded(true);
  }, []);

  useEffect(() => {
    if (!prefsLoaded) return;
    try {
      window.localStorage.setItem("eraporpk_print_prefs_v1", JSON.stringify({
        paper, format, ml, mr, mt, mb, pageStart, footer, sigMode, ksPos, waliNameMode, nipMode, watermark
      }));
    } catch { /* ignore */ }
  }, [prefsLoaded, paper, format, ml, mr, mt, mb, pageStart, footer, sigMode, ksPos, waliNameMode, nipMode, watermark]);

  useEffect(() => {
    if (!previewModal) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setPreviewModal(null); };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [previewModal]);

  function applyPreset(preset: "f4" | "a4" | "binding" | "reset") {
    if (preset === "f4" || preset === "reset") {
      setPaper("f4"); setFormat("archive"); setMl(15); setMr(15); setMt(15); setMb(10);
      setPageStart(1); setFooter(true); setKsPos(preset === "f4" ? "bawah-tengah" : ""); setWatermark("logo");
    } else if (preset === "a4") {
      setPaper("a4"); setMl(12); setMr(12); setMt(12); setMb(10);
      setFooter(true); setKsPos("sejajar"); setWatermark("logo");
    } else if (preset === "binding") {
      setPaper("f4"); setMl(22); setMr(12); setMt(15); setMb(12);
      setFooter(false); setKsPos("bawah-tengah"); setWatermark("logo");
    }
  }
  const [docSubType, setDocSubType] = useState<"certificate" | "induk" | "active-letter">(docTypeProp || "certificate");
  useEffect(() => {
    if (docTypeProp) setDocSubType(docTypeProp);
  }, [docTypeProp]);
  const [certMode, setCertMode] = useState<"rank" | "achievement" | "all">("rank");
  const [certTitle, setCertTitle] = useState("");
  const [certNote, setCertNote] = useState("");
  const [certTheme, setCertTheme] = useState<"classic" | "royal" | "emerald" | "minimal">("classic");
  const [certLogoPos, setCertLogoPos] = useState<"center" | "left" | "hidden">("center");
  const [certSigLayout, setCertSigLayout] = useState<"both" | "head" | "blank">("both");
  const [certHasBg, setCertHasBg] = useState(false);
  const [certBgBusy, setCertBgBusy] = useState(false);
  const [certTplRev, setCertTplRev] = useState(0);
  const [certError, setCertError] = useState("");
  useEffect(() => {
    if (mode !== "documents" || docSubType !== "certificate") return;
    let alive = true;
    fetch("/api/certificate-template")
      .then(r => (r.ok ? r.json() : null))
      .then((d: { backgroundImage?: string; theme?: string; logoPos?: string; sigLayout?: string } | null) => {
        if (!alive || !d) return;
        setCertHasBg(Boolean(d.backgroundImage));
        if (d.theme === "classic" || d.theme === "royal" || d.theme === "emerald" || d.theme === "minimal") setCertTheme(d.theme);
        if (d.logoPos === "center" || d.logoPos === "left" || d.logoPos === "hidden") setCertLogoPos(d.logoPos);
        if (d.sigLayout === "both" || d.sigLayout === "head" || d.sigLayout === "blank") setCertSigLayout(d.sigLayout);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [mode, docSubType]);

  async function saveCertTemplate(patch: Record<string, string>) {
    setCertBgBusy(true);
    setCertError("");
    try {
      const res = await fetch("/api/certificate-template", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch)
      });
      const j = await res.json().catch(() => ({})) as { ok?: boolean; error?: string; template?: { backgroundImage?: string } };
      if (!res.ok) {
        setCertError(j.error || "Gagal menyimpan template.");
        return;
      }
      if ("backgroundImage" in patch) setCertHasBg(Boolean(j.template?.backgroundImage));
      setCertTplRev(v => v + 1);
    } catch {
      setCertError("Gagal menghubungi server.");
    } finally {
      setCertBgBusy(false);
    }
  }

  function handleCertBgUpload(file?: File) {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setCertError("Format file harus PNG, JPG, atau WebP.");
      return;
    }
    if (file.size > 3.5 * 1024 * 1024) {
      setCertError("Ukuran gambar maksimal 3.5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        void saveCertTemplate({ backgroundImage: reader.result });
      }
    };
    reader.readAsDataURL(file);
  }
  const [letterNo, setLetterNo] = useState("");
  const [letterPurpose, setLetterPurpose] = useState("");
  const canGenerate = ["admin", "wali", "kepala"].includes(data.user.role) || (data.user.role === "tutor" && activeClasses.some(c => c.waliId === data.user.id));
  const canEditReportDate = data.user.role === "admin";
  const [inlineReportDate, setInlineReportDate] = useState(data.institution.reportDate || "");
  useEffect(() => {
    setInlineReportDate(data.institution.reportDate || "");
  }, [data.institution.reportDate, semester]);
  const activeSubjectIds = new Set(activeSubjects.map(s => s.id));
  const activeObjectivesCount = data.objectives.filter(o => activeSubjectIds.has(o.subjectId)).length;

  const effectiveClassId = classroomId || activeClasses[0]?.id || "";
  useEffect(() => {
    setSelectedStudentId("");
    setPreviewModal(null);
  }, [effectiveClassId, mode]);
  const selectedClass = activeClasses.find(c => c.id === effectiveClassId);
  const allClassStudents = activeStudents
    .filter(s => !effectiveClassId || s.classroomId === effectiveClassId)
    .sort((a, b) => a.name.localeCompare(b.name, "id", { sensitivity: "base" }));
  const classStudents = allClassStudents
    .filter(s => !search.trim() || `${s.name} ${s.nisn} ${s.nis}`.toLowerCase().includes(search.trim().toLowerCase()));
  const classSubjects = (selectedClass ? mappedSubjects(activeSubjects, selectedClass, data.classMappings[selectedClass.id]) : [...activeSubjects])
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || ((a.reportName || a.name).localeCompare(b.reportName || b.name, "id")));
  const publishedIdSet = useMemo(() => new Set(activeReports.filter(r => r.status === "PUBLISHED").map(r => r.studentId)), [activeReports]);
  const readinessByStudent = useMemo(() => {
    const map = new Map<string, { filledCount: number; hasNote: boolean; hasNisn: boolean; readyToPublish: boolean; isPublished: boolean }>();
    for (const st of allClassStudents) {
      const isPublished = publishedIdSet.has(st.id);
      const filledCount = classSubjects.filter(m => {
        const g = data.grades.find(item => item.studentId === st.id && item.subjectId === m.id && item.semester === semester);
        return g?.score != null && !!g.description.trim();
      }).length;
      const hasNote = Boolean(data.homeroom.find(h => h.studentId === st.id && h.semester === semester)?.note?.trim());
      const hasNisn = Boolean(st.nisn);
      const readyToPublish = classSubjects.length > 0 && filledCount === classSubjects.length && hasNote && hasNisn;
      map.set(st.id, { filledCount, hasNote, hasNisn, readyToPublish, isPublished });
    }
    return map;
  }, [allClassStudents, classSubjects, data.grades, data.homeroom, publishedIdSet, semester]);

  const readyInClassCount = useMemo(
    () => allClassStudents.filter(s => { const r = readinessByStudent.get(s.id); return r && !r.isPublished && r.readyToPublish; }).length,
    [allClassStudents, readinessByStudent]
  );
  const incompleteInClassCount = useMemo(
    () => allClassStudents.filter(s => { const r = readinessByStudent.get(s.id); return r && !r.isPublished && !r.readyToPublish; }).length,
    [allClassStudents, readinessByStudent]
  );

  const reportFilteredStudents = classStudents.filter(s => {
    const r = readinessByStudent.get(s.id);
    if (reportStatusFilter === "published") return Boolean(r?.isPublished);
    if (reportStatusFilter === "ready") return Boolean(r && !r.isPublished && r.readyToPublish);
    if (reportStatusFilter === "incomplete") return Boolean(r && !r.isPublished && !r.readyToPublish);
    return true;
  });
  const rosterPagination = useTablePagination(mode === "report" ? reportFilteredStudents : classStudents, 25);

  const visibilityMap = data.supplementVisibility || {};
  const isVisibleToStudent = (studentId: string) => visibilityMap[studentId] !== false;
  const visibleCount = classStudents.filter(s => isVisibleToStudent(s.id)).length;

  function buildParams(extra: Record<string, string>) {
    const p = new URLSearchParams({
      paper,
      format,
      part,
      footer: footer ? "1" : "0",
      ml: String(ml),
      mr: String(mr),
      mt: String(mt),
      mb: String(mb),
      pageStart: String(pageStart),
      sigMode,
      ksPos,
      waliNameMode,
      nipMode,
      watermark,
      ...extra
    });
    return p.toString();
  }

  const publishedInClass = allClassStudents.filter(s => publishedIdSet.has(s.id));
  const draftInClassCount = allClassStudents.length - publishedInClass.length;

  const headingMeta: Record<PrintCenterMode, { title: string; desc: string; docType: string }> = {
    leger: { title: "Leger Nilai Rapor", desc: "Pratinjau matriks leger per kelas, cetak PDF, atau unduh Excel sesuai pengaturan kertas dan tanda tangan.", docType: "leger" },
    supplement: { title: "Cetak Pelengkap Nilai Rapor Siswa", desc: "Atur kertas, margin, tanda tangan, dan kelola dokumen pelengkap rapor 5 halaman per peserta didik atau per kelas.", docType: "cover" },
    report: { title: "Cetak Nilai Rapor Siswa", desc: "Atur ukuran kertas, margin, halaman pertama, dan tanda tangan lalu pratinjau, generate, atau cetak PDF rapor langsung.", docType: "report" },
    receipt: { title: "Cetak Tanda Terima Rapor", desc: "Cetak daftar tanda terima rapor untuk serah terima dokumen rapor per rombel.", docType: "receipt" },
    midterm: { title: "Cetak Rapor Tengah Semester (PTS)", desc: "Pratinjau dan cetak laporan hasil Penilaian Tengah Semester (PTS) per rombel atau per warga belajar.", docType: "midterm" },
    documents: { title: "Piagam & Dokumen Pendukung", desc: "Cetak piagam penghargaan/prestasi, lembar Buku Induk warga belajar, dan Surat Keterangan Aktif Belajar siap cetak.", docType: "certificate" }
  };

  const meta = headingMeta[mode];
  const hasRoster = Boolean(selectedClass && classStudents.length);
  const receiptQuery = buildParams({ type: "receipt", classroom: effectiveClassId, preview: "1" });

  const activeStudent = allClassStudents.find(s => s.id === selectedStudentId) || allClassStudents[0] || null;
  const activeStudentPublished = activeStudent
    ? activeReports
        .filter(r => r.studentId === activeStudent.id && r.status === "PUBLISHED")
        .sort((a, b) => b.revision - a.revision)[0]
    : undefined;

  const autoPreview = (() => {
    if (previewModal) return previewModal;
    if (!effectiveClassId) return null;
    if (mode === "leger") {
      return {
        title: `Leger · ${selectedClass?.name || ""}`,
        previewUrl: `/cetak?${buildParams({ type: "leger", classroom: effectiveClassId })}`,
        pdfUrl: `/api/pdf?${buildParams({ type: "leger", classroom: effectiveClassId })}`
      };
    }
    if (mode === "receipt") {
      return {
        title: `Tanda Terima · ${selectedClass?.name || ""}`,
        previewUrl: `/cetak?${buildParams({ type: "receipt", classroom: effectiveClassId })}`,
        pdfUrl: `/api/pdf?${buildParams({ type: "receipt", classroom: effectiveClassId })}`
      };
    }
    if (mode === "report") {
      if (!activeStudent) {
        return {
          title: `Rapor Kelas · ${selectedClass?.name || ""}`,
          previewUrl: `/cetak?${buildParams({ type: "report", classroom: effectiveClassId, ...(!publishedInClass.length ? { preview: "1" } : {}) })}`,
          pdfUrl: `/api/pdf?${buildParams({ type: "report", classroom: effectiveClassId, ...(!publishedInClass.length ? { preview: "1" } : {}) })}`
        };
      }
      if (reportDocKind === "cover") {
        return {
          title: `${activeStudent.name} · Pelengkap`,
          previewUrl: `/cetak?${buildParams({ type: "cover", student: activeStudent.id, preview: "1" })}`,
          pdfUrl: `/api/pdf?${buildParams({ type: "cover", student: activeStudent.id, preview: "1" })}`
        };
      }
      return {
        title: `${activeStudent.name} · Rapor`,
        previewUrl: activeStudentPublished
          ? `/cetak?${buildParams({ id: activeStudentPublished.id, type: "report" })}`
          : `/cetak?${buildParams({ student: activeStudent.id, type: "report", preview: "1" })}`,
        pdfUrl: activeStudentPublished
          ? `/api/pdf?${buildParams({ id: activeStudentPublished.id, type: "report" })}`
          : `/api/pdf?${buildParams({ student: activeStudent.id, type: "report", preview: "1" })}`,
        completePdfUrl: activeStudentPublished
          ? `/api/pdf?${buildParams({ id: activeStudentPublished.id, type: "complete" })}`
          : undefined
      };
    }
    if (mode === "supplement") {
      if (activeStudent) {
        return {
          title: `${activeStudent.name} · Pelengkap`,
          previewUrl: activeStudentPublished
            ? `/cetak?${buildParams({ id: activeStudentPublished.id, type: "cover" })}`
            : `/cetak?${buildParams({ student: activeStudent.id, type: "cover", preview: "1" })}`,
          pdfUrl: activeStudentPublished
            ? `/api/pdf?${buildParams({ id: activeStudentPublished.id, type: "cover" })}`
            : `/api/pdf?${buildParams({ student: activeStudent.id, type: "cover", preview: "1" })}`
        };
      }
      return {
        title: `Pelengkap · ${selectedClass?.name || ""}`,
        previewUrl: `/cetak?${buildParams({ type: "cover", classroom: effectiveClassId })}`,
        pdfUrl: `/api/pdf?${buildParams({ type: "cover", classroom: effectiveClassId })}`
      };
    }
    if (mode === "documents") {
      const label = docSubType === "certificate" ? "Piagam" : docSubType === "induk" ? "Buku Induk" : "Surat Aktif";
      const extra: Record<string, string> = { type: docSubType, classroom: effectiveClassId };
      if (activeStudent) {
        delete extra.classroom;
        extra.student = activeStudent.id;
      }
      if (docSubType === "certificate") {
        extra.certMode = activeStudent ? "all" : certMode;
        extra.certTheme = certTheme;
        extra.certLogoPos = certLogoPos;
        extra.certSigLayout = certSigLayout;
        if (certTitle.trim()) extra.certTitle = certTitle.trim();
        if (certNote.trim()) extra.certNote = certNote.trim();
        if (certTplRev) extra.v = String(certTplRev);
      }
      if (docSubType === "active-letter") {
        if (letterNo.trim()) extra.letterNo = letterNo.trim();
        if (letterPurpose.trim()) extra.letterPurpose = letterPurpose.trim();
      }
      const q = buildParams(extra);
      return {
        title: activeStudent ? `${activeStudent.name} · ${label}` : `${label} · ${selectedClass?.name || ""}`,
        previewUrl: `/cetak?${q}`,
        pdfUrl: `/api/pdf?${q}`
      };
    }
    return null;
  })();

  const hasLivePreview = Boolean(autoPreview);

  const renderInlinePreview = () => {
    if (!autoPreview) return null;
    const curMargins = { top: mt, right: mr, bottom: mb, left: ml };
    const paperDims = paper === "a4" ? { w: 210, h: 297 } : paper === "letter" ? { w: 216, h: 279 } : { w: 215, h: 330 };
    const livePreviewUrl = applyMarginParams(autoPreview.previewUrl, curMargins);
    const livePdfUrl = applyMarginParams(autoPreview.pdfUrl, curMargins);
    const liveCompletePdfUrl = autoPreview.completePdfUrl ? applyMarginParams(autoPreview.completePdfUrl, curMargins) : undefined;
    return (
      <section ref={previewRef} className="card pr-split-preview" aria-label={autoPreview.title} style={{ scrollMarginTop: 12 }}>
        <div className="pr-preview-head" style={{ background: "var(--surface-alt)", borderBottom: "1px solid var(--border)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0, flexWrap: "wrap" }}>
            {mode === "leger" || mode === "receipt" ? (
              <select
                aria-label="Pilih Kelas"
                value={effectiveClassId}
                onChange={e => setClassroom(e.target.value)}
                style={{ width: "auto", minWidth: 165, minHeight: 30, margin: 0, padding: "2px 26px 2px 8px", fontSize: 12.5, fontWeight: 700 }}
              >
                {activeClasses.map(c => (
                  <option key={c.id} value={c.id}>{c.name} · Paket {c.program}</option>
                ))}
                {!activeClasses.length && <option value="">Belum ada rombel aktif</option>}
              </select>
            ) : (
              <strong style={{ fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 210 }}>{autoPreview.title}</strong>
            )}
            {mode === "report" && activeStudent && (
              <div className="pr-doc-toggle" role="tablist" aria-label="Jenis dokumen pratinjau">
                <button type="button" role="tab" aria-selected={reportDocKind === "report"} className={reportDocKind === "report" ? "active" : ""} onClick={() => { setPreviewModal(null); setReportDocKind("report"); }}>Rapor</button>
                <button type="button" role="tab" aria-selected={reportDocKind === "cover"} className={reportDocKind === "cover" ? "active" : ""} onClick={() => { setPreviewModal(null); setReportDocKind("cover"); }}>Pelengkap</button>
              </div>
            )}
            <span className="count-pill">{paper.toUpperCase()}</span>
          </div>
          <div className="button-group">
            {mode === "leger" && (
              <a className="button tiny secondary" href={`/api/export?type=leger&classroom=${encodeURIComponent(effectiveClassId)}`}>
                <FileSpreadsheet size={13} />Excel
              </a>
            )}
            <a className="button tiny primary" href={livePdfUrl}>
              <Download size={13} />PDF
            </a>
            {liveCompletePdfUrl && (
              <a className="button tiny secondary" href={liveCompletePdfUrl} title="Unduh Sampul + Identitas + Nilai Rapor">
                <FileText size={13} />Lengkap
              </a>
            )}
            <a className="button tiny secondary" target="_blank" href={livePreviewUrl} title="Buka di tab baru">
              <ExternalLink size={13} />
            </a>
            {previewModal && (
              <button type="button" className="button tiny secondary" onClick={() => setPreviewModal(null)} aria-label="Kembali ke pratinjau otomatis">
                <X size={14} />
              </button>
            )}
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
          <iframe key={livePreviewUrl} src={livePreviewUrl} title={autoPreview.title} className="pr-preview-frame" style={{ width: "100%", height: "100%", border: 0 }} />
        </PbdMarginRuler>
      </section>
    );
  };

  // Checklist validasi pra-cetak untuk rombel terpilih
  const prePrintIssues: string[] = [];
  if (selectedClass) {
    if (!selectedClass.waliId) prePrintIssues.push("Wali kelas belum ditetapkan pada rombel ini");
    const noNisn = classStudents.filter(s => !s.nisn).length;
    if (noNisn > 0) prePrintIssues.push(`${noNisn} siswa belum memiliki NISN`);
    if (mode === "report") {
      const noNote = classStudents.filter(s => !data.homeroom.some(h => h.studentId === s.id && h.semester === semester && h.note.trim())).length;
      if (noNote > 0) prePrintIssues.push(`${noNote} siswa catatan wali kelas masih kosong`);
    }
    if (mode === "supplement") {
      const noPhoto = classStudents.filter(s => !s.photo).length;
      if (noPhoto > 0) prePrintIssues.push(`${noPhoto} siswa belum memiliki pas foto 3×4 (akan dicetak kotak kosong)`);
    }
  }

  if (mode === "receipt") {
    return (
      <div className="stack">
        {renderInlinePreview()}
      </div>
    );
  }

  if (mode === "documents") {
    const classSubjectIds = new Set(classSubjects.map(s => s.id));
    const avgByStudent = new Map<string, number>();
    for (const st of allClassStudents) {
      const latestPub = activeReports.filter(r => r.studentId === st.id && r.status === "PUBLISHED").sort((a, b) => b.revision - a.revision)[0];
      const scores = latestPub
        ? latestPub.snapshot.grades.map(g => g.score).filter((v): v is number => v !== null)
        : data.grades
            .filter(g => g.studentId === st.id && g.semester === semester && classSubjectIds.has(g.subjectId) && g.score !== null)
            .map(g => g.score as number);
      if (scores.length) avgByStudent.set(st.id, scores.reduce((a, b) => a + b, 0) / scores.length);
    }
    const rankedList = [...avgByStudent.entries()].sort((a, b) => b[1] - a[1]);
    const rankByStudent = new Map<string, number>();
    let lastRank = 0;
    rankedList.forEach(([sid, val], idx) => {
      const rank = idx === 0 ? 1 : (val === rankedList[idx - 1][1] ? lastRank : idx + 1);
      lastRank = rank;
      rankByStudent.set(sid, rank);
    });
    const docExtraParams = (studentId?: string) => {
      const extra: Record<string, string> = { type: docSubType };
      if (studentId) extra.student = studentId;
      else if (effectiveClassId) extra.classroom = effectiveClassId;
      if (docSubType === "certificate") {
        extra.certMode = studentId ? "all" : certMode;
        extra.certTheme = certTheme;
        extra.certLogoPos = certLogoPos;
        extra.certSigLayout = certSigLayout;
        if (certTitle.trim()) extra.certTitle = certTitle.trim();
        if (certNote.trim()) extra.certNote = certNote.trim();
        if (certTplRev) extra.v = String(certTplRev);
      } else if (docSubType === "active-letter") {
        if (letterNo.trim()) extra.letterNo = letterNo.trim();
        if (letterPurpose.trim()) extra.letterPurpose = letterPurpose.trim();
      }
      return buildParams(extra);
    };
    const docLabel = docSubType === "certificate" ? "Piagam" : docSubType === "induk" ? "Buku Induk" : "Surat Aktif";
    if (docSubType === "certificate") {
      const certQuery = docExtraParams();
      const curMargins = { top: mt, right: mr, bottom: mb, left: ml };
      const paperDims = paper === "a4" ? { w: 297, h: 210 } : paper === "letter" ? { w: 279, h: 216 } : { w: 330, h: 215 };
      const liveCertPreview = applyMarginParams(`/cetak?${certQuery}`, curMargins);
      const liveCertPdf = applyMarginParams(`/api/pdf?${certQuery}`, curMargins);
      return (
        <div className="stack">
          <section className="card pr-split-preview" style={{ height: "auto", minHeight: 860 }}>
            {/* Single-Row Certificate Template & Settings Toolbar */}
            <div className="pr-preview-head" style={{ background: "var(--surface-alt)", borderBottom: "1px solid var(--border)", gap: 6, flexWrap: "wrap", padding: "8px 12px" }}>
              <select
                aria-label="Pilih Kelas"
                value={effectiveClassId}
                onChange={e => setClassroom(e.target.value)}
                style={{ width: "auto", minWidth: 140, minHeight: 30, margin: 0, padding: "2px 24px 2px 8px", fontSize: 12, fontWeight: 700 }}
              >
                {activeClasses.map(c => (
                  <option key={c.id} value={c.id}>{c.name} · Paket {c.program}</option>
                ))}
                {!activeClasses.length && <option value="">Belum ada rombel</option>}
              </select>

              <select
                aria-label="Cakupan piagam"
                value={certMode}
                onChange={e => setCertMode(e.target.value as "rank" | "achievement" | "all")}
                style={{ width: "auto", minHeight: 30, margin: 0, padding: "2px 22px 2px 8px", fontSize: 12 }}
              >
                <option value="rank">Peringkat 1–3</option>
                <option value="achievement">Prestasi</option>
                <option value="all">Semua</option>
              </select>

              <input
                aria-label="Judul piagam"
                value={certTitle}
                maxLength={120}
                placeholder="Judul piagam…"
                onChange={e => setCertTitle(e.target.value)}
                style={{ width: 155, minHeight: 30, margin: 0, padding: "2px 8px", fontSize: 12 }}
              />

              <select
                aria-label="Tema piagam"
                value={certTheme}
                onChange={e => {
                  const v = e.target.value as "classic" | "royal" | "emerald" | "minimal";
                  setCertTheme(v);
                  void saveCertTemplate({ theme: v });
                }}
                style={{ width: "auto", minHeight: 30, margin: 0, padding: "2px 22px 2px 8px", fontSize: 12 }}
              >
                <option value="classic">Tema Klasik</option>
                <option value="royal">Biru Royal</option>
                <option value="emerald">Hijau Emerald</option>
                <option value="minimal">Minimalis</option>
              </select>

              <select
                aria-label="Tata letak logo"
                value={certLogoPos}
                onChange={e => {
                  const v = e.target.value as "center" | "left" | "hidden";
                  setCertLogoPos(v);
                  void saveCertTemplate({ logoPos: v });
                }}
                style={{ width: "auto", minHeight: 30, margin: 0, padding: "2px 22px 2px 8px", fontSize: 12 }}
              >
                <option value="center">Logo Tengah</option>
                <option value="left">Logo Kiri</option>
                <option value="hidden">Tanpa Logo</option>
              </select>

              <select
                aria-label="Tata letak tanda tangan"
                value={certSigLayout}
                onChange={e => {
                  const v = e.target.value as "both" | "head" | "blank";
                  setCertSigLayout(v);
                  void saveCertTemplate({ sigLayout: v });
                }}
                style={{ width: "auto", minHeight: 30, margin: 0, padding: "2px 22px 2px 8px", fontSize: 12 }}
              >
                <option value="both">TTD Kepala &amp; Wali</option>
                <option value="head">TTD Kepala Saja</option>
                <option value="blank">Tanpa TTD</option>
              </select>

              <label className="button tiny secondary" style={{ margin: 0, cursor: certBgBusy ? "wait" : "pointer" }}>
                <Download size={13} style={{ transform: "rotate(180deg)" }} />
                {certBgBusy ? "Mengunggah…" : certHasBg ? "Ganti Desain" : "Upload Desain"}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={certBgBusy}
                  style={{ display: "none" }}
                  onChange={e => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    handleCertBgUpload(f);
                  }}
                />
              </label>

              {certHasBg && (
                <button
                  type="button"
                  className="button tiny secondary"
                  disabled={certBgBusy}
                  onClick={() => void saveCertTemplate({ backgroundImage: "" })}
                  title="Hapus desain latar piagam"
                >
                  <X size={13} />Hapus
                </button>
              )}

              <div className="button-group" style={{ marginLeft: "auto" }}>
                <a className="button tiny primary" href={liveCertPdf}>
                  <Download size={13} />PDF
                </a>
                <a className="button tiny secondary" target="_blank" href={liveCertPreview} title="Buka di tab baru">
                  <ExternalLink size={13} />
                </a>
              </div>
            </div>
            {certError && (
              <div className="field-note" style={{ margin: "6px 12px", color: "#b91c1c" }}>{certError}</div>
            )}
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
              <iframe
                key={liveCertPreview}
                src={liveCertPreview}
                title={`Piagam · ${selectedClass?.name || ""}`}
                className="pr-preview-frame"
                style={{ width: "100%", height: 820, border: 0 }}
              />
            </PbdMarginRuler>
          </section>
        </div>
      );
    }
    if (docSubType === "induk") {
      return (
        <div className={`pr-split-layout${hasLivePreview ? " has-preview" : ""}`}>
          <div className="pr-split-main">
            <section className="card">
              <div className="pr-top-strip">
                <div className="pr-top-row">
                  <div className="pr-class-group" style={{ flex: 1 }}>
                    <select
                      aria-label="Pilih Kelas"
                      value={effectiveClassId}
                      onChange={e => setClassroom(e.target.value)}
                      style={{ width: "100%", maxWidth: "100%" }}
                    >
                      {activeClasses.map(c => (
                        <option key={c.id} value={c.id}>{c.name} · Paket {c.program}</option>
                      ))}
                      {!activeClasses.length && <option value="">Belum ada rombel aktif</option>}
                    </select>
                  </div>
                </div>
              </div>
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
                        {rosterPagination.paged.map((st, idx) => {
                          const isSelected = activeStudent?.id === st.id && !previewModal;
                          return (
                            <tr
                              key={st.id}
                              className={`pr-row-selectable${isSelected ? " pr-row-active" : ""}`}
                              onClick={() => { setPreviewModal(null); setSelectedStudentId(st.id); }}
                            >
                              <td data-label="No" className="ta-no-cell">{rosterPagination.startIdx + idx + 1}</td>
                              <td data-label="Warga Belajar">
                                <strong className="uc-name">{st.name}</strong>
                                <small className="cell-sub">NISN {st.nisn || "—"}{st.nis ? ` · NIS ${st.nis}` : ""}</small>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <TablePaginationBar
                    total={rosterPagination.total}
                    page={rosterPagination.page}
                    pageSize={rosterPagination.pageSize}
                    onPageChange={rosterPagination.setPage}
                    onPageSizeChange={rosterPagination.setPageSize}
                    label="siswa"
                  />
                </>
              ) : (
                <div className="empty">
                  <div className="empty-icon"><BookOpen size={26} strokeWidth={1.5} /></div>
                  <h3>Belum ada siswa pada kelas ini</h3>
                </div>
              )}
            </section>
          </div>
          {renderInlinePreview()}
        </div>
      );
    }
    return (
      <div className={`pr-split-layout${hasLivePreview ? " has-preview" : ""}`}>
        <div className="pr-split-main">
          <section className="card">
            <div className="pr-top-strip">
              <div className="pr-top-row">
                <div className="pr-class-group" style={{ flex: 1 }}>
                  <select
                    aria-label="Pilih Kelas"
                    value={effectiveClassId}
                    onChange={e => setClassroom(e.target.value)}
                    style={{ width: "100%", maxWidth: "100%" }}
                  >
                    {activeClasses.map(c => (
                      <option key={c.id} value={c.id}>{c.name} · Paket {c.program}</option>
                    ))}
                    {!activeClasses.length && <option value="">Belum ada rombel aktif</option>}
                  </select>
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 4 }}>
                <input
                  aria-label="Nomor surat"
                  value={letterNo}
                  maxLength={80}
                  placeholder="Nomor surat (opsional)…"
                  onChange={e => setLetterNo(e.target.value)}
                  style={{ width: "100%", minHeight: 30, margin: 0, padding: "4px 8px", fontSize: 12 }}
                />
                <input
                  aria-label="Keperluan surat"
                  value={letterPurpose}
                  maxLength={240}
                  placeholder="Keperluan surat (opsional)…"
                  onChange={e => setLetterPurpose(e.target.value)}
                  style={{ width: "100%", minHeight: 30, margin: 0, padding: "4px 8px", fontSize: 12 }}
                />
              </div>
            </div>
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
                      {rosterPagination.paged.map((st, idx) => {
                        const isSelected = activeStudent?.id === st.id && !previewModal;
                        return (
                          <tr
                            key={st.id}
                            className={`pr-row-selectable${isSelected ? " pr-row-active" : ""}`}
                            onClick={() => { setPreviewModal(null); setSelectedStudentId(st.id); }}
                          >
                            <td data-label="No" className="ta-no-cell">{rosterPagination.startIdx + idx + 1}</td>
                            <td data-label="Warga Belajar">
                              <strong className="uc-name">{st.name}</strong>
                              <small className="cell-sub">NISN {st.nisn || "—"}{st.nis ? ` · NIS ${st.nis}` : ""}</small>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <TablePaginationBar
                  total={rosterPagination.total}
                  page={rosterPagination.page}
                  pageSize={rosterPagination.pageSize}
                  onPageChange={rosterPagination.setPage}
                  onPageSizeChange={rosterPagination.setPageSize}
                  label="siswa"
                />
              </>
            ) : (
              <div className="empty">
                <div className="empty-icon"><FileCheck2 size={26} strokeWidth={1.5} /></div>
                <h3>Belum ada siswa pada kelas ini</h3>
              </div>
            )}
          </section>
        </div>
        {renderInlinePreview()}
      </div>
    );
  }

  if (mode === "midterm") {
    return (
      <MidtermPanel
        data={data}
        semester={semester}
        activeClasses={activeClasses}
        allClassStudents={allClassStudents}
        classSubjects={classSubjects}
        effectiveClassId={effectiveClassId}
        selectedClass={selectedClass}
        busy={busy}
        setClassroom={setClassroom}
        paper={paper}
        setPaper={setPaper}
        ml={ml} setMl={setMl}
        mr={mr} setMr={setMr}
        mt={mt} setMt={setMt}
        mb={mb} setMb={setMb}
        sigMode={sigMode} setSigMode={setSigMode}
        ksPos={ksPos} setKsPos={setKsPos}
        nipMode={nipMode} setNipMode={setNipMode}
        buildParams={buildParams}
        onAct={onAct}
      />
    );
  }

  if (mode === "supplement") {
    return (
      <div className={`pr-split-layout${hasLivePreview ? " has-preview" : ""}`}>
        <div className="pr-split-main">
        <section className="card">
          <div className="card-heading">
            <div>
              <h2 style={{ letterSpacing: "0.02em", textTransform: "uppercase", fontSize: "14px" }}>
                Cetak Pelengkap Nilai Rapor Siswa
              </h2>
              <p>Pengaturan Hasil Cetak · Sampul, Identitas PKBM, Identitas Peserta Didik, Pindah Keluar &amp; Pindah Masuk</p>
            </div>

          </div>

          <div className="form-panel">
            <div className="supplement-class-row">
              <label style={{ flex: "1 1 280px" }}>
                Pilih Kelas :
                <select value={effectiveClassId} onChange={e => { setClassroom(e.target.value); setSearch(""); }}>
                  {activeClasses.map(c => (
                    <option key={c.id} value={c.id}>{c.name} · Paket {c.program}</option>
                  ))}
                  {!activeClasses.length && <option value="">Belum ada rombel aktif</option>}
                </select>
              </label>
              <div className="button-group" style={{ alignSelf: "flex-end" }}>
                {hasRoster && classStudents.length <= 100 ? (
                  <a className="button primary" href={`/api/pdf?${buildParams({ type: "cover", classroom: effectiveClassId })}`}>
                    <FileText size={15} />{publishedInClass.length > 0 ? "Cetak PDF" : "Buat PDF"}
                  </a>
                ) : hasRoster ? (
                  <a className="button primary" target="_blank" href={`/cetak?${buildParams({ type: "cover", classroom: effectiveClassId })}`}>
                    <Printer size={15} />{publishedInClass.length > 0 ? "Cetak" : "Buat"}
                  </a>
                ) : null}
                {hasRoster && (
                  <button
                    type="button"
                    className="button secondary"
                    onClick={() => setPreviewModal({
                      title: `Pelengkap Rapor · ${selectedClass?.name || ""}`,
                      previewUrl: `/cetak?${buildParams({ type: "cover", classroom: effectiveClassId })}`,
                      pdfUrl: `/api/pdf?${buildParams({ type: "cover", classroom: effectiveClassId })}`
                    })}
                  >
                    <Eye size={15} />Pratinjau
                  </button>
                )}
                <button type="button" className="button secondary" onClick={() => setShowSupplementSettings(v => !v)}>
                  {showSupplementSettings ? "Sembunyikan Pengaturan" : "Pengaturan Cetak"}
                </button>
              </div>
            </div>

            {showSupplementSettings && (
              <>
                <div className="supplement-settings-row" style={{ marginTop: 12 }}>
                  <label>
                    Ukuran Kertas:
                    <select value={paper} onChange={e => setPaper(e.target.value as "a4" | "f4" | "letter")}>
                      <option value="a4">A4</option>
                      <option value="f4">F4 / Folio</option>
                      <option value="letter">Letter</option>
                    </select>
                  </label>
                  <label>
                    Margin Kiri (mm):
                    <input type="number" min={5} max={50} value={ml} onChange={e => setMl(Math.min(50, Math.max(5, Number(e.target.value) || 0)))} />
                  </label>
                  <label>
                    Margin Kanan (mm):
                    <input type="number" min={5} max={50} value={mr} onChange={e => setMr(Math.min(50, Math.max(5, Number(e.target.value) || 0)))} />
                  </label>
                  <label>
                    Margin Atas (mm):
                    <input type="number" min={5} max={50} value={mt} onChange={e => setMt(Math.min(50, Math.max(5, Number(e.target.value) || 0)))} />
                  </label>
                  <label>
                    Margin Bawah (mm):
                    <input type="number" min={5} max={50} value={mb} onChange={e => setMb(Math.min(50, Math.max(5, Number(e.target.value) || 0)))} />
                  </label>
                  <label>
                    Isi Tanda Tangan:
                    <select value={sigMode} onChange={e => setSigMode(e.target.value as "none" | "image")}>
                      <option value="none">Tanpa Tanda Tangan</option>
                      <option value="image">Isi Tanda Tangan (TTD Kepala)</option>
                    </select>
                  </label>
                  <label>
                    Lembar Pelengkap:
                    <select value={part} onChange={e => setPart(e.target.value)}>
                      <option value="all">Semua (5 halaman)</option>
                      <option value="front">1 - Sampul</option>
                      <option value="institution">2 - Identitas PKBM</option>
                      <option value="student">3 - Identitas Peserta Didik</option>
                      <option value="out">4 - Pindah Keluar</option>
                      <option value="in">5 - Pindah Masuk</option>
                    </select>
                  </label>
                  <label>
                    Tampil NIP:
                    <select value={nipMode} onChange={e => setNipMode(e.target.value as "hide" | "show")}>
                      <option value="hide">Tanpa NIP</option>
                      <option value="show">Tampilkan NIP</option>
                    </select>
                  </label>
                  <label>
                    Footer PDF:
                    <select value={footer ? "1" : "0"} onChange={e => setFooter(e.target.value === "1")}>
                      <option value="1">Nomor halaman</option>
                      <option value="0">Tanpa footer</option>
                    </select>
                  </label>
                </div>
                {sigMode === "image" && !data.institution.headSignature && (
                  <div className="field-note" style={{ marginTop: 12 }}>
                    Gambar tanda tangan Kepala PKBM belum diunggah di menu Pengaturan. Cetakan akan memakai ruang kosong sampai gambar TTD diunggah.
                  </div>
                )}
              </>
            )}
          </div>        </section>

        <section className="card">
          <div className="supplement-toolbar">
            <div className="search-field" style={{ maxWidth: 320 }}>
              <Search size={15} />
              <input
                aria-label="Cari siswa"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Cari nama siswa, NISN, atau NIS..."
              />
            </div>
            <div className="button-group">
              {hasRoster && canGenerate && selectedClass && (
                <button
                  type="button"
                  className="button secondary"
                  disabled={busy}
                  onClick={() => void onAct(
                    { action: "toggle-supplement-visibility", classroomId: selectedClass.id, visible: visibleCount < classStudents.length },
                    visibleCount < classStudents.length
                      ? `Pelengkap rapor kelas ${selectedClass.name} ditampilkan pada siswa.`
                      : `Pelengkap rapor kelas ${selectedClass.name} disembunyikan dari siswa.`
                  )}
                >
                  {visibleCount < classStudents.length ? <Eye size={15} /> : <EyeOff size={15} />}
                  {visibleCount < classStudents.length ? "Tampilkan Semua" : "Sembunyikan Semua"}
                </button>
              )}
            </div>
          </div>

          {classStudents.length ? (
            <>
              <div className="table-scroll">
                <table className="responsive-table ta-table supplement-table">
                  <thead>
                    <tr>
                      <th style={{ width: 52 }}>No</th>
                      <th>Nama Siswa</th>
                      <th>NISN / NIS</th>
                      <th>Rombel</th>
                      <th>File Pelengkap Rapor</th>
                      <th style={{ width: 130 }}>Cetak Ulang Pdf</th>
                      <th style={{ width: 190 }}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rosterPagination.paged.map((st, idx) => {
                      const latestPublished = activeReports
                        .filter(r => r.studentId === st.id && r.status === "PUBLISHED")
                        .sort((a, b) => b.revision - a.revision)[0];
                      const previewUrl = latestPublished
                        ? `/cetak?${buildParams({ id: latestPublished.id, type: "cover" })}`
                        : `/cetak?${buildParams({ student: st.id, type: "cover", preview: "1" })}`;
                      const pdfUrl = latestPublished
                        ? `/api/pdf?${buildParams({ id: latestPublished.id, type: "cover" })}`
                        : `/api/pdf?${buildParams({ student: st.id, type: "cover", preview: "1" })}`;
                      const visible = isVisibleToStudent(st.id);

                      return (
                        <tr key={st.id}>
                          <td data-label="No" className="ta-no-cell">{rosterPagination.startIdx + idx + 1}</td>
                          <td data-label="Nama Siswa"><strong>{st.name}</strong></td>
                          <td data-label="NISN / NIS">{[st.nisn, st.nis].filter(Boolean).join(" / ") || "-"}</td>
                          <td data-label="Rombel">{selectedClass?.name || "—"}</td>
                          <td data-label="File Pelengkap Rapor">
                            <button
                              type="button"
                              className="text-button supplement-file-link"
                              onClick={() => setPreviewModal({ title: `Pelengkap Rapor · ${st.name}`, previewUrl, pdfUrl })}
                              title="Buka pratinjau pelengkap rapor di halaman ini"
                            >
                              Pelengkap Rapor {st.name}
                            </button>
                          </td>
                          <td data-label="Cetak Ulang Pdf">
                            <a className="button tiny primary" href={pdfUrl} title="Unduh / buat ulang PDF Pelengkap Rapor">
                              <FileText size={13} />Buat
                            </a>
                          </td>
                          <td data-label="Aksi">
                            {canGenerate ? (
                              <button
                                type="button"
                                className={`button tiny ${visible ? "primary" : "secondary"}`}
                                disabled={busy}
                                onClick={() => void onAct(
                                  { action: "toggle-supplement-visibility", studentId: st.id, visible: !visible },
                                  !visible ? `Pelengkap rapor ${st.name} ditampilkan pada siswa.` : `Pelengkap rapor ${st.name} disembunyikan dari siswa.`
                                )}
                              >
                                {visible ? <Check size={13} /> : <EyeOff size={13} />}
                                {visible ? "Tampilkan pada Siswa" : "Disembunyikan"}
                              </button>
                            ) : (
                              <span className={`badge ${visible ? "green" : "neutral"}`}>
                                {visible ? "Tampil di Siswa" : "Disembunyikan"}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <TablePaginationBar
                total={rosterPagination.total}
                page={rosterPagination.page}
                pageSize={rosterPagination.pageSize}
                onPageChange={rosterPagination.setPage}
                onPageSizeChange={rosterPagination.setPageSize}
                label="siswa"
              />
            </>
          ) : (
            <div className="empty">
              <div className="empty-icon"><FileText size={26} strokeWidth={1.5} /></div>
              <h3>Belum ada siswa pada kelas ini</h3>
              <p>Pilih kelas di Pengaturan Hasil Cetak untuk menampilkan daftar pelengkap rapor siswa.</p>
            </div>
          )}
        </section>
        </div>
        {renderInlinePreview()}
      </div>
    );
  }

  if (mode === "report") {
    const paperLabel = paper === "a4" ? "A4" : paper === "f4" ? "F4" : "Letter";
    const ksLabel = !ksPos ? "TTD default" : ksPos === "bawah-tengah" ? "TTD 2 baris" : "TTD sejajar";
    const isSingleClassWali = activeClasses.length === 1 && (data.user.role === "wali" || data.user.role === "tutor");
    const pubPct = allClassStudents.length ? Math.round((publishedInClass.length / allClassStudents.length) * 100) : 0;
    const validSelectedIds = selectedIds.filter(id => allClassStudents.some(s => s.id === id));
    const selectedUnpublished = validSelectedIds.filter(id => !publishedIdSet.has(id));
    const pageStudentIds = rosterPagination.paged.map(s => s.id);
    const allPageSelected = pageStudentIds.length > 0 && pageStudentIds.every(id => validSelectedIds.includes(id));

    async function publishSelected() {
      if (!selectedUnpublished.length || batchPublishing) return;
      setBatchPublishing(true);
      try {
        let ok = 0;
        for (const sid of selectedUnpublished) {
          const success = await onAct({ action: "generate-report", studentId: sid });
          if (success) ok++;
        }
        if (ok > 0) setSelectedIds([]);
      } finally {
        setBatchPublishing(false);
      }
    }

    return (
      <div className={`pr-split-layout${hasLivePreview ? " has-preview" : ""} print-reports-view`}>
        <div className="pr-split-main">
        {canEditReportDate && reportTab === "calendar" ? (
          <>
            <div className="card" style={{ padding: "10px 16px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
              <span className="muted" style={{ fontSize: 12.5 }}>
                <strong>Pengaturan Admin:</strong> Tanggal penerbitan rapor &amp; ringkasan kesiapan semester {semester}.
              </span>
              <button type="button" className="button tiny secondary" onClick={() => setReportTab("print")}>
                <Printer size={14} />Kembali ke Cetak Rapor
              </button>
            </div>
            <div className="settings-columns">
              <form
                className="card"
                onSubmit={e => {
                  e.preventDefault();
                  if (!canEditReportDate) return;
                  void onAct(
                    { action: "report-date", semester, previous: data.institution.reportDate, date: new FormData(e.currentTarget).get("date") },
                    "Tanggal penerbitan rapor berhasil disimpan."
                  );
                }}
              >
                <div className="card-heading">
                  <div>
                    <h2>Tanggal Penerbitan Rapor · {semester}</h2>
                    <p>Dicetak pada blok tanda tangan Wali Kelas &amp; Kepala PKBM untuk semester aktif.</p>
                  </div>
                </div>
                <div className="form-panel stack">
                  <label>
                    Tanggal Rapor Semester {semester}
                    <input
                      key={`${semester}:${data.institution.reportDate}`}
                      name="date"
                      type="date"
                      defaultValue={data.institution.reportDate}
                      disabled={!canEditReportDate}
                      required
                    />
                    <small>Setiap pergantian semester menyimpan tanggal rapor tersendiri dan tidak mengubah snapshot rapor lama.</small>
                  </label>
                  <button className="button primary align-start" disabled={busy}>
                    <Check size={16} />Simpan Tanggal Rapor
                  </button>
                </div>
              </form>

              <section className="card">
                <div className="card-heading">
                  <div>
                    <h2>Kesiapan Struktur Akademik · {semester}</h2>
                    <p>Ringkasan referensi per jenjang paket pada semester aktif ({activeObjectivesCount} total TP).</p>
                  </div>
                </div>
                <div className="table-scroll">
                  <table className="responsive-table ta-table users-compact-table">
                    <thead>
                      <tr><th>Paket</th><th>Rombel</th><th>Warga</th><th>Mapel</th><th>Acuan CP</th></tr>
                    </thead>
                    <tbody>
                      {(["A", "B", "C"] as const).map(pkg => {
                        const cls = activeClasses.filter(c => c.program === pkg);
                        const clsIds = new Set(cls.map(c => c.id));
                        const stds = activeStudents.filter(s => clsIds.has(s.classroomId));
                        const subjs = [...new Map(cls.flatMap(c => mappedSubjects(activeSubjects, c, data.classMappings[c.id])).map(s => [s.id, s])).values()];
                        const refs = data.curriculumVersions.filter(v => v.program === pkg);
                        return (
                          <tr key={pkg}>
                            <td data-label="Paket"><span className="badge blue">Paket {pkg}</span></td>
                            <td data-label="Rombel"><strong>{cls.length}</strong></td>
                            <td data-label="Warga">{stds.length}</td>
                            <td data-label="Mapel">{subjs.length}</td>
                            <td data-label="Acuan CP">
                              <span className={`badge ${refs.length > 0 ? "green" : "neutral"}`}>
                                {refs.length > 0 ? `${refs.length} versi` : "Belum ada"}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          </>
        ) : (
          <section className="card">
            {/* Minimalist Class Selector Only */}
            <div className="pr-top-strip">
              <div className="pr-top-row">
                <div className="pr-class-group" style={{ flex: 1 }}>
                  {isSingleClassWali && selectedClass ? (
                    <strong style={{ fontSize: 15 }}>
                      {selectedClass.name} <span className="badge blue" style={{ marginLeft: 4 }}>Paket {selectedClass.program}</span>
                    </strong>
                  ) : (
                    <select
                      aria-label="Pilih Kelas"
                      value={effectiveClassId}
                      onChange={e => { setClassroom(e.target.value); setSearch(""); setReportStatusFilter("all"); setSelectedIds([]); }}
                    >
                      {activeClasses.map(c => (
                        <option key={c.id} value={c.id}>{c.name} · Paket {c.program}</option>
                      ))}
                      {!activeClasses.length && <option value="">Belum ada rombel aktif</option>}
                    </select>
                  )}
                </div>
              </div>
            </div>

            {/* Collapsible Pro Print Settings Drawer with 1-Click Presets */}
            {showPrintSettings && (
              <div className="print-settings-drawer">
                <div className="pr-preset-bar">
                  <span className="muted" style={{ fontSize: 11.5, fontWeight: 700, marginRight: 4 }}>Preset Cepat:</span>
                  <button type="button" className={`pr-preset-chip ${paper === "f4" && ml === 15 && footer ? "active" : ""}`} onClick={() => applyPreset("f4")}>
                    Resmi F4 (PKBM)
                  </button>
                  <button type="button" className={`pr-preset-chip ${paper === "a4" && ml === 12 ? "active" : ""}`} onClick={() => applyPreset("a4")}>
                    Hemat A4
                  </button>
                  <button type="button" className={`pr-preset-chip ${paper === "f4" && ml === 22 && !footer ? "active" : ""}`} onClick={() => applyPreset("binding")}>
                    Penjilidan (Margin Kiri 22mm)
                  </button>
                  <button type="button" className="pr-preset-chip" onClick={() => applyPreset("reset")} title="Kembalikan ke pengaturan awal">
                    <RotateCcw size={11} style={{ verticalAlign: "-1px", marginRight: 3 }} />Reset
                  </button>
                  <small className="muted" style={{ marginLeft: "auto", fontSize: 11 }}>Pengaturan tersimpan otomatis</small>
                </div>

                <div className="print-settings-section">
                  <span className="eyebrow">KERTAS, MARGIN &amp; HALAMAN</span>
                  <div className="print-settings-grid">
                    <label>
                      Format cetak
                      <select value={format} onChange={e => setFormat(e.target.value)}>
                        <option value="archive">Sesuai versi rapor terbit</option>
                        <option value="km">KM Paket A/B/C (termasuk arsip lama)</option>
                      </select>
                    </label>
                    <label>
                      Ukuran Kertas
                      <select value={paper} onChange={e => setPaper(e.target.value as "a4" | "f4" | "letter")}>
                        <option value="a4">A4 (210 × 297 mm)</option>
                        <option value="f4">F4 / Folio (215 × 330 mm)</option>
                        <option value="letter">Letter (216 × 279 mm)</option>
                      </select>
                    </label>
                    <label>
                      Margin Kiri (mm)
                      <input type="number" min={5} max={50} value={ml} onChange={e => setMl(Math.min(50, Math.max(5, Number(e.target.value) || 0)))} />
                    </label>
                    <label>
                      Margin Kanan (mm)
                      <input type="number" min={5} max={50} value={mr} onChange={e => setMr(Math.min(50, Math.max(5, Number(e.target.value) || 0)))} />
                    </label>
                    <label>
                      Margin Atas (mm)
                      <input type="number" min={5} max={50} value={mt} onChange={e => setMt(Math.min(50, Math.max(5, Number(e.target.value) || 0)))} />
                    </label>
                    <label>
                      Margin Bawah (mm)
                      <input type="number" min={5} max={50} value={mb} onChange={e => setMb(Math.min(50, Math.max(5, Number(e.target.value) || 0)))} />
                    </label>
                    <label>
                      Halaman Pertama
                      <input type="number" min={1} max={999} value={pageStart} onChange={e => setPageStart(Math.max(1, Number(e.target.value) || 1))} />
                    </label>
                    <label>
                      Footer PDF
                      <select value={footer ? "1" : "0"} onChange={e => setFooter(e.target.value === "1")}>
                        <option value="1">Nomor &amp; jumlah halaman</option>
                        <option value="0">Tanpa footer (penjilidan)</option>
                      </select>
                    </label>
                  </div>
                </div>

                <div className="print-settings-section">
                  <span className="eyebrow">TANDA TANGAN &amp; IDENTITAS</span>
                  <div className="print-settings-grid">
                    <label>
                      Isi Tanda Tangan
                      <select value={sigMode} onChange={e => setSigMode(e.target.value as "none" | "image")}>
                        <option value="none">Tanpa Tanda Tangan</option>
                        <option value="image">Isi Tanda Tangan (TTD Kepala)</option>
                      </select>
                    </label>
                    <label>
                      Posisi Tanda Tangan KS
                      <select value={ksPos} onChange={e => setKsPos(e.target.value as "sejajar" | "bawah-tengah" | "")}>
                        <option value="">Sesuai format rapor</option>
                        <option value="bawah-tengah">Di Bawah Tengah (Resmi 2 Baris)</option>
                        <option value="sejajar">Sejajar Wali Kelas</option>
                      </select>
                    </label>
                    <label>
                      Tampil Nama Wali
                      <select value={waliNameMode} onChange={e => setWaliNameMode(e.target.value as "show" | "blank")}>
                        <option value="show">Isi Nama Wali Kelas</option>
                        <option value="blank">Kosongkan Nama Wali</option>
                      </select>
                    </label>
                    <label>
                      Tampil NIP
                      <select value={nipMode} onChange={e => setNipMode(e.target.value as "hide" | "show")}>
                        <option value="hide">Tanpa NIP</option>
                        <option value="show">Tampilkan NIP</option>
                      </select>
                    </label>
                    <label>
                      Watermark logo PKBM
                      <select value={watermark} onChange={e => setWatermark(e.target.value as "none" | "logo")}>
                        <option value="none">Tanpa watermark</option>
                        <option value="logo">Tampilkan watermark logo</option>
                      </select>
                    </label>
                  </div>
                  {sigMode === "image" && !data.institution.headSignature && (
                    <div className="field-note" style={{ marginTop: 10 }}>
                      Gambar tanda tangan Kepala PKBM belum diunggah di menu Pengaturan. Cetakan akan memakai ruang kosong sampai gambar TTD diunggah.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Selection Batch Action Bar */}
            {validSelectedIds.length > 0 && (
              <div className="pr-batch-bar">
                <span><strong>{validSelectedIds.length}</strong> warga belajar dipilih</span>
                <div className="button-group">
                  {canGenerate && selectedUnpublished.length > 0 && (
                    <button type="button" className="button tiny primary" disabled={busy || batchPublishing} onClick={() => void publishSelected()}>
                      <CheckCircle2 size={13} />{batchPublishing ? "Menerbitkan…" : `Terbitkan Terpilih (${selectedUnpublished.length})`}
                    </button>
                  )}
                  <button type="button" className="button tiny secondary" onClick={() => setSelectedIds([])}>
                    Batal Pilihan
                  </button>
                </div>
              </div>
            )}

            {/* Ultra-Compact 1-Row Table */}
            {reportFilteredStudents.length ? (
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
                      {rosterPagination.paged.map((st, idx) => {
                        const r = readinessByStudent.get(st.id) || { filledCount: 0, hasNote: false, hasNisn: Boolean(st.nisn), readyToPublish: false, isPublished: false };
                        const isSelected = activeStudent?.id === st.id && !previewModal;

                        return (
                          <tr
                            key={st.id}
                            className={`pr-row-selectable${isSelected ? " pr-row-active" : ""}`}
                            onClick={() => { setPreviewModal(null); setSelectedStudentId(st.id); }}
                          >
                            <td data-label="No" className="ta-no-cell">{rosterPagination.startIdx + idx + 1}</td>
                            <td data-label="Warga Belajar">
                              <strong className="uc-name">{st.name}</strong>
                              <small className="cell-sub">
                                NISN {st.nisn || "—"} · Mapel {r.filledCount}/{classSubjects.length} · {r.hasNote ? "Wali ✓" : "Wali ✕"}
                              </small>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <TablePaginationBar
                  total={rosterPagination.total}
                  page={rosterPagination.page}
                  pageSize={rosterPagination.pageSize}
                  onPageChange={rosterPagination.setPage}
                  onPageSizeChange={rosterPagination.setPageSize}
                  label="siswa"
                />
              </>
            ) : (
              <div className="empty">
                <div className="empty-icon"><FileText size={26} strokeWidth={1.5} /></div>
                <h3>{allClassStudents.length ? "Tidak ada siswa pada filter ini" : "Belum ada siswa pada kelas ini"}</h3>
                <p>{allClassStudents.length ? "Ubah kata kunci pencarian atau pilih filter status lainnya." : "Pilih kelas di bagian atas untuk menampilkan daftar rapor siswa."}</p>
              </div>
            )}
          </section>
        )}

        {/* Inline Preview Panel with Margin Ruler */}
        </div>
        {renderInlinePreview()}
      </div>
    );
  }

  if (mode === "leger") {
    return (
      <div className="stack">
        {renderInlinePreview()}
      </div>
    );
  }

  return (
    <div className={`pr-split-layout${hasLivePreview ? " has-preview" : ""}`}>
      <div className="pr-split-main">
      <section className="card">
        <div className="pr-top-strip">
          <div className="pr-top-row">
            <div className="pr-class-group">
              <select aria-label="Pilih Kelas" value={effectiveClassId} onChange={e => setClassroom(e.target.value)}>
                {activeClasses.map(c => (
                  <option key={c.id} value={c.id}>{c.name} · Paket {c.program}</option>
                ))}
                {!activeClasses.length && <option value="">Belum ada rombel aktif</option>}
              </select>
              <span className={`ta-pill with-dot ${classStudents.length > 0 && publishedInClass.length === classStudents.length ? "green" : "amber"}`}>
                <i />{publishedInClass.length}/{classStudents.length} terbit
              </span>
            </div>
            <div className="button-group">
              {mode === "leger" ? (
                <>
                  <a className="button tiny secondary" href={`/api/export?type=leger&classroom=${encodeURIComponent(effectiveClassId)}`}>
                    <FileSpreadsheet size={14} />Excel
                  </a>
                  <button
                    type="button"
                    className="button tiny secondary"
                    onClick={() => setPreviewModal({
                      title: `Pratinjau Leger · ${selectedClass?.name || ""}`,
                      previewUrl: `/cetak?${buildParams({ type: "leger", classroom: effectiveClassId })}`,
                      pdfUrl: `/api/pdf?${buildParams({ type: "leger", classroom: effectiveClassId })}`
                    })}
                  >
                    <Eye size={14} />Pratinjau
                  </button>
                  <a className="button tiny primary" href={`/api/pdf?${buildParams({ type: "leger", classroom: effectiveClassId })}`}>
                    <Download size={14} />Unduh PDF
                  </a>
                </>
              ) : (
                <>
                  {mode !== "receipt" && canGenerate && selectedClass && publishedInClass.length < classStudents.length && (
                    <button
                      type="button"
                      className="button tiny primary"
                      disabled={busy}
                      onClick={() => void onAct({ action: "batch-generate-reports", classroomId: selectedClass.id }, `Rapor rombel ${selectedClass.name} berhasil digenerate & siap dicetak.`)}
                    >
                      <CheckCircle2 size={14} />Generate Rombel
                    </button>
                  )}
                  <button
                    type="button"
                    className="button tiny secondary"
                    onClick={() => setPreviewModal({
                      title: `${meta.title} · ${selectedClass?.name || ""}`,
                      previewUrl: `/cetak?${buildParams({ type: meta.docType, classroom: effectiveClassId, ...(!publishedInClass.length ? { preview: "1" } : {}) })}`,
                      pdfUrl: `/api/pdf?${buildParams({ type: meta.docType, classroom: effectiveClassId, ...(!publishedInClass.length ? { preview: "1" } : {}) })}`
                    })}
                  >
                    <Eye size={14} />Pratinjau
                  </button>
                  <a
                    className="button tiny primary"
                    href={`/api/pdf?${buildParams({ type: meta.docType, classroom: effectiveClassId })}`}
                  >
                    <Download size={14} />PDF Kelas ({publishedInClass.length})
                  </a>
                </>
              )}
              <button
                type="button"
                className={`button tiny secondary ${showPrintSettings ? "is-open" : ""}`}
                aria-expanded={showPrintSettings}
                onClick={() => setShowPrintSettings(v => !v)}
              >
                <SlidersHorizontal size={13} />Kertas &amp; TTD
                {showPrintSettings ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              </button>
            </div>
          </div>
          <div className="pr-meta-strip">
            <strong>{meta.title}</strong>
            <span>·</span>
            <span>{paper.toUpperCase()} · {ml}/{mr}/{mt}/{mb} mm · {ksPos === "sejajar" ? "TTD sejajar" : ksPos === "bawah-tengah" ? "TTD bawah-tengah" : "TTD default"}</span>
            <span className="muted" style={{ marginLeft: "auto" }}>Semester {semester}</span>
          </div>
        </div>

        <div className="form-panel" style={{ paddingTop: showPrintSettings ? 12 : 0, display: showPrintSettings ? undefined : "none" }}>
          {showPrintSettings && (
            <div className="print-settings-grid" style={{ marginTop: 12 }}>
              <label>Footer PDF
                <select value={footer ? "1" : "0"} onChange={e => setFooter(e.target.value === "1")}>
                  <option value="1">Nomor halaman</option><option value="0">Tanpa footer</option>
                </select>
              </label>
              <label>
                Ukuran Kertas
                <select value={paper} onChange={e => setPaper(e.target.value as "a4" | "f4" | "letter")}>
                  <option value="a4">A4 (210 × 297 mm)</option>
                  <option value="f4">F4 / Folio (215 × 330 mm)</option>
                  <option value="letter">Letter (216 × 279 mm)</option>
                </select>
              </label>
              <label>
                Margin Kiri (mm)
                <input type="number" min={5} max={50} value={ml} onChange={e => setMl(Math.min(50, Math.max(5, Number(e.target.value) || 0)))} />
              </label>
              <label>
                Margin Kanan (mm)
                <input type="number" min={5} max={50} value={mr} onChange={e => setMr(Math.min(50, Math.max(5, Number(e.target.value) || 0)))} />
              </label>
              <label>
                Margin Atas (mm)
                <input type="number" min={5} max={50} value={mt} onChange={e => setMt(Math.min(50, Math.max(5, Number(e.target.value) || 0)))} />
              </label>
              <label>
                Margin Bawah (mm)
                <input type="number" min={5} max={50} value={mb} onChange={e => setMb(Math.min(50, Math.max(5, Number(e.target.value) || 0)))} />
              </label>
              <label>
                Halaman Pertama
                <input type="number" min={1} max={999} value={pageStart} onChange={e => setPageStart(Math.max(1, Number(e.target.value) || 1))} />
              </label>
              <label>
                Isi Tanda Tangan
                <select value={sigMode} onChange={e => setSigMode(e.target.value as "none" | "image")}>
                  <option value="none">Tanpa Tanda Tangan</option>
                  <option value="image">Isi Tanda Tangan (TTD Kepala)</option>
                </select>
              </label>
              <label>
                Posisi Tanda Tangan KS
                <select value={ksPos} onChange={e => setKsPos(e.target.value as "sejajar" | "bawah-tengah" | "")}>
                  <option value="">Sesuai format rapor</option>
                  <option value="bawah-tengah">Di Bawah Tengah (Resmi 2 Baris)</option>
                  <option value="sejajar">Sejajar Wali Kelas</option>
                </select>
              </label>
              <label>
                Tampil Nama Wali
                <select value={waliNameMode} onChange={e => setWaliNameMode(e.target.value as "show" | "blank")}>
                  <option value="show">Isi Nama Wali Kelas</option>
                  <option value="blank">Kosongkan Nama Wali</option>
                </select>
              </label>
              <label>
                Tampil NIP
                <select value={nipMode} onChange={e => setNipMode(e.target.value as "hide" | "show")}>
                  <option value="hide">Tanpa NIP</option>
                  <option value="show">Tampilkan NIP</option>
                </select>
              </label>
              <label>
                Watermark logo PKBM
                <select value={watermark} onChange={e => setWatermark(e.target.value as "none" | "logo")}>
                  <option value="none">Tanpa watermark</option>
                  <option value="logo">Tampilkan watermark logo</option>
                </select>
              </label>
            </div>
          )}
          {sigMode === "image" && !data.institution.headSignature && (
            <div className="field-note" style={{ marginTop: 12 }}>
              Gambar tanda tangan Kepala PKBM belum diunggah di menu Pengaturan. Cetakan akan memakai ruang kosong sampai gambar TTD diunggah.
            </div>
          )}
        </div>
      </section>

      {mode === "leger" ? (
        <section className="card">
          <div className="card-heading">
            <div>
              <h2>Pratinjau Leger Rapor · {selectedClass?.name || "—"}</h2>
              <p>Semester {semester} · {publishedInClass.length} dari {classStudents.length} rapor sudah digenerate</p>
            </div>
            <button type="button" className="text-button" onClick={onNavigateReports}>Status progres rapor <ArrowRight size={13} /></button>
          </div>
          {classStudents.length ? (
            <>
            <div className="table-scroll">
              <table className="ta-table">
                <thead>
                  <tr>
                    <th style={{ width: "44px" }}>No</th>
                    <th>Nama Siswa</th>
                    <th>NISN / NIS</th>
                    {classSubjects.map(s => (
                      <th key={s.id} style={{ textAlign: "center", minWidth: 96, maxWidth: 135, whiteSpace: "normal", lineHeight: 1.3 }} title={s.reportName || s.name}>
                        {s.reportName || s.name}
                      </th>
                    ))}
                    <th style={{ textAlign: "center" }}>Rata</th>
                    <th style={{ textAlign: "center" }}>S/I/A</th>
                    <th>Status Rapor</th>
                  </tr>
                </thead>
                <tbody>
                  {rosterPagination.paged.map((st, idx) => {
                    const rep = activeReports.filter(r => r.studentId === st.id && r.status === "PUBLISHED").sort((a, b) => b.revision - a.revision)[0];
                    const hr = rep ? rep.snapshot.homeroom : data.homeroom.find(h => h.studentId === st.id && h.semester === semester);
                    const vals = classSubjects.map(subj =>
                      rep
                        ? (rep.snapshot.grades.find(g => g.subject.id === subj.id)?.score ?? null)
                        : (data.grades.find(g => g.studentId === st.id && g.subjectId === subj.id && g.semester === semester)?.score ?? null)
                    );
                    const nums = vals.filter((v): v is number => v !== null);
                    const avg = nums.length ? (nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2) : "—";
                    return (
                      <tr key={st.id}>
                        <td>{rosterPagination.startIdx + idx + 1}</td>
                        <td><strong>{st.name}</strong></td>
                        <td>{st.nisn || "—"}</td>
                        {vals.map((v, i) => <td key={classSubjects[i].id} style={{ textAlign: "center" }}>{scoreDisplay(v)}</td>)}
                        <td style={{ textAlign: "center", fontWeight: 700 }}>{avg}</td>
                        <td style={{ textAlign: "center" }}>{hr ? `${hr.sick}/${hr.permitted}/${hr.absent}` : "—"}</td>
                        <td><span className={`badge ${rep ? "green" : "amber"}`}>{rep ? `Terbit v${rep.revision}` : "Draf"}</span></td>
                      </tr>
                    );
                  })}
                  </tbody>
              </table>
            </div>
            <TablePaginationBar total={rosterPagination.total} page={rosterPagination.page} pageSize={rosterPagination.pageSize} onPageChange={rosterPagination.setPage} onPageSizeChange={rosterPagination.setPageSize} label="siswa" />
            </>
          ) : (
            <div className="empty">
              <div className="empty-icon"><Users size={26} strokeWidth={1.5} /></div>
              <h3>Belum ada siswa pada rombel ini</h3>
              <p>Pilih kelas lain atau lengkapi data rombongan belajar terlebih dahulu.</p>
            </div>
          )}
        </section>
      ) : (
        <section className="card">
          <div className="card-heading">
            <div>
              <h2>{mode === "receipt" ? "Daftar Penerima Rapor" : "Daftar Pelengkap Rapor Siswa"} · {selectedClass?.name || "—"}</h2>
              <p>Semester {semester} · {publishedInClass.length} dari {classStudents.length} rapor resmi terbit{mode === "receipt" ? " · cetak tanda terima per kelas dari tombol di atas" : " · pratinjau langsung tersedia"}</p>
            </div>
            <button type="button" className="text-button" onClick={onNavigateReports}>
              Lihat status progres kelas <ArrowRight size={13} />
            </button>
          </div>
          {classStudents.length ? (
            <>
            <div className="table-scroll">
              <table className="responsive-table ta-table">
                <thead>
                  <tr>
                    <th style={{ width: "44px" }}>No</th>
                    <th>Nama Siswa</th>
                    <th>NISN</th>
                    <th>Rombel</th>
                    <th>Status &amp; Kelengkapan</th>
                    <th>Cetak &amp; PDF</th>
                  </tr>
                </thead>
                <tbody>
                  {rosterPagination.paged.map((st, idx) => {
                    const latestPublished = activeReports
                      .filter(r => r.studentId === st.id && r.status === "PUBLISHED")
                      .sort((a, b) => b.revision - a.revision)[0];
                    const filledCount = classSubjects.filter(m => {
                      const g = data.grades.find(item => item.studentId === st.id && item.subjectId === m.id && item.semester === semester);
                      return g?.score != null && !!g.description.trim();
                    }).length;
                    const hasNote = Boolean(data.homeroom.find(h => h.studentId === st.id && h.semester === semester)?.note?.trim());
                    const readyToPublish = classSubjects.length > 0 && filledCount === classSubjects.length && hasNote && Boolean(st.nisn);

                    const previewUrl = latestPublished
                      ? `/cetak?${buildParams({ id: latestPublished.id, type: meta.docType })}`
                      : `/cetak?${buildParams({ student: st.id, type: meta.docType, preview: "1" })}`;
                    const pdfUrl = latestPublished
                      ? `/api/pdf?${buildParams({ id: latestPublished.id, type: meta.docType })}`
                      : `/api/pdf?${buildParams({ student: st.id, type: meta.docType, preview: "1" })}`;
                    const completePdfUrl = latestPublished
                      ? `/api/pdf?${buildParams({ id: latestPublished.id, type: "complete" })}`
                      : "";

                    return (
                      <tr key={st.id}>
                        <td data-label="No" className="ta-no-cell">{rosterPagination.startIdx + idx + 1}</td>
                        <td data-label="Nama Siswa"><strong>{st.name}</strong>{st.nis && <small className="cell-sub">NIS {st.nis}</small>}</td>
                        <td data-label="NISN">{st.nisn || "—"}</td>
                        <td data-label="Rombel">{selectedClass?.name || "—"}</td>
                        <td data-label="Status">
                          {latestPublished ? (
                            <span className="badge green">Terbit · Rapor_v{latestPublished.revision}.pdf</span>
                          ) : (
                            <div className="row-actions">
                              <span className={`badge ${filledCount === classSubjects.length && classSubjects.length > 0 ? "green" : "amber"}`}>
                                Mapel {filledCount}/{classSubjects.length}
                              </span>
                              <span className={`badge ${hasNote ? "green" : "neutral"}`}>
                                {hasNote ? "Wali siap" : "Wali kosong"}
                              </span>
                            </div>
                          )}
                        </td>
                        <td data-label="Cetak & PDF">
                          <div className="row-actions">
                            {!latestPublished && canGenerate && (
                              <button
                                type="button"
                                className={`button tiny ${readyToPublish ? "primary" : "secondary"}`}
                                disabled={busy}
                                onClick={() => void onAct({ action: "generate-report", studentId: st.id }, `Rapor ${st.name} berhasil digenerate & siap dicetak.`)}
                              >
                                <CheckCircle2 size={13} />Generate Resmi
                              </button>
                            )}
                            <button
                              type="button"
                              className={`button tiny ${latestPublished ? "primary" : "secondary"}`}
                              onClick={() => setPreviewModal({ title: `${st.name} · ${meta.title}`, previewUrl, pdfUrl, completePdfUrl })}
                            >
                              <Eye size={13} />Pratinjau
                            </button>
                            <a className="button tiny secondary" href={pdfUrl}>
                              <Download size={13} />{latestPublished ? "Unduh PDF" : "PDF Draf"}
                            </a>
                            {completePdfUrl && (
                              <a className="button tiny secondary" href={completePdfUrl} title="Unduh Sampul + Identitas + Rapor">
                                Lengkap
                              </a>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  </tbody>
              </table>
            </div>
            <TablePaginationBar total={rosterPagination.total} page={rosterPagination.page} pageSize={rosterPagination.pageSize} onPageChange={rosterPagination.setPage} onPageSizeChange={rosterPagination.setPageSize} label="siswa" />
            </>
          ) : (
            <div className="empty">
              <div className="empty-icon"><FileText size={26} strokeWidth={1.5} /></div>
              <h3>Belum ada siswa pada kelas ini</h3>
              <p>Pilih kelas di Pengaturan Hasil Cetak untuk menampilkan daftar rapor siswa.</p>
            </div>
          )}
        </section>
      )}
      </div>
      {renderInlinePreview()}
    </div>
  );
}
