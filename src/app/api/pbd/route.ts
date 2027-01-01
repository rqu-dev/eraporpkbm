import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "@e965/xlsx";
import { requireUser } from "@/lib/auth";
import { institution } from "@/lib/db";
import { isSameOrigin } from "@/lib/request";
import { errorMessage } from "@/lib/validation";
import {
  analyzePbdWithAi,
  auditPbd,
  autoBudgetRkas,
  buildAutoRktDrafts,
  buildLocalPbdAnalysis,
  classifySpectrum,
  computeMcdaScore,
  getPbdStore,
  indicatorInputSchema,
  normalizePbdProgram,
  parseRaporPendidikanExcel,
  pbdProgramLabel,
  projectRktToRkas,
  recordYearlySnapshot,
  rkasInputSchema,
  rktInputSchema,
  savePbdStore,
  type PbdIndicator,
  type PbdProgram,
  type PbdRkasItem,
  type PbdRktActivity
} from "@/lib/pbd";

export const runtime = "nodejs";

function canViewPbd(role: string) {
  return ["admin", "operator", "kepala"].includes(role);
}
function canEditPbd(role: string) {
  return ["admin", "operator", "kepala"].includes(role);
}
function canApprovePbd(role: string) {
  return ["admin", "kepala"].includes(role);
}

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser();
    if (!canViewPbd(user.role)) {
      return NextResponse.json({ error: "Akses modul Rapor Pendidikan khusus Kepala PKBM, Admin, dan Operator." }, { status: 403 });
    }
    const store = getPbdStore();
    if (req.nextUrl.searchParams.get("export") === "arkas") {
      const programParam = req.nextUrl.searchParams.get("program")?.trim().toUpperCase() || "";
      const filterProg = programParam && programParam !== "ALL" ? normalizePbdProgram(programParam) : null;
      const items = filterProg
        ? store.rkasItems.filter(item => {
            const rkt = store.rktActivities.find(a => a.id === item.rktActivityId);
            const ind = store.indicators.find(i => i.id === rkt?.indicatorId);
            const p = item.program || rkt?.program || ind?.program || "UMUM";
            return p === filterProg;
          })
        : store.rkasItems;
      const rows = items.map((item, idx) => {
        const rkt = store.rktActivities.find(a => a.id === item.rktActivityId);
        const ind = store.indicators.find(i => i.id === rkt?.indicatorId);
        return {
          No: idx + 1,
          Paket: pbdProgramLabel(item.program || rkt?.program || ind?.program),
          "Kode Indikator": ind?.code || "",
          "Identifikasi Masalah": ind?.name || "",
          "Kegiatan Benahi": rkt?.benahiActivity || "",
          "Penjelasan Implementasi": rkt?.implementationDetail || "",
          "Target Dampak": rkt?.successMetric || "",
          "Dampak": rkt?.impactLevel || "",
          "Jadwal": rkt?.timeframe || "",
          "Penanggung Jawab": rkt?.responsibleRole || "",
          "Kode Kegiatan ARKAS": item.arkasCode || "",
          "Uraian Belanja": item.itemName,
          "Bulan Dianggarkan": item.month || "",
          "Tahap BOSP": item.stage || "",
          Volume: item.volume,
          Satuan: item.unit,
          "Harga Satuan": item.unitPrice,
          "Total Anggaran": item.totalPrice,
          "Sumber Dana": item.fundingSource,
          "Komponen BOSP": item.component || "Operasional"
        };
      });
      const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{ Info: "Belum ada item RKAS" }]);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Draft RKAS ARKAS");
      const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
      auditPbd(user, "Export ARKAS XLSX", `${rows.length} item${filterProg ? ` (${pbdProgramLabel(filterProg)})` : ""}`);
      const suffix = filterProg ? `-${filterProg.toLowerCase()}` : "";
      return new NextResponse(new Uint8Array(buf), {
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="draft-rkas-arkas-${store.year || "2026"}${suffix}.xlsx"`,
          "Cache-Control": "no-store"
        }
      });
    }
    return NextResponse.json({ ok: true, store }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    const msg = errorMessage(e);
    const status = /login|sesi|autentikasi|unauthorized/i.test(msg) ? 401 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!isSameOrigin(req)) return NextResponse.json({ error: "Origin tidak diizinkan." }, { status: 403 });
    const user = await requireUser();
    if (!canEditPbd(user.role)) {
      return NextResponse.json({ error: "Anda tidak memiliki izin mengubah data Rapor Pendidikan." }, { status: 403 });
    }

    const contentType = req.headers.get("content-type") || "";
    if (contentType.includes("multipart/form-data")) {
      const fd = await req.formData();
      const file = fd.get("file");
      if (!(file instanceof File)) throw new Error("Berkas Excel (.xlsx) wajib dipilih.");
      if (!/\.xlsx?$/i.test(file.name)) throw new Error("Format berkas harus .xlsx atau .xls.");
      if (file.size === 0) throw new Error("Berkas Excel kosong.");
      if (file.size > 15 * 1024 * 1024) throw new Error("Ukuran berkas maksimal 15 MB.");

      const rawProg = String(fd.get("program") || "").trim().toUpperCase();
      const programOverride: PbdProgram | "" =
        rawProg && rawProg !== "AUTO" ? normalizePbdProgram(rawProg) : "";

      const buf = Buffer.from(await file.arrayBuffer());
      const inst = institution();
      const parsed = parseRaporPendidikanExcel(buf, {
        fallbackSchool: inst.name,
        fallbackNpsn: inst.npsn,
        fileName: file.name,
        programOverride
      });
      if (!parsed.indicators.length) {
        throw new Error("Tidak ditemukan indikator Rapor Pendidikan (pola kode A.1 / D.1 / dst.) pada file Excel tersebut.");
      }

      const prev = getPbdStore();
      const prevById = new Map(prev.indicators.map(i => [i.id, i]));
      const mergedNew = parsed.indicators.map(ind => {
        const old = prevById.get(ind.id);
        if (!old) return ind;
        const nextInd: PbdIndicator = {
          ...ind,
          reflectionNote: old.reflectionNote || "",
          sdmReadiness: old.sdmReadiness || 3,
          budgetFeasibility: old.budgetFeasibility || 3,
          rootCauseLv1: ind.rootCauseLv1 || old.rootCauseLv1 || "",
          rootCauseLv2: ind.rootCauseLv2 || old.rootCauseLv2 || ""
        };
        nextInd.priorityScore = computeMcdaScore(nextInd);
        return nextInd;
      });

      const retained = prev.indicators.filter(i => (i.program || "UMUM") !== parsed.program);
      const combined = [...retained, ...mergedNew].sort(
        (a, b) => b.priorityScore - a.priorityScore || a.code.localeCompare(b.code)
      );

      // Auto-draft RKT/RKJP without overwriting existing user-edited or approved RKT items
      const existingRktKeys = new Set(
        prev.rktActivities
          .filter(a => (a.program || "UMUM") === parsed.program)
          .map(a => `${a.indicatorId}::${a.benahiActivity.toLowerCase().trim()}`)
      );
      const newAutoRkts = parsed.rktActivities.filter(a => {
        const key = `${a.indicatorId}::${a.benahiActivity.toLowerCase().trim()}`;
        if (existingRktKeys.has(key)) return false;
        existingRktKeys.add(key);
        return true;
      });
      const rktActivities = [...prev.rktActivities, ...newAutoRkts];

      // Auto-generate strategic local summary right after upload
      const autoAnalysis = buildLocalPbdAnalysis(mergedNew, parsed.program, parsed.year || prev.year);
      autoAnalysis.generatedBy = `${user.name} (Otomatis saat unggah)`;
      const aiAnalyses = { ...prev.aiAnalyses, [parsed.program]: autoAnalysis };

      const uploadMeta = {
        program: parsed.program,
        year: parsed.year || prev.year,
        fileName: file.name,
        indicatorCount: mergedNew.length,
        priorityCount: mergedNew.filter(i => i.isPriority).length,
        autoRktCount: newAutoRkts.length,
        uploadedAt: new Date().toISOString(),
        uploadedBy: user.name
      };
      const otherUploads = prev.uploads.filter(u => u.program !== parsed.program);

      const next = {
        ...prev,
        year: parsed.year || prev.year,
        npsn: parsed.npsn || inst.npsn || prev.npsn,
        schoolName: parsed.schoolName || inst.name || prev.schoolName,
        schemaVersion: "kemendikdasmen-2026",
        uploadedAt: uploadMeta.uploadedAt,
        uploadedBy: user.name,
        uploads: [uploadMeta, ...otherUploads],
        indicators: combined,
        rktActivities,
        aiAnalyses
      };
      recordYearlySnapshot(next, parsed.program, parsed.year || prev.year, mergedNew);
      savePbdStore(next);
      auditPbd(
        user,
        "Unggah Excel Rapor Pendidikan",
        `${file.name} · ${pbdProgramLabel(parsed.program)} · ${parsed.year} · ${mergedNew.length} indikator · ${newAutoRkts.length} draf RKT otomatis`
      );
      return NextResponse.json({
        ok: true,
        store: next,
        program: parsed.program,
        programLabel: pbdProgramLabel(parsed.program),
        year: parsed.year,
        sheetCount: parsed.sheetNames.length,
        indicatorCount: mergedNew.length,
        priorityCount: uploadMeta.priorityCount,
        autoRktCount: newAutoRkts.length
      });
    }

    const body = await req.json() as Record<string, unknown>;
    const action = String(body.action || "");
    const store = getPbdStore();

    if (action === "set-pagu") {
      const targetYear = String(body.year || store.year).trim().slice(0, 12);
      const rawProg = String(body.program || "ALL").trim().toUpperCase();
      const targetProg = rawProg && rawProg !== "ALL" ? rawProg : "ALL";
      const reg = Math.max(0, Number(body.paguReguler) || 0);
      const kin = Math.max(0, Number(body.paguKinerja) || 0);
      if (!store.paguByScope || typeof store.paguByScope !== "object") store.paguByScope = {};
      store.paguByScope[`${targetProg}:${targetYear}`] = { paguReguler: reg, paguKinerja: kin };
      if (targetProg === "ALL" && targetYear === String(store.year || "").trim()) {
        store.paguReguler = reg;
        store.paguKinerja = kin;
      }
      savePbdStore(store);
      auditPbd(user, "Perbarui Pagu BOSP", `${targetProg === "ALL" ? "Semua Paket" : `Paket ${targetProg}`} · Tahun ${targetYear}: Reguler ${reg}, Kinerja ${kin}`);
      return NextResponse.json({ ok: true, store });
    }

    if (action === "save-doc-settings") {
      const rawPaper = String(body.paper || "a4").toLowerCase();
      const paper = (rawPaper === "f4" || rawPaper === "letter" ? rawPaper : "a4") as "a4" | "f4" | "letter";
      const rawTheme = String(body.coverTheme || "blue").toLowerCase();
      const coverTheme = (["blue", "navy", "teal", "minimal"].includes(rawTheme) ? rawTheme : "blue") as "blue" | "navy" | "teal" | "minimal";
      const mIn = (body.margins && typeof body.margins === "object" ? body.margins : {}) as Record<string, unknown>;
      const clampMm = (v: unknown) => {
        const n = Number(v);
        return Number.isFinite(n) ? Math.max(5, Math.min(50, Math.round(n))) : 15;
      };
      store.docSettings = {
        committeeName: String(body.committeeName || "").slice(0, 160),
        committeeRole: String(body.committeeRole || "Ketua Komite / Yayasan").slice(0, 120),
        headName: String(body.headName || "").slice(0, 160),
        headNip: String(body.headNip || "").slice(0, 80),
        city: String(body.city || "").slice(0, 120),
        signDate: String(body.signDate || "").slice(0, 80),
        planYear: String(body.planYear || "").slice(0, 12),
        paper,
        margins: {
          top: clampMm(mIn.top),
          right: clampMm(mIn.right),
          bottom: clampMm(mIn.bottom),
          left: clampMm(mIn.left)
        },
        lineHeight: Math.max(1.0, Math.min(2.5, Number(body.lineHeight) || 1.5)),
        paragraphSpacing: Math.max(0.5, Math.min(3.0, Number(body.paragraphSpacing) || 1.5)),
        coverTheme,
        coverBadge: String(body.coverBadge || "").slice(0, 160),
        coverTitle: String(body.coverTitle || "").slice(0, 300),
        coverSubtitle: String(body.coverSubtitle || "").slice(0, 240),
        coverFooter: String(body.coverFooter || "").slice(0, 300),
        showCoverLogo: body.showCoverLogo !== false
      };
      savePbdStore(store);
      auditPbd(user, "Simpan Pengaturan Dokumen PBD", `Kertas ${paper.toUpperCase()} · Tema ${coverTheme}`);
      return NextResponse.json({ ok: true, store });
    }

    if (action === "auto-generate-rkt") {
      const targetProg = body.program ? normalizePbdProgram(String(body.program)) : (store.uploads[0]?.program || "UMUM");
      const indicators = store.indicators.filter(i => (i.program || "UMUM") === targetProg);
      if (!indicators.length) {
        return NextResponse.json({ error: `Belum ada indikator untuk ${pbdProgramLabel(targetProg)}.` }, { status: 400 });
      }
      const drafts = buildAutoRktDrafts(indicators, targetProg);
      const existingKeys = new Set(
        store.rktActivities
          .filter(a => (a.program || "UMUM") === targetProg)
          .map(a => `${a.indicatorId}::${a.benahiActivity.toLowerCase().trim()}`)
      );
      let added = 0;
      for (const act of drafts) {
        const key = `${act.indicatorId}::${act.benahiActivity.toLowerCase().trim()}`;
        if (existingKeys.has(key)) continue;
        existingKeys.add(key);
        store.rktActivities.push(act);
        added++;
      }
      savePbdStore(store);
      auditPbd(user, "Susun RKT/RKJP Otomatis", `${pbdProgramLabel(targetProg)} · +${added} kegiatan`);
      return NextResponse.json({ ok: true, store, added });
    }

    if (action === "ai-analyze") {
      const targetProg = body.program ? normalizePbdProgram(String(body.program)) : (store.uploads[0]?.program || "UMUM");
      const result = await analyzePbdWithAi(user, store, targetProg);
      auditPbd(user, "Analisa AI & Susun RKT", `${pbdProgramLabel(targetProg)} · provider=${result.provider} · +${result.rktAdded} kegiatan`);
      return NextResponse.json({ ok: true, store, ...result });
    }

    if (action === "project-rkas") {
      const progRaw = String(body.program || "").trim();
      const targetProg = progRaw ? normalizePbdProgram(progRaw) : "";
      const added = projectRktToRkas(store, targetProg);
      auditPbd(user, "Proyeksikan RKT ke RKAS", `${targetProg ? pbdProgramLabel(targetProg) : "Semua Paket"} · +${added} item`);
      return NextResponse.json({ ok: true, store, added });
    }

    if (action === "auto-budget-rkas") {
      const progRaw = String(body.program || "").trim();
      const targetProg = progRaw ? normalizePbdProgram(progRaw) : "";
      const result = autoBudgetRkas(store, targetProg);
      auditPbd(user, "Auto-Susun Simulasi ARKAS", `${targetProg ? pbdProgramLabel(targetProg) : "Semua Paket"} · ${result.updated} item · Rp${result.totalAllocated.toLocaleString("id-ID")}`);
      return NextResponse.json({ ok: true, store, ...result });
    }

    if (action === "save-indicator") {
      const parsed = indicatorInputSchema.parse(body.record);
      const prog: PbdProgram = parsed.program || "UMUM";
      const id = parsed.id || `ind-${prog.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const existingIdx = store.indicators.findIndex(i => i.id === id);
      const prev = existingIdx >= 0 ? store.indicators[existingIdx] : undefined;
      const score = parsed.score !== undefined ? parsed.score : (prev?.score ?? null);
      const prevScore = parsed.prevScore !== undefined ? parsed.prevScore : (prev?.prevScore ?? null);
      const delta = score !== null && prevScore !== null ? Math.round((score - prevScore) * 100) / 100 : (prev?.delta ?? null);
      const spectrum = parsed.spectrum || prev?.spectrum || classifySpectrum(score, prev?.capaianLabel);
      const ind: PbdIndicator = {
        ...prev,
        id,
        program: parsed.program || prev?.program || "UMUM",
        year: prev?.year || store.year,
        code: parsed.code,
        name: parsed.name,
        score,
        prevScore,
        delta,
        spectrum,
        quintile: parsed.quintile !== undefined ? parsed.quintile : (prev?.quintile ?? null),
        isPriority: parsed.isPriority ?? prev?.isPriority ?? false,
        rootCauseLv1: parsed.rootCauseLv1 ?? prev?.rootCauseLv1 ?? "",
        rootCauseLv2: parsed.rootCauseLv2 ?? prev?.rootCauseLv2 ?? "",
        reflectionNote: parsed.reflectionNote ?? prev?.reflectionNote ?? "",
        sdmReadiness: parsed.sdmReadiness ?? prev?.sdmReadiness ?? 3,
        budgetFeasibility: parsed.budgetFeasibility ?? prev?.budgetFeasibility ?? 3,
        priorityScore: 0
      };
      ind.priorityScore = computeMcdaScore(ind);
      if (existingIdx >= 0) store.indicators[existingIdx] = ind;
      else store.indicators.push(ind);
      store.indicators.sort((a, b) => b.priorityScore - a.priorityScore || a.code.localeCompare(b.code));
      savePbdStore(store);
      auditPbd(user, "Simpan Indikator/IRB", `${pbdProgramLabel(ind.program)} · ${ind.code} ${ind.name}`);
      return NextResponse.json({ ok: true, store });
    }

    if (action === "delete-indicator") {
      const id = String(body.id || "");
      const removedRktIds = new Set(store.rktActivities.filter(a => a.indicatorId === id).map(a => a.id));
      store.indicators = store.indicators.filter(i => i.id !== id);
      store.rktActivities = store.rktActivities.filter(a => a.indicatorId !== id);
      store.rkasItems = store.rkasItems.filter(r => !removedRktIds.has(r.rktActivityId));
      savePbdStore(store);
      auditPbd(user, "Hapus Indikator", id);
      return NextResponse.json({ ok: true, store });
    }

    if (action === "save-rkt") {
      const parsed = rktInputSchema.parse(body.record);
      const id = parsed.id || `rkt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const existingIdx = store.rktActivities.findIndex(a => a.id === id);
      const prevAct = existingIdx >= 0 ? store.rktActivities[existingIdx] : undefined;
      const ind = store.indicators.find(i => i.id === parsed.indicatorId);
      const item: PbdRktActivity = {
        ...prevAct,
        id,
        program: parsed.program || ind?.program || prevAct?.program || "UMUM",
        indicatorId: parsed.indicatorId,
        benahiActivity: parsed.benahiActivity,
        implementationDetail: parsed.implementationDetail ?? prevAct?.implementationDetail ?? "",
        impactLevel: parsed.impactLevel || prevAct?.impactLevel || "Tinggi",
        timeframe: parsed.timeframe ?? prevAct?.timeframe ?? "Sepanjang Tahun",
        responsibleRole: parsed.responsibleRole ?? prevAct?.responsibleRole ?? "Kepala PKBM & Tutor",
        successMetric: parsed.successMetric ?? prevAct?.successMetric ?? "",
        arkasSuggestion: parsed.arkasSuggestion ?? prevAct?.arkasSuggestion ?? "",
        source: prevAct?.source === "AI" ? "AI" : "MANUAL",
        needsBudget: parsed.needsBudget,
        status: prevAct?.status || "DRAFT",
        updatedAt: new Date().toISOString()
      };
      if (existingIdx >= 0) store.rktActivities[existingIdx] = item;
      else store.rktActivities.push(item);
      savePbdStore(store);
      auditPbd(user, "Simpan Kegiatan RKT", `${item.benahiActivity} (${item.needsBudget ? "Berbiaya" : "Non-Biaya"})`);
      return NextResponse.json({ ok: true, store });
    }

    if (action === "delete-rkt") {
      const id = String(body.id || "");
      store.rktActivities = store.rktActivities.filter(a => a.id !== id);
      store.rkasItems = store.rkasItems.filter(r => r.rktActivityId !== id);
      savePbdStore(store);
      auditPbd(user, "Hapus Kegiatan RKT", id);
      return NextResponse.json({ ok: true, store });
    }

    if (action === "save-rkas") {
      const parsed = rkasInputSchema.parse(body.record);
      const id = parsed.id || `rkas-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const totalPrice = Math.round(parsed.volume * parsed.unitPrice);
      const rkt = store.rktActivities.find(a => a.id === parsed.rktActivityId);
      const ind = store.indicators.find(i => i.id === rkt?.indicatorId);
      const existingIdx = store.rkasItems.findIndex(r => r.id === id);
      const item: PbdRkasItem = {
        id,
        program: parsed.program || rkt?.program || ind?.program || "UMUM",
        rktActivityId: parsed.rktActivityId,
        arkasCode: parsed.arkasCode || "",
        itemName: parsed.itemName,
        month: parsed.month || (existingIdx >= 0 ? store.rkasItems[existingIdx].month : "Maret"),
        stage: parsed.stage || (existingIdx >= 0 ? store.rkasItems[existingIdx].stage : "Tahap 1"),
        volume: parsed.volume,
        unit: parsed.unit,
        unitPrice: parsed.unitPrice,
        totalPrice,
        fundingSource: parsed.fundingSource,
        component: parsed.component
      };
      if (existingIdx >= 0) store.rkasItems[existingIdx] = item;
      else store.rkasItems.push(item);
      savePbdStore(store);
      auditPbd(user, "Simpan Item RKAS", `${item.itemName} (Rp${totalPrice.toLocaleString("id-ID")})`);
      return NextResponse.json({ ok: true, store });
    }

    if (action === "delete-rkas") {
      const id = String(body.id || "");
      store.rkasItems = store.rkasItems.filter(r => r.id !== id);
      savePbdStore(store);
      auditPbd(user, "Hapus Item RKAS", id);
      return NextResponse.json({ ok: true, store });
    }

    if (action === "approve-rkt") {
      if (!canApprovePbd(user.role)) {
        return NextResponse.json({ error: "Persetujuan & penguncian RKT khusus Kepala PKBM atau Administrator." }, { status: 403 });
      }
      store.rktActivities = store.rktActivities.map(a => ({ ...a, status: "APPROVED" as const }));
      const totalRkas = store.rkasItems.reduce((sum, i) => sum + i.totalPrice, 0);
      const ver = store.snapshots.filter(s => s.year === store.year).length + 1;
      store.snapshots.unshift({
        id: `snap-${Date.now()}`,
        program: "ALL",
        year: store.year,
        version: `RKT_${store.year}_v${ver}_Final`,
        approvedBy: user.name,
        approvedAt: new Date().toISOString(),
        totalRkt: store.rktActivities.length,
        totalRkas,
        budgetTotal: store.paguReguler + store.paguKinerja
      });
      savePbdStore(store);
      auditPbd(user, "Setujui & Kunci RKT", `RKT_${store.year}_v${ver}_Final (${store.rktActivities.length} kegiatan)`);
      return NextResponse.json({ ok: true, store });
    }

    return NextResponse.json({ error: "Tindakan PBD tidak dikenali." }, { status: 400 });
  } catch (e) {
    const msg = errorMessage(e);
    const status = /login|sesi|autentikasi|unauthorized/i.test(msg) ? 401 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
