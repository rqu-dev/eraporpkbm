import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { zipSync } from "fflate";
import { chromium } from "playwright";
import { audit, db, get } from "./db";
import { htmlDocument, printableHtml } from "./printing";
import { accessibleReports, liveWaliNamesMap } from "./report-access";
import type { Account, BatchJob, Report } from "./types";

type JobRow = {
  id: string;
  kind: string;
  user_id: string;
  status: "queued" | "running" | "done" | "failed";
  progress: number;
  total: number;
  params: string;
  result_path: string;
  error: string;
  created_at: string;
  updated_at: string;
};

export type PdfRenderer = (reports: Report[], docType: string, onProgress: (done: number) => void) => Promise<Record<string, Uint8Array>>;

const queueState = globalThis as unknown as { eraporJobRunning?: boolean };

export function isJobQueueRunning(): boolean {
  return Boolean(queueState.eraporJobRunning);
}

function safeParseParams<T extends Record<string, unknown>>(raw: string | null | undefined): T {
  try {
    const parsed = JSON.parse(raw || "{}");
    return parsed && typeof parsed === "object" ? (parsed as T) : ({} as T);
  } catch {
    return {} as T;
  }
}

function jobsDir() {
  const dbPath = resolve(/* turbopackIgnore: true */ process.env.DATABASE_PATH || "data/erapor.sqlite");
  return resolve(/* turbopackIgnore: true */ dirname(dbPath), "jobs");
}

function safeFilePart(value: string) {
  return value.replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "rapor";
}

function toBatchJob(row: JobRow): BatchJob {
  const parsed = safeParseParams<{ classroomId?: string; docType?: string; fileName?: string }>(row.params);
  return {
    id: row.id,
    kind: "pdf-zip",
    status: row.status,
    progress: row.progress,
    total: row.total,
    classroomId: parsed.classroomId || "",
    docType: parsed.docType || "report",
    error: row.error || undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    fileName: parsed.fileName
  };
}

function recoverInterruptedJobs() {
  if (queueState.eraporJobRunning) return;
  db().prepare("UPDATE jobs SET status='failed', error=?, updated_at=? WHERE status='running'")
    .run("Proses terhenti sebelum selesai. Tekan Ulangi untuk melanjutkan.", new Date().toISOString());
}

async function defaultRenderPdf(reports: Report[], docType: string, onProgress: (done: number) => void): Promise<Record<string, Uint8Array>> {
  const browser = await chromium.launch({ headless: true });
  const files: Record<string, Uint8Array> = {};
  try {
    const page = await browser.newPage();
    await page.route("**/*", route => route.abort());
    const usedNames = new Set<string>();
    for (let i = 0; i < reports.length; i++) {
      const report = reports[i];
      await page.setContent(htmlDocument(printableHtml([report], docType, { waliNames: liveWaliNamesMap() })), { waitUntil: "load", timeout: 30000 });
      const pdf = await page.pdf({
        width: "215mm",
        height: "330mm",
        printBackground: true,
        preferCSSPageSize: true
      });
      const base = `${safeFilePart(report.snapshot.classroom.name)}/${safeFilePart(report.snapshot.student.nisn || report.snapshot.student.id)}_${safeFilePart(report.snapshot.student.name)}_v${report.revision}`;
      let name = `${base}.pdf`;
      for (let n = 2; usedNames.has(name); n++) name = `${base}-${n}.pdf`;
      usedNames.add(name);
      files[name] = new Uint8Array(pdf);
      onProgress(i + 1);
    }
    return files;
  } finally {
    await browser.close().catch(() => {});
  }
}

