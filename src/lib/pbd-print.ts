import type {
  PbdAiAnalysis,
  PbdIndicator,
  PbdProgram,
  PbdRkasItem,
  PbdRktActivity
} from "./pbd";

export const PBD_MONTHS = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember"
];

export interface ArkasRefItem {
  code: string;
  label: string;
  component: "Operasional" | "Buku" | "Sarpras" | "Honor";
  group: string;
}

export const ARKAS_REF_CATALOG: ArkasRefItem[] = [
  // Pengembangan Perpustakaan & Literasi (Buku)
  { code: "02.02.01", label: "Pengadaan Buku Teks Utama & Modul Kesetaraan (Paket A/B/C)", component: "Buku", group: "Buku & Perpustakaan" },
  { code: "02.02.02", label: "Pengadaan Buku Pengayaan, Referensi & Pojok Baca", component: "Buku", group: "Buku & Perpustakaan" },
  { code: "02.02.04", label: "Pemberdayaan Perpustakaan & Koleksi Digital", component: "Buku", group: "Buku & Perpustakaan" },
  // Kegiatan Pembelajaran, Evaluasi & Mutu (Operasional)
  { code: "02.06.01", label: "Komunitas Belajar Tutor & Pengembangan Modul Ajar", component: "Operasional", group: "Pembelajaran & Mutu" },
  { code: "03.03.02", label: "Penguatan Kegiatan Literasi dan Numerasi", component: "Operasional", group: "Pembelajaran & Mutu" },
  { code: "03.03.06", label: "Pencegahan Perundungan, Kekerasan & Iklim Keamanan", component: "Operasional", group: "Pembelajaran & Mutu" },
  { code: "03.03.08", label: "Program Keterampilan / Vokasi & Pemberdayaan", component: "Operasional", group: "Pembelajaran & Mutu" },
  { code: "03.05.02", label: "Asesmen Pembelajaran, ANBK & Survei Lingkungan Belajar", component: "Operasional", group: "Pembelajaran & Mutu" },
  { code: "06.05.01", label: "Administrasi Kegiatan Sekolah & Daya Jasa (Listrik/Internet)", component: "Operasional", group: "Pembelajaran & Mutu" },
  // Pemeliharaan & Pengadaan Sarana Prasarana (Sarpras)
  { code: "05.08.01", label: "Pemeliharaan Ruang Belajar & Sarana Pendidikan", component: "Sarpras", group: "Sarana & Prasarana" },
  { code: "05.08.04", label: "Pemeliharaan Perangkat TIK & Laboratorium Komputer", component: "Sarpras", group: "Sarana & Prasarana" },
  { code: "05.09.02", label: "Pengadaan Alat Multimedia & Media Pembelajaran", component: "Sarpras", group: "Sarana & Prasarana" },
  // Pembayaran Honorarium (Honor)
  { code: "07.12.01", label: "Pembayaran Honor Pendidik / Tutor Non-ASN", component: "Honor", group: "Honorarium" },
  { code: "07.12.02", label: "Pembayaran Honor Tenaga Kependidikan / Operator", component: "Honor", group: "Honorarium" }
];

const esc = (v: unknown) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const fmtRp = (n: number) => Math.round(n || 0).toLocaleString("id-ID");

export type PbdPaperSize = "a4" | "f4" | "letter";
export type PbdCoverTheme = "blue" | "navy" | "teal" | "minimal";

export interface PbdMargins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface PbdSignInfo {
  schoolName: string;
  npsn: string;
  address: string;
  city: string;
  headName: string;
  headNip: string;
  committeeName: string;
  committeeRole: string;
  signDate: string;
  planYear: string;
  reportYear: string;
  programLabel: string;
  paper?: PbdPaperSize;
  logo?: string;
  margins?: PbdMargins;
  lineHeight?: number;
  paragraphSpacing?: number;
  coverTheme?: PbdCoverTheme;
  coverBadge?: string;
  coverTitle?: string;
  coverSubtitle?: string;
  coverFooter?: string;
  showCoverLogo?: boolean;
}

const DEFAULT_MARGINS: PbdMargins = { top: 15, right: 15, bottom: 15, left: 15 };

function paperSpec(paper: PbdPaperSize = "a4") {
  if (paper === "f4") return { size: "215mm 330mm", wMm: 215, hMm: 330, coverH: "290mm", label: "F4 (215×330 mm)" };
  if (paper === "letter") return { size: "215.9mm 279.4mm", wMm: 216, hMm: 279, coverH: "242mm", label: "Letter (216×279 mm)" };
  return { size: "210mm 297mm", wMm: 210, hMm: 297, coverH: "260mm", label: "A4 (210×297 mm)" };
}

