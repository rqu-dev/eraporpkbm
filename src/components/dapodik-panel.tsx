"use client";
import { useEffect, useState } from "react";
import { BookMarked, BookOpen, Check, CheckCheck, CheckCircle2, Database, Download, GraduationCap, LoaderCircle, Pencil, RefreshCw, ShieldCheck, Trash2, TriangleAlert, Users, Wifi, X } from "lucide-react";
import type { Boot } from "@/lib/types";
import { confirmAction } from "./alpine-dialog";

type SyncTaskKind = "test" | "stage" | "commit" | "sync-gtk-titles" | "sync-profile" | "sync-subjects" | "dictionary";

const TASK_STEPS: Record<SyncTaskKind, { title: string; steps: string[] }> = {
  test: {
    title: "Menguji Koneksi Ambil Data Dapodik",
    steps: ["Menghubungi server Dapodik", "Memverifikasi token Bearer & NPSN", "Menerima profil PKBM"]
  },
  stage: {
    title: "Menarik Data dari Ambil Data Dapodik",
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
  const [showSuccess, setShowSuccess] = useState<string | null>(null);
  const [appHost, setAppHost] = useState("?");
  useEffect(() => { setAppHost(window.location.host || "?"); }, []);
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
      if (/login sukses/i.test(successMsg) || (kind === "test" && ok)) setShowSuccess(successMsg);
      setTimeout(() => {
        setActiveTask(null);
        setProgressPct(0);
      }, 650);
    } else {
      setActiveTask(null);
      setProgressPct(0);
      setLastResult({ ok: false, text: "Proses dihentikan. Periksa pesan kesalahan atau koneksi Ambil Data Dapodik." });
    }
    return ok;
  }

  async function saveConnection(e: React.FormEvent<HTMLFormElement>, alsoTest: boolean) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const payload = {
      action: "dapodik",
      operation: alsoTest ? "test" : "save-config",
      name: String(fd.get("name") || "eRaporPK"),
      url: String(fd.get("url") || ""),
      npsn: String(fd.get("npsn") || ""),
      token: String(fd.get("token") || ""),
      mode: pullMode
    };
    const msg = alsoTest ? "Sukses. Login Sukses, Silahkan klik OK untuk akses halaman utama eRaporPK." : "Konfigurasi koneksi Dapodik disimpan.";
    const ok = alsoTest ? await runTask("test", payload, msg) : await onAct(payload, msg);
    if (ok) setEditing(false);
  }

  // Status 3 tahap alur utama
  const step1Done = isConnected;
  const step2Done = Boolean(data.staged || data.connection.lastSync);
  const step3Done = Boolean(data.connection.lastSync && !data.staged);

  return (
    <div className="stack">
      {showSuccess && (
        <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Sukses" onClick={(e) => { if (e.target === e.currentTarget) setShowSuccess(null); }}>
          <div className="modal" style={{ maxWidth: 400, borderRadius: 20, padding: 0, overflow: "hidden" }}>
            <div style={{ padding: "28px 24px 20px", textAlign: "center" }}>
              <div style={{ width: 56, height: 56, borderRadius: 16, background: "#ecfdf5", color: "#16a34a", display: "inline-flex", alignItems: "center", justifyContent: "center", marginBottom: 14 }}>
                <CheckCircle2 size={28} />
              </div>
              <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: "var(--text)" }}>Berhasil Terhubung</h2>
              <p style={{ margin: "10px 0 0", lineHeight: 1.7, fontSize: 13, color: "var(--muted)" }}>Login Dapodik berhasil. Silakan lanjut ke halaman utama eRaporPK.</p>
            </div>
            <div style={{ padding: "0 24px 24px" }}>
              <button type="button" className="button primary" style={{ width: "100%", justifyContent: "center", borderRadius: 12, padding: "11px 16px" }} onClick={() => setShowSuccess(null)}>OK</button>
            </div>
          </div>
        </div>
      )}
      {/* 1. KONEKSI RINGKAS */}
      <section className="card">
        <div className="card-heading">
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span className={`metric-icon ${isConnected ? "green" : "red"}`} style={{ width: 40, height: 40, flexShrink: 0, ...(!isConnected ? { background: "#fef2f2", color: "#dc2626" } : {}) }}>
              <Wifi size={19} />
            </span>
            <div>
              <h2 style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                Ambil Data Dapodik
                <span className={`badge ${isConnected ? "green" : "red"}`} style={!isConnected ? { background: "#fef2f2", color: "#dc2626", borderColor: "#fecaca" } : undefined}>{isConnected ? data.connection.status : "Tidak terhubung dapodik lokal"}</span>
              </h2>
              <p>
                {hasConnection ? (
                  <>
                    <code>{(data.connection.url || "").replace(/^https?:\/\//i, "").replace(/\/WebService\/?$/i, "").replace(/\/+$/, "") || data.connection.url}</code> · NPSN <strong>{data.connection.npsn || data.institution.npsn || "—"}</strong> · Sinkron terakhir: {formatDate(data.connection.lastSync)}
                  </>
                ) : (
                  <span style={{ color: "var(--danger, #dc2626)" }}>Tidak terhubung dapodik lokal.</span>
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
                  "Sukses. Login Sukses, Silahkan klik OK untuk akses halaman utama eRaporPK."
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
                    title: "Hapus Koneksi Ambil Data Dapodik?",
                    description: "URL koneksi dan token Web Service yang tersimpan di server akan dihapus. Data akademik yang sudah disinkronkan tetap aman.",
                    detail: `${data.connection.name || "eRaporPK"} · ${(data.connection.url || "").replace(/^https?:\/\//i, "").replace(/\/WebService\/?$/i, "").replace(/\/+$/, "") || data.connection.url}`,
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
                <input name="name" defaultValue={data.connection.name || "eRaporPK"} placeholder="eRaporPK" required />
              </label>
              <label>
                URL Ambil Data Dapodik
                <input name="url" type="url" required defaultValue={(data.connection.url || "http://localhost:5774").replace(/\/WebService\/?$/i, "")} placeholder="http://localhost:5774" />
              </label>
              <label>
                NPSN Sekolah
                <input name="npsn" required defaultValue={data.connection.npsn || data.institution.npsn} placeholder="NPSN pada Dapodik" />
              </label>
              <label>
                Token Web Service
                <input name="token" type="password" autoComplete="new-password" placeholder={data.connection.hasToken ? "Tersimpan · kosongkan bila tidak diubah" : "Salin token dari Ambil Data Dapodik"} />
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
              {activeTask === "stage" ? "Menarik Data…" : "Ambil Data Dapodik"}
            </button>
          </div>
        </div>

        <div className="form-panel stack" style={{ gap: 16 }}>
          {/* Stepper 3 Langkah */}
          <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))" }}>
            {[
              { no: 1, title: "1. Koneksi Dapodik", sub: step1Done ? "Web Service terhubung" : "Atur URL & token", done: step1Done, active: activeTask === "test" },
              { no: 2, title: "2. Tarik Data (Staging)", sub: data.staged ? "Pratinjau siap ditinjau" : step2Done ? "Data sudah ditarik" : "Klik Ambil Data Dapodik", done: step2Done, active: activeTask === "stage" },
              { no: 3, title: "3. Terapkan ke eRaporPK", sub: step3Done ? `Sinkron ${formatDate(data.connection.lastSync)}` : data.staged ? "Menunggu klik Terapkan" : "Belum diterapkan", done: step3Done, active: activeTask === "commit" }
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

          {data.staged.diff && (() => {
            const items = data.staged.diff!.items || [];
            const groups = ([
              { key: "classrooms", label: "Rombel" },
              { key: "students", label: "Warga Belajar" },
              { key: "gtk", label: "GTK" }
            ] as const).map(g => {
              const gItems = items.filter(i => i.entity === g.key);
              const baru = gItems.filter(i => i.status === "new").length;
              const berubah = gItems.filter(i => i.status === "updated").length;
              const konflik = gItems.filter(i => i.status === "conflict").length;
              const total = Number((data.staged?.counts as any)?.[g.key] ?? gItems.length) || 0;
              const tetap = Math.max(0, total - baru - berubah - konflik);
              return { ...g, total, baru, berubah, tetap, konflik };
            }).filter(g => g.total > 0 || g.baru > 0 || g.berubah > 0 || g.konflik > 0);
            return (
            <div className="form-panel stack" style={{ gap: 12 }}>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                <div className="button-group">
                  <span className="badge blue">{data.staged!.diff!.newCount} baru</span>
                  <span className="badge amber">{data.staged!.diff!.updatedCount} berubah</span>
                  <span className="badge neutral">{data.staged!.diff!.unchangedCount} tetap</span>
                  {data.staged!.diff!.conflictCount > 0 && <span className="badge amber">{data.staged!.diff!.conflictCount} konflik</span>}
                </div>
                {data.staged!.diff!.items.length > 0 && (
                  <button type="button" className="text-button" onClick={() => setShowDiffTable(v => !v)}>
                    {showDiffTable ? "Sembunyikan rincian" : `Lihat rincian (${data.staged!.diff!.items.length})`}
                  </button>
                )}
              </div>

              {groups.length > 0 && (
                <div className="table-scroll">
                  <table className="responsive-table ta-table">
                    <thead>
                      <tr>
                        <th>Data</th>
                        <th style={{ textAlign: "center" }}>Baru</th>
                        <th style={{ textAlign: "center" }}>Berubah</th>
                        <th style={{ textAlign: "center" }}>Tetap</th>
                        <th style={{ textAlign: "center" }}>Konflik</th>
                        <th style={{ textAlign: "center" }}>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {groups.map(g => (
                        <tr key={g.key}>
                          <td data-label="Data"><strong>{g.label}</strong></td>
                          <td data-label="Baru" style={{ textAlign: "center" }}>{g.baru > 0 ? <span className="badge blue">{g.baru}</span> : <span className="muted">0</span>}</td>
                          <td data-label="Berubah" style={{ textAlign: "center" }}>{g.berubah > 0 ? <span className="badge amber">{g.berubah}</span> : <span className="muted">0</span>}</td>
                          <td data-label="Tetap" style={{ textAlign: "center" }}>{g.tetap > 0 ? <span className="badge neutral">{g.tetap}</span> : <span className="muted">0</span>}</td>
                          <td data-label="Konflik" style={{ textAlign: "center" }}>{g.konflik > 0 ? <span className="badge amber">{g.konflik}</span> : <span className="muted">0</span>}</td>
                          <td data-label="Total" style={{ textAlign: "center" }}><strong>{g.total}</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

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
            );
          })()}
          {data.staged.warnings?.map(w => <div className="field-note" style={{ margin: "0 18px 14px" }} key={w}><TriangleAlert size={14} />{w}</div>)}
        </section>
      )}

      {/* Data Tersinkron eRaporPK <-> Dapodik */}
      <section className="card">
        <div className="card-heading">
          <div>
            <h2>Data Tersinkron eRaporPK &amp; Dapodik</h2>
            <p>Data yang ditarik dari Dapodik lokal lalu diterapkan ke eRaporPK. Pilih data yang ingin diperbarui. Data lokal/nilai/rapor final tidak dihapus.</p>
          </div>
          <span className={`badge ${step1Done ? "green" : "neutral"}`}>{step1Done ? "Terhubung" : "Belum terhubung"}</span>
        </div>
        <div className="table-scroll">
          <table className="responsive-table ta-table">
            <thead>
              <tr>
                <th>Data Dapodik</th>
                <th>Data eRaporPK</th>
                <th>Status</th>
                <th style={{ textAlign: "right" }}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td data-label="Data Dapodik"><strong>Semester</strong><small className="cell-sub">Semester aktif Dapodik</small></td>
                <td data-label="Data eRaporPK">Semester Aktif eRaporPK</td>
                <td data-label="Status"><span className="badge green">{semester}</span></td>
                <td data-label="Aksi" style={{ textAlign: "right" }}>
                  <button type="button" className="button tiny secondary" disabled={busy || !hasConnection} onClick={() => void runTask("stage", { action: "dapodik", operation: "stage", url: data.connection.url, npsn: data.connection.npsn || data.institution.npsn, mode: pullMode }, `Data semester ${semester} berhasil ditarik. Tinjau lalu terapkan.`)}>Ambil</button>
                </td>
              </tr>
              <tr>
                <td data-label="Data Dapodik"><strong>Profil Satuan Pendidikan</strong><small className="cell-sub">Nama, NPSN, alamat, kepala sekolah</small></td>
                <td data-label="Data eRaporPK">Profil Lembaga / Identitas PKBM</td>
                <td data-label="Status"><span className={`badge ${step3Done ? "green" : "neutral"}`}>{step3Done ? "Tersinkron" : "Belum"}</span></td>
                <td data-label="Aksi" style={{ textAlign: "right" }}>
                  <button type="button" className="button tiny secondary" disabled={busy || !hasConnection} onClick={() => void runTask("sync-profile", { action: "dapodik", operation: "sync-profile", url: data.connection.url, npsn: data.connection.npsn || data.institution.npsn, mode: pullMode }, "Profil satuan pendidikan diperbarui dari Dapodik.")}>Update</button>
                </td>
              </tr>
              <tr>
                <td data-label="Data Dapodik"><strong>PTK / GTK</strong><small className="cell-sub">Nama, NIP/NUPTK, gelar, jabatan</small></td>
                <td data-label="Data eRaporPK">Pengguna / GTK / Wali Kelas</td>
                <td data-label="Status"><span className={`badge ${step3Done ? "green" : "neutral"}`}>{step3Done ? "Tersinkron" : "Belum"}</span></td>
                <td data-label="Aksi" style={{ textAlign: "right" }}>
                  <button type="button" className="button tiny secondary" disabled={busy || !hasConnection} onClick={() => void runTask("sync-gtk-titles", { action: "dapodik", operation: "sync-gtk-titles", url: data.connection.url, npsn: data.connection.npsn || data.institution.npsn, mode: pullMode }, "Data GTK diperbarui dari Dapodik.")}>Update</button>
                </td>
              </tr>
              <tr>
                <td data-label="Data Dapodik"><strong>Rombongan Belajar</strong><small className="cell-sub">Nama rombel, paket/tingkat, wali</small></td>
                <td data-label="Data eRaporPK">Rombongan Belajar</td>
                <td data-label="Status"><span className={`badge ${step3Done ? "green" : "neutral"}`}>{step3Done ? "Tersinkron" : "Belum"}</span></td>
                <td data-label="Aksi" style={{ textAlign: "right" }}>
                  <button type="button" className="button tiny secondary" disabled={busy || !hasConnection} onClick={() => void runTask("stage", { action: "dapodik", operation: "stage", url: data.connection.url, npsn: data.connection.npsn || data.institution.npsn, mode: pullMode }, "Data rombel ditarik. Tinjau lalu terapkan.")}>Ambil</button>
                </td>
              </tr>
              <tr>
                <td data-label="Data Dapodik"><strong>Peserta Didik</strong><small className="cell-sub">Identitas, NISN, NIK, alamat, orang tua</small></td>
                <td data-label="Data eRaporPK">Warga Belajar</td>
                <td data-label="Status"><span className={`badge ${step3Done ? "green" : "neutral"}`}>{step3Done ? "Tersinkron" : "Belum"}</span></td>
                <td data-label="Aksi" style={{ textAlign: "right" }}>
                  <button type="button" className="button tiny secondary" disabled={busy || !hasConnection} onClick={() => void runTask("stage", { action: "dapodik", operation: "stage", url: data.connection.url, npsn: data.connection.npsn || data.institution.npsn, mode: pullMode }, "Data peserta didik ditarik. Tinjau lalu terapkan.")}>Ambil</button>
                </td>
              </tr>
              <tr>
                <td data-label="Data Dapodik"><strong>Pembelajaran / Mapel</strong><small className="cell-sub">Relasi rombel-mapel-guru</small></td>
                <td data-label="Data eRaporPK">Mata Pelajaran / Penugasan</td>
                <td data-label="Status"><span className={`badge ${step2Done ? "green" : "neutral"}`}>{step2Done ? "Tersedia" : "Belum"}</span></td>
                <td data-label="Aksi" style={{ textAlign: "right" }}>
                  <button type="button" className="button tiny secondary" disabled={busy || !hasConnection} onClick={() => void runTask("sync-subjects", { action: "dapodik", operation: "sync-subjects", url: data.connection.url, npsn: data.connection.npsn || data.institution.npsn, mode: pullMode }, "Mata pelajaran/pembelajaran diperbarui dari Dapodik.")}>Update</button>
                </td>
              </tr>
              <tr>
                <td data-label="Data Dapodik"><strong>Ekstrakurikuler</strong><small className="cell-sub">Data ekskul Dapodik</small></td>
                <td data-label="Data eRaporPK">Referensi Ekstrakurikuler</td>
                <td data-label="Status"><span className={`badge ${data.extracurricularCatalog?.length ? "green" : "neutral"}`}>{data.extracurricularCatalog?.length || 0} kegiatan semester aktif</span></td>
                <td data-label="Aksi" style={{ textAlign: "right" }}>
                  <button type="button" className="button tiny secondary" disabled={busy || !hasConnection} onClick={() => void runTask("stage", { action: "dapodik", operation: "stage", url: data.connection.url, npsn: data.connection.npsn || data.institution.npsn, mode: pullMode }, "Data ekstrakurikuler ditarik. Tinjau lalu terapkan.")}>Ambil</button>
                </td>
              </tr>
              <tr>
                <td data-label="Data Dapodik"><strong>Kamus Mapel Dapodik</strong><small className="cell-sub">Referensi mata pelajaran nasional</small></td>
                <td data-label="Data eRaporPK">Kamus Mapel eRaporPK</td>
                <td data-label="Status"><span className={`badge ${step2Done ? "green" : "neutral"}`}>{step2Done ? "Tersedia" : "Belum"}</span></td>
                <td data-label="Aksi" style={{ textAlign: "right" }}>
                  <button type="button" className="button tiny secondary" disabled={busy || !hasConnection} onClick={() => void runTask("dictionary", { action: "dapodik", operation: "dictionary", url: data.connection.url, npsn: data.connection.npsn || data.institution.npsn, mode: pullMode }, "Kamus mata pelajaran Dapodik diperbarui.")}>Update</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

    </div>
  );
}
