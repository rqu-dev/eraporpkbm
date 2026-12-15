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
  return <main className="login-shell">
    <dialog ref={dialog} aria-labelledby="initial-password-title" onCancel={event => event.preventDefault()}
      style={{ margin: "auto", width: "min(420px, 94vw)", border: "1px solid var(--border)", borderRadius: 16, padding: 24, background: "var(--surface)", color: "var(--text)" }}>
      <form onSubmit={save} className="stack">
        <span className="muted">Berhasil masuk</span>
        <h1 id="initial-password-title">Ganti kata sandi awal</h1>
        <p>Buat kata sandi pribadi minimal 10 karakter sebelum membuka dashboard.</p>
        <label>Kata sandi baru<input name="newPassword" type="password" autoComplete="new-password" required minLength={10} maxLength={128} autoFocus /></label>
        <label>Konfirmasi kata sandi baru<input name="confirm" type="password" autoComplete="new-password" required minLength={10} maxLength={128} /></label>
        {error && <div role="alert" className="alert error">{error}</div>}
        <button className="button primary" disabled={busy}>{busy ? "Menyimpan…" : "Simpan dan lanjutkan"}</button>
      </form>
      <form method="post" action="/api/auth"><input type="hidden" name="action" value="logout" /><button disabled={busy} className="text-button">Keluar</button></form>
    </dialog>
  </main>;
}
