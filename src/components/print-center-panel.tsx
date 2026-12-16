"use client";
import { useState } from "react";
import { ArrowDownToLine, ArrowRight, Calendar, Check, CheckCircle2, ChevronDown, ChevronUp, Download, Eye, EyeOff, FileSpreadsheet, FileText, Printer, Search, SlidersHorizontal, Users } from "lucide-react";
import type { Boot, Classroom, Student, Subject } from "@/lib/types";
import { mappedSubjects, scoreDisplay } from "@/lib/domain";
import { TablePaginationBar, useTablePagination } from "./table-pagination";

export type PrintCenterMode = "leger" | "supplement" | "report" | "receipt";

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
  onAct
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
  const [reportStatusFilter, setReportStatusFilter] = useState<"all" | "published" | "draft">("all");
  const [showPrintSettings, setShowPrintSettings] = useState(false);
  const [showSupplementSettings, setShowSupplementSettings] = useState(false);
  const canGenerate = ["admin", "wali", "kepala"].includes(data.user.role) || (data.user.role === "tutor" && activeClasses.some(c => c.waliId === data.user.id));
  const canEditReportDate = data.user.role === "admin";
  const activeSubjectIds = new Set(activeSubjects.map(s => s.id));
  const activeObjectivesCount = data.objectives.filter(o => activeSubjectIds.has(o.subjectId)).length;

  const effectiveClassId = classroomId || activeClasses[0]?.id || "";
  const selectedClass = activeClasses.find(c => c.id === effectiveClassId);
  const allClassStudents = activeStudents
    .filter(s => !effectiveClassId || s.classroomId === effectiveClassId)
    .sort((a, b) => a.name.localeCompare(b.name, "id", { sensitivity: "base" }));
  const classStudents = allClassStudents
    .filter(s => !search.trim() || `${s.name} ${s.nisn} ${s.nis}`.toLowerCase().includes(search.trim().toLowerCase()));
  const classSubjects = (selectedClass ? mappedSubjects(activeSubjects, selectedClass, data.classMappings[selectedClass.id]) : [...activeSubjects])
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || ((a.reportName || a.name).localeCompare(b.reportName || b.name, "id")));
  const publishedIdSet = new Set(activeReports.filter(r => r.status === "PUBLISHED").map(r => r.studentId));
  const reportFilteredStudents = classStudents.filter(s => {
    const isPub = publishedIdSet.has(s.id);
    if (reportStatusFilter === "published") return isPub;
    if (reportStatusFilter === "draft") return !isPub;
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
    receipt: { title: "Cetak Tanda Terima Rapor", desc: "Cetak daftar tanda terima rapor untuk serah terima dokumen rapor per rombel.", docType: "receipt" }
  };

  const meta = headingMeta[mode];
  const hasRoster = Boolean(selectedClass && classStudents.length);
  const receiptQuery = buildParams({ type: "receipt", classroom: effectiveClassId, preview: "1" });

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
    if (mode === "receipt") {
    return (
      <div className="stack">
        <section className="card">
          <div className="card-heading">
            <div>
              <h2 style={{ letterSpacing: "0.02em", textTransform: "uppercase", fontSize: "14px" }}>Cetak Tanda Terima Rapor</h2>
              <p>Pilih kelas lalu unduh atau cetak tanda terima rapor.</p>
            </div>
          </div>
          <div className="form-panel">
            <div className="supplement-class-row">
              <label style={{ flex: "1 1 280px" }}>
                Pilih Kelas
                <select value={effectiveClassId} onChange={e => { setClassroom(e.target.value); setSearch(""); }}>
                  {activeClasses.map(c => (
                    <option key={c.id} value={c.id}>{c.name} · Paket {c.program}</option>
                  ))}
                  {!activeClasses.length && <option value="">Belum ada rombel aktif</option>}
                </select>
              </label>
              <div className="button-group" style={{ alignSelf: "flex-end" }}>
                {hasRoster && (
                  <>
                    <a className="button primary" href={`/api/pdf?${buildParams({ type: "receipt", classroom: effectiveClassId })}`}>
                      <Download size={15} />Unduh PDF Tanda Terima
                    </a>
                    <a className="button secondary" target="_blank" href={`/cetak?${buildParams({ type: "receipt", classroom: effectiveClassId })}`}>
                      <Printer size={15} />Cetak / Pratinjau
                    </a>
                  </>
                )}
              </div>
            </div>
            <div className="field-note" style={{ marginTop: 10 }}>
              <strong>{selectedClass?.name || "-"}</strong> · {classStudents.length} siswa · {publishedInClass.length} rapor terbit.
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (mode === "supplement") {
      const noPhoto = classStudents.filter(s => !s.photo).length;
      if (noPhoto > 0) prePrintIssues.push(`${noPhoto} siswa belum memiliki pas foto 3×4 (akan dicetak kotak kosong)`);
    }
  }

  if (mode === "supplement") {
    return (
      <div className="stack">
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
                  <a className="button secondary" target="_blank" href={`/cetak?${buildParams({ type: "cover", classroom: effectiveClassId })}`}>
                    <Printer size={15} />Pratinjau
                  </a>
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
                            <a className="supplement-file-link" target="_blank" href={previewUrl} title="Buka pratinjau & cetak pelengkap rapor">
                              Pelengkap Rapor {st.name}
                            </a>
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
    );
  }

  if (mode === "report") {
    const paperLabel = paper === "a4" ? "A4" : paper === "f4" ? "F4" : "Letter";
    const ksLabel = !ksPos ? "TTD sesuai format rapor" : ksPos === "bawah-tengah" ? "TTD Kepala bawah tengah" : "TTD sejajar";
    const isSingleClassWali = activeClasses.length === 1 && (data.user.role === "wali" || data.user.role === "tutor");
    return (
      <div className="stack print-reports-view">
        {canEditReportDate && reportTab === "calendar" ? (
          <>
            <div className="card" style={{ padding: "10px 16px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
              <span className="muted" style={{ fontSize: 12.5 }}>
                <strong>Pengaturan Admin:</strong> Tanggal penerbitan rapor &amp; ringkasan kesiapan semester {semester}.
              </span>
              <button type="button" className="button secondary" onClick={() => setReportTab("print")}>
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
                  <table className="responsive-table ta-table">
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
            {/* Header Tunggal Ultra-Simpel */}
            <div className="print-top-bar">
              <div className="print-top-left">
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    {isSingleClassWali && selectedClass ? (
                      <strong style={{ fontSize: 15 }}>
                        {selectedClass.name} <span className="badge blue" style={{ marginLeft: 4 }}>Paket {selectedClass.program}</span>
                      </strong>
                    ) : (
                      <label className="print-class-picker">
                        <select
                          aria-label="Pilih Kelas"
                          value={effectiveClassId}
                          onChange={e => { setClassroom(e.target.value); setSearch(""); setReportStatusFilter("all"); }}
                        >
                          {activeClasses.map(c => (
                            <option key={c.id} value={c.id}>{c.name} · Paket {c.program}</option>
                          ))}
                          {!activeClasses.length && <option value="">Belum ada rombel aktif</option>}
                        </select>
                      </label>
                    )}
                    <span className={`ta-pill with-dot ${allClassStudents.length > 0 && draftInClassCount === 0 ? "green" : "amber"}`}>
                      <i />
                      {publishedInClass.length}/{allClassStudents.length} terbit
                    </span>
                  </div>
                  <small className="muted" style={{ display: "block", marginTop: 4, fontSize: 11.5 }}>
                    {paperLabel} · Margin {ml}/{mr}/{mt}/{mb} mm · {ksLabel} · Tanggal rapor {data.institution.reportDate || "—"}
                    {prePrintIssues.length > 0 ? ` · Perhatian: ${prePrintIssues.join(", ")}` : ""}
                  </small>
                </div>
              </div>

              <div className="button-group">
                {canGenerate && selectedClass && draftInClassCount > 0 && (
                  <button
                    type="button"
                    className="button primary"
                    disabled={busy}
                    onClick={() => void onAct({ action: "batch-generate-reports", classroomId: selectedClass.id }, `Rapor rombel ${selectedClass.name} berhasil diterbitkan & siap dicetak.`)}
                  >
                    <CheckCircle2 size={15} />Terbitkan ({draftInClassCount})
                  </button>
                )}
                {publishedInClass.length > 0 ? (
                  <>
                    <a
                      className={`button ${!canGenerate || draftInClassCount === 0 ? "primary" : "secondary"}`}
                      href={`/api/pdf?${buildParams({ type: "report", classroom: effectiveClassId })}`}
                    >
                      <Download size={15} />PDF Kelas ({publishedInClass.length})
                    </a>
                    <a
                      className="button secondary"
                      target="_blank"
                      href={`/cetak?${buildParams({ type: "report", classroom: effectiveClassId })}`}
                    >
                      <Printer size={15} />Cetak
                    </a>
                  </>
                ) : (
                  <a
                    className="button secondary"
                    target="_blank"
                    href={`/cetak?${buildParams({ type: "report", classroom: effectiveClassId, preview: "1" })}`}
                  >
                    <Printer size={15} />Pratinjau Kelas
                  </a>
                )}
                <button
                  type="button"
                  className={`button secondary ${showPrintSettings ? "is-open" : ""}`}
                  aria-expanded={showPrintSettings}
                  onClick={() => setShowPrintSettings(v => !v)}
                  title="Atur ukuran kertas, margin, dan posisi tanda tangan"
                >
                  <SlidersHorizontal size={14} />Kertas &amp; TTD
                  {showPrintSettings ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </button>
                {canEditReportDate && (
                  <button
                    type="button"
                    className="button secondary"
                    onClick={() => setReportTab("calendar")}
                    title="Atur tanggal rapor & kesiapan semester (khusus Admin)"
                  >
                    <Calendar size={14} />Tanggal Rapor &amp; Kesiapan Semester
                  </button>
                )}
              </div>
            </div>

            {/* Drawer Pengaturan Kertas & TTD (Lipat) */}
            {showPrintSettings && (
              <div className="print-settings-drawer">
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
                      <select value={ksPos} onChange={e => setKsPos(e.target.value as "sejajar" | "bawah-tengah")}>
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

            {/* Toolbar Filter & Pencarian dalam Kartu yang Sama */}
            <div className="users-toolbar">
              <div className="users-toolbar-left">
                <div className="users-filter-chips" role="group" aria-label="Filter status rapor">
                  <button
                    type="button"
                    className={`users-chip ${reportStatusFilter === "all" ? "active" : ""}`}
                    onClick={() => setReportStatusFilter("all")}
                  >
                    Semua ({allClassStudents.length})
                  </button>
                  <button
                    type="button"
                    className={`users-chip ${reportStatusFilter === "published" ? "active" : ""}`}
                    onClick={() => setReportStatusFilter("published")}
                  >
                    Terbit ({publishedInClass.length})
                  </button>
                  <button
                    type="button"
                    className={`users-chip ${draftInClassCount > 0 ? "amber" : ""} ${reportStatusFilter === "draft" ? "active" : ""}`}
                    onClick={() => setReportStatusFilter("draft")}
                  >
                    Belum ({draftInClassCount})
                  </button>
                </div>
              </div>
              <div className="users-toolbar-right">
                <div className="search-field users-search">
                  <Search size={15} />
                  <input
                    aria-label="Cari siswa rapor"
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    placeholder="Cari nama atau NISN…"
                  />
                </div>
                <button type="button" className="text-button" onClick={onNavigateReports}>
                  Progres <ArrowRight size={13} />
                </button>
              </div>
            </div>

            {/* Tabel Siswa Minimalis 4 Kolom */}
            {reportFilteredStudents.length ? (
              <>
                <div className="table-scroll">
                  <table className="responsive-table ta-table">
                    <thead>
                      <tr>
                        <th style={{ width: 46 }}>No</th>
                        <th>Siswa</th>
                        <th style={{ width: 210 }}>Status</th>
                        <th style={{ textAlign: "right" }}>Aksi</th>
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
                          ? `/cetak?${buildParams({ id: latestPublished.id, type: "report" })}`
                          : `/cetak?${buildParams({ student: st.id, type: "report", preview: "1" })}`;
                        const pdfUrl = latestPublished
                          ? `/api/pdf?${buildParams({ id: latestPublished.id, type: "report" })}`
                          : `/api/pdf?${buildParams({ student: st.id, type: "report", preview: "1" })}`;
                        const completePdfUrl = latestPublished
                          ? `/api/pdf?${buildParams({ id: latestPublished.id, type: "complete" })}`
                          : "";

                        return (
                          <tr key={st.id}>
                            <td data-label="No" className="ta-no-cell">{rosterPagination.startIdx + idx + 1}</td>
                            <td data-label="Siswa">
                              <strong className="ta-user-name">{st.name}</strong>
                              <small className="cell-sub">NISN {st.nisn || "—"}{st.nis ? ` · NIS ${st.nis}` : ""}</small>
                            </td>
                            <td data-label="Status">
                              {latestPublished ? (
                                <span className="ta-pill with-dot green"><i />Terbit v{latestPublished.revision}</span>
                              ) : readyToPublish ? (
                                <span className="ta-pill with-dot blue"><i />Siap terbit</span>
                              ) : (
                                <span className="ta-pill with-dot amber">
                                  <i />
                                  {[
                                    filledCount < classSubjects.length ? `Mapel ${filledCount}/${classSubjects.length}` : "",
                                    !hasNote ? "Catatan kosong" : "",
                                    !st.nisn ? "NISN kosong" : ""
                                  ].filter(Boolean).join(" · ") || "Belum lengkap"}
                                </span>
                              )}
                            </td>
                            <td data-label="Aksi" className="ta-actions-cell">
                              <div className="row-actions" style={{ justifyContent: "flex-end" }}>
                                {latestPublished ? (
                                  <>
                                    <a className="button tiny primary" href={pdfUrl}>
                                      <Download size={13} />PDF
                                    </a>
                                    <a className="button tiny secondary" target="_blank" href={previewUrl}>
                                      <Printer size={13} />Cetak
                                    </a>
                                    {completePdfUrl && (
                                      <a className="button tiny secondary" href={completePdfUrl} title="Unduh Sampul + Identitas + Nilai Rapor">
                                        Lengkap
                                      </a>
                                    )}
                                  </>
                                ) : (
                                  <>
                                    {canGenerate && (
                                      <button
                                        type="button"
                                        className={`button tiny ${readyToPublish ? "primary" : "secondary"}`}
                                        disabled={busy}
                                        onClick={() => void onAct({ action: "generate-report", studentId: st.id }, `Rapor ${st.name} berhasil diterbitkan & siap dicetak.`)}
                                      >
                                        <CheckCircle2 size={13} />Terbitkan
                                      </button>
                                    )}
                                    <a className="button tiny secondary" target="_blank" href={previewUrl}>
                                      <Printer size={13} />Pratinjau
                                    </a>
                                  </>
                                )}
                              </div>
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
      </div>
    );
  }

  return (
    <div className="stack">
      <section className="card">
        <div className="card-heading">
          <div>
            <h2>Pengaturan Hasil Cetak · {meta.title}</h2>
            <p>{meta.desc}</p>
          </div>
          <div className="button-group">
            {mode === "leger" ? (
              <>
                <a className="button secondary" href={`/api/export?type=leger&classroom=${encodeURIComponent(effectiveClassId)}`}>
                  <FileSpreadsheet size={15} />Unduh Excel
                </a>
                <a className="button secondary" target="_blank" href={`/cetak?${buildParams({ type: "leger", classroom: effectiveClassId })}`}>
                  <Printer size={15} />Pratinjau / Cetak
                </a>
                <a className="button primary" href={`/api/pdf?${buildParams({ type: "leger", classroom: effectiveClassId })}`}>
                  <Download size={15} />Unduh PDF
                </a>
              </>
            ) : (
              <>
                {mode !== "receipt" && canGenerate && selectedClass && publishedInClass.length < classStudents.length && (
                  <button
                    type="button"
                    className="button primary"
                    disabled={busy}
                    onClick={() => void onAct({ action: "batch-generate-reports", classroomId: selectedClass.id }, `Rapor rombel ${selectedClass.name} berhasil digenerate & siap dicetak.`)}
                  >
                    <CheckCircle2 size={15} />Generate Rombel
                  </button>
                )}
                <a
                  className="button secondary"
                  target="_blank"
                  href={`/cetak?${buildParams({ type: meta.docType, classroom: effectiveClassId, ...(!publishedInClass.length ? { preview: "1" } : {}) })}`}
                >
                  <Printer size={15} />{mode === "receipt" ? "Cetak Tanda Terima" : "Cetak Massal Kelas"}
                </a>
                <a
                  className="button primary"
                  href={`/api/pdf?${buildParams({ type: meta.docType, classroom: effectiveClassId })}`}
                >
                  <Download size={15} />PDF Kelas ({publishedInClass.length})
                </a>
              </>
            )}
          </div>
        </div>

        <div className="form-panel">
          <div className="supplement-class-row">
            <label style={{ flex: "1 1 280px" }}>
              Pilih Kelas
              <select value={effectiveClassId} onChange={e => setClassroom(e.target.value)}>
                {activeClasses.map(c => (
                  <option key={c.id} value={c.id}>{c.name} · Paket {c.program}</option>
                ))}
                {!activeClasses.length && <option value="">Belum ada rombel aktif</option>}
              </select>
            </label>
            <div className="button-group" style={{ alignSelf: "flex-end" }}>
              <button type="button" className="button secondary" onClick={() => setShowPrintSettings(v => !v)}>
                {showPrintSettings ? "Sembunyikan Pengaturan" : "Pengaturan Cetak"}
              </button>
            </div>
          </div>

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
                            <a className={`button tiny ${latestPublished ? "primary" : "secondary"}`} target="_blank" href={previewUrl}>
                              <Printer size={13} />{latestPublished ? "Cetak" : "Pratinjau"}
                            </a>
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
  );
}