function coverThemePalette(theme: PbdCoverTheme = "blue") {
  if (theme === "navy") {
    return {
      border: "#0f2744",
      accent: "#f59e0b",
      badgeBg: "#0f2744",
      badgeText: "#ffffff",
      title: "#0f2744",
      band: "linear-gradient(135deg,#0f2744 0%,#1e3a5f 100%)",
      bandText: "#f8fafc",
      softBg: "#f8fafc"
    };
  }
  if (theme === "teal") {
    return {
      border: "#0f766e",
      accent: "#14b8a6",
      badgeBg: "#0f766e",
      badgeText: "#ffffff",
      title: "#0f766e",
      band: "linear-gradient(135deg,#0f766e 0%,#0d9488 100%)",
      bandText: "#ffffff",
      softBg: "#f0fdfa"
    };
  }
  if (theme === "minimal") {
    return {
      border: "#cbd5e1",
      accent: "#005bbf",
      badgeBg: "#eff6ff",
      badgeText: "#005bbf",
      title: "#0f172a",
      band: "#f8fafc",
      bandText: "#0f172a",
      softBg: "#ffffff"
    };
  }
  return {
    border: "#005bbf",
    accent: "#fbbf24",
    badgeBg: "#005bbf",
    badgeText: "#ffffff",
    title: "#05194d",
    band: "linear-gradient(135deg,#05194d 0%,#005bbf 60%,#1a73e8 100%)",
    bandText: "#ffffff",
    softBg: "#f5f8ff"
  };
}

