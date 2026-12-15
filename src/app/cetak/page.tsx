import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { accessibleReports, liveWaliNamesMap, previewReports, studentTranscriptReports } from "@/lib/report-access";
import { paperCss, parsePrintOptions, printableHtml, printStyles } from "@/lib/printing";
import { PrintToolbar } from "@/components/print-toolbar";
import { PdfPaperPreview } from "@/components/pdf-paper-preview";
export const dynamic = "force-dynamic";
export default async function PrintPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await currentUser();
  if (!user) redirect("/");
  const params = await searchParams;
  try {
    const isTranscript = params.type === "transcript" && !!params.student;
    const isPreview = params.preview === "1" || params.type === "cover" || params.type === "receipt";
    const reports = isTranscript
      ? studentTranscriptReports(user, params.student!)
      : params.id
        ? accessibleReports(user, params.id, params.classroom)
        : isPreview
          ? previewReports(user, params.student, params.classroom)
          : accessibleReports(user, null, params.classroom);
    if (!reports.length) return <main className="guide-page"><h1>Belum ada rapor terbit</h1><p>Generate rapor terlebih dahulu pada menu Cetak Nilai Rapor untuk mencetak dokumen resmi.</p><a href="/?view=printReports" className="button primary">Kembali ke cetak nilai</a></main>;
    const opts = { ...parsePrintOptions(params), waliNames: liveWaliNamesMap(), landscape: params.type === "leger" };
    const query = new URLSearchParams(Object.entries(params).filter((entry): entry is [string, string] => typeof entry[1] === "string")).toString();
    return <><style>{`${printStyles}\n${paperCss(opts)}`}</style><PrintToolbar query={query} count={reports.length} isTranscript={isTranscript} /><PdfPaperPreview query={query} /><div className="print-source" dangerouslySetInnerHTML={{ __html: printableHtml(reports, params.type, opts) }} /></>;
  } catch {
    return <main className="guide-page"><h1>Rapor tidak tersedia</h1><p>Dokumen tidak ditemukan atau tidak termasuk dalam penugasan Anda.</p><a href="/" className="button secondary">Kembali</a></main>;
  }
}
