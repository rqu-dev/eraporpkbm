import { escapeHtml as e, KM_REPORT_TEMPLATE, scoreDisplay } from "./domain";
import type { Report, Subject } from "./types";
import { APP_VERSION } from "./version";
import { activityRows } from "./extracurricular";
import QRCode from "qrcode";
import { createHash } from "node:crypto";
import { rasterDataUri } from "./validation";

export interface PrintOptions {
  kmFormat?: boolean;
  paper?: "a4" | "f4" | "letter";
  supplementPart?: "all" | "front" | "institution" | "student" | "out" | "in";
  marginLeft?: number;
  marginRight?: number;
  marginTop?: number;
  marginBottom?: number;
  pageStart?: number;
  footer?: boolean;
  sigMode?: "none" | "image";
  ksPos?: "sejajar" | "bawah-tengah";
  waliNameMode?: "show" | "blank";
  nipMode?: "hide" | "show";
  watermarkLogo?: boolean;
  waliNames?: Record<string, string>;
  landscape?: boolean;
  qrCode?: boolean;
}

function clampNum(raw: string | number | null | undefined, fallback: number, min: number, max: number) {
  if (raw == null || raw === "") return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
}

export function parsePrintOptions(source?: URLSearchParams | Record<string, string | undefined> | null): PrintOptions {
  const get = (k: string) => source instanceof URLSearchParams ? source.get(k) : source?.[k];
  const rawPaper = get("paper")?.toLowerCase();
  const paper = rawPaper === "a4" || rawPaper === "letter" ? rawPaper : "f4";
  const rawSig = get("sigMode");
  const sigMode: PrintOptions["sigMode"] | undefined = rawSig === "none" || rawSig === "image" ? rawSig : undefined;
  const rawKs = get("ksPos");
  const ksPos: PrintOptions["ksPos"] | undefined = rawKs === "sejajar" || rawKs === "bawah-tengah" ? rawKs : undefined;
  const rawWali = get("waliNameMode");
  const waliNameMode: PrintOptions["waliNameMode"] | undefined = rawWali === "show" || rawWali === "blank" ? rawWali : undefined;
  const rawNip = get("nipMode");
  const nipMode: PrintOptions["nipMode"] = rawNip === "show" ? "show" : "hide";
  return {
    paper,
    kmFormat: get("format") === "km",
    supplementPart: supplementParts.find(part => part === get("part")) || "all",
    marginLeft: clampNum(get("ml"), 15, 5, 50),
    marginRight: clampNum(get("mr"), 15, 5, 50),
    marginTop: clampNum(get("mt"), 15, 5, 50),
    marginBottom: clampNum(get("mb"), 10, 5, 50),
    pageStart: clampNum(get("pageStart"), 1, 1, 999),
    footer: get("footer") !== "0",
    ...(sigMode ? { sigMode } : {}),
    ...(ksPos ? { ksPos } : {}),
    ...(waliNameMode ? { waliNameMode } : {}),
    nipMode,
    watermarkLogo: get("watermark") !== "none",
    qrCode: get("qr") === "1",
  };
}

function verificationQr(r: Report, opts?: PrintOptions) {
  if (opts?.qrCode !== true) return "";
  if (r.status !== "PUBLISHED") return "";
  const base = process.env.ERAPOR_PUBLIC_URL || process.env.APP_ORIGIN || "http://localhost:5000";
  const url = new URL("/verifikasi", base);
  url.searchParams.set("id", r.id);
  url.searchParams.set("sum", r.checksum);
  const { modules } = QRCode.create(url.toString());
  const cells: string[] = [];
  for (let y = 0; y < modules.size; y++) for (let x = 0; x < modules.size; x++) if (modules.get(y, x)) cells.push(`M${x} ${y}h1v1h-1z`);
  return `<div class="doc-qr"><svg role="img" aria-label="QR verifikasi rapor" width="84" height="84" viewBox="-4 -4 ${modules.size + 8} ${modules.size + 8}" shape-rendering="crispEdges"><rect x="-4" y="-4" width="100%" height="100%" fill="white"/><path fill="#17202e" d="${cells.join("")}"/></svg></div>`;
}

function subjectLabel(s: Subject) {
  return (s.reportName || "").trim() || s.name;
}

function subjectShortLabel(s: Subject) {
  const manual = (s.shortName || "").trim();
  if (manual) return manual;
  const name = subjectLabel(s).trim();
  const map: [RegExp, string][] = [
    [/pendidikan agama|kepercayaan/i, "PAI"],
    [/pancasila/i, "PPKn"],
    [/bahasa indonesia/i, "B. Ind"],
    [/bahasa inggris/i, "B. Ing"],
    [/matematika/i, "MTK"],
    [/ilmu pengetahuan alam dan sosial|\bipas\b/i, "IPAS"],
    [/ilmu pengetahuan alam|\bipa\b/i, "IPA"],
    [/ilmu pengetahuan sosial|\bips\b/i, "IPS"],
    [/pjok|jasmani|olahraga/i, "PJOK"],
    [/seni budaya|seni\b/i, "Seni"],
    [/sejarah/i, "Sejarah"],
    [/informatika|\btik\b|komputer/i, "TIK"],
    [/keterampilan/i, "Keterampilan"],
    [/pemberdayaan/i, "Pemberdayaan"],
    [/muatan lokal|\bmulok\b/i, "Mulok"],
  ];
  for (const [pattern, short] of map) if (pattern.test(name)) return short;
  if (name.length <= 12) return name;
  const words = name.split(/\s+/).filter(Boolean);
  const initials = words.map(w => /[A-Za-z]/.test(w[0]) ? w[0].toUpperCase() : "").join("");
  return initials.length >= 2 && initials.length <= 6 ? initials : name.slice(0, 10) + "�";
}

function sortGrades<T extends { subject: Subject }>(grades: T[]): T[] {
  return [...grades].sort((a, b) => (a.subject.order ?? 999) - (b.subject.order ?? 999) || subjectLabel(a.subject).localeCompare(subjectLabel(b.subject), "id"));
}