function baseStyle(sign?: PbdSignInfo) {
  const paper = sign?.paper || "a4";
  const spec = paperSpec(paper);
  const m = sign?.margins || DEFAULT_MARGINS;
  const lh = Math.max(1.0, Math.min(2.5, Number(sign?.lineHeight) || 1.5));
  const ps = Math.max(0.5, Math.min(3.0, Number(sign?.paragraphSpacing) || 1.5));
  const ct = coverThemePalette(sign?.coverTheme || "blue");

  return `
    @page { size: ${spec.size}; margin: ${m.top}mm ${m.right}mm ${m.bottom}mm ${m.left}mm; }
    * { box-sizing: border-box; }
    body {
      font-family: "Segoe UI", "Inter", Arial, sans-serif;
      color: #1e293b;
      font-size: 11px;
      line-height: ${lh};
      margin: 0;
    }
    h1, h2, h3 { margin: 0; line-height: 1.35; }
    p { margin: 0 0 ${ps}em; }
    .page-break { page-break-before: always; break-before: page; }

    /* Modern Printable Cover */
    .cover {
      min-height: ${spec.coverH};
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      text-align: center;
      padding: 0;
      border: 1.5px solid ${ct.border};
      border-radius: 6px;
      overflow: hidden;
      background: ${ct.softBg};
    }
    .cover-bar {
      height: 12px;
      background: ${ct.band};
    }
    .cover-body {
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 18mm 14mm 12mm;
    }
    .cover-badge {
      display: inline-block;
      padding: 5px 14px;
      border-radius: 99px;
      background: ${ct.badgeBg};
      color: ${ct.badgeText};
      font-size: 9.5px;
      font-weight: 800;
      letter-spacing: .08em;
      text-transform: uppercase;
    }
    .cover-title {
      font-size: 24px;
      font-weight: 800;
      color: ${ct.title};
      margin-top: 20px;
      line-height: 1.32;
      letter-spacing: -.015em;
    }
    .cover-rule {
      width: 72px;
      height: 4px;
      border-radius: 99px;
      background: ${ct.accent};
      margin: 14px auto 0;
    }
    .cover-sub {
      font-size: 12.5px;
      color: #475569;
      margin-top: 12px;
      line-height: ${lh};
    }
    .cover-school-card {
      margin: 18px auto 0;
      max-width: 150mm;
      padding: 16px 20px;
      border-radius: 10px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-left: 4px solid ${ct.border};
    }
    .cover-school {
      font-size: 19px;
      font-weight: 800;
      color: #0f172a;
    }
    .cover-meta {
      font-size: 11.5px;
      color: #475569;
      margin-top: 4px;
      line-height: ${lh};
    }
    .cover-foot {
      background: ${ct.band};
      color: ${ct.bandText};
      padding: 12px 16px;
      font-size: 10.5px;
      letter-spacing: .01em;
    }

    /* Professional Inner Pages */
    .report-head {
      text-align: center;
      margin-bottom: ${ps}em;
      padding-bottom: 10px;
      border-bottom: 2px solid ${ct.border};
    }
    .report-head h2 {
      font-size: 14px;
      font-weight: 800;
      letter-spacing: .03em;
      text-transform: uppercase;
      color: #0f172a;
    }
    .report-head .sub1 { font-size: 11.5px; font-weight: 700; margin-top: 4px; color: ${ct.title}; }
    .report-head .sub2 { font-size: 10.5px; color: #475569; margin-top: 2px; }
    .sec-title {
      font-size: 12.5px;
      font-weight: 800;
      color: ${ct.title};
      border-bottom: 1.5px solid #cbd5e1;
      padding-bottom: 5px;
      margin: ${ps}em 0 8px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 8px;
      margin-bottom: ${ps}em;
      font-size: 10px;
      line-height: ${lh};
    }
    th, td { border: 1px solid #cbd5e1; padding: 6px 7px; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-weight: 700; color: #0f172a; }
    tr:nth-child(even) td { background: #fafcff; }
    .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .ctr { text-align: center; }
    .kpi-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 12px 0 ${ps}em; }
    .kpi { border: 1px solid #cbd5e1; border-top: 3px solid ${ct.border}; border-radius: 6px; padding: 8px 10px; background: #f8fafc; }
    .kpi small { color: #64748b; display: block; font-size: 9px; margin-bottom: 2px; }
    .kpi strong { font-size: 13.5px; color: #0f172a; font-variant-numeric: tabular-nums; }
    .box {
      border: 1px solid #cbd5e1;
      border-left: 4px solid ${ct.border};
      border-radius: 6px;
      padding: 10px 12px;
      background: #f8fafc;
      margin: 10px 0 ${ps}em;
      line-height: ${lh};
    }
    .sign-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-top: 30px; text-align: center; line-height: ${lh}; }
    .sign-space { height: 64px; }
    .muted { color: #64748b; font-size: 9.5px; }
    .badge { display: inline-block; padding: 2px 7px; border-radius: 99px; font-size: 9px; font-weight: 700; border: 1px solid #cbd5e1; }
    .badge.merah { background: #fee2e2; color: #991b1b; border-color: #fecaca; }
    .badge.kuning { background: #fef3c7; color: #92400e; border-color: #fde68a; }
    .badge.hijau { background: #dcfce7; color: #166534; border-color: #bbf7d0; }
    .badge.biru { background: #dbeafe; color: #1e40af; border-color: #bfdbfe; }
    .page-meta {
      margin-top: auto;
      padding-top: 10px;
      border-top: 1px solid #cbd5e1;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 9px;
      color: #64748b;
    }
    .page-sheet {
      display: flex;
      flex-direction: column;
      min-height: ${Math.max(200, spec.hMm - m.top - m.bottom)}mm;
    }
    .page-content {
      flex: 1;
    }
    @media print {
      .no-print { display: none !important; }
      body { background: #fff !important; padding: 0 !important; }
      .page-sheet {
        box-shadow: none !important;
        margin: 0 !important;
        max-width: none !important;
        padding: 0 !important;
        min-height: ${Math.max(200, spec.hMm - m.top - m.bottom - 2)}mm !important;
      }
      .cover { box-shadow: none !important; margin: 0 !important; max-width: none !important; }
    }
    .toolbar { position: sticky; top: 0; z-index: 20; background: #0f2744; color: #fff; padding: 10px 18px; display: flex; justify-content: space-between; align-items: center; font-size: 12px; }
    .toolbar button { background: #fbbf24; color: #0f172a; border: 0; border-radius: 6px; padding: 7px 16px; font-weight: 700; cursor: pointer; }
  `;
}

function signBlock(sign: PbdSignInfo) {
  return `
    <div style="margin-top:24px;text-align:right;font-size:11px;">
      ${esc(sign.city || "........")}, ${esc(sign.signDate || "........")}
    </div>
    <div class="sign-grid">
      <div>
        <div>Mengetahui,</div>
        <div>${esc(sign.committeeRole || "Ketua Komite / Yayasan")}</div>
        <div class="sign-space"></div>
        <div><strong><u>${esc(sign.committeeName || "................................")}</u></strong></div>
      </div>
      <div>
        <div>Mengesahkan,</div>
        <div>Kepala ${esc(sign.schoolName || "PKBM")}</div>
        <div class="sign-space"></div>
        <div><strong><u>${esc(sign.headName || "................................")}</u></strong></div>
        ${sign.headNip ? `<div class="muted">NIP. ${esc(sign.headNip)}</div>` : ""}
      </div>
    </div>`;
}

