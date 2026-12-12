"use client";
import { useEffect, useState } from "react";
import { ArrowRight, Building2, CalendarRange, Eye, EyeOff, KeyRound, LoaderCircle, Lock, ShieldCheck, UserRound } from "lucide-react";
import { ThemeToggle } from "./theme-toggle";
import { BrandIcon } from "./brand-mark";
import { APP_VERSION } from "@/lib/version";

export function AuthScreen({ setup, semesters = [], semester = "" }: { setup: boolean; semesters?: string[]; semester?: string }) {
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
      window.location.href = setup ? "/" : "/?view=select-pkbm";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Tidak dapat masuk.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-shell login-editorial">
      <header className="login-topbar">
        <a href="/" className="brand login-brand">
          <BrandIcon size={40} />
          <span className="brand-wordmark">e-Rapor</span>
        </a>
        <div className="login-top-actions"><a href="/panduan">Panduan</a><ThemeToggle /></div>
      </header>

      <div className="login-center">
        <div className="login-card">
          <aside className="login-showcase" aria-label="Tentang pendidikan kesetaraan">
            <div className="login-showcase-top">
              <span className="login-eyebrow">PENDIDIKAN KESETARAAN</span>
              <h1 className="login-pkbm-title">PKBM<span>Pusat Kegiatan Belajar Masyarakat</span></h1>
              <h2 className="login-mission">Ruang belajar setara.<br /><em>Potensi tanpa batas.</em></h2>
              <p>
                Catat capaian dan tumbuhkan potensi.<br />Rapor yang tertata untuk pendidikan yang setara.
              </p>
              <div className="login-programs" aria-label="Jenjang pendidikan kesetaraan">
                <div className="login-program login-program-a"><span aria-hidden="true">A</span><strong>Paket A<small>Setara SD</small></strong></div>
                <div className="login-program login-program-b"><span aria-hidden="true">B</span><strong>Paket B<small>Setara SMP</small></strong></div>
                <div className="login-program login-program-c"><span aria-hidden="true">C</span><strong>Paket C<small>Setara SMA</small></strong></div>
              </div>
            </div>
          </aside>

          <section className="login-panel">
            <div className="login-heading">
              {setup && (
                <span className="section-tag">
                   <ShieldCheck size={14} /> PENGGUNAAN PERTAMA
                </span>
              )}
              <h2>
                {setup
                   ? "Aktivasi e-Rapor"
                  : changeRequired
                    ? "Buat Kata Sandi Baru"
                     : "Selamat datang"}
              </h2>
              <p>
                {setup
                   ? "Daftarkan PKBM dan buat akun administrator untuk mulai menggunakan e-Rapor."
                  : changeRequired
                    ? "Demi keamanan akun, ganti kata sandi awal sebelum melanjutkan."
                     : "Masuk ke e-Rapor untuk melanjutkan."}
              </p>
            </div>

            {setup && <div className="login-activation-note">
              <Building2 size={18} aria-hidden="true" />
              <span><strong>Satu langkah untuk memulai</strong>Profil lembaga dan akun pertama dibuat saat Anda memilih Aktifkan e-Rapor.</span>
            </div>}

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
                <span>{setup ? "Email Administrator" : "Nama pengguna"}</span>
                <div className="login-input-wrap">
                  <UserRound size={17} className="login-input-icon" />
                  <input
                    name={setup ? "email" : "identifier"}
                    type={setup ? "email" : "text"}
                    defaultValue={setup ? "administrator@pkbm.sch.id" : undefined}
                    placeholder={setup ? "nama@pkbm.sch.id" : "Masukkan nama pengguna"}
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

              {!setup && <label className="login-field">
                <span>Semester</span>
                <div className="login-input-wrap">
                  <CalendarRange size={15} className="login-input-icon" />
                  <select name="semester" defaultValue={semester}>
                    {semesters.map(value => <option key={value} value={value}>{value}</option>)}
                  </select>
                </div>
              </label>}

              {error && <div role="alert" className="alert error login-alert">{error}</div>}

              <button type="submit" className="button primary login-submit" disabled={busy}>
                <span>
                  {busy
                     ? (setup ? "Mengaktifkan e-Rapor…" : "Memverifikasi…")
                    : setup
                      ? "Aktifkan e-Rapor"
                      : changeRequired
                        ? "Simpan Sandi & Masuk"
                        : "Masuk"}
                </span>
                {busy ? <LoaderCircle className="spin" size={16} /> : <ArrowRight size={16} strokeWidth={2} />}
              </button>
            </form>
            {!setup && <div className="login-support">
              <p>Kendala akun? Hubungi administrator PKBM Anda.</p>
            </div>}
          </section>
        </div>
      </div>

      <footer className="login-footer">
        <span className="login-footer-brand"><strong>e-Rapor PKBM</strong><span>Pendidikan Kesetaraan</span></span>
        <span className="login-version" aria-label={`Versi aplikasi ${APP_VERSION}`}>v{APP_VERSION}</span>
      </footer>
    </main>
  );
}
