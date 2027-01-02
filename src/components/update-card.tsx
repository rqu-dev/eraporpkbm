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
        <div>
          <h2>3. Cek &amp; Instal Pembaruan Sistem</h2>
          <p>Periksa versi terbaru dari GitHub resmi dan pasang pembaruan langsung dengan progres unduh &amp; instalasi.</p>
        </div>
        {info ? (
          <span className={`badge ${info.hasUpdate ? "amber" : "green"}`}>
            {info.hasUpdate ? `Tersedia v${info.latestVersion}` : "Sudah Terbaru"}
          </span>
        ) : (
          <span className="badge neutral">Pembaruan</span>
        )}
      </div>

      <div className="form-panel stack" style={{ gap: 14 }}>
        <div className="button-group" style={{ flexWrap: "wrap" }}>
          <button
            type="button"
            className="button secondary"
            disabled={checking || installing}
            onClick={() => void checkUpdate()}
          >
            <RefreshCw size={15} />
            {checking ? "Memeriksa…" : "Cek Pembaruan"}
          </button>

          {info?.hasUpdate && isAdminOnly && !done && (
            <button
              type="button"
              className="button primary"
              disabled={installing}
              onClick={() => void installUpdate()}
            >
              <Download size={15} />
              {installing ? "Mengunduh & Memasang…" : `Unduh & Pasang v${info.latestVersion}`}
            </button>
          )}

          {info?.releaseUrl && (
            <a className="button secondary" href={info.releaseUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink size={15} />Catatan Rilis
            </a>
          )}
        </div>

        {info && (
          <div className="field-note">
            <CheckCircle2 size={17} />
            <div>
              <strong>
                Versi Terpasang: v{info.currentVersion} · Versi Terbaru: v{info.latestVersion}
              </strong>
              {info.publishedAt && (
                <p style={{ margin: "3px 0 0" }}>
                  Rilis {info.releaseName} · {new Date(info.publishedAt).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}
                </p>
              )}
              {info.hasUpdate && info.releaseNotes && (
                <pre style={{ margin: "8px 0 0", whiteSpace: "pre-wrap", fontFamily: "inherit", fontSize: 12, color: "var(--muted)" }}>
                  {info.releaseNotes}
                </pre>
              )}
            </div>
          </div>
        )}

        {(installing || percent > 0) && (
          <div className="stack" style={{ gap: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
              <span>{stage || "Memproses pembaruan…"}</span>
              <strong>{percent}%</strong>
            </div>
            <div style={{ height: 8, borderRadius: 999, background: "var(--line, #e2e8f0)", overflow: "hidden" }}>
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
                  borderRadius: 8,
                  background: "#0f172a",
                  color: "#cbd5e1",
                  fontSize: 11.5,
                  maxHeight: 150,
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
          <div className="field-note" style={{ borderColor: "#fecaca", background: "#fef2f2", color: "#991b1b" }}>
            <span>{error}</span>
          </div>
        )}

        <div className="field-note">
          <ShieldCheck size={17} />
          <span>
            Pembaruan hanya menarik kode resmi dari <code>rqu-dev/eraporpkbm</code>. Folder <code>data/</code> dan <code>.env.local</code> tidak pernah ditimpa.
          </span>
        </div>
      </div>
    </section>
  );
}
