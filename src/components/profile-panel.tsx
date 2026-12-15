"use client";
import { useState } from "react";
import { ChevronDown, KeyRound, Shield } from "lucide-react";
import type { Boot, Role } from "@/lib/types";
import { accountRoles } from "@/lib/access";
import { formatPersonName } from "@/lib/domain";
import styles from "./profile-panel.module.css";

const roleNames: Record<Role, string> = { admin: "Administrator", operator: "Operator", tutor: "Tutor", wali: "Wali Kelas", kepala: "Kepala PKBM", siswa: "Warga Belajar" };

export function ProfilePanel({ data, onPasswordChanged }: { data: Boot; onPasswordChanged: () => void }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const u = data.user;
  const self = data.users.find(x => x.id === u.id);
  const roles = accountRoles(u);
  const initials = u.name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join("").toLocaleUpperCase("id");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (newPassword !== confirm) { setMsg({ text: "Konfirmasi kata sandi baru tidak sama.", error: true }); return; }
    setBusy(true);
    try {
      const r = await fetch("/api/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "change-password", currentPassword, newPassword }) });
      const res = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(res.error || "Gagal mengganti kata sandi.");
      setCurrentPassword(""); setNewPassword(""); setConfirm("");
      setMsg({ text: "Kata sandi berhasil diperbarui." });
      onPasswordChanged();
    } catch (err) {
      setMsg({ text: err instanceof Error ? err.message : "Gagal mengganti kata sandi.", error: true });
    } finally { setBusy(false); }
  }

  return (
    <div className={styles.profile}>
      <section className={styles.identity} aria-label="Identitas pengguna">
        <span className={styles.avatar} aria-hidden="true">{initials}</span>
        <div>
          <p>{data.institution.name}</p>
          <h2>{formatPersonName(u)}</h2>
          <p>{roleNames[u.role]} · {u.active ? "Akun aktif" : "Akun nonaktif"}</p>
        </div>
      </section>
      <section className={`card ${styles.details}`}>
        <h2>Detail akun</h2>
        <dl>
          <div><dt>Nama pengguna</dt><dd>{u.username || "Belum diisi"}</dd></div>
          <div><dt>Email</dt><dd>{u.email || "Belum diisi"}</dd></div>
          <div><dt>NIP / NUPTK</dt><dd>{u.nip || "Belum diisi"}</dd></div>
          <div><dt>Peran akun</dt><dd>{roles.map(r => roleNames[r]).join(", ")}</dd></div>
          <div><dt>Terakhir terlihat (WIB)</dt><dd>{self?.lastSeenAt ? new Date(self.lastSeenAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" }) : "Belum tercatat"}</dd></div>
        </dl>
      </section>

      <details className={`card ${styles.security}`}>
        <summary><KeyRound size={19} aria-hidden="true" /><span>Ganti kata sandi</span><ChevronDown size={18} aria-hidden="true" /></summary>
        <form onSubmit={submit} className="form-panel stack" style={{ gap: 12 }}>
          <p className="muted">Gunakan minimal 10 karakter dan pilih kata sandi yang berbeda dari sebelumnya.</p>
          <label><span className="label">Kata sandi saat ini</span><input type="password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} required autoComplete="current-password" /></label>
          <label><span className="label">Kata sandi baru</span><input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} required minLength={10} autoComplete="new-password" /></label>
          <label><span className="label">Konfirmasi kata sandi baru</span><input type="password" value={confirm} onChange={e => setConfirm(e.target.value)} required minLength={10} autoComplete="new-password" /></label>
          {msg && <div role={msg.error ? "alert" : "status"} className={`alert ${msg.error ? "error" : "success"}`}>{msg.text}</div>}
          <div><button className="button primary" disabled={busy} type="submit"><Shield size={15} />{busy ? "Menyimpan..." : "Simpan Kata Sandi"}</button></div>
        </form>
      </details>
    </div>
  );
}
