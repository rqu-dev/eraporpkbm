import { get, all } from "@/lib/db";
import { verifyReport } from "@/lib/domain";
import type { Report } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function Verify({ searchParams }: { searchParams: Promise<{ id?: string; sum?: string }> }) {
  const { id, sum } = await searchParams;
  const r = id ? get<Report>("reports", id) : undefined;
  if (!r || !verifyReport(r, sum)) {
    return (
      <main className="guide-page">
        <span className="eyebrow">VERIFIKASI DOKUMEN RAPOR</span>
        <h1>Dokumen tidak terverifikasi</h1>
        <p>ID dokumen atau checksum snapshot tidak cocok dengan arsip rapor terbit di server PKBM ini.</p>
      </main>
    );
  }
  const newer = all<Report>("reports").some(x => x.status === "PUBLISHED" && x.studentId === r.studentId && x.semester === r.semester && x.revision > r.revision);
  const publishedDate = r.publishedAt ? new Date(r.publishedAt).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }) : "—";
  return (
    <main className="guide-page">
      <span className="eyebrow">VERIFIKASI SNAPSHOT RAPOR</span>
      <h1>{newer ? "Arsip terbit · ada revisi lebih baru" : "Rapor terbit terverifikasi"}</h1>
      <p><strong>{r.snapshot.institution.name}</strong> (NPSN {r.snapshot.institution.npsn || "—"})</p>
      <div className="table-scroll" style={{ marginTop: 18 }}>
        <table>
          <tbody>
            <tr><td style={{ width: "34%" }}>Warga belajar</td><td><strong>{r.snapshot.student.name}</strong> · NISN {r.snapshot.student.nisn || "—"}</td></tr>
            <tr><td>Paket / rombel</td><td>Paket {r.snapshot.classroom.program} · {r.snapshot.classroom.name}</td></tr>
            <tr><td>Semester / revisi</td><td>{r.semester} · revisi {r.revision}</td></tr>
            <tr><td>Tanggal terbit</td><td>{publishedDate}</td></tr>
            <tr><td>ID dokumen</td><td><code>{r.id}</code></td></tr>
            <tr><td>SHA-256 snapshot</td><td><code>{r.checksum}</code></td></tr>
          </tbody>
        </table>
      </div>
      <p className="small-text">Verifikasi ini memeriksa kecocokan checksum snapshot pada server PKBM, bukan tanda tangan elektronik tersertifikasi (TTE).</p>
    </main>
  );
}