export const printStyles = `
@page{size:215mm 330mm;margin:20mm 20mm 7mm 20mm}
*{box-sizing:border-box}body{font-family:"Segoe UI",Arial,sans-serif;color:#0f172a;margin:0;background:#fff;font-size:10.5px;line-height:1.45}
.sheet{break-after:page;position:relative}.sheet:last-child{break-after:auto}h1{font-size:14.5px;text-align:center;margin:4px 0 10px;letter-spacing:.6px;font-weight:700;text-transform:uppercase;color:#0f172a}.report-title{margin:2px 0 10px;padding-bottom:0;border-bottom:0}h2{font-size:11px;margin:12px 0 5px;break-after:avoid;font-weight:700;color:#0f172a}p{margin:3px 0;line-height:1.5}.header{text-align:center;border-bottom:3px double #0f172a;padding:6px 70px 8px;margin-bottom:8px;position:relative;min-height:58px}.header h2{font-size:15px;margin:0 0 3px;letter-spacing:.5px;text-transform:uppercase;line-height:1.3}.header p{font-size:9.5px;color:#334155;margin:1px auto;line-height:1.45}.header .kop-address{max-width:125mm;margin:0 auto}.header .kop-contact{margin-top:2px}.header img{height:54px;max-width:72px;object-fit:contain;position:absolute;left:0;top:2px}.identity{display:grid;grid-template-columns:1fr 1fr;gap:3px 22px;margin:8px 0 12px;padding:0 2px}.identity div{display:flex;line-height:1.45;gap:6px;font-size:10px}.identity span{min-width:132px;color:#1f2937;flex-shrink:0}.identity b{flex-shrink:0}.identity .identity-value{flex:1;min-width:0;overflow-wrap:anywhere;word-break:break-word;white-space:normal}.print-watermark{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;z-index:0;overflow:hidden}.print-watermark img{width:min(62%,420px);max-width:70%;opacity:.07;filter:grayscale(100%)}.sheet>*:not(.print-watermark){position:relative;z-index:1}
table{border-collapse:collapse;width:100%;font-size:10px;table-layout:fixed;border:1.15px solid #1e293b}
th,td{border:0.85px solid #334155;padding:5px 7px;line-height:1.45;vertical-align:top;overflow-wrap:anywhere;word-break:break-word}
th{background:#edf2f7;color:#0f172a;font-weight:700;text-align:left;border-bottom:1.4px solid #1e293b}
th.center,td.center{text-align:center}
thead{display:table-header-group}tr{break-inside:avoid}
.group td{font-weight:700;background:#f1f5f9;color:#0f172a;border-top:1.2px solid #1e293b}
.summary-row td{font-weight:700;background:#f8fafc;color:#0f172a;border-top:1.4px solid #1e293b}
.description{white-space:pre-line;overflow-wrap:anywhere;word-break:break-word;text-align:left;line-height:1.45}.description p{margin:0 0 4px;white-space:normal}.description p:last-child{margin-bottom:0}.center{text-align:center}
.report-table th,.report-table td{padding:5px 6px;font-size:9.8px}.report-table th{vertical-align:middle}
.signatures{display:flex;justify-content:space-between;gap:15px;margin-top:26px;break-inside:avoid}.signatures>div{text-align:center;width:31%;line-height:1.6}.signatures strong{display:block;margin-top:50px;text-decoration:underline}.signatures-official{margin-top:24px;break-inside:avoid}.sig-row{display:flex;justify-content:space-between;gap:24px}.sig-row>div{text-align:center;width:44%;line-height:1.6}.sig-center{text-align:center;width:48%;margin:20px auto 0;line-height:1.6}.sig-name{display:block;margin-top:50px;font-weight:700;text-decoration:underline}.sig-name-img{display:block;margin-top:6px;font-weight:700;text-decoration:underline}.sig-img{display:block;height:46px;max-width:155px;object-fit:contain;margin:4px auto 0}.sig-nip{display:block;font-size:9.5px;color:#334155}.doc-footer{display:flex;justify-content:flex-end;align-items:center;gap:8px;border-top:0.5px solid #cbd5e1;margin-top:14px;padding-top:4px;break-inside:avoid;font-size:7.5px;color:#64748b}.doc-footer-minimal{min-height:14px}.doc-id{display:inline-flex;align-items:center;gap:8px;line-height:1.2}.doc-ver{font-weight:500;color:#64748b}.doc-page{color:#94a3b8}.doc-qr{flex-shrink:0}.doc-qr svg{width:34px;height:34px;display:block}.doc-id-standalone{display:flex;justify-content:space-between;align-items:center;font-size:8px;color:#64748b;border-top:0.75px solid #cbd5e1;margin-top:16px;padding-top:6px}.print-version{margin-top:8px;padding-top:5px;border-top:0.75px solid #e2e8f0;font-size:8px;color:#64748b;text-align:right;break-inside:avoid}.supplement .print-version{margin-top:6mm;border-top-color:#cbd5e1}.draft{border:1.5px dashed #b45309;background:#fffbeb;text-align:center;padding:6px;letter-spacing:2.5px;color:#92400e;font-weight:700;margin-bottom:12px}.cover{text-align:center;padding-top:72px;min-height:940px;border:2px double #1e293b;padding-left:24px;padding-right:24px;padding-bottom:30px}.cover h1{font-size:23px;line-height:1.55;letter-spacing:1.8px}.cover h2{font-size:19px;margin:16px 0}.cover img{width:118px;height:118px;object-fit:contain;margin:48px auto}.cover .cover-placeholder{height:130px;display:flex;align-items:center;justify-content:center;color:#64748b;font-size:56px;margin:30px 0}.cover .student-box{border:1.5px solid #1e293b;max-width:340px;padding:18px 22px;margin:30px auto;border-radius:4px}.student-box strong{font-size:15px;display:block;margin:6px 0 8px}.report-long td{break-inside:auto}h2+table{break-before:avoid}
.receipt{margin-top:12px}.receipt td{height:9mm;vertical-align:middle}.receipt th{text-align:center}.receipt-sign{margin:14mm 0 0 auto;width:42%;break-inside:avoid;line-height:1.7}.receipt-sign p{margin:0}.receipt-sign .sig-name{margin-top:16mm}
.leger-sheet table{font-size:8.6px;table-layout:auto}.leger-sheet th,.leger-sheet td{padding:4px 5px}
@media screen{
  body{background:#dde4ee;color:#0f172a;padding-bottom:48px}
  .print-studio-header{position:sticky;top:0;z-index:50;background:rgba(255,255,255,.94);backdrop-filter:blur(10px);border-bottom:1px solid #cbd5e1;box-shadow:0 2px 12px rgba(15,23,42,.06)}
  .print-studio-bar{max-width:1180px;margin:0 auto;padding:10px 18px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
  .print-studio-left,.print-studio-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
  .ps-divider{width:1px;height:24px;background:#e2e8f0;margin:0 2px}
  .ps-doc-meta{display:flex;align-items:center;gap:10px}
  .ps-doc-icon{width:32px;height:32px;border-radius:8px;background:#eff6ff;color:#2563eb;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0}
  .ps-doc-meta strong{display:block;font-size:13px;color:#0f172a;line-height:1.25}
  .ps-doc-meta small{display:block;font-size:11px;color:#64748b;margin-top:1px}
  .ps-btn{display:inline-flex;align-items:center;gap:6px;padding:7px 13px;border-radius:8px;font-size:12px;font-weight:600;text-decoration:none;border:1px solid transparent;cursor:pointer;transition:all .15s;line-height:1.3}
  .ps-btn-primary{background:#2563eb;color:#fff;border-color:#2563eb}.ps-btn-primary:hover{background:#1d4ed8}
  .ps-btn-secondary{background:#0f172a;color:#fff;border-color:#0f172a}.ps-btn-secondary:hover{background:#1e293b}
  .ps-btn-ghost{background:#fff;color:#334155;border-color:#cbd5e1}.ps-btn-ghost:hover,.ps-btn-ghost.is-open{background:#f1f5f9;color:#0f172a;border-color:#94a3b8}
  .ps-zoom-group{display:inline-flex;align-items:center;gap:4px;padding:3px 6px;border-radius:8px;border:1px solid #cbd5e1;background:#f8fafc;font-size:11.5px;font-weight:600;color:#334155}
  .ps-icon-btn{width:24px;height:24px;border-radius:6px;border:0;background:transparent;color:#475569;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}.ps-icon-btn:hover{background:#e2e8f0;color:#0f172a}
  .print-studio-drawer{max-width:1180px;margin:0 auto;padding:10px 18px 14px;border-top:1px solid #e2e8f0;display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:10px;background:#f8fafc}
  .print-studio-drawer label{display:flex;flex-direction:column;gap:4px;font-size:11px;font-weight:600;color:#475569}
  .print-margin-form{grid-column:1/-1;grid-row:auto;order:1}
  .print-margin-form fieldset{display:flex;flex-wrap:wrap;align-items:end;gap:10px;margin:0;padding:8px 12px;border:1px solid #cbd5e1;border-radius:7px}
  .print-margin-form input{width:6em;padding:6px;border:1px solid #cbd5e1;border-radius:6px}
  .print-studio-drawer select{padding:7px 9px;border-radius:7px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-size:12px;font-family:inherit}
  .print-studio-hint{max-width:1180px;margin:0 auto;padding:6px 18px 8px;font-size:11px;color:#475569;border-top:1px solid #f1f5f9;background:#f8fafc}
  .paper-preview{padding:24px 14px 40px;transition:transform .15s ease}
  .sheet{background:#fff;width:210mm;max-width:calc(100vw - 28px);min-height:297mm;margin:0 auto 24px;padding:18mm 18mm 14mm;box-shadow:0 12px 32px rgba(15,23,42,.12),0 2px 6px rgba(15,23,42,.06);border:1px solid #cbd5e1;border-radius:4px}
  .sheet.leger-sheet{width:297mm;max-width:calc(100vw - 28px);min-height:210mm}
  .cover{min-height:260mm}
  @media(max-width:768px){.sheet{padding:16px 14px;min-height:auto}.print-studio-bar{padding:10px 12px}.ps-divider{display:none}}
}
@media print{*{-webkit-print-color-adjust:exact;print-color-adjust:exact}.no-print{display:none!important}.paper-preview{padding:0!important;transform:none!important}.sheet{padding:0;margin:0;width:auto;max-width:none;min-height:0;box-shadow:none;border:0;border-radius:0}.cover{border:2px double #0f172a;padding:60px 24px 28px}}
`;

function header(report: Report) {
  const p = report.snapshot.institution;
  const contact = [p.phone, p.email].filter(Boolean).join(" | ");
  const address = [p.address, p.village ? `Kel. ${p.village}` : "", p.district ? `Kec. ${p.district}` : "", p.city, p.province].filter(Boolean).join(", ");
  return `<header class="header">${p.logo ? `<img src="${e(p.logo)}" alt="Logo PKBM">` : ""}<h2>${e(p.name)}</h2><p class="kop-address">${e(address || p.address || "")}</p><p class="kop-contact">NPSN ${e(p.npsn || "-")}${contact ? ` | ${e(contact)}` : ""}</p></header>`;
}

function identities(r: Report) {
  const s = r.snapshot;
  const tahun = r.semester.replace(/\s+(Ganjil|Genap)$/i, "").trim();
  const sem = /Genap/i.test(r.semester) ? "Genap" : /Ganjil/i.test(r.semester) ? "Ganjil" : r.semester;
  return `<div class="identity">${[
    ["Nama Satuan Pendidikan", s.institution.name], ["Kelas", `${s.classroom.level || s.classroom.name}`],
    ["Nama Peserta Didik", s.student.name], ["Fase", s.classroom.phase || "�"],
    ["NISN / NIS", `${s.student.nisn || "�"} / ${s.student.nis || "�"}`], ["Semester", sem],
    ["Program", `Paket ${s.classroom.program}`], ["Tahun Pelajaran", tahun || r.semester],
    ["Kurikulum", s.institution.curriculum], ["Rombel", s.classroom.name]
  ].map(([k, v]) => `<div><span>${e(k)}</span><b>:</b> <div>${e(String(v || "�"))}</div></div>`).join("")}</div>`;
}

