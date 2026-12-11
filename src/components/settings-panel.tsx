"use client";
import { useRef, useState } from "react";
import { ArrowDownToLine, Building2, Check, CheckCircle2, Database, FileCheck2, GraduationCap, HardDriveDownload, RefreshCw, RotateCcw, ShieldCheck, Sparkles, Upload } from "lucide-react";
import type { Boot } from "@/lib/types";
import { AiSettingsCard } from "./ai-settings-card";
import { alertAction, confirmAction } from "./alpine-dialog";

type SettingsTab = "profile" | "ai" | "backup";

export function SettingsPanel({
  data,
  busy,
  setBusy,
  onAct,
  onRefresh,
  onToast
}: {
  data: Boot;
  busy: boolean;
  setBusy: (v: boolean) => void;
  onAct: (payload: Record<string, unknown>, message?: string) => Promise<boolean>;
  onRefresh: () => Promise<void>;
  onToast: (message: string, error?: boolean) => void;
}) {
  const [tab, setTab] = useState<SettingsTab>("profile");
  const restoreInput = useRef<HTMLInputElement>(null);
  const isAdminOnly = data.user.role === "admin";
  const publishedReports = data.reports.filter(r => r.status === "PUBLISHED").length;

  async function handleRestoreFile(file?: File) {
    if (!file) return;
    const ok = await confirmAction({
      title: "Pulihkan Seluruh Database e-Rapor?",
      description:
        "Seluruh data aktif akan digantikan dengan berkas backup yang dipilih. Sistem otomatis memeriksa integritas SQLite, membuat salinan pengaman sebelum restore, dan mengakhiri semua sesi aktif.",
      detail: `Berkas: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`,
      variant: "danger",
      icon: "security",
      confirmText: "Ya, Pulihkan Database"
    });
    if (!ok) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.set("file", file);
      const r = await fetch("/api/backup", { method: "POST", body: fd });
      const res = await r.json();
      if (!r.ok) throw new Error(res.error);
      await alertAction({
        title: "Database Berhasil Dipulihkan",
        description: res.message || "Seluruh data telah dipulihkan dengan utuh. Silakan masuk kembali.",
        variant: "success",
        confirmText: "Masuk Kembali"
      });
      window.location.href = "/";
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Restore gagal.", true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <div className="card" style={{ padding: "8px 14px" }}>
        <div className="subtab-bar" style={{ border: 0, padding: 0, background: "transparent" }}>
          <button
            type="button"
            className={`subtab-btn ${tab === "profile" ? "active" : ""}`}
            onClick={() => setTab("profile")}
          >
            <Building2 size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />
            1. Profil Lembaga &amp; Kepala Sekolah
          </button>
          {isAdminOnly && data.aiConfig && (
            <button
              type="button"
              className={`subtab-btn ${tab === "ai" ? "active" : ""}`}
              onClick={() => setTab("ai")}
            >
              <Sparkles size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />
              2. Pengaturan AI &amp; Akses Role
            </button>
          )}
          <button
            type="button"
            className={`subtab-btn ${tab === "backup" ? "active" : ""}`}
            onClick={() => setTab("backup")}
          >
            <Database size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />
            {isAdminOnly && data.aiConfig ? "3." : "2."} Backup &amp; Restore Aplikasi
          </button>
        </div>
      </div>

      {tab === "profile" && (
        <div className="settings-columns">
          <section className="card">
            <div className="card-heading">
              <div>
                <h2>Profil Lembaga, Kepala Sekolah &amp; Aturan Cetak</h2>
                <p>Atur identitas PKBM dan data kepala sekolah/penandatangan rapor. Perubahan berlaku untuk dokumen berikutnya dan tidak mengubah snapshot rapor yang sudah terbit.</p>
              </div>
              <button
                type="button"
                className="button tiny secondary"
                disabled={busy}
                onClick={() =>
                  void onAct(
                    { action: "dapodik", operation: "sync-profile" },
                    "Profil kepala PKBM dan kota/kabupaten disinkronkan dari Dapodik."
                  )
                }
              >
                <RefreshCw size={14} className={busy ? "spin" : ""} />Sinkronkan dari Dapodik
              </button>
            </div>
            <form
              key={`${data.institution.name}:${data.institution.npsn}:${data.institution.city}:${data.institution.head}:${data.institution.headNip}:${data.institution.headTitle || ""}:${data.institution.signatureLayout || ""}:${String(data.institution.showSkkOnReport ?? true)}:${data.institution.address}:${data.institution.semester}:${data.institution.reportDate}`}
              className="form-panel"
              onSubmit={e => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                const record = {
                  ...data.institution,
                  ...Object.fromEntries(fd),
                  showSkkOnReport: fd.get("showSkkOnReport") === "on"
                };
                void onAct({ action: "institution", record }, "Profil PKBM dan aturan cetak disimpan.");
              }}
            >
              <div className="form-grid">
                {[
                  { key: "name", label: "Nama PKBM" },
                  { key: "npsn", label: "NPSN" },
                  { key: "nss", label: "NIS/NSS/NDS lembaga" },
                  { key: "village", label: "Kelurahan / Desa" },
                  { key: "district", label: "Kecamatan" },
                  { key: "province", label: "Provinsi" },
                  { key: "website", label: "Website lembaga" },
                  { key: "address", label: "Alamat Lembaga" },
                  { key: "city", label: "Kota / Kabupaten" },
                  { key: "head", label: "Nama Kepala Sekolah / Kepala PKBM" },
                  { key: "headNip", label: "NIP Kepala Sekolah (opsional)" },
                  { key: "headTitle", label: "Jabatan Penandatangan", placeholder: "Kepala PKBM / Kepala Sekolah" },
                  { key: "phone", label: "Telepon" },
                  { key: "email", label: "Email Lembaga", type: "email" },
                  { key: "semester", label: "Semester Aktif" },
                  { key: "reportDate", label: "Tanggal Rapor", type: "date" },
                  { key: "curriculum", label: "Kurikulum" }
                ].map(f => (
                  <label key={f.key}>
                    {f.label}
                    <input
                      name={f.key}
                      type={f.type || "text"}
                      placeholder={"placeholder" in f ? f.placeholder : undefined}
                      defaultValue={String(data.institution[f.key as keyof typeof data.institution] ?? "")}
                      required={["name", "semester", "reportDate", "curriculum"].includes(f.key)}
                    />
                  </label>
                ))}
                <label>
                  Tata Letak Tanda Tangan Rapor
                  <select name="signatureLayout" defaultValue={data.institution.signatureLayout || "resmi-2-baris"}>
                    <option value="resmi-2-baris">Resmi e-Rapor 2 baris (Ortu + Wali, Kepala tengah bawah)</option>
                    <option value="sejajar-3-kolom">3 kolom sejajar (Ortu · Wali · Kepala)</option>
                  </select>
                </label>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 8, flexDirection: "row", alignSelf: "end", paddingBottom: 10 }}>
                  <input type="checkbox" name="showSkkOnReport" defaultChecked={data.institution.showSkkOnReport !== false} />
                  Tampilkan kolom SKK pada tabel rapor kesetaraan
                </label>
              </div>
              <div className="form-actions">
                <button className="button primary" disabled={busy}>
                  <Check size={17} />Simpan Profil &amp; Aturan Cetak
                </button>
              </div>
            </form>
          </section>

          <div className="settings-aside">
            <section className="card">
              <div className="card-heading">
                <div>
                  <h2>Logo PKBM &amp; Spesimen TTD</h2>
                  <p>Digunakan pada halaman login, sampul rapor, dan pengesahan PDF.</p>
                </div>
              </div>
              <div className="logo-upload">
                {data.institution.logo ? (
                  <img src={data.institution.logo} alt="Logo PKBM" width={82} height={82} />
                ) : (
                  <span className="logo-placeholder"><GraduationCap size={35} /></span>
                )}
                <label className="button secondary">
                  Pilih Logo PKBM
                  <input
                    type="file"
                    hidden
                    accept="image/png,image/jpeg,image/webp"
                    onChange={e => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      if (file.size > 350_000) {
                        onToast("Logo maksimal 350 KB.", true);
                        return;
                      }
                      const reader = new FileReader();
                      reader.onload = () => {
                        void onAct({ action: "institution", record: { ...data.institution, logo: reader.result } }, "Logo PKBM diperbarui.");
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                </label>
                <small>Format PNG / JPG / WebP · maks. 350 KB</small>
              </div>

              <div className="logo-upload" style={{ borderTop: "1px solid var(--border)", paddingTop: 14 }}>
                {data.institution.headSignature ? (
                  <img src={data.institution.headSignature} alt="Tanda tangan Kepala" style={{ maxHeight: 56, maxWidth: 170, objectFit: "contain" }} />
                ) : (
                  <span className="muted" style={{ fontSize: 12 }}>Belum ada gambar tanda tangan kepala</span>
                )}
                <div className="button-group">
                  <label className="button secondary">
                    Unggah TTD Kepala
                    <input
                      type="file"
                      hidden
                      accept="image/png,image/jpeg,image/webp"
                      onChange={e => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        if (file.size > 350_000) {
                          onToast("Gambar tanda tangan maksimal 350 KB.", true);
                          return;
                        }
                        const reader = new FileReader();
                        reader.onload = () => {
                          void onAct({ action: "institution", record: { ...data.institution, headSignature: reader.result } }, "Gambar TTD Kepala disimpan.");
                        };
                        reader.readAsDataURL(file);
                      }}
                    />
                  </label>
                  {data.institution.headSignature && (
                    <button
                      type="button"
                      className="button tiny secondary"
                      disabled={busy}
                      onClick={async () => {
                        if (
                          await confirmAction({
                            title: "Hapus Gambar Tanda Tangan Kepala?",
                            description: "Gambar spesimen tanda tangan kepala PKBM akan dihapus dari pengaturan cetak.",
                            variant: "danger",
                            icon: "delete",
                            confirmText: "Hapus TTD"
                          })
                        ) {
                          void onAct({ action: "institution", record: { ...data.institution, headSignature: "" } }, "Gambar tanda tangan dihapus.");
                        }
                      }}
                    >
                      Hapus TTD
                    </button>
                  )}
                </div>
                <small>Opsional · latar transparan (PNG) disarankan</small>
              </div>
            </section>
          </div>
        </div>
      )}

      {tab === "ai" && isAdminOnly && data.aiConfig && (
        <AiSettingsCard
          initialConfig={data.aiConfig}
          onSaved={(message, isError) => {
            onToast(message, isError);
            if (!isError) void onRefresh();
          }}
        />
      )}

      {tab === "backup" && (
        <div className="stack">
          <section className="metrics" style={{ marginBottom: 0 }}>
            <article className="metric card">
              <div className="metric-top"><span>Warga &amp; Rombel</span><span className="metric-icon blue"><GraduationCap size={19} /></span></div>
              <strong>{data.students.length}</strong>
              <small>{data.classrooms.length} rombongan belajar tersimpan</small>
            </article>
            <article className="metric card">
              <div className="metric-top"><span>Mapel &amp; Nilai</span><span className="metric-icon purple"><Database size={19} /></span></div>
              <strong>{data.grades.length}</strong>
              <small>{data.subjects.length} mapel · {data.objectives.length} TP</small>
            </article>
            <article className="metric card">
              <div className="metric-top"><span>Arsip Rapor Terbit</span><span className="metric-icon green"><FileCheck2 size={19} /></span></div>
              <strong>{publishedReports}</strong>
              <small>Snapshot rapor terkunci SHA-256</small>
            </article>
            <article className="metric card">
              <div className="metric-top"><span>Akun &amp; Audit</span><span className="metric-icon amber"><ShieldCheck size={19} /></span></div>
              <strong>{data.users.length}</strong>
              <small>Pengguna terdaftar &amp; log aktivitas</small>
            </article>
          </section>

          <div className="settings-columns">
            <section className="card">
              <div className="card-heading">
                <div>
                  <h2>1. Backup Database Aplikasi (.sqlite)</h2>
                  <p>Unduh salinan utuh dan konsisten saat aplikasi sedang berjalan (online backup).</p>
                </div>
                <span className="badge green"><CheckCircle2 size={12} /> Konsisten &amp; Aman</span>
              </div>
              <div className="form-panel stack" style={{ gap: 14 }}>
                <div className="field-note">
                  <HardDriveDownload size={18} />
                  <div>
                    <strong>Apa saja yang tercakup dalam berkas Backup?</strong>
                    <p style={{ margin: "4px 0 0" }}>
                      Seluruh profil PKBM, akun &amp; kredensial terenkripsi, rombel, warga belajar, mata pelajaran, tujuan pembelajaran, nilai asesmen &amp; rapor, catatan wali kelas, snapshot rapor terbit lintas semester, serta jejak log aktivitas.
                    </p>
                  </div>
                </div>
                <div className="button-group">
                  <a className="button primary" href="/api/backup">
                    <ArrowDownToLine size={16} />Unduh Backup Database Sekarang (.sqlite)
                  </a>
                </div>
                <small className="muted">
                  Simpan berkas backup secara berkala di penyimpanan terpisah sebelum pergantian semester atau pembaruan besar.
                </small>
              </div>
            </section>

            <section className="card">
              <div className="card-heading">
                <div>
                  <h2>2. Restore / Pemulihan Database</h2>
                  <p>Pulihkan seluruh keadaan sistem dari berkas backup SQLite resmi.</p>
                </div>
                <span className="badge amber">Khusus Administrator</span>
              </div>
              <div className="form-panel stack" style={{ gap: 14 }}>
                {isAdminOnly ? (
                  <>
                    <div
                      className="backup-dropzone"
                      onClick={() => { if (!busy) restoreInput.current?.click(); }}
                    >
                      <span className="alpine-icon-ring ring-primary">
                        <Upload size={20} />
                      </span>
                      <strong>Pilih Berkas Backup (.sqlite / .db)</strong>
                      <small>Sistem akan memeriksa integritas tabel otomatis &amp; menyimpan salinan pengaman sebelum menimpa data.</small>
                      <button
                        type="button"
                        className="button secondary"
                        disabled={busy}
                        onClick={e => {
                          e.stopPropagation();
                          restoreInput.current?.click();
                        }}
                      >
                        <RotateCcw size={15} />Pilih Berkas &amp; Pulihkan
                      </button>
                      <input
                        ref={restoreInput}
                        type="file"
                        hidden
                        accept=".sqlite,.db"
                        onChange={e => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          void handleRestoreFile(file);
                        }}
                      />
                    </div>
                    <div className="field-note">
                      <ShieldCheck size={17} />
                      <span>
                        Perlindungan berlapis: pemeriksaan header &amp; <code>PRAGMA integrity_check</code>, penyimpanan otomatis <code>backups/pre-restore-*.sqlite</code> di server, dan penghapusan seluruh sesi lama pasca-restore.
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="field-note">
                    <ShieldCheck size={17} />
                    <span>Operator dapat mengunduh berkas backup, sedangkan pemulihan (restore) database hanya dapat dijalankan oleh akun Administrator.</span>
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
