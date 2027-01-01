"use client";
import { useEffect, useRef, useState } from "react";

export function InitialPasswordDialog() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { dialog.current?.showModal(); }, []);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const newPassword = form.get("newPassword");
    if (newPassword !== form.get("confirm")) {
      setError("Konfirmasi kata sandi tidak cocok.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/auth", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "replace-initial-password", newPassword })
      });
      if (!response.ok) throw new Error((await response.json()).error);
      window.location.replace("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Kata sandi belum tersimpan.");
      setBusy(false);
    }
  }
  return (
    <main className="ash-root">
      <div className="ash-ambient" aria-hidden="true" />
      <dialog
        ref={dialog}
        aria-labelledby="initial-password-title"
        onCancel={event => event.preventDefault()}
        className="ash-dialog"
      >
        <div className="ash-card-head" style={{ textAlign: "left", marginBottom: 18 }}>
          <span className="ash-pill is-primary" style={{ marginBottom: 10 }}>Berhasil masuk</span>
          <h1 id="initial-password-title">Ganti kata sandi awal</h1>
          <p>Buat kata sandi pribadi minimal 10 karakter sebelum membuka dashboard.</p>
        </div>
        <form onSubmit={save} className="ash-form">
          <label className="ash-field">
            <span>Kata sandi baru</span>
            <div className="ash-input-wrap">
              <input name="newPassword" type="password" autoComplete="new-password" required minLength={10} maxLength={128} autoFocus style={{ paddingLeft: 12 }} />
            </div>
          </label>
          <label className="ash-field">
            <span>Konfirmasi kata sandi baru</span>
            <div className="ash-input-wrap">
              <input name="confirm" type="password" autoComplete="new-password" required minLength={10} maxLength={128} style={{ paddingLeft: 12 }} />
            </div>
          </label>
          {error && <div role="alert" className="alert error ash-alert">{error}</div>}
          <button className="button primary ash-submit" disabled={busy}>{busy ? "Menyimpan…" : "Simpan dan lanjutkan"}</button>
        </form>
        <div className="ash-card-footer">
          <form method="post" action="/api/auth">
            <input type="hidden" name="action" value="logout" />
            <button disabled={busy} className="text-button">Keluar</button>
          </form>
        </div>
      </dialog>
    </main>
  );
}