async function runJob(row: JobRow, renderer: PdfRenderer = defaultRenderPdf) {
  const now = () => new Date().toISOString();
  const params = safeParseParams<{ classroomId?: string; docType?: string; role?: string; reportIds?: string[]; semester?: string }>(row.params);
  const owner = get<Account>("users", row.user_id);
  if (!owner || !owner.active) {
    db().prepare("UPDATE jobs SET status='failed', error=?, updated_at=? WHERE id=?").run("Akun pembuat pekerjaan tidak ditemukan atau tidak aktif.", now(), row.id);
    return;
  }
  const effectiveOwner: Account = params.role && ["admin", "operator", "kepala", "wali"].includes(params.role)
    ? (owner.role === params.role || owner.extraRoles?.includes(params.role as Account["role"]) ? { ...owner, role: params.role as Account["role"] } : owner)
    : owner;
  if (effectiveOwner.role === "tutor" || effectiveOwner.role === "siswa") {
    db().prepare("UPDATE jobs SET status='failed', error=?, updated_at=? WHERE id=?").run("Izin akun tidak lagi mencakup pengemasan arsip rapor.", now(), row.id);
    return;
  }
  try {
    let reports: Report[] = [];
    if (Array.isArray(params.reportIds) && params.reportIds.length > 0) {
      const seen = new Set<string>();
      for (const id of params.reportIds) {
        if (typeof id !== "string" || !id || seen.has(id)) continue;
        seen.add(id);
        try {
          const report = accessibleReports(effectiveOwner, id, null)[0];
          if (report?.status === "PUBLISHED" && (!params.semester || report.semester === params.semester) && (!params.classroomId || report.snapshot.classroom.id === params.classroomId)) {
            reports.push(report);
          }
        } catch { /* skip inaccessible/stale id */ }
      }
      reports.sort((a, b) => a.snapshot.classroom.name.localeCompare(b.snapshot.classroom.name) || a.snapshot.student.name.localeCompare(b.snapshot.student.name));
    } else {
      reports = accessibleReports(effectiveOwner, null, params.classroomId || null);
      if (params.semester) reports = reports.filter(r => r.semester === params.semester);
    }
    if (!reports.length) throw new Error("Tidak ada rapor terbit untuk dikemas.");
    db().prepare("UPDATE jobs SET status='running', total=?, progress=0, error='', updated_at=? WHERE id=?").run(reports.length, now(), row.id);
    const files = await renderer(reports, params.docType || "report", done => {
      db().prepare("UPDATE jobs SET progress=?, updated_at=? WHERE id=?").run(done, now(), row.id);
    });
    const dir = jobsDir();
    mkdirSync(dir, { recursive: true });
    const outPath = resolve(dir, `${row.id}.zip`);
    const zipped = zipSync(files, { level: 6 });
    await writeFile(outPath, zipped);
    const fileName = `arsip-rapor-${params.classroomId ? safeFilePart(reports[0].snapshot.classroom.name) : "semua"}-${now().slice(0, 10)}.zip`;
    const nextParams = JSON.stringify({ ...params, fileName });
    db().prepare("UPDATE jobs SET status='done', progress=?, total=?, params=?, result_path=?, error='', updated_at=? WHERE id=?")
      .run(reports.length, reports.length, nextParams, outPath, now(), row.id);
    audit(owner.name, "Arsip ZIP PDF selesai", `${reports.length} rapor · ${fileName}`);
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : "Gagal memproses arsip ZIP.";
    const message = rawMsg.includes("Executable doesn't exist") ? "Chromium belum terpasang. Jalankan npx playwright install chromium pada server." : rawMsg;
    db().prepare("UPDATE jobs SET status='failed', error=?, updated_at=? WHERE id=?").run(message, now(), row.id);
    audit(owner.name, "Arsip ZIP PDF gagal", message);
  }
}

export async function drainJobQueue(renderer: PdfRenderer = defaultRenderPdf) {
  if (queueState.eraporJobRunning) return;
  queueState.eraporJobRunning = true;
  try {
    while (true) {
      const next = db().prepare("SELECT * FROM jobs WHERE status='queued' ORDER BY created_at ASC LIMIT 1").get() as JobRow | undefined;
      if (!next) break;
      await runJob(next, renderer);
    }
  } finally {
    queueState.eraporJobRunning = false;
  }
}

export function listJobs(user: Account): BatchJob[] {
  if (user.role === "tutor") return [];
  recoverInterruptedJobs();
  const rows = ["admin", "kepala", "operator"].includes(user.role)
    ? (db().prepare("SELECT * FROM jobs ORDER BY created_at DESC LIMIT 12").all() as JobRow[])
    : (db().prepare("SELECT * FROM jobs WHERE user_id=? ORDER BY created_at DESC LIMIT 12").all(user.id) as JobRow[]);
  return rows.map(toBatchJob);
}