function formatReportDate(reportDate: string) {
  const raw = String(reportDate || "").trim();
  if (!raw) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return new Date(`${raw}T12:00:00Z`).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  }
  const parsed = Date.parse(raw);
  if (Number.isFinite(parsed)) {
    return new Date(parsed).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" });
  }
  return raw;
}

function showNip(opts?: PrintOptions) {
  return opts?.nipMode === "show";
}

function resolveWaliName(r: Report, opts?: PrintOptions) {
  const snapshot = (r.snapshot.waliName || "").trim();
  if (r.status === "PUBLISHED" && snapshot) return snapshot;
  const live = r.snapshot.classroom.waliId ? opts?.waliNames?.[r.snapshot.classroom.waliId] : "";
  return (live || snapshot).trim();
}

function headSignatureBlock(r: Report, includeDate = false, opts?: PrintOptions) {
  const p = r.snapshot.institution;
  const title = (p.headTitle || "").trim() || "Kepala PKBM";
  const dateLine = includeDate ? `${e(p.city)}, ${e(formatReportDate(p.reportDate))}<br>` : `Mengetahui,<br>`;
  const allowImg = opts?.sigMode ? opts.sigMode === "image" : Boolean(p.headSignature);
  const sigImg = allowImg && p.headSignature ? `<img class="sig-img" src="${e(p.headSignature)}" alt="Tanda tangan ${e(title)}">` : "";
  const nameClass = sigImg ? "sig-name-img" : "sig-name";
  const nipLine = showNip(opts) && p.headNip ? `<span class="sig-nip">NIP ${e(p.headNip)}</span>` : "";
  return `${dateLine}${e(title)}${sigImg}<span class="${nameClass}">${e(p.head)}</span>${nipLine}`;
}

function usesKmFormat(r: Report, opts?: PrintOptions) {
  return opts?.kmFormat || r.snapshot.templateVersion === KM_REPORT_TEMPLATE;
}

function watermarkLogo(r: Report) {
  const logo = r.snapshot.supplementSchool?.logo || r.snapshot.institution.logo;
  return logo && rasterDataUri.safeParse(logo).success ? logo : "";
}

function watermarkPage(logo: string) {
  return `wm-${createHash("sha256").update(logo).digest("hex")}`;
}

function watermark(r: Report, opts?: PrintOptions) {
  const logo = opts?.watermarkLogo === false ? "" : watermarkLogo(r);
  return logo ? `<div class="print-watermark" data-page="${watermarkPage(logo)}" aria-hidden="true"></div>` : "";
}

function watermarkStyles(reports: Report[]) {
  const logos = new Set(reports.map(watermarkLogo).filter(Boolean));
  if (!logos.size) return "";
  const rules = Array.from(logos, logo => {
    const page = watermarkPage(logo);
    const layer = `.print-watermark[data-page="${page}"]`;
    // A square, transparent tile preserves the original raster's aspect ratio.
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 100 100"><image x="25" y="25" width="50" height="50" opacity=".07" xlink:href="${logo}"/></svg>`;
    const image = `url("data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}")`;
    return `@media screen{${layer}{background-image:${image}}}
      @media print{.sheet:has(>${layer}){page:${page}}}
      @page ${page}{background-image:${image}}`;
  });
  return `<style>${rules.join("\n")}</style>`;
}

function signatures(r: Report, opts?: PrintOptions) {
  const s = r.snapshot;
  const date = formatReportDate(s.institution.reportDate);
  const layout = opts?.ksPos === "sejajar"
    ? "sejajar-3-kolom"
    : opts?.ksPos === "bawah-tengah"
      ? "resmi-2-baris"
      : usesKmFormat(r, opts) ? "resmi-2-baris" : (s.institution.signatureLayout || "resmi-2-baris");
  const parentBlock = `Mengetahui,<br>Orang Tua / Wali<span class="sig-name">${e(s.student.guardian || "(................................)")}</span>`;
  const showWali = opts?.waliNameMode !== "blank";
  const waliDisplay = showWali ? (resolveWaliName(r, opts) || "(................................)") : "(................................)";
  const waliNipLine = showNip(opts) && showWali && s.waliNip ? `<span class="sig-nip">NIP ${e(s.waliNip)}</span>` : "";
  const waliBlock = `${e(s.institution.city)}, ${e(date)}<br>Wali Kelas<span class="sig-name">${e(waliDisplay)}</span>${waliNipLine}`;
  if (layout === "sejajar-3-kolom") {
    if (usesKmFormat(r, opts)) return `<div class="signatures"><div>${parentBlock}</div><div>${headSignatureBlock(r, false, opts)}</div><div>${waliBlock}</div></div>`;
    return `<div class="signatures"><div>${parentBlock}</div><div>${waliBlock}</div><div>${headSignatureBlock(r, false, opts)}</div></div>`;
  }
  return `<div class="signatures-official"><div class="sig-row"><div>${parentBlock}</div><div>${waliBlock}</div></div><div class="sig-center">${headSignatureBlock(r, false, opts)}</div></div>`;
}

function printVersion() {
  return `<div class="print-version">e-Rapor PKBM v${e(APP_VERSION)}</div>`;
}

function docId(_r: Report, pageNumber?: number) {
  const pageLabel = pageNumber ? `Hal. ${pageNumber}` : "";
  return `<div class="doc-id"><span class="doc-ver">e-Rapor PKBM v${e(APP_VERSION)}</span>${pageLabel ? `<span class="doc-page">${e(pageLabel)}</span>` : ""}</div>`;
}

const supplementParts = ["front", "institution", "student", "out", "in"] as const;

export function coverHtml(r: Report, opts?: PrintOptions) {
  const s = r.snapshot;
  const school = s.supplementSchool ?? s.institution;
  if (usesKmFormat(r, opts)) {
    const logo = school.logo || s.institution.logo || "";
    return `<section class="sheet supplement front">${watermark(r, opts)}<div class="front-main"><header>${logo ? `<img src="${e(logo)}" alt="Logo PKBM">` : ""}
      <h1>LAPORAN HASIL BELAJAR<br>PESERTA DIDIK</h1>
      <p class="front-program">PROGRAM PAKET ${e(s.classroom.program)}</p></header>
      <div class="front-identity"><p>Nama Peserta Didik</p><strong>${e(s.student.name)}</strong><p>NISN / NIS</p><strong>${e(s.student.nisn || "-")} / ${e(s.student.nis || "-")}</strong></div></div>
      <footer class="front-footer">${e(school.name || s.institution.name)}</footer></section>`;
  }
  const logo = school.logo || s.institution.logo || "";
  return `<section class="sheet supplement front">${watermark(r, opts)}<div class="front-main">
    <header>${logo ? `<img src="${e(logo)}" alt="Logo PKBM">` : ""}
    <h1>LAPORAN HASIL BELAJAR<br>PESERTA DIDIK</h1>
    <p class="front-program">PROGRAM PAKET ${e(s.classroom.program)}</p></header>
    <div class="front-identity"><p>Nama Peserta Didik</p><strong>${e(s.student.name)}</strong>
    <p>NISN / NIS</p><strong>${e(s.student.nisn || "-")} / ${e(s.student.nis || "-")}</strong></div></div>
    <footer class="front-footer">${e(school.name || s.institution.name)}</footer></section>`;
}

function identityRows(rows: [string, string, string?][]) {
  return `<table class="bio"><tbody>${rows.map(([number, label, value]) =>
    `<tr><td>${e(number)}</td><td>${e(label)}</td><td>:</td><td>${e(value || "")}</td></tr>`
  ).join("")}</tbody></table>`;
}

