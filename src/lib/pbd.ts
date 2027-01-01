import * as XLSX from "@e965/xlsx";
import { z } from "zod";
import { audit, setting, setSetting } from "./db";
import { assertAiAccess, callExternalLlm, recordAiUsage } from "./ai";
import type { Account } from "./types";

export type PbdSpectrum = "Merah" | "Kuning" | "Hijau" | "Biru" | "Tidak Tersedia";
export type PbdProgram = "A" | "B" | "C" | "PAUD" | "UMUM";
export type BospComponent = "Operasional" | "Buku" | "Sarpras" | "Honor";
export type PbdImpactLevel = "Tinggi" | "Sedang" | "Berkelanjutan";
export type PbdRktSource = "AUTO" | "AI" | "MANUAL";

export const PBD_PROGRAMS: { value: PbdProgram; label: string }[] = [
  { value: "A", label: "Paket A" },
  { value: "B", label: "Paket B" },
  { value: "C", label: "Paket C" },
  { value: "PAUD", label: "PAUD" },
  { value: "UMUM", label: "Umum" }
];

export function pbdProgramLabel(program?: string): string {
  const found = PBD_PROGRAMS.find(p => p.value === program);
  return found ? found.label : program ? `Paket ${program}` : "Umum";
}

export interface PbdIndicator {
  id: string;
  program: PbdProgram;
  year: string;
  code: string;
  name: string;
  description?: string;
  capaianLabel?: string;
  score: number | null;
  scoreDisplay?: string;
  scoreNote?: string;
  prevScore: number | null;
  delta: number | null;
  spectrum: PbdSpectrum;
  quintile: number | null;
  rankKab?: string;
  rankNasional?: string;
  sourceData?: string;
  isPriority: boolean;
  rootCauseLv1: string;
  rootCauseLv2: string;
  suggestedBenahi?: string;
  suggestedArkas?: string;
  referenceLink?: string;
  reflectionNote: string;
  sdmReadiness: number; // 1-5
  budgetFeasibility: number; // 1-5
  priorityScore: number; // MCDA composite
}

export interface PbdRktActivity {
  id: string;
  program?: PbdProgram;
  indicatorId: string;
  benahiActivity: string;
  implementationDetail: string;
  impactLevel?: PbdImpactLevel;
  timeframe?: string;
  responsibleRole?: string;
  successMetric?: string;
  arkasSuggestion?: string;
  source?: PbdRktSource;
  needsBudget: boolean;
  status: "DRAFT" | "APPROVED";
  updatedAt: string;
}

export interface PbdRkasItem {
  id: string;
  program?: PbdProgram;
  rktActivityId: string;
  arkasCode: string;
  itemName: string;
  month?: string;
  stage?: "Tahap 1" | "Tahap 2";
  volume: number;
  unit: string;
  unitPrice: number;
  totalPrice: number;
  fundingSource: "BOSP Reguler" | "BOSP Kinerja" | "Lainnya";
  component?: BospComponent;
}

export interface PbdYearRecord {
  program: PbdProgram;
  year: string;
  recordedAt: string;
  avgScore: number | null;
  measuredCount: number;
  naCount: number;
  items: { code: string; name: string; score: number | null; prevScore: number | null; spectrum: PbdSpectrum }[];
}

export interface PbdSnapshot {
  id: string;
  program?: PbdProgram | "ALL";
  year: string;
  version: string;
  approvedBy: string;
  approvedAt: string;
  totalRkt: number;
  totalRkas: number;
  budgetTotal: number;
}

export interface PbdUploadMeta {
  program: PbdProgram;
  year: string;
  fileName: string;
  indicatorCount: number;
  priorityCount: number;
  autoRktCount?: number;
  uploadedAt: string;
  uploadedBy: string;
}

export interface PbdAiAnalysis {
  program: PbdProgram;
  year: string;
  provider: string;
  generatedAt: string;
  generatedBy: string;
  executiveSummary: string;
  strategicFocus: string[];
  naNotes: string[];
  quickWins: string[];
  sustainabilitySteps: string[];
}

export interface PbdPaguEntry {
  paguReguler: number;
  paguKinerja: number;
}

export interface PbdDocSettings {
  committeeName?: string;
  committeeRole?: string;
  headName?: string;
  headNip?: string;
  city?: string;
  signDate?: string;
  planYear?: string;
  paper?: "a4" | "f4" | "letter";
  margins?: { top: number; right: number; bottom: number; left: number };
  lineHeight?: number;
  paragraphSpacing?: number;
  coverTheme?: "blue" | "navy" | "teal" | "minimal";
  coverBadge?: string;
  coverTitle?: string;
  coverSubtitle?: string;
  coverFooter?: string;
  showCoverLogo?: boolean;
}

export interface PbdStore {
  year: string;
  npsn: string;
  schoolName: string;
  schemaVersion: string;
  uploadedAt: string;
  uploadedBy: string;
  paguReguler: number;
  paguKinerja: number;
  paguByScope?: Record<string, PbdPaguEntry>;
  docSettings?: PbdDocSettings;
  uploads: PbdUploadMeta[];
  indicators: PbdIndicator[];
  rktActivities: PbdRktActivity[];
  rkasItems: PbdRkasItem[];
  snapshots: PbdSnapshot[];
  aiAnalyses: Record<string, PbdAiAnalysis>;
  yearlyHistory: PbdYearRecord[];
}

export function pbdScopeKey(program?: string | null, year?: string | null): string {
  const p = program && program !== "ALL" ? String(program).trim().toUpperCase() : "ALL";
  const y = String(year || "").trim() || String(new Date().getFullYear());
  return `${p}:${y}`;
}

export function getPbdPagu(store: PbdStore | null | undefined, program?: string | null, year?: string | null): PbdPaguEntry {
  if (!store) return { paguReguler: 0, paguKinerja: 0 };
  const map = store.paguByScope || {};
  const y = String(year || store.year || "").trim();
  const p = program && program !== "ALL" ? String(program).trim().toUpperCase() : "ALL";
  const exact = map[`${p}:${y}`];
  if (exact) return { paguReguler: exact.paguReguler || 0, paguKinerja: exact.paguKinerja || 0 };
  const yearGlobal = map[`ALL:${y}`];
  if (yearGlobal) return { paguReguler: yearGlobal.paguReguler || 0, paguKinerja: yearGlobal.paguKinerja || 0 };
  if (y === String(store.year || "").trim()) {
    return { paguReguler: store.paguReguler || 0, paguKinerja: store.paguKinerja || 0 };
  }
  return { paguReguler: 0, paguKinerja: 0 };
}

const SETTING_KEY = "pbd_rapor_pendidikan_v1";

const PRIORITY_CODES = new Set(["A.1", "A.2", "A.3", "D.1", "D.4", "D.8", "E.1"]);

export function emptyPbdStore(): PbdStore {
  return {
    year: String(new Date().getFullYear()),
    npsn: "",
    schoolName: "",
    schemaVersion: "kemendikdasmen-2026",
    uploadedAt: "",
    uploadedBy: "",
    paguReguler: 0,
    paguKinerja: 0,
    uploads: [],
    indicators: [],
    rktActivities: [],
    rkasItems: [],
    snapshots: [],
    aiAnalyses: {},
    yearlyHistory: []
  };
}

