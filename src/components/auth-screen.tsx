"use client";
import { useEffect, useState } from "react";
import { ArrowRight, Building2, CalendarRange, Check, Eye, EyeOff, GraduationCap, KeyRound, LoaderCircle, Lock, ShieldCheck, UserRound } from "lucide-react";
import { ThemeToggle } from "./theme-toggle";
import { BrandIcon } from "./brand-mark";

interface PkbmPreview {
  name: string;
  npsn: string;
  logo: string;
  semester: string;
  semesters: string[];
}

export function AuthScreen({ setup, pkbm }: { setup: boolean; pkbm?: PkbmPreview }) {
  const [changeRequired, setChangeRequired] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Bersihkan parameter sensitif bila pernah terbawa di URL dan tampilkan authError bila ada
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const authErr = params.get("authError");
    if (authErr) setError(authErr);
    if (params.has("identifier") || params.has("password") || params.has("authError")) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const form = Object.fromEntries(new FormData(e.currentTarget));
      const response = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, action: setup ? "setup" : "login" })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      if (result.changeRequired) {
        setChangeRequired(true);
        return;
      }
      window.location.href = "/";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Tidak dapat masuk.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-shell">
      <header className="login-topbar">
        <a href="/" className="brand login-brand">
          <BrandIcon size={28} />
          <span className="brand-wordmark">e-Rapor</span>
        </a>
        <ThemeToggle />
      </header>

      <div className="login-center">
        <div className="login-card">
          <aside className="login-showcase" aria-hidden="true">
            <div className="login-showcase-top">
              <div className="login-pill-row">
                <span>Paket A</span>
                <span>Paket B</span>
                <span>Paket C</span>
              </div>
              <h1>Pengelolaan capaian belajar yang ringkas, terukur, dan terpercaya.</h1>
              <p>
                Sistem penilaian Pendidikan Kesetaraan terpadu dari Tujuan Pembelajaran hingga penerbitan rapor &amp; leger.
              </p>
            </div>
            <div className="login-feature-list">
              <div><Check size={14} strokeWidth={2.2} /><span>Penilaian &amp; deskripsi capaian berbasis fase</span></div>
              <div><Check size={14} strokeWidth={2.2} /><span>Cetak rapor, pelengkap &amp; matriks leger instan</span></div>
              <div><Check size={14} strokeWidth={2.2} /><span>Sinkronisasi data dengan Web Service Dapodik</span></div>
            </div>
          </aside>

          <section className="login-panel">
            {!setup && pkbm && (
              <div className="login-pkbm-card">
                <span className="login-pkbm-logo">
                  {pkbm.logo ? (
                    <img src={pkbm.logo} alt={pkbm.name} />
                  ) : (
                    <GraduationCap size={18} strokeWidth={1.75} />
                  )}
                </span>
                <div className="login-pkbm-meta">
                  <strong>{pkbm.name}</strong>
                  {pkbm.npsn && <span>NPSN {pkbm.npsn}</span>}
                </div>
              </div>
            )}

            <div className="login-heading">
              {setup && (
                <span className="section-tag">
                  <ShieldCheck size={14} /> AKTIVASI AWAL SISTEM
                </span>
              )}
              <h2>
                {setup
                  ? "Siapkan e-Rapor PKBM"
                  : changeRequired
                    ? "Buat Kata Sandi Baru"
                    : "Masuk ke e-Rapor"}
              </h2>
              <p>
                {setup
                  ? "Lengkapi identitas lembaga dan akun administrator utama."
                  : changeRequired
                    ? "Demi keamanan akun, ganti kata sandi awal sebelum melanjutkan."
                    : "Gunakan akun pendidik atau pengelola dan pilih semester aktif."}
              </p>
            </div>

            <form method="post" action="/api/auth" onSubmit={submit} className="login-form">
              <input type="hidden" name="action" value={setup ? "setup" : "login"} />

              {setup && (
                <>
                  <label className="login-field">
                    <span>Nama PKBM</span>
                    <div className="login-input-wrap">
                      <Building2 size={15} strokeWidth={1.75} className="login-input-icon" />
                      <input
                        name="institution"
                        placeholder="Contoh: PKBM Cahaya Ilmu"
                        required
                        maxLength={300}
                        autoComplete="organization"
                      />
                    </div>
                  </label>
                  <label className="login-field">
                    <span>Nama Administrator</span>
                    <div className="login-input-wrap">
                      <UserRound size={15} strokeWidth={1.75} className="login-input-icon" />
                      <input
                        name="name"
                        defaultValue="Administrator"
                        placeholder="Nama lengkap administrator"
                        required
                        minLength={2}
                        maxLength={100}
                        autoComplete="name"
                      />
                    </div>
                  </label>
                </>
              )}

              <label className="login-field">
                <span>{setup ? "Email Administrator" : "Username, Email, atau NIP"}</span>
                <div className="login-input-wrap">
                  <UserRound size={17} className="login-input-icon" />
                  <input
                    name={setup ? "email" : "identifier"}
                    type={setup ? "email" : "text"}
                    defaultValue={setup ? "administrator@pkbm.sch.id" : undefined}
                    placeholder={setup ? "nama@pkbm.sch.id" : "Masukkan username atau NIP"}
                    required
                    maxLength={254}
                    autoComplete="username"
                  />
                </div>
              </label>

              <label className="login-field">
                <span>Kata Sandi</span>
                <div className="login-input-wrap has-toggle">
                  <Lock size={15} strokeWidth={1.75} className="login-input-icon" />
                  <input
                    name="password"
                    type={showPassword ? "text" : "password"}
                    placeholder={setup ? "Minimal 10 karakter" : "Masukkan kata sandi"}
                    minLength={10}
                    maxLength={128}
                    required
                    autoComplete={setup ? "new-password" : "current-password"}
                  />
                  <button
                    type="button"
                    className="login-eye-btn"
                    aria-label={showPassword ? "Sembunyikan kata sandi" : "Lihat kata sandi"}
                    title={showPassword ? "Sembunyikan kata sandi" : "Lihat kata sandi"}
                    onClick={() => setShowPassword(v => !v)}
                  >
                    {showPassword ? <EyeOff size={16} strokeWidth={1.75} /> : <Eye size={16} strokeWidth={1.75} />}
                  </button>
                </div>
              </label>

              {!setup && pkbm && (
                <label className="login-field">
                  <span>Semester Aktif</span>
                  <div className="login-input-wrap">
                    <CalendarRange size={15} strokeWidth={1.75} className="login-input-icon" />
                    <select name="semester" defaultValue={pkbm.semester}>
                      {pkbm.semesters.map(s => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                </label>
              )}

              {changeRequired && (
                <label className="login-field">
                  <span>Kata Sandi Pribadi Baru</span>
                  <div className="login-input-wrap has-toggle">
                    <KeyRound size={15} strokeWidth={1.75} className="login-input-icon" />
                    <input
                      name="newPassword"
                      type={showNewPassword ? "text" : "password"}
                      placeholder="Minimal 10 karakter, berbeda dari sandi awal"
                      required
                      minLength={10}
                      maxLength={128}
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      className="login-eye-btn"
                      aria-label={showNewPassword ? "Sembunyikan kata sandi baru" : "Lihat kata sandi baru"}
                      title={showNewPassword ? "Sembunyikan kata sandi baru" : "Lihat kata sandi baru"}
                      onClick={() => setShowNewPassword(v => !v)}
                    >
                      {showNewPassword ? <EyeOff size={16} strokeWidth={1.75} /> : <Eye size={16} strokeWidth={1.75} />}
                    </button>
                  </div>
                </label>
              )}

              {error && <div role="alert" className="alert error login-alert">{error}</div>}

              <button type="submit" className="button primary login-submit" disabled={busy}>
                <span>
                  {busy
                    ? "Memverifikasi…"
                    : setup
                      ? "Aktifkan e-Rapor"
                      : changeRequired
                        ? "Simpan Sandi & Masuk"
                        : "Masuk"}
                </span>
                {busy ? <LoaderCircle className="spin" size={16} /> : <ArrowRight size={16} strokeWidth={2} />}
              </button>
            </form>
          </section>
        </div>
      </div>

      <footer className="login-footer">
        <span>e-Rapor Pendidikan Kesetaraan</span>
        <span>·</span>
        <span>v1.0</span>
      </footer>
    </main>
  );
}