export function identityHtml(r: Report, opts?: PrintOptions) {
  const s = r.snapshot.student;
  const p = r.snapshot.supplementSchool ?? r.snapshot.institution;
  const admitted = s.acceptedDate ? formatReportDate(s.acceptedDate) : "";
  const km = usesKmFormat(r, opts);
  const dateLine = `${e(p.city || "........................")}, ${km && admitted ? e(admitted) : "...................................."}`;
  return `<section class="sheet supplement">${watermark(r, opts)}<h1>${km ? "Keterangan Diri tentang Peserta Didik" : "Identitas Peserta Didik"}</h1>${identityRows(km ? [
    ["1.", "Nama Peserta Didik", s.name], ["2.", "NISN/NIS", `${s.nisn} / ${s.nis}`],
    ["3.", "Tempat, Tanggal Lahir", [s.birthPlace, s.birthDate && formatReportDate(s.birthDate)].filter(Boolean).join(", ")],
    ["4.", "Jenis Kelamin", s.gender === "L" ? "Laki-laki" : "Perempuan"], ["5.", "Agama", s.religion],
    ["6.", "Anak ke", s.childOrder], ["7.", "Telepon", s.phone], ["8.", "Alamat Peserta Didik", s.address],
    ["9.", "Nomor Gawai"], ["10.", "Diterima di sekolah ini"], ["", "Di kelas", s.acceptedClass], ["", "Pada tanggal", admitted], ["", "Sebagai"],
    ["11.", "Nama Orang Tua"], ["", "a. Ayah", s.fatherName], ["", "b. Ibu", s.motherName],
    ["12.", "Pekerjaan Orang Tua"], ["", "a. Ayah", s.fatherJob], ["", "b. Ibu", s.motherJob],
    ["13.", "Nama Wali Peserta Didik", s.guardian], ["14.", "Pekerjaan Wali Peserta Didik", s.guardianJob]
  ] : [
    ["1.", "Nama Lengkap Peserta Didik", s.name], ["2.", "Nomor Induk/NISN", [s.nis, s.nisn].filter(Boolean).join(" / ")],
    ["3.", "Tempat, Tanggal Lahir", [s.birthPlace, s.birthDate && formatReportDate(s.birthDate)].filter(Boolean).join(", ")],
    ["4.", "Jenis Kelamin", s.gender === "L" ? "Laki-laki" : "Perempuan"], ["5.", "Agama", s.religion],
    ["6.", "Status dalam Keluarga", s.familyStatus], ["7.", "Anak ke", s.childOrder],
    ["8.", "Alamat Peserta Didik", s.address], ["9.", "Nomor Telepon Rumah", s.phone],
    ["10.", "Sekolah Asal", s.originSchool], ["11.", "Diterima di PKBM ini"], ["", "Di kelas", s.acceptedClass],
    ["", "Pada tanggal", admitted], ["12.", "Nama Orang Tua"], ["", "a. Ayah", s.fatherName], ["", "b. Ibu", s.motherName],
    ["13.", "Alamat Orang Tua", s.parentAddress], ["", "Nomor Telepon Rumah", s.parentPhone],
    ["14.", "Pekerjaan Orang Tua"], ["", "a. Ayah", s.fatherJob], ["", "b. Ibu", s.motherJob],
    ["15.", "Nama Wali Peserta Didik", s.guardian], ["16.", "Alamat Wali Peserta Didik", s.guardianAddress],
    ["", "Nomor Telepon Rumah", s.guardianPhone], ["17.", "Pekerjaan Wali Peserta Didik", s.guardianJob]
  ])}<div class="bio-sign"><div class="photo-space">${s.photo ? `<img class="student-photo" src="${e(s.photo)}" alt="Pas Foto ${e(s.name)}">` : `Pas Foto<br>3 x 4 cm`}</div><div class="bio-signature">${dateLine}<br>${e(p.headTitle || "Kepala PKBM")},${opts?.sigMode === "image" && p.headSignature ? `<img class="sig-img" src="${e(p.headSignature)}" alt="Tanda tangan">` : ""}<strong class="${opts?.sigMode === "image" && p.headSignature ? "sig-name-img" : "sig-name"}">${e(p.head || "................................")}</strong>${showNip(opts) ? `<span class="sig-nip">NIP. ${e(p.headNip || "................................")}</span>` : ""}</div></div></section>`;
}

function supplementHtml(r: Report, opts?: PrintOptions, allPages = false) {
  const p = r.snapshot.supplementSchool ?? r.snapshot.institution;
  const part = allPages ? "all" : opts?.supplementPart || "all";
  const transfer = (incoming: boolean) => {
    const cityDate = `${e(p.city || "........................")}, ................................`;
    const headTitle = e(p.headTitle || "Kepala PKBM");
    const nipTag = showNip(opts) ? `<span class="move-nip">NIP. ................................</span>` : "";
    const outBlock = (n: number) => `<table class="move outgoing"><colgroup><col style="width:6%"><col style="width:38%"><col style="width:28%"><col style="width:28%"></colgroup>
      <thead><tr><th colspan="4">KELUAR</th></tr></thead><tbody>
      <tr><td>1</td><td>Nama Peserta Didik</td><td colspan="2">${e(r.snapshot.student.name)}</td></tr>
      <tr><td>2</td><td>Nomor Induk</td><td colspan="2">${e(r.snapshot.student.nis || "")}</td></tr>
      <tr><td>3</td><td>Kelas yang ditinggalkan</td><td colspan="2"></td></tr>
      <tr><td>4</td><td>Sebab-sebab keluar atau atas permintaan (tertulis)</td><td colspan="2"></td></tr>
      <tr><td></td><td style="padding-top:2mm">Tanggal keluar</td><td colspan="2" style="padding-top:2mm"></td></tr>
      <tr>
        <td colspan="2" class="move-sign-cell">
          Mengetahui,<br>${headTitle}
          <span class="move-sign-name">........................................</span>
          ${nipTag}
        </td>
        <td colspan="2" class="move-sign-cell">
          ${cityDate}<br>Orang Tua/Wali,
          <span class="move-sign-name">........................................</span>
        </td>
      </tr>
      </tbody></table>`;
    const inBlock = (n: number) => `<table class="move incoming"><colgroup><col style="width:6%"><col style="width:38%"><col style="width:56%"></colgroup>
      <thead><tr><th colspan="3">MASUK</th></tr></thead><tbody>
      <tr><td>1</td><td>Nama Peserta Didik</td><td></td></tr>
      <tr><td>2</td><td>Nomor Induk</td><td></td></tr>
      <tr><td>3</td><td>Nama Sekolah</td><td></td></tr>
      <tr><td>4</td><td>Masuk di sekolah ini:</td><td></td></tr>
      <tr><td></td><td class="indent">a. Tanggal</td><td></td></tr>
      <tr><td></td><td class="indent">b. Di Kelas</td><td></td></tr>
      <tr><td>5</td><td>Tahun Pelajaran</td><td></td></tr>
      <tr>
        <td colspan="2" class="move-sign-cell"></td>
        <td class="move-sign-cell">
          ${cityDate}<br>${headTitle}
          <span class="move-sign-name">........................................</span>
          ${nipTag}
        </td>
      </tr>
      </tbody></table>`;
    const blocks = [1, 2, 3].map(n => incoming ? inBlock(n) : outBlock(n)).join("");
    return `<section class="sheet supplement transfer-sheet">${watermark(r, opts)}<h1>KETERANGAN PINDAH SEKOLAH</h1><p class="transfer-name">Nama Peserta Didik : <strong>${e(r.snapshot.student.name)}</strong></p>${blocks}</section>`;
  };
  const pages = {
    front: () => coverHtml(r, opts),
    institution: () => usesKmFormat(r, opts) ? `<section class="sheet supplement">${watermark(r, opts)}<h1>Identitas Sekolah</h1>${identityRows([
      ["", "Nama Satuan Pendidikan", p.name], ["", "NPSN", p.npsn], ["", "Alamat", p.address], ["", "Kode Pos", p.postalCode],
      ["", "Website", p.website], ["", "Email", p.email], ["", "Telepon", p.phone]
    ])}</section>` : `<section class="sheet supplement">${watermark(r, opts)}<h1>Pendidikan Kesetaraan<br>( Paket ${e(r.snapshot.classroom.program)} )</h1>${identityRows([
      ["", "Nama PKBM", p.name], ["", "NPSN", p.npsn], ["", "NIS/NSS/NDS", p.nss], ["", "Alamat PKBM", p.address],
      ["", "Kelurahan / Desa", p.village], ["", "Kecamatan", p.district], ["", "Kota/Kabupaten", p.city],
      ["", "Provinsi", p.province], ["", "Website", p.website], ["", "E-mail", p.email]
    ])}</section>`,
    student: () => identityHtml(r, opts),
    out: () => transfer(false),
    in: () => transfer(true)
  };
  const parts = allPages && usesKmFormat(r, opts) ? supplementParts.slice(0, 3) : supplementParts;
  const selected = parts.filter(key => part === "all" || key === part);
  const html = selected.map((key, idx) => {
    const pageNum = (opts?.pageStart || 1) + idx;
    const footer = key === "front"
      ? ""
      : `<div class="doc-footer doc-footer-minimal">${docId(r, pageNum)}</div>`;
    return footer ? pages[key]().replace("</section>", `${footer}</section>`) : pages[key]();
  }).join("");
  return r.status === "PUBLISHED" ? html : html.replaceAll('class="sheet supplement', 'data-draft="DRAF � BELUM DITERBITKAN" class="sheet supplement');
}

const sentences = new Intl.Segmenter("id", { granularity: "sentence" });

