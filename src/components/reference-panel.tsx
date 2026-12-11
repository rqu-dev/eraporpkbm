"use client";
import { useEffect, useState } from "react";
import { BookMarked, BookOpen, CalendarRange, Check, Database, ExternalLink, GraduationCap, Layers, Plus, RefreshCw, Search, Sparkles, Trash2 } from "lucide-react";
import type { MapelReferensi } from "@/lib/referensi";
import type { Boot, Classroom, Student, Subject } from "@/lib/types";
import { AlpineModal, confirmAction } from "./alpine-dialog";
import { TablePaginationBar } from "./table-pagination";

type RefTab = "subjects" | "curriculum" | "calendar";
type RefSource = "local" | "lessons" | "dapodik";

export function ReferencePanel({
  data,
  semester,
  activeClasses,
  activeStudents,
  activeSubjects,
  busy,
  onAct,
  useSubject,
  onNavigateSubjects,
  onToast
}: {
  data: Boot;
  semester: string;
  activeClasses: Classroom[];
  activeStudents: Student[];
  activeSubjects: Subject[];
  busy: boolean;
  onAct: (payload: Record<string, unknown>, message?: string) => Promise<boolean>;
  useSubject: (row: MapelReferensi, dapodik: boolean) => void;
  onNavigateSubjects: () => void;
  onToast: (message: string, error?: boolean) => void;
}) {
  const [tab, setTab] = useState<RefTab>("subjects");
  const [source, setSource] = useState<RefSource>("local");
  const [programFilter, setProgramFilter] = useState<string>("");
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState<{ total: number; rows: MapelReferensi[] } | null>(null);
  const [error, setError] = useState("");
  const [addVersionOpen, setAddVersionOpen] = useState(false);

  const lessonsCount = data.dapodikLessons?.length || 0;
  const activeSubjectIds = new Set(activeSubjects.map(s => s.id));
  const activeObjectivesCount = data.objectives.filter(o => activeSubjectIds.has(o.subjectId)).length;

  useEffect(() => {
    if (tab !== "subjects") return;
    const controller = new AbortController();
    setResult(null);
    setError("");
    async function load() {
      const searchStr = [programFilter ? ` ${programFilter}` : "", query].join("").trim();
      const params = new URLSearchParams({ source, q: searchStr, offset: String(offset) });
      const response = await fetch(`/api/referensi?${params}`, { signal: controller.signal });
      if (!response.ok) throw new Error("Referensi gagal dimuat.");
      const page = await response.json();
      if (!controller.signal.aborted) setResult(page);
    }
    load().catch(e => {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Referensi gagal dimuat.");
    });
    return () => controller.abort();
  }, [tab, query, programFilter, source, offset, reloadKey]);

  const isRegistered = (row: MapelReferensi) =>
    activeSubjects.some(
      s =>
        (s.dapodikId && s.dapodikId === row.code && (source !== "lessons" || s.program === row.program)) ||
        (s.name.toLowerCase() === row.name.toLowerCase() && (source === "dapodik" || s.program === row.program))
    );

  async function loadPresetCurriculum2025() {
    const presets = [
      {
        program: "A",
        title: "Permendikdasmen 13/2025 · Paket A",
        edition: "2025 (Tabel 27)",
        source: "https://peraturan.go.id/files/Permendikdasmen-no-13-tahun-2025.pdf",
        content: "Struktur kurikulum pendidikan kesetaraan Paket A (Fase A–C): Kelompok Umum, Pemberdayaan, dan Keterampilan dengan pendekatan Pembelajaran Mendalam."
      },
      {
        program: "B",
        title: "Permendikdasmen 13/2025 · Paket B",
        edition: "2025 (Tabel 28)",
        source: "https://peraturan.go.id/files/Permendikdasmen-no-13-tahun-2025.pdf",
        content: "Struktur kurikulum pendidikan kesetaraan Paket B (Fase D): Kelompok Umum, Pemberdayaan, dan Keterampilan dengan pendekatan Pembelajaran Mendalam."
      },
      {
        program: "C",
        title: "Permendikdasmen 13/2025 · Paket C",
        edition: "2025 (Tabel 29)",
        source: "https://peraturan.go.id/files/Permendikdasmen-no-13-tahun-2025.pdf",
        content: "Struktur kurikulum pendidikan kesetaraan Paket C (Fase E–F): Kelompok Umum, Pilihan, Pemberdayaan, dan Keterampilan dengan pendekatan Pembelajaran Mendalam."
      }
    ];
    let added = 0;
    for (const p of presets) {
      if (data.curriculumVersions.some(v => v.program === p.program && v.title === p.title && v.edition === p.edition)) continue;
      if (await onAct({ action: "curriculum-version", ...p }, "Acuan kurikulum 2025 ditambahkan.")) added++;
    }
    if (!added) onToast("Acuan Permendikdasmen 13/2025 (Paket A, B, dan C) sudah tersimpan.");
  }

  const visibleRows = (result?.rows || []).filter(r => !programFilter || source === "dapodik" || r.program === programFilter);

  return (
    <div className="stack">
      <section className="metrics" style={{ marginBottom: 0 }}>
        <article className="metric card">
          <div className="metric-top"><span>Mapel Terdaftar</span><span className="metric-icon blue"><BookOpen size={19} /></span></div>
          <strong>{activeSubjects.length}</strong>
          <small>Aktif pada semester {semester}</small>
        </article>
        <article className="metric card">
          <div className="metric-top"><span>Pembelajaran Dapodik</span><span className="metric-icon green"><Database size={19} /></span></div>
          <strong>{lessonsCount}</strong>
          <small>{lessonsCount > 0 ? "Relasi pembelajaran siap disinkron" : "Tarik dari menu Dapodik"}</small>
        </article>
        <article className="metric card">
          <div className="metric-top"><span>Acuan Kurikulum</span><span className="metric-icon purple"><BookMarked size={19} /></span></div>
          <strong>{data.curriculumVersions.length}</strong>
          <small>Versi regulasi &amp; CP tersimpan</small>
        </article>
        <article className="metric card">
          <div className="metric-top"><span>Tanggal Rapor</span><span className="metric-icon amber"><CalendarRange size={19} /></span></div>
          <strong style={{ fontSize: "19px" }}>{data.institution.reportDate || "—"}</strong>
          <small>Tanggal cetak semester {semester}</small>
        </article>
      </section>

      <section className="card">
        <div className="subtab-bar" style={{ borderTop: 0 }}>
          <button type="button" className={`subtab-btn ${tab === "subjects" ? "active" : ""}`} onClick={() => setTab("subjects")}>
            1. Kamus &amp; Referensi Mata Pelajaran
          </button>
          <button type="button" className={`subtab-btn ${tab === "curriculum" ? "active" : ""}`} onClick={() => setTab("curriculum")}>
            2. Acuan Kurikulum &amp; Regulasi ({data.curriculumVersions.length})
          </button>
          <button type="button" className={`subtab-btn ${tab === "calendar" ? "active" : ""}`} onClick={() => setTab("calendar")}>
            3. Tanggal Rapor &amp; Kesiapan Semester
          </button>
        </div>

        {tab === "subjects" && (
          <>
            <div className="card-heading">
              <div>
                <h2>Kamus &amp; Referensi Mata Pelajaran</h2>
                <p>
                  Pilih dari standar Kesetaraan{" "}
                  <a
                    href="https://peraturan.go.id/files/Permendikdasmen-no-13-tahun-2025.pdf"
                    target="_blank"
                    rel="noreferrer"
                    style={{ color: "var(--primary)", textDecoration: "underline" }}
                  >
                    Permendikdasmen 13/2025 <ExternalLink size={11} style={{ verticalAlign: "baseline" }} />
                  </a>
                  , pembelajaran hasil sinkron Dapodik, atau kamus nasional Dapodik.
                </p>
              </div>
              <div className="button-group">
                {(lessonsCount > 0 || data.connection.hasToken) && (
                  <button
                    type="button"
                    className="button secondary"
                    disabled={busy}
                    onClick={() => void onAct({ action: "dapodik", operation: "sync-subjects" }, "Mata pelajaran disinkronkan otomatis dari pembelajaran Dapodik.")}
                  >
                    <RefreshCw size={14} className={busy ? "spin" : ""} />Sinkronkan Mapel Dapodik
                  </button>
                )}
                {source === "dapodik" && (
                  <button
                    type="button"
                    className="button primary"
                    disabled={busy}
                    onClick={async () => {
                      if (await onAct({ action: "dapodik", operation: "dictionary" }, "Kamus nasional Dapodik berhasil diperbarui.")) {
                        setOffset(0);
                        setReloadKey(k => k + 1);
                      }
                    }}
                  >
                    <Database size={14} />Perbarui Kamus Dapodik
                  </button>
                )}
                <button type="button" className="button secondary" onClick={onNavigateSubjects}>
                  <Layers size={14} />Kelola Mapel Aktif ({activeSubjects.length})
                </button>
              </div>
            </div>

            <div className="grade-context-bar" style={{ marginTop: 0 }}>
              <div className="button-group">
                <button
                  type="button"
                  className={`button tiny ${source === "local" ? "primary" : "secondary"}`}
                  onClick={() => { setSource("local"); setOffset(0); }}
                >
                  Standar Kesetaraan 2025 (Paket A/B/C)
                </button>
                <button
                  type="button"
                  className={`button tiny ${source === "lessons" ? "primary" : "secondary"}`}
                  onClick={() => { setSource("lessons"); setOffset(0); }}
                >
                  Pembelajaran Dapodik PKBM ({lessonsCount})
                </button>
                <button
                  type="button"
                  className={`button tiny ${source === "dapodik" ? "primary" : "secondary"}`}
                  onClick={() => { setSource("dapodik"); setOffset(0); }}
                >
                  Kamus Nasional getMataPelajaran
                </button>
              </div>
            </div>

            <div className="filters">
              <div className="search-field">
                <Search size={16} />
                <input
                  aria-label="Cari referensi mata pelajaran"
                  value={query}
                  placeholder="Cari nama mata pelajaran atau kode…"
                  onChange={e => { setQuery(e.target.value); setOffset(0); }}
                />
              </div>
              {source !== "dapodik" && (
                <div className="filter-right">
                  <select
                    aria-label="Filter paket"
                    value={programFilter}
                    onChange={e => { setProgramFilter(e.target.value); setOffset(0); }}
                  >
                    <option value="">Semua Paket (A, B, C)</option>
                    <option value="A">Paket A (Setara SD)</option>
                    <option value="B">Paket B (Setara SMP)</option>
                    <option value="C">Paket C (Setara SMA)</option>
                  </select>
                </div>
              )}
            </div>

            {error ? (
              <p role="alert" className="padded">{error}</p>
            ) : !result ? (
              <p className="muted padded">Memuat kamus referensi…</p>
            ) : !visibleRows.length ? (
              <div className="empty">
                <div className="empty-icon"><BookMarked size={24} strokeWidth={1.5} /></div>
                <h3>Tidak ada referensi yang cocok</h3>
                <p>
                  {source === "dapodik"
                    ? "Klik Perbarui Kamus Dapodik untuk menarik kamus nasional dari Web Service Dapodik."
                    : source === "lessons"
                      ? "Tarik dan terapkan data Dapodik terlebih dahulu untuk melihat daftar pembelajaran rombel."
                      : "Ubah kata kunci pencarian atau filter paket pendidikan."}
                </p>
              </div>
            ) : (
              <>
                <div className="table-scroll">
                  <table className="responsive-table user-clean-table">
                    <thead>
                      <tr>
                        <th style={{ width: 58 }}>NO</th>
                        <th style={{ width: 140 }}>KODE</th>
                        <th>MATA PELAJARAN</th>
                        <th>{source === "dapodik" ? "KELOMPOK / JURUSAN" : "JENJANG PAKET"}</th>
                        <th>STATUS</th>
                        <th style={{ width: 150 }}>AKSI</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleRows.map((row, i) => {
                        const used = isRegistered(row);
                        return (
                          <tr key={`${row.code}-${row.program}-${i}`}>
                            <td data-label="No" className="muted" style={{ fontWeight: 600 }}>{offset + i + 1}</td>
                            <td data-label="Kode"><code>{row.code}</code></td>
                            <td data-label="Mata Pelajaran"><strong>{row.name}</strong></td>
                            <td data-label={source === "dapodik" ? "Jurusan" : "Paket"}>
                              {source === "dapodik" ? (
                                <span className="muted">{row.program || "Umum"}</span>
                              ) : (
                                <span className="badge blue">Paket {row.program}</span>
                              )}
                            </td>
                            <td data-label="Status">
                              <span className={`badge ${used ? "green" : "neutral"}`}>
                                {used ? "Sudah Terdaftar" : "Tersedia"}
                              </span>
                            </td>
                            <td data-label="Aksi">
                              <button
                                type="button"
                                className={`button tiny ${used ? "secondary" : "primary"}`}
                                onClick={() => useSubject(row, source !== "local")}
                              >
                                <Plus size={13} />{used ? "Tambah Lagi" : "Gunakan Mapel"}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <TablePaginationBar
                  total={result.total}
                  page={Math.floor(offset / 30) + 1}
                  pageSize={30}
                  onPageChange={p => setOffset((p - 1) * 30)}
                  label="referensi"
                />
              </>
            )}
          </>
        )}

        {tab === "curriculum" && (
          <>
            <div className="card-heading">
              <div>
                <h2>Acuan Kurikulum &amp; Versi Regulasi Capaian Pembelajaran</h2>
                <p>Setiap edisi regulasi disimpan berversi dan dapat ditautkan langsung pada penyusunan Tujuan Pembelajaran (TP).</p>
              </div>
              <div className="button-group">
                <button type="button" className="button secondary" disabled={busy} onClick={() => void loadPresetCurriculum2025()}>
                  <Sparkles size={14} />Muat Acuan Permendikdasmen 13/2025
                </button>
                <button type="button" className="button primary" disabled={busy} onClick={() => setAddVersionOpen(true)}>
                  <Plus size={15} />Tambah Versi Regulasi
                </button>
              </div>
            </div>

            {data.curriculumVersions.length > 0 ? (
              <div className="compact-class-grid" style={{ paddingTop: 4 }}>
                {data.curriculumVersions.map(v => {
                  const linkedTpCount = data.objectives.filter(o => o.curriculumVersionId === v.id).length;
                  return (
                    <article className="class-tile" key={v.id}>
                      <div className="class-tile-head">
                        <span className={`package-dot package-${v.program}`}>{v.program}</span>
                        <div className="class-tile-title">
                          <strong>{v.title}</strong>
                          <small>Paket {v.program} · Edisi {v.edition}</small>
                        </div>
                        <button
                          type="button"
                          className="icon-button danger-icon"
                          title="Hapus versi kurikulum"
                          aria-label={`Hapus ${v.title}`}
                          disabled={busy}
                          onClick={async () => {
                            if (
                              await confirmAction({
                                title: `Hapus Referensi ${v.title}?`,
                                description: "Versi referensi kurikulum yang belum ditautkan ke Tujuan Pembelajaran akan dihapus.",
                                detail: `Paket ${v.program} · ${v.edition}`,
                                variant: "danger",
                                icon: "delete",
                                confirmText: "Hapus Referensi"
                              })
                            ) {
                              await onAct({ action: "delete", kind: "curriculumVersions", id: v.id }, "Versi referensi kurikulum dihapus.");
                            }
                          }}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                      <p style={{ fontSize: 12, color: "var(--muted)", lineHeight: 1.55 }}>{v.content}</p>
                      <div className="class-tile-wali" style={{ marginTop: "auto", paddingTop: 6, borderTop: "1px dashed var(--border)" }}>
                        <span style={{ fontSize: 11 }}>Sumber: {v.source}</span>
                        <span className={`badge ${linkedTpCount > 0 ? "green" : "neutral"}`}>{linkedTpCount} TP tertaut</span>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="empty">
                <div className="empty-icon"><BookMarked size={26} strokeWidth={1.5} /></div>
                <h3>Belum ada versi referensi kurikulum</h3>
                <p>Klik tombol Muat Acuan Permendikdasmen 13/2025 untuk menambahkan standar Paket A, B, dan C secara otomatis.</p>
                <button type="button" className="button primary" disabled={busy} onClick={() => void loadPresetCurriculum2025()}>
                  <Sparkles size={15} />Muat Acuan 2025 Sekarang
                </button>
              </div>
            )}
          </>
        )}

        {tab === "calendar" && (
          <div className="form-panel stack" style={{ paddingTop: 18 }}>
            <div className="settings-columns">
              <form
                className="card"
                style={{ boxShadow: "none" }}
                onSubmit={e => {
                  e.preventDefault();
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
                      required
                    />
                    <small>Setiap pergantian semester menyimpan tanggal rapor tersendiri dan tidak mengubah snapshot rapor lama.</small>
                  </label>
                  <button className="button primary align-start" disabled={busy}>
                    <Check size={16} />Simpan Tanggal Rapor
                  </button>
                </div>
              </form>

              <section className="card" style={{ boxShadow: "none" }}>
                <div className="card-heading">
                  <div>
                    <h2>Kesiapan Struktur Akademik · {semester}</h2>
                    <p>Ringkasan referensi per jenjang paket pada semester aktif ({activeObjectivesCount} total TP).</p>
                  </div>
                </div>
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr><th>Paket</th><th>Rombel</th><th>Warga</th><th>Mapel</th><th>Acuan CP</th></tr>
                    </thead>
                    <tbody>
                      {(["A", "B", "C"] as const).map(pkg => {
                        const cls = activeClasses.filter(c => c.program === pkg);
                        const clsIds = new Set(cls.map(c => c.id));
                        const stds = activeStudents.filter(s => clsIds.has(s.classroomId));
                        const subjs = activeSubjects.filter(s => s.program === pkg);
                        const refs = data.curriculumVersions.filter(v => v.program === pkg);
                        return (
                          <tr key={pkg}>
                            <td><span className="badge blue">Paket {pkg}</span></td>
                            <td><strong>{cls.length}</strong></td>
                            <td>{stds.length}</td>
                            <td>{subjs.length}</td>
                            <td>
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
          </div>
        )}
      </section>

      <AlpineModal
        open={addVersionOpen}
        onClose={() => { if (!busy) setAddVersionOpen(false); }}
        eyebrow="DATA REFERENSI · E-RAPOR"
        title="Tambah Versi Referensi Kurikulum"
        subtitle="Simpan dokumen acuan regulasi atau SK Capaian Pembelajaran (CP) per paket pendidikan."
        tone="primary"
        icon="add"
        busy={busy}
      >
        <form
          onSubmit={async e => {
            e.preventDefault();
            const form = e.currentTarget;
            if (await onAct({ action: "curriculum-version", ...Object.fromEntries(new FormData(form)) }, "Versi referensi kurikulum disimpan.")) {
              form.reset();
              setAddVersionOpen(false);
            }
          }}
        >
          <div className="modal-body">
            <div className="form-grid">
              <label>
                Jenjang Paket <span className="required">*</span>
                <select name="program">
                  <option value="A">Paket A (Setara SD)</option>
                  <option value="B">Paket B (Setara SMP)</option>
                  <option value="C">Paket C (Setara SMA)</option>
                </select>
              </label>
              <label>
                Edisi / Tahun Berlaku <span className="required">*</span>
                <input name="edition" placeholder="Contoh: Edisi 2025" required />
              </label>
              <label className="full-width">
                Judul Referensi / Regulasi <span className="required">*</span>
                <input name="title" placeholder="Contoh: Keputusan Kepala BSKAP Capaian Pembelajaran" required />
              </label>
              <label className="full-width">
                Nomor SK / Tautan Sumber <span className="required">*</span>
                <input name="source" placeholder="Nomor keputusan atau URL dokumen resmi" required />
              </label>
              <label className="full-width">
                Ringkasan Ruang Lingkup &amp; Fase <span className="required">*</span>
                <textarea name="content" rows={3} placeholder="Tuliskan cakupan fase, struktur kelompok mapel, atau ketentuan yang berlaku…" required />
              </label>
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="button secondary" disabled={busy} onClick={() => setAddVersionOpen(false)}>
              Batal
            </button>
            <button className="button primary" disabled={busy}>
              <Check size={16} />Simpan Versi Referensi
            </button>
          </div>
        </form>
      </AlpineModal>
    </div>
  );
}
