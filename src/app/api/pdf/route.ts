import { NextRequest, NextResponse } from "next/server";
import { chromium } from "playwright";
import { requireUser } from "@/lib/auth";
import { accessibleReports, liveWaliNamesMap, previewReports, studentTranscriptReports } from "@/lib/report-access";
import { htmlDocument, parsePrintOptions, printableHtml } from "@/lib/printing";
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
    const isLeger = type === "leger";
    const opts = { ...parsePrintOptions(req.nextUrl.searchParams), waliNames: liveWaliNamesMap(), landscape: isLeger };
    const paper = opts.paper || "f4";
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
        ...(paper === "f4"
          ? (isLeger ? { width: "330mm", height: "215mm" } : { width: "215mm", height: "330mm" })
          : paper === "letter" ? { format: "Letter", landscape: isLeger } : { format: "A4", landscape: isLeger }),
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
      const label = type === "transcript" ? "transkrip" : type === "leger" ? "leger" : type === "cover" ? "pelengkap-rapor" : type === "receipt" ? "tanda-terima" : type === "complete" ? "rapor-lengkap" : "rapor";
      const parts = [label, pkg ? `paket-${pkg}` : "", clsName, studentName, semCode, paper];
      const fileName = parts.filter(Boolean).join("-").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") + ".pdf";
      audit(user.name, req.nextUrl.searchParams.get("display") === "preview" ? "Pratinjau PDF" : "Unduh PDF", `${type === "transcript" ? "Transkrip " : ""}${reports.length} rapor (${paper.toUpperCase()})`);
      return new NextResponse(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${fileName}"`, "Cache-Control": "no-store" } });
    } finally { await browser.close(); }
  } catch (e) {
    const message = errorMessage(e);
    return NextResponse.json({ error: message.includes("Executable doesn't exist") ? "Chromium belum terpasang. Jalankan npx playwright install chromium pada server." : message }, { status: 400 });
  } finally { if (ownsLock) rendering = false; }
}
