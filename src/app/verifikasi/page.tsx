import type { Metadata } from "next";
import { all, get } from "@/lib/db";
import { verifyReport } from "@/lib/domain";
import type { Report } from "@/lib/types";

export const metadata: Metadata = {
  title: "Verifikasi Dokumen Rapor - Ruang Rapor",
  robots: { index: false, follow: false },
};

function fmtDate(value?: string) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("id-ID", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Jakarta" });
}

export default async function VerifikasiPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const id = (params.id || "").trim();
  const sum = (params.sum || "").trim();
  const report = id ? get<Report>("reports", id) : undefined;
  const valid = !!report && !!sum && report.status === "PUBLISHED" && verifyReport(report, sum);
  const foundButMismatch = !!report && !!sum && !verifyReport(report, sum);
  const notPublished = !!report && report.status !== "PUBLISHED";
  const newer = !!report && all<Report>("reports").some(x => x.status === "PUBLISHED" && x.studentId === report.studentId && x.semester === report.semester && x.revision > report.revision);

  const statusLabel = valid ? (newer ? "DOKUMEN TERVERIFIKASI (ADA REVISI LEBIH BARU)" : "DOKUMEN TERVERIFIKASI") : "DOKUMEN TIDAK VALID";
  const statusNote = valid
    ? (newer
      ? "Data dokumen cocok dengan arsip terbit di sistem. Catatan: ada revisi rapor yang lebih baru untuk warga belajar dan semester ini."
      : "Data dokumen ditemukan di sistem dan kode verifikasi cocok.")
    : !id || !sum
      ? "Tautan verifikasi tidak lengkap."
      : !report
        ? "Dokumen tidak ditemukan di sistem."
        : notPublished
          ? "Dokumen ditemukan tetapi belum berstatus terbit."
          : foundButMismatch
            ? "Kode verifikasi tidak cocok dengan dokumen ini."
            : "Dokumen tidak dapat diverifikasi.";

  const s = report?.snapshot;
  const rows: [string, string][] = report ? [
    ["Nama Warga Belajar", s?.student.name || "-"],
    ["NISN", s?.student.nisn || "-"],
    ["NIS", s?.student.nis || "-"],
    ["Satuan Pendidikan", s?.institution.name || "-"],
    ["NPSN", s?.institution.npsn || "-"],
    ["Paket / Fase", `Paket ${s?.classroom.program || "-"} / Fase ${s?.classroom.phase || "-"}`],
    ["Rombel", s?.classroom.name || "-"],
    ["Semester", report.semester || "-"],
    ["Status Rapor", report.status === "PUBLISHED" ? "Terbit" : report.status],
    ["Revisi", String(report.revision ?? 0)],
    ["Tanggal Terbit", fmtDate(report.publishedAt)],
    ["ID Dokumen", report.id],
    ["Kode Verifikasi", report.checksum],
  ] : [];

  return (
    <main style={{ minHeight: "100vh", background: "#f1f5f9", padding: "24px 16px", fontFamily: "Arial, sans-serif", color: "#0f172a" }}>
      <div style={{ maxWidth: 760, margin: "0 auto" }}>
        <div style={{ background: "#fff", border: "1px solid #cbd5e1", borderRadius: 12, overflow: "hidden", boxShadow: "0 6px 24px rgba(15,23,42,.06)" }}>
          <div style={{ padding: "20px 24px", background: valid ? "#166534" : "#991b1b", color: "#fff" }}>
            <p style={{ margin: 0, fontSize: 12, letterSpacing: 1.2, opacity: .9 }}>VERIFIKASI DOKUMEN RAPOR</p>
            <h1 style={{ margin: "6px 0 4px", fontSize: 24, lineHeight: 1.25 }}>{statusLabel}</h1>
            <p style={{ margin: 0, fontSize: 14, opacity: .95 }}>{statusNote}</p>
          </div>

          <div style={{ padding: "20px 24px" }}>
            {report ? (
              <>
                <p style={{ margin: "0 0 14px", fontSize: 14, color: "#334155", lineHeight: 1.6 }}>
                  Halaman ini menampilkan hasil pemeriksaan kecocokan kode verifikasi dokumen rapor pada sistem Ruang Rapor.
                </p>
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
                    <tbody>
                      {rows.map(([label, value]) => (
                        <tr key={label}>
                          <td style={{ width: 220, padding: "10px 12px", borderBottom: "1px solid #e2e8f0", color: "#475569", verticalAlign: "top" }}>{label}</td>
                          <td style={{ padding: "10px 12px", borderBottom: "1px solid #e2e8f0", fontWeight: 600, wordBreak: "break-word" }}>{value}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <div style={{ padding: "10px 0 4px" }}>
                <p style={{ margin: 0, fontSize: 14, color: "#334155", lineHeight: 1.7 }}>
                  Pastikan QR code dipindai langsung dari dokumen rapor yang diterbitkan oleh sistem. Jika masalah berlanjut, hubungi satuan pendidikan penerbit.
                </p>
                {id ? <p style={{ margin: "12px 0 0", fontSize: 13, color: "#64748b" }}>ID yang diminta: <code>{id}</code></p> : null}
              </div>
            )}
          </div>

          <div style={{ padding: "14px 24px", borderTop: "1px solid #e2e8f0", background: "#f8fafc", fontSize: 12, color: "#64748b", lineHeight: 1.6 }}>
            Verifikasi ini menunjukkan kecocokan data dokumen dengan catatan yang tersimpan di sistem. Halaman ini bukan tanda tangan elektronik tersertifikasi.
          </div>
        </div>
      </div>
    </main>
  );
}
