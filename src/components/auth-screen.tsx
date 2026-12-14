"use client";
import { useEffect, useState } from "react";
import { ArrowRight, Building2, CalendarRange, Eye, EyeOff, KeyRound, LoaderCircle, Lock, ShieldCheck, UserRound } from "lucide-react";
import { ThemeToggle } from "./theme-toggle";
import { BrandIcon } from "./brand-mark";
import { APP_VERSION } from "@/lib/version";

function LoginHeroGraphic() {
  return (
    <div className="login-hero-graphic" aria-hidden="true">
      <div className="hero-glow hero-glow-a" />
      <div className="hero-glow hero-glow-b" />
      <svg viewBox="0 0 620 360" role="img" aria-label="Ilustrasi PKBM pendidikan kesetaraan" preserveAspectRatio="xMidYMid meet">
        <defs>
          <linearGradient id="lgBlue" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#60a5fa" /><stop offset="100%" stopColor="#2563eb" />
          </linearGradient>
          <linearGradient id="lgTeal" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#5eead4" /><stop offset="100%" stopColor="#0d9488" />
          </linearGradient>
          <linearGradient id="lgViolet" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#c4b5fd" /><stop offset="100%" stopColor="#7c3aed" />
          </linearGradient>
          <linearGradient id="lgAmber" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fcd34d" /><stop offset="100%" stopColor="#f59e0b" />
          </linearGradient>
          <linearGradient id="lgBook" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#3b82f6" /><stop offset="100%" stopColor="#1d4ed8" />
          </linearGradient>
          <linearGradient id="lgPage" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" /><stop offset="100%" stopColor="#eef4ff" />
          </linearGradient>
          <filter id="softShadow" x="-10%" y="-10%" width="130%" height="140%">
            <feDropShadow dx="0" dy="8" stdDeviation="6" floodColor="#1e3a8a" floodOpacity="0.12" />
          </filter>
        </defs>

        {/* background orbit */}
        <ellipse cx="310" cy="188" rx="250" ry="118" fill="none" stroke="var(--border)" strokeWidth="1" strokeDasharray="6 10" className="hero-orbit hero-orbit-1" />
        <ellipse cx="310" cy="188" rx="190" ry="88" fill="none" stroke="var(--primary)" strokeOpacity="0.12" strokeWidth="1.2" strokeDasharray="4 10" className="hero-orbit hero-orbit-2" />

        {/* connecting paths */}
        <path className="hero-flow hero-flow-a" d="M120 118 C 170 128, 210 150, 255 172" fill="none" stroke="url(#lgBlue)" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="7 8" />
        <path className="hero-flow hero-flow-b" d="M310 62 C 310 92, 310 120, 310 150" fill="none" stroke="url(#lgTeal)" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="7 8" />
        <path className="hero-flow hero-flow-c" d="M500 118 C 450 128, 410 150, 365 172" fill="none" stroke="url(#lgViolet)" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="7 8" />
        <path className="hero-flow hero-flow-a" d="M310 286 C 310 260, 310 238, 310 222" fill="none" stroke="url(#lgAmber)" strokeWidth="2" strokeLinecap="round" strokeDasharray="6 8" />

        {/* central book/rapor */}
        <g className="hero-float hero-float-1" filter="url(#softShadow)">
          <g transform="translate(245,130)">
            <path d="M10 18 C30 10, 52 10, 65 18 L65 98 C52 90, 30 90, 10 98 Z" fill="url(#lgBook)" />
            <path d="M120 18 C100 10, 78 10, 65 18 L65 98 C78 90, 100 90, 120 98 Z" fill="#4f8df7" />
            <path d="M14 24 C32 17, 52 17, 63 24 L63 92 C52 85, 32 85, 14 92 Z" fill="url(#lgPage)" />
            <path d="M116 24 C98 17, 78 17, 67 24 L67 92 C78 85, 98 85, 116 92 Z" fill="#f8fbff" />
            <path d="M65 18 L65 98" stroke="#bfdbfe" strokeWidth="1.5" />
            {/* chart on left page */}
            <rect x="24" y="42" width="8" height="30" rx="2" fill="#93c5fd" />
            <rect x="36" y="34" width="8" height="38" rx="2" fill="#60a5fa" />
            <rect x="48" y="26" width="8" height="46" rx="2" fill="url(#lgTeal)" className="hero-bar-grow" />
            <path d="M24 76 H56" stroke="#dbeafe" strokeWidth="1.2" />
            {/* lines on right page */}
            <rect x="74" y="36" width="30" height="4" rx="2" fill="#bfdbfe" />
            <rect x="74" y="46" width="24" height="3" rx="1.5" fill="#dbe7fb" />
            <rect x="74" y="54" width="28" height="3" rx="1.5" fill="#dbe7fb" />
            <circle cx="90" cy="72" r="9" fill="url(#lgAmber)" opacity="0.95" />
            <path d="M86 72l3 3 6-7" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            {/* badge */}
            <g transform="translate(98,-8)">
              <circle cx="16" cy="16" r="16" fill="url(#lgTeal)" />
              <path d="M11 16l4 4 7-8" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </g>
        </g>

        {/* PKBM / equality label */}
        <g className="hero-float hero-float-2">
          <rect x="250" y="248" width="120" height="34" rx="17" fill="var(--surface)" stroke="var(--border)" strokeWidth="1.2" />
          <circle cx="268" cy="265" r="7" fill="url(#lgBlue)" />
          <path d="M265 265l2 2 4-5" fill="none" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          <text x="282" y="269" fontSize="11.5" fontWeight="700" fill="var(--text)">Rapor Setara</text>
        </g>

        {/* Paket A */}
        <g className="hero-node hero-node-a hero-float hero-float-1">
          <rect x="58" y="78" width="96" height="74" rx="18" fill="var(--surface)" stroke="var(--border)" strokeWidth="1.2" filter="url(#softShadow)" />
          <circle cx="86" cy="104" r="14" fill="url(#lgBlue)" opacity="0.16" />
          <text x="86" y="109" textAnchor="middle" fontSize="16" fontWeight="800" fill="#2563eb">A</text>
          <text x="106" y="101" fontSize="13" fontWeight="700" fill="var(--text)">Paket A</text>
          <text x="106" y="118" fontSize="10.5" fill="var(--muted)">Setara SD</text>
          <rect x="72" y="132" width="68" height="6" rx="3" fill="color-mix(in srgb,#2563eb 12%, transparent)" />
          <rect x="72" y="132" width="48" height="6" rx="3" fill="url(#lgBlue)" />
        </g>

        {/* Paket B */}
        <g className="hero-node hero-node-b hero-float hero-float-2">
          <rect x="262" y="18" width="96" height="74" rx="18" fill="var(--surface)" stroke="var(--border)" strokeWidth="1.2" filter="url(#softShadow)" />
          <circle cx="290" cy="44" r="14" fill="url(#lgTeal)" opacity="0.16" />
          <text x="290" y="49" textAnchor="middle" fontSize="16" fontWeight="800" fill="#0d9488">B</text>
          <text x="310" y="41" fontSize="13" fontWeight="700" fill="var(--text)">Paket B</text>
          <text x="310" y="58" fontSize="10.5" fill="var(--muted)">Setara SMP</text>
          <rect x="276" y="72" width="68" height="6" rx="3" fill="color-mix(in srgb,#0d9488 12%, transparent)" />
          <rect x="276" y="72" width="54" height="6" rx="3" fill="url(#lgTeal)" />
        </g>

        {/* Paket C */}
        <g className="hero-node hero-node-c hero-float hero-float-3">
          <rect x="466" y="78" width="96" height="74" rx="18" fill="var(--surface)" stroke="var(--border)" strokeWidth="1.2" filter="url(#softShadow)" />
          <circle cx="494" cy="104" r="14" fill="url(#lgViolet)" opacity="0.16" />
          <text x="494" y="109" textAnchor="middle" fontSize="16" fontWeight="800" fill="#7c3aed">C</text>
          <text x="514" y="101" fontSize="13" fontWeight="700" fill="var(--text)">Paket C</text>
          <text x="514" y="118" fontSize="10.5" fill="var(--muted)">Setara SMA</text>
          <rect x="480" y="132" width="68" height="6" rx="3" fill="color-mix(in srgb,#7c3aed 12%, transparent)" />
          <rect x="480" y="132" width="40" height="6" rx="3" fill="url(#lgViolet)" />
        </g>

        {/* learners */}
        <g className="hero-float hero-float-2" transform="translate(70,242)">
          <circle cx="0" cy="0" r="24" fill="var(--surface)" stroke="var(--border)" strokeWidth="1.2" />
          <circle cx="0" cy="-4" r="7" fill="#bfdbfe" />
          <path d="M-12 14c2-8 8-12 12-12s10 4 12 12" fill="url(#lgBlue)" opacity="0.85" />
        </g>
        <g className="hero-float hero-float-3" transform="translate(122,282)">
          <circle cx="0" cy="0" r="20" fill="var(--surface)" stroke="var(--border)" strokeWidth="1.2" />
          <circle cx="0" cy="-3" r="6" fill="#99f6e4" />
          <path d="M-10 12c2-7 7-10 10-10s8 3 10 10" fill="url(#lgTeal)" opacity="0.85" />
        </g>
        <g className="hero-float hero-float-1" transform="translate(538,252)">
          <circle cx="0" cy="0" r="22" fill="var(--surface)" stroke="var(--border)" strokeWidth="1.2" />
          <circle cx="0" cy="-3" r="6.5" fill="#ddd6fe" />
          <path d="M-11 13c2-7 7-11 11-11s9 4 11 11" fill="url(#lgViolet)" opacity="0.85" />
        </g>

        {/* floating icons */}
        <g className="hero-float hero-float-3" transform="translate(170,224)">
          <rect x="-18" y="-18" width="36" height="36" rx="12" fill="var(--surface)" stroke="var(--border)" />
          <path d="M-7 2 L-2 7 L8 -5" fill="none" stroke="url(#lgTeal)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </g>
        <g className="hero-float hero-float-1" transform="translate(452,224)">
          <rect x="-18" y="-18" width="36" height="36" rx="12" fill="var(--surface)" stroke="var(--border)" />
          <path d="M-8 -4h16M-8 1h16M-8 6h10" fill="none" stroke="url(#lgBlue)" strokeWidth="1.8" strokeLinecap="round" />
        </g>

        {/* sparkles */}
        <g className="hero-sparkle hero-sparkle-1" transform="translate(44,204)">
          <path d="M0-10 L2-2 L10 0 L2 2 L0 10 L-2 2 L-10 0 L-2-2 Z" fill="url(#lgAmber)" />
        </g>
        <g className="hero-sparkle hero-sparkle-2" transform="translate(576,58)">
          <path d="M0-8 L1.5-1.5 L8 0 L1.5 1.5 L0 8 L-1.5 1.5 L-8 0 L-1.5 -1.5 Z" fill="url(#lgBlue)" />
        </g>
        <g className="hero-sparkle hero-sparkle-3" transform="translate(188,36)">
          <path d="M0-6 L1.2-1.2 L6 0 L1.2 1.2 L0 6 L-1.2 1.2 L-6 0 L-1.2 -1.2 Z" fill="url(#lgViolet)" />
        </g>
      </svg>
    </div>
  );
}

