"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
  Lock,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Upload,
  Wallet,
  X
} from "lucide-react";
import type {
  PbdImpactLevel,
  PbdIndicator,
  PbdProgram,
  PbdRkasItem,
  PbdRktActivity,
  PbdSpectrum,
  PbdStore
} from "@/lib/pbd";

function getPbdPagu(store: PbdStore | null | undefined, program?: string | null, year?: string | null) {
  if (!store) return { paguReguler: 0, paguKinerja: 0 };
  const map = store.paguByScope || {};
  const y = String(year || store.year || "").trim();
  const p = program && program !== "ALL" ? String(program).trim().toUpperCase() : "ALL";
  const exact = map[`${p}:${y}`];
  if (exact) return { paguReguler: exact.paguReguler || 0, paguKinerja: exact.paguKinerja || 0 };
  const yearGlobal = map[`ALL:${y}`];
  if (yearGlobal) return { paguReguler: yearGlobal.paguReguler || 0, paguKinerja: yearGlobal.paguKinerja || 0 };
  if (Object.keys(map).length === 0 && y === String(store.year || "").trim()) {
    return { paguReguler: store.paguReguler || 0, paguKinerja: store.paguKinerja || 0 };
  }
  return { paguReguler: 0, paguKinerja: 0 };
}
import type { Account, Institution } from "@/lib/types";
import {
  ARKAS_REF_CATALOG,
  PBD_MONTHS,
  buildPbdDocumentHtml,
  buildPbdSingleReportHtml,
  type PbdCoverTheme,
  type PbdMargins,
  type PbdPaperSize,
  type PbdSignInfo
} from "@/lib/pbd-print";
import { PbdMarginRuler } from "./pbd-margin-ruler";

type PbdTab = "overview" | "irb" | "rkt" | "rkas" | "laporan" | "dokumen" | "trend" | "archive";
type ReportSubTab = "analisis" | "rkjm" | "rkt" | "arkas" | "bulanan";
const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
type UploadProgram = "AUTO" | PbdProgram;

const fmtRp = (n: number) => `Rp${Math.round(n || 0).toLocaleString("id-ID")}`;

const SPECTRUM_BADGE: Record<PbdSpectrum, string> = {
  Merah: "red",
  Kuning: "amber",
  Hijau: "green",
  Biru: "blue",
  "Tidak Tersedia": "neutral"
};

const IMPACT_BADGE: Record<PbdImpactLevel, string> = {
  Tinggi: "red",
  Sedang: "amber",
  Berkelanjutan: "green"
};

const PROG_LABEL: Record<PbdProgram, string> = {
  A: "Paket A",
  B: "Paket B",
  C: "Paket C",
  PAUD: "PAUD",
  UMUM: "Umum"
};

const PROG_ORDER: PbdProgram[] = ["A", "B", "C", "PAUD", "UMUM"];
const ALL_SPECTRUMS: PbdSpectrum[] = ["Merah", "Kuning", "Hijau", "Biru", "Tidak Tersedia"];

function friendlyFetchError(e: unknown, fallback: string): string {
  if (e instanceof TypeError && /fetch|network/i.test(e.message)) {
    return "Koneksi ke server terputus saat mengunggah. Pastikan server aktif lalu coba lagi.";
  }
  return e instanceof Error ? e.message : fallback;
}

async function readApiJson(r: Response) {
  const ct = r.headers.get("content-type") || "";
  if (ct.includes("application/json")) return r.json();
  const txt = (await r.text()).trim();
  throw new Error(txt && txt.length < 180 ? txt : `Server mengembalikan respons tidak valid (${r.status}).`);
}

function emptyRktDraft(indicatorId = "") {
  return {
    id: undefined as string | undefined,
    indicatorId,
    benahiActivity: "",
    implementationDetail: "",
    impactLevel: "Tinggi" as PbdImpactLevel,
    timeframe: "Sepanjang Tahun",
    responsibleRole: "Kepala PKBM & Tim Tutor",
    successMetric: "",
    arkasSuggestion: "",
    needsBudget: true
  };
}