// Bandingkan di dalam satu sel saja; pertahankan redaksi pertama dan capaian yang berbeda.
function attainmentHtml(...parts: string[]) {
  const seen = new Set<string>();
  const paragraphs: string[] = [];
  for (const part of parts) {
    for (const line of part.split(/\r?\n/)) {
      const retained: string[] = [];
      for (const { segment } of sentences.segment(line)) {
        const text = segment.trim();
        const key = text.normalize("NFC").toLocaleLowerCase("id").replace(/\s+/g, " ").replace(/[.!?]+$/, "");
        if (!text || seen.has(key)) continue;
        seen.add(key);
        retained.push(text);
      }
      if (retained.length) paragraphs.push(`<p>${e(retained.join(" "))}</p>`);
    }
  }
  return paragraphs.join("");
}

// Capaian kompetensi selalu dicetak persis seperti yang ditulis tutor: tanpa
// penggabungan narasi wali, tanpa penghapusan kalimat berulang, tanpa penyuntingan.
function gradeDescriptionHtml(description: string) {
  return e(description);
}

function kmReportHtml(r: Report, opts: PrintOptions | undefined, pageIndex: number) {
  const { institution, student, classroom, homeroom, grades } = r.snapshot;
  const semester = /Ganjil$/i.test(r.semester) ? "1" : /Genap$/i.test(r.semester) ? "2" : r.semester;
  const levels = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
  const kelasFase = [levels[Number(classroom.level) - 1] || classroom.level || classroom.name, classroom.phase].filter(Boolean).join(" / ");
  const identity = [
    ["Nama Peserta Didik", student.name, false],
    ["Kelas/Fase", kelasFase, false],
    ["Nomor Induk/NISN", `${student.nis || ""} / ${student.nisn || ""}`, false],
    ["Semester", semester, false],
    ["Nama Satuan Pendidikan", institution.name, false],
    ["Tahun Pelajaran", r.semester.replace(/\s+(Ganjil|Genap)$/i, ""), false],
    ["Alamat", institution.address, true],
  ].map(([key, value, wide]) => `<div${wide ? ' style="grid-column:1/-1"' : ""}><span>${e(String(key))}</span><b>:</b> <span class="identity-value">${e(String(value || ""))}</span></div>`).join("");
  const groups: [string, (Subject["group"] | "Muatan Lokal")[]][] = [
    ["Kelompok Mata Pelajaran Umum", ["Umum"]],
    ["Kelompok Mata Pelajaran Pilihan", ["Pilihan"]],
    ["Ko Kurikuler Muatan Pemberdayaan dan Keterampilan", ["Pemberdayaan", "Keterampilan", "Muatan Lokal"]]
  ];
  // Urutan acuan hanya untuk mapel umum yang belum diurutkan oleh satuan pendidikan.
  const core = [/agama|kepercayaan/i, /pancasila/i, /bahasa indonesia/i, /matematika/i];
  const sport = /jasmani|pjok/i, arts = /seni/i, english = /bahasa inggris/i;
  const science = /pengetahuan alam|\bipa\b|\bipas\b/i, social = /pengetahuan sosial|\bips\b/i;
  const subjectOrder = classroom.program === "A" ? [...core, sport, arts, science, english]
    : classroom.program === "B" ? [...core, science, social, english, sport, arts]
    : classroom.phase === "F" ? [...core, english, /sejarah/i, sport, arts]
    : [...core, english, science, social, sport, arts];
  function generalRank(subject: Subject) {
    if (subject.order != null) return subject.order;
    const index = subjectOrder.findIndex(pattern => pattern.test(subject.name));
    return index < 0 ? 999 : index + 1;
  }
  let number = 0;
  // Kokurikuler hanya ditampilkan bila fitur aktif; data lama yang tersisa tidak dicetak.
  const cocurricularActive = institution.enableCocurricularPrograms === true;
  const narrative = cocurricularActive ? homeroom.cocurricular.trim() : "";
  const theme = /kegiatan kokurikuler\s+["�](Keterampilan|Pemberdayaan)["�]/i.exec(narrative)?.[1];
  const target = theme ? (/^keterampilan$/i.test(theme) ? "Keterampilan" : "Pemberdayaan") : undefined;
  // Rubrik wali berlaku untuk satu kegiatan, bukan untuk setiap mapel.
  const dimensionsByLevel = new Map<string, string[]>();
  for (const [dimension, level] of Object.entries(cocurricularActive ? (homeroom.rubric || {}) : {})) {
    if (!level || narrative.toLocaleLowerCase("id").includes(dimension.toLocaleLowerCase("id"))) continue;
    dimensionsByLevel.set(level, [...(dimensionsByLevel.get(level) || []), dimension]);
  }
  const dimensionList = new Intl.ListFormat("id", { type: "conjunction" });
  const dimensions = [...dimensionsByLevel].map(([level, names]) => {
    const list = dimensionList.format(names);
    if (level === "Mandiri") return `Peserta didik menunjukkan dimensi ${list} secara mandiri.`;
    if (level === "Dengan bimbingan") return `Pada dimensi ${list}, peserta didik masih memerlukan bimbingan.`;
    if (level === "Konsisten") return `Peserta didik menunjukkan dimensi ${list} secara konsisten.`;
    return `${list}: ${level}.`;
  }).join(" ");
  const rows = groups.map(([title, categories]) => {
    const items = categories.flatMap(group => sortGrades(grades.filter(g => {
      const category = /^(?:muatan lokal|mulok)\b/i.test(subjectLabel(g.subject)) ? "Muatan Lokal" : g.subject.group;
      return category === group;
    })));
    if (categories.includes("Umum")) items.sort((a, b) => generalRank(a.subject) - generalRank(b.subject));
    const isCocurricular = categories.includes("Keterampilan");
    let body = items.map(g =>
      `<tr><td class="center">${++number}</td><td>${e(subjectLabel(g.subject))}</td><td class="center">${e(scoreDisplay(g.score))}</td><td class="description">${gradeDescriptionHtml(g.description)}</td></tr>`
    ).join("");
    // Catatan kokurikuler wali dicetak sebagai baris tersendiri, hanya bila fitur kokurikuler aktif.
    if (isCocurricular && cocurricularActive && (narrative || dimensions)) {
      body += `<tr><td class="center">${++number}</td><td>${e(target ? `Kokurikuler ${target}` : "Kokurikuler")}</td><td class="center">�</td><td class="description">${attainmentHtml(narrative, dimensions)}</td></tr>`;
    }
    return body ? `<tr class="group"><td colspan="4">${title}</td></tr>${body}` : "";
  }).join("");
  // Catatan lama berupa teks bebas. Pertahankan seluruh isinya bila tidak memakai format pilihan cepat.
  const activities = activityRows(homeroom);
  const activityTableRows = Array.from({ length: Math.max(2, activities.length) }, (_, i) => {
    const row = activities[i];
    return `<tr><td>${i + 1}</td><td>${e(row?.name || "")}</td><td>${e(row?.rating || "")}</td><td>${e(row?.description || "")}</td></tr>`;
  }).join("");
  const note = (label: string, value: string | undefined) => value ? `<h2>${label}</h2><p class="description">${e(value)}</p>` : "";
  return `<section class="sheet report-sheet">${watermark(r, opts)}${r.status !== "PUBLISHED" ? '<div class="draft">DRAF - BELUM DITERBITKAN</div>' : ""}
    <div class="identity">${identity}</div><h2>A. Lembar Isi Mata Pelajaran</h2>
    <table class="report-table" style="table-layout:fixed;width:100%">
      <colgroup><col style="width:6%"><col style="width:29%"><col style="width:10%"><col style="width:55%"></colgroup>
      <thead><tr><th class="center">No</th><th>Mata Pelajaran</th><th class="center">Nilai<br>Akhir</th><th>Capaian Kompetensi</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <table class="report-table" style="margin-top:10px;table-layout:fixed;width:100%">
      <colgroup><col style="width:6%"><col style="width:32%"><col style="width:15%"><col style="width:47%"></colgroup>
      <thead><tr><th class="center">No</th><th>Kegiatan Ekstrakurikuler</th><th class="center">Predikat</th><th>Keterangan</th></tr></thead>
      <tbody>${activityTableRows}</tbody>
    </table>
    ${note("Prestasi", homeroom.achievement)}
    <table style="margin-top:10px">
      <colgroup><col style="width:25%"><col style="width:15%"><col></colgroup>
      <thead><tr><th scope="col">Ketidakhadiran</th><th scope="col" class="center">Jumlah (hari)</th><th scope="col">Catatan Wali Kelas</th></tr></thead>
      <tbody>
        <tr><td>Izin</td><td class="center">${e(homeroom.permitted)}</td><td rowspan="3" class="description">${e(homeroom.note)}</td></tr>
        <tr><td>Sakit</td><td class="center">${e(homeroom.sick)}</td></tr>
        <tr><td>Alpa</td><td class="center">${e(homeroom.absent)}</td></tr>
      </tbody>
    </table>
    ${note("Keputusan", homeroom.decision)}
    <table style="margin-top:10px"><thead><tr><th>Tanggapan Orang Tua/Wali Murid</th></tr></thead><tbody><tr><td style="height:12mm"></td></tr></tbody></table>
    ${signatures(r, opts)}<div class="doc-footer">${docId(r, (opts?.pageStart || 1) + pageIndex)}${verificationQr(r, opts)}</div></section>`;
}

