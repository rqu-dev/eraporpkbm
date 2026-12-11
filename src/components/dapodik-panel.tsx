"use client";
import { useState } from "react";
import { BookMarked, BookOpen, Check, CheckCheck, Database, Download, GraduationCap, Pencil, RefreshCw, ShieldCheck, Trash2, TriangleAlert, Users, X } from "lucide-react";
import type { Boot } from "@/lib/types";
import { confirmAction } from "./alpine-dialog";
import { TablePaginationBar, useTablePagination } from "./table-pagination";

export function DapodikPanel({
  data,
  semester,
  busy,
  className,
  formatDate,
  onAct
}: {
  data: Boot;
  semester: string;
  busy: boolean;
  className: (id: string) => string;
  formatDate: (v: string) => string;
  onAct: (payload: Record<string, unknown>, message?: string) => Promise<boolean>;
}) {
  const hasConnection = Boolean(data.connection.url);
  const [editing, setEditing] = useState(!hasConnection);
  const [pullMode, setPullMode] = useState<"semester" | "all">(data.connection.mode === "all" ? "all" : "semester");
  const [detailTab, setDetailTab] = useState<"lessons" | "coverage">("lessons");
  const lessonsPagination = useTablePagination(data.dapodikLessons || [], 25);

  const coverageCounts = data.staged?.counts || data.connection.lastCounts || {};
  const hasPull = Boolean(data.staged || data.connection.lastSync);
  const eraporHost = data.serverHost || "localhost:5000";

  const coverage: { category: string; source: string; available: boolean; count?: number; key?: string; note?: string }[] = [
    { category: "Data Sekolah & Kepala", source: "getSekolah + getGtk", available: true, count: 1 },
    { category: "Data Guru / GTK & Gelar", source: "getGtk · gelar_depan, gelar_belakang", available: true, key: "gtk" },
    { category: "Data Siswa / Warga Belajar", source: "getPesertaDidik", available: true, key: "students" },
    { category: "Data Kelas / Rombel", source: "getRombonganBelajar", available: true, key: "classrooms" },
    { category: "Data Mata Pelajaran (Kamus)", source: "getMataPelajaran", available: true, note: "Perbarui lewat tombol Kamus Mapel." },
    { category: "Data Pembelajaran Rombel", source: "getRombonganBelajar · pembelajaran", available: true, key: "lessons" },
    { category: "Data Ekstrakurikuler", source: "getNilai?table=ekskul", available: true, key: "eks" },
    { category: "Kelompok, Mapping & Tanggal Rapor", source: "Dikelola lokal", available: false, note: "Diatur di Mata Pelajaran & Referensi." },
    { category: "Logo, TTD Kepala & Foto", source: "Dikelola lokal", available: false, note: "Diatur di Pengaturan PKBM." }
  ];

  async function saveConnection(e: React.FormEvent<HTMLFormElement>, alsoTest: boolean) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const payload = {
      action: "dapodik",
      operation: alsoTest ? "test" : "save-config",
      name: String(fd.get("name") || "e-Rapor"),
      url: String(fd.get("url") || ""),
      npsn: String(fd.get("npsn") || ""),
      token: String(fd.get("token") || ""),
      mode: pullMode
    };
    if (await onAct(payload, alsoTest ? "Koneksi disimpan dan tes Web Service Dapodik berhasil." : "Konfigurasi koneksi Dapodik disimpan.")) {
      setEditing(false);
    }
  }

  return (
    <div className="stack">
      {/* 1. DATA WEBSERVICE DAPODIK */}
      <section className="card">
        <div className="card-heading">
          <div>
            <h2>Data WebService Dapodik</h2>
            <p>Kelola koneksi Web Service lokal Dapodik · token disimpan aman di server</p>
          </div>
          <div className="button-group">
            <span className={`badge ${data.connection.checkedAt && !data.connection.status.includes("gagal") ? "green" : "amber"}`}>
              {data.connection.status}
            </span>
            {!editing && (
              <button type="button" className="button tiny secondary" onClick={() => setEditing(true)}>
                <Pencil size={13} />{hasConnection ? "Edit Koneksi" : "Tambah Koneksi"}
              </button>
            )}
          </div>
        </div>

        {hasConnection && (
          <div className="table-scroll">
            <table className="responsive-table">
              <thead>
                <tr>
                  <th style={{ width: "44px" }}>No</th>
                  <th>Nama Koneksi</th>
                  <th>Server e-Rapor</th>
                  <th>Server Dapodik</th>
                  <th>Key / Token</th>
                  <th>NPSN Sekolah</th>
                  <th style={{ width: "260px" }}>Opsi</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td data-label="No">1</td>
                  <td data-label="Nama Koneksi"><strong>{data.connection.name || "e-Rapor"}</strong></td>
                  <td data-label="Server e-Rapor"><code>{eraporHost}</code></td>
                  <td data-label="Server Dapodik"><code>{data.connection.url}</code></td>
                  <td data-label="Key / Token">
                    <span className={`badge ${data.connection.hasToken ? "green" : "amber"}`}>
                      {data.connection.hasToken ? "•••••••• (Tersimpan)" : "Belum diisi"}
                    </span>
                  </td>
                  <td data-label="NPSN"><code>{data.connection.npsn || data.institution.npsn || "—"}</code></td>
                  <td data-label="Opsi">
                    <div className="row-actions">
                      <button type="button" className="button tiny secondary" disabled={busy} onClick={() => setEditing(v => !v)}>
                        <Pencil size={13} />Edit
                      </button>
                      <button
                        type="button"
                        className="button tiny primary"
                        disabled={busy}
                        onClick={() => void onAct({ action: "dapodik", operation: "test", url: data.connection.url, npsn: data.connection.npsn || data.institution.npsn, mode: "test" }, "Tes koneksi Web Service Dapodik berhasil.")}
                      >
                        <RefreshCw size={13} className={busy ? "spin" : ""} />Tes Koneksi
                      </button>
                      <button
                        type="button"
                        className="button tiny secondary"
                        disabled={busy}
                        onClick={async () => {
                          if (await confirmAction({
                            title: "Hapus Koneksi Web Service Dapodik?",
                            description: "URL koneksi dan token Web Service Dapodik yang tersimpan di server akan dihapus. Data akademik yang sudah disinkronkan sebelumnya tetap aman.",
                            detail: `${data.connection.name || "e-Rapor"} · ${data.connection.url}`,
                            variant: "danger",
                            icon: "delete",
                            confirmText: "Hapus Koneksi"
                          })) {
                            void onAct({ action: "dapodik", operation: "delete-connection" }, "Koneksi Dapodik dihapus.").then(ok => { if (ok) setEditing(true); });
                          }
                        }}
                      >
                        <Trash2 size={13} />Hapus
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {editing && (
          <form className="form-panel stack" style={{ borderTop: hasConnection ? "1px solid var(--border)" : undefined }} onSubmit={e => void saveConnection(e, true)}>
            <div className="form-grid">
              <label>
                Nama Koneksi
                <input name="name" defaultValue={data.connection.name || "e-Rapor"} placeholder="Contoh: e-Rapor PKBM" required />
              </label>
              <label>
                IP / URL Server Dapodik
                <input name="url" type="url" required defaultValue={data.connection.url || "http://localhost:5774/WebService"} placeholder="http://localhost:5774/WebService" />
              </label>
              <label>
                NPSN Sekolah
                <input name="npsn" required defaultValue={data.connection.npsn || data.institution.npsn} placeholder="NPSN pada Dapodik" />
              </label>
              <label>
                Key / Token Web Service Dapodik
                <input name="token" type="password" autoComplete="new-password" placeholder={data.connection.hasToken ? "Tersimpan · kosongkan untuk mempertahankan" : "Salin token dari menu Web Service Dapodik"} />
              </label>
            </div>
            <div className="bulk-save-bar" style={{ padding: "8px 0 0" }}>
              <span className="muted"><ShieldCheck size={14} style={{ verticalAlign: "-2px" }} /> Token hanya disimpan di server dan tidak pernah dikirim ke browser.</span>
              <div className="button-group">
                {hasConnection && (
                  <button type="button" className="button secondary" disabled={busy} onClick={() => setEditing(false)}>
                    <X size={14} />Batal
                  </button>
                )}
                <button
                  type="button"
                  className="button secondary"
                  disabled={busy}
                  onClick={e => {
                    const form = e.currentTarget.closest("form");
                    if (form && form.reportValidity()) {
                      void saveConnection({ preventDefault() {}, currentTarget: form } as unknown as React.FormEvent<HTMLFormElement>, false);
                    }
                  }}
                >
                  <Check size={14} />Simpan saja
                </button>
                <button type="submit" className="button primary" disabled={busy}>
                  <RefreshCw size={14} className={busy ? "spin" : ""} />Simpan &amp; Tes Koneksi
                </button>
              </div>
            </div>
          </form>
        )}

        <div className="table-footer">
          <span>Terakhir diperiksa: {formatDate(data.connection.checkedAt)}</span>
          <span>Sinkron terakhir: {formatDate(data.connection.lastSync)}</span>
        </div>
      </section>

      {/* 2. AMBIL DATA DAPODIK */}
      <section className="card">
        <div className="card-heading">
          <div>
            <h2>Ambil Data Dapodik</h2>
            <p>Tarik data ke pratinjau lalu terapkan dalam satu transaksi · data lokal, nilai &amp; arsip rapor tetap aman</p>
          </div>
          <div className="button-group">
            <select aria-label="Mode penarikan" className="role-switcher" value={pullMode} onChange={e => setPullMode(e.target.value as "semester" | "all")}>
              <option value="semester">Ambil Semester Aktif ({semester})</option>
              <option value="all">Ambil Semua Data</option>
            </select>
            <button
              type="button"
              className="button primary"
              disabled={busy || !hasConnection}
              onClick={() => void onAct({ action: "dapodik", operation: "stage", url: data.connection.url, npsn: data.connection.npsn || data.institution.npsn, mode: pullMode }, "Data Dapodik ditarik ke pratinjau. Tinjau lalu klik Terapkan.")}
            >
              <Download size={15} />Tarik Data Dapodik
            </button>
          </div>
        </div>

        {/* 6 kartu ringkasan kelengkapan data Dapodik */}
        <div className="form-panel stack" style={{ gap: 12 }}>
          <div className="dapodik-kpi-grid">
            <div className="dapodik-kpi">
              <span className="round-icon blue"><GraduationCap size={16} /></span>
              <div><strong>{hasPull ? 1 : "—"}</strong><small>Sekolah &amp; Kepala</small></div>
            </div>
            <div className="dapodik-kpi">
              <span className="round-icon green"><Users size={16} /></span>
              <div><strong>{hasPull ? (coverageCounts.gtk ?? "—") : "—"}</strong><small>GTK / Tutor</small></div>
            </div>
            <div className="dapodik-kpi">
              <span className="round-icon purple"><Database size={16} /></span>
              <div><strong>{hasPull ? (coverageCounts.classrooms ?? "—") : "—"}</strong><small>Rombel</small></div>
            </div>
            <div className="dapodik-kpi">
              <span className="round-icon blue"><Users size={16} /></span>
              <div><strong>{hasPull ? (coverageCounts.students ?? "—") : "—"}</strong><small>Warga Belajar</small></div>
            </div>
            <div className="dapodik-kpi">
              <span className="round-icon amber"><BookOpen size={16} /></span>
              <div><strong>{hasPull ? (coverageCounts.lessons ?? data.dapodikLessons?.length ?? "—") : "—"}</strong><small>Pembelajaran</small></div>
            </div>
            <div className="dapodik-kpi">
              <span className="round-icon green"><BookMarked size={16} /></span>
              <div><strong>{hasPull ? (coverageCounts.eks ?? "—") : "—"}</strong><small>Ekstrakurikuler</small></div>
            </div>
          </div>

          {/* Aksi sinkronisasi lanjutan */}
          <div className="button-group" style={{ flexWrap: "wrap" }}>
            <button type="button" className="button tiny secondary" disabled={busy || !hasConnection} onClick={() => void onAct({ action: "dapodik", operation: "sync-gtk-titles" }, "Gelar depan & belakang GTK serta Kepala PKBM disinkronkan dari Dapodik.")}>
              <Users size={13} />Sinkronkan Gelar GTK (Depan &amp; Belakang)
            </button>
            <button type="button" className="button tiny secondary" disabled={busy} onClick={() => void onAct({ action: "dapodik", operation: "sync-profile" }, "Profil sekolah, kepala PKBM, dan kota/kabupaten disinkronkan dari Dapodik.")}>
              <RefreshCw size={13} className={busy ? "spin" : ""} />Sinkronkan Profil &amp; Kepala PKBM
            </button>
            <button type="button" className="button tiny secondary" disabled={busy} onClick={() => void onAct({ action: "dapodik", operation: "sync-subjects" }, "Mata pelajaran & penugasan disinkronkan dari pembelajaran Dapodik.")}>
              <BookOpen size={13} />Sinkronkan Mapel dari Pembelajaran
            </button>
            <button type="button" className="button tiny secondary" disabled={busy || !hasConnection} onClick={() => void onAct({ action: "dapodik", operation: "dictionary" }, "Kamus mata pelajaran Dapodik berhasil diperbarui.")}>
              <BookMarked size={13} />Perbarui Kamus Mapel (getMataPelajaran)
            </button>
          </div>
        </div>
      </section>

      {/* 3. PRATINJAU STAGING (jika ada) */}
      {data.staged && (
        <section className="card staging-card">
          <div className="card-heading">
            <div>
              <h2>Pratinjau Data Masuk (Staging)</h2>
              <p>{formatDate(data.staged.at)} · tinjau perubahan sebelum diterapkan ke database PKBM</p>
            </div>
            <div className="button-group">
              <span className="badge amber">Belum diterapkan</span>
              <button type="button" className="button tiny secondary" disabled={busy} onClick={() => void onAct({ action: "dapodik", operation: "clear-stage" }, "Pratinjau data dibatalkan.")}>
                <X size={13} />Batalkan
              </button>
              <button
                type="button"
                className="button primary"
                disabled={busy || (data.staged.diff?.conflictCount || 0) > 0}
                onClick={() => void onAct({ action: "dapodik", operation: "commit", stageId: data.staged!.id }, "Sinkronisasi Dapodik selesai diterapkan.")}
              >
                <CheckCheck size={16} />Terapkan Data Sinkronisasi
              </button>
            </div>
          </div>

          {data.staged.diff && (
            <div className="form-panel stack">
              <div className="button-group">
                <span className="badge blue">{data.staged.diff.newCount} baru</span>
                <span className="badge amber">{data.staged.diff.updatedCount} berubah</span>
                <span className="badge neutral">{data.staged.diff.unchangedCount} tetap</span>
                {data.staged.diff.missingCount > 0 && <span className="badge purple">{data.staged.diff.missingCount} tidak ada di sumber (dipertahankan)</span>}
                {data.staged.diff.conflictCount > 0 && <span className="badge amber">{data.staged.diff.conflictCount} konflik relasi</span>}
              </div>
              {data.staged.diff.items.length > 0 && (
                <div className="table-scroll">
                  <table>
                    <thead><tr><th>Entitas</th><th>Nama</th><th>Status</th><th>Perubahan / catatan</th></tr></thead>
                    <tbody>
                      {data.staged.diff.items.map((item, idx) => (
                        <tr key={`${item.entity}-${item.id}-${idx}`}>
                          <td>{{ classrooms: "Rombel", students: "Warga belajar", gtk: "GTK" }[item.entity]}</td>
                          <td><strong>{item.name}</strong></td>
                          <td>
                            <span className={`badge ${item.status === "conflict" ? "amber" : item.status === "new" ? "blue" : item.status === "updated" ? "green" : "purple"}`}>
                              {{ new: "Baru", updated: "Diperbarui", missing: "Dipertahankan", conflict: "Konflik" }[item.status]}
                            </span>
                          </td>
                          <td className="description-cell">{item.note || item.changes?.map(c => `${c.label}: ${c.before} → ${c.after}`).join("\n") || "Data baru"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
          {data.staged.warnings?.map(w => <div className="field-note" style={{ margin: "0 22px 14px" }} key={w}><TriangleAlert size={14} />{w}</div>)}
        </section>
      )}

      {/* 4. RINCIAN HASIL TARIKAN & CAKUPAN ENDPOINT */}
      <section className="card">
        <div className="subtab-bar" style={{ borderTop: 0 }}>
          <button type="button" className={`subtab-btn ${detailTab === "lessons" ? "active" : ""}`} onClick={() => setDetailTab("lessons")}>
            Pembelajaran Rombel ({data.dapodikLessons?.length || 0})
          </button>
          <button type="button" className={`subtab-btn ${detailTab === "coverage" ? "active" : ""}`} onClick={() => setDetailTab("coverage")}>
            Cakupan Endpoint Web Service ({coverage.filter(c => c.available).length}/{coverage.length})
          </button>
        </div>

        {detailTab === "lessons" ? (
          (data.dapodikLessons?.length || 0) > 0 ? (
            <>
              <div className="table-scroll">
                <table className="responsive-table ta-table">
                  <thead><tr><th style={{ width: 54 }}>NO</th><th>Rombel</th><th>ID Mapel Dapodik</th><th>Nama Pembelajaran</th><th>JP/Minggu</th><th>Status</th></tr></thead>
                  <tbody>
                    {lessonsPagination.paged.map((l, idx) => (
                      <tr key={l.id}>
                        <td data-label="No" className="ta-no-cell">{lessonsPagination.startIdx + idx + 1}</td>
                        <td data-label="Rombel">{className(`dapodik:${l.classroomId}`)}</td>
                        <td data-label="ID Mapel"><code>{l.subjectCode}</code></td>
                        <td data-label="Pembelajaran">{l.subjectName || "—"}</td>
                        <td data-label="JP">{l.jamPerMinggu || "—"}</td>
                        <td data-label="Status">{l.statusKurikulum || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <TablePaginationBar total={lessonsPagination.total} page={lessonsPagination.page} pageSize={lessonsPagination.pageSize} onPageChange={lessonsPagination.setPage} onPageSizeChange={lessonsPagination.setPageSize} label="pembelajaran" />
            </>
          ) : (
            <p className="muted padded">Belum ada pembelajaran rombel tersimpan. Tarik dan terapkan data Dapodik untuk memuat relasi pembelajaran.</p>
          )
        ) : (
          <div className="table-scroll">
            <table className="responsive-table">
              <thead><tr><th>Kategori Data</th><th>Sumber Endpoint</th><th>Status</th><th>Jumlah</th></tr></thead>
              <tbody>
                {coverage.map(row => (
                  <tr key={row.category}>
                    <td data-label="Kategori"><strong>{row.category}</strong>{row.note && <small className="cell-sub">{row.note}</small>}</td>
                    <td data-label="Sumber"><code>{row.source}</code></td>
                    <td data-label="Status"><span className={`badge ${row.available ? "green" : "neutral"}`}>{row.available ? "Tersedia" : "Lokal"}</span></td>
                    <td data-label="Jumlah">{!hasPull ? "—" : row.count ?? (row.key ? coverageCounts[row.key] ?? "—" : "—")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
