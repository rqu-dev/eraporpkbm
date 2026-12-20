"use client";
import { useEffect, useState } from "react";
import { ArrowRight, BookOpen, Building2, CalendarRange, CheckCircle2, Eye, EyeOff, GraduationCap, KeyRound, LoaderCircle, Lock, ShieldCheck, UserRound } from "lucide-react";
import { ThemeToggle } from "./theme-toggle";
import { BrandIcon } from "./brand-mark";
import { APP_VERSION } from "@/lib/version";

const PAKET_CARDS = [
  { code: "A", title: "Paket A", desc: "Setara SD / MI · Fase A–C", accent: "teal" },
  { code: "B", title: "Paket B", desc: "Setara SMP / MTs · Fase D", accent: "sky" },
  { code: "C", title: "Paket C", desc: "Setara SMA / MA · Fase E–F", accent: "indigo" }
] as const;

export function AuthScreen({ setup, semesters = [], semester = "", institutionName = "" }: { setup: boolean; semesters?: string[]; semester?: string; institutionName?: string }) {
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [capsLock, setCapsLock] = useState(false);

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
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const form = Object.fromEntries(new FormData(e.currentTarget));
      const response = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({ ...form, action: setup ? "setup" : "login" })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Tidak dapat masuk. Periksa data Anda.");
      try { sessionStorage.setItem("erapor-welcome", "1"); } catch {}
      window.location.href = result.redirect || "/";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Tidak dapat masuk. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  const title = setup ? "Aktivasi Aplikasi" : "Masuk ke Akun";
  const subtitle = setup
    ? "Buat profil PKBM dan akun administrator untuk mulai menggunakan eRaporPK."
    : "Masuk menggunakan akun resmi PKBM untuk mengelola penilaian dan rapor.";

  return (
    <main className="login-v2">
      <div className="lv2-bg" aria-hidden="true" />

      <header className="lv2-topbar">
        <a href="/" className="lv2-brand" aria-label="Beranda eRaporPK">
          <BrandIcon size={38} />
          <div className="lv2-brand-text">
            <strong>eRaporPK</strong>
            <span>Pendidikan Kesetaraan</span>
          </div>
        </a>
        <nav className="lv2-nav" aria-label="Tautan cepat">
          <a href="/portal" className="lv2-nav-link">
            <KeyRound size={14} aria-hidden="true" />
            <span>Portal Siswa</span>
          </a>
          <a href="/panduan" className="lv2-nav-link">
            <BookOpen size={14} aria-hidden="true" />
            <span>Panduan</span>
          </a>
          <ThemeToggle />
        </nav>
      </header>

      <div className="lv2-stage">
        <div className="lv2-card">
          <aside className="lv2-showcase" aria-label="Informasi aplikasi">
            <div className="lv2-showcase-inner">
              <div className="lv2-pill">
                <GraduationCap size={14} aria-hidden="true" />
                <span>eRaporPK · Pendidikan Kesetaraan</span>
              </div>

              <h1 className="lv2-hero-title">
                Penilaian &amp; Rapor Kesetaraan
                <em>Setara, rapi, dan siap cetak.</em>
              </h1>

              <p className="lv2-hero-desc">
                Satu ruang kerja terpadu untuk mengelola tujuan pembelajaran, nilai PTS &amp; akhir, kokurikuler, piagam, buku induk, serta sinkronisasi Dapodik PKBM.
              </p>

              <div className="lv2-paket-grid" aria-label="Program pendidikan kesetaraan">
                {PAKET_CARDS.map(p => (
                  <div key={p.code} className={`lv2-paket-card lv2-accent-${p.accent}`}>
                    <span className="lv2-paket-badge">{p.code}</span>
                    <div>
                      <strong>{p.title}</strong>
                      <small>{p.desc}</small>
                    </div>
                  </div>
                ))}
              </div>
              <p className="lv2-paket-note">Paket aktif mengikuti rombel pada semester berjalan.</p>

              <div className="lv2-trust-row">
                <span><ShieldCheck size={14} aria-hidden="true" /> Akses per peran</span>
                <span><Lock size={14} aria-hidden="true" /> Sesi terenkripsi</span>
                <span><CheckCircle2 size={14} aria-hidden="true" /> Satu instalasi satu PKBM</span>
              </div>
            </div>
          </aside>

          <section className="lv2-panel" aria-labelledby="login-title">
            <div className="lv2-heading">
              <span className="lv2-kicker">
                {setup ? <><ShieldCheck size={13} aria-hidden="true" /> PENGGUNAAN PERTAMA</> : <><Lock size={13} aria-hidden="true" /> AKSES AMAN</>}
              </span>
              <h2 id="login-title">{title}</h2>
              <p>{subtitle}</p>
            </div>

            {setup && (
              <div className="lv2-setup-banner">
                <Building2 size={18} aria-hidden="true" />
                <span>
                  <strong>Satu langkah untuk memulai</strong>
                  Profil PKBM dan akun administrator dibuat saat aktivasi pertama.
                </span>
              </div>
            )}

            <form method="post" action="/api/auth" onSubmit={submit} className="lv2-form">
              <input type="hidden" name="action" value={setup ? "setup" : "login"} />

              {setup && (
                <div className="lv2-grid">
                  <label className="lv2-field">
                    <span>Nama PKBM</span>
                    <div className="lv2-input-wrap">
                      <Building2 size={15} strokeWidth={1.75} className="lv2-input-icon" />
                      <input name="institution" placeholder="Contoh: PKBM Cahaya Ilmu" required maxLength={300} autoComplete="organization" />
                    </div>
                  </label>
                  <label className="lv2-field">
                    <span>Nama Administrator</span>
                    <div className="lv2-input-wrap">
                      <UserRound size={15} strokeWidth={1.75} className="lv2-input-icon" />
                      <input name="name" defaultValue="Administrator" placeholder="Nama lengkap administrator" required minLength={2} maxLength={100} autoComplete="name" />
                    </div>
                  </label>
                </div>
              )}

              <label className="lv2-field">
                <span>{setup ? "Email Administrator" : "Username"}</span>
                <div className="lv2-input-wrap">
                  <UserRound size={16} strokeWidth={1.75} className="lv2-input-icon" />
                  <input
                    name={setup ? "email" : "identifier"}
                    type={setup ? "email" : "text"}
                    defaultValue={setup ? "administrator@pkbm.sch.id" : undefined}
                    placeholder={setup ? "nama@pkbm.sch.id" : "Masukkan username, NIP, atau email"}
                    required
                    maxLength={254}
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                  />
                </div>
              </label>

              <label className="lv2-field">
                <span>{setup ? "Kata Sandi" : "Kata sandi"}</span>
                <div className="lv2-input-wrap has-toggle">
                  <Lock size={15} strokeWidth={1.75} className="lv2-input-icon" />
                  <input
                    name="password"
                    type={showPassword ? "text" : "password"}
                    placeholder={setup ? "Minimal 10 karakter" : "Masukkan kata sandi"}
                    minLength={10}
                    maxLength={128}
                    required
                    autoComplete={setup ? "new-password" : "current-password"}
                    onKeyUp={(e) => setCapsLock(e.getModifierState("CapsLock"))}
                    onBlur={() => setCapsLock(false)}
                  />
                  <button type="button" className="lv2-eye-btn" aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"} onClick={() => setShowPassword(v => !v)}>
                    {showPassword ? <EyeOff size={16} strokeWidth={1.75} /> : <Eye size={16} strokeWidth={1.75} />}
                  </button>
                </div>
                {capsLock && <small className="lv2-caps">Caps Lock aktif.</small>}
              </label>

              {!setup && (
                <div className="lv2-grid">
                  <label className="lv2-field">
                    <span>PKBM</span>
                    <div className="lv2-input-wrap">
                      <Building2 size={15} className="lv2-input-icon" />
                      <select name="pkbm" defaultValue={institutionName || ""} required>
                        <option value="" disabled>Pilih PKBM</option>
                        {institutionName && <option value={institutionName}>{institutionName}</option>}
                      </select>
                    </div>
                  </label>
                  <label className="lv2-field">
                    <span>Semester</span>
                    <div className="lv2-input-wrap">
                      <CalendarRange size={15} className="lv2-input-icon" />
                      <select name="semester" defaultValue={semester || ""} required>
                        <option value="" disabled>Pilih semester</option>
                        {semesters.map(value => <option key={value} value={value}>{value}</option>)}
                      </select>
                    </div>
                  </label>
                </div>
              )}

              {error && <div role="alert" className="alert error lv2-alert">{error}</div>}

              <button type="submit" className="button primary lv2-submit" disabled={busy}>
                <span>{busy ? (setup ? "Mengaktifkan..." : "Memverifikasi...") : setup ? "Aktifkan eRaporPK" : "Masuk"}</span>
                {busy ? <LoaderCircle className="spin" size={16} /> : <ArrowRight size={16} strokeWidth={2.2} />}
              </button>

              {!setup && (
                <div className="lv2-foot-notes">
                  <p className="lv2-security-note">
                    <ShieldCheck size={14} aria-hidden="true" />
                    <span>Lupa kata sandi? Hubungi administrator PKBM. Jangan bagikan akun Anda.</span>
                  </p>
                  <a href="/portal" className="lv2-portal-cta">
                    <span>Warga belajar atau orang tua? <strong>Buka Portal Rapor</strong></span>
                    <ArrowRight size={14} aria-hidden="true" />
                  </a>
                </div>
              )}
            </form>
          </section>
        </div>
      </div>

      <footer className="lv2-footer">
        <span className="lv2-footer-brand"><strong>eRaporPK</strong><span>Pendidikan Kesetaraan</span></span>
        <span className="lv2-version" aria-label={`Versi aplikasi ${APP_VERSION}`}>v{APP_VERSION}</span>
      </footer>
    </main>
  );
}