export function normalizePbdProgram(raw?: string | null): PbdProgram {
  const s = String(raw || "").trim().toUpperCase();
  if (s === "A" || s === "PAKET A" || s === "SD") return "A";
  if (s === "B" || s === "PAKET B" || s === "SMP") return "B";
  if (s === "C" || s === "PAKET C" || s === "SMA" || s === "SMK") return "C";
  if (s === "PAUD" || s === "TK" || s === "KB") return "PAUD";
  return "UMUM";
}

export function getPbdStore(): PbdStore {
  const raw = setting<Partial<PbdStore>>(SETTING_KEY, {});
  const indicators = Array.isArray(raw.indicators)
    ? raw.indicators.map(ind => ({
        ...ind,
        program: ind.program ? normalizePbdProgram(ind.program) : "UMUM",
        year: ind.year || raw.year || String(new Date().getFullYear())
      }))
    : [];
  return {
    ...emptyPbdStore(),
    ...raw,
    uploads: Array.isArray(raw.uploads) ? raw.uploads : [],
    indicators,
    rktActivities: Array.isArray(raw.rktActivities) ? raw.rktActivities : [],
    rkasItems: Array.isArray(raw.rkasItems) ? raw.rkasItems : [],
    snapshots: Array.isArray(raw.snapshots) ? raw.snapshots : [],
    aiAnalyses: raw.aiAnalyses && typeof raw.aiAnalyses === "object" ? raw.aiAnalyses : {},
    yearlyHistory: Array.isArray(raw.yearlyHistory) ? raw.yearlyHistory : []
  };
}

export function savePbdStore(store: PbdStore) {
  setSetting(SETTING_KEY, store);
}

export function classifySpectrum(score: number | null, labelText?: string): PbdSpectrum {
  const l = (labelText || "").toLowerCase().trim();
  if (l.includes("tidak tersedia") || l.includes("belum tersedia")) return "Tidak Tersedia";
  // Check primary Capaian labels first ("Sedang (68,18% murid sudah mencapai...)" must be Kuning, not Hijau!)
  if (/\bsangat baik\b|\bbiru\b/.test(l)) return "Biru";
  if (/\bbaik\b|\bhijau\b/.test(l)) return "Hijau";
  if (/\bkurang\b|\bmerah\b/.test(l)) return "Merah";
  if (/\bsedang\b|\bcukup\b|\bkuning\b/.test(l)) return "Kuning";
  // Fallback for proportion rows
  if (l.includes("jauh di bawah")) return "Merah";
  if (l.includes("di bawah")) return "Kuning";
  if (l.includes("di atas")) return "Biru";
  if (l.includes("mencapai")) return "Hijau";
  if (score === null || !Number.isFinite(score)) return "Tidak Tersedia";
  if (score >= 85) return "Biru";
  if (score >= 70) return "Hijau";
  if (score >= 50) return "Kuning";
  return "Merah";
}

export function computeMcdaScore(ind: Pick<PbdIndicator, "code" | "spectrum" | "delta" | "sdmReadiness" | "budgetFeasibility">): number {
  if (ind.spectrum === "Tidak Tersedia") return 0;
  const baseUrgency = ind.spectrum === "Merah" ? 5 : ind.spectrum === "Kuning" ? 3.5 : ind.spectrum === "Hijau" ? 2 : 1;
  const deltaPenalty = ind.delta !== null && ind.delta < 0 ? Math.min(1.5, Math.abs(ind.delta) / 5) : 0;
  const urgency = Math.min(5, baseUrgency + deltaPenalty);
  const leverage = PRIORITY_CODES.has(ind.code.trim().toUpperCase()) ? 5 : 2.5;
  const sdm = Math.max(1, Math.min(5, Number(ind.sdmReadiness) || 3));
  const budget = Math.max(1, Math.min(5, Number(ind.budgetFeasibility) || 3));
  return Math.round(((0.4 * urgency + 0.25 * leverage + 0.2 * sdm + 0.15 * budget) * 20) * 10) / 10;
}

function detectProgramFromText(text: string): PbdProgram | null {
  const s = text.toUpperCase();
  if (/\bPAKET\s*[-_ ]?\s*A\b/.test(s)) return "A";
  if (/\bPAKET\s*[-_ ]?\s*B\b/.test(s)) return "B";
  if (/\bPAKET\s*[-_ ]?\s*C\b/.test(s)) return "C";
  if (/\bPAUD\b|\bSPS\b|\bKB\b|\bTK\b/.test(s)) return "PAUD";
  return null;
}

function toScore(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) ? Math.round(v * 100) / 100 : null;
  const raw = String(v).trim();
  if (!raw || /tidak tersedia|belum tersedia|n\/a|tidak berubah/i.test(raw)) return null;
  const m = raw.match(/-?\d+(?:[.,]\d+)?/);
  if (!m) return null;
  const n = Number(m[0].replace(",", "."));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

function parseDelta(rawText: string, score: number | null, prevScore: number | null): number | null {
  const t = String(rawText || "").trim().toLowerCase();
  if (t.includes("tidak berubah")) return 0;
  if (t.includes("tidak tersedia") || t.includes("belum tersedia")) {
    return score !== null && prevScore !== null ? Math.round((score - prevScore) * 100) / 100 : null;
  }
  const m = t.match(/(naik|turun)\s+(\d+(?:[.,]\d+)?)/i);
  if (m) {
    const val = Number(m[2].replace(",", "."));
    if (Number.isFinite(val)) return Math.round((m[1].toLowerCase() === "turun" ? -val : val) * 100) / 100;
  }
  if (score !== null && prevScore !== null) return Math.round((score - prevScore) * 100) / 100;
  return null;
}

function parseQuintile(rankText: string): number | null {
  const t = String(rankText || "").toLowerCase();
  if (!t || t.includes("tidak tersedia") || t.includes("belum tersedia")) return null;
  if (t.includes("1-20%") || /\bperingkat atas\b/.test(t)) return 1;
  if (t.includes("21-40%") || t.includes("menengah atas")) return 2;
  if (t.includes("41-60%") || /\bperingkat menengah\b/.test(t)) return 3;
  if (t.includes("61-80%") || t.includes("menengah bawah")) return 4;
  if (t.includes("81-100%") || t.includes("peringkat bawah")) return 5;
  return null;
}

function splitIndicatorCell(raw: string): { title: string; description: string } {
  const lines = String(raw || "").split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  if (!lines.length) return { title: "", description: "" };
  return {
    title: lines[0].slice(0, 220),
    description: lines.slice(1).join(" ").slice(0, 500)
  };
}

