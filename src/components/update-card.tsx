"use client";

import { useState } from "react";
import { CheckCircle2, Download, ExternalLink, RefreshCw, ShieldCheck } from "lucide-react";

type UpdateInfo = {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseName: string;
  releaseNotes: string;
  publishedAt: string;
  releaseUrl: string;
};

export function UpdateCard({ isAdminOnly }: { isAdminOnly: boolean }) {
  const [checking, setChecking] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [info, setInfo] = useState<UpdateInfo | null>(null);
  const [error, setError] = useState("");
  const [stage, setStage] = useState("");
  const [percent, setPercent] = useState(0);
  const [logs, setLogs] = useState<string[]>([]);
  const [done, setDone] = useState(false);

  async function checkUpdate() {
    setChecking(true);
    setError("");
    setDone(false);
    try {
      const res = await fetch("/api/system/update", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memeriksa pembaruan.");
      setInfo(data as UpdateInfo);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memeriksa pembaruan.");
    } finally {
      setChecking(false);
    }
  }

  async function installUpdate() {
    setInstalling(true);
    setError("");
    setDone(false);
    setLogs([]);
    setPercent(5);
    setStage("Memulai proses pembaruan…");
    try {
      const res = await fetch("/api/system/update", { method: "POST" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Gagal memulai pembaruan.");
      }
      if (!res.body) throw new Error("Aliran progres pembaruan tidak tersedia.");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done: streamDone, value } = await reader.read();
        if (streamDone) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const raw of lines) {
          const line = raw.trim();
          if (!line) continue;
          try {
            const ev = JSON.parse(line) as { stage?: string; percent?: number; log?: string; done?: boolean; error?: string };
            if (ev.stage) setStage(ev.stage);
            if (typeof ev.percent === "number") setPercent(ev.percent);
            if (ev.log) setLogs(prev => [...prev.slice(-80), ev.log!]);
            if (ev.error) setError(ev.error);
            if (ev.done) setDone(true);
          } catch {
            // ignore malformed progress chunk
          }
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Pembaruan gagal.");
    } finally {
      setInstalling(false);
    }
  }

  return (
    <section className="card">
      <div className="card-heading">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span className="alpine-icon-ring ring-primary" style={{ width: 36, height: 36, flexShrink: 0 }}>
            <RefreshCw size={16} />
          </span>
          <div>
            <h2 style={{ margin: 0 }}>Pembaruan Sistem</h2>
            <p style={{ margin: "2px 0 0" }}>Cek versi terbaru &amp; pasang update dengan progres langsung.</p>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          {info && (
            <span className={`badge ${info.hasUpdate ? "amber" : "green"}`}>
              {info.hasUpdate ? `Tersedia v${info.latestVersion}` : `v${info.currentVersion} · Terbaru`}
            </span>
          )}
          <button
            type="button"
            className="button secondary"
            disabled={checking || installing}
            onClick={() => void checkUpdate()}
          >
            <RefreshCw size={14} />
            {checking ? "Memeriksa…" : "Cek Pembaruan"}
          </button>
          {info?.hasUpdate && isAdminOnly && !done && (
            <button
              type="button"
              className="button primary"
              disabled={installing}
              onClick={() => void installUpdate()}
            >
              <Download size={14} />
              {installing ? "Memasang…" : `Pasang v${info.latestVersion}`}
            </button>
          )}
        </div>
      </div>

      {(info || installing || percent > 0 || error) && (
        <div className="form-panel stack" style={{ gap: 12 }}>
          {info && (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", padding: "10px 14px", borderRadius: 10, background: "var(--surface-alt)", border: "1px solid var(--border)", fontSize: 12.5 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <CheckCircle2 size={16} style={{ color: info.hasUpdate ? "#d97706" : "#16a34a", flexShrink: 0 }} />
                <span>
                  Terpasang <strong>v{info.currentVersion}</strong> · Terbaru <strong>v{info.latestVersion}</strong>
                  {info.publishedAt ? ` · ${new Date(info.publishedAt).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}` : ""}
                </span>
              </div>
              {info.releaseUrl && (
                <a href={info.releaseUrl} target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12, fontWeight: 600 }}>
                  Catatan Rilis <ExternalLink size={12} />
                </a>
              )}
            </div>
          )}

          {info?.hasUpdate && info.releaseNotes && (
            <pre style={{ margin: 0, padding: "10px 12px", borderRadius: 10, background: "var(--surface-alt)", border: "1px solid var(--border)", whiteSpace: "pre-wrap", fontFamily: "inherit", fontSize: 12, color: "var(--muted)", maxHeight: 140, overflowY: "auto" }}>
              {info.releaseNotes}
            </pre>
          )}

          {(installing || percent > 0) && (
            <div className="stack" style={{ gap: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, fontWeight: 600 }}>
                <span>{stage || "Memproses pembaruan…"}</span>
                <span>{percent}%</span>
              </div>
              <div style={{ height: 7, borderRadius: 999, background: "var(--border, #e2e8f0)", overflow: "hidden" }}>
                <div
                  style={{
                    height: "100%",
                    width: `${Math.min(100, Math.max(0, percent))}%`,
                    background: done ? "#16a34a" : "var(--primary, #1d4ed8)",
                    transition: "width .25s ease"
                  }}
                />
              </div>
              {logs.length > 0 && (
                <pre
                  style={{
                    margin: 0,
                    padding: "10px 12px",
                    borderRadius: 10,
                    background: "#0f172a",
                    color: "#cbd5e1",
                    fontSize: 11,
                    maxHeight: 140,
                    overflowY: "auto",
                    fontFamily: "Consolas, monospace",
                    whiteSpace: "pre-wrap"
                  }}
                >
                  {logs.join("\n")}
                </pre>
              )}
            </div>
          )}

          {error && (
            <div className="field-note" style={{ margin: 0, borderColor: "#fecaca", background: "#fef2f2", color: "#991b1b" }}>
              <span>{error}</span>
            </div>
          )}
        </div>
      )}

      <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 18px", borderTop: "1px solid var(--border)", fontSize: 11.5, color: "var(--muted)" }}>
        <ShieldCheck size={14} style={{ flexShrink: 0 }} />
        <span>Sumber resmi <code>rqu-dev/eraporpkbm</code> · Folder <code>data/</code> &amp; <code>.env.local</code> tetap aman.</span>
      </div>
    </section>
  );
}
