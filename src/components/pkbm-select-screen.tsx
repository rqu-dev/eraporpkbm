"use client";
import { useState } from "react";
import { ArrowRight, GraduationCap, LogOut } from "lucide-react";
import type { Account, Institution } from "@/lib/types";
import { APP_VERSION } from "@/lib/version";
import { BrandIcon } from "./brand-mark";
import { ThemeToggle } from "./theme-toggle";

export function PkbmSelectScreen({ institution }: {
  user: Account;
  institution: Institution;
  semesters: string[];
  summary: { classCount: number; studentCount: number; paketA: number; paketB: number; paketC: number };
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function logout() {
    setBusy(true);
    try {
      const response = await fetch("/api/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "logout" }) });
      if (!response.ok) throw new Error("Tidak dapat keluar. Coba lagi.");
      window.location.href = "/";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Tidak dapat keluar.");
      setBusy(false);
    }
  }
  return <main className="login-shell login-editorial">
    <header className="login-topbar">
      <a href="/" className="brand login-brand"><BrandIcon size={40} /><span className="brand-wordmark">e-Rapor</span></a>
      <div className="login-top-actions"><ThemeToggle /><button type="button" className="button tiny secondary" disabled={busy} onClick={() => void logout()}><LogOut size={14} />Keluar</button></div>
    </header>
    <div className="login-center">
      <section className="login-panel" style={{ width: "100%", maxWidth: 440, borderRadius: 24 }}>
        <div className="login-heading"><h1 style={{ fontSize: 24 }}>Pilih PKBM</h1><p>Pilih lembaga untuk membuka ruang kerja.</p></div>
        <div className="login-pkbm-card" style={{ borderRadius: 16, padding: "14px 14px" }}>
          <span className="login-pkbm-logo">{institution.logo ? <img src={institution.logo} alt="" /> : <GraduationCap size={24} />}</span>
          <div className="login-pkbm-meta"><strong>{institution.name}</strong>{institution.npsn && <span>NPSN {institution.npsn}</span>}</div>
        </div>
        {error && <p role="alert" className="alert error">{error}</p>}
        <a href="/?view=dashboard" className="button primary login-submit" style={{ borderRadius: 14 }}>Pilih <ArrowRight size={16} /></a>
        <button type="button" disabled={busy} onClick={() => void logout()} style={{ marginTop: 10, background: "none", border: 0, color: "var(--muted)", fontSize: 12, cursor: "pointer", padding: "6px 4px", display: "inline-flex", alignItems: "center", gap: 6, alignSelf: "center" }}>
          <LogOut size={13} />Kembali ke halaman login
        </button>
      </section>
    </div>
    <footer className="login-footer"><span className="login-footer-brand"><strong>e-Rapor PKBM</strong><span>Pendidikan Kesetaraan</span></span><span className="login-version">v{APP_VERSION}</span></footer>
  </main>;
}