function makeIndicatorId(program: PbdProgram, code: string) {
  return `ind-${program.toLowerCase()}-${code.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
}

export function parseRaporPendidikanExcel(
  buffer: Buffer,
  options: {
    fallbackSchool?: string;
    fallbackNpsn?: string;
    fileName?: string;
    programOverride?: PbdProgram | "";
  } = {}
): {
  sheetNames: string[];
  schoolName: string;
  npsn: string;
  year: string;
  program: PbdProgram;
  detectedProgram: PbdProgram | null;
  indicators: PbdIndicator[];
  rktActivities: PbdRktActivity[];
} {
  const wb = XLSX.read(buffer, { type: "buffer", raw: false });
  const sheetNames = wb.SheetNames || [];
  let schoolName = options.fallbackSchool || "";
  let npsn = options.fallbackNpsn || "";
  let year = "";
  let detectedProgram: PbdProgram | null = null;
  const byCode = new Map<string, PbdIndicator>();

  if (options.fileName) {
    detectedProgram = detectProgramFromText(options.fileName);
    const fYear = options.fileName.match(/\b(202[2-9]|203\d)\b/);
    if (fYear) year = fYear[1];
  }

  const sheetRows = new Map<string, unknown[][]>();
  for (const name of sheetNames) {
    const ws = wb.Sheets[name];
    if (!ws) continue;
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: "" });
    sheetRows.set(name, rows);

    for (let i = 0; i < Math.min(12, rows.length); i++) {
      const line = rows[i].map(c => String(c ?? "").trim()).filter(Boolean).join(" ");
      if (!line) continue;
      if (!detectedProgram) detectedProgram = detectProgramFromText(line);
      if (!npsn) {
        const nm = line.match(/\bnpsn\s*[:.]?\s*(\d{8})\b/i) || line.match(/\b(\d{8})\b/);
        if (nm) npsn = nm[1];
      }
      if (!year) {
        const ym = line.match(/tahun\s+(202[2-9]|203\d)\b/i) || line.match(/skor rapor\s+(202[2-9]|203\d)\b/i);
        if (ym) year = ym[1];
      }
      if (/nama satuan|nama sekolah/i.test(line)) {
        const parts = rows[i].map(c => String(c ?? "").trim()).filter(Boolean);
        if (parts.length >= 2 && parts[parts.length - 1].length > 2) schoolName = parts[parts.length - 1];
      } else if (!schoolName && /pkbm\s+[a-z0-9]/i.test(line)) {
        const sm = line.match(/(PKBM\s+[A-Z0-9\s.'-]{2,60}?)(?:\s+TAHUN\s+20\d{2}|$)/i);
        if (sm) schoolName = sm[1].trim();
      }
    }
  }

  const finalYear = year || String(new Date().getFullYear());
  const finalProgram: PbdProgram =
    options.programOverride && options.programOverride !== "UMUM"
      ? options.programOverride
      : options.programOverride === "UMUM"
        ? "UMUM"
        : detectedProgram || "UMUM";

  // Pass 2: Parse main sheet ("2. LAPORAN RAPOR")
  for (const name of sheetNames) {
    const lowerSheet = name.toLowerCase();
    if (!lowerSheet.includes("laporan") && sheetNames.length > 1) continue;
    const rows = sheetRows.get(name) || [];

    let headerIdx = -1;
    let colNo = 0;
    let colInd = 1;
    let colCap = 2;
    let colScore = 3;
    let colDelta = 5;
    let colPrev = 6;
    let colRankKab = 7;
    let colRankNas = 8;
    let colSource = 9;

    for (let i = 0; i < Math.min(20, rows.length); i++) {
      const cells = rows[i].map(c => String(c ?? "").trim().toLowerCase());
      const hasInd = cells.findIndex(c => c.includes("indikator") && !c.includes("definisi"));
      const hasCap = cells.findIndex(c => c.includes("capaian") && !c.includes("definisi"));
      if (hasInd !== -1 && hasCap !== -1) {
        headerIdx = i;
        colInd = hasInd;
        colCap = hasCap;
        const idxNo = cells.findIndex(c => c === "no" || c === "kode");
        if (idxNo !== -1) colNo = idxNo;
        const idxScore = cells.findIndex((c, idx) => idx > colCap && c.includes("skor") && !c.includes("perubahan") && !c.includes("lalu"));
        if (idxScore !== -1) colScore = idxScore;
        const idxDelta = cells.findIndex(c => c.includes("perubahan"));
        if (idxDelta !== -1) colDelta = idxDelta;
        const idxPrev = cells.findIndex((c, idx) => idx > (idxDelta !== -1 ? idxDelta : colScore) && c.includes("skor"));
        if (idxPrev !== -1) colPrev = idxPrev;
        const idxKab = cells.findIndex(c => c.includes("kab") || c.includes("kota"));
        if (idxKab !== -1) colRankKab = idxKab;
        const idxNas = cells.findIndex(c => c.includes("nasional"));
        if (idxNas !== -1) colRankNas = idxNas;
        const idxSrc = cells.findIndex(c => c.includes("sumber"));
        if (idxSrc !== -1) colSource = idxSrc;
        break;
      }
    }

    const startRow = headerIdx >= 0 ? headerIdx + 1 : 0;
    for (let r = startRow; r < rows.length; r++) {
      const cells = rows[r].map(c => String(c ?? "").trim());
      const code = (cells[colNo] || "").trim();
      if (!/^[A-E]\.\d+(?:\.\d+)?$/i.test(code)) continue;
      const normCode = code.toUpperCase();
      const { title, description } = splitIndicatorCell(cells[colInd] || "");
      if (!title || title.length < 3) continue;

      const capaianLabel = (cells[colCap] || "").trim();
      const scoreRaw = (cells[colScore] || "").trim();
      const prevRaw = (cells[colPrev] || "").trim();
      const deltaRaw = (cells[colDelta] || "").trim();
      const rankKab = (cells[colRankKab] || "").trim();
      const rankNasional = (cells[colRankNas] || "").trim();
      const sourceData = (cells[colSource] || "").trim();

      // Fallback: if score cell is blank, extract percentage inside Capaian label e.g. "Baik (91,3% murid...)"
      const score = toScore(scoreRaw) ?? (capaianLabel.includes("%") ? toScore(capaianLabel) : null);
      const prevScore = toScore(prevRaw);
      const delta = parseDelta(deltaRaw, score, prevScore);
      const spectrum = classifySpectrum(score, capaianLabel || scoreRaw);
      const quintile = parseQuintile(rankKab);
      const isPct = scoreRaw.includes("%") || (score === null ? false : capaianLabel.includes("%"));
      const scoreDisplay = score !== null ? (isPct ? `${score}%` : String(score)) : "";
      const scoreNote =
        score === null && prevScore !== null
          ? `Belum ada data ${finalYear} · Ref ${Number(finalYear) - 1}: ${prevRaw || prevScore}`
          : score === null
            ? /data belum tersedia/i.test(scoreRaw)
              ? "Data belum tersedia dari sumber resmi"
              : /tidak menjawab/i.test(scoreRaw)
                ? "Responden/instrumen belum terisi pada AN/Sulingjar"
                : ""
            : "";

      const ind: PbdIndicator = {
        id: makeIndicatorId(finalProgram, normCode),
        program: finalProgram,
        year: finalYear,
        code: normCode,
        name: title,
        description,
        capaianLabel,
        score,
        scoreDisplay,
        scoreNote,
        prevScore,
        delta,
        spectrum,
        quintile,
        rankKab: /tidak tersedia|belum tersedia/i.test(rankKab) ? "" : rankKab,
        rankNasional: /tidak tersedia|belum tersedia/i.test(rankNasional) ? "" : rankNasional,
        sourceData,
        isPriority: PRIORITY_CODES.has(normCode),
        rootCauseLv1: "",
        rootCauseLv2: "",
        suggestedBenahi: "",
        suggestedArkas: "",
        referenceLink: "",
        reflectionNote: "",
        sdmReadiness: 3,
        budgetFeasibility: 3,
        priorityScore: 0
      };
      ind.priorityScore = computeMcdaScore(ind);
      byCode.set(normCode, ind);
    }
  }

  // Pass 3: Enrich from "2.1 REKOM. KESELURUHAN" and "2.2 REKOM. PRIORITAS"
  const rekomSheets = sheetNames
    .filter(n => {
      const l = n.toLowerCase();
      return l.includes("rekom") || l.includes("prioritas") || l.includes("keseluruhan");
    })
    .sort((a, b) => {
      const ap = a.toLowerCase().includes("prioritas") || a.includes("2.2") ? 1 : 0;
      const bp = b.toLowerCase().includes("prioritas") || b.includes("2.2") ? 1 : 0;
      return ap - bp;
    });

  for (const name of rekomSheets) {
    const lowerSheet = name.toLowerCase();
    const isPrioritySheet = lowerSheet.includes("prioritas") || name.includes("2.2");
    const rows = sheetRows.get(name) || [];

    for (const row of rows) {
      const cells = row.map(c => String(c ?? "").trim());
      const ident = cells[1] || "";
      const cm = ident.match(/^([A-E]\.\d+(?:\.\d+)?)\s+(.+)$/i);
      if (!cm) continue;
      const normCode = cm[1].toUpperCase();
      const identName = cm[2].trim();
      const cap = cells[2] || "";
      const scoreRaw = cells[3] || "";
      const lv1 = (cells[4] || "").slice(0, 260);
      const lv2 = (cells[5] || "").slice(0, 260);
      const benahi = (cells[6] || "").slice(0, 500);
      const refLink = (cells[8] || "").slice(0, 300);
      const arkas = (cells[9] || "").slice(0, 700);

      let ind = byCode.get(normCode);
      if (!ind) {
        const score = toScore(scoreRaw);
        ind = {
          id: makeIndicatorId(finalProgram, normCode),
          program: finalProgram,
          year: finalYear,
          code: normCode,
          name: identName,
          capaianLabel: cap,
          score,
          scoreDisplay: score !== null ? (scoreRaw.includes("%") ? `${score}%` : String(score)) : "",
          prevScore: null,
          delta: null,
          spectrum: classifySpectrum(score, cap || scoreRaw),
          quintile: null,
          isPriority: isPrioritySheet || PRIORITY_CODES.has(normCode),
          rootCauseLv1: lv1,
          rootCauseLv2: lv2,
          suggestedBenahi: benahi,
          suggestedArkas: arkas,
          referenceLink: refLink,
          reflectionNote: "",
          sdmReadiness: 3,
          budgetFeasibility: 3,
          priorityScore: 0
        };
        ind.priorityScore = computeMcdaScore(ind);
        byCode.set(normCode, ind);
      } else {
        if (isPrioritySheet) ind.isPriority = true;
        if (!ind.rootCauseLv1 && lv1) ind.rootCauseLv1 = lv1;
        if (!ind.rootCauseLv2 && lv2) ind.rootCauseLv2 = lv2;
        if (!ind.suggestedBenahi && benahi) ind.suggestedBenahi = benahi;
        if (!ind.suggestedArkas && arkas) ind.suggestedArkas = arkas;
        if (!ind.referenceLink && refLink) ind.referenceLink = refLink;
      }
    }
  }

  const indicators = [...byCode.values()].sort(
    (a, b) => b.priorityScore - a.priorityScore || a.code.localeCompare(b.code)
  );
  const rktActivities = buildAutoRktDrafts(indicators, finalProgram);
  return { sheetNames, schoolName, npsn, year: finalYear, program: finalProgram, detectedProgram, indicators, rktActivities };
}

function cleanArkasFirstBullet(raw?: string): string {
  if (!raw) return "";
  const lines = raw
    .split(/\r?\n/)
    .map(s => s.replace(/^[-•*]\s*/, "").trim())
    .filter(s => s && !/^kegiatan bos(p)?\s+reguler/i.test(s));
  return lines[0] || "";
}

function inferComponent(text: string): BospComponent {
  const t = text.toLowerCase();
  if (/buku|perpustakaan|bacaan|nonteks|referensi/.test(t)) return "Buku";
  if (/sarana|prasarana|alat|fasilitas|ruang|tik|komputer|peraga|media/.test(t)) return "Sarpras";
  if (/honor|narasumber|konsultan|psikolog/.test(t)) return "Honor";
  return "Operasional";
}

function craftBenahiActivity(ind: PbdIndicator): { title: string; detail: string; metric: string; needsBudget: boolean; impact: PbdImpactLevel; timeframe: string; role: string } {
  const focus = ind.rootCauseLv2 || ind.rootCauseLv1 || ind.name;
  const code = ind.code.toUpperCase();
  if (code.startsWith("A.2")) {
    return {
      title: `Penguatan Numerasi Kontekstual (${focus.slice(0, 80)})`,
      detail: `Pelatihan tutor & workshop penyusunan modul numerasi berbasis masalah sehari-hari, diikuti klinik numerasi mingguan warga belajar serta asesmen diagnostik awal semester.`,
      metric: `Skor ${ind.code} naik minimal +8 poin & minimal 80% tutor menerapkan soal kontekstual.`,
      needsBudget: true,
      impact: "Tinggi",
      timeframe: "Semester Ganjil–Genap",
      role: "Koordinator Kurikulum & Tutor"
    };
  }
  if (code.startsWith("A.1")) {
    return {
      title: `Gerakan Literasi & Penguatan Teks Informasi (${focus.slice(0, 75)})`,
      detail: `Pengadaan buku pengayaan/nonteks sesuai fase kesetaraan, pojok baca aktif, dan pembiasaan membaca 15 menit terintegrasi dalam modul ajar lintas mata pelajaran.`,
      metric: `Skor ${ind.code} naik/bertahan di atas 92% & rasio buku bacaan meningkat.`,
      needsBudget: true,
      impact: "Tinggi",
      timeframe: "Sepanjang Tahun",
      role: "Kepala PKBM & Tutor"
    };
  }
  if (code.startsWith("A.3") || code.startsWith("D.19")) {
    return {
      title: `Pembiasaan Karakter & 7 KAIH (${ind.name.slice(0, 75)})`,
      detail: `Integrasi jurnal pembiasaan harian (kemandirian, kolaborasi, bermasyarakat), kegiatan kokurikuler/pemberdayaan, dan pelibatan orang tua/wali tanpa ketergantungan biaya besar.`,
      metric: `Skor ${ind.code} meningkat minimal +1 kategori & partisipasi pembiasaan > 85%.`,
      needsBudget: false,
      impact: "Berkelanjutan",
      timeframe: "Sepanjang Tahun",
      role: "Wali Kelas & Tim Tutor"
    };
  }
  if (code.startsWith("D.1") || code.startsWith("D.2")) {
    return {
      title: `Komunitas Belajar & Peningkatan Kualitas Pembelajaran (${focus.slice(0, 65)})`,
      detail: `Sesi refleksi praktik mengajar bulanan, supervisi akademik berbasis coaching, dan berbagi modul ajar diferensiasi melalui komunitas belajar internal PKBM.`,
      metric: `100% tutor mengikuti refleksi bulanan & skor ${ind.code} naik minimal +5 poin.`,
      needsBudget: false,
      impact: "Berkelanjutan",
      timeframe: "Triwulan 1–4",
      role: "Kepala PKBM & Tim Tutor"
    };
  }
  if (code.startsWith("D.4") || code.startsWith("D.8") || code.startsWith("D.10") || code.startsWith("D.6")) {
    return {
      title: `Penguatan Iklim Aman, Inklusif & Ramah Warga Belajar (${ind.name.slice(0, 65)})`,
      detail: `Sosialisasi pencegahan kekerasan/perundungan, penerapan disiplin positif, serta penyusunan SOP layanan ramah warga belajar dan pelaporan aman.`,
      metric: `Nol kasus kekerasan/perundungan & SOP tersedia serta disosialisasikan.`,
      needsBudget: true,
      impact: "Tinggi",
      timeframe: "Semester Ganjil",
      role: "Kepala PKBM & Tim Pencegahan"
    };
  }
  return {
    title: `Tindak Lanjut Perbaikan ${ind.code} – ${ind.name.slice(0, 80)}`,
    detail: ind.suggestedBenahi
      ? `${ind.suggestedBenahi.slice(0, 320)} Ditetapkan target evaluasi berkala setiap akhir semester bersama tim pengembang PKBM.`
      : `Evaluasi akar masalah, penyusunan SOP/program penguatan layanan, serta pemantauan capaian indikator ${ind.code} secara berkala.`,
    metric: `Perbaikan skor ${ind.code} minimal +5 poin pada siklus evaluasi berikutnya.`,
    needsBudget: Boolean(ind.suggestedArkas),
    impact: ind.spectrum === "Merah" || ind.spectrum === "Kuning" ? "Tinggi" : "Sedang",
    timeframe: "Triwulan 1–2",
    role: "Kepala PKBM & Operator"
  };
}

export function buildAutoRktDrafts(indicators: PbdIndicator[], program: PbdProgram): PbdRktActivity[] {
  const candidates = indicators
    .filter(i => i.spectrum !== "Tidak Tersedia" && (i.isPriority || i.spectrum === "Merah" || i.spectrum === "Kuning" || (i.delta !== null && i.delta <= -5)))
    .sort((a, b) => b.priorityScore - a.priorityScore || (a.delta ?? 0) - (b.delta ?? 0))
    .slice(0, 8);

  const now = new Date().toISOString();
  const drafts: PbdRktActivity[] = [];
  const usedIds = new Set<string>();

  for (const ind of candidates) {
    if (usedIds.has(ind.id)) continue;
    usedIds.add(ind.id);
    const crafted = craftBenahiActivity(ind);
    const arkasFirst = cleanArkasFirstBullet(ind.suggestedArkas);
    drafts.push({
      id: `rkt-auto-${program.toLowerCase()}-${ind.code.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      program,
      indicatorId: ind.id,
      benahiActivity: crafted.title.slice(0, 290),
      implementationDetail: crafted.detail.slice(0, 1400),
      impactLevel: crafted.impact,
      timeframe: crafted.timeframe,
      responsibleRole: crafted.role,
      successMetric: crafted.metric,
      arkasSuggestion: arkasFirst || "",
      source: "AUTO",
      needsBudget: crafted.needsBudget,
      status: "DRAFT",
      updatedAt: now
    });
  }

  // Add 1 sustainable governance activity for N/A data completeness if many indicators are N/A
  const naIndicators = indicators.filter(i => i.spectrum === "Tidak Tersedia");
  if (naIndicators.length >= 3 && indicators.length > 0) {
    const firstRef = naIndicators[0];
    drafts.push({
      id: `rkt-auto-${program.toLowerCase()}-data-completeness`,
      program,
      indicatorId: firstRef.id,
      benahiActivity: `Pemutakhiran Data Dapodik, Partisipasi ANBK & Sulingjar (${pbdProgramLabel(program)})`,
      implementationDetail: `Terdapat ${naIndicators.length} indikator berstatus Tidak Tersedia (mis. ${naIndicators.slice(0, 4).map(i => i.code).join(", ")}). Operator dan Kepala PKBM menjadwalkan validasi Dapodik, pengisian survei Sulingjar lengkap, serta simulasi kesiapan ANBK sebelum periode asesmen nasional.`,
      impactLevel: "Berkelanjutan",
      timeframe: "Triwulan 1–2",
      responsibleRole: "Operator & Kepala PKBM",
      successMetric: `Minimal 80% indikator N/A (${naIndicators.length} indikator) terukur pada Rapor Pendidikan tahun berikutnya.`,
      arkasSuggestion: "Pelaksanaan asesmen nasional / pemutakhiran data Dapodik",
      source: "AUTO",
      needsBudget: false,
      status: "DRAFT",
      updatedAt: now
    });
  }

  return drafts;
}

