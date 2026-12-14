"use client";
import { useState } from "react";
import { BadgeCheck, KeyRound, Shield, UserRound } from "lucide-react";
import type { Boot, Role } from "@/lib/types";
import { formatPersonName } from "@/lib/domain";

const roleNames: Record<Role, string> = { admin: "Administrator", operator: "Operator", tutor: "Tutor", wali: "Wali Kelas", kepala: "Kepala PKBM", siswa: "Warga Belajar" };

export function ProfilePanel({ data, onPasswordChanged }: { data: Boot; onPasswordChanged: () => void }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const u = data.user;
  const self = data.users.find(x => x.id === u.id);
  const roles = (u.extraRoles && u.extraRoles.length ? [u.role, ...u.extraRoles.filter(r => r !== u.role)] : [u.role]) as Role[];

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
    <div className="grid two" style={{ alignItems: "start" }}>
      <section className="card">
        <div className="card-heading"><div><h2>Detail Akun</h2><p>Informasi utama akun Anda.</p></div><span className="badge blue"><UserRound size={13} />Profil</span></div>
        <div style={{ display: "grid", gap: 12 }}>
          <div><span className="muted">Nama</span><div><strong>{formatPersonName(u)}</strong></div></div>
          <div><span className="muted">Username / Email</span><div>{u.email || u.username || "-"}</div></div>
          <div><span className="muted">Peran</span><div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{roles.map(r => <span key={r} className="badge blue">{roleNames[r] || r}</span>)}</div></div>
          <div><span className="muted">NIP / NUPTK</span><div>{u.nip || "-"}</div></div>
          <div><span className="muted">Status</span><div>{u.active ? <span className="badge green"><BadgeCheck size={12} />Aktif</span> : <span className="badge amber">Nonaktif</span>}</div></div>
          <div><span className="muted">Terakhir terlihat</span><div>{self?.lastSeenAt ? new Date(self.lastSeenAt).toLocaleString("id-ID") : "-"}</div></div>
        </div>
      </section>

      <section className="card">
        <div className="card-heading"><div><h2>Keamanan</h2><p>Ganti kata sandi akun Anda.</p></div><span className="badge amber"><KeyRound size={13} />Password</span></div>
        <form onSubmit={submit} className="form-panel stack" style={{ gap: 12 }}>
          <label><span className="label">Kata sandi saat ini</span><input type="password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} required autoComplete="current-password" /></label>
          <label><span className="label">Kata sandi baru</span><input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} required minLength={10} autoComplete="new-password" /></label>
          <label><span className="label">Konfirmasi kata sandi baru</span><input type="password" value={confirm} onChange={e => setConfirm(e.target.value)} required minLength={10} autoComplete="new-password" /></label>
          {msg && <div className={`alert ${msg.error ? "error" : "success"}`}>{msg.text}</div>}
          <div><button className="button primary" disabled={busy} type="submit"><Shield size={15} />{busy ? "Menyimpan..." : "Simpan Kata Sandi"}</button></div>
        </form>
      </section>
    </div>
  );
}
