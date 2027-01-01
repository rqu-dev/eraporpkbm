import { NextRequest, NextResponse } from "next/server";
import { strToU8, zipSync } from "fflate";
import { requireUser } from "@/lib/auth";
import { audit, institution } from "@/lib/db";
import { getPbdPagu, getPbdStore, pbdProgramLabel, type PbdProgram } from "@/lib/pbd";
import { isSameOrigin } from "@/lib/request";
import { errorMessage } from "@/lib/validation";

export const runtime = "nodejs";

const esc = (v: unknown) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

const fmtRp = (n: number) => `Rp ${Math.round(n || 0).toLocaleString("id-ID")}`;

function textRun(text: string, sizePt = 14, color = "1E293B", bold = false) {
  return `<a:r><a:rPr lang="id-ID" sz="${Math.round(sizePt * 100)}"${bold ? ` b="1"` : ""} dirty="0"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill><a:latin typeface="Calibri"/></a:rPr><a:t>${esc(text)}</a:t></a:r>`;
}

function paragraph(text: string, sizePt = 14, color = "1E293B", bold = false, align: "l" | "ctr" | "r" = "l", spaceAfterPt = 6) {
  return `<a:p><a:pPr algn="${align}"><a:spcAft><a:spcPts val="${Math.round(spaceAfterPt * 100)}"/></a:spcAft></a:pPr>${textRun(text, sizePt, color, bold)}</a:p>`;
}

function rectShape(id: number, x: number, y: number, cx: number, cy: number, fillHex: string, borderHex?: string) {
  return `<p:sp>
    <p:nvSpPr><p:cNvPr id="${id}" name="Rect${id}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
    <p:spPr>
      <a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>
      <a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 6000"/></a:avLst></a:prstGeom>
      <a:solidFill><a:srgbClr val="${fillHex}"/></a:solidFill>
      ${borderHex ? `<a:ln w="12700"><a:solidFill><a:srgbClr val="${borderHex}"/></a:solidFill></a:ln>` : `<a:ln><a:noFill/></a:ln>`}
    </p:spPr>
    <p:txBody><a:bodyPr/><a:lstStyle/><a:p/></p:txBody>
  </p:sp>`;
}

function textBox(id: number, x: number, y: number, cx: number, cy: number, paragraphsXml: string, anchor: "t" | "ctr" = "t") {
  return `<p:sp>
    <p:nvSpPr><p:cNvPr id="${id}" name="Text${id}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>
    <p:spPr>
      <a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>
      <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
      <a:noFill/><a:ln><a:noFill/></a:ln>
    </p:spPr>
    <p:txBody>
      <a:bodyPr wrap="square" anchor="${anchor}" lIns="91440" rIns="91440" tIns="45720" bIns="45720"/>
      <a:lstStyle/>
      ${paragraphsXml}
    </p:txBody>
  </p:sp>`;
}

function buildSlideXml(shapesXml: string, bgHex = "FFFFFF") {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:bg><p:bgPr><a:solidFill><a:srgbClr val="${bgHex}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
      ${shapesXml}
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sld>`;
}

// 16:9 widescreen dimensions in EMUs (12192000 x 6858000 = 13.333" x 7.5")
const W = 12192000;
const H = 6858000;

function slideHeader(title: string, subtitle: string, pageNo: number, totalPages: number) {
  return [
    rectShape(2, 0, 0, W, 110000, "005BBF"),
    textBox(3, 550000, 260000, 10200000, 620000, paragraph(title, 22, "05194D", true, "l", 2) + paragraph(subtitle, 11, "64748B", false, "l", 0)),
    rectShape(4, 550000, 940000, 11092000, 22000, "E2E8F0"),
    textBox(5, 550000, 6420000, 9000000, 300000, paragraph("eRapor PK · Dokumen Strategis Perencanaan Berbasis Data (PBD)", 9, "94A3B8", false, "l", 0)),
    textBox(6, 10200000, 6420000, 1442000, 300000, paragraph(`${pageNo} / ${totalPages}`, 9, "64748B", true, "r", 0))
  ].join("");
}

function buildPptxBuffer(slides: string[]): Uint8Array {
  const files: Record<string, Uint8Array> = {};
  const slideCount = slides.length;

  const contentTypesOverrides = slides
    .map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`)
    .join("");

  files["[Content_Types].xml"] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>
  <Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
  <Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>
  ${contentTypesOverrides}
