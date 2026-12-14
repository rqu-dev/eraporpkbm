"use client";
import { useEffect, useMemo, useState } from "react";
import { KeyRound, RefreshCw, Search, UserCheck } from "lucide-react";

type Item = { studentId: string; studentName: string; nisn: string; classroomId: string; username: string; active: boolean; hasAccount: boolean; mustChangePassword: boolean };

export function StudentAccountsManager({ classNameById }: { classNameById: (id: string) => string }) {
  const [items, setItems] = useState<Item[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");

  async function load() {
    const r = await fetch("/api/student-accounts", { cache: "no-store" });
    const d = await r.json();
    if (r.ok) setItems(d.items || []);
  }
  useEffect(() => { void load(); }, []);

  async function save(studentId: string, payload: { resetPassword?: boolean; active?: boolean }) {
    setBusy(studentId); setMsg("");
    try {
      const r = await fetch("/api/student-accounts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ studentId, ...payload }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Gagal menyimpan akun.");
      setMsg(payload.resetPassword ? "Kata sandi akun direset ke sandi awal." : "Akun warga belajar diperbarui.");
      await load();
    } catch (e) { setMsg(e instanceof Error ? e.message : "Gagal."); }
    finally { setBusy(""); }
  }

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return items.filter(i => !s || i.studentName.toLowerCase().includes(s) || (i.nisn||"").includes(s) || (i.username||"").toLowerCase().includes(s));
  }, [items, q]);

  return (
    <div className="card" style={{ marginTop: 16 }}>
      <div className="card-heading" style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
        <div>
          <h2>Akun Login Warga Belajar</h2>
          <p>Buat akun agar warga belajar dapat masuk dan melihat rapor lengkap. Username default: NISN (atau nama). Sandi awal: <strong>pkbm123456</strong>.</p>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <div className="search-field" style={{ minWidth: 220 }}>
            <Search size={15} />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Cari nama / NISN?" />
          </div>
          <button type="button" className="button secondary tiny" onClick={() => void load()}><RefreshCw size={13} />Muat</button>
        </div>
      </div>
      {msg && <div className="field-note" style={{ margin: "0 18px 12px" }}>{msg}</div>}
      <div className="table-scroll">
        <table className="responsive-table">
          <thead><tr><th>Warga Belajar</th><th>Rombel</th><th>Username</th><th>Status Akun</th><th style={{ textAlign: "right" }}>Aksi</th></tr></thead>
          <tbody>
            {filtered.slice(0, 200).map(it => (
              <tr key={it.studentId}>
                <td data-label="Warga Belajar"><strong>{it.studentName}</strong><small className="cell-sub">NISN: {it.nisn || "?"}</small></td>
                <td data-label="Rombel">{classNameById(it.classroomId) || "?"}</td>
                <td data-label="Username">{it.username || <span className="muted">Belum ada</span>}</td>
                <td data-label="Status">{it.hasAccount ? <span className={`badge ${it.active ? "green" : "amber"}`}>{it.active ? "Aktif" : "Nonaktif"}</span> : <span className="badge neutral">Belum dibuat</span>}</td>
                <td data-label="Aksi" style={{ textAlign: "right" }}>
                  <div className="row-actions" style={{ justifyContent: "flex-end" }}>
                    {!it.hasAccount ? (
                      <button type="button" className="button tiny primary" disabled={busy===it.studentId} onClick={() => void save(it.studentId, { active: true, resetPassword: true })}><UserCheck size={13} />Buat Akun</button>
                    ) : (
                      <>
                        <button type="button" className="button tiny secondary" disabled={busy===it.studentId} onClick={() => void save(it.studentId, { resetPassword: true })}><KeyRound size={13} />Reset Sandi</button>
                        <button type="button" className="button tiny secondary" disabled={busy===it.studentId} onClick={() => void save(it.studentId, { active: !it.active })}>{it.active ? "Nonaktifkan" : "Aktifkan"}</button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {!filtered.length && <tr><td colSpan={5} style={{ padding: 18, color: "var(--muted)" }}>Tidak ada data warga belajar.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
