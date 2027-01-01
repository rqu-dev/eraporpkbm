import { NextRequest, NextResponse } from "next/server";
import { chromium } from "playwright";
import { requireUser } from "@/lib/auth";
import { accessibleReports, liveWaliNamesMap, midtermReports, previewReports, studentHistoryMap, studentTranscriptReports } from "@/lib/report-access";
import { portalSupplementVisible } from "@/lib/portal";
import { htmlDocument, parsePrintOptions, printableHtml } from "@/lib/printing";
import { audit, setting } from "@/lib/db";
import { errorMessage } from "@/lib/validation";
export const runtime = "nodejs";
export const maxDuration = 120;
const pdfRenderState = globalThis as unknown as { eraporPdfRendering?: boolean };
export async function GET(req: NextRequest) {
  let ownsLock = false;
  try {
    const user = await requireUser();
    if (pdfRenderState.eraporPdfRendering) return NextResponse.json({ error: "Server sedang mencetak dokumen lain. Coba kembali sesaat lagi." }, { status: 429 });
    const type = req.nextUrl.searchParams.get("type") || "report";
    if (user.role === "siswa") {
      if (!["report", "cover", "complete", "transcript"].includes(type)) {
        return NextResponse.json({ error: "Jenis dokumen ini hanya dapat dicetak oleh staf PKBM." }, { status: 403 });
      }
      if ((type === "cover" || type === "complete") && (!user.studentId || !portalSupplementVisible(user.studentId))) {
        return NextResponse.json({ error: "Pelengkap rapor tidak diaktifkan oleh PKBM untuk akun ini." }, { status: 403 });
      }
    }
    const isLandscape = type === "leger" || type === "certificate";
    const studentId = req.nextUrl.searchParams.get("student");
    const isSupportingDoc = type === "certificate" || type === "active-letter" || type === "induk";
    const isPreview = req.nextUrl.searchParams.get("preview") === "1" || type === "cover" || type === "receipt" || isSupportingDoc;
    const reports = type === "transcript" && studentId
      ? studentTranscriptReports(user, studentId)
      : type === "midterm"
        ? midtermReports(user, studentId, req.nextUrl.searchParams.get("classroom"))
        : req.nextUrl.searchParams.get("id")
          ? accessibleReports(user, req.nextUrl.searchParams.get("id"), req.nextUrl.searchParams.get("classroom"))
          : isPreview
            ? previewReports(user, studentId, req.nextUrl.searchParams.get("classroom"))
            : accessibleReports(user, null, req.nextUrl.searchParams.get("classroom"));
    if (!reports.length) throw new Error(type === "midterm" ? "Tidak ada data warga belajar untuk mencetak Rapor PTS." : isSupportingDoc ? "Tidak ada data warga belajar untuk dokumen ini." : "Tidak ada rapor terbit untuk dicetak.");
    if (reports.length > 100) throw new Error("Maksimal 100 rapor per PDF. Pilih rombel untuk memperkecil batch.");
    const certTpl = type === "certificate"
      ? setting<{ backgroundImage?: string; theme?: "classic" | "royal" | "emerald" | "minimal"; logoPos?: "center" | "left" | "hidden"; sigLayout?: "both" | "head" | "blank" }>("cert_template_v1", {})
      : null;
    const parsed = parsePrintOptions(req.nextUrl.searchParams);
    const opts = {
      ...parsed,
      ...(certTpl ? {
        ...(certTpl.backgroundImage ? { certBg: certTpl.backgroundImage } : {}),
        certTheme: parsed.certTheme || certTpl.theme || "classic",
        certLogoPos: parsed.certLogoPos || certTpl.logoPos || "center",
        certSigLayout: parsed.certSigLayout || certTpl.sigLayout || "both"
      } : {}),
      waliNames: liveWaliNamesMap(),
      landscape: isLandscape,
      ...(type === "induk" ? { historyByStudent: studentHistoryMap(reports) } : {})
    };
    const paper = opts.paper || "f4";
    pdfRenderState.eraporPdfRendering = true; ownsLock = true;
    const browser = await chromium.launch({ headless: true });
    try {
      const page = await browser.newPage();
      await page.route("**/*", route => route.abort());
      await page.setContent(htmlDocument(printableHtml(reports, type, opts), opts), { waitUntil: "load", timeout: 30000 });
      const pdf = await page.pdf({
        ...(paper === "f4"
          ? (isLandscape ? { width: "330mm", height: "215mm" } : { width: "215mm", height: "330mm" })
          : paper === "letter" ? { format: "Letter", landscape: isLandscape } : { format: "A4", landscape: isLandscape }),
        margin: { top: `${opts.marginTop ?? 20}mm`, right: `${opts.marginRight ?? 20}mm`, bottom: `${opts.marginBottom ?? 7}mm`, left: `${opts.marginLeft ?? 20}mm` },
        printBackground: true, preferCSSPageSize: true
      });
      const first = reports[0]?.snapshot;
      const semester = first?.institution?.semester || "";
      const year = semester.match(/(\d{4})/)?.[1] || new Date().getFullYear().toString();
      const semCode = `${year}${/genap|2/i.test(semester) ? "2" : "1"}`;
      const clsName = reports.length === 1 ? (first?.classroom?.name || "") : ([...new Set(reports.map(r => r.snapshot.classroom.name))].length === 1 ? reports[0].snapshot.classroom.name : "");
      const pkg = reports.length === 1 ? (first?.classroom?.program || "") : ([...new Set(reports.map(r => r.snapshot.classroom.program))].length === 1 ? reports[0].snapshot.classroom.program : "");
      const studentName = reports.length === 1 ? (first?.student?.name || "") : "";
      const label = type === "transcript" ? "transkrip" : type === "midterm" ? "rapor-pts" : type === "certificate" ? "piagam" : type === "active-letter" ? "surat-aktif" : type === "induk" ? "buku-induk" : type === "leger" ? "leger" : type === "cover" ? "pelengkap-rapor" : type === "receipt" ? "tanda-terima" : type === "complete" ? "rapor-lengkap" : "rapor";
      const parts = [label, pkg ? `paket-${pkg}` : "", clsName, studentName, semCode, paper];
      const fileName = parts.filter(Boolean).join("-").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") + ".pdf";
      const auditPrefix = type === "transcript" ? "Transkrip " : type === "midterm" ? "Rapor PTS " : type === "certificate" ? "Piagam " : type === "active-letter" ? "Surat Aktif " : type === "induk" ? "Buku Induk " : "";
      audit(user.name, req.nextUrl.searchParams.get("display") === "preview" ? "Pratinjau PDF" : "Unduh PDF", `${auditPrefix}${reports.length} dokumen (${paper.toUpperCase()})`);
      return new NextResponse(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${fileName}"`, "Cache-Control": "no-store" } });
    } finally { await browser.close().catch(() => {}); }
  } catch (e) {
    const message = errorMessage(e);
    return NextResponse.json({ error: message.includes("Executable doesn't exist") ? "Chromium belum terpasang. Jalankan npx playwright install chromium pada server." : message }, { status: 400 });
  } finally { if (ownsLock) pdfRenderState.eraporPdfRendering = false; }
}