export function reportHtml(r: Report, opts?: PrintOptions, pageIndex = 0) {
  if (usesKmFormat(r, opts)) return kmReportHtml(r, opts, pageIndex);
  const s = r.snapshot;
  const showSkk = s.institution.showSkkOnReport !== false;
  const colSpan = showSkk ? 5 : 4;
  let rows = "";
  let totalSkk = 0;
  const numericScores: number[] = [];
  // Semua kelompok yang benar-benar dimiliki data ikut tercetak, termasuk Muatan
  // Lokal, agar capaian kompetensi yang dikirim tutor tidak hilang dari lembar cetak.
  const categoryOf = (subject: Subject) => /^(?:muatan lokal|mulok)\b/i.test(subjectLabel(subject)) ? "Muatan Lokal" : subject.group;
  const preferredGroups = ["Umum", "Pilihan", "Pemberdayaan", "Keterampilan", "Muatan Lokal"];
  const extraGroups = [...new Set(s.grades.map(g => categoryOf(g.subject)))].filter(g => !preferredGroups.includes(g));
  for (const group of [...preferredGroups, ...extraGroups]) {
    const grades = sortGrades(s.grades.filter(g => categoryOf(g.subject) === group));
    if (!grades.length) continue;
    rows += `<tr class="group"><td colspan="${colSpan}">${e(group === "Pilihan" ? "Mata Pelajaran Pilihan" : group)}</td></tr>`;
    rows += grades.map((g, i) => {
      totalSkk += Number(g.subject.skk) || 0;
      if (g.score !== null) numericScores.push(g.score);
      return `<tr><td class="center">${i + 1}</td><td>${e(subjectLabel(g.subject))}</td>${showSkk ? `<td class="center">${e(g.subject.skk)}</td>` : ""}<td class="center">${e(scoreDisplay(g.score))}</td><td class="description">${gradeDescriptionHtml(g.description)}</td></tr>`;
    }).join("");
  }
  const avg = numericScores.length ? (numericScores.reduce((a, b) => a + b, 0) / numericScores.length).toFixed(2) : "�";
  rows += `<tr class="group"><td colspan="2">Ringkasan capaian</td>${showSkk ? `<td class="center">${totalSkk}</td>` : ""}<td class="center">${e(avg)}</td><td>Rata-rata dari ${numericScores.length} mata pelajaran${showSkk ? ` � Total beban ${totalSkk} SKK` : ""}</td></tr>`;
  const pageNumber = opts?.pageStart ? opts.pageStart + pageIndex : undefined;

  const tahun = r.semester.replace(/\s+(Ganjil|Genap)$/i, "").trim();
  // Kokurikuler hanya ditampilkan bila fitur aktif. Data lama (terisi sebelum fitur
  // dinonaktifkan) tidak dicetak agar tidak muncul label/keterangan yang tidak dipakai.
  const cocurricularActive = s.institution.enableCocurricularPrograms === true;
  const cocurricularText = cocurricularActive ? (s.homeroom.cocurricular || "").trim() : "";
  const rubricEntries = cocurricularActive ? Object.entries(s.homeroom.rubric || {}).filter(([, v]) => String(v || "").trim()) : [];
  const showCocurricular = cocurricularActive && (cocurricularText.length > 0 || rubricEntries.length > 0);
  const cocurricularBlock = showCocurricular
    ? `<h2>B. Kokurikuler</h2><table><tbody><tr><td class="description">${e(cocurricularText)}</td></tr></tbody></table>
  ${rubricEntries.length ? `<table><thead><tr><th>Dimensi profil lulusan</th><th>Hasil pengamatan</th></tr></thead><tbody>${rubricEntries.map(([name, value]) => `<tr><td>${e(name)}</td><td>${e(value)}</td></tr>`).join("")}</tbody></table>` : ""}`
    : "";
  const section = (n: number, title: string) => `<h2>${String.fromCharCode(65 + n)}. ${title}</h2>`;
  let sec = 1; // A sudah dipakai
  const cocurricularSection = cocurricularBlock ? cocurricularBlock.replace("<h2>B. Kokurikuler</h2>", section(sec++, "Kokurikuler")) : "";
  const extraSection = `${section(sec++, "Ekstrakurikuler dan prestasi")}<table><tbody><tr><td style="width:28%">Ekstrakurikuler</td><td class="description">${e(s.homeroom.extracurricular || "-")}</td></tr><tr><td>Prestasi</td><td class="description">${e(s.homeroom.achievement || "-")}</td></tr></tbody></table>`;
  const attendanceSection = `${section(sec++, "Ketidakhadiran")}<table><thead><tr><th>Sakit</th><th>Izin</th><th>Tanpa keterangan</th></tr></thead><tbody><tr><td class="center">${s.homeroom.sick} hari</td><td class="center">${s.homeroom.permitted} hari</td><td class="center">${s.homeroom.absent} hari</td></tr></tbody></table>`;
  const noteSection = `${section(sec++, "Catatan wali kelas")}<table><tbody><tr><td class="description">${e(s.homeroom.note)}</td></tr></tbody></table>`;
  const decisionSection = s.homeroom.decision ? `${section(sec++, /genap/i.test(r.semester) ? "Keputusan Kenaikan/Kelulusan" : "Keputusan") }<table><tbody><tr><td>${e(s.homeroom.decision)}</td></tr></tbody></table>` : "";
  return `<section class="sheet report-sheet">${watermark(r, opts)}${r.status !== "PUBLISHED" ? '<div class="draft">DRAF - BELUM DITERBITKAN</div>' : ""}<h1 class="report-title">LAPORAN HASIL BELAJAR<br><span style="font-size:11px;font-weight:600;letter-spacing:.2px">TAHUN PELAJARAN ${e(tahun || r.semester)}</span></h1>${identities(r)}<h2>A. Capaian hasil belajar</h2><table><thead><tr><th style="width:5%" class="center">No.</th><th style="width:27%">Mata pelajaran</th>${showSkk ? '<th style="width:7%" class="center">SKK</th>' : ""}<th style="width:9%" class="center">Nilai</th><th>Capaian kompetensi</th></tr></thead><tbody>${rows}</tbody></table>
  ${cocurricularSection}
  ${extraSection}
  ${attendanceSection}
  ${noteSection}
  ${decisionSection}${signatures(r, opts)}<div class="doc-footer">${docId(r, pageNumber)}${verificationQr(r, opts)}</div></section>`;
}

export function receiptHtml(reports: Report[], opts?: PrintOptions) {
  const groups = new Map<string, Report[]>();
  for (const r of reports) {
    const s = r.snapshot;
    const key = JSON.stringify([r.semester, s.classroom.id, resolveWaliName(r, opts)]);
    const group = groups.get(key);
    if (group) group.push(r);
    else groups.set(key, [r]);
  }
  return [...groups.values()].map(group => {
    const first = group[0];
    const { classroom, institution } = first.snapshot;
    const waliName = resolveWaliName(first, opts);
    const rows = group.map(({ snapshot: { student } }, i) => `<tr>
      <td class="center">${i + 1}</td>
      <td class="center">${e(student.nisn || "�")}</td>
      <td>${e(student.name)}</td>
      <td class="center">${e(student.nis || "�")}</td>
      <td></td>
      <td></td>
      <td></td>
    </tr>`).join("");
    return `<section class="sheet">${watermark(first, opts)}${header(first)}
      <h1>Daftar Tanda Terima Rapor</h1>
      <div class="identity">
        <div><span>Rombel</span><b>:</b> ${e(classroom.name)}</div>
        <div><span>Paket / Fase</span><b>:</b> Paket ${e(classroom.program)} / ${e(classroom.phase || "�")}</div>
        <div><span>Semester</span><b>:</b> ${e(first.semester)}</div>
        <div><span>Jumlah peserta</span><b>:</b> ${group.length} orang</div>
      </div>
      <table class="receipt">
        <thead>
          <tr>
            <th style="width:5%">No</th>
            <th style="width:16%">NISN</th>
            <th>Nama Peserta Didik</th>
            <th style="width:10%">NIS</th>
            <th style="width:15%">Tanggal Terima</th>
            <th style="width:18%">Tanda Tangan</th>
            <th style="width:14%">Keterangan</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
      <div class="receipt-sign">
        <p>${e(institution.city || "........................")}, ....................................</p>
        <p>Wali Kelas,</p>
        <strong class="sig-name">${e(waliName || "................................")}</strong>
        ${showNip(opts) ? `<span class="sig-nip">NIP. ${e(first.snapshot.waliNip || "................................")}</span>` : ""}
      </div>
      ${printVersion()}
    </section>`;
  }).join("");
}

