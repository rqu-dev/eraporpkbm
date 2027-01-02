"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowDownToLine, Building2, Check, CheckCircle2, Copy, Database, GraduationCap, HardDriveDownload, RotateCcw, ShieldCheck, Sparkles, Upload } from "lucide-react";
import type { Boot } from "@/lib/types";
import { AiSettingsCard } from "./ai-settings-card";
import { UpdateCard } from "./update-card";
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
  const allSemesters = [...new Set([
    data.institution.semester,
    ...data.classrooms.map(c => c.semester),
    ...data.subjects.map(s => s.semester)
  ].filter(Boolean))].sort((a, b) => b.localeCompare(a, "id"));
  const suggestNextSemester = (sem: string) => {
    const m = sem.match(/^(\d{4})\/(\d{4})\s+(Ganjil|Genap)$/i);
    if (!m) return "";
    const y1 = Number(m[1]), y2 = Number(m[2]);
    return /ganjil/i.test(m[3]) ? `${y1}/${y2} Genap` : `${y1 + 1}/${y2 + 1} Ganjil`;
  };
  const [copySourceSem, setCopySourceSem] = useState(data.institution.semester);
  const [copyTargetSem, setCopyTargetSem] = useState(() => suggestNextSemester(data.institution.semester));
  const [copySwitchActive, setCopySwitchActive] = useState(false);
  useEffect(() => {
    setCopySourceSem(data.institution.semester);
    setCopyTargetSem(suggestNextSemester(data.institution.semester));
  }, [data.institution.semester]);

  async function handleRestoreFile(file?: File) {
    if (!file) return;
    const ok = await confirmAction({
      title: "Pulihkan Seluruh Database eRaporPK?",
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
      <div className="card" style={{ padding: "6px 10px" }}>
        <div className="subtab-bar" style={{ border: 0, padding: 0, background: "transparent", display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }} role="tablist" aria-label="Pengaturan sistem">
          <button type="button" role="tab" aria-selected={tab === "profile"} className={`subtab-btn ${tab === "profile" ? "active" : ""}`} onClick={() => setTab("profile")}>
            <Building2 size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />Profil Lembaga
          </button>
          {isAdminOnly && data.aiConfig && (
            <button type="button" role="tab" aria-selected={tab === "ai"} className={`subtab-btn ${tab === "ai" ? "active" : ""}`} onClick={() => setTab("ai")}>
              <Sparkles size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />AI
            </button>
          )}
          <button type="button" role="tab" aria-selected={tab === "backup"} className={`subtab-btn ${tab === "backup" ? "active" : ""}`} onClick={() => setTab("backup")}>
            <Database size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />Backup &amp; Restore
          </button>
        </div>
      </div>

      {tab === "profile" && (
        <div className="settings-columns">
          <section className="card">
            <div className="card-heading">
              <div>
                <h2>Profil Lembaga</h2>
                <p>Identitas PKBM, kepala satuan, semester aktif, dan kurikulum.</p>
              </div>
            </div>
            <form
              key={`${data.institution.name}:${data.institution.npsn}:${data.institution.city}:${data.institution.head}:${data.institution.headNip}:${data.institution.headTitle || ""}:${data.institution.address}:${data.institution.semester}`}
              className="form-panel"
              onSubmit={e => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                const record = {
                  ...data.institution,
                  ...Object.fromEntries(fd),
                  enableCocurricularPrograms: Boolean(data.institution.enableCocurricularPrograms)
                };
                void onAct({ action: "institution", record }, "Profil PKBM berhasil disimpan.");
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
                  { key: "address", label: "Alamat Lembaga", multiline: true },
                  { key: "city", label: "Kota / Kabupaten" },
                  { key: "head", label: "Nama Kepala Sekolah / Kepala PKBM" },
                  { key: "headNip", label: "NIP Kepala Sekolah (opsional)" },
                  { key: "headTitle", label: "Jabatan Penandatangan", placeholder: "Kepala PKBM / Kepala Sekolah" },
                  { key: "phone", label: "Telepon" },
                  { key: "email", label: "Email Lembaga", type: "email" },
                  { key: "semester", label: "Semester Aktif" },
                  { key: "curriculum", label: "Kurikulum" }
                ].map(f => (
                  <label key={f.key}>
                    {f.label}
                    {"multiline" in f && (f as any).multiline ? (
                      <textarea
                        name={f.key}
                        rows={3}
                        placeholder={"placeholder" in f ? (f as any).placeholder : undefined}
                        defaultValue={String(data.institution[f.key as keyof typeof data.institution] ?? "")}
                        required={["name", "semester", "curriculum"].includes(f.key)}
                      />
                    ) : (
                      <input
                        name={f.key}
                        type={(f as any).type || "text"}
                        placeholder={"placeholder" in f ? (f as any).placeholder : undefined}
                        defaultValue={String(data.institution[f.key as keyof typeof data.institution] ?? "")}
                        required={["name", "semester", "curriculum"].includes(f.key)}
                      />
                    )}
                  </label>
                ))}
              </div>
              <div className="form-actions">
                <button className="button primary" disabled={busy}>
                  <Check size={17} />Simpan Profil PKBM
                </button>
              </div>
            </form>
          </section>

          <div className="settings-aside">
            <section className="card">
              <div className="card-heading">
                <div>
                  <h2>Logo &amp; TTD Kepala</h2>
                  <p>PNG / JPG / WebP · maks. 350 KB.</p>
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

            {isAdminOnly && (() => {
              const srcClasses = data.classrooms.filter(c => c.semester === copySourceSem);
              const srcSubjects = data.subjects.filter(s => s.semester === copySourceSem);
              const srcClassIds = new Set(srcClasses.map(c => c.id));
              const srcSubjIds = new Set(srcSubjects.map(s => s.id));
              const srcAssigns = data.assignments.filter(a => srcClassIds.has(a.classroomId) && srcSubjIds.has(a.subjectId));
              const cleanTarget = copyTargetSem.trim();
              const existingTargetClasses = new Set(data.classrooms.filter(c => c.semester === cleanTarget).map(c => `${c.program}:${c.name.trim().toLowerCase()}`));
              const existingTargetSubjects = new Set(data.subjects.filter(s => s.semester === cleanTarget).map(s => `${s.program}:${s.code.trim().toLowerCase()}`));
              const newClassCount = srcClasses.filter(c => !existingTargetClasses.has(`${c.program}:${c.name.trim().toLowerCase()}`)).length;
              const newSubjCount = srcSubjects.filter(s => !existingTargetSubjects.has(`${s.program}:${s.code.trim().toLowerCase()}`)).length;
              const canCopy = Boolean(copySourceSem && cleanTarget && copySourceSem !== cleanTarget && (srcClasses.length > 0 || srcSubjects.length > 0));
              return (
                <section className="card">
                  <div className="card-heading">
                    <div>
                      <h2>Salin Struktur Semester</h2>
                      <p>Salin rombel, mapel, mapping, dan penugasan ke semester baru.</p>
                    </div>
                  </div>
                  <div className="form-panel">
                    <div className="grid-form two-col">
                      <label>
                        Semester Sumber
                        <select value={copySourceSem} onChange={e => { setCopySourceSem(e.target.value); setCopyTargetSem(suggestNextSemester(e.target.value)); }}>
                          {allSemesters.map(sem => <option key={sem} value={sem}>{sem}</option>)}
                        </select>
                      </label>
                      <label>
                        Semester Tujuan
                        <input value={copyTargetSem} onChange={e => setCopyTargetSem(e.target.value)} placeholder="Contoh: 2026/2027 Genap" maxLength={60} />
                      </label>
                    </div>
                    <div className="field-note" style={{ marginTop: 10 }}>
                      <span>
                        Pratinjau: <strong>+{newClassCount}</strong> rombel baru (dari {srcClasses.length}), <strong>+{newSubjCount}</strong> mapel baru (dari {srcSubjects.length}), dan hingga <strong>{srcAssigns.length}</strong> penugasan tutor. Data yang sudah ada di semester tujuan dilewati secara aman.
                      </span>
                    </div>
                    <label style={{ display: "flex", flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 }}>
                      <input type="checkbox" checked={copySwitchActive} onChange={e => setCopySwitchActive(e.target.checked)} style={{ width: "auto" }} />
                      <span>Sekaligus jadikan <strong>{cleanTarget || "semester tujuan"}</strong> sebagai semester aktif</span>
                    </label>
                    <div className="button-group" style={{ marginTop: 12 }}>
                      <button
                        type="button"
                        className="button primary"
                        disabled={busy || !canCopy}
                        onClick={async () => {
                          if (!canCopy) return;
                          const ok = await confirmAction({
                            title: `Salin Struktur ke ${cleanTarget}?`,
                            description: `Akan menyalin +${newClassCount} rombel baru, +${newSubjCount} mapel baru, mapping rombel, dan penugasan tutor dari ${copySourceSem} ke ${cleanTarget} dalam satu transaksi.${copySwitchActive ? " Semester aktif juga akan berpindah ke " + cleanTarget + "." : ""}`,
                            variant: "warning",
                            confirmText: "Salin Struktur"
                          });
                          if (!ok) return;
                          await onAct(
                            { action: "copy-semester", sourceSemester: copySourceSem, targetSemester: cleanTarget, switchActive: copySwitchActive },
                            `Struktur semester ${copySourceSem} berhasil disalin ke ${cleanTarget}.`
                          );
                        }}
                      >
                        <Copy size={15} />Salin Struktur Semester
                      </button>
                    </div>
                  </div>
                </section>
              );
            })()}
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
        <div className="stack" style={{ gap: 16 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16, alignItems: "stretch" }}>
            <section className="card" style={{ display: "flex", flexDirection: "column" }}>
              <div className="card-heading">
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span className="alpine-icon-ring ring-primary" style={{ width: 36, height: 36, flexShrink: 0 }}>
                    <HardDriveDownload size={17} />
                  </span>
                  <div>
                    <h2 style={{ margin: 0 }}>Backup Database</h2>
                    <p style={{ margin: "2px 0 0" }}>1 berkas standar PostgreSQL (<code>.sql</code>)</p>
                  </div>
                </div>
                <span className="badge green"><CheckCircle2 size={12} /> SHA-256</span>
              </div>
              <div className="form-panel" style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 14 }}>
                <div style={{ padding: "12px 14px", borderRadius: 10, background: "var(--surface-alt)", border: "1px solid var(--border)", fontSize: 12.5, lineHeight: 1.6, color: "var(--muted)" }}>
                  Mencakup seluruh data lembaga, akun, rombel, siswa, mapel, nilai, rapor terbit, dan log aktivitas dalam 1 file <code>pg_dump</code> siap pakai.
                </div>
                <a className="button primary" href="/api/backup" style={{ width: "100%", justifyContent: "center" }}>
                  <ArrowDownToLine size={16} />Unduh Backup (.sql)
                </a>
              </div>
            </section>

            <section className="card" style={{ display: "flex", flexDirection: "column" }}>
              <div className="card-heading">
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span className="alpine-icon-ring ring-primary" style={{ width: 36, height: 36, flexShrink: 0 }}>
                    <RotateCcw size={17} />
                  </span>
                  <div>
                    <h2 style={{ margin: 0 }}>Restore Database</h2>
                    <p style={{ margin: "2px 0 0" }}>Pulihkan dari berkas <code>.sql</code></p>
                  </div>
                </div>
                <span className="badge amber">Admin</span>
              </div>
              <div className="form-panel" style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 12 }}>
                {isAdminOnly ? (
                  <>
                    <div
                      className="backup-dropzone"
                      style={{ padding: "16px 14px", gap: 8 }}
                      onClick={() => { if (!busy) restoreInput.current?.click(); }}
                    >
                      <Upload size={18} style={{ color: "var(--primary)" }} />
                      <strong style={{ fontSize: 13 }}>Pilih Berkas Backup (.sql)</strong>
                      <small style={{ margin: 0 }}>Salinan pengaman disimpan otomatis sebelum restore.</small>
                      <input
                        ref={restoreInput}
                        type="file"
                        hidden
                        accept=".sql"
                        onChange={e => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          void handleRestoreFile(file);
                        }}
                      />
                    </div>
                    <button
                      type="button"
                      className="button secondary"
                      disabled={busy}
                      style={{ width: "100%", justifyContent: "center" }}
                      onClick={() => restoreInput.current?.click()}
                    >
                      <RotateCcw size={15} />Pilih Berkas &amp; Pulihkan
                    </button>
                  </>
                ) : (
                  <div className="field-note" style={{ margin: 0 }}>
                    <ShieldCheck size={17} />
                    <span>Pemulihan database hanya dapat dijalankan oleh Administrator.</span>
                  </div>
                )}
              </div>
            </section>
          </div>

          <UpdateCard isAdminOnly={isAdminOnly} />
        </div>
      )}
    </div>
  );
}
