"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowDownToLine, Award, Building2, Check, CheckCircle2, Copy, Database, GraduationCap, HardDriveDownload, Lock, Plus, RotateCcw, ShieldCheck, Sparkles, Trash2, Upload } from "lucide-react";
import type { Boot } from "@/lib/types";
import { AiSettingsCard } from "./ai-settings-card";
import { alertAction, confirmAction } from "./alpine-dialog";

type SettingsTab = "profile" | "grading" | "ai" | "backup";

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
  const activeClasses = data.classrooms.filter(c => c.semester === data.institution.semester);
  const [lockGlobal, setLockGlobal] = useState(Boolean(data.gradingLock?.locked));
  const [openDate, setOpenDate] = useState(data.gradingLock?.openDate || "");
  const [closeDate, setCloseDate] = useState(data.gradingLock?.closeDate || data.gradingLock?.lockDate || "");
  const [lockNote, setLockNote] = useState(data.gradingLock?.note || "");
  const [lockedClassIds, setLockedClassIds] = useState<string[]>(data.gradingLock?.lockedClassIds || []);
  useEffect(() => {
    setLockGlobal(Boolean(data.gradingLock?.locked));
    setOpenDate(data.gradingLock?.openDate || "");
    setCloseDate(data.gradingLock?.closeDate || data.gradingLock?.lockDate || "");
    setLockNote(data.gradingLock?.note || "");
    setLockedClassIds(data.gradingLock?.lockedClassIds || []);
  }, [data.gradingLock?.locked, data.gradingLock?.openDate, data.gradingLock?.closeDate, data.gradingLock?.lockDate, data.gradingLock?.note, JSON.stringify(data.gradingLock?.lockedClassIds || [])]);
  const ekskulList = data.extracurricularCatalog || [];
  const ekskulAssignments = data.extracurricularAssignments || [];
  const [coachUserId, setCoachUserId] = useState("");
  const [coachActivity, setCoachActivity] = useState("");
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
          <button type="button" role="tab" aria-selected={tab === "grading"} className={`subtab-btn ${tab === "grading" ? "active" : ""}`} onClick={() => setTab("grading")}>
            <Lock size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />Nilai &amp; Ekskul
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
                <h2>Profil Lembaga &amp; Kepala PKBM</h2>
                <p>Identitas lembaga, kepala PKBM, semester aktif, dan kurikulum. Tanggal rapor &amp; format kertas diatur di menu Cetak Nilai &amp; Rapor.</p>
              </div>
            </div>
            <form
              key={`${data.institution.name}:${data.institution.npsn}:${data.institution.city}:${data.institution.head}:${data.institution.headNip}:${data.institution.headTitle || ""}:${String(data.institution.showSkkOnReport ?? true)}:${data.institution.address}:${data.institution.semester}`}
              className="form-panel"
              onSubmit={e => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                const record = {
                  ...data.institution,
                  ...Object.fromEntries(fd),
                  enableCocurricularPrograms: fd.has("enableCocurricularPrograms"),
                  showSkkOnReport: fd.get("showSkkOnReport") === "on"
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
                <label style={{ display: "inline-flex", alignItems: "center", gap: 8, flexDirection: "row", alignSelf: "end", paddingBottom: 10 }}>
                  <input type="checkbox" name="showSkkOnReport" defaultChecked={data.institution.showSkkOnReport !== false} />
                  Tampilkan kolom SKK pada tabel rapor kesetaraan
                </label>
                <label>
                  <input type="checkbox" name="enableCocurricularPrograms" defaultChecked={!!data.institution.enableCocurricularPrograms} />
                  Aktifkan Program Kokurikuler &amp; 8 DPL dan Pemantauan 7 KAIH (K1–K7)
                  <small>Pemberdayaan sesuai Dapodik tetap tampil. Menonaktifkan tab tambahan tidak menghapus catatan yang sudah tersimpan.</small>
                </label>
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
                      <h2>Transisi Semester (Salin Struktur)</h2>
                      <p>Salin rombel, mata pelajaran, mapping tampilan, dan penugasan tutor ke semester baru secara atomik tanpa mengubah arsip semester lama.</p>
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

      {tab === "grading" && (
        <div className="stack">
          {isAdminOnly && (
            <section className="card">
              <div className="card-heading">
                <div>
                  <h2>Buka / Tutup Periode Input Nilai</h2>
                  <p>Periode ini mengatur input nilai, skor asesmen, impor nilai, dan hapus nilai. Tujuan Pembelajaran tetap dapat disunting oleh administrator dan pengampu mapel.</p>
                </div>
                <span className={`badge ${lockGlobal ? "amber" : "green"}`}>
                  {lockGlobal ? "Input nilai ditutup" : (openDate || closeDate) ? `Jadwal ${openDate || "?"} s.d. ${closeDate || "?"}` : "Terbuka"}
                </span>
              </div>
              <form
                className="form-panel stack"
                style={{ gap: 14 }}
                onSubmit={e => {
                  e.preventDefault();
                  void onAct(
                    { action: "save-grading-lock", lock: { locked: lockGlobal, openDate, closeDate, lockDate: closeDate, lockedClassIds, note: lockNote } },
                    lockGlobal ? "Periode input nilai ditutup untuk seluruh rombel." : "Pengaturan jadwal input nilai disimpan."
                  );
                }}
              >
                <div className="form-grid">
                  <label>
                    Status Input Nilai Global
                    <select value={lockGlobal ? "locked" : "open"} onChange={e => setLockGlobal(e.target.value === "locked")}>
                      <option value="open">Terbuka (mengikuti jadwal/rombel)</option>
                      <option value="locked">Tutup / Kunci Semua Rombel</option>
                    </select>
                  </label>
                  <label>
                    Mulai Buka (opsional)
                    <input type="date" value={openDate} onChange={e => setOpenDate(e.target.value)} />
                    <small>Sebelum tanggal ini (WIB), input nilai non-admin terkunci.</small>
                  </label>
                  <label>
                    Batas Tutup (opsional)
                    <input type="date" value={closeDate} onChange={e => setCloseDate(e.target.value)} />
                    <small>Setelah tanggal ini (WIB), input nilai non-admin terkunci.</small>
                  </label>
                  <label className="full-width">
                    Pesan Pemberitahuan Saat Terkunci (opsional)
                    <input value={lockNote} onChange={e => setLockNote(e.target.value)} placeholder="Contoh: Periode input nilai semester Ganjil telah ditutup untuk proses cetak rapor." />
                  </label>
                </div>

                {!lockGlobal && activeClasses.length > 0 && (
                  <div>
                    <strong style={{ display: "block", fontSize: 12, marginBottom: 8 }}>Kunci Rombel Tertentu (opsional):</strong>
                    <div className="button-group" style={{ flexWrap: "wrap" }}>
                      {activeClasses.map(c => {
                        const checked = lockedClassIds.includes(c.id);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            className={`button tiny ${checked ? "primary" : "secondary"}`}
                            onClick={() => setLockedClassIds(prev => checked ? prev.filter(id => id !== c.id) : [...prev, c.id])}
                          >
                            {checked ? <Lock size={12} /> : null}{c.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="form-actions">
                  <button type="submit" className="button primary" disabled={busy}>
                    <Check size={15} />Simpan Pengaturan Jadwal
                  </button>
                </div>
              </form>
            </section>
          )}

          <section className="card">
            <div className="card-heading">
              <div>
                <h2>Ekstrakurikuler dari Dapodik</h2>
                <p>Kegiatan semester aktif untuk menu wali kelas. Perbarui melalui Ambil Data Dapodik.</p>
              </div>
              <span className="badge blue">{ekskulList.length} kegiatan</span>
            </div>
            <div className="form-panel stack" style={{ gap: 12 }}>
              {!ekskulList.length && <p className="muted">Belum ada kegiatan Dapodik untuk semester ini.</p>}
              <div className="button-group" style={{ flexWrap: "wrap" }}>
                {ekskulList.map(item => (
                  <span key={item} className="badge neutral" style={{ padding: "6px 10px", gap: 8 }}>
                    <Award size={12} />{item}
                  </span>
                ))}
              </div>
            </div>
          </section>

          {isAdminOnly && <section className="card" style={{ marginTop: 18 }}>
            <div className="card-heading">
              <div>
                <h2>Penugasan Pembina Ekstrakurikuler</h2>
                <p>Tentukan tutor/pembina yang boleh menginput nilai/kegiatan ekstrakurikuler. Wali kelas tetap dapat menginput ekstrakurikuler rombelnya.</p>
              </div>
              <span className="badge blue">{ekskulAssignments.filter(a => a.semester === data.institution.semester).length} penugasan</span>
            </div>
            <div className="form-panel stack" style={{ gap: 12 }}>
              <div className="grid two">
                <label>
                  <span className="label">Pembina</span>
                  <select value={coachUserId} onChange={e => setCoachUserId(e.target.value)}>
                    <option value="">Pilih akun...</option>
                    {data.users.filter(u => u.active && ["tutor", "wali", "kepala"].includes(u.role)).map(u => (
                      <option key={u.id} value={u.id}>{u.name} ({({admin:"Admin",operator:"Operator",tutor:"Tutor",wali:"Wali Kelas",kepala:"Kepala PKBM",siswa:"Siswa"} as Record<string,string>)[u.role] || u.role})</option>
                    ))}
                  </select>
                </label>
                <label>
                  <span className="label">Kegiatan ekstrakurikuler</span>
                  <select value={coachActivity} onChange={e => setCoachActivity(e.target.value)} disabled={!ekskulList.length}>
                    <option value="">{ekskulList.length ? "Pilih kegiatan..." : "Ambil data ekstrakurikuler dari Dapodik dulu"}</option>
                    {ekskulList.map(item => <option key={item} value={item}>{item}</option>)}
                  </select>
                </label>
              </div>
              <div className="button-group">
                <button type="button" className="button primary" disabled={busy || !coachUserId || !coachActivity} onClick={() => void onAct({ action: "save", kind: "extracurricularAssignments", record: { userId: coachUserId, activity: coachActivity, semester: data.institution.semester } }, "Penugasan pembina ekstrakurikuler disimpan.").then(ok => { if (ok) { setCoachUserId(""); setCoachActivity(""); } })}><Plus size={15} />Tambah pembina</button>
              </div>
              <div className="table-scroll">
                <table className="responsive-table">
                  <thead><tr><th>Pembina</th><th>Kegiatan</th><th>Semester</th><th /></tr></thead>
                  <tbody>
                    {ekskulAssignments.filter(a => a.semester === data.institution.semester).map(a => {
                      const u = data.users.find(x => x.id === a.userId);
                      return (
                        <tr key={a.id}>
                          <td data-label="Pembina"><strong>{u?.name || "Akun tidak ditemukan"}</strong></td>
                          <td data-label="Kegiatan">{a.activity}</td>
                          <td data-label="Semester">{a.semester}</td>
                          <td data-label="Aksi"><button type="button" className="icon-button danger-icon" title="Hapus penugasan" disabled={busy} onClick={() => void onAct({ action: "delete", kind: "extracurricularAssignments", id: a.id }, "Penugasan pembina dihapus.")}><Trash2 size={15} /></button></td>
                        </tr>
                      );
                    })}
                    {!ekskulAssignments.filter(a => a.semester === data.institution.semester).length && <tr><td colSpan={4} className="muted">Belum ada penugasan pembina ekstrakurikuler.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          </section>}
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
                <div className="button-group" style={{ flexWrap: "wrap" }}>
                  <a className="button primary" href="/api/backup">
                    <ArrowDownToLine size={16} />Backup SQLite (.sqlite)
                  </a>
                  <a className="button secondary" href="/api/backup?format=model">
                    <Database size={16} />Backup Model Portabel (.json)
                  </a>
                  <a className="button secondary" href="/api/backup?format=postgres">
                    <HardDriveDownload size={16} />Ekspor Dump PostgreSQL (.sql)
                  </a>
                  <a className="button secondary" href="/api/backup?format=erapor-compat">
                    <CheckCircle2 size={16} />Paket Kompatibel e-Rapor (.json)
                  </a>
                </div>
                <small className="muted">
                  <strong>Migrasi PostgreSQL:</strong> Unduh <code>.sql</code> (atau jalankan <code>npm run export:pg</code>), lalu terapkan ke server PostgreSQL 15+ dengan <code>psql &quot;$DATABASE_URL&quot; -f eraporpk-postgres-TANGGAL.sql</code>. Paket kompatibel e-Rapor memakai kaidah <code>semester_id</code> &amp; pemetaan Dapodik (bukan aplikasi resmi pemerintah).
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
                      <strong>Pilih Berkas Backup (.sqlite / .db / .json)</strong>
                      <small>Mendukung backup SQLite biner maupun Backup Model Portabel (.json) terverifikasi SHA-256. Salinan pengaman disimpan otomatis sebelum menimpa data.</small>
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
                        accept=".sqlite,.db,.json"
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
      )}
    </div>
  );
}
