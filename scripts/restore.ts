import { DatabaseSync } from "node:sqlite";
import { copyFileSync, existsSync, mkdirSync, renameSync, unlinkSync } from "node:fs";
import { dirname, resolve } from "node:path";
const source = process.argv[2];
if (!source || !process.argv.includes("--confirm")) {
  console.error("Hentikan aplikasi terlebih dahulu. Penggunaan: npx tsx scripts/restore.ts <backup.sqlite> --confirm");
  process.exit(1);
}
const path = resolve(process.env.DATABASE_PATH || "data/erapor.sqlite");
if (resolve(source) === path) throw new Error("Sumber dan tujuan harus berbeda.");
const input = new DatabaseSync(resolve(source), { readOnly: true });
const check = input.prepare("PRAGMA integrity_check").get() as { integrity_check: string };
if (check.integrity_check !== "ok") throw new Error("Backup gagal pemeriksaan integritas.");
for (const table of ["records", "settings", "credentials", "sessions", "audit"]) {
  if (!input.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(table)) throw new Error(`Tabel ${table} tidak ditemukan.`);
}
input.close();
mkdirSync(dirname(path), { recursive: true });
// WAL/SHM aktif menandakan koneksi belum ditutup; jangan menimpa database yang sedang berjalan.
if (existsSync(`${path}-wal`) || existsSync(`${path}-shm`)) throw new Error("Database memiliki WAL/SHM. Pastikan semua proses aplikasi sudah dihentikan dan koneksi ditutup bersih.");
if (existsSync(path)) copyFileSync(path, `${path}.before-restore-${Date.now()}`);
const staging = `${path}.restoring`;
try {
  copyFileSync(resolve(source), staging);
  const restored = new DatabaseSync(staging);
  restored.exec("DELETE FROM sessions; DELETE FROM attempts;");
  restored.close();
  renameSync(staging, path);
  console.log(`Pemulihan selesai: ${path}. Semua sesi lama telah diakhiri.`);
} catch (e) { if (existsSync(staging)) unlinkSync(staging); throw e; }
