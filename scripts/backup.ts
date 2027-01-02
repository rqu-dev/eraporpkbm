import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { exportPostgresSql } from "../src/lib/backup-model";
import { closeDb } from "../src/lib/db";

async function main() {
  await mkdir("backups", { recursive: true });
  const sql = exportPostgresSql();
  const outPath = resolve("backups", `eraporpk-postgres-${new Date().toISOString().replace(/[:.]/g, "-")}.sql`);
  await writeFile(outPath, sql, "utf8");
  console.log(`Backup standar PostgreSQL selesai: ${outPath}`);
  console.log(`Terapkan ke PostgreSQL 15+ dengan: psql "$DATABASE_URL" -f "${outPath}"`);
  closeDb();
}

void main().catch(e => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
