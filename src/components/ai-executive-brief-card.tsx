"use client";
import { useState } from "react";
import { ArrowRight, LoaderCircle, Sparkles } from "lucide-react";

type DomainScore = {
  domain: string;
  score: number;
  status: "Kritis" | "Perlu Perhatian" | "Baik" | "Unggul";
  summary: string;
};

type DecisionItem = {
  id: string;
  domain: string;
  priority: "Kritis" | "Tinggi" | "Sedang" | "Optimal";
  title: string;
  evidence: string;
  recommendation: string;
  targetView: string;
};

type BriefReport = {
  generatedAt: string;
  provider: string;
  semester: string;
  overallScore: number;
  overallLabel: string;
  executiveSummary: string;
  domainScores: DomainScore[];
  decisions: DecisionItem[];
};

const TONE_BADGE: Record<string, string> = {
  Kritis: "red",
  "Perlu Perhatian": "amber",
  Tinggi: "amber",
  Sedang: "blue",
  Baik: "green",
  Unggul: "blue",
  Optimal: "green"
};

export function AiExecutiveBriefCard({
  semester,
  program = "",
  onNavigate
}: {
  semester: string;
  program?: string;
  onNavigate: (view: string) => void;
}) {
  const [report, setReport] = useState<BriefReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function runBrief() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "executive-brief", semester, program })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Gagal menjalankan analisa AI Core.");
      setReport(json.report as BriefReport);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat analisa.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card adm-span-wide">
      <div className="card-heading" style={{ flexWrap: "wrap", gap: 8 }}>
        <div>
          <h2 style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <Sparkles size={15} style={{ color: "#005bbf" }} />
            <span>AI Core · Analisa Keputusan Lintas Sistem</span>
            {report && (
              <span className="badge blue" style={{ fontSize: 10 }}>
                {report.provider === "local" ? "Expert Engine Lokal" : `AI: ${report.provider.toUpperCase()}`}
              </span>
            )}
          </h2>
          <p>Sintesis mendalam lintas Akademik, Kehadiran, Rapor, PBD, dan Anggaran BOSP.</p>
        </div>
        <button type="button" className="button tiny primary" disabled={busy} onClick={() => void runBrief()}>
          {busy ? <LoaderCircle size={13} className="spin" /> : <Sparkles size={13} />}
          {busy ? "Menganalisa…" : report ? "Perbarui Analisa" : "Jalankan Analisa"}
        </button>
      </div>

      {error && <p className="alert error" style={{ margin: "0 16px 12px" }}>{error}</p>}

      {!report && !busy && !error && (
        <p className="muted" style={{ margin: 0, padding: "0 16px 14px", fontSize: 12.5 }}>
          Klik <strong>Jalankan Analisa</strong> untuk menghasilkan skor kesehatan 5 domain dan rekomendasi keputusan prioritas secara otomatis.
        </p>
      )}

      {report && (
        <div style={{ padding: "0 16px 16px", display: "grid", gap: 12 }}>
          <div style={{ padding: "11px 14px", borderRadius: 11, background: "linear-gradient(135deg,#f0f6ff 0%,#f8fafc 100%)", border: "1px solid #bfdbfe", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
            <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.5, color: "#0f172a", flex: "1 1 320px" }}>
              {report.executiveSummary}
            </p>
            <div style={{ textAlign: "right", flexShrink: 0 }}>
              <small className="muted" style={{ display: "block", fontSize: 10, fontWeight: 700, textTransform: "uppercase" }}>Indeks Sistem</small>
              <strong style={{ fontSize: 22, color: "#005bbf", fontVariantNumeric: "tabular-nums" }}>{report.overallScore}</strong>
              <span className="muted" style={{ fontSize: 11 }}> / 100</span>
              <div><span className={`badge ${report.overallScore >= 85 ? "blue" : report.overallScore >= 70 ? "green" : "amber"}`}>{report.overallLabel}</span></div>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 8 }}>
            {report.domainScores.map(d => (
              <div key={d.domain} style={{ padding: "9px 11px", borderRadius: 10, background: "var(--surface-alt)", border: "1px solid var(--border)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 4 }}>
                  <strong style={{ fontSize: 11.5 }}>{d.domain}</strong>
                  <span className={`badge ${TONE_BADGE[d.status] || "neutral"}`} style={{ fontSize: 9.5 }}>{d.score}</span>
                </div>
                <div className="adm-mini-track" style={{ margin: "6px 0 4px" }}>
                  <span style={{ width: `${d.score}%`, background: d.score >= 85 ? "#1a73e8" : d.score >= 70 ? "var(--green)" : d.score >= 50 ? "var(--amber)" : "#dc2626" }} />
                </div>
                <small className="muted" style={{ fontSize: 10.5, display: "block" }}>{d.summary}</small>
              </div>
            ))}
          </div>

          <div style={{ display: "grid", gap: 6 }}>
            <strong style={{ fontSize: 12, color: "var(--muted)", textTransform: "uppercase", letterSpacing: ".03em" }}>
              Rekomendasi Keputusan Prioritas ({report.decisions.length})
            </strong>
            {report.decisions.map(item => (
              <div key={item.id} style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10, padding: "9px 11px", borderRadius: 10, background: "var(--surface-alt)", border: "1px solid var(--border)" }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    <span className={`badge ${TONE_BADGE[item.priority] || "neutral"}`}>{item.priority}</span>
                    <span className="badge neutral">{item.domain}</span>
                    <strong style={{ fontSize: 12.5 }}>{item.title}</strong>
                  </div>
                  <small className="muted" style={{ display: "block", marginTop: 3, fontSize: 11.5 }}>{item.evidence}</small>
                  <small style={{ display: "block", marginTop: 2, fontSize: 11.5, color: "var(--text)" }}><strong>Tindakan:</strong> {item.recommendation}</small>
                </div>
                <button type="button" className="button tiny secondary" style={{ flexShrink: 0 }} onClick={() => onNavigate(item.targetView)}>
                  Buka <ArrowRight size={12} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