// Leger matriks resmi per rombongan belajar (1 baris = 1 warga belajar, kolom = seluruh mapel + jumlah, rerata, S/I/A).
export function legerHtml(reports: Report[], opts?: PrintOptions) {
  if (!reports.length) return "";
  const byClass = new Map<string, Report[]>();
  for (const r of reports) {
    const cid = r.snapshot.classroom.id;
    const list = byClass.get(cid) || [];
    list.push(r);
    byClass.set(cid, list);
  }
  const sheets: string[] = [];
  for (const [, classReports] of byClass.entries()) {
    const sortedReports = [...classReports].sort((a, b) => a.snapshot.student.name.localeCompare(b.snapshot.student.name, "id"));
    const first = sortedReports[0];
    const subjectMap = new Map<string, Subject>();
    for (const r of sortedReports) for (const g of r.snapshot.grades) if (!subjectMap.has(g.subject.id)) subjectMap.set(g.subject.id, g.subject);
    const subjects = [...subjectMap.values()].sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || subjectLabel(a).localeCompare(subjectLabel(b), "id"));

    const rowData = sortedReports.map((r, idx) => {
      const scoreMap = new Map(r.snapshot.grades.map(g => [g.subject.id, g.score]));
      const vals = subjects.map(s => scoreMap.get(s.id) ?? null);
      const nums = vals.filter((v): v is number => v !== null);
      const sum = nums.reduce((a, b) => a + b, 0);
      const avgNum = nums.length ? (sum / nums.length) : null;
      const avg = avgNum !== null ? avgNum.toFixed(2) : "—";
      return { r, idx, vals, nums, sum, avgNum, avg, rank: 0 as number };
    });
    const ranked = rowData.filter(x => x.avgNum !== null).sort((a, b) => (b.avgNum as number) - (a.avgNum as number));
    ranked.forEach((x, i) => {
      const prev = ranked[i - 1];
      x.rank = i === 0 ? 1 : (x.avgNum === prev.avgNum ? prev.rank : i + 1);
    });
    const bodyRows = rowData.map(({ r, idx, vals, nums, sum, avg, rank }) => {
      return `<tr><td class="center">${idx + 1}</td><td>${e(r.snapshot.student.nisn || "—")}</td><td>${e(r.snapshot.student.name)}</td>${vals.map(v => `<td class="center">${e(scoreDisplay(v))}</td>`).join("")}<td class="center"><b>${nums.length ? e(scoreDisplay(Math.round(sum * 100) / 100)) : "—"}</b></td><td class="center"><b>${e(avg)}</b></td><td class="center">${rank || "-"}</td><td class="center">${r.snapshot.homeroom.sick}</td><td class="center">${r.snapshot.homeroom.permitted}</td><td class="center">${r.snapshot.homeroom.absent}</td></tr>`;
    }).join("");

    const classAvgCells = subjects.map(s => {
      const nums = sortedReports.map(r => r.snapshot.grades.find(g => g.subject.id === s.id)?.score ?? null).filter((v): v is number => v !== null);
      return `<td class="center">${nums.length ? (nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(1) : "—"}</td>`;
    }).join("");

    const date = formatReportDate(first.snapshot.institution.reportDate);
    const showWali = opts?.waliNameMode !== "blank";
    const resolvedWali = resolveWaliName(first, opts);
    const waliDisplay = showWali ? (resolvedWali || "(................................)") : "(................................)";
    const waliNipLine = showNip(opts) && showWali && first.snapshot.waliNip ? `<span class="sig-nip">NIP ${e(first.snapshot.waliNip)}</span>` : "";
    const footerSigs = `<div class="signatures-official"><div class="sig-row"><div>${headSignatureBlock(first, false, opts)}</div><div>${e(first.snapshot.institution.city)}, ${e(date)}<br>Wali Kelas<span class="sig-name">${e(waliDisplay)}</span>${waliNipLine}</div></div></div>`;

    sheets.push(`<section class="sheet leger-sheet">${watermark(first, opts)}${header(first)}<h1 style="margin:2px 0 8px">LEGER NILAI</h1><div class="identity" style="margin:4px 0 10px"><div><span>Rombel</span><b>:</b> ${e(first.snapshot.classroom.name)}</div><div><span>Paket / Fase</span><b>:</b> Paket ${e(first.snapshot.classroom.program)} / ${e(first.snapshot.classroom.phase || "-")}</div><div><span>Semester</span><b>:</b> ${e(first.semester)}</div><div><span>Wali Kelas</span><b>:</b> ${e(resolvedWali || "-")}</div></div><table style="font-size:8.5px"><thead><tr><th class="center" style="width:4%">No</th><th style="width:11%">NISN</th><th style="width:18%">Nama Warga Belajar</th>${subjects.map(s => `<th class="center" title="${e(subjectLabel(s))}">${e(subjectShortLabel(s))}</th>`).join("")}<th class="center" style="width:5%">Jml</th><th class="center" style="width:5%">Rata</th><th class="center" style="width:4%">Rank</th><th class="center" style="width:3%">S</th><th class="center" style="width:3%">I</th><th class="center" style="width:3%">A</th></tr></thead><tbody>${bodyRows}<tr class="group"><td colspan="3">Rata-rata Kelas (${sortedReports.length} warga belajar)</td>${classAvgCells}<td colspan="6">Keterangan: S=Sakit, I=Izin, A=Alpha</td></tr></tbody></table>${footerSigs}${printVersion()}</section>`);
  }
  return sheets.join("");
}