</Types>`);

  files["_rels/.rels"] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
</Relationships>`);

  const slideRels = slides
    .map((_, i) => `<Relationship Id="rId${i + 3}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i + 1}.xml"/>`)
    .join("");

  files["ppt/_rels/presentation.xml.rels"] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>
  ${slideRels}
</Relationships>`);

  const sldIdLst = slides
    .map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 3}"/>`)
    .join("");

  files["ppt/presentation.xml"] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" saveSubsetFonts="1">
  <p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>
  <p:sldIdLst>${sldIdLst}</p:sldIdLst>
  <p:sldSz cx="${W}" cy="${H}"/>
  <p:notesSz cx="6858000" cy="9144000"/>
</p:presentation>`);

  files["ppt/slideMasters/slideMaster1.xml"] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
  <p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>
</p:sldMaster>`);

  files["ppt/slideMasters/_rels/slideMaster1.xml.rels"] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>
</Relationships>`);

  files["ppt/slideLayouts/slideLayout1.xml"] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1">
  <p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sldLayout>`);

  files["ppt/slideLayouts/_rels/slideLayout1.xml.rels"] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>
</Relationships>`);

  files["ppt/theme/theme1.xml"] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="eRaporPK">
  <a:themeElements>
    <a:clrScheme name="eRaporPK">
      <a:dk1><a:srgbClr val="0F172A"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>
      <a:dk2><a:srgbClr val="05194D"/></a:dk2><a:lt2><a:srgbClr val="F1F5F9"/></a:lt2>
      <a:accent1><a:srgbClr val="005BBF"/></a:accent1><a:accent2><a:srgbClr val="1A73E8"/></a:accent2>
      <a:accent3><a:srgbClr val="0F766E"/></a:accent3><a:accent4><a:srgbClr val="F59E0B"/></a:accent4>
      <a:accent5><a:srgbClr val="7C3AED"/></a:accent5><a:accent6><a:srgbClr val="16A34A"/></a:accent6>
      <a:hlink><a:srgbClr val="005BBF"/></a:hlink><a:folHlink><a:srgbClr val="475569"/></a:folHlink>
    </a:clrScheme>
    <a:fontScheme name="eRaporPK">
      <a:majorFont><a:latin typeface="Calibri"/></a:majorFont>
      <a:minorFont><a:latin typeface="Calibri"/></a:minorFont>
    </a:fontScheme>
    <a:fmtScheme name="eRaporPK"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme>
  </a:themeElements>
</a:theme>`);

  for (let i = 0; i < slideCount; i++) {
    files[`ppt/slides/slide${i + 1}.xml`] = strToU8(slides[i]);
    files[`ppt/slides/_rels/slide${i + 1}.xml.rels`] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
</Relationships>`);
  }

  return zipSync(files, { level: 6 });
}

export async function POST(req: NextRequest) {
  try {
    if (!isSameOrigin(req)) {
      return NextResponse.json({ error: "Origin tidak diizinkan." }, { status: 403 });
    }
    const user = await requireUser(["admin", "operator", "kepala", "tutor", "wali"]);
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const store = getPbdStore();
    const inst = institution();

    const rawProg = String(body.program || "").trim().toUpperCase();
    const program = (["A", "B", "C", "PAUD", "UMUM"].includes(rawProg) ? rawProg : "") as "" | PbdProgram;
    const year = String(body.year || store.year || new Date().getFullYear()).trim().slice(0, 12);
    const planYear = String(body.planYear || (Number(year) || new Date().getFullYear()) + 1).trim().slice(0, 12);
    const progLabel = program ? pbdProgramLabel(program) : "Semua Paket";
    const schoolName = store.schoolName || inst.name || "PKBM";

    const indById = new Map(store.indicators.map(i => [i.id, i]));
    const indicators = program
      ? store.indicators.filter(i => (i.program || "UMUM") === program)
      : store.indicators;
    const rkt = program
      ? store.rktActivities.filter(a => (a.program || indById.get(a.indicatorId)?.program || "UMUM") === program)
      : store.rktActivities;
    const rktById = new Map(store.rktActivities.map(a => [a.id, a]));
    const rkas = program
      ? store.rkasItems.filter(r => {
          const act = rktById.get(r.rktActivityId);
          return (r.program || act?.program || indById.get(act?.indicatorId || "")?.program || "UMUM") === program;
        })
      : store.rkasItems;

    const pagu = getPbdPagu(store, program || "ALL", year);
    const paguTotal = pagu.paguReguler + pagu.paguKinerja;
    const rkasTotal = rkas.reduce((s, r) => s + r.totalPrice, 0);
    const measured = indicators.filter(i => i.spectrum !== "Tidak Tersedia");
    const up = indicators.filter(i => i.delta !== null && i.delta > 0).length;
    const down = indicators.filter(i => i.delta !== null && i.delta < 0).length;

    const yCurr = Number(year) || new Date().getFullYear();
    const yLabels = [String(yCurr - 2), String(yCurr - 1), String(yCurr)];
    const avgOfYear = (yl: string) => {
      const hist = (store.yearlyHistory || []).filter(h => h.year === yl && (!program || h.program === program));
      if (hist.length) {
        const nums = hist.flatMap(h => h.items.map(it => it.score)).filter((v): v is number => v !== null);
        return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
      }
      if (yl === String(yCurr)) {
        const nums = indicators.map(i => i.score).filter((v): v is number => v !== null);
        return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
      }
      if (yl === String(yCurr - 1)) {
        const nums = indicators.map(i => i.prevScore).filter((v): v is number => v !== null);
        return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
      }
      return null;
    };

    const byComp = { Buku: 0, Sarpras: 0, Honor: 0, Operasional: 0 };
    for (const r of rkas) byComp[r.component || "Operasional"] += r.totalPrice;

    const totalSlides = 6;

    // Slide 1: Cover
    const s1 = buildSlideXml([
      rectShape(2, 0, 0, W, 160000, "FBBF24"),
      textBox(3, 900000, 1450000, 10392000, 500000, paragraph("DOKUMEN PERENCANAAN BERBASIS DATA (PBD)", 13, "FBBF24", true, "l", 0)),
      textBox(4, 900000, 2000000, 10392000, 1600000,
        paragraph("Analisis Tren 3 Tahun,", 36, "FFFFFF", true, "l", 4) +
        paragraph("RKT (Jangka Pendek) & RKJM (Jangka Panjang)", 32, "93C5FD", true, "l", 0)
      ),
      rectShape(5, 900000, 3850000, 1800000, 55000, "FBBF24"),
      textBox(6, 900000, 4200000, 10392000, 1000000,
        paragraph(schoolName, 24, "FFFFFF", true, "l", 6) +
        paragraph(`NPSN: ${store.npsn || inst.npsn || "—"}  ·  ${progLabel}  ·  Data ${year}  ·  Rencana ${planYear}`, 14, "CBD5E1", false, "l", 0)
      ),
      textBox(7, 900000, 6100000, 10392000, 350000, paragraph("Disusun melalui eRapor PK · Pendidikan Kesetaraan", 11, "94A3B8", false, "l", 0))
    ].join(""), "05194D");

    // Slide 2: Executive KPIs
    const kpiCard = (id: number, idx: number, label: string, val: string, sub: string, color: string) => {
      const x = 550000 + idx * 2830000;
      return [
        rectShape(id, x, 1550000, 2580000, 1850000, "F8FAFC", "CBD5E1"),
        rectShape(id + 1, x, 1550000, 2580000, 85000, color),
        textBox(id + 2, x + 160000, 1820000, 2260000, 1300000,
          paragraph(label, 12, "64748B", true, "l", 10) +
          paragraph(val, 26, "0F172A", true, "l", 8) +
          paragraph(sub, 11, "64748B", false, "l", 0)
        )
      ].join("");
    };
    const s2 = buildSlideXml([
      slideHeader("Ringkasan Eksekutif & KPI Mutu", `${schoolName} · ${progLabel} · Tahun ${year}`, 2, totalSlides),
      kpiCard(10, 0, "Indikator Terukur", `${measured.length} / ${indicators.length}`, `↑ ${up} naik · ↓ ${down} turun`, "1A73E8"),
      kpiCard(20, 1, "Kegiatan RKT / RKJP", `${rkt.length}`, "Aksi benahi terdata", "7C3AED"),
      kpiCard(30, 2, "Pagu BOSP Aktif", fmtRp(paguTotal), `Reguler + Kinerja`, "16A34A"),
      kpiCard(40, 3, "Simulasi RKAS", fmtRp(rkasTotal), paguTotal > 0 ? `${Math.round((rkasTotal / paguTotal) * 100)}% dari pagu` : "Pagu belum diatur", "D97706"),
      rectShape(50, 550000, 3900000, 11092000, 2100000, "EFF6FF", "BFDBFE"),
      textBox(51, 800000, 4120000, 10600000, 1700000,
        paragraph("Fokus Pengambilan Keputusan", 15, "05194D", true, "l", 10) +
        paragraph(`• Jangka Pendek (1 Tahun): Percepatan intervensi pada ${down} indikator yang mengalami penurunan skor.`, 13, "1E293B", false, "l", 6) +
        paragraph(`• Jangka Panjang (3–4 Tahun): Penguatan mutu berkelanjutan berbasis tren 3 tahun (${yLabels.join(" – ")}).`, 13, "1E293B", false, "l", 6) +
        paragraph(`• Disiplin Anggaran: Selaraskan belanja RKAS agar mendukung prioritas tertinggi tanpa melebihi pagu.`, 13, "1E293B", false, "l", 0)
      )
    ].join(""));

    // Slide 3: 3-Year Trend Comparison
    const s3Cards = yLabels.map((yl, idx) => {
      const avg = avgOfYear(yl);
      const x = 550000 + idx * 3800000;
      const color = idx === 2 ? "005BBF" : idx === 1 ? "0F766E" : "64748B";
      return [
        rectShape(10 + idx * 4, x, 1450000, 3490000, 1800000, "F8FAFC", "CBD5E1"),
        rectShape(11 + idx * 4, x, 1450000, 3490000, 85000, color),
        textBox(12 + idx * 4, x + 220000, 1750000, 3050000, 1300000,
          paragraph(`TAHUN ${yl}`, 12, color, true, "ctr", 10) +
          paragraph(avg !== null ? avg.toFixed(1) : "—", 36, "0F172A", true, "ctr", 8) +
          paragraph(avg !== null ? "Rerata indikator terukur" : "Belum ada data historis", 11, "64748B", false, "ctr", 0)
        )
      ].join("");
    }).join("");
    const topDown = indicators
      .filter(i => i.delta !== null && i.delta < 0)
      .sort((a, b) => (a.delta ?? 0) - (b.delta ?? 0))
      .slice(0, 5);
    const s3 = buildSlideXml([
      slideHeader("Perbandingan & Tren 3 Tahun", `Rentang Evaluasi ${yLabels.join(" · ")} (${progLabel})`, 3, totalSlides),
      s3Cards,
      rectShape(30, 550000, 3650000, 11092000, 2400000, "FFFBEB", "FDE68A"),
      textBox(31, 800000, 3880000, 10600000, 2000000,
        paragraph("Indikator Penurunan Terbesar (Prioritas Utama)", 15, "92400E", true, "l", 8) +
        (topDown.length
          ? topDown.map(i => paragraph(`• ${i.code} — ${i.name}: Δ ${i.delta} (Skor ${i.score ?? "—"})`, 12.5, "1E293B", false, "l", 5)).join("")
          : paragraph("• Tidak ada indikator dengan penurunan signifikan pada data aktif.", 13, "166534", false, "l", 0))
      )
    ].join(""));

    // Slide 4: Short-Term Plan (RKT / 1 Year)
    const rktTop = rkt.slice(0, 7);
    const s4 = buildSlideXml([
      slideHeader("Rencana Jangka Pendek (RKT / RKJP — 1 Tahun)", `Program Benahi Prioritas Tahun ${planYear}`, 4, totalSlides),
      rectShape(10, 550000, 1320000, 11092000, 4700000, "F8FAFC", "CBD5E1"),
      textBox(11, 820000, 1560000, 10550000, 4250000,
        paragraph("Kegiatan Utama RKT / RKJP", 15, "05194D", true, "l", 10) +
        (rktTop.length
          ? rktTop.map((a, idx) => paragraph(`${idx + 1}. ${a.benahiActivity}  (${a.needsBudget ? "Berbiaya" : "Non-Biaya"} · ${a.timeframe || "1 Tahun"})`, 12.5, "1E293B", false, "l", 8)).join("")
          : paragraph("Belum ada kegiatan RKT yang disusun.", 13, "64748B", false, "l", 0))
      )
    ].join(""));

    // Slide 5: Long-Term Plan (RKJM / 3–4 Years)
    const y0 = Number(planYear) || new Date().getFullYear() + 1;
    const pillars = [
      { y: `${y0}`, title: "Tahun 1 · Stabilisasi", desc: "Intervensi indikator Merah/turun melalui klinik literasi, numerasi & komunitas belajar tutor." },
      { y: `${y0 + 1}`, title: "Tahun 2 · Penguatan", desc: "Standarisasi modul ajar, asesmen holistik, serta penguatan sarana pendukung pembelajaran." },
      { y: `${y0 + 2}–${y0 + 3}`, title: "Tahun 3–4 · Kemandirian", desc: "Perluasan praktik baik, vokasi/keterampilan unggulan, dan peningkatan mutu berkelanjutan." }
    ];
    const s5Cards = pillars.map((pl, idx) => {
      const x = 550000 + idx * 3800000;
      return [
        rectShape(10 + idx * 4, x, 1650000, 3490000, 3400000, "F8FAFC", "CBD5E1"),
        rectShape(11 + idx * 4, x, 1650000, 3490000, 95000, idx === 0 ? "005BBF" : idx === 1 ? "0F766E" : "F59E0B"),
        textBox(12 + idx * 4, x + 220000, 2000000, 3050000, 2700000,
          paragraph(pl.y, 13, "005BBF", true, "l", 8) +
          paragraph(pl.title, 18, "0F172A", true, "l", 14) +
          paragraph(pl.desc, 13, "334155", false, "l", 0)
        )
      ].join("");
    }).join("");
    const s5 = buildSlideXml([
      slideHeader("Peta Jalan Jangka Panjang (RKJM 3–4 Tahun)", `Transformasi Mutu Berkelanjutan ${schoolName}`, 5, totalSlides),
      s5Cards
    ].join(""));

    // Slide 6: Budget Allocation & Closing
    const comps = [
      { label: "Buku & Perpustakaan", val: byComp.Buku, color: "005BBF" },
      { label: "Sarana & Prasarana", val: byComp.Sarpras, color: "0F766E" },
      { label: "Honorarium", val: byComp.Honor, color: "7C3AED" },
      { label: "Operasional & Mutu", val: byComp.Operasional, color: "D97706" }
    ];
    const s6Cards = comps.map((c, idx) => {
      const y = 1480000 + idx * 920000;
      const pct = paguTotal > 0 ? Math.min(100, Math.round((c.val / paguTotal) * 100)) : 0;
      return [
        rectShape(10 + idx * 4, 550000, y, 11092000, 740000, "F8FAFC", "E2E8F0"),
        rectShape(11 + idx * 4, 550000, y, 140000, 740000, c.color),
        textBox(12 + idx * 4, 880000, y + 180000, 6200000, 420000, paragraph(c.label, 15, "0F172A", true, "l", 0)),
        textBox(13 + idx * 4, 7200000, y + 180000, 4200000, 420000, paragraph(`${fmtRp(c.val)}  (${pct}%)`, 15, c.color, true, "r", 0))
      ].join("");
    }).join("");
    const s6 = buildSlideXml([
      slideHeader("Alokasi Anggaran ARKAS & Pengesahan", `Total Simulasi RKAS: ${fmtRp(rkasTotal)} dari Pagu ${fmtRp(paguTotal)}`, 6, totalSlides),
      s6Cards,
      textBox(40, 550000, 5350000, 11092000, 800000,
        paragraph(`Disahkan oleh Kepala ${schoolName}`, 13, "05194D", true, "ctr", 6) +
        paragraph(`${String(body.headName || inst.head || "................................")}${body.headNip || inst.headNip ? `  ·  NIP. ${String(body.headNip || inst.headNip)}` : ""}`, 12, "475569", false, "ctr", 0)
      )
    ].join(""));

    const pptxBytes = buildPptxBuffer([s1, s2, s3, s4, s5, s6]);
    const safeName = schoolName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "pkbm";
    const fileName = `presentasi-pbd-${safeName}-${program ? `paket-${program.toLowerCase()}-` : ""}${planYear}.pptx`;
    audit(user.name, "Export PPT Dokumen PBD", fileName);

    return new NextResponse(new Uint8Array(pptxBytes), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store"
      }
    });
  } catch (e) {
    return NextResponse.json({ error: errorMessage(e) }, { status: 400 });
  }
}