export function buildLocalPbdAnalysis(indicators: PbdIndicator[], program: PbdProgram, year: string): PbdAiAnalysis {
  const measured = indicators.filter(i => i.spectrum !== "Tidak Tersedia");
  const naList = indicators.filter(i => i.spectrum === "Tidak Tersedia");
  const merah = measured.filter(i => i.spectrum === "Merah");
  const kuning = measured.filter(i => i.spectrum === "Kuning");
  const hijau = measured.filter(i => i.spectrum === "Hijau");
  const biru = measured.filter(i => i.spectrum === "Biru");
  const drops = measured
    .filter(i => i.delta !== null && i.delta < 0)
    .sort((a, b) => (a.delta ?? 0) - (b.delta ?? 0))
    .slice(0, 3);
  const topPrio = [...measured].sort((a, b) => b.priorityScore - a.priorityScore).slice(0, 4);

  const naWithRef = naList.filter(i => i.prevScore !== null);

  const executiveSummary =
    `Pada ${pbdProgramLabel(program)} tahun ${year}, tercatat ${indicators.length} indikator (${measured.length} terukur, ${naList.length} belum tersedia/N/A). ` +
    `Distribusi capaian: ${merah.length} Merah (Kurang), ${kuning.length} Kuning (Sedang), ${hijau.length} Hijau (Baik), ${biru.length} Biru (Sangat Baik). ` +
    (topPrio.length
      ? `Prioritas intervensi utama berada pada ${topPrio.map(i => `${i.code} ${i.name}`).slice(0, 3).join(", ")}.`
      : "Belum cukup indikator terukur untuk menetapkan prioritas otomatis.");

  const strategicFocus = topPrio.map(i => {
    const deltaInfo = i.delta !== null ? ` (Δ ${i.delta > 0 ? "+" : ""}${i.delta})` : "";
    const root = i.rootCauseLv2 || i.rootCauseLv1;
    return `${i.code} ${i.name} [${i.spectrum}${deltaInfo}]${root ? ` — fokus akar masalah: ${root}` : ""}.`;
  });

  const naNotes: string[] = [];
  if (naList.length > 0) {
    naNotes.push(`Terdapat ${naList.length} indikator berstatus N/A (${naList.slice(0, 6).map(i => i.code).join(", ")}${naList.length > 6 ? ", …" : ""}) karena partisipasi ANBK/Sulingjar atau data Dapodik/ARKAS belum lengkap.`);
  }
  if (naWithRef.length > 0) {
    naNotes.push(`${naWithRef.length} indikator memiliki skor referensi tahun sebelumnya meski tahun ${year} N/A (${naWithRef.slice(0, 5).map(i => `${i.code}: ${i.prevScore}`).join(", ")}). Gunakan data tersebut sebagai baseline sementara sambil melengkapi survei resmi.`);
  }
  if (!naNotes.length) {
    naNotes.push("Seluruh indikator pada paket ini sudah memiliki skor terukur.");
  }

  const quickWins = [
    drops.length
      ? `Tahan laju penurunan pada ${drops.map(d => `${d.code} (${d.delta})`).join(", ")} melalui asesmen diagnostik cepat dan klinik belajar terarah.`
      : "Pertahankan tren positif dengan sesi refleksi rutin setiap akhir bulan.",
    "Laksanakan komunitas belajar internal minimal 2x sebulan (non-biaya) membahas praktik mengajar aktif & numerasi/literasi kontekstual.",
    "Jadwalkan validasi Dapodik dan simulasi Sulingjar/ANBK lebih awal agar tidak ada indikator yang kembali berstatus N/A."
  ];

  const sustainabilitySteps = [
    "Tautkan setiap kegiatan RKT berbiaya ke kode ARKAS & pastikan memenuhi guardrail BOSP (Buku min. 10%, Sarpras maks. 20%, Honor maks. 40%).",
    "Lakukan monitoring keterlaksanaan tiap triwulan (Triwulan 1–4) dan dokumentasikan bukti dampak pada hasil belajar warga belajar.",
    "Simpan snapshot RKT final di tab Arsip sebelum membuka siklus perencanaan tahun berikutnya agar delta dampak dapat diukur."
  ];

  return {
    program,
    year,
    provider: "local",
    generatedAt: new Date().toISOString(),
    generatedBy: "Sistem Analitik PBD",
    executiveSummary,
    strategicFocus,
    naNotes,
    quickWins,
    sustainabilitySteps
  };
}

