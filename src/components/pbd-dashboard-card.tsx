"use client";
import { useEffect, useState } from "react";
import { ArrowRight, FileSpreadsheet, Sparkles, TrendingDown, TrendingUp } from "lucide-react";
import type { PbdStore } from "@/lib/pbd";

const fmtRp = (n: number) => `Rp${Math.round(n || 0).toLocaleString("id-ID")}`;

export function PbdDashboardCard({ onNavigate }: { onNavigate: (view: string) => void }) {
  const [store, setStore] = useState<PbdStore | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch("/api/pbd", { cache: "no-store", credentials: "same-origin" })
      .then(r => (r.ok ? r.json() : null))
      .then(res => {
        if (!alive) return;
        if (res?.store) setStore(res.store);
        setReady(true);
      })
      .catch(() => {
        if (alive) setReady(true);
      });
    return () => { alive = false; };
  }, []);

  if (!ready) return null;

  const indicators = store?.indicators || [];
  const measured = indicators.filter(i => i.spectrum !== "Tidak Tersedia");
  const merah = measured.filter(i => i.spectrum === "Merah").length;
  const kuning = measured.filter(i => i.spectrum === "Kuning").length;
  const hijau = measured.filter(i => i.spectrum === "Hijau").length;
  const biru = measured.filter(i => i.spectrum === "Biru").length;
  const naCount = indicators.length - measured.length;
  const topPriorities = [...measured]
    .sort((a, b) => b.priorityScore - a.priorityScore)
    .slice(0, 3);
  const paguTotal = (store?.paguReguler || 0) + (store?.paguKinerja || 0);
  const rkasTotal = (store?.rkasItems || []).reduce((s, r) => s + r.totalPrice, 0);
  const analysisKey = store?.aiAnalyses ? Object.keys(store.aiAnalyses)[0] : "";
  const latestAnalysis = analysisKey ? store?.aiAnalyses?.[analysisKey] : null;
  const programs = [...new Set(indicators.map(i => i.program || "UMUM"))];

  return (
    <section className="card">
      <div className="card-heading">
        <div>
          <h2>
            Analisa Rapor Pendidikan (PBD){" "}
            {store?.year && indicators.length > 0 && (
              <span className="count-pill">{store.year}</span>
            )}
          </h2>
          <p>
            {indicators.length > 0
              ? `Pemetaan mutu ${programs.map(p => (p === "UMUM" ? "Umum" : p === "PAUD" ? "PAUD" : `Paket ${p}`)).join(", ")} · IRB → RKT/RKJP → Simulasi ARKAS.`
              : "Unggah file Excel resmi Rapor Pendidikan untuk analisa otomatis & penyusunan RKT/RKAS."}
          </p>
        </div>
        <button type="button" className="button tiny primary" onClick={() => onNavigate("pbd")}>
          <Sparkles size={13} />{indicators.length > 0 ? "Buka Analisa" : "Unggah Excel"} <ArrowRight size={13} />
        </button>
      </div>

      {indicators.length > 0 ? (
        <div style={{ padding: "0 16px 16px", display: "grid", gap: 12 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(135px, 1fr))", gap: 8 }}>
            <div style={{ background: "var(--surface-alt)", padding: "10px 12px", borderRadius: 10 }}>
              <small className="muted" style={{ fontSize: 11 }}>Terukur / Total</small>
              <div style={{ fontSize: 17, fontWeight: 700 }}>{measured.length} / {indicators.length}</div>
              <small className="muted" style={{ fontSize: 11 }}>{naCount > 0 ? `${naCount} N/A` : "Lengkap"}</small>
            </div>
            <div style={{ background: "var(--surface-alt)", padding: "10px 12px", borderRadius: 10 }}>
              <small className="muted" style={{ fontSize: 11 }}>Spektrum Mutu</small>
              <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginTop: 4 }}>
                {merah > 0 && <span className="badge red">{merah}</span>}
                {kuning > 0 && <span className="badge amber">{kuning}</span>}
                {hijau > 0 && <span className="badge green">{hijau}</span>}
                {biru > 0 && <span className="badge blue">{biru}</span>}
              </div>
            </div>
            <div style={{ background: "var(--surface-alt)", padding: "10px 12px", borderRadius: 10 }}>
              <small className="muted" style={{ fontSize: 11 }}>Program RKT/RKJP</small>
              <div style={{ fontSize: 17, fontWeight: 700 }}>{store?.rktActivities.length || 0}</div>
              <small className="muted" style={{ fontSize: 11 }}>
                {(store?.rktActivities || []).filter(a => a.needsBudget).length} berbiaya
              </small>
            </div>
            <div style={{ background: "var(--surface-alt)", padding: "10px 12px", borderRadius: 10 }}>
              <small className="muted" style={{ fontSize: 11 }}>Simulasi ARKAS</small>
              <div style={{ fontSize: 15, fontWeight: 700 }}>{fmtRp(rkasTotal)}</div>
              <small className="muted" style={{ fontSize: 11 }}>
                {paguTotal > 0 ? `Pagu ${fmtRp(paguTotal)}` : "Atur pagu"}
              </small>
            </div>
          </div>

          {latestAnalysis?.executiveSummary && (
            <div style={{ fontSize: 12.5, lineHeight: 1.5, background: "var(--surface-alt)", padding: "10px 12px", borderRadius: 10 }}>
              <strong>Ringkasan AI/Analitik:</strong> {latestAnalysis.executiveSummary}
            </div>
          )}

          {topPriorities.length > 0 && (
            <div style={{ display: "grid", gap: 6 }}>
              <small className="muted" style={{ fontWeight: 600 }}>Prioritas Intervensi Tertinggi (MCDA):</small>
              {topPriorities.map(ind => (
                <div
                  key={ind.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    padding: "7px 10px",
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                    fontSize: 12.5
                  }}
                >
                  <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    <strong>{ind.code}</strong> · {ind.name}
                  </span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                    <strong>{ind.scoreDisplay || (ind.score !== null ? ind.score : "N/A")}</strong>
                    {ind.delta !== null && (
                      <span style={{ fontSize: 11, color: ind.delta >= 0 ? "var(--green)" : "#dc2626", display: "inline-flex", alignItems: "center", gap: 2 }}>
                        {ind.delta >= 0 ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                        {ind.delta > 0 ? "+" : ""}{ind.delta}
                      </span>
                    )}
                    <span className={`badge ${ind.spectrum === "Merah" ? "red" : ind.spectrum === "Kuning" ? "amber" : ind.spectrum === "Hijau" ? "green" : "blue"}`}>
                      {ind.spectrum}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div style={{ padding: "0 16px 16px", display: "flex", alignItems: "center", gap: 10, fontSize: 13 }} className="muted">
          <FileSpreadsheet size={18} />
          <span>Belum ada data Rapor Pendidikan yang diunggah. Klik <strong>Unggah Excel</strong> untuk memulai analisa otomatis.</span>
        </div>
      )}
    </section>
  );
}