function safeLogoHtml(logo?: string) {
  if (!logo || !/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(logo)) return "";
  return `<div style="margin-bottom:16px;"><img src="${logo}" alt="Logo PKBM" style="width:78px;height:78px;object-fit:contain;" /></div>`;
}

function rkjmRows(indicators: PbdIndicator[], rkt: PbdRktActivity[], planYear: string) {
  const y0 = Number(planYear) || new Date().getFullYear() + 1;
  const targets = indicators.filter(i => i.isPriority || i.spectrum === "Merah" || i.spectrum === "Kuning").slice(0, 10);
  const base = targets.length ? targets : indicators.filter(i => i.spectrum !== "Tidak Tersedia").slice(0, 6);
  return base.map((ind, idx) => {
    const acts = rkt.filter(a => a.indicatorId === ind.id);
    const first = acts[0]?.benahiActivity || `Peningkatan ${ind.name}`;
    return {
      no: idx + 1,
      code: ind.code,
      name: ind.name,
      program: first,
      y1: `${y0}: Baseline & benahi prioritas`,
      y2: `${y0 + 1}: Penguatan implementasi`,
      y3: `${y0 + 2}: Evaluasi & perluasan praktik baik`,
      y4: `${y0 + 3}: Kemandirian & peningkatan standar`
    };
  });
}

function monthlySummaryRows(rkas: PbdRkasItem[]) {
  return PBD_MONTHS.map(m => {
    const rows = rkas.filter(r => (r.month || "Maret") === m);
    return {
      month: m,
      count: rows.length,
      total: rows.reduce((s, r) => s + r.totalPrice, 0)
    };
  });
}