export async function analyzePbdWithAi(
  user: Account,
  store: PbdStore,
  program: PbdProgram
): Promise<{ analysis: PbdAiAnalysis; rktAdded: number; provider: string }> {
  const indicators = store.indicators.filter(i => (i.program || "UMUM") === program);
  if (!indicators.length) {
    throw new Error(`Belum ada indikator untuk ${pbdProgramLabel(program)}. Unggah file Excel Rapor Pendidikan terlebih dahulu.`);
  }

  const year = indicators[0]?.year || store.year;
  let usedExternal = false;
  let analysis = buildLocalPbdAnalysis(indicators, program, year);
  const autoDrafts = buildAutoRktDrafts(indicators, program);
  let rktToMerge: PbdRktActivity[] = autoDrafts;

  try {
    const access = assertAiAccess(user, "analyzeLearning");
    if (access.config.provider !== "local") {
      const compactInd = indicators
        .filter(i => i.spectrum !== "Tidak Tersedia")
        .sort((a, b) => b.priorityScore - a.priorityScore)
        .slice(0, 14)
        .map(i => ({
          code: i.code,
          name: i.name,
          score: i.scoreDisplay || i.score,
          prev: i.prevScore,
          delta: i.delta,
          spectrum: i.spectrum,
          priority: i.isPriority,
          lv1: i.rootCauseLv1,
          lv2: i.rootCauseLv2,
          arkas: cleanArkasFirstBullet(i.suggestedArkas)
        }));
      const naCodes = indicators.filter(i => i.spectrum === "Tidak Tersedia").map(i => `${i.code}${i.prevScore !== null ? `(2025:${i.prevScore})` : ""}`).slice(0, 18);

      const prompt = `Anda adalah konsultan Perencanaan Berbasis Data (PBD) Kemendikdasmen khusus PKBM (${pbdProgramLabel(program)}, tahun ${year}, lembaga ${store.schoolName || "PKBM"}).
Analisa data Rapor Pendidikan berikut dan hasilkan HANYA JSON valid (tanpa markdown fence) dengan struktur:
{
  "executiveSummary": "ringkasan eksekutif tajam 2-3 kalimat",
  "strategicFocus": ["3-4 fokus strategis prioritas berbasis data"],
  "naNotes": ["2 catatan konkret menindaklanjuti indikator N/A"],
  "quickWins": ["3 aksi cepat berdampak tinggi 90 hari pertama"],
  "sustainabilitySteps": ["3 langkah keberlanjutan tahunan & evaluasi dampak"],
  "rktPlans": [
    {
      "indicatorCode": "kode indikator dari data",
      "benahiActivity": "nama program RKT/RKJP konkret & berdampak",
      "implementationDetail": "langkah pelaksanaan spesifik & terukur",
      "impactLevel": "Tinggi | Sedang | Berkelanjutan",
      "timeframe": "Triwulan 1-2 | Semester Ganjil | Sepanjang Tahun",
      "responsibleRole": "Kepala PKBM | Koordinator Kurikulum | Tim Tutor | Operator",
      "successMetric": "indikator keberhasilan terukur",
      "needsBudget": true,
      "arkasSuggestion": "padanan kegiatan ARKAS jika berbiaya"
    }
  ]
}
Data indikator terukur: ${JSON.stringify(compactInd)}
Indikator N/A: ${JSON.stringify(naCodes)}
Buat 5-7 rktPlans yang paling berdampak (campuran berbiaya & non-biaya berkelanjutan). Bahasa Indonesia formal & praktis.`;

      const raw = await callExternalLlm(access.config, prompt);
      if (raw) {
        const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
        const parsed = JSON.parse(cleaned) as Record<string, unknown>;
        if (typeof parsed.executiveSummary === "string" && parsed.executiveSummary.trim()) {
          analysis = {
            program,
            year,
            provider: access.config.provider,
            generatedAt: new Date().toISOString(),
            generatedBy: user.name,
            executiveSummary: parsed.executiveSummary.trim(),
            strategicFocus: Array.isArray(parsed.strategicFocus) ? parsed.strategicFocus.map(String).filter(Boolean).slice(0, 6) : analysis.strategicFocus,
            naNotes: Array.isArray(parsed.naNotes) ? parsed.naNotes.map(String).filter(Boolean).slice(0, 5) : analysis.naNotes,
            quickWins: Array.isArray(parsed.quickWins) ? parsed.quickWins.map(String).filter(Boolean).slice(0, 5) : analysis.quickWins,
            sustainabilitySteps: Array.isArray(parsed.sustainabilitySteps) ? parsed.sustainabilitySteps.map(String).filter(Boolean).slice(0, 5) : analysis.sustainabilitySteps
          };
          if (Array.isArray(parsed.rktPlans) && parsed.rktPlans.length > 0) {
            const byCode = new Map(indicators.map(i => [i.code.toUpperCase(), i]));
            const now = new Date().toISOString();
            const aiPlans: PbdRktActivity[] = [];
            for (const item of parsed.rktPlans) {
              const p = item as Record<string, unknown>;
              const code = String(p.indicatorCode || "").trim().toUpperCase();
              const target = byCode.get(code) || indicators[0];
              const benahi = String(p.benahiActivity || "").trim();
              if (!target || benahi.length < 3) continue;
              const impactRaw = String(p.impactLevel || "Tinggi");
              const impactLevel: PbdImpactLevel =
                impactRaw === "Sedang" || impactRaw === "Berkelanjutan" ? impactRaw : "Tinggi";
              aiPlans.push({
                id: `rkt-ai-${program.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                program,
                indicatorId: target.id,
                benahiActivity: benahi.slice(0, 290),
                implementationDetail: String(p.implementationDetail || "").slice(0, 1400),
                impactLevel,
                timeframe: String(p.timeframe || "Sepanjang Tahun").slice(0, 80),
                responsibleRole: String(p.responsibleRole || "Kepala PKBM & Tim Tutor").slice(0, 80),
                successMetric: String(p.successMetric || "").slice(0, 300),
                arkasSuggestion: String(p.arkasSuggestion || "").slice(0, 300),
                source: "AI",
                needsBudget: Boolean(p.needsBudget),
                status: "DRAFT",
                updatedAt: now
              });
            }
            if (aiPlans.length > 0) rktToMerge = aiPlans;
          }
          usedExternal = true;
          recordAiUsage(access.usageKey, access.used);
        }
      }
    }
  } catch {
    // Graceful fallback to local deterministic strategic analysis
  }

  if (!usedExternal) {
    analysis.generatedBy = `${user.name} (Analitik Lokal)`;
  }

  // Merge new RKT items without overwriting user-edited MANUAL or APPROVED activities
  const existingKeys = new Set(
    store.rktActivities
      .filter(a => (a.program || "UMUM") === program)
      .map(a => `${a.indicatorId}::${a.benahiActivity.toLowerCase().trim()}`)
  );
  let rktAdded = 0;
  for (const act of rktToMerge) {
    const key = `${act.indicatorId}::${act.benahiActivity.toLowerCase().trim()}`;
    if (existingKeys.has(key)) continue;
    existingKeys.add(key);
    store.rktActivities.push(act);
    rktAdded++;
  }

  store.aiAnalyses[program] = analysis;
  savePbdStore(store);
  return { analysis, rktAdded, provider: analysis.provider };
}

export function projectRktToRkas(store: PbdStore, program?: PbdProgram | ""): number {
  const existingRktIds = new Set(store.rkasItems.map(r => r.rktActivityId));
  const candidates = store.rktActivities.filter(a => {
    if (!a.needsBudget) return false;
    if (existingRktIds.has(a.id)) return false;
    if (program && (a.program || "UMUM") !== program) return false;
    return true;
  });
  let added = 0;
  for (let idx = 0; idx < candidates.length; idx++) {
    const act = candidates[idx];
    const text = `${act.benahiActivity} ${act.arkasSuggestion || ""}`;
    const stage: "Tahap 1" | "Tahap 2" = idx % 2 === 0 ? "Tahap 1" : "Tahap 2";
    const month = stage === "Tahap 1" ? "Maret" : "Agustus";
    store.rkasItems.push({
      id: `rkas-auto-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      program: act.program || "UMUM",
      rktActivityId: act.id,
      arkasCode: inferArkasCode(text),
      itemName: (act.arkasSuggestion || act.benahiActivity).slice(0, 240),
      month,
      stage,
      volume: 1,
      unit: "Paket",
      unitPrice: 0,
      totalPrice: 0,
      fundingSource: "BOSP Reguler",
      component: inferComponent(text)
    });
    added++;
  }
  if (added > 0) savePbdStore(store);
  return added;
}

function inferArkasCode(text: string): string {
  const t = text.toLowerCase();
  if (/buku|perpustakaan|bacaan|nonteks|referensi/.test(t)) return "02.02.01";
  if (/pelatihan|kompetensi|workshop|kombel|rpp|modul ajar/.test(t)) return "02.06.01";
  if (/kekerasan|perundungan|inklusif|karakter|toleransi/.test(t)) return "03.03.06";
  if (/asesmen|anbk|sulingjar|evaluasi|sumatif/.test(t)) return "03.05.02";
  if (/sarana|prasarana|media|peraga|tik|pemeliharaan/.test(t)) return "05.08.01";
  if (/honor|narasumber/.test(t)) return "07.12.01";
  return "03.03.02";
}

/**
 * Automatically allocates pagu BOSP into RKAS simulation items respecting
 * Permendikdasmen No. 8 Tahun 2025 guardrails:
 *   - Buku: min 10%
 *   - Sarpras: max 20%
 *   - Honor: max 40%
 *   - Operasional: balanced remainder across priority activities
 */
export function autoBudgetRkas(store: PbdStore, program?: PbdProgram | ""): { updated: number; totalAllocated: number } {
  const pagu = (store.paguReguler || 0) + (store.paguKinerja || 0);
  if (pagu <= 0) {
    throw new Error("Atur Pagu BOSP Reguler/Kinerja terlebih dahulu pada tab Ringkasan.");
  }

  // First ensure every budget-needing RKT item has at least one RKAS line item
  projectRktToRkas(store, program);

  const targets = store.rkasItems.filter(r => {
    if (!program) return true;
    const rkt = store.rktActivities.find(a => a.id === r.rktActivityId);
    return (r.program || rkt?.program || "UMUM") === program;
  });
  if (!targets.length) {
    throw new Error("Belum ada kegiatan RKT berstatus Perlu Biaya untuk disimulasikan ke RKAS.");
  }

  // Group target items by BOSP component
  const groups: Record<BospComponent, PbdRkasItem[]> = {
    Buku: [],
    Sarpras: [],
    Honor: [],
    Operasional: []
  };
  for (const item of targets) {
    const c: BospComponent = item.component || inferComponent(item.itemName);
    item.component = c;
    groups[c].push(item);
  }

  // Target shares aligned with Permendikdasmen 8/2025 (total <= 100%)
  const shares: Record<BospComponent, number> = {
    Buku: groups.Buku.length ? 0.15 : 0,
    Sarpras: groups.Sarpras.length ? 0.18 : 0,
    Honor: groups.Honor.length ? 0.25 : 0,
    Operasional: 0
  };
  const usedShare = shares.Buku + shares.Sarpras + shares.Honor;
  if (groups.Operasional.length) {
    shares.Operasional = Math.max(0.15, 1 - usedShare);
  } else if (usedShare > 0) {
    // Re-normalize while capping Sarpras <= 20% and Honor <= 40%
    const remaining = Math.max(0, 1 - usedShare);
    if (groups.Buku.length) shares.Buku += remaining;
    else if (groups.Honor.length) shares.Honor = Math.min(0.4, shares.Honor + remaining);
    else if (groups.Sarpras.length) shares.Sarpras = Math.min(0.2, shares.Sarpras + remaining);
  }

  let totalAllocated = 0;
  let updated = 0;
  const stageMonths: Record<"Tahap 1" | "Tahap 2", string[]> = {
    "Tahap 1": ["Februari", "Maret", "April", "Mei"],
    "Tahap 2": ["Juli", "Agustus", "September", "Oktober"]
  };

  for (const comp of ["Buku", "Sarpras", "Honor", "Operasional"] as BospComponent[]) {
    const list = groups[comp];
    if (!list.length) continue;
    const compBudget = Math.floor(pagu * shares[comp]);
    const perItem = Math.max(0, Math.floor((compBudget / list.length) / 50000) * 50000);
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      const vol = item.volume > 0 ? item.volume : 1;
      const alloc = i === list.length - 1 ? Math.max(0, compBudget - perItem * (list.length - 1)) : perItem;
      const roundedAlloc = Math.floor(alloc / 1000) * 1000;
      const unitPrice = Math.round(roundedAlloc / vol);
      item.unitPrice = unitPrice;
      item.totalPrice = Math.round(unitPrice * vol);
      if (!item.arkasCode) item.arkasCode = inferArkasCode(item.itemName);
      if (!item.stage) item.stage = i % 2 === 0 ? "Tahap 1" : "Tahap 2";
      if (!item.month) item.month = stageMonths[item.stage][i % stageMonths[item.stage].length];
      totalAllocated += item.totalPrice;
      updated++;
    }
  }

  savePbdStore(store);
  return { updated, totalAllocated };
}

export function recordYearlySnapshot(store: PbdStore, program: PbdProgram, year: string, indicators: PbdIndicator[]) {
  const measured = indicators.filter(i => i.spectrum !== "Tidak Tersedia" && i.score !== null);
  const avgScore = measured.length
    ? Math.round((measured.reduce((s, i) => s + (i.score || 0), 0) / measured.length) * 100) / 100
    : null;
  const record: PbdYearRecord = {
    program,
    year,
    recordedAt: new Date().toISOString(),
    avgScore,
    measuredCount: measured.length,
    naCount: indicators.length - measured.length,
    items: indicators.map(i => ({
      code: i.code,
      name: i.name,
      score: i.score,
      prevScore: i.prevScore,
      spectrum: i.spectrum
    }))
  };
  const rest = store.yearlyHistory.filter(h => !(h.program === program && h.year === year));
  store.yearlyHistory = [record, ...rest].sort((a, b) => b.year.localeCompare(a.year));
}

export interface PbdComparisonRow {
  code: string;
  name: string;
  program: PbdProgram;
  prevScore: number | null;
  currScore: number | null;
  delta: number | null;
  trend: "Naik" | "Turun" | "Stabil" | "Baru";
  spectrum: PbdSpectrum;
  isPriority: boolean;
  rktCount: number;
}

export function buildYearComparison(store: PbdStore, program?: PbdProgram | ""): {
  avgCurr: number | null;
  avgPrev: number | null;
  avgDelta: number | null;
  upCount: number;
  downCount: number;
  stableCount: number;
  newCount: number;
  rows: PbdComparisonRow[];
  chartRows: PbdComparisonRow[];
  yearLabelCurr: string;
  yearLabelPrev: string;
} {
  const scoped = program
    ? store.indicators.filter(i => (i.program || "UMUM") === program)
    : store.indicators;
  const rktCountByInd = new Map<string, number>();
  for (const a of store.rktActivities) {
    rktCountByInd.set(a.indicatorId, (rktCountByInd.get(a.indicatorId) || 0) + 1);
  }

  const rows: PbdComparisonRow[] = scoped
    .filter(i => i.score !== null || i.prevScore !== null)
    .map(i => {
      const delta = i.delta !== null
        ? i.delta
        : i.score !== null && i.prevScore !== null
          ? Math.round((i.score - i.prevScore) * 100) / 100
          : null;
      const trend: PbdComparisonRow["trend"] =
        delta === null ? "Baru" : delta > 0.05 ? "Naik" : delta < -0.05 ? "Turun" : "Stabil";
      return {
        code: i.code,
        name: i.name,
        program: i.program || "UMUM",
        prevScore: i.prevScore,
        currScore: i.score,
        delta,
        trend,
        spectrum: i.spectrum,
        isPriority: i.isPriority,
        rktCount: rktCountByInd.get(i.id) || 0
      };
    })
    .sort((a, b) => (a.isPriority === b.isPriority ? (a.delta ?? 999) - (b.delta ?? 999) : a.isPriority ? -1 : 1));

  const both = rows.filter(r => r.currScore !== null && r.prevScore !== null);
  const avgCurr = both.length ? Math.round((both.reduce((s, r) => s + (r.currScore || 0), 0) / both.length) * 100) / 100 : null;
  const avgPrev = both.length ? Math.round((both.reduce((s, r) => s + (r.prevScore || 0), 0) / both.length) * 100) / 100 : null;
  const avgDelta = avgCurr !== null && avgPrev !== null ? Math.round((avgCurr - avgPrev) * 100) / 100 : null;

  const upCount = rows.filter(r => r.trend === "Naik").length;
  const downCount = rows.filter(r => r.trend === "Turun").length;
  const stableCount = rows.filter(r => r.trend === "Stabil").length;
  const newCount = rows.filter(r => r.trend === "Baru").length;

  const keyCodes = ["A.1", "A.2", "A.3", "D.1", "D.2", "D.3", "D.4", "D.6", "D.8", "D.10", "E.1", "E.5"];
  const chartRows = rows
    .filter(r => r.currScore !== null && r.prevScore !== null && (keyCodes.includes(r.code) || r.isPriority))
    .slice(0, 10);

  const currYearNum = Number(scoped[0]?.year || store.year) || new Date().getFullYear();
  return {
    avgCurr,
    avgPrev,
    avgDelta,
    upCount,
    downCount,
    stableCount,
    newCount,
    rows,
    chartRows,
    yearLabelCurr: String(currYearNum),
    yearLabelPrev: String(currYearNum - 1)
  };
}

export const indicatorInputSchema = z.object({
  id: z.string().optional(),
  program: z.enum(["A", "B", "C", "PAUD", "UMUM"]).optional(),
  code: z.string().trim().min(1).max(30),
  name: z.string().trim().min(2).max(240),
  score: z.number().min(0).max(100).nullable().optional(),
  prevScore: z.number().min(0).max(100).nullable().optional(),
  spectrum: z.enum(["Merah", "Kuning", "Hijau", "Biru", "Tidak Tersedia"]).optional(),
  quintile: z.number().min(1).max(5).nullable().optional(),
  isPriority: z.boolean().optional(),
  rootCauseLv1: z.string().max(300).optional(),
  rootCauseLv2: z.string().max(300).optional(),
  reflectionNote: z.string().max(1500).optional(),
  sdmReadiness: z.number().min(1).max(5).optional(),
  budgetFeasibility: z.number().min(1).max(5).optional()
});

export const rktInputSchema = z.object({
  id: z.string().optional(),
  program: z.enum(["A", "B", "C", "PAUD", "UMUM"]).optional(),
  indicatorId: z.string().min(1),
  benahiActivity: z.string().trim().min(2).max(300),
  implementationDetail: z.string().max(1500).optional(),
  impactLevel: z.enum(["Tinggi", "Sedang", "Berkelanjutan"]).optional(),
  timeframe: z.string().max(100).optional(),
  responsibleRole: z.string().max(100).optional(),
  successMetric: z.string().max(400).optional(),
  arkasSuggestion: z.string().max(400).optional(),
  needsBudget: z.boolean()
});

export const rkasInputSchema = z.object({
  id: z.string().optional(),
  program: z.enum(["A", "B", "C", "PAUD", "UMUM"]).optional(),
  rktActivityId: z.string().min(1),
  arkasCode: z.string().max(60).optional(),
  itemName: z.string().trim().min(2).max(300),
  month: z.string().max(30).optional(),
  stage: z.enum(["Tahap 1", "Tahap 2"]).optional(),
  volume: z.number().min(0.01).max(100000),
  unit: z.string().trim().min(1).max(40),
  unitPrice: z.number().min(0).max(1_000_000_000),
  fundingSource: z.enum(["BOSP Reguler", "BOSP Kinerja", "Lainnya"]).default("BOSP Reguler"),
  component: z.enum(["Operasional", "Buku", "Sarpras", "Honor"]).default("Operasional")
});

export function auditPbd(user: Account, action: string, detail: string) {
  audit(user.name, `PBD: ${action}`, detail);
}
