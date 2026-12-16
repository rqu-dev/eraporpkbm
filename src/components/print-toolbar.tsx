"use client";
import { useEffect, useState } from "react";
import { ArrowLeft, Download, FileText, Printer, SlidersHorizontal, ZoomIn, ZoomOut } from "lucide-react";

const DOC_LABELS: Record<string, string> = {
  report: "Nilai Rapor",
  complete: "Pelengkap & Nilai Rapor",
  cover: "Pelengkap Rapor (5 Hal.)",
  leger: "Leger Nilai Kelas",
  receipt: "Tanda Terima Rapor",
  transcript: "Transkrip Lintas Semester"
};

export function PrintToolbar({ query, count, isTranscript }: { query: string; count: number; isTranscript?: boolean }) {
  const params = new URLSearchParams(query);
  const paper = params.get("paper") || "f4";
  const docType = params.get("type") || "report";
  const nipMode = params.get("nipMode") || "hide";
  const sigMode = params.get("sigMode") || "none";
  const qrCode = params.get("qr") === "1" ? "1" : "0";
  const ksPos = params.get("ksPos") || "bawah-tengah";
  const ml = params.get("ml") || "15";
  const mr = params.get("mr") || "15";
  const mt = params.get("mt") || "15";
  const mb = params.get("mb") || "10";
  const isDraft = params.get("preview") === "1";

  const [zoom, setZoom] = useState<number>(100);
  const [showControls, setShowControls] = useState(false);

  useEffect(() => {
    const el = document.querySelector<HTMLElement>(".paper-preview");
    if (!el) return;
    el.style.setProperty("--preview-zoom", String(zoom / 100));
  }, [zoom]);

  const backView = docType === "leger" ? "printLeger" : (docType === "cover" || docType === "receipt") ? "printSupplement" : "printReports";
  const update = (key: string, value: string) => {
    const next = new URLSearchParams(query);
    next.set(key, value);
    window.location.href = `/cetak?${next}`;
  };

  return (
    <div className="no-print print-studio-header">
      <div className="print-studio-bar">
        <div className="print-studio-left">
          <a className="ps-btn ps-btn-ghost" href={`/?view=${backView}`}>
            <ArrowLeft size={15} /><span>Kembali</span>
          </a>
          <div className="ps-divider" />
          <div className="ps-doc-meta">
            <span className="ps-doc-icon"><FileText size={15} /></span>
            <div>
              <strong>{isTranscript ? "Transkrip Nilai" : (DOC_LABELS[docType] || "Dokumen Rapor")}</strong>
              <small>
                {isTranscript ? `${count} semester` : `${count} dokumen`} · {paper.toUpperCase()} · Margin {ml}/{mr}/{mt}/{mb} mm
                {isDraft ? " · Pratinjau" : ""}
              </small>
            </div>
          </div>
        </div>

        <div className="print-studio-actions">
          <div className="ps-zoom-group" title="Skala pratinjau layar">
            <button type="button" className="ps-icon-btn" aria-label="Perkecil" onClick={() => setZoom(z => Math.max(70, z - 10))}>
              <ZoomOut size={14} />
            </button>
            <span>{zoom}%</span>
            <button type="button" className="ps-icon-btn" aria-label="Perbesar" onClick={() => setZoom(z => Math.min(130, z + 10))}>
              <ZoomIn size={14} />
            </button>
          </div>

          <button
            type="button"
            className={`ps-btn ps-btn-ghost ${showControls ? "is-open" : ""}`}
            onClick={() => setShowControls(v => !v)}
          >
            <SlidersHorizontal size={14} /><span>Opsi Cetak</span>
          </button>

          <a className="ps-btn ps-btn-secondary" href={`/api/pdf?${query}`}>
            <Download size={15} /><span>Unduh PDF</span>
          </a>

          <button type="button" className="ps-btn ps-btn-primary" onClick={() => window.print()}>
            <Printer size={15} /><span>Cetak Sekarang</span>
          </button>
        </div>
      </div>

      {showControls && (
        <div className="print-studio-drawer">
          {!isTranscript && (
            <label>
              <span>Jenis Dokumen</span>
              <select value={docType} onChange={e => update("type", e.target.value)}>
                <option value="report">Nilai Rapor</option>
                <option value="complete">Pelengkap &amp; Nilai Rapor</option>
                <option value="cover">Pelengkap Rapor (5 Hal.)</option>
                <option value="leger">Leger Nilai Kelas</option>
                <option value="receipt">Tanda Terima Rapor</option>
              </select>
            </label>
          )}
          <label>
            <span>Ukuran Kertas</span>
            <select value={paper} onChange={e => update("paper", e.target.value)}>
              <option value="a4">A4 (210 × 297 mm)</option>
              <option value="f4">F4 / Folio (215 × 330 mm)</option>
              <option value="letter">Letter (216 × 279 mm)</option>
            </select>
          </label>
          <form className="print-margin-form" onSubmit={event => {
            event.preventDefault();
            const next = new URLSearchParams(query);
            new FormData(event.currentTarget).forEach((value, key) => next.set(key, String(value)));
            window.location.href = `/cetak?${next}`;
          }}>
            <fieldset>
              <legend>Margin manual (mm)</legend>
              {[
                ["ml", "Kiri", ml], ["mr", "Kanan", mr],
                ["mt", "Atas", mt], ["mb", "Bawah", mb]
              ].map(([key, label, value]) => (
                <label key={key}>{label}
                  <input name={key} type="number" min={5} max={50} required defaultValue={value} />
                </label>
              ))}
              <button className="ps-btn ps-btn-secondary" type="submit">Terapkan margin</button>
            </fieldset>
          </form>
          <label>
            <span>Watermark</span>
            <select value={params.get("watermark") === "none" ? "none" : "logo"} onChange={e => update("watermark", e.target.value)}>
              <option value="logo">Logo PKBM (jika tersedia)</option>
              <option value="none">Tanpa watermark</option>
            </select>
          </label>
          <label>
            <span>Tampil NIP</span>
            <select value={nipMode} onChange={e => update("nipMode", e.target.value)}>
              <option value="hide">Tanpa NIP</option>
              <option value="show">Tampilkan NIP</option>
            </select>
          </label>
          <label>
            <span>Tanda Tangan KS</span>
            <select value={sigMode} onChange={e => update("sigMode", e.target.value)}>
              <option value="none">Tanpa Gambar TTD</option>
              <option value="image">Tampilkan Gambar TTD</option>
            </select>
          </label>
          <label>
            <span>QR Verifikasi</span>
            <select value={qrCode} onChange={e => update("qr", e.target.value)}>
              <option value="0">Sembunyikan (default)</option>
              <option value="1">Tampilkan QR</option>
            </select>
          </label>
          {(docType === "report" || docType === "complete") && (
            <label>
              <span>Posisi TTD KS</span>
              <select value={ksPos} onChange={e => update("ksPos", e.target.value)}>
                <option value="bawah-tengah">Bawah Tengah (Resmi 2 Baris)</option>
                <option value="sejajar">Sejajar Wali Kelas</option>
              </select>
            </label>
          )}
        </div>
      )}

      <div className="print-studio-hint">
        Tips cetak: pilih ukuran kertas <strong>{paper.toUpperCase()}</strong>, skala <strong>100% (Default)</strong>, dan nonaktifkan <em>Headers &amp; footers</em> pada dialog cetak browser, atau klik <strong>Unduh PDF</strong> untuk hasil presisi otomatis.
      </div>
    </div>
  );
}
