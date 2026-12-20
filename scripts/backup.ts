import { backup } from "node:sqlite";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { db } from "../src/lib/db";
async function main() {
  await mkdir("backups", { recursive: true });
  const path = resolve("backups", `eraporpk-${new Date().toISOString().replace(/[:.]/g, "-")}.sqlite`);
  await backup(db(), path);
  console.log(`Backup selesai: ${path}`);
  db().close();
}
void main().catch(e => { console.error(e.message); process.exitCode = 1; });