export function buildPbdSingleReportHtml(params: {
  reportType: "analisis" | "rkjm" | "rkt" | "arkas" | "bulanan";
  sign: PbdSignInfo;
  indicators: PbdIndicator[];
  rkt: PbdRktActivity[];
  rkas: PbdRkasItem[];
  analysis: PbdAiAnalysis | null;
  paguTotal: number;
}) {
  const { reportType, sign, indicators, rkt, rkas, analysis, paguTotal } = params;
  const titleMap = {
    analisis: "HASIL ANALISIS RAPOR PENDIDIKAN (IRB)",
    rkjm: "RENCANA KERJA JANGKA MENENGAH (RKJM 4 TAHUN)",
    rkt: "RENCANA KERJA TAHUNAN / JANGKA PENDEK (RKT / RKJP)",
    arkas: "RANCANGAN ARKAS (BOP KESETARAAN)",
    bulanan: "REKAPITULASI BELANJA BULANAN ARKAS"
  };

  let body = "";
  if (reportType === "analisis") {
    const rows = indicators.filter(i => i.spectrum !== "Tidak Tersedia").slice(0, 24).map((i, idx) => `
      <tr>
        <td class="ctr">${idx + 1}</td>
        <td><strong>${esc(i.code)}</strong></td>
        <td>${esc(i.name)}<div class="muted">${esc([i.rootCauseLv1, i.rootCauseLv2].filter(Boolean).join(" → "))}</div></td>
        <td class="ctr">${esc(i.scoreDisplay || (i.score !== null ? i.score : "N/A"))}</td>
        <td class="ctr">${i.delta !== null ? `${i.delta > 0 ? "+" : ""}${i.delta}` : "—"}</td>
        <td class="ctr"><span class="badge ${i.spectrum.toLowerCase()}">${esc(i.spectrum)}</span></td>
      </tr>`).join("");
    body = `
      ${analysis ? `<div class="box"><strong>Ringkasan Strategis:</strong> ${esc(analysis.executiveSummary)}</div>` : ""}
      <table>
        <thead><tr><th class="ctr" style="width:28px">No</th><th style="width:52px">Kode</th><th>Indikator &amp; Akar Masalah</th><th class="ctr" style="width:60px">Skor</th><th class="ctr" style="width:50px">Δ</th><th class="ctr" style="width:68px">Label</th></tr></thead>
        <tbody>${rows || `<tr><td colspan="6" class="ctr muted">Belum ada indikator terukur.</td></tr>`}</tbody>
      </table>`;
  } else if (reportType === "rkjm") {
    const list = rkjmRows(indicators, rkt, sign.planYear);
    body = `
      <table>
        <thead><tr><th class="ctr" style="width:26px">No</th><th>Program Strategis (Indikator)</th><th>Tahun 1</th><th>Tahun 2</th><th>Tahun 3</th><th>Tahun 4</th></tr></thead>
        <tbody>${list.map(r => `
          <tr>
            <td class="ctr">${r.no}</td>
            <td><strong>${esc(r.program)}</strong><div class="muted">${esc(r.code)} · ${esc(r.name)}</div></td>
            <td>${esc(r.y1)}</td><td>${esc(r.y2)}</td><td>${esc(r.y3)}</td><td>${esc(r.y4)}</td>
          </tr>`).join("") || `<tr><td colspan="6" class="ctr muted">Belum ada prioritas RKJM.</td></tr>`}
        </tbody>
      </table>`;
  } else if (reportType === "rkt") {
    body = `
      <table>
        <thead><tr><th class="ctr" style="width:26px">No</th><th>Indikator</th><th>Kegiatan Benahi &amp; Implementasi</th><th>Jadwal &amp; PJ</th><th class="ctr" style="width:66px">Biaya?</th></tr></thead>
        <tbody>${rkt.map((a, idx) => {
          const ind = indicators.find(i => i.id === a.indicatorId);
          return `<tr>
            <td class="ctr">${idx + 1}</td>
            <td><strong>${esc(ind?.code || "—")}</strong></td>
            <td><strong>${esc(a.benahiActivity)}</strong><div>${esc(a.implementationDetail)}</div>${a.successMetric ? `<div class="muted">Target: ${esc(a.successMetric)}</div>` : ""}</td>
            <td>${esc(a.timeframe || "Sepanjang Tahun")}<div class="muted">${esc(a.responsibleRole || "Kepala PKBM & Tutor")}</div></td>
            <td class="ctr">${a.needsBudget ? "Ya" : "Tidak"}</td>
          </tr>`;
        }).join("") || `<tr><td colspan="5" class="ctr muted">Belum ada kegiatan RKT / RKJP.</td></tr>`}
        </tbody>
      </table>`;
  } else if (reportType === "arkas") {
    const total = rkas.reduce((s, r) => s + r.totalPrice, 0);
    body = `
      <table>
        <thead><tr><th class="ctr" style="width:24px">No</th><th>Kode</th><th>Uraian Belanja &amp; Kegiatan</th><th class="ctr">Bulan</th><th class="ctr">Vol</th><th class="num">Harga (Rp)</th><th class="num">Total (Rp)</th></tr></thead>
        <tbody>${rkas.map((r, idx) => `
          <tr>
            <td class="ctr">${idx + 1}</td>
            <td>${esc(r.arkasCode || "—")}</td>
            <td><strong>${esc(r.itemName)}</strong><div class="muted">${esc(r.component || "Operasional")} · ${esc(r.fundingSource)}</div></td>
            <td class="ctr">${esc(r.month || "Maret")}</td>
            <td class="ctr">${esc(r.volume)} ${esc(r.unit)}</td>
            <td class="num">${fmtRp(r.unitPrice)}</td>
            <td class="num"><strong>${fmtRp(r.totalPrice)}</strong></td>
          </tr>`).join("") || `<tr><td colspan="7" class="ctr muted">Belum ada item rancangan ARKAS.</td></tr>`}
          <tr><th colspan="6" class="num">TOTAL RANCANGAN ARKAS (Pagu: Rp ${fmtRp(paguTotal)})</th><th class="num">${fmtRp(total)}</th></tr>
        </tbody>
      </table>`;
  } else {
    const mRows = monthlySummaryRows(rkas);
    const grand = mRows.reduce((s, r) => s + r.total, 0);
    body = `
      <table>
        <thead><tr><th>Bulan</th><th class="ctr" style="width:140px">Jumlah belanja</th><th class="num" style="width:180px">Total (Rp)</th></tr></thead>
        <tbody>
          ${mRows.map(r => `<tr><td>${esc(r.month)}</td><td class="ctr">${r.count}</td><td class="num">${fmtRp(r.total)}</td></tr>`).join("")}
          <tr><th>TOTAL SETAHUN</th><th class="ctr">${rkas.length}</th><th class="num">${fmtRp(grand)}</th></tr>
        </tbody>
      </table>`;
  }

  const paper = sign.paper || "a4";
  const spec = paperSpec(paper);
  return `<!doctype html><html lang="id"><head><meta charset="utf-8" /><title>${esc(titleMap[reportType])} — ${esc(sign.schoolName)}</title><style>${baseStyle(sign)}</style></head><body>
    <div class="toolbar no-print"><span>${esc(titleMap[reportType])} · ${esc(spec.label)} · eRapor PK</span><button onclick="window.print()">Cetak / Simpan PDF</button></div>
    <div class="report-head">
      <h2>${esc(titleMap[reportType])}</h2>
      <div class="sub1">${esc(sign.schoolName)} · NPSN ${esc(sign.npsn || "—")}</div>
      <div class="sub2">${esc(sign.address || "—")}</div>
      <div class="sub2">Data Rapor ${esc(sign.reportYear)} · Tahun rencana ${esc(sign.planYear)} · ${esc(sign.programLabel)}</div>
    </div>
    ${body}
    ${signBlock(sign)}
  </body></html>`;
}

