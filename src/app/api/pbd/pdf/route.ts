import { NextRequest, NextResponse } from "next/server";
import { chromium } from "playwright";
import { requireUser } from "@/lib/auth";
import { audit, institution } from "@/lib/db";
import { getPbdStore, getPbdPagu, pbdProgramLabel, type PbdProgram } from "@/lib/pbd";
import { buildPbdDocumentHtml, type PbdCoverTheme, type PbdMargins, type PbdPaperSize } from "@/lib/pbd-print";
import { isSameOrigin } from "@/lib/request";
import { errorMessage } from "@/lib/validation";

export const runtime = "nodejs";
export const maxDuration = 120;

const pdfRenderState = globalThis as unknown as { eraporPdfRendering?: boolean };

const clampMm = (v: unknown, fallback = 15) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(5, Math.min(50, Math.round(n))) : fallback;
};

export async function POST(req: NextRequest) {
  let ownsLock = false;
  try {
    if (!isSameOrigin(req)) {
      return NextResponse.json({ error: "Origin tidak diizinkan." }, { status: 403 });
    }
    const user = await requireUser(["admin", "operator", "kepala", "tutor", "wali"]);
    if (pdfRenderState.eraporPdfRendering) {
      return NextResponse.json({ error: "Server sedang mencetak dokumen lain. Coba kembali sesaat lagi." }, { status: 429 });
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const store = getPbdStore();
    const inst = institution();

    const rawProg = String(body.program || "").trim().toUpperCase();
    const program = (["A", "B", "C", "PAUD", "UMUM"].includes(rawProg) ? rawProg : "") as "" | PbdProgram;
    const year = String(body.year || store.year || new Date().getFullYear()).trim().slice(0, 12);

    const indById = new Map(store.indicators.map(i => [i.id, i]));
    const baseIndicators = program
      ? store.indicators.filter(i => (i.program || "UMUM") === program)
      : store.indicators;

    let indicators = baseIndicators;
    if (year && baseIndicators.some(i => i.year !== year)) {
      const histMatches = (store.yearlyHistory || []).filter(
        h => h.year === year && (!program || h.program === program)
      );
      if (histMatches.length > 0) {
        indicators = histMatches.flatMap(h =>
          h.items.map(item => ({
            id: `ind-${h.program.toLowerCase()}-${item.code.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
            program: h.program,
            year: h.year,
            code: item.code,
            name: item.name,
            score: item.score,
            scoreDisplay: item.score !== null ? String(item.score) : "",
            prevScore: item.prevScore,
            delta: item.score !== null && item.prevScore !== null ? Math.round((item.score - item.prevScore) * 100) / 100 : null,
            spectrum: item.spectrum,
            quintile: null,
            isPriority: ["A.1", "A.2", "A.3", "D.1", "D.4", "D.8", "E.1"].includes(item.code),
            rootCauseLv1: "",
            rootCauseLv2: "",
            reflectionNote: "",
            sdmReadiness: 3,
            budgetFeasibility: 3,
            priorityScore: item.spectrum === "Merah" ? 80 : item.spectrum === "Kuning" ? 65 : item.spectrum === "Hijau" ? 45 : 0
          }))
        );
      } else {
        const nextY = String(Number(year) + 1);
        const fromNext = baseIndicators.filter(i => i.year === nextY && i.prevScore !== null);
        if (fromNext.length > 0) {
          indicators = fromNext.map(i => ({
            ...i,
            year,
            score: i.prevScore,
            scoreDisplay: i.prevScore !== null ? String(i.prevScore) : "",
            prevScore: null,
            delta: null,
            scoreNote: `Data referensi tahun ${year} dari laporan ${nextY}`
          }));
        }
      }
    }

    const rkt = program
      ? store.rktActivities.filter(a => (a.program || indById.get(a.indicatorId)?.program || "UMUM") === program)
      : store.rktActivities;
    const rktById = new Map(store.rktActivities.map(a => [a.id, a]));
    const rkas = program
      ? store.rkasItems.filter(r => {
          const act = rktById.get(r.rktActivityId);
          const prog = r.program || act?.program || indById.get(act?.indicatorId || "")?.program || "UMUM";
          return prog === program;
        })
      : store.rkasItems;

    const firstKey = Object.keys(store.aiAnalyses || {})[0];
    const analysis =
      (program && store.aiAnalyses?.[program]) ||
      (firstKey ? store.aiAnalyses[firstKey] : null) ||
      null;

    const pagu = getPbdPagu(store, program || "ALL", year);
    const paperRaw = String(body.paper || "a4").toLowerCase();
    const paper: PbdPaperSize = paperRaw === "f4" || paperRaw === "letter" ? paperRaw : "a4";
    const themeRaw = String(body.coverTheme || "blue").toLowerCase();
    const coverTheme: PbdCoverTheme = ["navy", "teal", "minimal", "blue"].includes(themeRaw) ? (themeRaw as PbdCoverTheme) : "blue";
    const mIn = (body.margins || {}) as Partial<PbdMargins>;
    const margins: PbdMargins = {
      top: clampMm(mIn.top, 15),
      right: clampMm(mIn.right, 15),
      bottom: clampMm(mIn.bottom, 15),
      left: clampMm(mIn.left, 15)
    };
    const planYear = String(body.planYear || Number(year) + 1 || new Date().getFullYear() + 1).trim().slice(0, 12);

    const html = buildPbdDocumentHtml({
      sign: {
        schoolName: store.schoolName || inst.name || "PKBM",
        npsn: store.npsn || inst.npsn || "",
        address: inst.address || "",
        city: String(body.city || inst.city || "").slice(0, 120),
        headName: String(body.headName || inst.head || "").slice(0, 160),
        headNip: String(body.headNip || inst.headNip || "").slice(0, 80),
        committeeName: String(body.committeeName || "").slice(0, 160),
        committeeRole: String(body.committeeRole || "Ketua Komite / Yayasan").slice(0, 120),
        signDate: String(body.signDate || "").slice(0, 80),
        planYear,
        reportYear: year,
        programLabel: program ? pbdProgramLabel(program) : "Semua Paket",
        paper,
        logo: inst.logo,
        margins,
        lineHeight: Math.max(1.0, Math.min(2.5, Number(body.lineHeight) || 1.5)),
        paragraphSpacing: Math.max(0.5, Math.min(3.0, Number(body.paragraphSpacing) || 1.5)),
        coverTheme,
        coverBadge: String(body.coverBadge || "").slice(0, 160),
        coverTitle: String(body.coverTitle || "").slice(0, 300),
        coverSubtitle: String(body.coverSubtitle || "").slice(0, 240),
        coverFooter: String(body.coverFooter || "").slice(0, 300),
        showCoverLogo: body.showCoverLogo !== false
      },
      indicators,
      rkt,
      rkas,
      analysis,
      paguReguler: pagu.paguReguler,
      paguKinerja: pagu.paguKinerja,
      preview: false
    });

    pdfRenderState.eraporPdfRendering = true;
    ownsLock = true;
    const browser = await chromium.launch({ headless: true });
    try {
      const page = await browser.newPage();
      await page.route("**/*", route => route.abort());
      await page.setContent(html, { waitUntil: "load", timeout: 30000 });
      const pdf = await page.pdf({
        ...(paper === "f4"
          ? { width: "215mm", height: "330mm" }
          : paper === "letter"
            ? { format: "Letter" }
            : { format: "A4" }),
        margin: {
          top: `${margins.top}mm`,
          right: `${margins.right}mm`,
          bottom: `${margins.bottom}mm`,
          left: `${margins.left}mm`
        },
        printBackground: true,
        preferCSSPageSize: true
      });
      const safeName = (store.schoolName || inst.name || "pkbm")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
      const fileName = `dokumen-pbd-${safeName}-${program ? `paket-${program.toLowerCase()}-` : ""}${planYear}.pdf`;
      audit(user.name, "Unduh PDF Dokumen PBD", `${fileName} (${paper.toUpperCase()})`);
      return new NextResponse(new Uint8Array(pdf), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${fileName}"`,
          "Cache-Control": "no-store"
        }
      });
    } finally {
      await browser.close().catch(() => {});
    }
  } catch (e) {
    const message = errorMessage(e);
    return NextResponse.json(
      {
        error: message.includes("Executable doesn't exist")
          ? "Chromium belum terpasang. Jalankan npx playwright install chromium pada server."
          : message
      },
      { status: 400 }
    );
  } finally {
    if (ownsLock) pdfRenderState.eraporPdfRendering = false;
  }
}