export function paperCss(paperOrOpts?: string | PrintOptions | null) {
  const opts: PrintOptions = typeof paperOrOpts === "string" || !paperOrOpts
    ? { paper: paperOrOpts === "a4" || paperOrOpts === "letter" ? paperOrOpts : "f4" }
    : paperOrOpts;
  const paper = opts.paper ?? "f4";
  const landscape = !!opts.landscape;
  const portraitW = paper === "f4" ? 215 : paper === "letter" ? 215.9 : 210;
  const portraitH = paper === "f4" ? 330 : paper === "letter" ? 279.4 : 297;
  const width = landscape ? portraitH : portraitW;
  const height = landscape ? portraitW : portraitH;
  const size = paper === "f4"
    ? (landscape ? "330mm 215mm" : "215mm 330mm")
    : paper === "letter" ? (landscape ? "Letter landscape" : "Letter")
      : (landscape ? "A4 landscape" : "A4");
  const mt = opts.marginTop ?? 15;
  const mr = opts.marginRight ?? 15;
  const mb = opts.marginBottom ?? 10;
  const ml = opts.marginLeft ?? 15;
  return `@page{size:${size};margin:${mt}mm ${mr}mm ${mb}mm ${ml}mm}
  ${opts.footer === false ? "" : `@page{
    @bottom-left{content:"e-Rapor PKBM v${APP_VERSION}";font:8px Arial,sans-serif;color:#64748b}
  }`}
  @page{background-repeat:no-repeat;background-size:${Math.min(width,height)}mm ${Math.min(width,height)}mm;background-position:${-ml}mm ${(height - Math.min(width,height)) / 2 - mt}mm}
  .leger-sheet{page:leger}
  @page leger{size:${paper === "f4" ? "330mm 215mm" : paper === "letter" ? "Letter landscape" : "A4 landscape"};margin:${mt}mm ${mr}mm ${mb}mm ${ml}mm}
  .supplement{font:10.5pt/1.55 Arial,sans-serif;color:#0f172a;overflow-wrap:anywhere}
  .supplement[data-draft]::before{content:attr(data-draft);display:block;text-align:right;font-size:8pt;color:#92400e;margin-bottom:2mm}
  .supplement h1{font-size:14pt;margin:0 0 8mm;letter-spacing:.4px;text-align:center;line-height:1.4}
  .front{box-sizing:border-box;text-align:center;display:flex;flex-direction:column;justify-content:flex-start;min-height:${height - mt - mb}mm;padding:10mm 6mm 0}
  .front-main{flex:1 0 auto;display:flex;flex-direction:column;justify-content:flex-start}
  .front-main img{height:42mm;max-width:55%;object-fit:contain;margin:2mm auto 10mm;display:block}
  .front strong{display:block;border:1.25px solid #0f172a;border-radius:2px;margin:2.5mm auto 7mm;padding:3mm 6mm;max-width:78%;font-size:12pt;letter-spacing:.2px}
  .front p{font-weight:700;letter-spacing:.3px;margin:2mm 0;font-size:10.5pt}
  .front-program{font-size:13pt;font-weight:700;margin:3mm 0 14mm;letter-spacing:.8px}
  .front-identity{margin-top:10mm}
  .front-footer{margin-top:auto;padding-top:12mm;font-weight:600;letter-spacing:.2px;line-height:1.9;font-size:10.5pt}
  .front .print-version{margin-top:6mm;padding-top:0;border-top:0;text-align:center;font-size:8px;color:#64748b}
  .bio,.bio td{border:0;font-size:10pt;padding:1.8mm 1.2mm;line-height:1.45;vertical-align:top}
  .bio td:first-child{width:6%}.bio td:nth-child(2){width:42%}.bio td:nth-child(3){width:3%}
  .bio-sign{display:flex;justify-content:flex-end;align-items:flex-start;gap:12mm;margin:10mm 8mm 0 0;break-inside:avoid}
  .photo-space{width:30mm;height:40mm;flex:0 0 30mm;border:1px solid #475569;display:flex;align-items:center;justify-content:center;text-align:center;color:#64748b;font-size:9.5pt;overflow:hidden}
  .student-photo{width:100%;height:100%;object-fit:cover;display:block}
  .bio-signature{min-width:68mm;line-height:1.8}
  .bio-signature .sig-name,.bio-signature .sig-name-img{margin-top:18mm}
  .transfer-sheet h1{margin-bottom:4mm;font-size:13pt;letter-spacing:.6px}
  .transfer-name{margin:0 0 5mm;font-size:10.5pt;line-height:1.6}
  .move{margin-top:0;margin-bottom:4mm;width:100%;table-layout:fixed;border-collapse:collapse}
  .move th{text-align:center;background:#f8fafc;padding:1.8mm 2mm;font-weight:700}
  .move td,.move th{font-size:9pt;padding:.6mm 2mm;vertical-align:top;line-height:1.2;border:1px solid #334155}
  .move td{height:auto}
  .move .indent{padding-left:8mm}
  .move td.move-sign-cell{height:22mm;vertical-align:top;padding-top:1mm}
  .move-nip{display:block;margin-top:1mm}
  .move-sign-name{display:block;margin-top:7mm}
  .write-line{display:block;border-bottom:1px dotted #555;margin-top:8mm;min-width:42mm}
  .move-note{font-size:9pt;color:#334155;margin:0 0 3mm;line-height:1.5}
  .report-sheet{display:flex;flex-direction:column}
  .report-sheet>.doc-footer{margin-top:auto}
  .report-sheet>.signatures,.report-sheet>.signatures-official{margin-bottom:4mm}
  @media print {
    .sheet .print-version,.sheet .doc-id{display:none}
    .sheet .doc-footer,.sheet .doc-id-standalone{border-top:0}
    .sheet .doc-footer{justify-content:flex-end}
    .sheet .doc-footer:not(:has(.doc-qr)):not(:has(.doc-page)){display:none}
    html:has(.print-watermark),body:has(.print-watermark),
    .paper-preview:has(.print-watermark),.sheet:has(>.print-watermark){background:transparent!important}
    .print-watermark{display:none}
    .sheet{break-inside:auto;page-break-inside:auto;min-height:auto}
    .sheet.report-sheet{min-height:auto}
  }
  @media screen {
    .print-source{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
    .pdf-preview{overflow:auto}
    .pdf-paper{margin:0 auto 24px;zoom:var(--preview-zoom,1)}
    .pdf-paper figcaption{padding:6px 0;color:#334155;font-size:12px}
    .pdf-paper canvas{display:block;background:#fff;box-shadow:0 2px 12px #0f172a33}
    .pdf-preview-state{min-height:240px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;color:#475569;font-size:14px;text-align:center;padding:32px 16px}
    .pdf-preview-state p{margin:0}
    .pdf-preview-state-error{color:#b91c1c}
    .pdf-preview-spinner{width:28px;height:28px;border:3px solid #cbd5e1;border-top-color:#2563eb;border-radius:50%;animation:pdfspin .8s linear infinite}
    @keyframes pdfspin{to{transform:rotate(360deg)}}
    .print-watermark{background-position:center top;background-repeat:repeat-y;background-size:100% var(--watermark-height,${height}mm);filter:grayscale(1)}
    .leger-sheet{--watermark-height:${width}mm}
    .sheet.report-sheet{box-sizing:border-box;padding:${mt}mm ${mr}mm ${mb}mm ${ml}mm}
    .sheet{width:${width}mm;min-height:${height}mm}
    .sheet.leger-sheet{width:${height}mm;min-height:${width}mm}
    .sheet.supplement{box-sizing:border-box;width:${width}mm;
      min-height:${height}mm;max-width:none;margin:16px auto;padding:${mt}mm ${mr}mm ${mb}mm ${ml}mm;
      border-radius:0;background:white;color:black}
    .paper-preview{overflow-x:auto;background:#eef2f7}
  }`;
}

export function transcriptHtml(reports: Report[], opts?: PrintOptions) {
  if (!reports.length) return "";
  const ordered = [...reports].sort((a, b) => a.semester.localeCompare(b.semester));
  const latest = ordered[ordered.length - 1];
  const s = latest.snapshot;
  const totalSkk = ordered.reduce((sum, r) => sum + r.snapshot.grades.reduce((gSum, g) => gSum + (Number(g.subject.skk) || 0), 0), 0);
  const allScores = ordered.flatMap(r => r.snapshot.grades.map(g => g.score).filter((v): v is number => v !== null));
  const cumulativeAvg = allScores.length ? (allScores.reduce((a, b) => a + b, 0) / allScores.length).toFixed(2) : "�";
  const sections = ordered.map(r => {
    const sorted = sortGrades(r.snapshot.grades);
    const scores = sorted.map(g => g.score).filter((v): v is number => v !== null);
    const avg = scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2) : "�";
    const semSkk = sorted.reduce((sum, g) => sum + (Number(g.subject.skk) || 0), 0);
    const rows = sorted.map((g, i) => `<tr><td class="center">${i + 1}</td><td>${e(subjectLabel(g.subject))}</td><td>${e(g.subject.group)}</td><td class="center">${e(g.subject.skk)}</td><td class="center">${e(scoreDisplay(g.score))}</td></tr>`).join("");
    return `<h2>${e(r.semester)} � ${e(r.snapshot.classroom.name)} (Revisi ${r.revision})</h2><table><thead><tr><th style="width:7%">No.</th><th>Mata pelajaran</th><th style="width:20%">Kelompok</th><th style="width:10%">SKK</th><th style="width:12%">Nilai</th></tr></thead><tbody>${rows}<tr class="group"><td colspan="3">Ringkasan semester</td><td class="center">${semSkk}</td><td class="center">${e(avg)}</td></tr></tbody></table>`;
  }).join("");
  return `<section class="sheet">${watermark(latest, opts)}${header(latest)}<h1>TRANSKRIP NILAI LINTAS SEMESTER</h1><div class="identity">${[
    ["Nama", s.student.name], ["Program", `Paket ${s.classroom.program}`],
    ["NISN / NIS", `${s.student.nisn} / ${s.student.nis || "�"}`], ["Total semester", `${ordered.length} semester terbit`],
    ["Total SKK", `${totalSkk} SKK`], ["Rata-rata kumulatif", cumulativeAvg]
  ].map(([k, v]) => `<div><span>${e(k)}</span><b>:</b> ${e(v)}</div>`).join("")}</div>${sections}<div class="signatures"><div></div><div></div><div>${headSignatureBlock(latest, true)}</div></div><div class="doc-id-standalone">Transkrip lintas semester dari ${ordered.length} snapshot terbit (${ordered.map(r => `${r.semester}:v${r.revision}`).join(", ")}) � Bukan ijazah resmi.</div></section>`;
}

export function printableHtml(reports: Report[], type = "report", opts?: PrintOptions) {
  const body = type === "transcript"
    ? transcriptHtml(reports, opts)
    : type === "receipt"
      ? receiptHtml(reports, opts)
      : type === "leger"
        ? legerHtml(reports, opts)
        : reports.map((r, idx) => {
            const start = (opts?.pageStart ?? 1) - 1;
            const inner = type === "cover"
              ? supplementHtml(r, { ...opts, pageStart: 1 })
              : type === "complete"
                ? supplementHtml(r, { ...opts, pageStart: 1 }, true) + reportHtml(r, { ...opts, pageStart: 1 + (usesKmFormat(r, opts) ? 3 : supplementParts.length) }, 0)
                : reportHtml(r, { ...opts, pageStart: 1 }, 0);
            const br = idx === 0 ? "" : "break-before:page;page-break-before:always;";
            return `<div class="student-print-group" style="counter-reset:page ${start};${br}">${inner}</div>`;
          }).join("");
  return (opts?.watermarkLogo === false ? "" : watermarkStyles(reports)) + body;
}

export function htmlDocument(body: string, paperOrOpts?: string | PrintOptions | null) { return `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Laporan Hasil Belajar</title><style>${printStyles}\n${paperCss(paperOrOpts)}</style></head><body>${body}</body></html>`; }