export async function createPdfZipJob(
  user: Account,
  input: { classroomId?: string; docType?: string },
  options?: { immediate?: boolean; renderer?: PdfRenderer }
): Promise<BatchJob> {
  if (user.role === "tutor") throw new Error("Tutor tidak memiliki akses dokumen rapor lengkap.");
  const docType = ["report", "complete", "cover"].includes(input.docType || "") ? input.docType! : "report";
  const classroomId = (input.classroomId || "").trim();
  const reports = accessibleReports(user, null, classroomId || null);
  if (!reports.length) throw new Error("Tidak ada rapor terbit untuk dikemas ke ZIP.");
  if (reports.length > 2000) throw new Error("Maksimal 2.000 rapor per antrean ZIP.");
  const id = randomUUID();
  const now = new Date().toISOString();
  const params = JSON.stringify({ classroomId, docType, role: user.role, semester: reports[0]?.semester, reportIds: reports.map(r => r.id) });
  db().prepare("INSERT INTO jobs VALUES(?,?,?,?,?,?,?,?,?,?,?)")
    .run(id, "pdf-zip", user.id, "queued", 0, reports.length, params, "", "", now, now);
  audit(user.name, "Antrekan ZIP PDF rapor", `${reports.length} rapor · tipe ${docType}`);
  if (options?.immediate) {
    await drainJobQueue(options.renderer);
  } else {
    setImmediate(() => { void drainJobQueue(options?.renderer); });
  }
  const saved = db().prepare("SELECT * FROM jobs WHERE id=?").get(id) as JobRow;
  return toBatchJob(saved);
}

export async function retryPdfZipJob(
  user: Account,
  jobId: string,
  options?: { immediate?: boolean; renderer?: PdfRenderer }
): Promise<BatchJob> {
  if (user.role === "tutor") throw new Error("Tutor tidak memiliki akses dokumen rapor lengkap.");
  recoverInterruptedJobs();
  const row = db().prepare("SELECT * FROM jobs WHERE id=?").get(jobId) as JobRow | undefined;
  if (!row) throw new Error("Pekerjaan tidak ditemukan.");
  if (user.role !== "admin" && row.user_id !== user.id) throw new Error("Anda tidak memiliki izin mengulang pekerjaan ini.");
  if (row.status === "running" || row.status === "queued") throw new Error("Pekerjaan masih dalam antrean atau sedang berjalan.");
  const now = new Date().toISOString();
  db().prepare("UPDATE jobs SET status='queued', progress=0, error='', updated_at=? WHERE id=?").run(now, jobId);
  audit(user.name, "Ulangi ZIP PDF rapor", jobId);
  if (options?.immediate) {
    await drainJobQueue(options.renderer);
  } else {
    setImmediate(() => { void drainJobQueue(options?.renderer); });
  }
  const updated = db().prepare("SELECT * FROM jobs WHERE id=?").get(jobId) as JobRow;
  return toBatchJob(updated);
}

export function readJobZip(user: Account, jobId: string) {
  if (!user.active || user.role === "tutor" || user.role === "siswa") throw new Error("Tutor tidak memiliki akses dokumen rapor lengkap.");
  const row = db().prepare("SELECT * FROM jobs WHERE id=?").get(jobId) as JobRow | undefined;
  if (!row) throw new Error("Arsip pekerjaan tidak ditemukan.");
  if (!["admin", "kepala"].includes(user.role) && row.user_id !== user.id) throw new Error("Anda tidak memiliki izin mengunduh arsip ini.");
  // Periksa ulang izin cakupan saat unduh (ZIP-01) untuk peran non-admin/kepala
  if (!["admin", "kepala", "operator"].includes(user.role)) {
    const params = safeParseParams<{ classroomId?: string; reportIds?: string[] }>(row.params);
    const ids = Array.isArray(params.reportIds) ? params.reportIds : [];
    const stillAllowed = ids.length
      ? ids.some(id => { try { return accessibleReports(user, id, null).length > 0; } catch { return false; } })
      : (() => { try { return accessibleReports(user, null, params.classroomId || null).length > 0; } catch { return false; } })();
    if (!stillAllowed) throw new Error("Izin Anda terhadap cakupan arsip ZIP ini sudah tidak berlaku.");
  }
  if (row.status !== "done" || !row.result_path) throw new Error("Arsip ZIP belum selesai diproses.");
  const base = jobsDir();
  const resolved = resolve(row.result_path);
  if (!resolved.startsWith(base + sep) || !existsSync(resolved)) throw new Error("Berkas arsip ZIP tidak ditemukan di server.");
  const job = toBatchJob(row);
  return { fileName: job.fileName || `arsip-rapor-${job.id.slice(0, 8)}.zip`, bytes: readFileSync(resolved) };
}
