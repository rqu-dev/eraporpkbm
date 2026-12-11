"use client";
import { useState } from "react";
import { ArrowDownToLine, ArrowRight, Check, CheckCircle2, Download, Eye, EyeOff, FileSpreadsheet, FileText, Printer, Search, Users } from "lucide-react";
import type { Boot, Classroom, Student, Subject } from "@/lib/types";
import { scoreDisplay } from "@/lib/domain";
import { TablePaginationBar, useTablePagination } from "./table-pagination";

export type PrintCenterMode = "leger" | "supplement" | "report";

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
  const [paper, setPaper] = useState<"a4" | "f4" | "letter">("a4");
  const [ml, setMl] = useState(20);
  const [mr, setMr] = useState(20);
  const [mt, setMt] = useState(20);
  const [mb, setMb] = useState(10);
  const [pageStart, setPageStart] = useState(1);
  const [part, setPart] = useState("all");
  const [footer, setFooter] = useState(true);
  const [sigMode, setSigMode] = useState<"none" | "image">("none");
  const [ksPos, setKsPos] = useState<"sejajar" | "bawah-tengah">("sejajar");
  const [waliNameMode, setWaliNameMode] = useState<"show" | "blank">("show");
  const [nipMode, setNipMode] = useState<"hide" | "show">("hide");
  const [search, setSearch] = useState("");
  const canGenerate = ["admin", "wali", "kepala"].includes(data.user.role) || (data.user.role === "tutor" && activeClasses.some(c => c.waliId === data.user.id));

  const effectiveClassId = classroomId || activeClasses[0]?.id || "";
  const selectedClass = activeClasses.find(c => c.id === effectiveClassId);
  const classStudents = activeStudents
    .filter(s => !effectiveClassId || s.classroomId === effectiveClassId)
    .filter(s => !search.trim() || `${s.name} ${s.nisn} ${s.nis}`.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name, "id", { sensitivity: "base" }));
  const classSubjects = (selectedClass ? activeSubjects.filter(s => s.program === selectedClass.program) : activeSubjects)
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || ((a.reportName || a.name).localeCompare(b.reportName || b.name, "id")));
  const rosterPagination = useTablePagination(classStudents, 25);

  const visibilityMap = data.supplementVisibility || {};
  const isVisibleToStudent = (studentId: string) => visibilityMap[studentId] !== false;
  const visibleCount = classStudents.filter(s => isVisibleToStudent(s.id)).length;

  function buildParams(extra: Record<string, string>) {
    const p = new URLSearchParams({
      paper,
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
      ...extra
    });
    return p.toString();
  }

  const publishedInClass = classStudents.filter(s =>
    activeReports.some(r => r.studentId === s.id && r.status === "PUBLISHED")
  );

  const headingMeta: Record<PrintCenterMode, { title: string; desc: string; docType: string }> = {
    leger: {
      title: "Leger Nilai Rapor",
      desc: "Pratinjau matriks leger per kelas, cetak PDF, atau unduh Excel sesuai pengaturan kertas dan tanda tangan.",
      docType: "leger"
    },
    supplement: {
      title: "Cetak Pelengkap Nilai Rapor Siswa",
      desc: "Atur kertas, margin, tanda tangan, dan kelola dokumen pelengkap rapor 5 halaman per peserta didik atau per kelas.",
      docType: "cover"
    },
    report: {
      title: "Cetak Nilai Rapor Siswa",
      desc: "Atur ukuran kertas, margin, halaman pertama, dan tanda tangan lalu pratinjau, generate, atau cetak PDF rapor langsung.",
      docType: "report"
    }
  };

  const meta = headingMeta[mode];
  const hasRoster = Boolean(selectedClass && classStudents.length);
  const receiptQuery = buildParams({ type: "receipt", classroom: effectiveClassId, preview: "1" });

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
            {hasRoster && (
              <div className="button-group">
                <a className="button tiny secondary" target="_blank" href={`/cetak?${receiptQuery}`}>
                  <Printer size={13} />Tanda Terima
                </a>
                {classStudents.length <= 100 && (
                  <a className="button tiny secondary" href={`/api/pdf?${receiptQuery}`}>
                    <Download size={13} />PDF Tanda Terima
                  </a>
                )}
              </div>
            )}
          </div>

          <div className="form-panel">
            <div className="supplement-settings-row">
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
            </div>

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
              <label style={{ flex: "0 1 220px" }}>
                Lembar Pelengkap:
                <select value={part} onChange={e => setPart(e.target.value)}>
                  <option value="all">Semua (5 halaman)</option>
                  <option value="front">1 · Sampul</option>
                  <option value="institution">2 · Identitas PKBM</option>
                  <option value="student">3 · Identitas Peserta Didik</option>
                  <option value="out">4 · Pindah Keluar</option>
                  <option value="in">5 · Pindah Masuk</option>
                </select>
              </label>
              <label style={{ flex: "0 1 170px" }}>
                Tampil NIP:
                <select value={nipMode} onChange={e => setNipMode(e.target.value as "hide" | "show")}>
                  <option value="hide">Tanpa NIP</option>
                  <option value="show">Tampilkan NIP</option>
                </select>
              </label>
              <label style={{ flex: "0 1 180px" }}>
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
          </div>
        </section>

        <section className="card">
          <div className="supplement-toolbar">
            <div className="search-field" style={{ maxWidth: 280 }}>
              <Search size={15} />
              <input
                aria-label="Cari siswa"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Cari nama siswa, NISN, atau NIS…"
              />
            </div>
            <div className="button-group">
              {hasRoster && (
                <>
                  {classStudents.length <= 100 ? (
                    <a className="button primary" href={`/api/pdf?${buildParams({ type: "cover", classroom: effectiveClassId })}`}>
                      <FileText size={15} />Generate Pelengkap Rapor Kelas ini
                    </a>
                  ) : (
                    <span className="badge amber">PDF kelas maks 100 siswa</span>
                  )}
                  <a className="button secondary" target="_blank" href={`/cetak?${buildParams({ type: "cover", classroom: effectiveClassId })}`}>
                    <Printer size={15} />Cetak Langsung Pelengkap Rapor
                  </a>
                  {canGenerate && selectedClass && (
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
                </>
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
                      <th>NISN</th>
                      <th>NIS</th>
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
                          <td data-label="NISN">{st.nisn || "—"}</td>
                          <td data-label="NIS">{st.nis || "—"}</td>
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
                  <FileSpreadsheet size={15} />Leger Excel Matriks
                </a>
                <a className="button secondary" href={`/api/export?type=leger-detail&classroom=${encodeURIComponent(effectiveClassId)}`}>
                  <ArrowDownToLine size={15} />Excel Detail
                </a>
                <a className="button secondary" href={`/api/export?type=attendance&classroom=${encodeURIComponent(effectiveClassId)}`}>
                  <ArrowDownToLine size={15} />Rekap Kehadiran &amp; Ekstrakurikuler
                </a>
                <a className="button secondary" target="_blank" href={`/cetak?${buildParams({ type: "leger", classroom: effectiveClassId })}`}>
                  <Printer size={15} />Pratinjau / Cetak
                </a>
                <a className="button primary" href={`/api/pdf?${buildParams({ type: "leger", classroom: effectiveClassId })}`}>
                  <Download size={15} />Unduh PDF Leger
                </a>
              </>
            ) : (
              <>
                {canGenerate && selectedClass && publishedInClass.length < classStudents.length && (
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
                  <Printer size={15} />Cetak Massal Kelas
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
          <div className="print-settings-grid">
            <label>Footer PDF
              <select value={footer ? "1" : "0"} onChange={e => setFooter(e.target.value === "1")}>
                <option value="1">Nomor halaman dan jumlah halaman</option><option value="0">Tanpa footer (untuk penjilidan)</option>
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
              <select value={ksPos} onChange={e => setKsPos(e.target.value as "sejajar" | "bawah-tengah")}>
                <option value="sejajar">Sejajar Wali Kelas</option>
                <option value="bawah-tengah">Di Bawah Tengah (Resmi 2 Baris)</option>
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
              Pilih Kelas
              <select value={effectiveClassId} onChange={e => setClassroom(e.target.value)}>
                {activeClasses.map(c => (
                  <option key={c.id} value={c.id}>{c.name} · Paket {c.program}</option>
                ))}
                {!activeClasses.length && <option value="">Belum ada rombel aktif</option>}
              </select>
            </label>
          </div>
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
                    <th>NISN</th>
                    {classSubjects.map(s => (
                      <th key={s.id} style={{ textAlign: "center" }} title={s.reportName || s.name}>{s.code || s.name.slice(0, 8)}</th>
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
              <h2>Daftar Nilai Rapor Siswa · {selectedClass?.name || "—"}</h2>
              <p>Semester {semester} · {publishedInClass.length} dari {classStudents.length} rapor resmi terbit · pratinjau langsung tersedia</p>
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
