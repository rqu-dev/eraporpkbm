"use client";
import { ArrowLeft, Download, Printer } from "lucide-react";
export function PrintToolbar({ query, count, isTranscript }: { query: string; count: number; isTranscript?: boolean }) {
  const params = new URLSearchParams(query);
  const paper = params.get("paper") || "a4";
  const docType = params.get("type") || "report";
  const backView = docType === "leger" ? "printLeger" : (docType === "cover" || docType === "receipt") ? "printSupplement" : "printReports";
  const update = (key: string, value: string) => {
    const next = new URLSearchParams(query);
    next.set(key, value);
    window.location.href = `/cetak?${next}`;
  };
  return <div className="no-print">
    <div className="print-toolbar">
      <a className="button secondary" href={`/?view=${backView}`}><ArrowLeft size={16} />Kembali</a>
      <span className="muted">{isTranscript ? `Transkrip · ${count} semester` : `${count} dokumen`}</span>
      <div className="button-group">
        {!isTranscript && <select aria-label="Jenis cetakan" defaultValue={docType} onChange={e => update("type", e.target.value)}>
          <option value="report">Rapor semester</option><option value="complete">Pelengkap dan rapor semester</option>
          <option value="cover">Pelengkap rapor</option><option value="leger">Leger nilai final</option><option value="receipt">Tanda terima rapor</option>
        </select>}
        <select aria-label="Ukuran kertas" defaultValue={paper} onChange={e => update("paper", e.target.value)}>
          <option value="a4">Kertas A4</option><option value="f4">Kertas F4 / Folio</option><option value="letter">Kertas Letter</option>
        </select>
        <a className="button secondary" href={`/api/pdf?${query}`}><Download size={16} />PDF</a>
        <button className="button primary" onClick={() => window.print()}><Printer size={16} />Cetak</button>
      </div>
    </div>
    <p className="print-note">Gunakan ukuran kertas yang dipilih dan nonaktifkan header/footer browser saat mencetak.</p>
  </div>;
}