export function buildPbdDocumentHtml(params: {
  sign: PbdSignInfo;
  indicators: PbdIndicator[];
  rkt: PbdRktActivity[];
  rkas: PbdRkasItem[];
  analysis: PbdAiAnalysis | null;
  paguReguler: number;
  paguKinerja: number;
  preview?: boolean;
}) {
  const { sign, indicators, rkt, rkas, analysis, paguReguler, paguKinerja, preview } = params;
  const paguTotal = paguReguler + paguKinerja;
  const measured = indicators.filter(i => i.spectrum !== "Tidak Tersedia");
  const totalRkas = rkas.reduce((s, r) => s + r.totalPrice, 0);
  const mRows = monthlySummaryRows(rkas);
  const rkjm = rkjmRows(indicators, rkt, sign.planYear);

  const paper = sign.paper || "a4";
  const spec = paperSpec(paper);
  const m = sign.margins || DEFAULT_MARGINS;
  const badgeText = sign.coverBadge?.trim() || "DOKUMEN PERENCANAAN BERBASIS DATA (PBD)";
  const titleHtml = esc(sign.coverTitle?.trim() || "LAPORAN RAPOR PENDIDIKAN,\nRKJM, RKT (RKJP) & RANCANGAN ARKAS").replace(/\n/g, "<br/>");
  const subText = sign.coverSubtitle?.trim() || `${sign.programLabel} · Data Rapor ${sign.reportYear} · Tahun Rencana ${sign.planYear}`;
  const footerText = sign.coverFooter?.trim() || "eRapor PK · Disusun mengacu panduan Perencanaan Berbasis Data Kemendikdasmen & Permendikdasmen No. 8 Tahun 2025";
  const showLogo = sign.showCoverLogo !== false;

  const previewExtra = preview
    ? `
      body { background: #dbe3ee; padding: 14px; }
      .page-sheet {
        background: #ffffff;
        width: 100%;
        max-width: ${spec.wMm}mm;
        min-height: ${spec.hMm}mm;
        margin: 0 auto 18px;
        padding: ${m.top}mm ${m.right}mm ${m.bottom}mm ${m.left}mm;
        box-shadow: 0 8px 26px rgba(15,23,42,.12), 0 1px 3px rgba(15,23,42,.08);
        border-radius: 3px;
        display: flex;
        flex-direction: column;
      }
      .cover {
        width: 100%;
        max-width: ${spec.wMm}mm;
        min-height: ${spec.hMm}mm;
        margin: 0 auto 18px;
        box-shadow: 0 8px 26px rgba(15,23,42,.12), 0 1px 3px rgba(15,23,42,.08);
      }
      .page-break { page-break-before: auto; break-before: auto; }
    `
    : "";

  const footerMeta = (pg: number) =>
    `<div class="page-meta"><span>${esc(sign.schoolName)} · Dokumen PBD ${esc(sign.planYear)}</span><span>Halaman ${pg} dari 5</span></div>`;

  return `<!doctype html><html lang="id"><head><meta charset="utf-8" /><title>Dokumen PBD ${esc(sign.schoolName)} — Tahun Rencana ${esc(sign.planYear)}</title><style>${baseStyle(sign)}${previewExtra}</style></head><body>
    ${preview ? "" : `<div class="toolbar no-print"><span>Dokumen PBD Lengkap · ${esc(spec.label)} · Margin ${m.top}/${m.right}/${m.bottom}/${m.left} mm · eRapor PK</span><button onclick="window.print()">Cetak / Simpan PDF</button></div>`}

    <!-- HALAMAN 1: COVER -->
    <div class="cover">
      <div class="cover-bar"></div>
      <div class="cover-body">
        <div>
          ${showLogo ? safeLogoHtml(sign.logo) : ""}
          <div class="cover-badge">${esc(badgeText)}</div>
          <div class="cover-title">${titleHtml}</div>
          <div class="cover-rule"></div>
          <div class="cover-sub">${esc(subText)}</div>
        </div>
        <div class="cover-school-card">
          <div class="cover-school">${esc(sign.schoolName)}</div>
          <div class="cover-meta">NPSN: ${esc(sign.npsn || "—")}</div>
          <div class="cover-meta">${esc(sign.address || "—")}</div>
        </div>
      </div>
      <div class="cover-foot">${esc(footerText)}</div>
    </div>

    <!-- HALAMAN 2: LEMBAR PENGESAHAN -->
    <div class="page-break page-sheet">
      <div class="report-head"><h2>LEMBAR PENGESAHAN</h2><div class="sub1">${esc(sign.schoolName)} · Tahun Rencana ${esc(sign.planYear)}</div></div>
      <p style="text-align:justify;">
        Dokumen Perencanaan Berbasis Data (PBD) yang memuat Hasil Analisis Rapor Pendidikan Tahun ${esc(sign.reportYear)},
        Rencana Kerja Jangka Menengah (RKJM 4 Tahun), Rencana Kerja Tahunan / Jangka Pendek (RKT / RKJP), serta Rancangan
        ARKAS Tahun Anggaran ${esc(sign.planYear)} pada <strong>${esc(sign.schoolName)}</strong> (${esc(sign.programLabel)})
        telah disusun secara kolaboratif bersama Komite/Yayasan dan warga satuan pendidikan untuk meningkatkan mutu layanan
        pendidikan secara berkelanjutan.
      </p>
      ${signBlock(sign)}
      ${footerMeta(2)}
    </div>

    <!-- HALAMAN 3: RINGKASAN & ANALISIS -->
    <div class="page-break page-sheet">
      <div class="report-head"><h2>BAB I · RINGKASAN EKSEKUTIF &amp; ANALISIS (IRB)</h2><div class="sub1">${esc(sign.schoolName)} · Data Rapor ${esc(sign.reportYear)}</div></div>
      <div class="kpi-row">
        <div class="kpi"><small>Indikator Terukur</small><strong>${measured.length} / ${indicators.length}</strong></div>
        <div class="kpi"><small>Program RKT / RKJP</small><strong>${rkt.length} kegiatan</strong></div>
        <div class="kpi"><small>Pagu BOSP</small><strong>Rp ${fmtRp(paguTotal)}</strong></div>
        <div class="kpi"><small>Rancangan ARKAS</small><strong>Rp ${fmtRp(totalRkas)}</strong></div>
      </div>
      ${analysis ? `<div class="box"><strong>Ringkasan Eksekutif:</strong> ${esc(analysis.executiveSummary)}</div>` : ""}
      <div class="sec-title">Prioritas Identifikasi, Refleksi &amp; Benahi (IRB)</div>
      <table>
        <thead><tr><th class="ctr" style="width:26px">No</th><th style="width:52px">Kode</th><th>Indikator &amp; Akar Masalah</th><th class="ctr">Skor</th><th class="ctr">Δ</th><th class="ctr">Label</th></tr></thead>
        <tbody>
          ${measured.slice(0, 18).map((i, idx) => `<tr>
            <td class="ctr">${idx + 1}</td>
            <td><strong>${esc(i.code)}</strong></td>
            <td>${esc(i.name)}<div class="muted">${esc([i.rootCauseLv1, i.rootCauseLv2].filter(Boolean).join(" → "))}</div></td>
            <td class="ctr">${esc(i.scoreDisplay || i.score || "—")}</td>
            <td class="ctr">${i.delta !== null ? `${i.delta > 0 ? "+" : ""}${i.delta}` : "—"}</td>
            <td class="ctr"><span class="badge ${i.spectrum.toLowerCase()}">${esc(i.spectrum)}</span></td>
          </tr>`).join("")}
        </tbody>
      </table>
      ${footerMeta(3)}
    </div>

    <!-- HALAMAN 4: RKJM & RKT -->
    <div class="page-break page-sheet">
      <div class="report-head"><h2>BAB II · RKJM (4 TAHUN) &amp; RKT (RKJP)</h2><div class="sub1">${esc(sign.schoolName)} · Tahun Rencana ${esc(sign.planYear)}</div></div>
      <div class="sec-title">A. Rencana Kerja Jangka Menengah (RKJM 4 Tahun)</div>
      <table>
        <thead><tr><th class="ctr" style="width:24px">No</th><th>Program Strategis</th><th>Tahun 1</th><th>Tahun 2</th><th>Tahun 3</th><th>Tahun 4</th></tr></thead>
        <tbody>${rkjm.map(r => `<tr><td class="ctr">${r.no}</td><td><strong>${esc(r.program)}</strong></td><td>${esc(r.y1)}</td><td>${esc(r.y2)}</td><td>${esc(r.y3)}</td><td>${esc(r.y4)}</td></tr>`).join("")}</tbody>
      </table>
      <div class="sec-title">B. Rencana Kerja Tahunan / Jangka Pendek (RKT / RKJP)</div>
      <table>
        <thead><tr><th class="ctr" style="width:24px">No</th><th>Indikator</th><th>Kegiatan Benahi &amp; Target</th><th>Jadwal &amp; PJ</th><th class="ctr">Biaya?</th></tr></thead>
        <tbody>${rkt.map((a, idx) => {
          const ind = indicators.find(i => i.id === a.indicatorId);
          return `<tr><td class="ctr">${idx + 1}</td><td><strong>${esc(ind?.code || "—")}</strong></td><td><strong>${esc(a.benahiActivity)}</strong><div class="muted">${esc(a.successMetric || a.implementationDetail)}</div></td><td>${esc(a.timeframe || "Sepanjang Tahun")}<div class="muted">${esc(a.responsibleRole || "Kepala PKBM")}</div></td><td class="ctr">${a.needsBudget ? "Ya" : "Tidak"}</td></tr>`;
        }).join("")}</tbody>
      </table>
      ${footerMeta(4)}
    </div>

    <!-- HALAMAN 5: ARKAS & REKAP BULANAN -->
    <div class="page-break page-sheet">
      <div class="report-head"><h2>BAB III · RANCANGAN ARKAS &amp; REKAP BULANAN</h2><div class="sub1">${esc(sign.schoolName)} · Tahun Anggaran ${esc(sign.planYear)}</div></div>
      <div class="sec-title">A. Rincian Belanja ARKAS (BOP Kesetaraan — Permendikdasmen No. 8 Tahun 2025)</div>
      <table>
        <thead><tr><th class="ctr" style="width:24px">No</th><th>Kode</th><th>Uraian Belanja</th><th class="ctr">Bulan</th><th class="ctr">Vol</th><th class="num">Total (Rp)</th></tr></thead>
        <tbody>
          ${rkas.map((r, idx) => `<tr><td class="ctr">${idx + 1}</td><td>${esc(r.arkasCode || "—")}</td><td><strong>${esc(r.itemName)}</strong><div class="muted">${esc(r.component || "Operasional")} · ${esc(r.fundingSource)}</div></td><td class="ctr">${esc(r.month || "Maret")}</td><td class="ctr">${esc(r.volume)} ${esc(r.unit)}</td><td class="num">${fmtRp(r.totalPrice)}</td></tr>`).join("")}
          <tr><th colspan="5" class="num">TOTAL RANCANGAN ARKAS</th><th class="num">${fmtRp(totalRkas)}</th></tr>
        </tbody>
      </table>
      <div class="sec-title">B. Rekap Belanja Bulanan (Januari – Desember)</div>
      <table>
        <thead><tr><th>Bulan</th><th class="ctr">Jumlah belanja</th><th class="num">Total (Rp)</th></tr></thead>
        <tbody>
          ${mRows.map(r => `<tr><td>${esc(r.month)}</td><td class="ctr">${r.count}</td><td class="num">${fmtRp(r.total)}</td></tr>`).join("")}
          <tr><th>TOTAL SETAHUN</th><th class="ctr">${rkas.length}</th><th class="num">${fmtRp(totalRkas)}</th></tr>
        </tbody>
      </table>
      ${signBlock(sign)}
      ${footerMeta(5)}
    </div>
  </body></html>`;
}
