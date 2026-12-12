"use client";
import { useEffect, useState } from "react";
import { CheckCircle2, ShieldAlert } from "lucide-react";
import type { CentralSyncConfirmation, Report } from "@/lib/types";

export function SendGrades({
  reports,
  semester,
  defaultProgram = "",
  sentReceipts = {},
  centralSyncConfirmations = {},
  onConfirmCentral,
  onSent
}: {
  reports: Report[];
  semester?: string;
  defaultProgram?: "" | "A" | "B" | "C";
  sentReceipts?: Record<string, { sent: number; total: number }>;
  centralSyncConfirmations?: Record<string, CentralSyncConfirmation>;
  onConfirmCentral?: (payload: { program: "A" | "B" | "C"; semester: string; status: "unconfirmed" | "confirmed" | "failed"; note?: string }) => Promise<boolean>;
  onSent?: () => void;
}) {
  const [programScope, setProgramScope] = useState<"" | "A" | "B" | "C">(defaultProgram);
  const [id, setId] = useState("");
  const [preview, setPreview] = useState<{ confirmation: string; rows: { name: string; score: number; order: number; code: string }[] } | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const [centralProgram, setCentralProgram] = useState<"A" | "B" | "C">(defaultProgram || "B");
  const [centralStatus, setCentralStatus] = useState<"unconfirmed" | "confirmed" | "failed">("confirmed");
  const [centralNote, setCentralNote] = useState("");
  const [centralBusy, setCentralBusy] = useState(false);

  useEffect(() => {
    setProgramScope(defaultProgram);
    if (defaultProgram) setCentralProgram(defaultProgram);
    setId("");
    setPreview(null);
  }, [defaultProgram]);

  const allPublished = reports.filter(
    r => r.status === "PUBLISHED" && !reports.some(other => other.studentId === r.studentId && other.revision > r.revision)
  );
  const published = programScope
    ? allPublished.filter(r => r.snapshot.classroom.program === programScope)
    : allPublished;

  const sentFull = published.filter(r => sentReceipts[r.id] && sentReceipts[r.id].sent >= sentReceipts[r.id].total).length;
  const selectedReport = published.find(r => r.id === id);

  async function submit() {
    setBusy(true);
    setMessage("");
    try {
      const targetProgram = programScope || selectedReport?.snapshot.classroom.program;
      const response = await fetch("/api/dapodik/nilai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reportId: id,
          confirmation: preview?.confirmation,
          ...(targetProgram ? { program: targetProgram } : {})
        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      if (!preview) setPreview(result);
      else {
        setMessage(`${result.acknowledged} nilai diterima Web Service Dapodik lokal. Status sinkronisasi ke Dapodik pusat tetap perlu konfirmasi operator secara terpisah.`);
        setPreview(null);
        onSent?.();
      }
    } catch (e) {
      setPreview(null);
      setMessage(e instanceof Error ? e.message : "Pengiriman gagal.");
    } finally {
      setBusy(false);
    }
  }

  async function saveCentralConfirmation() {
    if (!onConfirmCentral || !semester) return;
    setCentralBusy(true);
    try {
      const ok = await onConfirmCentral({
        program: centralProgram,
        semester,
        status: centralStatus,
        note: centralNote.trim() || undefined
      });
      if (ok) setCentralNote("");
    } finally {
      setCentralBusy(false);
    }
  }

  const activeSemester = semester || reports[0]?.semester || "";

  return (
    <div className="stack">
      <section className="card form-panel">
        <div className="card-heading" style={{ paddingLeft: 0, paddingRight: 0 }}>
          <div>
            <h2>Pengiriman Nilai Rapor Terbit ke Dapodik Lokal</h2>
            <p>
              Pengiriman dilakukan terpisah per paket agar tidak terjadi lintas paket. Rapor harus memuat ID mapel Dapodik sesuai pembelajaran rombel dan email administrator terdaftar di Dapodik.
            </p>
          </div>
          <span className={`badge ${sentFull === published.length && published.length ? "green" : "blue"}`}>
            {sentFull}/{published.length} terkirim lokal
          </span>
        </div>

        <div className="form-grid" style={{ marginBottom: 12 }}>
          <label>
            Cakupan Paket Pengiriman
            <select
              disabled={busy}
              value={programScope}
              onChange={e => {
                setProgramScope(e.target.value as "" | "A" | "B" | "C");
                setId("");
                setPreview(null);
                setMessage("");
              }}
            >
              <option value="">Semua paket ({allPublished.length} rapor terbit)</option>
              <option value="B">Paket B — Setara SMP (VII–IX)</option>
              <option value="C">Paket C — Setara SMA (X–XII)</option>
              <option value="A">Paket A — Setara SD (opsional)</option>
            </select>
          </label>

          <label>
            Rapor terbit
            <select
              disabled={busy}
              value={id}
              onChange={e => {
                setId(e.target.value);
                setPreview(null);
                setMessage("");
              }}
            >
              <option value="">Pilih rapor…</option>
              {published.map(r => {
                const rec = sentReceipts[r.id];
                const tag = rec ? (rec.sent >= rec.total ? " · Terkirim lokal" : ` · Sebagian ${rec.sent}/${rec.total}`) : "";
                return (
                  <option key={r.id} value={r.id}>
                    [Paket {r.snapshot.classroom.program}] {r.snapshot.student.name} · {r.snapshot.classroom.name} · revisi {r.revision}{tag}
                  </option>
                );
              })}
            </select>
          </label>
        </div>

        {!published.length && (
          <p className="muted" style={{ marginTop: 6 }}>
            Belum ada rapor terbit pada cakupan paket dan semester ini.
          </p>
        )}

        {preview && (
          <div className="field-note" style={{ marginTop: 10 }}>
            <div>
              <strong>Pratinjau Nilai Siap Kirim · Paket {selectedReport?.snapshot.classroom.program} ({preview.rows.length} mapel):</strong>
              <ul style={{ marginTop: 8, paddingLeft: 18 }}>
                {preview.rows.map(r => (
                  <li key={r.code}>
                    Urutan {r.order} · {r.name} ({r.code}): <strong>{r.score}</strong>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        <div style={{ marginTop: 14 }}>
          <button className="button primary" disabled={!id || busy} onClick={submit}>
            {busy ? "Memproses…" : preview ? "Konfirmasi kirim ke Dapodik" : "Periksa dan tampilkan pratinjau"}
          </button>
        </div>
        {message && (
          <p role="status" className="small-text" style={{ marginTop: 10 }}>
            {message}
          </p>
        )}
      </section>

      {onConfirmCentral && activeSemester && (
        <section className="card form-panel">
          <div className="card-heading" style={{ paddingLeft: 0, paddingRight: 0 }}>
            <div>
              <h2>Status Sinkronisasi Dapodik Pusat (Terpisah dari Kirim Lokal)</h2>
              <p>
                Pengiriman Web Service hanya menulis ke Dapodik lokal. Sinkronisasi ke server pusat tetap dilakukan operator melalui aplikasi Dapodik resmi, lalu dicatat statusnya di sini.
              </p>
            </div>
          </div>

          <div className="table-scroll" style={{ marginBottom: 14 }}>
            <table className="responsive-table ta-table">
              <thead>
                <tr>
                  <th>Paket</th>
                  <th>Status Pusat</th>
                  <th>Operator &amp; Waktu</th>
                  <th>Catatan</th>
                </tr>
              </thead>
              <tbody>
                {(["B", "C", "A"] as const).map(pkg => {
                  const rec = centralSyncConfirmations[`${activeSemester}:${pkg}`];
                  const statusLabel =
                    rec?.status === "confirmed"
                      ? "Dikonfirmasi Operator"
                      : rec?.status === "failed"
                        ? "Gagal Menurut Operator"
                        : "Belum Dikonfirmasi";
                  const tone = rec?.status === "confirmed" ? "green" : rec?.status === "failed" ? "amber" : "neutral";
                  return (
                    <tr key={pkg}>
                      <td data-label="Paket"><span className="badge blue">Paket {pkg}</span></td>
                      <td data-label="Status Pusat">
                        <span className={`ta-pill with-dot ${tone}`}><i />{statusLabel}</span>
                      </td>
                      <td data-label="Operator">
                        {rec ? `${rec.actor} · ${new Date(rec.at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}` : <span className="muted">—</span>}
                      </td>
                      <td data-label="Catatan">{rec?.note || <span className="muted">—</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="cocurricular-template-controls">
            <select
              aria-label="Paket konfirmasi sinkron pusat"
              value={centralProgram}
              onChange={e => setCentralProgram(e.target.value as "A" | "B" | "C")}
              style={{ maxWidth: 160 }}
            >
              <option value="B">Paket B</option>
              <option value="C">Paket C</option>
              <option value="A">Paket A</option>
            </select>
            <select
              aria-label="Status sinkron pusat"
              value={centralStatus}
              onChange={e => setCentralStatus(e.target.value as "unconfirmed" | "confirmed" | "failed")}
              style={{ maxWidth: 220 }}
            >
              <option value="confirmed">Dikonfirmasi Operator</option>
              <option value="unconfirmed">Belum Dikonfirmasi</option>
              <option value="failed">Gagal Menurut Operator</option>
            </select>
            <input
              aria-label="Catatan bukti sinkron pusat"
              value={centralNote}
              onChange={e => setCentralNote(e.target.value)}
              placeholder="Contoh: Sinkron Dapodik v2026 berhasil pukul 14.20 WIB…"
            />
            <button
              type="button"
              className="button secondary"
              disabled={centralBusy}
              onClick={() => void saveCentralConfirmation()}
            >
              {centralStatus === "failed" ? <ShieldAlert size={14} /> : <CheckCircle2 size={14} />}
              Catat Status Pusat
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