export function RaporPendidikanPanel({
  user,
  institution,
  onToast
}: {
  user: Account;
  institution?: Partial<Institution>;
  onToast: (message: string, error?: boolean) => void;
}) {
  const [store, setStore] = useState<PbdStore | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [tab, setTab] = useState<PbdTab>("overview");
  const [reportSubTab, setReportSubTab] = useState<ReportSubTab>("bulanan");
  const [signMeta, setSignMeta] = useState({
    committeeName: "",
    committeeRole: "Ketua Komite / Yayasan",
    headName: institution?.head || "",
    headNip: institution?.headNip || "",
    city: institution?.city || "",
    signDate: new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }),
    planYear: String(new Date().getFullYear() + 1),
    paper: "a4" as PbdPaperSize,
    margins: { top: 15, right: 15, bottom: 15, left: 15 } as PbdMargins,
    lineHeight: 1.5,
    paragraphSpacing: 1.5,
    coverTheme: "blue" as PbdCoverTheme,
    coverBadge: "DOKUMEN PERENCANAAN BERBASIS DATA (PBD)",
    coverTitle: "LAPORAN RAPOR PENDIDIKAN,\nRKJM, RKT (RKJP) & RANCANGAN ARKAS",
    coverSubtitle: "",
    coverFooter: "",
    showCoverLogo: true
  });
  const [programFilter, setProgramFilter] = useState<"" | PbdProgram>("");
  const [yearFilter, setYearFilter] = useState<string>("");
  const [baselineYear, setBaselineYear] = useState<string>("");
  const [targetYear, setTargetYear] = useState<string>("");
  const [capacityMode, setCapacityMode] = useState<"auto" | "terbatas" | "menengah" | "memadai">("auto");
  const [sdmLevel, setSdmLevel] = useState<number>(3);
  const [uploadProgram, setUploadProgram] = useState<UploadProgram>("AUTO");
  const [spectrumFilter, setSpectrumFilter] = useState<"" | PbdSpectrum>("");
  const [onlyPriority, setOnlyPriority] = useState(false);
  const [search, setSearch] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const canApprove = ["admin", "kepala"].includes(user.role);

  // Forms
  const [paguYear, setPaguYear] = useState("");
  const [paguReguler, setPaguReguler] = useState("");
  const [paguKinerja, setPaguKinerja] = useState("");
  const [editingInd, setEditingInd] = useState<Partial<PbdIndicator> | null>(null);
  const [rktDraft, setRktDraft] = useState(emptyRktDraft());
  const [showRktForm, setShowRktForm] = useState(false);
  const [showPaguModal, setShowPaguModal] = useState(false);
  const [showRkasModal, setShowRkasModal] = useState(false);
  const [trendFilter, setTrendFilter] = useState<"" | "Naik" | "Turun" | "Stabil" | "Baru">("");
  const [trendSearch, setTrendSearch] = useState("");
  const [trendPage, setTrendPage] = useState(1);
  const [trendPageSize, setTrendPageSize] = useState(15);
  const [rkasDraft, setRkasDraft] = useState({
    id: undefined as string | undefined,
    rktActivityId: "",
    arkasCode: "",
    itemName: "",
    month: "Maret",
    stage: "Tahap 1" as "Tahap 1" | "Tahap 2",
    volume: "1",
    unit: "Paket",
    unitPrice: "0",
    fundingSource: "BOSP Reguler" as "BOSP Reguler" | "BOSP Kinerja" | "Lainnya",
    component: "Operasional" as "Operasional" | "Buku" | "Sarpras" | "Honor"
  });

  async function load() {
    setLoading(true);
    try {
      const r = await fetch("/api/pbd", { cache: "no-store", credentials: "same-origin" });
      const res = await readApiJson(r);
      if (!r.ok) throw new Error(res.error || "Gagal memuat data Rapor Pendidikan.");
      setStore(res.store);
      setPaguYear(res.store.year || "");
      setPaguReguler(String(res.store.paguReguler || 0));
      setPaguKinerja(String(res.store.paguKinerja || 0));
      if (res.store.docSettings) {
        const ds = res.store.docSettings;
        setSignMeta(prev => ({
          ...prev,
          ...(ds.committeeName !== undefined ? { committeeName: ds.committeeName } : {}),
          ...(ds.committeeRole ? { committeeRole: ds.committeeRole } : {}),
          ...(ds.headName ? { headName: ds.headName } : {}),
          ...(ds.headNip !== undefined ? { headNip: ds.headNip } : {}),
          ...(ds.city ? { city: ds.city } : {}),
          ...(ds.signDate ? { signDate: ds.signDate } : {}),
          ...(ds.planYear ? { planYear: ds.planYear } : {}),
          ...(ds.paper ? { paper: ds.paper } : {}),
          ...(ds.margins ? { margins: ds.margins } : {}),
          ...(ds.lineHeight ? { lineHeight: ds.lineHeight } : {}),
          ...(ds.paragraphSpacing ? { paragraphSpacing: ds.paragraphSpacing } : {}),
          ...(ds.coverTheme ? { coverTheme: ds.coverTheme } : {}),
          ...(ds.coverBadge !== undefined ? { coverBadge: ds.coverBadge } : {}),
          ...(ds.coverTitle !== undefined ? { coverTitle: ds.coverTitle } : {}),
          ...(ds.coverSubtitle !== undefined ? { coverSubtitle: ds.coverSubtitle } : {}),
          ...(ds.coverFooter !== undefined ? { coverFooter: ds.coverFooter } : {}),
          ...(ds.showCoverLogo !== undefined ? { showCoverLogo: ds.showCoverLogo } : {})
        }));
      }
    } catch (e) {
      onToast(friendlyFetchError(e, "Gagal memuat data PBD."), true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function postPbd(payload: Record<string, unknown>, okMsg?: string) {
    setBusy(true);
    try {
      const r = await fetch("/api/pbd", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const res = await readApiJson(r);
      if (!r.ok) throw new Error(res.error || "Aksi gagal disimpan.");
      setStore(res.store);
      if (okMsg) onToast(okMsg);
      return res;
    } catch (e) {
      onToast(friendlyFetchError(e, "Gagal menyimpan."), true);
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function handleUploadExcel(file?: File) {
    if (!file) return;
    if (!/\.xlsx?$/i.test(file.name)) {
      onToast("Format berkas harus Excel (.xlsx atau .xls).", true);
      return;
    }
    if (file.size === 0) {
      onToast("Berkas Excel kosong.", true);
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      onToast("Ukuran berkas maksimal 15 MB.", true);
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.set("file", file);
      if (uploadProgram !== "AUTO") fd.set("program", uploadProgram);
      const r = await fetch("/api/pbd", {
        method: "POST",
        credentials: "same-origin",
        body: fd
      });
      const res = await readApiJson(r);
      if (!r.ok) throw new Error(res.error || "Gagal mem-parsing berkas Excel.");
      setStore(res.store);
      setPaguYear(res.store.year || "");
      if (res.program) setProgramFilter(res.program as PbdProgram);
      setSpectrumFilter("");
      setOnlyPriority(false);
      onToast(
        `Berhasil mengimpor ${res.indicatorCount} indikator ${res.programLabel || ""} (${res.year || ""}) & menyusun ${res.autoRktCount || 0} draf RKT/RKJP otomatis.`
      );
      setTab("overview");
    } catch (e) {
      onToast(friendlyFetchError(e, "Gagal mengunggah Excel."), true);
    } finally {
      setBusy(false);
    }
  }

  async function handleAiAnalyze(targetProg: PbdProgram) {
    setAiBusy(true);
    try {
      const r = await fetch("/api/pbd", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "ai-analyze", program: targetProg })
      });
      const res = await readApiJson(r);
      if (!r.ok) throw new Error(res.error || "Gagal menjalankan analisa AI.");
      setStore(res.store);
      const modeLabel = res.provider === "local" ? "Analitik Lokal" : `AI (${res.provider})`;
      onToast(`Analisa ${modeLabel} selesai untuk ${PROG_LABEL[targetProg]} · +${res.rktAdded || 0} kegiatan RKT/RKJP.`);
    } catch (e) {
      onToast(friendlyFetchError(e, "Gagal menjalankan analisa AI."), true);
    } finally {
      setAiBusy(false);
    }
  }

  const programCounts = useMemo(() => {
    const map = new Map<PbdProgram, number>();
    if (!store) return map;
    for (const i of store.indicators) {
      const p: PbdProgram = i.program || "UMUM";
      map.set(p, (map.get(p) || 0) + 1);
    }
    return map;
  }, [store]);

  const availablePrograms = useMemo(
    () => PROG_ORDER.filter(p => (programCounts.get(p) || 0) > 0),
    [programCounts]
  );

  const effectiveProgram: "" | PbdProgram =
    programFilter && (programCounts.get(programFilter) || 0) > 0 ? programFilter : "";

  const activeTargetProgram: PbdProgram =
    effectiveProgram || availablePrograms[0] || "UMUM";

  const currentAnalysis = useMemo(() => {
    if (!store?.aiAnalyses) return null;
    if (effectiveProgram && store.aiAnalyses[effectiveProgram]) return store.aiAnalyses[effectiveProgram];
    if (availablePrograms.length && store.aiAnalyses[availablePrograms[0]]) return store.aiAnalyses[availablePrograms[0]];
    const firstKey = Object.keys(store.aiAnalyses)[0];
    return firstKey ? store.aiAnalyses[firstKey] : null;
  }, [store, effectiveProgram, availablePrograms]);

  const availableYears = useMemo(() => {
    const years = new Set<string>();
    if (!store) return [] as string[];
    const indScope = effectiveProgram
      ? store.indicators.filter(i => (i.program || "UMUM") === effectiveProgram)
      : store.indicators;
    for (const i of indScope) {
      if (i.year) years.add(String(i.year));
      if (i.prevScore !== null && i.year) {
        const py = Number(i.year) - 1;
        if (Number.isFinite(py)) years.add(String(py));
      }
    }
    const histScope = effectiveProgram
      ? (store.yearlyHistory || []).filter(h => h.program === effectiveProgram)
      : (store.yearlyHistory || []);
    for (const h of histScope) {
      if (h.year) years.add(String(h.year));
    }
    for (const key of Object.keys(store.paguByScope || {})) {
      const yr = key.split(":")[1];
      if (yr) years.add(String(yr));
    }
    return [...years].sort((a, b) => b.localeCompare(a));
  }, [store, effectiveProgram]);

  const effectiveYear = yearFilter && availableYears.includes(yearFilter) ? yearFilter : (availableYears[0] || "");

  const scoped = useMemo(() => {
    if (!store) return { indicators: [], rkt: [], rkas: [] };
    const indById = new Map(store.indicators.map(i => [i.id, i]));
    const baseIndicators = effectiveProgram
      ? store.indicators.filter(i => (i.program || "UMUM") === effectiveProgram)
      : store.indicators;

    let indicators = baseIndicators;
    // If user explicitly picked a historical year from yearlyHistory, read that year's snapshot
    if (effectiveYear && baseIndicators.some(i => i.year !== effectiveYear)) {
      const histMatches = (store.yearlyHistory || []).filter(
        h => h.year === effectiveYear && (!effectiveProgram || h.program === effectiveProgram)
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
        // Fallback: synthesize baseline view from prevScore if user picked Y-1
        const nextY = String(Number(effectiveYear) + 1);
        const fromNext = baseIndicators.filter(i => i.year === nextY && i.prevScore !== null);
        if (fromNext.length > 0) {
          indicators = fromNext.map(i => ({
            ...i,
            year: effectiveYear,
            score: i.prevScore,
            scoreDisplay: i.prevScore !== null ? String(i.prevScore) : "",
            prevScore: null,
            delta: null,
            scoreNote: `Data referensi tahun ${effectiveYear} dari laporan ${nextY}`
          }));
        }
      }
    }

    const rkt = effectiveProgram
      ? store.rktActivities.filter(a => (a.program || indById.get(a.indicatorId)?.program || "UMUM") === effectiveProgram)
      : store.rktActivities;
    const rktById = new Map(store.rktActivities.map(a => [a.id, a]));
    const rkas = effectiveProgram
      ? store.rkasItems.filter(r => {
          const act = rktById.get(r.rktActivityId);
          const prog = r.program || act?.program || indById.get(act?.indicatorId || "")?.program || "UMUM";
          return prog === effectiveProgram;
        })
      : store.rkasItems;
    return { indicators, rkt, rkas };
  }, [store, effectiveProgram, effectiveYear]);

  const activePagu = useMemo(
    () => getPbdPagu(store, effectiveProgram || "ALL", effectiveYear),
    [store, effectiveProgram, effectiveYear]
  );

  useEffect(() => {
    setPaguYear(effectiveYear || store?.year || "");
    setPaguReguler(String(activePagu.paguReguler || 0));
    setPaguKinerja(String(activePagu.paguKinerja || 0));
  }, [effectiveProgram, effectiveYear, activePagu.paguReguler, activePagu.paguKinerja, store?.year]);

  const metrics = useMemo(() => {
    if (!store) return null;
    const total = scoped.indicators.length;
    const counts: Record<PbdSpectrum, number> = { Merah: 0, Kuning: 0, Hijau: 0, Biru: 0, "Tidak Tersedia": 0 };
    for (const i of scoped.indicators) counts[i.spectrum] = (counts[i.spectrum] || 0) + 1;
    const measured = total - counts["Tidak Tersedia"];
    const priorityCount = scoped.indicators.filter(i => i.isPriority).length;
    const rktBudget = scoped.rkt.filter(a => a.needsBudget);
    const rktNonBudget = scoped.rkt.filter(a => !a.needsBudget);
    const paguTotal = (activePagu.paguReguler || 0) + (activePagu.paguKinerja || 0);
    const rkasTotal = scoped.rkas.reduce((s, r) => s + r.totalPrice, 0);
    const overBudget = paguTotal > 0 && rkasTotal > paguTotal;
    const remaining = paguTotal - rkasTotal;
    const byComp = { Buku: 0, Sarpras: 0, Honor: 0, Operasional: 0 };
    for (const r of scoped.rkas) {
      const c = r.component || "Operasional";
      byComp[c] = (byComp[c] || 0) + r.totalPrice;
    }
    const basePagu = activePagu.paguReguler || paguTotal;
    const pctBuku = basePagu > 0 ? Math.round((byComp.Buku / basePagu) * 1000) / 10 : 0;
    const pctSarpras = basePagu > 0 ? Math.round((byComp.Sarpras / basePagu) * 1000) / 10 : 0;
    const pctHonor = basePagu > 0 ? Math.round((byComp.Honor / basePagu) * 1000) / 10 : 0;
    const pctTotal = paguTotal > 0 ? Math.round((rkasTotal / paguTotal) * 1000) / 10 : 0;
    const tahap1Total = scoped.rkas.filter(r => (r.stage || "Tahap 1") === "Tahap 1").reduce((sum, r) => sum + r.totalPrice, 0);
    const tahap2Total = scoped.rkas.filter(r => r.stage === "Tahap 2").reduce((sum, r) => sum + r.totalPrice, 0);
    const halfPagu = paguTotal > 0 ? paguTotal / 2 : 0;
    return { total, measured, counts, priorityCount, rktBudget, rktNonBudget, paguTotal, rkasTotal, overBudget, remaining, byComp, basePagu, pctBuku, pctSarpras, pctHonor, pctTotal, tahap1Total, tahap2Total, halfPagu };
  }, [store, scoped, activePagu]);

  const comparison = useMemo(() => {
    const currY = targetYear && availableYears.includes(targetYear)
      ? targetYear
      : (availableYears[0] || String(store?.year || new Date().getFullYear()));
    const prevY = baselineYear && availableYears.includes(baselineYear) && baselineYear !== currY
      ? baselineYear
      : (availableYears.find(y => y !== currY) || String((Number(currY) || new Date().getFullYear()) - 1));

    const rktCountByInd = new Map<string, number>();
    if (store) {
      for (const a of store.rktActivities) rktCountByInd.set(a.indicatorId, (rktCountByInd.get(a.indicatorId) || 0) + 1);
    }

    const getYearMap = (yr: string) => {
      const m = new Map<string, { code: string; name: string; program: PbdProgram; score: number | null; prevScore: number | null; spectrum: PbdSpectrum; isPriority: boolean; id: string }>();
      if (!store) return m;
      const hist = (store.yearlyHistory || []).filter(h => h.year === yr && (!effectiveProgram || h.program === effectiveProgram));
      for (const h of hist) {
        for (const it of h.items) {
          m.set(`${h.program}::${it.code}`, {
            id: `ind-${h.program.toLowerCase()}-${it.code.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
            code: it.code,
            name: it.name,
            program: h.program,
            score: it.score,
            prevScore: it.prevScore,
            spectrum: it.spectrum,
            isPriority: ["A.1", "A.2", "A.3", "D.1", "D.4", "D.8", "E.1"].includes(it.code)
          });
        }
      }
      const curInds = (effectiveProgram ? store.indicators.filter(i => (i.program || "UMUM") === effectiveProgram) : store.indicators)
        .filter(i => i.year === yr);
      for (const i of curInds) {
        m.set(`${i.program || "UMUM"}::${i.code}`, {
          id: i.id,
          code: i.code,
          name: i.name,
          program: i.program || "UMUM",
          score: i.score,
          prevScore: i.prevScore,
          spectrum: i.spectrum,
          isPriority: i.isPriority
        });
      }
      return m;
    };

    const currMap = getYearMap(currY);
    const prevMap = getYearMap(prevY);
    const allKeys = new Set([...currMap.keys(), ...prevMap.keys()]);

    const rows = [...allKeys]
      .map(key => {
        const c = currMap.get(key);
        const p = prevMap.get(key);
        const ref = c || p!;
        const currScore = c ? c.score : null;
        const prevScore = p && p.score !== null
          ? p.score
          : c && Number(currY) - 1 === Number(prevY)
            ? c.prevScore
            : null;
        const delta = currScore !== null && prevScore !== null ? Math.round((currScore - prevScore) * 100) / 100 : null;
        const trend: "Naik" | "Turun" | "Stabil" | "Baru" =
          delta === null ? "Baru" : delta > 0.05 ? "Naik" : delta < -0.05 ? "Turun" : "Stabil";
        return {
          id: ref.id,
          code: ref.code,
          name: ref.name,
          program: ref.program,
          prevScore,
          currScore,
          delta,
          trend,
          spectrum: ref.spectrum,
          isPriority: ref.isPriority,
          rktCount: rktCountByInd.get(ref.id) || 0
        };
      })
      .filter(r => r.currScore !== null || r.prevScore !== null)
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
    const chartRows = rows.filter(r => r.currScore !== null && r.prevScore !== null && (keyCodes.includes(r.code) || r.isPriority)).slice(0, 10);

    return { rows, chartRows, avgCurr, avgPrev, avgDelta, upCount, downCount, stableCount, newCount, yearLabelCurr: currY, yearLabelPrev: prevY };
  }, [store, effectiveProgram, availableYears, baselineYear, targetYear]);

  const effectiveCapacity: "terbatas" | "menengah" | "memadai" = useMemo(() => {
    if (capacityMode !== "auto") return capacityMode;
    const pagu = (store?.paguReguler || 0) + (store?.paguKinerja || 0);
    if (pagu === 0 || pagu < 30_000_000) return "terbatas";
    if (pagu < 100_000_000) return "menengah";
    return "memadai";
  }, [capacityMode, store?.paguReguler, store?.paguKinerja]);

  const bestRecommendations = useMemo(() => {
    const lowBudgetOrSdm = effectiveCapacity === "terbatas" || sdmLevel <= 2;
    const candidates = comparison.rows
      .filter(r => r.currScore !== null && (r.trend === "Turun" || r.spectrum === "Merah" || r.spectrum === "Kuning" || r.isPriority))
      .slice(0, 6);
    return candidates.map(r => {
      const needsBudget = !lowBudgetOrSdm && (r.code.startsWith("A.1") || r.code.startsWith("A.2") || r.code.startsWith("E."));
      const effort = lowBudgetOrSdm ? "Ringan (Non-Biaya / Mandiri)" : needsBudget ? "Terukur (Anggaran BOSP)" : "Kolaboratif (Kombel Internal)";
      const actionTitle = r.code.startsWith("A.2")
        ? (lowBudgetOrSdm ? `Klinik Numerasi Kontekstual & Latihan Soal Harian (${r.code})` : `Workshop & Media Numerasi Kontekstual (${r.code})`)
        : r.code.startsWith("A.1")
          ? (lowBudgetOrSdm ? `Pembiasaan Baca 15 Menit & Pojok Baca Mandiri (${r.code})` : `Pengadaan Buku Pengayaan & Penguatan Literasi (${r.code})`)
          : (r.code.startsWith("A.3") || r.code.startsWith("D.19"))
            ? `Jurnal Pembiasaan Karakter & 7 KAIH (${r.code})`
            : `Sesi Refleksi Komunitas Belajar Internal (${r.code})`;
      const reason = r.trend === "Turun" && r.delta !== null
        ? `Turun ${Math.abs(r.delta)} poin dari ${comparison.yearLabelPrev} — perlu intervensi segera.`
        : r.spectrum === "Merah" || r.spectrum === "Kuning"
          ? `Capaian masih ${r.spectrum} — dampak tinggi jika diperbaiki.`
          : `Indikator prioritas nasional untuk menjaga mutu.`;
      return { ...r, actionTitle, reason, effort, needsBudget };
    });
  }, [comparison.rows, comparison.yearLabelPrev, effectiveCapacity, sdmLevel]);

    const filteredIndicators = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scoped.indicators.filter(i => {
      if (onlyPriority && !i.isPriority) return false;
      if (spectrumFilter && i.spectrum !== spectrumFilter) return false;
      if (q && !`${i.code} ${i.name} ${i.rootCauseLv1} ${i.rootCauseLv2} ${i.sourceData || ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [scoped.indicators, onlyPriority, spectrumFilter, search]);

  const exportHref = effectiveProgram ? `/api/pbd?export=arkas&program=${effectiveProgram}` : "/api/pbd?export=arkas";

  const [pdfBusy, setPdfBusy] = useState(false);
  const [pptBusy, setPptBusy] = useState(false);

  async function downloadPbdPpt() {
    if (pptBusy) return;
    setPptBusy(true);
    try {
      const r = await fetch("/api/pbd/ppt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          program: effectiveProgram || "",
          year: effectiveYear || store?.year || "",
          planYear: signMeta.planYear,
          headName: signMeta.headName,
          headNip: signMeta.headNip
        })
      });
      if (!r.ok) {
        const err = await readApiJson(r).catch(() => ({}));
        throw new Error((err as { error?: string }).error || "Gagal membuat file PowerPoint.");
      }
      const blob = await r.blob();
      const cd = r.headers.get("content-disposition") || "";
      const match = cd.match(/filename="([^"]+)"/i);
      const fileName = match?.[1] || `presentasi-pbd-${signMeta.planYear}.pptx`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onToast(`Presentasi PPT diunduh: ${fileName}`);
    } catch (e) {
      onToast(friendlyFetchError(e, "Gagal mengunduh PPT Dokumen PBD."), true);
    } finally {
      setPptBusy(false);
    }
  }

  async function saveDocSettings(silent = false) {
    return postPbd(
      { action: "save-doc-settings", ...signMeta },
      silent ? undefined : "Pengaturan dokumen PBD disimpan."
    );
  }

  async function downloadPbdPdf() {
    if (pdfBusy) return;
    setPdfBusy(true);
    try {
      await fetch("/api/pbd", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save-doc-settings", ...signMeta })
      }).catch(() => {});
      const r = await fetch("/api/pbd/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          program: effectiveProgram || "",
          year: effectiveYear || store?.year || "",
          paper: signMeta.paper,
          margins: signMeta.margins,
          lineHeight: signMeta.lineHeight,
          paragraphSpacing: signMeta.paragraphSpacing,
          coverTheme: signMeta.coverTheme,
          coverBadge: signMeta.coverBadge,
          coverTitle: signMeta.coverTitle,
          coverSubtitle: signMeta.coverSubtitle,
          coverFooter: signMeta.coverFooter,
          showCoverLogo: signMeta.showCoverLogo,
          planYear: signMeta.planYear,
          city: signMeta.city,
          signDate: signMeta.signDate,
          headName: signMeta.headName,
          headNip: signMeta.headNip,
          committeeRole: signMeta.committeeRole,
          committeeName: signMeta.committeeName
        })
      });
      if (!r.ok) {
        const err = await readApiJson(r).catch(() => ({}));
        throw new Error((err as { error?: string }).error || "Gagal membuat file PDF.");
      }
      const blob = await r.blob();
      const cd = r.headers.get("content-disposition") || "";
      const match = cd.match(/filename="([^"]+)"/i);
      const fileName = match?.[1] || `dokumen-pbd-${signMeta.planYear}.pdf`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onToast(`Dokumen PDF diunduh: ${fileName}`);
    } catch (e) {
      onToast(friendlyFetchError(e, "Gagal mengunduh PDF Dokumen PBD."), true);
    } finally {
      setPdfBusy(false);
    }
  }

  function openPrintHtml(html: string, autoPrint = false) {
    const win = window.open("", "_blank", "width=980,height=760");
    if (!win) {
      onToast("Pop-up diblokir browser. Izinkan pop-up untuk mencetak PDF.", true);
      return;
    }
    const content = autoPrint
      ? html.replace("</body>", `<script>window.addEventListener("load",function(){setTimeout(function(){window.print();},180);});</script></body>`)
      : html;
    win.document.open();
    win.document.write(content);
    win.document.close();
  }

  function currentSignInfo(): PbdSignInfo {
    return {
      schoolName: store?.schoolName || institution?.name || "PKBM",
      npsn: store?.npsn || institution?.npsn || "",
      address: institution?.address || "",
      city: signMeta.city || institution?.city || "",
      headName: signMeta.headName || institution?.head || "",
      headNip: signMeta.headNip || institution?.headNip || "",
      committeeName: signMeta.committeeName || "",
      committeeRole: signMeta.committeeRole || "Ketua Komite / Yayasan",
      signDate: signMeta.signDate || "",
      planYear: signMeta.planYear || String((Number(effectiveYear || store?.year) || 2026) + 1),
      reportYear: effectiveYear || store?.year || String(new Date().getFullYear()),
      programLabel: effectiveProgram ? PROG_LABEL[effectiveProgram] : "Semua Paket",
      paper: signMeta.paper || "a4",
      logo: institution?.logo,
      margins: signMeta.margins,
      lineHeight: signMeta.lineHeight,
      paragraphSpacing: signMeta.paragraphSpacing,
      coverTheme: signMeta.coverTheme,
      coverBadge: signMeta.coverBadge,
      coverTitle: signMeta.coverTitle,
      coverSubtitle: signMeta.coverSubtitle,
      coverFooter: signMeta.coverFooter,
      showCoverLogo: signMeta.showCoverLogo
    };
  }

  function openEditRkt(act: PbdRktActivity) {
    setRktDraft({
      id: act.id,
      indicatorId: act.indicatorId,
      benahiActivity: act.benahiActivity,
      implementationDetail: act.implementationDetail || "",
      impactLevel: act.impactLevel || "Tinggi",
      timeframe: act.timeframe || "Sepanjang Tahun",
      responsibleRole: act.responsibleRole || "Kepala PKBM & Tutor",
      successMetric: act.successMetric || "",
      arkasSuggestion: act.arkasSuggestion || "",
      needsBudget: act.needsBudget
    });
    setShowRktForm(true);
  }

  function openEditRkas(item: PbdRkasItem) {
    setRkasDraft({
      id: item.id,
      rktActivityId: item.rktActivityId,
      arkasCode: item.arkasCode || "",
      itemName: item.itemName,
      month: item.month || "Maret",
      stage: item.stage || "Tahap 1",
      volume: String(item.volume),
      unit: item.unit,
      unitPrice: String(item.unitPrice),
      fundingSource: item.fundingSource,
      component: item.component || "Operasional"
    });
    setShowRkasModal(true);
  }

  if (loading || !store || !metrics) {
    return (
      <section className="card padded">
        <p className="muted">Memuat modul Rapor Pendidikan (PBD)…</p>
      </section>
    );
  }

  return (
    <div className="adm-root">
      <input
        ref={fileRef}
        type="file"
        hidden
        accept=".xlsx,.xls"
        onChange={e => { void handleUploadExcel(e.target.files?.[0]); e.target.value = ""; }}
      />

      {/* Compact 2-Tier Header: Actions + Unified Tabs & Filters */}
      <section className="card" style={{ overflow: "hidden" }}>
        <div className="rpt-head" style={{ flexWrap: "wrap", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <strong style={{ fontSize: 15 }}>Rapor Pendidikan (PBD)</strong>
            <span className="count-pill">
              {effectiveYear ? `Tahun ${effectiveYear}` : `Tahun ${store.year}`}
              {effectiveProgram ? ` · ${PROG_LABEL[effectiveProgram]}` : availablePrograms.length ? ` · ${availablePrograms.length} paket` : ""}
            </span>
          </div>
          <div className="button-group" style={{ flexWrap: "wrap" }}>
            <select
              aria-label="Pilih paket saat unggah Excel"
              className="users-size-select"
              value={uploadProgram}
              onChange={e => setUploadProgram(e.target.value as UploadProgram)}
              disabled={busy || aiBusy}
            >
              <option value="AUTO">Paket: Otomatis</option>
              <option value="A">Paket A</option>
              <option value="B">Paket B</option>
              <option value="C">Paket C</option>
              <option value="PAUD">PAUD</option>
            </select>
            <button type="button" className="button tiny secondary" disabled={busy || aiBusy} onClick={() => fileRef.current?.click()}>
              <Upload size={13} />{busy ? "Memproses…" : "Unggah Excel"}
            </button>
            {availablePrograms.length > 0 && (
              <button
                type="button"
                className="button tiny primary"
                disabled={busy || aiBusy}
                onClick={() => void handleAiAnalyze(activeTargetProgram)}
              >
                <Sparkles size={13} />{aiBusy ? "Menganalisa…" : "Analisa AI"}
              </button>
            )}
          </div>
        </div>

        <div className="stu-tabbar" style={{ borderBottom: 0, flexWrap: "wrap", gap: 8 }}>
          <nav className="stu-tabs" role="tablist" aria-label="Modul Rapor Pendidikan PBD">
            <button type="button" role="tab" aria-selected={tab === "overview"} className={tab === "overview" ? "is-active" : ""} onClick={() => setTab("overview")}>
              <TrendingUp size={13} /><span>Ringkasan</span>
            </button>
            <button type="button" role="tab" aria-selected={tab === "irb"} className={tab === "irb" ? "is-active" : ""} onClick={() => setTab("irb")}>
              <ClipboardCheck size={13} /><span>Prioritas</span>
              <span className="stu-tab-count">{metrics.total}</span>
            </button>
            <button type="button" role="tab" aria-selected={tab === "rkt"} className={tab === "rkt" ? "is-active" : ""} onClick={() => setTab("rkt")}>
              <CheckCircle2 size={13} /><span>RKT / RKJP</span>
              <span className="stu-tab-count">{scoped.rkt.length}</span>
            </button>
            <button type="button" role="tab" aria-selected={tab === "rkas"} className={tab === "rkas" ? "is-active" : ""} onClick={() => setTab("rkas")}>
              <Wallet size={13} /><span>ARKAS</span>
              <span className="stu-tab-count">{scoped.rkas.length}</span>
            </button>
            <button type="button" role="tab" aria-selected={tab === "laporan"} className={tab === "laporan" ? "is-active" : ""} onClick={() => setTab("laporan")}>
              <FileText size={13} /><span>Laporan</span>
            </button>
            <button type="button" role="tab" aria-selected={tab === "dokumen"} className={tab === "dokumen" ? "is-active" : ""} onClick={() => setTab("dokumen")}>
              <Printer size={13} /><span>Dokumen PBD</span>
            </button>
            <button type="button" role="tab" aria-selected={tab === "trend"} className={tab === "trend" ? "is-active" : ""} onClick={() => setTab("trend")}>
              <BarChart3 size={13} /><span>Tren</span>
            </button>
            <button type="button" role="tab" aria-selected={tab === "archive"} className={tab === "archive" ? "is-active" : ""} onClick={() => setTab("archive")}>
              <Archive size={13} /><span>Arsip</span>
              <span className="stu-tab-count">{store.snapshots.length}</span>
            </button>
          </nav>

          {availablePrograms.length > 0 && (
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginLeft: "auto", flexWrap: "wrap" }}>
              {availablePrograms.length > 1 && (
                <select
                  aria-label="Filter data berdasarkan paket"
                  className="users-size-select"
                  value={effectiveProgram}
                  onChange={e => setProgramFilter(e.target.value as "" | PbdProgram)}
                >
                  <option value="">Semua Paket ({store.indicators.length})</option>
                  {availablePrograms.map(p => (
                    <option key={p} value={p}>{PROG_LABEL[p]} ({programCounts.get(p) || 0})</option>
                  ))}
                </select>
              )}
              {availableYears.length > 0 && (
                <select
                  aria-label="Filter tahun data Rapor Pendidikan"
                  className="users-size-select"
                  value={effectiveYear}
                  onChange={e => { setYearFilter(e.target.value); setTargetYear(e.target.value); }}
                >
                  {availableYears.map(y => (
                    <option key={y} value={y}>Tahun {y}</option>
                  ))}
                </select>
              )}
            </div>
          )}
        </div>
      </section>

      {/* TAB 1: RINGKASAN */}
      {tab === "overview" && (
        <div className="adm-panel">
          <section className="adm-kpi-grid td-kpi-4">
            <article className="adm-kpi">
              <div className="adm-kpi-top"><span>Indikator Terimpor</span><span className="adm-kpi-ic blue"><FileSpreadsheet size={14} /></span></div>
              <strong className="adm-kpi-val">{metrics.total}</strong>
              <small className="adm-kpi-sub">Terukur: {metrics.measured} · Prioritas: {metrics.priorityCount}</small>
            </article>
            <article className="adm-kpi">
              <div className="adm-kpi-top"><span>Rencana RKT / RKJP</span><span className="adm-kpi-ic purple"><CheckCircle2 size={14} /></span></div>
              <strong className="adm-kpi-val">{scoped.rkt.length}</strong>
              <small className="adm-kpi-sub">{metrics.rktNonBudget.length} non-biaya · {metrics.rktBudget.length} berbiaya</small>
            </article>
            <article className="adm-kpi tone-green">
              <div className="adm-kpi-top">
                <span>Pagu BOSP</span>
                <button
                  type="button"
                  className="text-button"
                  style={{ fontSize: 11, padding: 0, fontWeight: 700 }}
                  onClick={() => setShowPaguModal(true)}
                >
                  Atur Pagu
                </button>
              </div>
              <strong className="adm-kpi-val" style={{ fontSize: 18 }}>{fmtRp(metrics.paguTotal)}</strong>
              <small className="adm-kpi-sub">{effectiveProgram ? PROG_LABEL[effectiveProgram] : "Semua Paket"} · Tahun {effectiveYear || store.year}</small>
            </article>
            <article className="adm-kpi">
              <div className="adm-kpi-top"><span>Simulasi RKAS</span><span className={`adm-kpi-ic ${metrics.overBudget ? "amber" : "teal"}`}><Wallet size={14} /></span></div>
              <strong className="adm-kpi-val" style={{ fontSize: 18, color: metrics.overBudget ? "#dc2626" : undefined }}>{fmtRp(metrics.rkasTotal)}</strong>
              <small className="adm-kpi-sub">
                {metrics.paguTotal > 0 ? (metrics.overBudget ? `Defisit ${fmtRp(Math.abs(metrics.remaining))}` : `Sisa ${fmtRp(metrics.remaining)}`) : "Atur pagu di bawah"}
              </small>
            </article>
          </section>

          {/* EXECUTIVE DECISION SUPPORT PANEL */}
          {(() => {
            const weightedSum =
              metrics.counts.Biru * 100 +
              metrics.counts.Hijau * 80 +
              metrics.counts.Kuning * 55 +
              metrics.counts.Merah * 25;
            const healthScore = metrics.measured > 0 ? Math.round(weightedSum / metrics.measured) : 0;
            const healthLabel =
              metrics.measured === 0
                ? "Belum Ada Data"
                : healthScore >= 85
                  ? "Sangat Baik"
                  : healthScore >= 70
                    ? "Baik"
                    : healthScore >= 50
                      ? "Cukup"
                      : "Perlu Intervensi";
            const healthTone =
              metrics.measured === 0 ? "neutral" : healthScore >= 85 ? "blue" : healthScore >= 70 ? "green" : healthScore >= 50 ? "amber" : "red";

            const urgentIndicators = scoped.indicators
              .filter(i => i.spectrum === "Merah" || i.spectrum === "Kuning")
              .sort((a, b) => (a.spectrum === b.spectrum ? (a.score ?? 0) - (b.score ?? 0) : a.spectrum === "Merah" ? -1 : 1))
              .slice(0, 5);

            const rktLinkedIds = new Set(scoped.rkt.map(a => a.indicatorId));
            const uncoveredUrgent = scoped.indicators.filter(
              i => (i.spectrum === "Merah" || i.spectrum === "Kuning") && !rktLinkedIds.has(i.id)
            ).length;

            const compList = [
              { label: "Buku & Perpustakaan", value: metrics.byComp.Buku, pct: metrics.pctBuku, color: "#005bbf" },
              { label: "Sarana & Prasarana", value: metrics.byComp.Sarpras, pct: metrics.pctSarpras, color: "#0f766e" },
              { label: "Honorarium", value: metrics.byComp.Honor, pct: metrics.pctHonor, color: "#7c3aed" },
              {
                label: "Operasional & Mutu",
                value: metrics.byComp.Operasional,
                pct: metrics.basePagu > 0 ? Math.round((metrics.byComp.Operasional / metrics.basePagu) * 1000) / 10 : 0,
                color: "#d97706"
              }
            ];

            const recs: { text: string; tone: "ok" | "warn" | "info"; action?: () => void; cta?: string }[] = [];
            if (metrics.paguTotal === 0) {
              recs.push({ text: `Pagu BOSP ${effectiveProgram ? PROG_LABEL[effectiveProgram] : "Semua Paket"} Tahun ${effectiveYear || store.year} belum ditetapkan.` , tone: "warn" });
            } else if (metrics.overBudget) {
              recs.push({ text: `Simulasi RKAS melebihi pagu sebesar ${fmtRp(Math.abs(metrics.remaining))}. Kurangi atau geser belanja non-prioritas.`, tone: "warn", action: () => setTab("rkas"), cta: "Tinjau RKAS" });
            } else {
              recs.push({ text: `Serapan simulasi RKAS ${metrics.pctTotal}% dari pagu (sisa ${fmtRp(metrics.remaining)}).`, tone: "ok" });
            }
            if (uncoveredUrgent > 0) {
              recs.push({ text: `${uncoveredUrgent} indikator Merah/Kuning belum memiliki kegiatan benahi di RKT.`, tone: "warn", action: () => setTab("rkt"), cta: "Susun RKT" });
            } else if (metrics.measured > 0) {
              recs.push({ text: "Seluruh indikator prioritas sudah tercakup dalam rencana RKT / RKJP.", tone: "ok" });
            }
            if (metrics.pctHonor > 50) {
              recs.push({ text: `Proporsi Honorarium (${metrics.pctHonor}%) melebihi batas acuan 50% BOP Kesetaraan.`, tone: "warn", action: () => setTab("rkas"), cta: "Cek Proporsi" });
            }

            return (
              <section className="adm-two-col">
                <article className="card">
                  <div className="card-heading">
                    <div>
                      <h2>Indeks Mutu &amp; Prioritas Keputusan</h2>
                      <p>Daftar indikator yang perlu didahulukan dalam RKT.</p>
                    </div>
                    <span className={`badge ${healthTone}`}>{healthLabel}{metrics.measured > 0 ? ` · ${healthScore}` : ""}</span>
                  </div>
                  <div style={{ padding: "0 15px 14px", display: "grid", gap: 8 }}>
                    {urgentIndicators.length ? urgentIndicators.map(ind => {
                      const covered = rktLinkedIds.has(ind.id);
                      return (
                        <div key={ind.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "8px 10px", borderRadius: 10, background: "var(--surface-alt)", border: "1px solid var(--border)" }}>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                              <strong style={{ fontSize: 12 }}>{ind.code}</strong>
                              <span className={`badge ${SPECTRUM_BADGE[ind.spectrum]}`}>{ind.spectrum}</span>
                              {covered && <span className="badge green">Sudah di RKT</span>}
                            </div>
                            <small className="muted" style={{ display: "block", marginTop: 2 }}>{ind.name}</small>
                          </div>
                          {!covered && (
                            <button type="button" className="button tiny secondary" onClick={() => setTab("rkt")}>
                              Benahi
                            </button>
                          )}
                        </div>
                      );
                    }) : (
                      <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>Tidak ada indikator Merah/Kuning pada filter aktif.</p>
                    )}
                  </div>
                </article>

                <article className="card">
                  <div className="card-heading">
                    <div>
                      <h2>Alokasi ARKAS &amp; Rekomendasi</h2>
                      <p>Proporsi belanja terhadap Pagu Reguler aktif.</p>
                    </div>
                    <button type="button" className="text-button" onClick={() => setTab("rkas")}>Kelola RKAS <ArrowRight size={13} /></button>
                  </div>
                  <div style={{ padding: "0 15px 14px", display: "grid", gap: 10 }}>
                    <div style={{ display: "grid", gap: 8 }}>
                      {compList.map(c => (
                        <div key={c.label} style={{ display: "grid", gap: 3 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5 }}>
                            <strong>{c.label}</strong>
                            <span className="muted">{fmtRp(c.value)} ({c.pct}%)</span>
                          </div>
                          <div className="adm-mini-track" style={{ height: 6 }}>
                            <span style={{ width: `${Math.min(100, c.pct)}%`, background: c.color }} />
                          </div>
                        </div>
                      ))}
                    </div>

                    <div style={{ borderTop: "1px solid var(--border)", paddingTop: 8, display: "grid", gap: 6 }}>
                      {recs.map((r, i) => (
                        <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, fontSize: 11.5, padding: "6px 9px", borderRadius: 8, background: r.tone === "warn" ? "var(--amber-bg)" : "var(--green-bg)", color: r.tone === "warn" ? "var(--amber)" : "var(--green)" }}>
                          <span>{r.text}</span>
                          {r.action && r.cta && (
                            <button type="button" className="text-button" style={{ color: "inherit", fontWeight: 700, whiteSpace: "nowrap", padding: 0 }} onClick={r.action}>
                              {r.cta}
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </article>
              </section>
            );
          })()}

          {currentAnalysis && (
            <section className="card">
              <div className="rpt-head" style={{ flexWrap: "wrap", gap: 8 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <strong style={{ fontSize: 13.5 }}>Analisa Strategis {PROG_LABEL[currentAnalysis.program]} ({currentAnalysis.year})</strong>
                  <span className="badge blue" style={{ fontSize: 11 }}>
                    {currentAnalysis.provider === "local" ? "Analitik Lokal" : `AI: ${currentAnalysis.provider}`}
                  </span>
                </div>
                <div className="button-group">
                  <button type="button" className="button tiny secondary" onClick={() => setTab("rkt")}>
                    Lihat RKT / RKJP <ArrowRight size={13} />
                  </button>
                  <button type="button" className="button tiny primary" disabled={aiBusy} onClick={() => void handleAiAnalyze(currentAnalysis.program)}>
                    <Sparkles size={13} />{aiBusy ? "Menganalisa…" : "Perkuat AI"}
                  </button>
                </div>
              </div>
              <div style={{ padding: "12px 16px 16px", display: "grid", gap: 10 }}>
                <p style={{ margin: 0, fontSize: 13, lineHeight: 1.55 }}>{currentAnalysis.executiveSummary}</p>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 10 }}>
                  <div style={{ background: "var(--surface-alt)", padding: "10px 12px", borderRadius: 10 }}>
                    <strong style={{ fontSize: 12 }}>Fokus Prioritas Utama</strong>
                    <ul style={{ margin: "4px 0 0", paddingLeft: 16, fontSize: 12, display: "grid", gap: 3 }}>
                      {currentAnalysis.strategicFocus.map((s, idx) => <li key={idx}>{s}</li>)}
                    </ul>
                  </div>
                  <div style={{ background: "var(--surface-alt)", padding: "10px 12px", borderRadius: 10 }}>
                    <strong style={{ fontSize: 12 }}>Quick Wins (90 Hari)</strong>
                    <ul style={{ margin: "4px 0 0", paddingLeft: 16, fontSize: 12, display: "grid", gap: 3 }}>
                      {currentAnalysis.quickWins.map((s, idx) => <li key={idx}>{s}</li>)}
                    </ul>
                  </div>
                  <div style={{ background: "var(--surface-alt)", padding: "10px 12px", borderRadius: 10 }}>
                    <strong style={{ fontSize: 12 }}>Tindak Lanjut N/A</strong>
                    <ul style={{ margin: "4px 0 0", paddingLeft: 16, fontSize: 12, display: "grid", gap: 3 }}>
                      {currentAnalysis.naNotes.map((s, idx) => <li key={idx}>{s}</li>)}
                    </ul>
                  </div>
                  <div style={{ background: "var(--surface-alt)", padding: "10px 12px", borderRadius: 10 }}>
                    <strong style={{ fontSize: 12 }}>Keberlanjutan &amp; Dampak</strong>
                    <ul style={{ margin: "4px 0 0", paddingLeft: 16, fontSize: 12, display: "grid", gap: 3 }}>
                      {currentAnalysis.sustainabilitySteps.map((s, idx) => <li key={idx}>{s}</li>)}
                    </ul>
                  </div>
                </div>
              </div>
            </section>
          )}

          {metrics.overBudget && (
            <section className="card adm-attention-card">
              <div className="adm-attention-head">
                <AlertTriangle size={15} />
                <strong>Peringatan Budget Guardrail: Total simulasi RKAS melebihi pagu BOSP sebesar {fmtRp(Math.abs(metrics.remaining))}.</strong>
              </div>
            </section>
          )}

          <div className="adm-two-col">
            <section className="card">
              <div className="card-heading">
                <div>
                  <h2>Spektrum Capaian {effectiveProgram ? PROG_LABEL[effectiveProgram] : "Semua Paket"}</h2>
                  <p>Merah (Kurang) · Kuning (Sedang/Cukup) · Hijau (Baik) · Biru (Sangat Baik)</p>
                </div>
              </div>
              <div style={{ padding: "0 16px 16px", display: "grid", gap: 10 }}>
                {(["Merah", "Kuning", "Hijau", "Biru"] as PbdSpectrum[]).map(sp => {
                  const pct = metrics.measured ? Math.round((metrics.counts[sp] / metrics.measured) * 100) : 0;
                  const color = sp === "Merah" ? "#ef4444" : sp === "Kuning" ? "#f59e0b" : sp === "Hijau" ? "#16a34a" : "#2563eb";
                  return (
                    <div key={sp} className="rom-progress">
                      <div className="rom-progress-head">
                        <span><strong>{sp}</strong> ({metrics.counts[sp]} indikator)</span>
                        <strong>{pct}%</strong>
                      </div>
                      <div className="progress-track" style={{ height: 9 }}>
                        <span style={{ width: `${pct}%`, background: color }} />
                      </div>
                    </div>
                  );
                })}
                {metrics.counts["Tidak Tersedia"] > 0 && (
                  <small className="muted">
                    {metrics.counts["Tidak Tersedia"]} indikator berstatus <em>Tidak Tersedia (N/A)</em> — dipisahkan agar tidak memengaruhi skor prioritas.
                  </small>
                )}
              </div>
            </section>

            <section className="card">
              <div className="card-heading">
                <div>
                  <h2>Pagu BOSP Aktif</h2>
                  <p>{effectiveProgram ? PROG_LABEL[effectiveProgram] : "Semua Paket"} · Tahun {effectiveYear || store.year}</p>
                </div>
                <button type="button" className="button tiny primary" onClick={() => setShowPaguModal(true)}>
                  <Wallet size={13} />Atur Pagu
                </button>
              </div>
              <div style={{ padding: "0 16px 14px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <div style={{ padding: "10px 12px", borderRadius: 10, background: "var(--surface-alt)", border: "1px solid var(--border)" }}>
                  <small className="muted" style={{ display: "block", fontSize: 11 }}>BOSP Reguler</small>
                  <strong style={{ fontSize: 15, fontVariantNumeric: "tabular-nums" }}>{fmtRp(activePagu.paguReguler)}</strong>
                </div>
                <div style={{ padding: "10px 12px", borderRadius: 10, background: "var(--surface-alt)", border: "1px solid var(--border)" }}>
                  <small className="muted" style={{ display: "block", fontSize: 11 }}>BOSP Kinerja</small>
                  <strong style={{ fontSize: 15, fontVariantNumeric: "tabular-nums" }}>{fmtRp(activePagu.paguKinerja)}</strong>
                </div>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: IRB & PRIORITAS */}
      {tab === "irb" && (
        <div className="adm-panel">
          <section className="card" style={{ overflow: "hidden" }}>
            <div className="pts-toolbar">
              <div className="pts-input-left" style={{ flexWrap: "wrap" }}>
                <div className="stu-search">
                  <Search size={14} />
                  <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Cari kode/indikator…" />
                  {search && <button type="button" className="stu-clear-btn" onClick={() => setSearch("")}><X size={12} /></button>}
                </div>
                <div className="adm-seg" role="tablist">
                  <button type="button" className={!spectrumFilter ? "is-active" : ""} onClick={() => setSpectrumFilter("")}>Semua</button>
                  {ALL_SPECTRUMS.map(sp => {
                    const cnt = metrics.counts[sp] || 0;
                    if (!cnt && spectrumFilter !== sp) return null;
                    return (
                      <button key={sp} type="button" className={spectrumFilter === sp ? "is-active" : ""} onClick={() => setSpectrumFilter(sp)}>
                        {sp === "Tidak Tersedia" ? "N/A" : sp} ({cnt})
                      </button>
                    );
                  })}
                </div>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, whiteSpace: "nowrap" }}>
                  <input type="checkbox" checked={onlyPriority} onChange={e => setOnlyPriority(e.target.checked)} />
                  Prioritas saja ({metrics.priorityCount})
                </label>
              </div>
              <button
                type="button"
                className="button tiny primary"
                onClick={() => setEditingInd({
                  program: activeTargetProgram,
                  code: "",
                  name: "",
                  score: null,
                  prevScore: null,
                  sdmReadiness: 3,
                  budgetFeasibility: 3,
                  isPriority: false,
                  rootCauseLv1: "",
                  rootCauseLv2: "",
                  reflectionNote: ""
                })}
              >
                <Plus size={13} />Tambah
              </button>
            </div>

            {editingInd && (
              <form
                className="tch-drawer"
                onSubmit={async e => {
                  e.preventDefault();
                  const ok = await postPbd({ action: "save-indicator", record: editingInd }, "Indikator & refleksi IRB disimpan.");
                  if (ok) setEditingInd(null);
                }}
              >
                <div className="tch-drawer-head">
                  <strong>{editingInd.id ? `Refleksi IRB · ${PROG_LABEL[(editingInd.program || "UMUM") as PbdProgram]} · ${editingInd.code}` : "Tambah Indikator Manual"}</strong>
                  <div className="button-group">
                    {editingInd.id && (
                      <button
                        type="button"
                        className="button tiny secondary"
                        onClick={() => {
                          setRktDraft({
                            ...emptyRktDraft(editingInd.id!),
                            benahiActivity: (editingInd.suggestedBenahi || `Perbaikan ${editingInd.code} ${editingInd.name || ""}`).slice(0, 290),
                            implementationDetail: editingInd.suggestedArkas ? editingInd.suggestedArkas.slice(0, 600) : "",
                            arkasSuggestion: editingInd.suggestedArkas ? editingInd.suggestedArkas.slice(0, 240) : ""
                          });
                          setEditingInd(null);
                          setShowRktForm(true);
                          setTab("rkt");
                        }}
                      >
                        Salin ke RKT
                      </button>
                    )}
                    <button type="button" className="button tiny secondary" onClick={() => setEditingInd(null)}>Batal</button>
                    <button type="submit" className="button tiny primary" disabled={busy}><Check size={13} />Simpan</button>
                  </div>
                </div>
                <div className="tch-drawer-body">
                  <div className="tch-grid-4">
                    <label>Paket
                      <select value={editingInd.program || "UMUM"} onChange={e => setEditingInd(p => ({ ...p, program: e.target.value as PbdProgram }))}>
                        <option value="A">Paket A</option>
                        <option value="B">Paket B</option>
                        <option value="C">Paket C</option>
                        <option value="PAUD">PAUD</option>
                        <option value="UMUM">Umum</option>
                      </select>
                    </label>
                    <label>Kode<input value={editingInd.code || ""} onChange={e => setEditingInd(p => ({ ...p, code: e.target.value }))} placeholder="A.1" required /></label>
                    <label style={{ gridColumn: "span 2" }}>Nama Indikator<input value={editingInd.name || ""} onChange={e => setEditingInd(p => ({ ...p, name: e.target.value }))} required /></label>
                    <label>Skor Kini<input type="number" step="0.01" min={0} max={100} value={editingInd.score ?? ""} onChange={e => setEditingInd(p => ({ ...p, score: e.target.value === "" ? null : Number(e.target.value) }))} /></label>
                    <label>Skor Lalu<input type="number" step="0.01" min={0} max={100} value={editingInd.prevScore ?? ""} onChange={e => setEditingInd(p => ({ ...p, prevScore: e.target.value === "" ? null : Number(e.target.value) }))} /></label>
                    <label>Kesiapan SDM (1–5)<input type="number" min={1} max={5} value={editingInd.sdmReadiness ?? 3} onChange={e => setEditingInd(p => ({ ...p, sdmReadiness: Number(e.target.value) || 3 }))} /></label>
                    <label>Kelayakan Anggaran (1–5)<input type="number" min={1} max={5} value={editingInd.budgetFeasibility ?? 3} onChange={e => setEditingInd(p => ({ ...p, budgetFeasibility: Number(e.target.value) || 3 }))} /></label>
                    <label style={{ display: "inline-flex", alignItems: "center", gap: 6, marginTop: 18 }}>
                      <input type="checkbox" checked={Boolean(editingInd.isPriority)} onChange={e => setEditingInd(p => ({ ...p, isPriority: e.target.checked }))} />
                      Prioritas
                    </label>
                  </div>
                  <div className="tch-grid-2">
                    <label>Akar Masalah Level 1<input value={editingInd.rootCauseLv1 || ""} onChange={e => setEditingInd(p => ({ ...p, rootCauseLv1: e.target.value }))} /></label>
                    <label>Akar Masalah Level 2<input value={editingInd.rootCauseLv2 || ""} onChange={e => setEditingInd(p => ({ ...p, rootCauseLv2: e.target.value }))} /></label>
                  </div>
                  {(editingInd.suggestedBenahi || editingInd.suggestedArkas || editingInd.scoreNote) && (
                    <div className="alert" style={{ fontSize: 12.5 }}>
                      {editingInd.scoreNote && <div><strong>Status Data:</strong> {editingInd.scoreNote}</div>}
                      {editingInd.suggestedBenahi && <div style={{ marginTop: 4 }}><strong>Rekomendasi Benahi:</strong> {editingInd.suggestedBenahi}</div>}
                      {editingInd.suggestedArkas && <div style={{ marginTop: 4 }}><strong>Padanan ARKAS:</strong> {editingInd.suggestedArkas}</div>}
                    </div>
                  )}
                  <label>Catatan Refleksi Lapangan (Override TPMPS/Kepala PKBM)
                    <textarea rows={2} value={editingInd.reflectionNote || ""} onChange={e => setEditingInd(p => ({ ...p, reflectionNote: e.target.value }))} />
                  </label>
                </div>
              </form>
            )}

            {filteredIndicators.length ? (
              <>
                <div className="stu-mobile-list">
                  {filteredIndicators.map(ind => (
                    <div key={ind.id} className="stu-card">
                      <div className="stu-card-main">
                        <div className="stu-card-info">
                          <strong>{ind.code} · {ind.name}</strong>
                          <div className="stu-card-meta">
                            <span>{PROG_LABEL[ind.program || "UMUM"]}</span>
                            <span>·</span>
                            <span>
                              {ind.scoreDisplay || (ind.score !== null ? ind.score : ind.prevScore !== null ? `N/A (Ref ${ind.prevScore})` : "N/A")}
                            </span>
                            {ind.delta !== null && (
                              <>
                                <span>·</span>
                                <span style={{ color: ind.delta >= 0 ? "var(--green)" : "#dc2626" }}>
                                  {ind.delta > 0 ? "+" : ""}{ind.delta}
                                </span>
                              </>
                            )}
                          </div>
                          <div className="stu-card-tags">
                            <span className={`badge ${SPECTRUM_BADGE[ind.spectrum]}`}>{ind.spectrum === "Tidak Tersedia" ? "N/A" : ind.spectrum}</span>
                            {ind.isPriority && <span className="badge blue">Prioritas</span>}
                            {ind.priorityScore > 0 && <span className="muted" style={{ fontSize: 11.5 }}>MCDA {ind.priorityScore.toFixed(1)}</span>}
                          </div>
                        </div>
                      </div>
                      <div className="stu-card-actions">
                        <button type="button" className="button tiny secondary" onClick={() => setEditingInd(ind)}>IRB</button>
                        <button type="button" className="icon-button danger-icon" aria-label={`Hapus ${ind.code}`} onClick={() => void postPbd({ action: "delete-indicator", id: ind.id }, "Indikator dihapus.")}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="stu-desktop-table">
                  <div className="table-scroll">
                    <table className="stu-table">
                      <thead>
                        <tr>
                          <th style={{ width: 84 }}>Kode</th>
                          <th>Indikator &amp; Akar Masalah</th>
                          {!effectiveProgram && <th style={{ width: 82, textAlign: "center" }}>Paket</th>}
                          <th style={{ textAlign: "center", width: 116 }}>Skor (Δ)</th>
                          <th style={{ textAlign: "center", width: 100 }}>Spektrum</th>
                          <th style={{ textAlign: "center", width: 74 }}>MCDA</th>
                          <th style={{ textAlign: "right", width: 104 }}>Aksi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredIndicators.map(ind => (
                          <tr key={ind.id}>
                            <td>
                              <strong>{ind.code}</strong>
                              {ind.isPriority && <small className="cell-sub" style={{ color: "var(--primary)" }}>Prioritas</small>}
                            </td>
                            <td>
                              <strong>{ind.name}</strong>
                              {(ind.rootCauseLv1 || ind.rootCauseLv2) && (
                                <small className="cell-sub">{[ind.rootCauseLv1, ind.rootCauseLv2].filter(Boolean).join(" → ")}</small>
                              )}
                              {!ind.rootCauseLv1 && ind.scoreNote && (
                                <small className="cell-sub">{ind.scoreNote}</small>
                              )}
                            </td>
                            {!effectiveProgram && (
                              <td style={{ textAlign: "center" }}>
                                <span className="badge blue">{PROG_LABEL[ind.program || "UMUM"]}</span>
                              </td>
                            )}
                            <td style={{ textAlign: "center" }}>
                              <strong>{ind.scoreDisplay || (ind.score !== null ? ind.score : "N/A")}</strong>
                              {ind.delta !== null ? (
                                <small className="cell-sub" style={{ color: ind.delta >= 0 ? "var(--green)" : "#dc2626" }}>
                                  {ind.delta >= 0 ? <TrendingUp size={10} /> : <TrendingDown size={10} />} {ind.delta > 0 ? "+" : ""}{ind.delta}
                                </small>
                              ) : ind.score === null && ind.prevScore !== null ? (
                                <small className="cell-sub">Ref: {ind.prevScore}</small>
                              ) : null}
                            </td>
                            <td style={{ textAlign: "center" }}>
                              <span className={`badge ${SPECTRUM_BADGE[ind.spectrum]}`}>{ind.spectrum === "Tidak Tersedia" ? "N/A" : ind.spectrum}</span>
                            </td>
                            <td style={{ textAlign: "center" }}>
                              <strong>{ind.priorityScore > 0 ? ind.priorityScore.toFixed(1) : "—"}</strong>
                            </td>
                            <td style={{ textAlign: "right" }}>
                              <div className="stu-row-actions">
                                <button type="button" className="button tiny secondary" onClick={() => setEditingInd(ind)}>IRB</button>
                                <button type="button" className="icon-button danger-icon" aria-label={`Hapus ${ind.code}`} onClick={() => void postPbd({ action: "delete-indicator", id: ind.id }, "Indikator dihapus.")}>
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            ) : (
              <div className="empty">
                <div className="empty-icon"><FileSpreadsheet size={24} /></div>
                <h3>Belum ada indikator cocok</h3>
                <p>Unggah file Excel resmi unduhan Rapor Pendidikan (.xlsx) atau ubah filter.</p>
                <button type="button" className="button primary" onClick={() => fileRef.current?.click()}><Upload size={14} />Unggah Excel</button>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: RKT / RKJP */}
      {tab === "rkt" && (
        <div className="adm-panel">
          <section className="card" style={{ overflow: "hidden" }}>
            <div className="rpt-head" style={{ flexWrap: "wrap", gap: 8 }}>
              <strong style={{ fontSize: 13.5 }}>RKT / RKJP · {scoped.rkt.length} kegiatan</strong>
              <div className="button-group" style={{ flexWrap: "wrap" }}>
                {availablePrograms.length > 0 && (
                  <>
                    <button
                      type="button"
                      className="button tiny secondary"
                      disabled={busy || aiBusy}
                      onClick={() => void postPbd({ action: "auto-generate-rkt", program: activeTargetProgram }, `Draf RKT/RKJP ${PROG_LABEL[activeTargetProgram]} diperbarui.`)}
                    >
                      Susun Otomatis
                    </button>
                    <button
                      type="button"
                      className="button tiny secondary"
                      disabled={busy || aiBusy}
                      onClick={() => void handleAiAnalyze(activeTargetProgram)}
                    >
                      <Sparkles size={13} />{aiBusy ? "Menganalisa…" : "Perkuat dengan AI"}
                    </button>
                  </>
                )}
                {metrics.rktBudget.length > 0 && (
                  <button
                    type="button"
                    className="button tiny secondary"
                    disabled={busy}
                    onClick={async () => {
                      const res = await postPbd({ action: "project-rkas", program: effectiveProgram || "" });
                      if (res) {
                        onToast(`${res.added || 0} kegiatan berbiaya diproyeksikan ke Draft RKAS.`);
                        setTab("rkas");
                      }
                    }}
                  >
                    <ArrowRight size={13} />Proyeksikan ke RKAS
                  </button>
                )}
                <button
                  type="button"
                  className="button tiny secondary"
                  onClick={() => { setRktDraft(emptyRktDraft(scoped.indicators[0]?.id || "")); setShowRktForm(true); }}
                >
                  <Plus size={13} />Tambah
                </button>
                {canApprove && store.rktActivities.length > 0 && (
                  <button type="button" className="button tiny primary" disabled={busy} onClick={() => void postPbd({ action: "approve-rkt" }, "RKT disetujui & disimpan sebagai snapshot arsip.")}>
                    <Lock size={13} />Setujui &amp; Kunci
                  </button>
                )}
              </div>
            </div>

            {showRktForm && (
              <form
                className="tch-drawer"
                onSubmit={async e => {
                  e.preventDefault();
                  if (!rktDraft.indicatorId || !rktDraft.benahiActivity.trim()) return;
                  const res = await postPbd({ action: "save-rkt", record: rktDraft }, rktDraft.id ? "Kegiatan RKT/RKJP diperbarui." : "Kegiatan RKT/RKJP ditambahkan.");
                  if (res) {
                    setShowRktForm(false);
                    setRktDraft(emptyRktDraft());
                  }
                }}
              >
                <div className="tch-drawer-head">
                  <strong>{rktDraft.id ? "Edit Kegiatan RKT / RKJP" : "Tambah Kegiatan RKT / RKJP"}</strong>
                  <div className="button-group">
                    <button type="button" className="button tiny secondary" onClick={() => { setShowRktForm(false); setRktDraft(emptyRktDraft()); }}>Batal</button>
                    <button type="submit" className="button tiny primary" disabled={busy}><Check size={13} />Simpan</button>
                  </div>
                </div>
                <div className="tch-drawer-body">
                  <div className="tch-grid-4">
                    <label>Indikator Masalah
                      <select value={rktDraft.indicatorId} onChange={e => setRktDraft(p => ({ ...p, indicatorId: e.target.value }))} required>
                        <option value="">Pilih indikator…</option>
                        {store.indicators.map(i => (
                          <option key={i.id} value={i.id}>[{PROG_LABEL[i.program || "UMUM"]}] {i.code} — {i.name.slice(0, 40)}</option>
                        ))}
                      </select>
                    </label>
                    <label style={{ gridColumn: "span 2" }}>Kegiatan Benahi / Program
                      <input value={rktDraft.benahiActivity} onChange={e => setRktDraft(p => ({ ...p, benahiActivity: e.target.value }))} required />
                    </label>
                    <label>Perlu Biaya?
                      <select value={rktDraft.needsBudget ? "yes" : "no"} onChange={e => setRktDraft(p => ({ ...p, needsBudget: e.target.value === "yes" }))}>
                        <option value="yes">Ya → Masuk RKAS</option>
                        <option value="no">Tidak → RKT saja</option>
                      </select>
                    </label>
                    <label>Tingkat Dampak
                      <select value={rktDraft.impactLevel} onChange={e => setRktDraft(p => ({ ...p, impactLevel: e.target.value as PbdImpactLevel }))}>
                        <option value="Tinggi">Tinggi</option>
                        <option value="Berkelanjutan">Berkelanjutan</option>
                        <option value="Sedang">Sedang</option>
                      </select>
                    </label>
                    <label>Jadwal / Periode
                      <input value={rktDraft.timeframe} onChange={e => setRktDraft(p => ({ ...p, timeframe: e.target.value }))} placeholder="Sepanjang Tahun" />
                    </label>
                    <label style={{ gridColumn: "span 2" }}>Penanggung Jawab
                      <input value={rktDraft.responsibleRole} onChange={e => setRktDraft(p => ({ ...p, responsibleRole: e.target.value }))} placeholder="Kepala PKBM & Tim Tutor" />
                    </label>
                  </div>
                  <label>Rincian Implementasi
                    <textarea rows={2} value={rktDraft.implementationDetail} onChange={e => setRktDraft(p => ({ ...p, implementationDetail: e.target.value }))} />
                  </label>
                  <div className="tch-grid-2">
                    <label>Indikator Keberhasilan / Target Dampak
                      <input value={rktDraft.successMetric} onChange={e => setRktDraft(p => ({ ...p, successMetric: e.target.value }))} placeholder="Skor naik minimal +5 poin…" />
                    </label>
                    <label>Padanan Kegiatan ARKAS (jika berbiaya)
                      <input value={rktDraft.arkasSuggestion} onChange={e => setRktDraft(p => ({ ...p, arkasSuggestion: e.target.value }))} />
                    </label>
                  </div>
                </div>
              </form>
            )}

            {scoped.rkt.length ? (
              <div className="table-scroll">
                <table className="stu-table">
                  <thead>
                    <tr>
                      <th style={{ width: 90 }}>Indikator</th>
                      <th>Kegiatan Benahi, Target &amp; Implementasi</th>
                      <th style={{ width: 120, textAlign: "center" }}>Dampak / Sumber</th>
                      <th style={{ width: 108, textAlign: "center" }}>Biaya / Status</th>
                      <th style={{ width: 88, textAlign: "right" }}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scoped.rkt.map((act, idx) => {
                      const ind = store.indicators.find(i => i.id === act.indicatorId);
                      return (
                        <tr key={`${act.id}-${idx}`}>
                          <td>
                            <strong>{ind?.code || "—"}</strong>
                            <small className="cell-sub">{PROG_LABEL[act.program || ind?.program || "UMUM"]}</small>
                          </td>
                          <td>
                            <strong>{act.benahiActivity}</strong>
                            {act.implementationDetail && <small className="cell-sub">{act.implementationDetail}</small>}
                            {(act.successMetric || act.timeframe || act.responsibleRole) && (
                              <small className="cell-sub" style={{ color: "var(--primary)" }}>
                                {[act.timeframe, act.responsibleRole, act.successMetric ? `Target: ${act.successMetric}` : ""].filter(Boolean).join(" · ")}
                              </small>
                            )}
                          </td>
                          <td style={{ textAlign: "center" }}>
                            {act.impactLevel && <span className={`badge ${IMPACT_BADGE[act.impactLevel]}`}>{act.impactLevel}</span>}
                            <small className="cell-sub">{act.source || "MANUAL"}</small>
                          </td>
                          <td style={{ textAlign: "center" }}>
                            <span className={`badge ${act.needsBudget ? "blue" : "neutral"}`}>
                              {act.needsBudget ? "Berbiaya" : "Non-Biaya"}
                            </span>
                            <small className="cell-sub">{act.status === "APPROVED" ? "Disetujui" : "Draft"}</small>
                          </td>
                          <td style={{ textAlign: "right" }}>
                            <div className="stu-row-actions">
                              <button type="button" className="icon-button" title="Edit kegiatan" aria-label="Edit RKT" onClick={() => openEditRkt(act)}>
                                <Pencil size={14} />
                              </button>
                              <button type="button" className="icon-button danger-icon" aria-label="Hapus RKT" onClick={() => void postPbd({ action: "delete-rkt", id: act.id }, "Kegiatan RKT dihapus.")}>
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="muted padded">Belum ada kegiatan RKT/RKJP. Unggah file Excel untuk menyusun otomatis atau klik <strong>Susun Otomatis</strong>.</p>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: SIMULASI RKAS / ARKAS */}
      {tab === "rkas" && (
        <div className="adm-panel">
          {metrics.paguTotal > 0 && (
            <section className="adm-kpi-grid td-kpi-4">
              <article className="adm-kpi">
                <div className="adm-kpi-top"><span>Total Serapan Pagu</span><span className={`adm-kpi-ic ${metrics.overBudget ? "amber" : "blue"}`}><Wallet size={14} /></span></div>
                <strong className="adm-kpi-val" style={{ fontSize: 17, color: metrics.overBudget ? "#dc2626" : undefined }}>{fmtRp(metrics.rkasTotal)}</strong>
                <small className="adm-kpi-sub">{metrics.pctTotal}% dari {fmtRp(metrics.paguTotal)}</small>
              </article>
              <article className="adm-kpi">
                <div className="adm-kpi-top"><span>Tahap 1 (Jan–Jun)</span><span className="adm-kpi-ic teal"><Wallet size={14} /></span></div>
                <strong className="adm-kpi-val" style={{ fontSize: 17 }}>{fmtRp(metrics.tahap1Total)}</strong>
                <small className="adm-kpi-sub">Pagu T1: {fmtRp(metrics.halfPagu)}</small>
              </article>
              <article className="adm-kpi">
                <div className="adm-kpi-top"><span>Tahap 2 (Jul–Des)</span><span className="adm-kpi-ic purple"><Wallet size={14} /></span></div>
                <strong className="adm-kpi-val" style={{ fontSize: 17 }}>{fmtRp(metrics.tahap2Total)}</strong>
                <small className="adm-kpi-sub">Pagu T2: {fmtRp(metrics.halfPagu)}</small>
              </article>
              <article className="adm-kpi">
                <div className="adm-kpi-top"><span>Sisa / Selisih</span><span className={`adm-kpi-ic ${metrics.overBudget ? "amber" : "green"}`}><CheckCircle2 size={14} /></span></div>
                <strong className="adm-kpi-val" style={{ fontSize: 17, color: metrics.overBudget ? "#dc2626" : "var(--green)" }}>
                  {metrics.overBudget ? `-${fmtRp(Math.abs(metrics.remaining))}` : fmtRp(metrics.remaining)}
                </strong>
                <small className="adm-kpi-sub">{metrics.overBudget ? "Melebihi pagu!" : "Aman sesuai pagu"}</small>
              </article>
            </section>
          )}

          {metrics.basePagu > 0 && (
            <section className="card">
              <div className="card-heading">
                <div><h2>Guardrail Permendikdasmen No. 8 Tahun 2025</h2><p>Batas proporsi otomatis terhadap pagu BOSP Reguler.</p></div>
              </div>
              <div style={{ padding: "0 16px 16px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 12 }}>
                {[
                  { label: "Buku & Perpustakaan", pct: metrics.pctBuku, hint: "Min. 10%", ok: metrics.pctBuku >= 10, color: metrics.pctBuku >= 10 ? "#16a34a" : "#f59e0b" },
                  { label: "Sarpras / Pemeliharaan", pct: metrics.pctSarpras, hint: "Maks. 20%", ok: metrics.pctSarpras <= 20, color: metrics.pctSarpras <= 20 ? "#2563eb" : "#ef4444" },
                  { label: "Honor Non-ASN", pct: metrics.pctHonor, hint: "Maks. 40%", ok: metrics.pctHonor <= 40, color: metrics.pctHonor <= 40 ? "#0d9488" : "#ef4444" },
                  { label: "Total Serapan Pagu", pct: Math.min(100, metrics.pctTotal), hint: `${metrics.pctTotal}% terpakai`, ok: !metrics.overBudget, color: metrics.overBudget ? "#ef4444" : "#16a34a" }
                ].map(g => (
                  <div key={g.label} className="rom-progress">
                    <div className="rom-progress-head">
                      <span><strong>{g.label}</strong> <small className="muted">({g.hint})</small></span>
                      <strong style={{ color: g.color }}>{g.pct}%</strong>
                    </div>
                    <div className="progress-track" style={{ height: 8 }}>
                      <span style={{ width: `${Math.min(100, g.pct)}%`, background: g.color }} />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="card">
            <div className="rpt-head" style={{ flexWrap: "wrap", gap: 8 }}>
              <strong style={{ fontSize: 13.5 }}>Rincian Lembar Kerja ARKAS · {scoped.rkas.length} item</strong>
              <div className="button-group" style={{ flexWrap: "wrap" }}>
                {metrics.rktBudget.length > 0 && (
                  <>
                    <button
                      type="button"
                      className="button tiny secondary"
                      disabled={busy}
                      onClick={async () => {
                        const res = await postPbd({ action: "project-rkas", program: effectiveProgram || "" });
                        if (res) onToast(`${res.added || 0} item RKAS ditarik dari RKT berbiaya.`);
                      }}
                    >
                      Tarik dari RKT
                    </button>
                    <button
                      type="button"
                      className="button tiny secondary"
                      disabled={busy}
                      onClick={async () => {
                        const res = await postPbd({ action: "auto-budget-rkas", program: effectiveProgram || "" });
                        if (res) onToast(`Simulasi ARKAS disusun otomatis (${res.updated} item · ${fmtRp(res.totalAllocated || 0)}).`);
                      }}
                    >
                      <Sparkles size={13} />Auto-Susun
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="button tiny secondary"
                  onClick={() => setShowPaguModal(true)}
                >
                  <Wallet size={13} />Atur Pagu
                </button>
                <button
                  type="button"
                  className="button tiny primary"
                  disabled={!metrics.rktBudget.length}
                  onClick={() => {
                    setRkasDraft({
                      id: undefined,
                      rktActivityId: metrics.rktBudget[0]?.id || "",
                      arkasCode: "",
                      itemName: "",
                      month: "Maret",
                      stage: "Tahap 1",
                      volume: "1",
                      unit: "Paket",
                      unitPrice: "0",
                      fundingSource: "BOSP Reguler",
                      component: "Operasional"
                    });
                    setShowRkasModal(true);
                  }}
                >
                  <Plus size={13} />Tambah Belanja
                </button>
                <a className="button tiny secondary" href={exportHref}><Download size={13} />Export XLSX</a>
              </div>
            </div>

            {scoped.rkas.length ? (
              <div className="table-scroll">
                <table className="stu-table">
                  <thead>
                    <tr>
                      <th>Kegiatan &amp; Uraian</th>
                      <th style={{ width: 92 }}>Kode / Bulan</th>
                      <th style={{ textAlign: "center", width: 88 }}>Vol</th>
                      <th style={{ textAlign: "right", width: 112 }}>Harga</th>
                      <th style={{ textAlign: "right", width: 116 }}>Total</th>
                      <th style={{ width: 116 }}>Komponen</th>
                      <th style={{ width: 78, textAlign: "right" }}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scoped.rkas.map(item => {
                      const rkt = store.rktActivities.find(a => a.id === item.rktActivityId);
                      return (
                        <tr key={item.id}>
                          <td>
                            <strong>{item.itemName}</strong>
                            <small className="cell-sub">{rkt?.benahiActivity || "—"}</small>
                          </td>
                          <td>
                            <span className="muted">{item.arkasCode || "—"}</span>
                            <small className="cell-sub">{item.month || "—"} · {item.stage || "T1"}</small>
                          </td>
                          <td style={{ textAlign: "center" }}>{item.volume} {item.unit}</td>
                          <td style={{ textAlign: "right" }}>{fmtRp(item.unitPrice)}</td>
                          <td style={{ textAlign: "right" }}><strong>{fmtRp(item.totalPrice)}</strong></td>
                          <td><span className="badge neutral">{item.component || "Operasional"}</span><small className="cell-sub">{item.fundingSource}</small></td>
                          <td style={{ textAlign: "right" }}>
                            <div className="stu-row-actions">
                              <button type="button" className="icon-button" title="Edit item RKAS" aria-label="Edit item RKAS" onClick={() => openEditRkas(item)}>
                                <Pencil size={14} />
                              </button>
                              <button type="button" className="icon-button danger-icon" aria-label="Hapus item RKAS" onClick={() => void postPbd({ action: "delete-rkas", id: item.id }, "Item RKAS dihapus.")}>
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="muted padded">Belum ada item simulasi RKAS. Klik <strong>Auto-Susun Sesuai Pagu</strong> untuk membuat simulasi anggaran otomatis.</p>
            )}
          </section>
        </div>
      )}

      {/* TAB LAPORAN (MATCHING FORMAL 5-TAB PREVIEW) */}
      {tab === "laporan" && (() => {
        const sign = currentSignInfo();
        const monthlyRows = PBD_MONTHS.map(month => {
          const items = scoped.rkas.filter(r => (r.month || "Maret") === month);
          return { month, count: items.length, total: items.reduce((sum, r) => sum + (r.totalPrice || 0), 0) };
        });
        const reportTitleMap: Record<ReportSubTab, string> = {
          analisis: "LAPORAN HASIL ANALISIS RAPOR PENDIDIKAN",
          rkjm: "LAPORAN RKJM (4 TAHUN)",
          rkt: "LAPORAN RKT / RKJP",
          arkas: "LAPORAN RANCANGAN ARKAS",
          bulanan: "LAPORAN REKAP BULANAN"
        };
        const baseY = Number(sign.planYear) || new Date().getFullYear() + 1;
        const rkjmList = scoped.indicators
          .filter(i => i.spectrum !== "Tidak Tersedia" && (i.isPriority || i.spectrum === "Merah" || i.spectrum === "Kuning"))
          .slice(0, 8)
          .map((ind, idx) => ({
            no: idx + 1,
            code: ind.code,
            name: ind.name,
            program: scoped.rkt.find(a => a.indicatorId === ind.id)?.benahiActivity || `Penguatan Mutu ${ind.name}`
          }));
        return (
          <div className="adm-panel">
            <section className="card" style={{ overflow: "hidden" }}>
              <div className="stu-tabbar">
                <nav className="stu-tabs" role="tablist" aria-label="Jenis laporan PBD">
                  {(["analisis", "rkjm", "rkt", "arkas", "bulanan"] as ReportSubTab[]).map(rt => (
                    <button key={rt} type="button" role="tab" aria-selected={reportSubTab === rt} className={reportSubTab === rt ? "is-active" : ""} onClick={() => setReportSubTab(rt)}>
                      <span>{rt === "analisis" ? "Analisis" : rt === "rkjm" ? "RKJM" : rt === "rkt" ? "RKT" : rt === "arkas" ? "ARKAS" : "Rekap bulanan"}</span>
                    </button>
                  ))}
                </nav>
                <div className="button-group" style={{ marginLeft: "auto" }}>
                  <select
                    aria-label="Ukuran kertas cetak laporan PBD"
                    className="users-size-select"
                    value={signMeta.paper}
                    onChange={e => setSignMeta(p => ({ ...p, paper: e.target.value as PbdPaperSize }))}
                  >
                    <option value="a4">Kertas A4</option>
                    <option value="f4">Kertas F4 / Folio</option>
                    <option value="letter">Kertas Letter</option>
                  </select>
                  <button
                    type="button"
                    className="button tiny primary"
                    onClick={() => openPrintHtml(buildPbdSingleReportHtml({
                      reportType: reportSubTab,
                      sign,
                      indicators: scoped.indicators,
                      rkt: scoped.rkt,
                      rkas: scoped.rkas,
                      analysis: currentAnalysis,
                      paguTotal: metrics.paguTotal
                    }))}
                  >
                    <Printer size={13} />Cetak PDF
                  </button>
                  <a className="button tiny secondary" href={exportHref}><Download size={13} />Export</a>
                </div>
              </div>

              <div style={{ padding: "20px 18px" }}>
                <div style={{ textAlign: "center", marginBottom: 16 }}>
                  <h3 style={{ margin: 0, fontSize: 15, letterSpacing: ".02em" }}>{reportTitleMap[reportSubTab]}</h3>
                  <div style={{ fontSize: 13, fontWeight: 700, marginTop: 3 }}>
                    {sign.schoolName} {sign.npsn ? `· NPSN ${sign.npsn}` : ""}
                  </div>
                  {sign.address && <div className="muted" style={{ fontSize: 12 }}>{sign.address}</div>}
                  <div className="muted" style={{ fontSize: 12 }}>Data Rapor {sign.reportYear} · Tahun rencana {sign.planYear} · {sign.programLabel}</div>
                </div>

                {reportSubTab === "bulanan" && (
                  <div className="table-scroll">
                    <table className="stu-table">
                      <thead>
                        <tr>
                          <th>Bulan</th>
                          <th style={{ width: 140, textAlign: "center" }}>Jumlah belanja</th>
                          <th style={{ width: 180, textAlign: "right" }}>Total (Rp)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {monthlyRows.map(m => (
                          <tr key={m.month}>
                            <td>{m.month}</td>
                            <td style={{ textAlign: "center" }}>{m.count}</td>
                            <td style={{ textAlign: "right" }}>{Math.round(m.total).toLocaleString("id-ID")}</td>
                          </tr>
                        ))}
                        <tr>
                          <td><strong>TOTAL SETAHUN</strong></td>
                          <td style={{ textAlign: "center" }}><strong>{scoped.rkas.length}</strong></td>
                          <td style={{ textAlign: "right" }}><strong>{Math.round(metrics.rkasTotal).toLocaleString("id-ID")}</strong></td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}

                {reportSubTab === "arkas" && (
                  <div className="table-scroll">
                    <table className="stu-table">
                      <thead><tr><th>Kode</th><th>Uraian Belanja</th><th>Bulan</th><th style={{ textAlign: "center" }}>Vol</th><th style={{ textAlign: "right" }}>Total (Rp)</th></tr></thead>
                      <tbody>
                        {scoped.rkas.map(r => (
                          <tr key={r.id}>
                            <td>{r.arkasCode || "—"}</td>
                            <td><strong>{r.itemName}</strong><small className="cell-sub">{r.component || "Operasional"} · {r.fundingSource}</small></td>
                            <td>{r.month || "Maret"}</td>
                            <td style={{ textAlign: "center" }}>{r.volume} {r.unit}</td>
                            <td style={{ textAlign: "right" }}><strong>{Math.round(r.totalPrice).toLocaleString("id-ID")}</strong></td>
                          </tr>
                        ))}
                        {!scoped.rkas.length && <tr><td colSpan={5} className="muted" style={{ textAlign: "center" }}>Belum ada data rancangan ARKAS.</td></tr>}
                      </tbody>
                    </table>
                  </div>
                )}

                {reportSubTab === "rkt" && (
                  <div className="table-scroll">
                    <table className="stu-table">
                      <thead><tr><th>Indikator</th><th>Kegiatan Benahi &amp; Target</th><th>Jadwal &amp; PJ</th><th style={{ textAlign: "center" }}>Biaya?</th></tr></thead>
                      <tbody>
                        {scoped.rkt.map((a, idx) => {
                          const ind = store.indicators.find(i => i.id === a.indicatorId);
                          return (
                            <tr key={`${a.id}-${idx}`}>
                              <td><strong>{ind?.code || "—"}</strong></td>
                              <td><strong>{a.benahiActivity}</strong><small className="cell-sub">{a.successMetric || a.implementationDetail}</small></td>
                              <td>{a.timeframe || "Sepanjang Tahun"}<small className="cell-sub">{a.responsibleRole || "Kepala PKBM"}</small></td>
                              <td style={{ textAlign: "center" }}><span className={`badge ${a.needsBudget ? "blue" : "neutral"}`}>{a.needsBudget ? "Ya" : "Tidak"}</span></td>
                            </tr>
                          );
                        })}
                        {!scoped.rkt.length && <tr><td colSpan={4} className="muted" style={{ textAlign: "center" }}>Belum ada kegiatan RKT / RKJP.</td></tr>}
                      </tbody>
                    </table>
                  </div>
                )}

                {reportSubTab === "rkjm" && (
                  <div className="table-scroll">
                    <table className="stu-table">
                      <thead><tr><th>No</th><th>Program Strategis</th><th>Tahun 1 ({baseY})</th><th>Tahun 2 ({baseY + 1})</th><th>Tahun 3 ({baseY + 2})</th><th>Tahun 4 ({baseY + 3})</th></tr></thead>
                      <tbody>
                        {rkjmList.map(r => (
                          <tr key={r.code}>
                            <td>{r.no}</td>
                            <td><strong>{r.program}</strong><small className="cell-sub">{r.code} · {r.name}</small></td>
                            <td>Diagnostik &amp; Aksi Awal</td>
                            <td>Penguatan &amp; Supervisi</td>
                            <td>Perluasan &amp; Pembiasaan</td>
                            <td>Kemandirian &amp; Evaluasi</td>
                          </tr>
                        ))}
                        {!rkjmList.length && <tr><td colSpan={6} className="muted" style={{ textAlign: "center" }}>Belum ada prioritas RKJM.</td></tr>}
                      </tbody>
                    </table>
                  </div>
                )}

                {reportSubTab === "analisis" && (
                  <div className="table-scroll">
                    <table className="stu-table">
                      <thead><tr><th>Kode</th><th>Indikator &amp; Akar Masalah</th><th style={{ textAlign: "center" }}>Skor</th><th style={{ textAlign: "center" }}>Δ</th><th style={{ textAlign: "center" }}>Label</th></tr></thead>
                      <tbody>
                        {scoped.indicators.filter(i => i.spectrum !== "Tidak Tersedia").slice(0, 25).map(i => (
                          <tr key={i.id}>
                            <td><strong>{i.code}</strong></td>
                            <td><strong>{i.name}</strong><small className="cell-sub">{[i.rootCauseLv1, i.rootCauseLv2].filter(Boolean).join(" → ")}</small></td>
                            <td style={{ textAlign: "center" }}>{i.scoreDisplay || (i.score !== null ? i.score : "N/A")}</td>
                            <td style={{ textAlign: "center" }}>{i.delta !== null ? `${i.delta > 0 ? "+" : ""}${i.delta}` : "—"}</td>
                            <td style={{ textAlign: "center" }}><span className={`badge ${SPECTRUM_BADGE[i.spectrum]}`}>{i.spectrum}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>
          </div>
        );
      })()}

      {/* TAB DOKUMEN PBD (2 PANEL: PENGATURAN + PRATINJAU LANGSUNG & UNDUH PDF TANPA POPUP) */}
      {tab === "dokumen" && (() => {
        const sign = currentSignInfo();
        const paperDims =
          signMeta.paper === "f4"
            ? { w: 215, h: 330 }
            : signMeta.paper === "letter"
              ? { w: 216, h: 279 }
              : { w: 210, h: 297 };
        const printParams = {
          sign,
          indicators: scoped.indicators,
          rkt: scoped.rkt,
          rkas: scoped.rkas,
          analysis: currentAnalysis,
          paguReguler: activePagu.paguReguler || 0,
          paguKinerja: activePagu.paguKinerja || 0
        };
        const previewHtml = buildPbdDocumentHtml({ ...printParams, preview: true });
        const coverThemes: { id: PbdCoverTheme; label: string; color: string }[] = [
          { id: "blue", label: "Biru", color: "#005bbf" },
          { id: "navy", label: "Navy", color: "#0f2744" },
          { id: "teal", label: "Teal", color: "#0f766e" },
          { id: "minimal", label: "Minimal", color: "#cbd5e1" }
        ];
        return (
          <div className="pbd-doc-grid">
            {/* PANEL KIRI: PENGATURAN */}
            <section className="card pbd-doc-sidebar">
              <div className="rpt-head" style={{ flexWrap: "wrap", gap: 6 }}>
                <strong style={{ fontSize: 13.5 }}>Pengaturan Dokumen PBD</strong>
                <div style={{ display: "flex", gap: 6, width: "100%", marginTop: 4 }}>
                  <button
                    type="button"
                    className="button tiny secondary"
                    style={{ flex: 1, justifyContent: "center" }}
                    disabled={busy}
                    onClick={() => void saveDocSettings()}
                  >
                    <Check size={13} />{busy ? "Menyimpan…" : "Simpan Data"}
                  </button>
                  <button
                    type="button"
                    className="button tiny primary"
                    style={{ flex: 1.1, justifyContent: "center" }}
                    disabled={pdfBusy}
                    onClick={() => void downloadPbdPdf()}
                  >
                    <Download size={13} />{pdfBusy ? "Membuat…" : "Unduh PDF"}
                  </button>
                  <button
                    type="button"
                    className="button tiny secondary"
                    style={{ flex: 1, justifyContent: "center" }}
                    disabled={pptBusy}
                    onClick={() => void downloadPbdPpt()}
                    title="Unduh presentasi PowerPoint (.pptx)"
                  >
                    <FileText size={13} />{pptBusy ? "PPT…" : "Export PPT"}
                  </button>
                </div>
              </div>
              <div className="form-panel pbd-doc-form">
                <div className="pbd-doc-sec" style={{ borderTop: 0, paddingTop: 0 }}>
                  <strong>1. Kertas &amp; Spasi</strong>
                  <div className="pbd-doc-2col">
                    <label>Ukuran Kertas
                      <select value={signMeta.paper} onChange={e => setSignMeta(p => ({ ...p, paper: e.target.value as PbdPaperSize }))}>
                        <option value="a4">A4 (210×297)</option>
                        <option value="f4">F4 (215×330)</option>
                        <option value="letter">Letter</option>
                      </select>
                    </label>
                    <label>Tahun Rencana<input value={signMeta.planYear} onChange={e => setSignMeta(p => ({ ...p, planYear: e.target.value }))} placeholder="2027" /></label>
                    <label>Spasi Baris
                      <select value={String(signMeta.lineHeight)} onChange={e => setSignMeta(p => ({ ...p, lineHeight: Number(e.target.value) || 1.5 }))}>
                        <option value="1.15">1.15</option>
                        <option value="1.25">1.25</option>
                        <option value="1.5">1.5 (Standar)</option>
                        <option value="1.75">1.75</option>
                        <option value="2">2.0</option>
                      </select>
                    </label>
                    <label>Spasi Paragraf
                      <select value={String(signMeta.paragraphSpacing)} onChange={e => setSignMeta(p => ({ ...p, paragraphSpacing: Number(e.target.value) || 1.5 }))}>
                        <option value="1">1.0</option>
                        <option value="1.25">1.25</option>
                        <option value="1.5">1.5 (Standar)</option>
                        <option value="2">2.0</option>
                      </select>
                    </label>
                  </div>
                </div>

                <div className="pbd-doc-sec">
                  <strong>2. Sampul / Cover</strong>
                  <div className="pbd-theme-swatches" role="group" aria-label="Pilih tema sampul">
                    {coverThemes.map(t => (
                      <button
                        key={t.id}
                        type="button"
                        className={`pbd-swatch${signMeta.coverTheme === t.id ? " is-active" : ""}`}
                        onClick={() => setSignMeta(p => ({ ...p, coverTheme: t.id }))}
                      >
                        <i style={{ background: t.color }} />
                        <span>{t.label}</span>
                      </button>
                    ))}
                  </div>
                  <label>Label Atas Sampul<input value={signMeta.coverBadge} onChange={e => setSignMeta(p => ({ ...p, coverBadge: e.target.value }))} /></label>
                  <label>Judul Sampul<textarea rows={2} value={signMeta.coverTitle} onChange={e => setSignMeta(p => ({ ...p, coverTitle: e.target.value }))} /></label>
                  <label>Subjudul (opsional)<input value={signMeta.coverSubtitle} onChange={e => setSignMeta(p => ({ ...p, coverSubtitle: e.target.value }))} placeholder={`${effectiveProgram ? PROG_LABEL[effectiveProgram] : "Semua Paket"} · Tahun ${effectiveYear || store.year}`} /></label>
                  <label>Catatan Kaki Sampul (opsional)<input value={signMeta.coverFooter} onChange={e => setSignMeta(p => ({ ...p, coverFooter: e.target.value }))} placeholder="Otomatis mengacu Permendikdasmen" /></label>
                  <label className="pbd-inline-check">
                    <input type="checkbox" checked={signMeta.showCoverLogo} onChange={e => setSignMeta(p => ({ ...p, showCoverLogo: e.target.checked }))} />
                    <span>Tampilkan logo PKBM pada sampul</span>
                  </label>
                </div>

                <div className="pbd-doc-sec">
                  <strong>3. Pengesahan &amp; Tanda Tangan</strong>
                  <div className="pbd-doc-2col">
                    <label>Kota / Daerah<input value={signMeta.city} onChange={e => setSignMeta(p => ({ ...p, city: e.target.value }))} placeholder="Jakarta" /></label>
                    <label>Tanggal TTD<input value={signMeta.signDate} onChange={e => setSignMeta(p => ({ ...p, signDate: e.target.value }))} placeholder="31 Desember 2026" /></label>
                  </div>
                  <label>Kepala PKBM<input value={signMeta.headName} onChange={e => setSignMeta(p => ({ ...p, headName: e.target.value }))} placeholder="Nama Kepala PKBM" /></label>
                  <label>NIP (jika ada)<input value={signMeta.headNip} onChange={e => setSignMeta(p => ({ ...p, headNip: e.target.value }))} /></label>
                  <label>Jabatan Komite / Yayasan<input value={signMeta.committeeRole} onChange={e => setSignMeta(p => ({ ...p, committeeRole: e.target.value }))} /></label>
                  <label>Nama Komite / Yayasan<input value={signMeta.committeeName} onChange={e => setSignMeta(p => ({ ...p, committeeName: e.target.value }))} placeholder="Nama Lengkap" /></label>
                </div>
              </div>
            </section>

            {/* PANEL KANAN: PRATINJAU INTERAKTIF DENGAN PENGGARIS MARGIN DRAG & DROP */}
            <section className="card pbd-doc-preview">
              <div className="rpt-head" style={{ flexWrap: "wrap", gap: 8 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <strong style={{ fontSize: 13.5 }}>Pratinjau Dokumen Lengkap (5 Halaman)</strong>
                  <span className="count-pill">{signMeta.paper.toUpperCase()}</span>
                </div>
                <small className="muted">Geser penanda biru pada penggaris untuk mengatur margin langsung</small>
              </div>
              <PbdMarginRuler
                paperWidthMm={paperDims.w}
                paperHeightMm={paperDims.h}
                margins={signMeta.margins}
                onChange={next => setSignMeta(p => ({ ...p, margins: next }))}
                onReset={() => setSignMeta(p => ({ ...p, margins: { top: 15, right: 15, bottom: 15, left: 15 } }))}
              >
                <iframe
                  title="Pratinjau Dokumen PBD Lengkap"
                  srcDoc={previewHtml}
                  sandbox=""
                  className="pbd-preview-iframe"
                />
              </PbdMarginRuler>
            </section>
          </div>
        );
      })()}

      {/* TAB 5: TREN & PERBANDINGAN TAHUNAN (COMPACT COCKPIT) */}
      {tab === "trend" && (() => {
        const q = trendSearch.trim().toLowerCase();
        const trendRows = comparison.rows.filter(r => {
          if (trendFilter && r.trend !== trendFilter) return false;
          if (q && !`${r.code} ${r.name} ${PROG_LABEL[r.program]}`.toLowerCase().includes(q)) return false;
          return true;
        });
        const totalPages = Math.max(1, Math.ceil(trendRows.length / trendPageSize));
        const safePage = Math.min(trendPage, totalPages);
        const pagedRows = trendRows.slice((safePage - 1) * trendPageSize, safePage * trendPageSize);
        const countsByTrend: Record<"" | "Naik" | "Turun" | "Stabil" | "Baru", number> = {
          "": comparison.rows.length,
          Naik: comparison.upCount,
          Turun: comparison.downCount,
          Stabil: comparison.stableCount,
          Baru: comparison.newCount
        };
        return (
          <div className="adm-panel">
            {/* Compact Filter Bar */}
            <section className="card" style={{ padding: "8px 12px" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, margin: 0 }}>
                    <span className="muted">Dasar</span>
                    <select className="users-size-select" value={comparison.yearLabelPrev} onChange={e => setBaselineYear(e.target.value)}>
                      {availableYears.map(y => <option key={y} value={y}>{y}</option>)}
                      {!availableYears.includes(comparison.yearLabelPrev) && <option value={comparison.yearLabelPrev}>{comparison.yearLabelPrev}</option>}
                    </select>
                  </label>
                  <span className="muted" style={{ fontSize: 12 }}>→</span>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, margin: 0 }}>
                    <span className="muted">Pembanding</span>
                    <select className="users-size-select" value={comparison.yearLabelCurr} onChange={e => setTargetYear(e.target.value)}>
                      {availableYears.map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                  </label>
                </div>
                <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, margin: 0 }}>
                    <span className="muted">Kapasitas</span>
                    <select className="users-size-select" value={capacityMode} onChange={e => setCapacityMode(e.target.value as typeof capacityMode)}>
                      <option value="auto">Otomatis</option>
                      <option value="terbatas">Terbatas</option>
                      <option value="menengah">Menengah</option>
                      <option value="memadai">Memadai</option>
                    </select>
                  </label>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, margin: 0 }}>
                    <span className="muted">SDM</span>
                    <select className="users-size-select" value={sdmLevel} onChange={e => setSdmLevel(Number(e.target.value) || 3)}>
                      <option value={1}>1/5</option>
                      <option value={2}>2/5</option>
                      <option value={3}>3/5</option>
                      <option value={4}>4/5</option>
                      <option value={5}>5/5</option>
                    </select>
                  </label>
                  <button
                    type="button"
                    className="button tiny primary"
                    disabled={pptBusy}
                    onClick={() => void downloadPbdPpt()}
                  >
                    <Download size={13} />{pptBusy ? "Membuat PPT…" : "Export PPT"}
                  </button>
                </div>
              </div>
            </section>

            {/* Peta Jalan Perbandingan 3 Tahun: Jangka Pendek & Jangka Panjang */}
            {(() => {
              const yCurrNum = Number(comparison.yearLabelCurr) || new Date().getFullYear();
              const spanYears = [String(yCurrNum - 2), String(yCurrNum - 1), String(yCurrNum)];
              const avgForYear = (yl: string) => {
                const hist = (store?.yearlyHistory || []).filter(
                  h => h.year === yl && (!effectiveProgram || h.program === effectiveProgram)
                );
                if (hist.length > 0) {
                  const vals = hist.flatMap(h => h.items.map(it => it.score)).filter((v): v is number => v !== null);
                  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
                }
                if (yl === comparison.yearLabelCurr) return comparison.avgCurr;
                if (yl === comparison.yearLabelPrev) return comparison.avgPrev;
                return null;
              };
              const points = spanYears.map(yl => ({ year: yl, avg: avgForYear(yl) }));
              const shortTermCount = comparison.downCount;
              const longTermCount = comparison.stableCount + scoped.indicators.filter(i => i.spectrum === "Kuning" || i.spectrum === "Merah").length;
              return (
                <section className="card" style={{ padding: "12px 15px" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12, alignItems: "center" }}>
                    <div>
                      <strong style={{ fontSize: 13 }}>Tren 3 Tahun ({spanYears.join(" – ")})</strong>
                      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                        {points.map((pt, i) => (
                          <div key={pt.year} style={{ flex: 1, padding: "7px 10px", borderRadius: 9, background: "var(--surface-alt)", border: `1px solid ${i === 2 ? "var(--primary)" : "var(--border)"}`, textAlign: "center" }}>
                            <small className="muted" style={{ display: "block", fontSize: 10 }}>{pt.year}</small>
                            <strong style={{ fontSize: 16, fontVariantNumeric: "tabular-nums", color: i === 2 ? "var(--primary)" : "var(--text)" }}>
                              {pt.avg !== null ? pt.avg.toFixed(1) : "—"}
                            </strong>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div style={{ padding: "9px 12px", borderRadius: 10, background: "var(--amber-bg)", borderLeft: "3px solid var(--amber)" }}>
                      <strong style={{ fontSize: 12, color: "var(--amber)", display: "block" }}>Jangka Pendek (1 Tahun · RKT)</strong>
                      <small style={{ fontSize: 11.5, color: "var(--text)", display: "block", marginTop: 2 }}>
                        Fokus intervensi cepat pada <strong>{shortTermCount} indikator menurun</strong> dan pemantauan kelas.
                      </small>
                    </div>

                    <div style={{ padding: "9px 12px", borderRadius: 10, background: "var(--blue-bg)", borderLeft: "3px solid var(--blue)" }}>
                      <strong style={{ fontSize: 12, color: "var(--blue)", display: "block" }}>Jangka Panjang (3–4 Tahun · RKJM)</strong>
                      <small style={{ fontSize: 11.5, color: "var(--text)", display: "block", marginTop: 2 }}>
                        Penguatan struktural pada <strong>{longTermCount} indikator prioritas/stagnan</strong> &amp; alokasi BOSP bertahap.
                      </small>
                    </div>
                  </div>
                </section>
              );
            })()}

            {/* 4 Compact KPI Cards */}
            <section className="adm-kpi-grid td-kpi-4">
              <article className="adm-kpi tone-blue">
                <div className="adm-kpi-top"><span>Rerata {comparison.yearLabelCurr}</span><span className="adm-kpi-ic blue"><BarChart3 size={14} /></span></div>
                <div className="adm-kpi-val-row">
                  <strong className="adm-kpi-val">{comparison.avgCurr !== null ? comparison.avgCurr.toFixed(1) : "—"}</strong>
                  {comparison.avgDelta !== null && (
                    <span className={`adm-delta ${comparison.avgDelta >= 0 ? "up" : "down"}`}>
                      {comparison.avgDelta > 0 ? "+" : ""}{comparison.avgDelta.toFixed(1)}
                    </span>
                  )}
                </div>
                <small className="adm-kpi-sub">vs {comparison.yearLabelPrev}: {comparison.avgPrev !== null ? comparison.avgPrev.toFixed(1) : "—"}</small>
              </article>
              <article className="adm-kpi tone-green">
                <div className="adm-kpi-top"><span>Meningkat</span><span className="adm-kpi-ic green"><TrendingUp size={14} /></span></div>
                <strong className="adm-kpi-val" style={{ color: "var(--green)" }}>{comparison.upCount}</strong>
                <small className="adm-kpi-sub">Naik dari {comparison.yearLabelPrev}</small>
              </article>
              <article className="adm-kpi tone-amber">
                <div className="adm-kpi-top"><span>Menurun</span><span className="adm-kpi-ic amber"><TrendingDown size={14} /></span></div>
                <strong className="adm-kpi-val" style={{ color: comparison.downCount ? "#dc2626" : undefined }}>{comparison.downCount}</strong>
                <small className="adm-kpi-sub">Prioritas intervensi RKT</small>
              </article>
              <article className="adm-kpi tone-teal">
                <div className="adm-kpi-top"><span>Stabil / Baru</span><span className="adm-kpi-ic teal"><CheckCircle2 size={14} /></span></div>
                <strong className="adm-kpi-val">{comparison.stableCount + comparison.newCount}</strong>
                <small className="adm-kpi-sub">{comparison.stableCount} stabil · {comparison.newCount} baru</small>
              </article>
            </section>

            {/* Side-by-side Chart + Compact Recommendations */}
            <div className="adm-two-col">
              {comparison.chartRows.length > 0 && (
                <section className="card">
                  <div className="card-heading">
                    <div>
                      <h2>Perbandingan {comparison.yearLabelPrev} vs {comparison.yearLabelCurr}</h2>
                      <p>Indikator utama &amp; prioritas.</p>
                    </div>
                    <div style={{ display: "flex", gap: 10, fontSize: 11 }}>
                      <span><i style={{ display: "inline-block", width: 8, height: 8, borderRadius: 2, background: "#cbd5e1", marginRight: 4 }} />{comparison.yearLabelPrev}</span>
                      <span><i style={{ display: "inline-block", width: 8, height: 8, borderRadius: 2, background: "#1a73e8", marginRight: 4 }} />{comparison.yearLabelCurr}</span>
                    </div>
                  </div>
                  <div style={{ padding: "0 12px 12px", overflowX: "auto" }}>
                    <svg viewBox={`0 0 ${Math.max(480, comparison.chartRows.length * 52)} 185`} style={{ width: "100%", height: "auto" }} role="img" aria-label="Grafik perbandingan skor rapor pendidikan per tahun">
                      {[0, 25, 50, 75, 100].map(val => {
                        const y = 152 - (val / 100) * 124;
                        return (
                          <g key={val}>
                            <line x1="30" x2={Math.max(480, comparison.chartRows.length * 52) - 8} y1={y} y2={y} stroke="#e2e8f0" strokeDasharray={val ? "3 3" : undefined} />
                            <text x="24" y={y + 3} textAnchor="end" fontSize="9.5" fill="#64748b">{val}</text>
                          </g>
                        );
                      })}
                      {comparison.chartRows.map((row, idx) => {
                        const xBase = 40 + idx * 48;
                        const hPrev = Math.max(0, Math.min(100, row.prevScore || 0)) * 1.24;
                        const hCurr = Math.max(0, Math.min(100, row.currScore || 0)) * 1.24;
                        const currColor = row.currScore !== null && row.prevScore !== null && row.currScore < row.prevScore ? "#f59e0b" : "#1a73e8";
                        return (
                          <g key={`${row.program}-${row.code}`}>
                            <rect x={xBase} y={152 - hPrev} width="15" height={hPrev} rx="3" fill="#cbd5e1" />
                            <rect x={xBase + 17} y={152 - hCurr} width="15" height={hCurr} rx="3" fill={currColor} />
                            <text x={xBase + 16} y="168" textAnchor="middle" fontSize="10" fontWeight="700" fill="#334155">{row.code}</text>
                            <text x={xBase + 16} y={147 - Math.max(hPrev, hCurr)} textAnchor="middle" fontSize="8.5" fontWeight="700" fill={currColor}>
                              {row.delta !== null ? `${row.delta > 0 ? "+" : ""}${row.delta}` : ""}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                </section>
              )}

              {bestRecommendations.length > 0 && (
                <section className="card" style={{ display: "flex", flexDirection: "column" }}>
                  <div className="card-heading">
                    <div>
                      <h2>Rekomendasi Prioritas <span className="badge blue" style={{ marginLeft: 4, fontSize: 10 }}>{effectiveCapacity.toUpperCase()}</span></h2>
                      <p>Sesuai pagu &amp; kesiapan SDM ({sdmLevel}/5).</p>
                    </div>
                  </div>
                  <div style={{ padding: "0 12px 12px", display: "grid", gap: 6, maxHeight: 245, overflowY: "auto" }}>
                    {bestRecommendations.map(rec => (
                      <div
                        key={`rec-${rec.program}-${rec.code}`}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 8,
                          padding: "7px 10px",
                          borderRadius: 9,
                          background: "var(--surface-alt)",
                          border: "1px solid var(--border)"
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <strong style={{ display: "block", fontSize: 12, lineHeight: 1.3 }}>{rec.actionTitle}</strong>
                          <small className="muted" style={{ display: "block", fontSize: 10.5, marginTop: 1 }}>
                            {PROG_LABEL[rec.program]} · {rec.needsBudget ? "Berbiaya" : "Non-biaya"}{rec.rktCount > 0 ? ` · ${rec.rktCount} di RKT` : ""}
                          </small>
                        </div>
                        <button
                          type="button"
                          className="button tiny secondary"
                          style={{ flexShrink: 0, padding: "4px 8px" }}
                          disabled={busy}
                          onClick={async () => {
                            const res = await postPbd({
                              action: "save-rkt",
                              record: {
                                program: rec.program,
                                indicatorId: rec.id,
                                benahiActivity: rec.actionTitle,
                                implementationDetail: rec.reason,
                                impactLevel: rec.needsBudget ? "Tinggi" : "Berkelanjutan",
                                timeframe: "Semester Ganjil–Genap",
                                responsibleRole: "Kepala PKBM & Tim Tutor",
                                successMetric: `Perbaikan skor ${rec.code} pada siklus evaluasi berikutnya.`,
                                needsBudget: rec.needsBudget
                              }
                            }, `"${rec.actionTitle}" ditambahkan ke RKT / RKJP.`);
                            if (res) setTab("rkt");
                          }}
                        >
                          <Plus size={12} />RKT
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>

            {/* Compact Searchable & Paginated Table */}
            <section className="card" style={{ overflow: "hidden" }}>
              <div className="pts-toolbar" style={{ flexWrap: "wrap", gap: 8, padding: "10px 14px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <strong style={{ fontSize: 13.5 }}>Evaluasi Indikator</strong>
                  <div className="stu-search" style={{ width: 200 }}>
                    <Search size={13} />
                    <input
                      value={trendSearch}
                      onChange={e => { setTrendSearch(e.target.value); setTrendPage(1); }}
                      placeholder="Cari kode / indikator…"
                      style={{ minHeight: 30, fontSize: 12, padding: "4px 28px 4px 28px" }}
                    />
                    {trendSearch && <button type="button" className="stu-clear-btn" onClick={() => { setTrendSearch(""); setTrendPage(1); }}><X size={11} /></button>}
                  </div>
                </div>
                <div className="adm-seg" role="tablist">
                  {(["", "Naik", "Turun", "Stabil", "Baru"] as ("" | "Naik" | "Turun" | "Stabil" | "Baru")[]).map(tr => (
                    <button
                      key={tr || "all"}
                      type="button"
                      className={trendFilter === tr ? "is-active" : ""}
                      onClick={() => { setTrendFilter(tr); setTrendPage(1); }}
                    >
                      {tr || "Semua"} ({countsByTrend[tr]})
                    </button>
                  ))}
                </div>
              </div>
              {pagedRows.length ? (
                <>
                  <div className="table-scroll">
                    <table className="stu-table">
                      <thead>
                        <tr>
                          <th style={{ width: 72 }}>Kode</th>
                          <th>Indikator</th>
                          <th style={{ textAlign: "center", width: 70 }}>{comparison.yearLabelPrev}</th>
                          <th style={{ textAlign: "center", width: 70 }}>{comparison.yearLabelCurr}</th>
                          <th style={{ textAlign: "center", width: 72 }}>Δ</th>
                          <th style={{ textAlign: "center", width: 78 }}>Tren</th>
                          <th style={{ textAlign: "center", width: 74 }}>RKT</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pagedRows.map(r => (
                          <tr key={`${r.program}-${r.code}`}>
                            <td style={{ padding: "6px 10px" }}><strong>{r.code}</strong></td>
                            <td style={{ padding: "6px 10px" }}>
                              <strong style={{ fontSize: 12.5 }}>{r.name}</strong>
                              <small className="cell-sub">{PROG_LABEL[r.program]}{r.isPriority ? " · Prioritas" : ""}</small>
                            </td>
                            <td style={{ textAlign: "center", padding: "6px 8px" }} className="muted">{r.prevScore !== null ? r.prevScore : "—"}</td>
                            <td style={{ textAlign: "center", padding: "6px 8px" }}><strong>{r.currScore !== null ? r.currScore : "N/A"}</strong></td>
                            <td style={{ textAlign: "center", padding: "6px 8px", color: r.delta === null ? undefined : r.delta > 0 ? "var(--green)" : r.delta < 0 ? "#dc2626" : undefined }}>
                              <strong>{r.delta !== null ? `${r.delta > 0 ? "+" : ""}${r.delta}` : "—"}</strong>
                            </td>
                            <td style={{ textAlign: "center", padding: "6px 8px" }}>
                              <span className={`badge ${r.trend === "Naik" ? "green" : r.trend === "Turun" ? "red" : r.trend === "Stabil" ? "blue" : "neutral"}`}>
                                {r.trend}
                              </span>
                            </td>
                            <td style={{ textAlign: "center", padding: "6px 8px" }}>
                              {r.rktCount > 0 ? <span className="badge blue">{r.rktCount} RKT</span> : <span className="muted">—</span>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, padding: "8px 14px", borderTop: "1px solid var(--border)", fontSize: 12 }}>
                    <span className="muted">
                      Menampilkan {(safePage - 1) * trendPageSize + 1}–{Math.min(safePage * trendPageSize, trendRows.length)} dari {trendRows.length} indikator
                    </span>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <select
                        className="users-size-select"
                        aria-label="Jumlah baris per halaman"
                        value={trendPageSize}
                        onChange={e => { setTrendPageSize(Number(e.target.value) || 15); setTrendPage(1); }}
                      >
                        <option value={10}>10</option>
                        <option value={15}>15</option>
                        <option value={30}>30</option>
                        <option value={50}>50</option>
                      </select>
                      <button type="button" className="button tiny secondary" disabled={safePage <= 1} onClick={() => setTrendPage(p => Math.max(1, p - 1))}>←</button>
                      <span style={{ fontWeight: 600, minWidth: 44, textAlign: "center" }}>{safePage}/{totalPages}</span>
                      <button type="button" className="button tiny secondary" disabled={safePage >= totalPages} onClick={() => setTrendPage(p => Math.min(totalPages, p + 1))}>→</button>
                    </div>
                  </div>
                </>
              ) : (
                <p className="muted padded">Tidak ada indikator pada filter ini.</p>
              )}
            </section>
          </div>
        );
      })()}

            {/* TAB 5: ARSIP */}
      {tab === "archive" && (
        <section className="card">
          <div className="card-heading">
            <div><h2>Arsip &amp; Versioning RKT</h2><p>Snapshot final per tahun anggaran setelah disetujui Kepala PKBM.</p></div>
          </div>
          {store.snapshots.length ? (
            <div className="table-scroll">
              <table className="stu-table">
                <thead><tr><th>Versi</th><th>Tahun</th><th>Disetujui Oleh</th><th>Tanggal</th><th style={{ textAlign: "right" }}>Total RKAS</th></tr></thead>
                <tbody>
                  {store.snapshots.map(sn => (
                    <tr key={sn.id}>
                      <td><strong>{sn.version}</strong></td>
                      <td>{sn.year}</td>
                      <td>{sn.approvedBy}</td>
                      <td className="muted">{new Date(sn.approvedAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}</td>
                      <td style={{ textAlign: "right" }}><strong>{fmtRp(sn.totalRkas)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="muted padded">Belum ada snapshot arsip. Setujui &amp; kunci RKT pada tab <strong>RKT / RKJP</strong> untuk menyimpan versi final.</p>
          )}
        </section>
      )}

      {/* POPUP MODAL: PAGU BOSP & TAHUN RAPOR */}
      {showPaguModal && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pbd-pagu-title"
          onClick={e => { if (e.target === e.currentTarget) setShowPaguModal(false); }}
          style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(15,23,42,.5)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, backdropFilter: "blur(3px)" }}
        >
          <section className="card" style={{ width: "100%", maxWidth: 440, overflow: "hidden" }}>
            <div className="rpt-head" style={{ justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <strong id="pbd-pagu-title" style={{ fontSize: 14.5 }}>Pagu BOSP &amp; Tahun Rapor</strong>
                <small className="cell-sub">{effectiveProgram ? PROG_LABEL[effectiveProgram] : "Semua Paket"} · Tahun {paguYear || effectiveYear || store.year}</small>
              </div>
              <button type="button" className="icon-button" aria-label="Tutup" onClick={() => setShowPaguModal(false)}>
                <X size={16} />
              </button>
            </div>
            <form
              className="form-panel stack"
              style={{ gap: 12, paddingTop: 14 }}
              onSubmit={async e => {
                e.preventDefault();
                const nextYear = paguYear.trim() || effectiveYear || store.year;
                const ok = await postPbd(
                  {
                    action: "set-pagu",
                    program: effectiveProgram || "ALL",
                    year: nextYear,
                    paguReguler: Number(paguReguler) || 0,
                    paguKinerja: Number(paguKinerja) || 0
                  },
                  `Pagu BOSP ${effectiveProgram ? PROG_LABEL[effectiveProgram] : "Semua Paket"} (${nextYear}) disimpan.`
                );
                if (ok) {
                  setYearFilter(nextYear);
                  setTargetYear(nextYear);
                  setShowPaguModal(false);
                }
              }}
            >
              <label>
                Tahun Rapor
                <input value={paguYear} onChange={e => setPaguYear(e.target.value)} placeholder="2026" required />
              </label>
              <div className="form-grid">
                <label>
                  BOSP Reguler (Rp)
                  <input type="number" min={0} value={paguReguler} onChange={e => setPaguReguler(e.target.value)} />
                </label>
                <label>
                  BOSP Kinerja (Rp)
                  <input type="number" min={0} value={paguKinerja} onChange={e => setPaguKinerja(e.target.value)} />
                </label>
              </div>
              <div style={{ padding: "8px 10px", borderRadius: 8, background: "var(--surface-alt)", fontSize: 12, display: "flex", justifyContent: "space-between" }}>
                <span className="muted">Total Pagu</span>
                <strong>{fmtRp((Number(paguReguler) || 0) + (Number(paguKinerja) || 0))}</strong>
              </div>
              <div className="button-group" style={{ justifyContent: "flex-end" }}>
                <button type="button" className="button secondary" onClick={() => setShowPaguModal(false)}>Batal</button>
                <button type="submit" className="button primary" disabled={busy}><Check size={14} />Simpan Pagu</button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* POPUP MODAL: FORM TAMBAH / EDIT BELANJA ARKAS (RKAS) */}
      {showRkasModal && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pbd-rkas-title"
          onClick={e => { if (e.target === e.currentTarget) setShowRkasModal(false); }}
          style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(15,23,42,.5)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, backdropFilter: "blur(3px)" }}
        >
          <section className="card" style={{ width: "100%", maxWidth: 680, maxHeight: "90vh", display: "flex", flexDirection: "column", overflow: "hidden" }}>
            <div className="rpt-head" style={{ justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <strong id="pbd-rkas-title" style={{ fontSize: 14.5 }}>{rkasDraft.id ? "Edit Belanja ARKAS" : "Tambah Belanja ARKAS"}</strong>
                <small className="cell-sub">{effectiveProgram ? PROG_LABEL[effectiveProgram] : "Semua Paket"} · Tahun {effectiveYear || store.year}</small>
              </div>
              <button type="button" className="icon-button" aria-label="Tutup" onClick={() => setShowRkasModal(false)}>
                <X size={16} />
              </button>
            </div>
            <form
              className="form-panel"
              style={{ paddingTop: 14, overflowY: "auto", display: "grid", gap: 12 }}
              onSubmit={async e => {
                e.preventDefault();
                if (!rkasDraft.rktActivityId || !rkasDraft.itemName.trim()) return;
                const ok = await postPbd({
                  action: "save-rkas",
                  record: {
                    ...rkasDraft,
                    volume: Number(rkasDraft.volume) || 1,
                    unitPrice: Number(rkasDraft.unitPrice) || 0
                  }
                }, rkasDraft.id ? "Item RKAS diperbarui." : "Item RKAS ditambahkan.");
                if (ok) {
                  setRkasDraft(p => ({ ...p, id: undefined, itemName: "", arkasCode: "", volume: "1", unitPrice: "0" }));
                  setShowRkasModal(false);
                }
              }}
            >
              <div className="form-grid">
                <label className="full-width">
                  Kegiatan RKT Berbiaya
                  <select value={rkasDraft.rktActivityId} onChange={e => setRkasDraft(p => ({ ...p, rktActivityId: e.target.value }))} required>
                    <option value="">Pilih kegiatan…</option>
                    {metrics.rktBudget.map((a, idx) => <option key={`${a.id}-${idx}`} value={a.id}>{a.benahiActivity}</option>)}
                  </select>
                </label>
                <label className="full-width">
                  Referensi Resmi ARKAS (BOP Kesetaraan)
                  <select
                    value=""
                    onChange={e => {
                      const ref = ARKAS_REF_CATALOG.find(c => c.code === e.target.value);
                      if (!ref) return;
                      setRkasDraft(p => ({ ...p, arkasCode: ref.code, itemName: p.itemName || ref.label, component: ref.component }));
                    }}
                  >
                    <option value="">Pilih kode referensi untuk isi otomatis…</option>
                    {["Buku & Perpustakaan", "Pembelajaran & Mutu", "Sarana & Prasarana", "Honorarium"].map(grp => (
                      <optgroup key={grp} label={grp}>
                        {ARKAS_REF_CATALOG.filter(c => c.group === grp).map(c => (
                          <option key={c.code} value={c.code}>{c.code} — {c.label}</option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </label>
                <label>Kode ARKAS<input value={rkasDraft.arkasCode} onChange={e => setRkasDraft(p => ({ ...p, arkasCode: e.target.value }))} placeholder="03.03.02" /></label>
                <label>Komponen BOP
                  <select value={rkasDraft.component} onChange={e => setRkasDraft(p => ({ ...p, component: e.target.value as typeof p.component }))}>
                    <option value="Operasional">Operasional Umum</option>
                    <option value="Buku">Buku (Min. 10%)</option>
                    <option value="Sarpras">Sarpras (Maks. 20%)</option>
                    <option value="Honor">Honor Non-ASN (Maks. 40%)</option>
                  </select>
                </label>
                <label className="full-width">Uraian Barang / Jasa<input value={rkasDraft.itemName} onChange={e => setRkasDraft(p => ({ ...p, itemName: e.target.value }))} placeholder="Buku bacaan pengayaan literasi" required /></label>
                <label>Bulan
                  <select value={rkasDraft.month} onChange={e => {
                    const m = e.target.value;
                    const idx = MONTHS.indexOf(m);
                    setRkasDraft(p => ({ ...p, month: m, stage: idx >= 6 ? "Tahap 2" : "Tahap 1" }));
                  }}>
                    {MONTHS.map(m => <option key={m} value={m}>{m}</option>)}
                  </select>
                </label>
                <label>Tahap BOSP
                  <select value={rkasDraft.stage} onChange={e => setRkasDraft(p => ({ ...p, stage: e.target.value as "Tahap 1" | "Tahap 2" }))}>
                    <option value="Tahap 1">Tahap 1 (Jan–Jun)</option>
                    <option value="Tahap 2">Tahap 2 (Jul–Des)</option>
                  </select>
                </label>
                <label>Volume<input type="number" step="0.01" min={0.01} value={rkasDraft.volume} onChange={e => setRkasDraft(p => ({ ...p, volume: e.target.value }))} /></label>
                <label>Satuan<input value={rkasDraft.unit} onChange={e => setRkasDraft(p => ({ ...p, unit: e.target.value }))} placeholder="Eks / Paket" /></label>
                <label>Harga Satuan (Rp)<input type="number" min={0} value={rkasDraft.unitPrice} onChange={e => setRkasDraft(p => ({ ...p, unitPrice: e.target.value }))} /></label>
                <label>Sumber Dana
                  <select value={rkasDraft.fundingSource} onChange={e => setRkasDraft(p => ({ ...p, fundingSource: e.target.value as typeof p.fundingSource }))}>
                    <option value="BOSP Reguler">BOSP Reguler</option>
                    <option value="BOSP Kinerja">BOSP Kinerja</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>
                </label>
              </div>
              <div style={{ padding: "8px 10px", borderRadius: 8, background: "var(--surface-alt)", fontSize: 12.5, display: "flex", justifyContent: "space-between" }}>
                <span className="muted">Perkiraan Total</span>
                <strong>{fmtRp((Number(rkasDraft.volume) || 0) * (Number(rkasDraft.unitPrice) || 0))}</strong>
              </div>
              <div className="button-group" style={{ justifyContent: "flex-end" }}>
                <button type="button" className="button secondary" onClick={() => setShowRkasModal(false)}>Batal</button>
                <button type="submit" className="button primary" disabled={busy}>
                  <Check size={14} />{rkasDraft.id ? "Simpan Perubahan" : "Simpan Belanja"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
