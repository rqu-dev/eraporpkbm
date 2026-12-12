import { NextRequest, NextResponse } from "next/server";
import { chromium } from "playwright";
import { requireUser } from "@/lib/auth";
import { accessibleReports, liveWaliNamesMap, previewReports, studentTranscriptReports } from "@/lib/report-access";
import { htmlDocument, parsePrintOptions, printableHtml } from "@/lib/printing";
import { APP_VERSION } from "@/lib/version";
import { audit } from "@/lib/db";
import { errorMessage } from "@/lib/validation";
export const runtime = "nodejs";
export const maxDuration = 120;
let rendering = false;
export async function GET(req: NextRequest) {
  let ownsLock = false;
  try {
    const user = await requireUser();
    if (rendering) return NextResponse.json({ error: "Server sedang mencetak dokumen lain. Coba kembali sesaat lagi." }, { status: 429 });
    const type = req.nextUrl.searchParams.get("type") || "report";
    const opts = { ...parsePrintOptions(req.nextUrl.searchParams), waliNames: liveWaliNamesMap() };
    const paper = opts.paper || "a4";
    const studentId = req.nextUrl.searchParams.get("student");
    const isPreview = req.nextUrl.searchParams.get("preview") === "1" || type === "cover" || type === "receipt";
    const reports = type === "transcript" && studentId
      ? studentTranscriptReports(user, studentId)
      : req.nextUrl.searchParams.get("id")
        ? accessibleReports(user, req.nextUrl.searchParams.get("id"), req.nextUrl.searchParams.get("classroom"))
        : isPreview
          ? previewReports(user, studentId, req.nextUrl.searchParams.get("classroom"))
          : accessibleReports(user, null, req.nextUrl.searchParams.get("classroom"));
    if (!reports.length) throw new Error("Tidak ada rapor terbit untuk dicetak.");
    if (reports.length > 100) throw new Error("Maksimal 100 rapor per PDF. Pilih rombel untuk memperkecil batch.");
    rendering = true; ownsLock = true;
    const browser = await chromium.launch({ headless: true });
    try {
      const page = await browser.newPage();
      await page.route("**/*", route => route.abort());
      await page.setContent(htmlDocument(printableHtml(reports, type, opts), opts), { waitUntil: "load", timeout: 30000 });
      const pdf = await page.pdf({
        ...(paper === "f4" ? { width: "215mm", height: "330mm" } : paper === "letter" ? { format: "Letter" } : { format: "A4" }),
        margin: { top: `${opts.marginTop ?? 20}mm`, right: `${opts.marginRight ?? 20}mm`, bottom: `${opts.marginBottom ?? 10}mm`, left: `${opts.marginLeft ?? 20}mm` },
        printBackground: true, preferCSSPageSize: true, displayHeaderFooter: req.nextUrl.searchParams.get("footer") !== "0", headerTemplate: "<span></span>",
        footerTemplate: `<div style="font-size:7.5px;color:#64748b;width:100%;padding:0 15mm;display:flex;justify-content:space-between;align-items:center;font-family:Arial,sans-serif"><span>e-Rapor PKBM v${APP_VERSION}</span><span>Halaman <span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`
      });
      audit(user.name, "Unduh PDF", `${type === "transcript" ? "Transkrip " : ""}${reports.length} rapor (${paper.toUpperCase()})`);
      return new NextResponse(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${type}-${paper}-pkbm.pdf"`, "Cache-Control": "no-store" } });
    } finally { await browser.close(); }
  } catch (e) {
    const message = errorMessage(e);
    return NextResponse.json({ error: message.includes("Executable doesn't exist") ? "Chromium belum terpasang. Jalankan npx playwright install chromium pada server." : message }, { status: 400 });
  } finally { if (ownsLock) rendering = false; }
}
