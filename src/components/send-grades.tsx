"use client";
import { useState } from "react";
import type { Report } from "@/lib/types";
export function SendGrades({ reports, sentReceipts = {}, onSent }: { reports: Report[]; sentReceipts?: Record<string, { sent: number; total: number }>; onSent?: () => void }) {
  const [id, setId] = useState("");
  const [preview,setPreview] = useState<{ confirmation: string; rows: { name: string; score: number; order:number; code:string }[] } | null>(null);
  const [message,setMessage] = useState("");
  const [busy,setBusy] = useState(false);
  async function submit() {
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/dapodik/nilai",{ method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({reportId:id, confirmation:preview?.confirmation}) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      if (!preview) setPreview(result);
      else { setMessage(`${result.acknowledged} nilai dikonfirmasi Dapodik.`); setPreview(null); onSent?.(); }
    } catch(e) { setPreview(null); setMessage(e instanceof Error ? e.message : "Pengiriman gagal."); }
    finally { setBusy(false); }
  }
  const published = reports.filter(r => r.status === "PUBLISHED" && !reports.some(other => other.studentId === r.studentId && other.revision > r.revision));
  const sentFull = published.filter(r => sentReceipts[r.id] && sentReceipts[r.id].sent >= sentReceipts[r.id].total).length;
  return <section className="card form-panel"><div className="card-heading" style={{ paddingLeft: 0, paddingRight: 0 }}><div><h2>Pengiriman rapor terbit</h2><p>Rapor harus memuat ID mata pelajaran Dapodik yang sesuai pembelajaran rombel. Email administrator harus terdaftar di Dapodik.</p></div><span className={`badge ${sentFull === published.length && published.length ? "green" : "blue"}`}>{sentFull}/{published.length} terkirim</span></div>
    <label>Rapor terbit<select disabled={busy} value={id} onChange={e => { setId(e.target.value); setPreview(null); setMessage(""); }}><option value="">Pilih rapor…</option>{published.map(r => { const rec = sentReceipts[r.id]; const tag = rec ? (rec.sent >= rec.total ? " · Terkirim" : ` · Sebagian ${rec.sent}/${rec.total}`) : ""; return <option key={r.id} value={r.id}>{r.snapshot.student.name} · {r.snapshot.classroom.name} · revisi {r.revision}{tag}</option>; })}</select></label>
    {!published.length && <p className="muted" style={{ marginTop: 10 }}>Belum ada rapor terbit pada semester ini.</p>}
    {preview && <ul style={{ marginTop: 12, paddingLeft: 18 }}>{preview.rows.map(r => <li key={r.code}>Urutan {r.order} · {r.name} ({r.code}): <strong>{r.score}</strong></li>)}</ul>}
    <div style={{ marginTop: 14 }}><button className="button primary" disabled={!id || busy} onClick={submit}>{busy ? "Memproses…" : preview ? "Konfirmasi kirim ke Dapodik" : "Periksa dan tampilkan pratinjau"}</button></div>
    {message && <p role="status" className="small-text">{message}</p>}
  </section>;
}
