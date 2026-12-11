import { NextRequest, NextResponse } from "next/server";
import { backup, DatabaseSync } from "node:sqlite";
import { copyFile, mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { requireUser } from "@/lib/auth";
import { audit, closeDb, db } from "@/lib/db";
import { isSameOrigin } from "@/lib/request";
import { errorMessage } from "@/lib/validation";

export const runtime = "nodejs";

const restoreState = globalThis as unknown as { eraporRestoreRunning?: boolean };

export async function GET() {
  let path = "";
  try {
    const user = await requireUser(["admin", "operator"]);
    const dir = resolve("backups");
    await mkdir(dir, { recursive: true });
    path = resolve(dir, `download-${randomUUID()}.sqlite`);
    audit(user.name, "Unduh backup", "Salinan database konsisten");
    await backup(db(), path);
    const file = await readFile(path);
    return new NextResponse(new Uint8Array(file), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="erapor-${new Date().toISOString().slice(0, 10)}.sqlite"`,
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
  restoreState.eraporRestoreRunning = true;
  try {
    if (!isSameOrigin(req)) return NextResponse.json({ error: "Origin tidak diizinkan." }, { status: 403 });
    const user = await requireUser(["admin"]);
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File) || file.size < 100 || file.size > 100_000_000) {
      throw new Error("Pilih berkas backup SQLite yang valid (maksimal 100 MB).");
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const header = new TextDecoder().decode(bytes.slice(0, 16));
    if (header !== "SQLite format 3\0") {
      throw new Error("Berkas bukan database SQLite yang valid.");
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

    // Tutup koneksi aktif, ganti database target + bersihkan WAL/SHM, lalu buka kembali dan hapus sesi lama
    const dbPath = resolve(/* turbopackIgnore: true */ process.env.DATABASE_PATH || "data/erapor.sqlite");
    closeDb();
    await unlink(`${dbPath}-wal`).catch(() => {});
    await unlink(`${dbPath}-shm`).catch(() => {});
    await copyFile(tempPath, dbPath);

    const restoredDb = db();
    restoredDb.prepare("DELETE FROM sessions").run();
    audit(user.name, "Restore database", `Dipulihkan dari ${file.name}; salinan pengaman tersimpan`);

    return NextResponse.json({ ok: true, message: "Database berhasil dipulihkan. Silakan masuk kembali." });
  } catch (e) {
    return NextResponse.json({ error: errorMessage(e) }, { status: 400 });
  } finally {
    restoreState.eraporRestoreRunning = false;
    if (tempPath) await unlink(tempPath).catch(() => {});
  }
}
