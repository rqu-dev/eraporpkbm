import { BookOpen, Building2, KeyRound, LogIn } from "lucide-react";
import { BrandIcon } from "./brand-mark";
import { ThemeToggle } from "./theme-toggle";
import { LoginWallpaper } from "./login-wallpaper";
import { APP_VERSION } from "@/lib/version";

type AuthShellProps = {
  active?: "login" | "portal" | "setup";
  institutionName?: string;
  institutionLogo?: string;
  semester?: string;
  subtitle?: string;
  children: React.ReactNode;
};

const SAFE_RASTER_DATA_URI = /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

export function AuthShell({
  active = "login",
  institutionName = "",
  institutionLogo = "",
  subtitle,
  children
}: AuthShellProps) {
  const safeLogo = institutionLogo && SAFE_RASTER_DATA_URI.test(institutionLogo) ? institutionLogo : "";
  const isSetup = active === "setup";
  const bannerLead = active === "portal" ? "PORTAL" : isSetup ? "AKTIVASI" : "SISTEM";
  const bannerAccent = "eRapor PK";
  const currentYear = new Date().getFullYear();
  const yearLabel = currentYear > 2026 ? `2026–${currentYear}` : "2026";

  return (
    <div className="epk-root">
      {/* Rotating desktop wallpapers (hidden on mobile) */}
      <LoginWallpaper />
      <div className="epk-overlay" aria-hidden="true" />

      {/* Top utility controls */}
      <div className="epk-utils">
        <a href="/panduan" className="epk-util-btn" aria-label="Panduan eRapor PK">
          <BookOpen size={15} aria-hidden="true" />
          <span>Panduan</span>
        </a>
        <ThemeToggle />
      </div>

      {/* Mobile-first top-aligned layout -> Desktop centered floating glass card */}
      <div className="epk-stage">
        <main className={`epk-card${isSetup ? " is-setup" : ""}`}>
          {/* 1. Header Logo Bar */}
          <header className="epk-head">
            <a href="/" className="epk-brand" aria-label="Beranda eRapor PK">
              <BrandIcon size={36} />
              <span className="epk-brand-text">
                <strong>eRapor PK</strong>
                <span>Pendidikan Kesetaraan · Dapodik</span>
              </span>
            </a>

            <div className="epk-emblems" aria-label="Identitas lembaga">
              <span className="epk-emblem" title={institutionName || "PKBM"}>
                {safeLogo ? (
                  <img src={safeLogo} alt={institutionName ? `Logo ${institutionName}` : "Logo PKBM"} />
                ) : (
                  <Building2 size={18} strokeWidth={1.9} aria-hidden="true" />
                )}
              </span>
            </div>
          </header>

          {/* 2. Welcome text on login; gradient-framed banner on portal/setup */}
          {active === "login" ? (
            <div className="epk-welcome">
              <h1 id="login-title">Selamat datang</h1>
              <p>Silahkan masuk</p>
            </div>
          ) : (
            <div className="epk-banner">
              <span className="epk-banner-line" aria-hidden="true" />
              <h1 id="login-title" className="epk-title">
                <span className="epk-title-lead">{bannerLead}</span>{" "}
                <span className="epk-title-accent">{bannerAccent}</span>
              </h1>
              <span className="epk-banner-line" aria-hidden="true" />
              {subtitle && <p className="epk-subtitle">{subtitle}</p>}
            </div>
          )}

          {/* 3. Form Slot */}
          <div className="epk-body">{children}</div>

          {/* 4. Alternative mode link (shown only on portal to return to staff login) */}
          {active === "portal" && (
            <>
              <div className="epk-divider" role="separator">
                <span>atau</span>
              </div>
              <a href="/" className="epk-alt-btn">
                <LogIn size={17} strokeWidth={2} className="epk-alt-icon" aria-hidden="true" />
                <span>Masuk Staf &amp; Tutor</span>
                <span className="epk-alt-sub">Admin / Tutor</span>
              </a>
            </>
          )}

          {/* 5. Footer inside card */}
          <footer className="epk-footer">
            <span>
              © {yearLabel} <strong>eRapor PK</strong> ·{" "}
              <a
                href="https://github.com/rqu-dev/eraporpkbm"
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: "inherit", textDecoration: "underline", textUnderlineOffset: 2 }}
              >
                Developer
              </a>
            </span>
            <span className="epk-version" aria-label={`Versi aplikasi ${APP_VERSION}`}>
              v{APP_VERSION}
            </span>
          </footer>
        </main>
      </div>

      {/* Mobile-only bottom navigation panel */}
      {!isSetup && (
        <nav className="epk-bottom-nav" aria-label="Navigasi bawah">
          <a href="/" className={`epk-bottom-item${active === "login" ? " is-active" : ""}`}>
            <LogIn size={18} strokeWidth={active === "login" ? 2.2 : 1.8} aria-hidden="true" />
            <span>Masuk</span>
          </a>
          <a href="/panduan" className="epk-bottom-item">
            <BookOpen size={18} strokeWidth={1.8} aria-hidden="true" />
            <span>Panduan</span>
          </a>
        </nav>
      )}
    </div>
  );
}
