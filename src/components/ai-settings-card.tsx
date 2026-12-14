"use client";
import { useEffect, useState } from "react";
import { Check, LoaderCircle, ShieldCheck, Sparkles } from "lucide-react";
import type { AiConfig, AiProvider, AiRolePolicy, Role } from "@/lib/types";
import { staffRoles } from "@/lib/access";

const ROLE_LABELS: Record<Role, string> = {
  admin: "Administrator",
  operator: "Operator",
  tutor: "Tutor",
  wali: "Wali Kelas",
  kepala: "Kepala PKBM",
  siswa: "Warga Belajar"
};

export function AiSettingsCard({
  initialConfig,
  onSaved
}: {
  initialConfig: AiConfig;
  onSaved: (message: string, isError?: boolean) => void;
}) {
  const [provider, setProvider] = useState<AiProvider>(initialConfig.provider);
  const [model, setModel] = useState(initialConfig.model);
  const [baseUrl, setBaseUrl] = useState(initialConfig.baseUrl);
  const [apiKey, setApiKey] = useState("");
  const [clearApiKey, setClearApiKey] = useState(false);
  const [hasApiKey, setHasApiKey] = useState(initialConfig.hasApiKey);
  const [policies, setPolicies] = useState<Record<Role, AiRolePolicy>>(initialConfig.rolePolicies);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setProvider(initialConfig.provider);
    setModel(initialConfig.model);
    setBaseUrl(initialConfig.baseUrl);
    setHasApiKey(initialConfig.hasApiKey);
    setPolicies(initialConfig.rolePolicies);
  }, [initialConfig]);

  function updatePolicy<K extends keyof AiRolePolicy>(role: Role, key: K, value: AiRolePolicy[K]) {
    setPolicies(prev => ({
      ...prev,
      [role]: { ...prev[role], [key]: value }
    }));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save-config",
          config: {
            provider,
            model,
            baseUrl,
            ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
            ...(clearApiKey ? { clearApiKey: true } : {}),
            rolePolicies: policies
          }
        })
      });
      const result = await res.json() as { error?: string; config?: AiConfig };
      if (!res.ok) throw new Error(result.error || "Gagal menyimpan pengaturan AI.");
      if (result.config) setHasApiKey(result.config.hasApiKey);
      setApiKey("");
      setClearApiKey(false);
      onSaved("Pengaturan AI dan hak akses per peran berhasil disimpan.");
    } catch (err) {
      onSaved(err instanceof Error ? err.message : "Gagal menyimpan pengaturan AI.", true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="card archive-card">
      <div className="card-heading">
        <div>
          <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Sparkles size={18} />Pengaturan AI &amp; Hak Akses per Peran
          </h2>
          <p>Atur mesin AI (lokal bawaan atau API eksternal) serta izin fitur AI untuk setiap role pengguna</p>
        </div>
        <span className={`badge ${provider === "local" ? "blue" : hasApiKey ? "green" : "amber"}`}>
          {provider === "local" ? "Lokal (Offline)" : hasApiKey ? `${provider.toUpperCase()} aktif` : `${provider.toUpperCase()} · butuh API key`}
        </span>
      </div>

      <form className="form-panel stack" onSubmit={save} style={{ gap: 16 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
          <button type="button" onClick={() => setProvider("local")} style={{ textAlign: "left", padding: "14px 16px", borderRadius: 14, border: `1px solid ${provider === "local" ? "var(--primary, #2563eb)" : "var(--border)"}`, background: provider === "local" ? "rgba(37,99,235,.06)" : "var(--surface)", cursor: "pointer" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <strong style={{ fontSize: 13, color: "var(--text)" }}>Lokal (Offline)</strong>
              <span className={`badge ${provider === "local" ? "green" : "neutral"}`}>{provider === "local" ? "Aktif" : "Pilih"}</span>
            </div>
            <p style={{ margin: "6px 0 0", fontSize: 12, color: "var(--muted)", lineHeight: 1.6 }}>Mesin cerdas bawaan, tanpa API key, berjalan di server.</p>
          </button>
          <button type="button" onClick={() => { if (provider === "local") setProvider("gemini"); }} style={{ textAlign: "left", padding: "14px 16px", borderRadius: 14, border: `1px solid ${provider !== "local" ? "var(--primary, #2563eb)" : "var(--border)"}`, background: provider !== "local" ? "rgba(37,99,235,.06)" : "var(--surface)", cursor: "pointer" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <strong style={{ fontSize: 13, color: "var(--text)" }}>API Eksternal (Custom)</strong>
              <span className={`badge ${provider !== "local" ? "green" : "neutral"}`}>{provider !== "local" ? "Aktif" : "Pilih"}</span>
            </div>
            <p style={{ margin: "6px 0 0", fontSize: 12, color: "var(--muted)", lineHeight: 1.6 }}>Gunakan endpoint API sendiri (sesuaikan format, model, URL, dan key).</p>
          </button>
        </div>

        {provider === "local" ? (
          <div className="field-note" style={{ margin: 0 }}>
            <Sparkles size={16} />
            <span>Mode lokal aktif. Tidak perlu model, endpoint, atau API key. Fitur AI tetap mengikuti izin per peran di bawah.</span>
          </div>
        ) : (
          <div className="form-grid">
            <label>
              Format API
              <select value={provider} onChange={e => setProvider(e.target.value as AiProvider)}>
                <option value="gemini">Gemini-compatible</option>
                <option value="openai">OpenAI-compatible</option>
              </select>
            </label>
            <label>
              Model AI
              <input
                value={model}
                onChange={e => setModel(e.target.value)}
                placeholder={provider === "openai" ? "gpt-4o-mini" : "gemini-2.5-flash"}
              />
            </label>
            <label>
              Base URL Endpoint (opsional)
              <input
                type="url"
                value={baseUrl}
                onChange={e => setBaseUrl(e.target.value)}
                placeholder={provider === "openai" ? "https://api.openai.com/v1" : "https://generativelanguage.googleapis.com"}
              />
            </label>
            <label>
              API Key (disimpan hanya di server)
              <input
                type="password"
                autoComplete="new-password"
                value={apiKey}
                onChange={e => { setApiKey(e.target.value); setClearApiKey(false); }}
                placeholder={hasApiKey ? "Tersimpan · kosongkan untuk mempertahankan" : "Masukkan API key provider"}
              />
            </label>
            {hasApiKey && (
              <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: "12.5px", flexDirection: "row", gridColumn: "1 / -1" }}>
                <input type="checkbox" checked={clearApiKey} onChange={e => setClearApiKey(e.target.checked)} />
                Hapus API key tersimpan di server
              </label>
            )}
          </div>
        )}

        <div className="table-scroll" style={{ marginTop: 4 }}>
          <table className="responsive-table">
            <thead>
              <tr>
                <th>Peran (Role)</th>
                <th>Aktifkan AI</th>
                <th>Generate TP (Fase)</th>
                <th>Analisis Pembelajaran</th>
                <th>Bantu Deskripsi</th>
                <th style={{ width: "130px" }}>Batas / hari (0=bebas)</th>
              </tr>
            </thead>
            <tbody>
              {staffRoles.map(role => {
                const p = policies[role];
                return (
                  <tr key={role}>
                    <td data-label="Peran"><strong>{ROLE_LABELS[role]}</strong></td>
                    <td data-label="Aktifkan AI">
                      <input type="checkbox" checked={p.enabled} onChange={e => updatePolicy(role, "enabled", e.target.checked)} />
                    </td>
                    <td data-label="Generate TP">
                      <input type="checkbox" disabled={!p.enabled} checked={p.generateTp} onChange={e => updatePolicy(role, "generateTp", e.target.checked)} />
                    </td>
                    <td data-label="Analisis">
                      <input type="checkbox" disabled={!p.enabled} checked={p.analyzeLearning} onChange={e => updatePolicy(role, "analyzeLearning", e.target.checked)} />
                    </td>
                    <td data-label="Deskripsi">
                      <input type="checkbox" disabled={!p.enabled} checked={p.draftDescription} onChange={e => updatePolicy(role, "draftDescription", e.target.checked)} />
                    </td>
                    <td data-label="Batas/hari">
                      <input
                        className="inline-score-input"
                        type="number"
                        min={0}
                        max={1000}
                        disabled={!p.enabled}
                        value={p.dailyLimit}
                        onChange={e => updatePolicy(role, "dailyLimit", Math.max(0, Number(e.target.value) || 0))}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="field-note">
          <ShieldCheck size={16} />
          <span>
            Otorisasi AI diperiksa langsung di server pada setiap permintaan sesuai peran aktif dan kuota harian. API key tidak pernah dikirim ke browser.
          </span>
        </div>

        <div className="form-actions">
          <button type="submit" className="button primary" disabled={saving}>
            {saving ? <LoaderCircle size={16} className="spin" /> : <Check size={16} />}
            Simpan pengaturan AI
          </button>
        </div>
      </form>
    </section>
  );
}