export function AuthScreen({ setup, semesters = [], semester = "", institutionName = "" }: { setup: boolean; semesters?: string[]; semester?: string; institutionName?: string }) {
  const [changeRequired, setChangeRequired] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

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
      try { sessionStorage.setItem("erapor-welcome", "1"); } catch {}
      window.location.href = result.redirect || "/";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Tidak dapat masuk.");
    } finally {
      setBusy(false);
    }
  }

  const title = setup ? "Aktivasi e-Rapor" : changeRequired ? "Buat Kata Sandi Baru" : "Masuk";
  const subtitle = setup
    ? "Daftarkan PKBM dan akun administrator untuk mulai menggunakan aplikasi."
    : changeRequired
      ? "Untuk keamanan, ganti kata sandi awal sebelum melanjutkan."
      : "Silahkan Masuk Untuk Memulai Aplikasi";

  return (
    <main className="login-shell login-editorial">
      <header className="login-topbar">
        <a href="/" className="brand login-brand" aria-label="Beranda e-Rapor">
          <BrandIcon size={38} />
          <span className="brand-wordmark">e-Rapor</span>
        </a>
        <div className="login-top-actions">
          <a href="/panduan">Panduan</a>
          <ThemeToggle />
        </div>
      </header>

      <div className="login-center">
        <div className="login-card">
          <aside className="login-showcase" aria-label="Informasi aplikasi">
            <div className="login-showcase-copy">
              <h1 className="login-mission login-mission-brand">
                <span className="login-brand-title">PKBM</span>
                <span className="login-brand-sub">Pendidikan Kesetaraan</span>
                <em>Setara, bermutu, dan bermartabat.</em>
                <span className="login-brand-version">Versi {APP_VERSION}</span>
              </h1>
              <LoginHeroGraphic />
            </div>
          </aside>

          <section className="login-panel" aria-labelledby="login-title">
            <div className="login-heading">
              {setup && <span className="section-tag"><ShieldCheck size={14} /> PENGGUNAAN PERTAMA</span>}
              <p className="login-panel-kicker">{setup ? "Mulai" : changeRequired ? "Keamanan akun" : "Akses akun"}</p>
              <h2 id="login-title">{title}</h2>
              <p>{subtitle}</p>
            </div>

            {setup && (
              <div className="login-activation-note">
                <Building2 size={18} aria-hidden="true" />
                <span><strong>Satu langkah untuk memulai</strong>Profil PKBM dan akun administrator dibuat saat aktivasi.</span>
              </div>
            )}

            <form method="post" action="/api/auth" onSubmit={submit} className="login-form">
              <input type="hidden" name="action" value={setup ? "setup" : "login"} />

              {setup && (
                <div className="login-form-grid">
                  <label className="login-field">
                    <span>Nama PKBM</span>
                    <div className="login-input-wrap">
                      <Building2 size={15} strokeWidth={1.75} className="login-input-icon" />
                      <input name="institution" placeholder="Contoh: PKBM Cahaya Ilmu" required maxLength={300} autoComplete="organization" />
                    </div>
                  </label>
                  <label className="login-field">
                    <span>Nama Administrator</span>
                    <div className="login-input-wrap">
                      <UserRound size={15} strokeWidth={1.75} className="login-input-icon" />
                      <input name="name" defaultValue="Administrator" placeholder="Nama lengkap administrator" required minLength={2} maxLength={100} autoComplete="name" />
                    </div>
                  </label>
                </div>
              )}

              <label className="login-field">
                <span>{setup ? "Email Administrator" : "Username"}</span>
                <div className="login-input-wrap">
                  <UserRound size={16} className="login-input-icon" />
                  <input
                    name={setup ? "email" : "identifier"}
                    type={setup ? "email" : "text"}
                    defaultValue={setup ? "administrator@pkbm.sch.id" : undefined}
                    placeholder={setup ? "nama@pkbm.sch.id" : "Isi dengan pengguna"}
                    required
                    maxLength={254}
                    autoComplete="username"
                  />
                </div>
              </label>

              <label className="login-field">
                <span>{setup ? "Kata Sandi" : "Password"}</span>
                <div className="login-input-wrap has-toggle">
                  <Lock size={15} strokeWidth={1.75} className="login-input-icon" />
                  <input
                    name="password"
                    type={showPassword ? "text" : "password"}
                    placeholder={setup ? "Minimal 10 karakter" : "Ketikkan Kata Sandi"}
                    minLength={10}
                    maxLength={128}
                    required
                    autoComplete={setup ? "new-password" : "current-password"}
                  />
                  <button type="button" className="login-eye-btn" aria-label={showPassword ? "Sembunyikan kata sandi" : "Lihat kata sandi"} onClick={() => setShowPassword(v => !v)}>
                    {showPassword ? <EyeOff size={16} strokeWidth={1.75} /> : <Eye size={16} strokeWidth={1.75} />}
                  </button>
                </div>
              </label>

              {changeRequired && (
                <label className="login-field">
                  <span>Kata Sandi Baru</span>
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
                    <button type="button" className="login-eye-btn" aria-label={showNewPassword ? "Sembunyikan kata sandi baru" : "Lihat kata sandi baru"} onClick={() => setShowNewPassword(v => !v)}>
                      {showNewPassword ? <EyeOff size={16} strokeWidth={1.75} /> : <Eye size={16} strokeWidth={1.75} />}
                    </button>
                  </div>
                </label>
              )}

              {!setup && (
                <>
                  <label className="login-field">
                    <span>PKBM :</span>
                    <div className="login-input-wrap">
                      <Building2 size={15} className="login-input-icon" />
                      <select name="pkbm" defaultValue={institutionName || ""} required>
                        <option value="" disabled>Pilih PKBM</option>
                        {institutionName && <option value={institutionName}>{institutionName}</option>}
                      </select>
                    </div>
                  </label>
                  <label className="login-field">
                    <span>Semester</span>
                    <div className="login-input-wrap">
                      <CalendarRange size={15} className="login-input-icon" />
                      <select name="semester" defaultValue={semester || ""} required>
                        <option value="" disabled>Pilih Semester</option>
                        {semesters.map(value => <option key={value} value={value}>{value}</option>)}
                      </select>
                    </div>
                  </label>
                </>
              )}

              {error && <div role="alert" className="alert error login-alert">{error}</div>}

              {!setup && !changeRequired && (
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", marginTop: -4 }}>
                  <span className="muted" style={{ fontSize: 12 }}>Isi User &amp; Password dengan benar</span>
                  <span className="muted" style={{ fontSize: 12 }}>Lupa Password ?</span>
                </div>
              )}

              <button type="submit" className="button primary login-submit" disabled={busy}>
                <span>{busy ? (setup ? "Mengaktifkan e-Rapor?" : "Memverifikasi?") : setup ? "Aktifkan e-Rapor" : changeRequired ? "Simpan & Masuk" : "Masuk"}</span>
                {busy ? <LoaderCircle className="spin" size={16} /> : <ArrowRight size={16} strokeWidth={2} />}
              </button>
            </form>

            {!setup && (
              <div className="login-support">
                <p>Kendala akun? Hubungi administrator PKBM Anda.</p>
              </div>
            )}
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
