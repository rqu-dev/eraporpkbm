import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { accessibleReports, liveWaliNamesMap, midtermReports, previewReports, studentHistoryMap, studentTranscriptReports } from "@/lib/report-access";
import { portalSupplementVisible } from "@/lib/portal";
import { paperCss, parsePrintOptions, printableHtml, printStyles } from "@/lib/printing";
import { setting } from "@/lib/db";
import { PrintToolbar } from "@/components/print-toolbar";
import { PdfPaperPreview } from "@/components/pdf-paper-preview";
export const dynamic = "force-dynamic";
export default async function PrintPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await currentUser();
  if (!user) redirect("/");
  const params = await searchParams;
  try {
    const docType = params.type || "report";
    if (user.role === "siswa") {
      if (!["report", "cover", "complete", "transcript"].includes(docType)) {
        return <main className="guide-page"><h1>Dokumen dibatasi</h1><p>Jenis dokumen ini hanya dapat dicetak oleh staf PKBM.</p><a href="/siswa" className="button secondary">Kembali</a></main>;
      }
      if ((docType === "cover" || docType === "complete") && (!user.studentId || !portalSupplementVisible(user.studentId))) {
        return <main className="guide-page"><h1>Pelengkap rapor tidak tersedia</h1><p>Pelengkap rapor belum diaktifkan oleh PKBM untuk akun Anda.</p><a href="/siswa" className="button secondary">Kembali</a></main>;
      }
    }
    const isTranscript = params.type === "transcript" && !!params.student;
    const isMidterm = params.type === "midterm";
    const isSupportingDoc = params.type === "certificate" || params.type === "active-letter" || params.type === "induk";
    const isPreview = params.preview === "1" || params.type === "cover" || params.type === "receipt" || isSupportingDoc;
    const reports = isTranscript
      ? studentTranscriptReports(user, params.student!)
      : isMidterm
        ? midtermReports(user, params.student, params.classroom)
        : params.id
          ? accessibleReports(user, params.id, params.classroom)
          : isPreview
            ? previewReports(user, params.student, params.classroom)
            : accessibleReports(user, null, params.classroom);
    if (!reports.length) return <main className="guide-page"><h1>{isMidterm ? "Belum ada data Rapor PTS" : isSupportingDoc ? "Belum ada data dokumen" : "Belum ada rapor terbit"}</h1><p>{isMidterm ? "Pastikan rombel aktif memiliki warga belajar sebelum mencetak Rapor Tengah Semester (PTS)." : isSupportingDoc ? "Pastikan rombel aktif memiliki warga belajar sebelum mencetak piagam atau dokumen pendukung." : "Generate rapor terlebih dahulu pada menu Cetak Nilai Rapor untuk mencetak dokumen resmi."}</p><a href={isMidterm ? "/?view=printMidterm" : isSupportingDoc ? "/?view=printDocuments" : "/?view=printReports"} className="button primary">{isMidterm ? "Kembali ke cetak PTS" : isSupportingDoc ? "Kembali ke Piagam & Dokumen" : "Kembali ke cetak nilai"}</a></main>;
    const certTpl = params.type === "certificate"
      ? setting<{ backgroundImage?: string; theme?: "classic" | "royal" | "emerald" | "minimal"; logoPos?: "center" | "left" | "hidden"; sigLayout?: "both" | "head" | "blank" }>("cert_template_v1", {})
      : null;
    const parsed = parsePrintOptions(params);
    const opts = {
      ...parsed,
      ...(certTpl ? {
        ...(certTpl.backgroundImage ? { certBg: certTpl.backgroundImage } : {}),
        certTheme: parsed.certTheme || certTpl.theme || "classic",
        certLogoPos: parsed.certLogoPos || certTpl.logoPos || "center",
        certSigLayout: parsed.certSigLayout || certTpl.sigLayout || "both"
      } : {}),
      waliNames: liveWaliNamesMap(),
      landscape: params.type === "leger" || params.type === "certificate",
      ...(params.type === "induk" ? { historyByStudent: studentHistoryMap(reports) } : {})
    };
    const query = new URLSearchParams(Object.entries(params).filter((entry): entry is [string, string] => typeof entry[1] === "string")).toString();
    return <><style>{`${printStyles}\n${paperCss(opts)}`}</style><PrintToolbar query={query} count={reports.length} isTranscript={isTranscript} /><PdfPaperPreview query={query} /><div className="print-source" dangerouslySetInnerHTML={{ __html: printableHtml(reports, params.type, opts) }} /></>;
  } catch {
    return <main className="guide-page"><h1>Rapor tidak tersedia</h1><p>Dokumen tidak ditemukan atau tidak termasuk dalam penugasan Anda.</p><a href="/" className="button secondary">Kembali</a></main>;
  }
}
