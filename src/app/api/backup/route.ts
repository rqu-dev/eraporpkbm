import { NextRequest, NextResponse } from "next/server";
import { backup, DatabaseSync } from "node:sqlite";
import { copyFile, mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { requireUser } from "@/lib/auth";
import { audit, closeDb, db, institution } from "@/lib/db";
import { exportEraporCompatPackage, exportModelBundle, exportPostgresSql, restoreModelBundle, restorePostgresSql } from "@/lib/backup-model";
import { isJobQueueRunning } from "@/lib/jobs";
import { isSameOrigin } from "@/lib/request";
import { errorMessage } from "@/lib/validation";

export const runtime = "nodejs";

const restoreState = globalThis as unknown as { eraporRestoreRunning?: boolean };

export async function GET(req: NextRequest) {
  let path = "";
  try {
    const user = await requireUser(["admin", "operator"]);
    const format = (req.nextUrl.searchParams.get("format") || "postgres").toLowerCase();
    const today = new Date().toISOString().slice(0, 10);
    if (format === "postgres" || format === "sql") {
      const sql = exportPostgresSql();
      const npsn = (institution().npsn || "").replace(/[^0-9A-Za-z]/g, "");
      const fileName = npsn ? `backup-eraporpk-${npsn}-${today}.sql` : `backup-eraporpk-${today}.sql`;
      audit(user.name, "Unduh backup PostgreSQL", `Backup standar PostgreSQL (.sql, ${(sql.length / 1024).toFixed(1)} KB)`);
      return new NextResponse(sql, {
        headers: {
          "Content-Type": "application/sql; charset=utf-8",
          "Content-Disposition": `attachment; filename="${fileName}"`,
          "Cache-Control": "no-store"
        }
      });
    }
    if (format === "model") {
      const bundle = exportModelBundle();
      audit(user.name, "Unduh backup model", `${bundle.counts.records} record · SHA-256 ${bundle.checksum.slice(0, 12)}`);
      return new NextResponse(JSON.stringify(bundle, null, 2), {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="eraporpk-model-${today}.json"`,
          "Cache-Control": "no-store"
        }
      });
    }
    if (format === "erapor-compat") {
      const pkg = exportEraporCompatPackage();
      audit(user.name, "Unduh paket kompatibel e-Rapor", `${pkg.semester_id} · ${pkg.nilai_rapor_terbit.length} nilai terbit`);
      return new NextResponse(JSON.stringify(pkg, null, 2), {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="eraporpk-compat-${pkg.semester_id}-${today}.json"`,
          "Cache-Control": "no-store"
        }
      });
    }
    const dir = resolve("backups");
    await mkdir(dir, { recursive: true });
    path = resolve(dir, `download-${randomUUID()}.sqlite`);
    audit(user.name, "Unduh backup", "Salinan database konsisten");
    await backup(db(), path);
    const file = await readFile(path);
    return new NextResponse(new Uint8Array(file), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="eraporpk-${today}.sqlite"`,
        "Cache-Control": "no-store"
      }
    });
  } catch (e) {
    return NextResponse.json({ error: errorMessage(e) }, { status: 400 });
  } finally {
    if (path) await unlink(path).catch(() => {});
  }
}

export async function POST(req: NextRequest) {
  let tempPath = "";
  let safetyPath = "";
  if (restoreState.eraporRestoreRunning) {
    return NextResponse.json({ error: "Pemulihan database sedang berjalan. Tunggu sampai selesai." }, { status: 409 });
  }
  if (isJobQueueRunning()) {
    return NextResponse.json({ error: "Antrean arsip ZIP sedang berjalan. Tunggu hingga selesai sebelum melakukan pemulihan database." }, { status: 409 });
  }
  restoreState.eraporRestoreRunning = true;
  try {
    if (!isSameOrigin(req)) return NextResponse.json({ error: "Origin tidak diizinkan." }, { status: 403 });
    const user = await requireUser(["admin"]);
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File) || file.size < 100 || file.size > 100_000_000) {
      throw new Error("Pilih berkas backup PostgreSQL (.sql), Backup Model (.json), atau SQLite (.sqlite) yang valid (maksimal 100 MB).");
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const header = new TextDecoder().decode(bytes.slice(0, 64));
    const lowerName = file.name.toLowerCase();
    const isPostgresSql = lowerName.endsWith(".sql") || header.includes("eraporpk-postgres-backup") || header.trimStart().startsWith("-- Dump Migrasi");
    if (isPostgresSql) {
      const dir = resolve("backups");
      await mkdir(dir, { recursive: true });
      safetyPath = resolve(dir, `pre-restore-${new Date().toISOString().replace(/[:.]/g, "-")}.sql`);
      await writeFile(safetyPath, exportPostgresSql(), "utf8");
      const rawSql = new TextDecoder().decode(bytes);
      const result = restorePostgresSql(rawSql, user.name, file.name);
      return NextResponse.json({
        ok: true,
        message: `Backup PostgreSQL (.sql) berhasil dipulihkan (${result.records} record, SHA-256 terverifikasi). Silakan masuk kembali.`
      });
    }
    const isJsonModel = lowerName.endsWith(".json") || header.trimStart().startsWith("{");
    if (isJsonModel) {
      const dir = resolve("backups");
      await mkdir(dir, { recursive: true });
      safetyPath = resolve(dir, `pre-restore-${new Date().toISOString().replace(/[:.]/g, "-")}.sql`);
      await writeFile(safetyPath, exportPostgresSql(), "utf8");
      const rawText = new TextDecoder().decode(bytes);
      const result = restoreModelBundle(rawText, user.name, file.name);
      return NextResponse.json({
        ok: true,
        message: `Backup model berhasil dipulihkan (${result.records} record, SHA-256 terverifikasi). Silakan masuk kembali.`
      });
    }
    if (!header.startsWith("SQLite format 3\0")) {
      throw new Error("Berkas bukan backup PostgreSQL (.sql), Backup Model (.json), maupun database SQLite (.sqlite) yang valid.");
    }

    const dir = resolve("backups");
    await mkdir(dir, { recursive: true });
    tempPath = resolve(dir, `restore-${randomUUID()}.sqlite`);
    await writeFile(tempPath, bytes);

    // Validasi integritas dan struktur tabel pada berkas backup sebelum diterapkan
    const probe = new DatabaseSync(tempPath, { readOnly: true });
    try {
      const check = probe.prepare("PRAGMA integrity_check").get() as { integrity_check?: string } | undefined;
      if (check?.integrity_check !== "ok") throw new Error("Pemeriksaan integritas backup gagal.");
      const tables = new Set(
        (probe.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]).map(t => t.name)
      );
      for (const reqTable of ["records", "settings", "credentials", "audit"]) {
        if (!tables.has(reqTable)) throw new Error(`Struktur database tidak lengkap (tabel ${reqTable} tidak ditemukan).`);
      }
    } finally {
      probe.close();
    }

    // Simpan salinan pengaman sebelum restore
    safetyPath = resolve(dir, `pre-restore-${new Date().toISOString().replace(/[:.]/g, "-")}.sqlite`);
    await backup(db(), safetyPath);

    // Tutup koneksi aktif, ganti database target + bersihkan WAL/SHM, lalu buka kembali dan hapus sesi lama.
    // Jika terjadi kegagalan di tengah proses, otomatis rollback dari safetyPath.
    const dbPath = resolve(/* turbopackIgnore: true */ process.env.DATABASE_PATH || "data/erapor.sqlite");
    closeDb();
    try {
      await unlink(`${dbPath}-wal`).catch(() => {});
      await unlink(`${dbPath}-shm`).catch(() => {});
      await copyFile(tempPath, dbPath);

      const restoredDb = db();
      const postCheck = restoredDb.prepare("PRAGMA integrity_check").get() as { integrity_check?: string } | undefined;
      if (postCheck?.integrity_check !== "ok") throw new Error("Verifikasi integritas pasca-restore gagal.");
      restoredDb.prepare("DELETE FROM sessions").run();
      audit(user.name, "Restore database", `Dipulihkan dari ${file.name}; salinan pengaman tersimpan`);
    } catch (swapErr) {
      closeDb();
      await unlink(`${dbPath}-wal`).catch(() => {});
      await unlink(`${dbPath}-shm`).catch(() => {});
      if (safetyPath) {
        await copyFile(safetyPath, dbPath).catch(() => {});
        try { db(); } catch {}
      }
      throw swapErr;
    }

    return NextResponse.json({ ok: true, message: "Database berhasil dipulihkan. Silakan masuk kembali." });
  } catch (e) {
    return NextResponse.json({ error: errorMessage(e) }, { status: 400 });
  } finally {
    restoreState.eraporRestoreRunning = false;
    if (tempPath) await unlink(tempPath).catch(() => {});
  }
}
