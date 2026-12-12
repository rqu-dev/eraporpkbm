"use client";
import { useEffect, useState } from "react";
import { BookMarked, BookOpen, Check, CheckCheck, CheckCircle2, Database, Download, GraduationCap, LoaderCircle, Pencil, RefreshCw, ShieldCheck, Trash2, TriangleAlert, Users, Wifi, X } from "lucide-react";
import type { Boot } from "@/lib/types";
import { confirmAction } from "./alpine-dialog";

type SyncTaskKind = "test" | "stage" | "commit" | "sync-gtk-titles" | "sync-profile" | "sync-subjects" | "dictionary";

const TASK_STEPS: Record<SyncTaskKind, { title: string; steps: string[] }> = {
  test: {
    title: "Menguji Koneksi Web Service Dapodik",
    steps: ["Menghubungi server Dapodik", "Memverifikasi token Bearer & NPSN", "Menerima profil PKBM"]
  },
  stage: {
    title: "Menarik Data dari Web Service Dapodik",
    steps: [
      "Menarik profil sekolah & data GTK (gelar depan/belakang)",
      "Menarik rombongan belajar & menggabungkan Mapel Pilihan",
      "Menarik data warga belajar & relasi pembelajaran",
      "Menyusun pratinjau perubahan (staging)"
    ]
  },
  commit: {
    title: "Menerapkan Data Sinkronisasi ke Database",
    steps: [
      "Menyelaraskan akun GTK & gelar akademik",
      "Memperbarui rombel, warga belajar & profil PKBM",
      "Menyinkronkan mata pelajaran & penugasan tutor",
      "Menyelesaikan transaksi & mencatat log audit"
    ]
  },
  "sync-gtk-titles": {
    title: "Menyinkronkan Gelar GTK & Kepala PKBM",
    steps: ["Menarik data GTK & riwayat pendidikan dari Dapodik", "Menormalisasi gelar depan & gelar terakhir", "Memperbarui akun & profil Kepala PKBM"]
  },
  "sync-profile": {
    title: "Menyinkronkan Profil & Kepala PKBM",
    steps: ["Menarik data sekolah & kepala dari Dapodik", "Memperbarui identitas lembaga & kota/kabupaten"]
  },
  "sync-subjects": {
    title: "Menyinkronkan Mata Pelajaran dari Pembelajaran",
    steps: ["Membaca relasi pembelajaran rombel", "Mengelompokkan Mapel Umum & Pilihan", "Menautkan penugasan tutor"]
  },
  dictionary: {
    title: "Memperbarui Kamus Mata Pelajaran Nasional",
    steps: ["Menarik referensi getMataPelajaran", "Menyimpan kamus referensi lokal"]
  }
};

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
  void className;
  const hasConnection = Boolean(data.connection.url);
  const isConnected = Boolean(hasConnection && data.connection.checkedAt && !data.connection.status.toLowerCase().includes("gagal"));
  const [editing, setEditing] = useState(!hasConnection);
  const [pullMode, setPullMode] = useState<"semester" | "all">(data.connection.mode === "all" ? "all" : "semester");
  const [activeTask, setActiveTask] = useState<SyncTaskKind | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [progressPct, setProgressPct] = useState(0);
  const [lastResult, setLastResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [showDiffTable, setShowDiffTable] = useState(false);

  const coverageCounts = data.staged?.counts || data.connection.lastCounts || {};
  const hasPull = Boolean(data.staged || data.connection.lastSync);

  // Animasi progres langkah demi langkah selama proses tarik/terapkan berlangsung
  useEffect(() => {
    if (!activeTask) return;
    const totalSteps = TASK_STEPS[activeTask].steps.length;
    setStepIndex(0);
    setProgressPct(16);
    const timer = setInterval(() => {
      setStepIndex(prev => (prev < totalSteps - 1 ? prev + 1 : prev));
      setProgressPct(prev => {
        if (prev >= 92) return 92;
        return Math.min(92, prev + Math.max(8, Math.round((92 - prev) * 0.35)));
      });
    }, 650);
    return () => clearInterval(timer);
  }, [activeTask]);

  async function runTask(kind: SyncTaskKind, payload: Record<string, unknown>, successMsg: string) {
    setLastResult(null);
    setActiveTask(kind);
    const ok = await onAct(payload, successMsg);
    if (ok) {
      setStepIndex(TASK_STEPS[kind].steps.length);
      setProgressPct(100);
      setLastResult({ ok: true, text: successMsg });
      setTimeout(() => {
        setActiveTask(null);
        setProgressPct(0);
      }, 650);
    } else {
      setActiveTask(null);
      setProgressPct(0);
      setLastResult({ ok: false, text: "Proses dihentikan. Periksa pesan kesalahan atau koneksi Web Service Dapodik." });
    }
    return ok;
  }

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
    const msg = alsoTest ? "Koneksi disimpan dan tes Web Service Dapodik berhasil." : "Konfigurasi koneksi Dapodik disimpan.";
    const ok = alsoTest ? await runTask("test", payload, msg) : await onAct(payload, msg);
    if (ok) setEditing(false);
  }

  // Status 3 tahap alur utama
  const step1Done = isConnected;
  const step2Done = Boolean(data.staged || data.connection.lastSync);
  const step3Done = Boolean(data.connection.lastSync && !data.staged);

  return (
    <div className="stack">
      {/* 1. KONEKSI RINGKAS */}
      <section className="card">
        <div className="card-heading">
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span className={`metric-icon ${isConnected ? "green" : "amber"}`} style={{ width: 40, height: 40, flexShrink: 0 }}>
              <Wifi size={19} />
            </span>
            <div>
              <h2 style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                Web Service Dapodik
                <span className={`badge ${isConnected ? "green" : "amber"}`}>{data.connection.status}</span>
              </h2>
              <p>
                {hasConnection ? (
                  <>
                    <code>{data.connection.url}</code> · NPSN <strong>{data.connection.npsn || data.institution.npsn || "—"}</strong> · Sinkron terakhir: {formatDate(data.connection.lastSync)}
                  </>
                ) : (
                  "Hubungkan URL Web Service lokal Dapodik dan token untuk mulai menarik data."
                )}
              </p>
            </div>
          </div>

          <div className="button-group">
            {hasConnection && (
              <button
                type="button"
                className="button secondary"
                disabled={busy}
                onClick={() => void runTask(
                  "test",
                  { action: "dapodik", operation: "test", url: data.connection.url, npsn: data.connection.npsn || data.institution.npsn, mode: "test" },
                  "Tes koneksi Web Service Dapodik berhasil."
                )}
              >
                <RefreshCw size={14} className={activeTask === "test" ? "spin" : ""} />Tes Koneksi
              </button>
            )}
            <button type="button" className="button secondary" disabled={busy} onClick={() => setEditing(v => !v)}>
              <Pencil size={14} />{editing ? "Tutup Form" : hasConnection ? "Ubah Koneksi" : "Atur Koneksi"}
            </button>
            {hasConnection && (
              <button
                type="button"
                className="icon-button danger-icon"
                title="Hapus koneksi Dapodik"
                aria-label="Hapus koneksi Dapodik"
                disabled={busy}
                onClick={async () => {
                  if (await confirmAction({
                    title: "Hapus Koneksi Web Service Dapodik?",
                    description: "URL koneksi dan token Web Service yang tersimpan di server akan dihapus. Data akademik yang sudah disinkronkan tetap aman.",
                    detail: `${data.connection.name || "e-Rapor"} · ${data.connection.url}`,
                    variant: "danger",
                    icon: "delete",
                    confirmText: "Hapus Koneksi"
                  })) {
                    const ok = await onAct({ action: "dapodik", operation: "delete-connection" }, "Koneksi Dapodik dihapus.");
                    if (ok) setEditing(true);
                  }
                }}
              >
                <Trash2 size={15} />
              </button>
            )}
          </div>
        </div>

        {editing && (
          <form className="form-panel stack" style={{ borderTop: "1px solid var(--border)" }} onSubmit={e => void saveConnection(e, true)}>
            <div className="form-grid">
              <label>
                Nama Koneksi
                <input name="name" defaultValue={data.connection.name || "e-Rapor"} placeholder="e-Rapor PKBM" required />
              </label>
              <label>
                URL Web Service Dapodik
                <input name="url" type="url" required defaultValue={data.connection.url || "http://localhost:5774/WebService"} placeholder="http://localhost:5774/WebService" />
              </label>
              <label>
                NPSN Sekolah
                <input name="npsn" required defaultValue={data.connection.npsn || data.institution.npsn} placeholder="NPSN pada Dapodik" />
              </label>
              <label>
                Token Web Service
                <input name="token" type="password" autoComplete="new-password" placeholder={data.connection.hasToken ? "Tersimpan · kosongkan bila tidak diubah" : "Salin token dari Web Service Dapodik"} />
              </label>
            </div>
            <div className="bulk-save-bar" style={{ padding: "8px 0 0" }}>
              <span className="muted"><ShieldCheck size={14} style={{ verticalAlign: "-2px" }} /> Token disimpan aman di server.</span>
              <div className="button-group">
                {hasConnection && (
                  <button type="button" className="button secondary" disabled={busy} onClick={() => setEditing(false)}>
                    Batal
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
                  <Check size={14} />Simpan
                </button>
                <button type="submit" className="button primary" disabled={busy}>
                  <RefreshCw size={14} className={busy ? "spin" : ""} />Simpan &amp; Tes
                </button>
              </div>
            </div>
          </form>
        )}
      </section>

      {/* 2. TARIK DATA & PROGRES SINKRONISASI */}
      <section className="card">
        <div className="card-heading">
          <div>
            <h2>Tarik &amp; Sinkronisasi Data Dapodik</h2>
            <p>Alur 3 langkah aman · data lokal, nilai, dan arsip rapor tidak pernah terhapus</p>
          </div>
          <div className="button-group">
            <select aria-label="Mode penarikan" className="role-switcher" value={pullMode} onChange={e => setPullMode(e.target.value as "semester" | "all")}>
              <option value="semester">Semester Aktif ({semester})</option>
              <option value="all">Semua Semester</option>
            </select>
            <button
              type="button"
              className="button primary"
              disabled={busy || !hasConnection}
              onClick={() => void runTask(
                "stage",
                { action: "dapodik", operation: "stage", url: data.connection.url, npsn: data.connection.npsn || data.institution.npsn, mode: pullMode },
                "Data Dapodik berhasil ditarik ke pratinjau. Klik Terapkan Data untuk menyimpan."
              )}
            >
              {activeTask === "stage" ? <LoaderCircle size={15} className="spin" /> : <Download size={15} />}
              {activeTask === "stage" ? "Menarik Data…" : "Tarik Data Dapodik"}
            </button>
          </div>
        </div>

        <div className="form-panel stack" style={{ gap: 16 }}>
          {/* Stepper 3 Langkah */}
          <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))" }}>
            {[
              { no: 1, title: "1. Koneksi Dapodik", sub: step1Done ? "Web Service terhubung" : "Atur URL & token", done: step1Done, active: activeTask === "test" },
              { no: 2, title: "2. Tarik Data (Staging)", sub: data.staged ? "Pratinjau siap ditinjau" : step2Done ? "Data sudah ditarik" : "Klik Tarik Data Dapodik", done: step2Done, active: activeTask === "stage" },
              { no: 3, title: "3. Terapkan ke e-Rapor", sub: step3Done ? `Sinkron ${formatDate(data.connection.lastSync)}` : data.staged ? "Menunggu klik Terapkan" : "Belum diterapkan", done: step3Done, active: activeTask === "commit" }
            ].map(st => (
              <div
                key={st.no}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "11px 13px",
                  borderRadius: 11,
                  border: `1px solid ${st.active ? "var(--primary)" : st.done ? "color-mix(in srgb, var(--green, #16a34a) 40%, var(--border))" : "var(--border)"}`,
                  background: st.active ? "var(--primary-soft)" : "var(--surface-alt)"
                }}
              >
                <span
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: "50%",
                    display: "grid",
                    placeItems: "center",
                    fontSize: 12,
                    fontWeight: 700,
                    flexShrink: 0,
                    background: st.active ? "var(--primary)" : st.done ? "var(--green, #16a34a)" : "var(--border)",
                    color: st.active || st.done ? "#fff" : "var(--muted)"
                  }}
                >
                  {st.active ? <LoaderCircle size={14} className="spin" /> : st.done ? <Check size={14} /> : st.no}
                </span>
                <div style={{ minWidth: 0 }}>
                  <strong style={{ display: "block", fontSize: 12.5 }}>{st.title}</strong>
                  <small className="muted" style={{ display: "block", fontSize: 11.5 }}>{st.sub}</small>
                </div>
              </div>
            ))}
          </div>

          {/* Panel Progres Aktif Real-Time */}
          {activeTask && (
            <div style={{ padding: "14px 16px", borderRadius: 12, border: "1px solid var(--primary)", background: "var(--primary-soft)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8, gap: 10 }}>
                <strong style={{ fontSize: 13.5, display: "flex", alignItems: "center", gap: 8, color: "var(--primary)" }}>
                  <LoaderCircle size={16} className="spin" />{TASK_STEPS[activeTask].title}
                </strong>
                <strong style={{ fontSize: 13, color: "var(--primary)" }}>{progressPct}%</strong>
              </div>
              <div className="progress-track" style={{ height: 8, marginBottom: 12 }}>
                <span style={{ width: `${progressPct}%`, transition: "width .35s ease" }} />
              </div>
              <div style={{ display: "grid", gap: 6 }}>
                {TASK_STEPS[activeTask].steps.map((label, idx) => {
                  const done = idx < stepIndex || progressPct === 100;
                  const current = idx === stepIndex && progressPct < 100;
                  return (
                    <div key={label} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, color: done ? "var(--green)" : current ? "var(--text)" : "var(--muted)", fontWeight: current ? 600 : 400 }}>
                      {done ? <CheckCircle2 size={14} /> : current ? <LoaderCircle size={14} className="spin" /> : <span style={{ width: 14, textAlign: "center" }}>•</span>}
                      <span>{label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Notifikasi Hasil Terakhir */}
          {!activeTask && lastResult && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
                padding: "10px 14px",
                borderRadius: 10,
                border: `1px solid ${lastResult.ok ? "color-mix(in srgb, var(--green) 35%, var(--border))" : "color-mix(in srgb, #dc2626 35%, var(--border))"}`,
                background: lastResult.ok ? "color-mix(in srgb, var(--green) 10%, var(--surface))" : "color-mix(in srgb, #dc2626 10%, var(--surface))",
                color: lastResult.ok ? "var(--green)" : "#dc2626",
                fontSize: 13
              }}
            >
              <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                {lastResult.ok ? <CheckCircle2 size={16} /> : <TriangleAlert size={16} />}
                {lastResult.text}
              </span>
              <button type="button" className="icon-button" aria-label="Tutup" onClick={() => setLastResult(null)}>
                <X size={14} />
              </button>
            </div>
          )}

          {/* 6 KPI Ringkas Hasil Tarikan */}
          <div className="dapodik-kpi-grid">
            <div className="dapodik-kpi">
              <span className="round-icon blue"><GraduationCap size={16} /></span>
              <div><strong>{hasPull ? 1 : "—"}</strong><small>Sekolah</small></div>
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
              <div><strong>{hasPull ? (coverageCounts.eks ?? "—") : "—"}</strong><small>Ekskul</small></div>
            </div>
          </div>

          {/* Sinkronisasi Parsial Cepat */}
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, paddingTop: 10, borderTop: "1px dashed var(--border)" }}>
            <small className="muted" style={{ fontWeight: 600 }}>Sinkron cepat:</small>
            <button
              type="button"
              className="button tiny secondary"
              disabled={busy || !hasConnection}
              onClick={() => void runTask("sync-gtk-titles", { action: "dapodik", operation: "sync-gtk-titles" }, "Gelar depan & belakang GTK serta Kepala PKBM diperbarui.")}
            >
              <Users size={13} />Gelar GTK
            </button>
            <button
              type="button"
              className="button tiny secondary"
              disabled={busy || !hasConnection}
              onClick={() => void runTask("sync-profile", { action: "dapodik", operation: "sync-profile" }, "Profil sekolah & Kepala PKBM diperbarui.")}
            >
              <GraduationCap size={13} />Profil &amp; Kepala
            </button>
            <button
              type="button"
              className="button tiny secondary"
              disabled={busy}
              onClick={() => void runTask("sync-subjects", { action: "dapodik", operation: "sync-subjects" }, "Mata pelajaran & penugasan diperbarui dari pembelajaran Dapodik.")}
            >
              <BookOpen size={13} />Mapel Pembelajaran
            </button>
            <button
              type="button"
              className="button tiny secondary"
              disabled={busy || !hasConnection}
              onClick={() => void runTask("dictionary", { action: "dapodik", operation: "dictionary" }, "Kamus mata pelajaran nasional diperbarui.")}
            >
              <BookMarked size={13} />Kamus Mapel
            </button>
          </div>
        </div>
      </section>

      {/* 3. PRATINJAU STAGING (hanya muncul bila ada data menunggu diterapkan) */}
      {data.staged && (
        <section className="card staging-card">
          <div className="card-heading">
            <div>
              <h2>Pratinjau Data Siap Diterapkan</h2>
              <p>Ditarik {formatDate(data.staged.at)} · tinjau ringkasan perubahan sebelum diterapkan</p>
            </div>
            <div className="button-group">
              <button type="button" className="button secondary" disabled={busy} onClick={() => void onAct({ action: "dapodik", operation: "clear-stage" }, "Pratinjau data dibatalkan.")}>
                <X size={14} />Batalkan
              </button>
              <button
                type="button"
                className="button primary"
                disabled={busy || (data.staged.diff?.conflictCount || 0) > 0}
                onClick={() => void runTask("commit", { action: "dapodik", operation: "commit", stageId: data.staged!.id }, "Sinkronisasi Dapodik selesai diterapkan ke database.")}
              >
                {activeTask === "commit" ? <LoaderCircle size={15} className="spin" /> : <CheckCheck size={16} />}
                {activeTask === "commit" ? "Menerapkan…" : "Terapkan Data Sinkronisasi"}
              </button>
            </div>
          </div>

          {data.staged.diff && (
            <div className="form-panel stack" style={{ gap: 12 }}>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                <div className="button-group">
                  <span className="badge blue">{data.staged.diff.newCount} baru</span>
                  <span className="badge amber">{data.staged.diff.updatedCount} berubah</span>
                  <span className="badge neutral">{data.staged.diff.unchangedCount} tetap</span>
                  {data.staged.diff.conflictCount > 0 && <span className="badge amber">{data.staged.diff.conflictCount} konflik</span>}
                </div>
                {data.staged.diff.items.length > 0 && (
                  <button type="button" className="text-button" onClick={() => setShowDiffTable(v => !v)}>
                    {showDiffTable ? "Sembunyikan rincian" : `Lihat rincian (${data.staged.diff.items.length})`}
                  </button>
                )}
              </div>

              {showDiffTable && data.staged.diff.items.length > 0 && (
                <div className="table-scroll">
                  <table className="responsive-table ta-table">
                    <thead><tr><th>Entitas</th><th>Nama</th><th>Status</th><th>Perubahan</th></tr></thead>
                    <tbody>
                      {data.staged.diff.items.map((item, idx) => (
                        <tr key={`${item.entity}-${item.id}-${idx}`}>
                          <td data-label="Entitas">{{ classrooms: "Rombel", students: "Warga belajar", gtk: "GTK" }[item.entity]}</td>
                          <td data-label="Nama"><strong>{item.name}</strong></td>
                          <td data-label="Status">
                            <span className={`badge ${item.status === "conflict" ? "amber" : item.status === "new" ? "blue" : item.status === "updated" ? "green" : "purple"}`}>
                              {{ new: "Baru", updated: "Diperbarui", missing: "Dipertahankan", conflict: "Konflik" }[item.status]}
                            </span>
                          </td>
                          <td data-label="Perubahan" className="description-cell">{item.note || item.changes?.map(c => `${c.label}: ${c.before} → ${c.after}`).join(" · ") || "Data baru"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
          {data.staged.warnings?.map(w => <div className="field-note" style={{ margin: "0 18px 14px" }} key={w}><TriangleAlert size={14} />{w}</div>)}
        </section>
      )}

      {/* Matriks Kemampuan & Gate Kompatibilitas v1.1 */}
      <section className="card">
        <div className="card-heading">
          <div>
            <h2>Matriks Kemampuan &amp; Gate Kompatibilitas (v1.1)</h2>
            <p>Status aktual kontrak Web Service lokal PKBM (Paket B &amp; C). Tidak ada klaim sinkronisasi pusat otomatis.</p>
          </div>
          <span className={`badge ${step1Done ? "blue" : "neutral"}`}>
            {step1Done ? "Web Service Lokal Terhubung" : "Gate G0 · Belum Diuji"}
          </span>
        </div>
        <div className="table-scroll">
          <table className="responsive-table ta-table">
            <thead>
              <tr>
                <th>Operasi Integrasi</th>
                <th>Status</th>
                <th>Keterangan &amp; Batas Dukungan</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td data-label="Operasi"><strong>Baca Master (Satdik, GTK, PD, Rombel)</strong></td>
                <td data-label="Status">
                  <span className={`badge ${step1Done ? "green" : "neutral"}`}>{step1Done ? "Didukung (Teruji)" : "Belum Diuji"}</span>
                </td>
                <td data-label="Keterangan">Menggunakan staging &amp; pratinjau diff per-field; tidak menghapus rapor final.</td>
              </tr>
              <tr>
                <td data-label="Operasi"><strong>Baca Pembelajaran &amp; Referensi Mapel</strong></td>
                <td data-label="Status">
                  <span className={`badge ${step2Done ? "green" : "neutral"}`}>{step2Done ? "Didukung (Teruji)" : "Belum Diuji"}</span>
                </td>
                <td data-label="Keterangan">Pemetaan ID mapel Dapodik &amp; konsolidasi rombel pilihan per paket.</td>
              </tr>
              <tr>
                <td data-label="Operasi"><strong>Kirim Nilai Rapor Lokal (per Paket B/C)</strong></td>
                <td data-label="Status">
                  <span className="badge amber">Perlu UAT per Instalasi</span>
                </td>
                <td data-label="Keterangan">Wajib rapor terbit, validasi cakupan paket di server, pratinjau &amp; konfirmasi admin.</td>
              </tr>
              <tr>
                <td data-label="Operasi"><strong>Sinkronisasi ke Dapodik Pusat</strong></td>
                <td data-label="Status">
                  <span className="badge neutral">Manual via Aplikasi Dapodik</span>
                </td>
                <td data-label="Keterangan">Dilakukan operator di aplikasi Dapodik resmi lalu dicatat konfirmasinya secara terpisah.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
