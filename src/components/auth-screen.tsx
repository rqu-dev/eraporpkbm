"use client";
import { useEffect, useState } from "react";
import { Building2, CalendarRange, Eye, EyeOff, LoaderCircle, Lock, UserRound } from "lucide-react";
import { AuthShell } from "./auth-shell";

export function PaperPlaneDecor() {
  return (
    <svg
      className="epk-plane"
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M4 44C12 46 20 40 26 32"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray="3.5 4.5"
        opacity="0.7"
      />
      <path
        d="M54 14L18 29L32 34L44 23L35 37L38 49L44 41L54 14Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
        fill="currentColor"
        fillOpacity="0.14"
      />
    </svg>
  );
}

export function AuthScreen({
  setup,
  semesters = [],
  semester = "",
  institutionName = "",
  institutionLogo = ""
}: {
  setup: boolean;
  semesters?: string[];
  semester?: string;
  institutionName?: string;
  institutionLogo?: string;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [showForgot, setShowForgot] = useState(false);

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

  return (
    <AuthShell
      active={setup ? "setup" : "login"}
      institutionName={setup ? "" : institutionName}
      institutionLogo={setup ? "" : institutionLogo}
      semester={setup ? "" : semester}
      subtitle={setup ? "Lengkapi profil PKBM dan akun administrator pertama." : undefined}
    >
      <form
        id="login-form"
        method="post"
        action="/api/auth"
        onSubmit={submit}
        className="epk-form"
        aria-labelledby="login-title"
      >
        <input type="hidden" name="action" value={setup ? "setup" : "login"} />

        {setup && (
          <div className="epk-grid">
            <div className="epk-field">
              <label htmlFor="setup-institution">Nama PKBM</label>
              <div className="epk-input-wrap">
                <Building2 size={17} strokeWidth={1.8} className="epk-input-icon" aria-hidden="true" />
                <input id="setup-institution" name="institution" placeholder="Contoh: PKBM Cahaya Ilmu" required maxLength={300} autoComplete="organization" />
              </div>
            </div>
            <div className="epk-field">
              <label htmlFor="setup-name">Nama administrator</label>
              <div className="epk-input-wrap">
                <UserRound size={17} strokeWidth={1.8} className="epk-input-icon" aria-hidden="true" />
                <input id="setup-name" name="name" defaultValue="Administrator" placeholder="Nama lengkap" required minLength={2} maxLength={100} autoComplete="name" />
              </div>
            </div>
          </div>
        )}

        <div className="epk-field">
          <label htmlFor="identifier">{setup ? "Email administrator" : "Username"}</label>
          <div className="epk-input-wrap">
            <UserRound size={17} strokeWidth={1.8} className="epk-input-icon" aria-hidden="true" />
            <input
              id="identifier"
              name={setup ? "email" : "identifier"}
              type={setup ? "email" : "text"}
              defaultValue={setup ? "administrator@pkbm.sch.id" : undefined}
              placeholder={setup ? "nama@pkbm.sch.id" : "Username, NIP, atau email"}
              required
              maxLength={254}
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
            />
          </div>
        </div>

        <div className="epk-field">
          <div className="epk-label-row">
            <label htmlFor="password">Kata sandi</label>
            {!setup && (
              <button
                type="button"
                className="epk-forgot-link"
                onClick={() => setShowForgot(v => !v)}
              >
                Lupa?
              </button>
            )}
          </div>
          <div className="epk-input-wrap has-toggle">
            <Lock size={17} strokeWidth={1.8} className="epk-input-icon" aria-hidden="true" />
            <input
              id="password"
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
            <button
              type="button"
              className="epk-eye-btn"
              aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
              aria-pressed={showPassword}
              onClick={() => setShowPassword(v => !v)}
            >
              {showPassword ? <EyeOff size={18} strokeWidth={1.8} /> : <Eye size={18} strokeWidth={1.8} />}
            </button>
          </div>
          {capsLock && <small className="epk-caps">Caps Lock aktif</small>}
          {showForgot && !setup && (
            <p className="epk-forgot-note" role="status">
              Hubungi operator atau administrator PKBM Anda untuk mengatur ulang kata sandi akun.
            </p>
          )}
        </div>

        {!setup && (
          <div className="epk-grid">
            <div className="epk-field">
              <label htmlFor="pkbm-select">PKBM</label>
              <div className="epk-input-wrap">
                <Building2 size={16} strokeWidth={1.8} className="epk-input-icon" aria-hidden="true" />
                <select id="pkbm-select" name="pkbm" defaultValue={institutionName || ""} required>
                  <option value="" disabled>Pilih PKBM</option>
                  {institutionName && <option value={institutionName}>{institutionName}</option>}
                </select>
              </div>
            </div>
            <div className="epk-field">
              <label htmlFor="semester-select">Semester</label>
              <div className="epk-input-wrap">
                <CalendarRange size={16} strokeWidth={1.8} className="epk-input-icon" aria-hidden="true" />
                <select id="semester-select" name="semester" defaultValue={semester || ""} required>
                  <option value="" disabled>Pilih semester</option>
                  {semesters.map(value => <option key={value} value={value}>{value}</option>)}
                </select>
              </div>
            </div>
          </div>
        )}

        {error && <div role="alert" className="alert error epk-alert">{error}</div>}

        <button id="login-btn" type="submit" className="epk-submit" disabled={busy}>
          <span>{busy ? (setup ? "Mengaktifkan..." : "Memverifikasi...") : setup ? "Aktifkan Aplikasi" : "Masuk"}</span>
          {busy ? <LoaderCircle className="spin epk-loader" size={18} /> : <PaperPlaneDecor />}
        </button>

        {setup && (
          <p className="epk-setup-note">
            Satu instalasi untuk satu PKBM. Paket aktif mengikuti rombel semester berjalan.
          </p>
        )}
      </form>
    </AuthShell>
  );
}
