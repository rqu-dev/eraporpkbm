import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { all, audit, db, institution, transaction } from "./db";
import { APP_VERSION } from "./version";
import type { Classroom, Grade, Homeroom, MidtermGrade, Objective, Report, Student, Subject } from "./types";

export interface ModelBundleTables {
  records: { kind: string; id: string; data: string }[];
  settings: { key: string; value: string }[];
  credentials: { user_id: string; email: string; password: string }[];
  audit: { id: string; at: string; actor: string; action: string; detail: string; device: string }[];
  portal_keys: { student_id: string; hash: string; expires: number }[];
  jobs: { id: string; kind: string; user_id: string; status: string; progress: number; total: number; params: string; result_path: string; error: string; created_at: string; updated_at: string }[];
}

export interface ModelBundle {
  format: "eraporpk-model-bundle";
  schemaVersion: 1;
  appVersion: string;
  exportedAt: string;
  sourceEngine: "sqlite";
  targetEngines: ("sqlite" | "postgresql")[];
  institution: { name: string; npsn: string; semester: string };
  counts: Record<keyof ModelBundleTables, number>;
  checksum: string;
  tables: ModelBundleTables;
}

function bundleDigest(tables: ModelBundleTables): string {
  return createHash("sha256").update(JSON.stringify(tables)).digest("hex");
}

function readAllTables(): ModelBundleTables {
  const conn = db();
  return {
    records: conn.prepare("SELECT kind, id, data FROM records ORDER BY kind, id").all() as ModelBundleTables["records"],
    settings: conn.prepare("SELECT key, value FROM settings ORDER BY key").all() as ModelBundleTables["settings"],
    credentials: conn.prepare("SELECT user_id, email, password FROM credentials ORDER BY user_id").all() as ModelBundleTables["credentials"],
    audit: conn.prepare("SELECT id, at, actor, action, detail, device FROM audit ORDER BY at, id").all() as ModelBundleTables["audit"],
    portal_keys: conn.prepare("SELECT student_id, hash, expires FROM portal_keys ORDER BY student_id").all() as ModelBundleTables["portal_keys"],
    jobs: conn.prepare("SELECT id, kind, user_id, status, progress, total, params, result_path, error, created_at, updated_at FROM jobs ORDER BY created_at, id").all() as ModelBundleTables["jobs"]
  };
}

export function exportModelBundle(): ModelBundle {
  const profile = institution();
  const tables = readAllTables();
  return {
    format: "eraporpk-model-bundle",
    schemaVersion: 1,
    appVersion: APP_VERSION,
    exportedAt: new Date().toISOString(),
    sourceEngine: "sqlite",
    targetEngines: ["sqlite", "postgresql"],
    institution: { name: profile.name, npsn: profile.npsn, semester: profile.semester },
    counts: {
      records: tables.records.length,
      settings: tables.settings.length,
      credentials: tables.credentials.length,
      audit: tables.audit.length,
      portal_keys: tables.portal_keys.length,
      jobs: tables.jobs.length
    },
    checksum: bundleDigest(tables),
    tables
  };
}

export function restoreModelBundle(rawText: string, actor: string, sourceFileName = "model-bundle.json") {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error("Berkas backup model bukan JSON yang valid.");
  }
  const bundle = parsed as Partial<ModelBundle>;
  if (bundle.format !== "eraporpk-model-bundle" || bundle.schemaVersion !== 1 || !bundle.tables || typeof bundle.checksum !== "string") {
    throw new Error("Format backup model eRaporPK tidak dikenali atau versi skema tidak didukung.");
  }
  const tables = bundle.tables as ModelBundleTables;
  for (const key of ["records", "settings", "credentials", "audit", "portal_keys", "jobs"] as const) {
    if (!Array.isArray(tables[key])) throw new Error(`Tabel ${key} tidak ditemukan pada berkas backup model.`);
  }
  const expectedChecksum = bundleDigest(tables);
  if (expectedChecksum !== bundle.checksum) {
    throw new Error("Checksum SHA-256 backup model tidak cocok. Berkas mungkin rusak atau telah diubah.");
  }
  if (!tables.credentials.length) {
    throw new Error("Backup model tidak memiliki akun kredensial administrator.");
  }

  return transaction(() => {
    const conn = db();
    conn.exec("DELETE FROM sessions; DELETE FROM attempts; DELETE FROM records; DELETE FROM settings; DELETE FROM credentials; DELETE FROM audit; DELETE FROM portal_keys; DELETE FROM jobs;");
    const insRec = conn.prepare("INSERT INTO records(kind,id,data) VALUES(?,?,?)");
    for (const r of tables.records) insRec.run(String(r.kind), String(r.id), String(r.data));
    const insSet = conn.prepare("INSERT INTO settings(key,value) VALUES(?,?)");
    for (const s of tables.settings) insSet.run(String(s.key), String(s.value));
    const insCred = conn.prepare("INSERT INTO credentials(user_id,email,password) VALUES(?,?,?)");
    for (const c of tables.credentials) insCred.run(String(c.user_id), String(c.email), String(c.password));
    const insAudit = conn.prepare("INSERT INTO audit(id,at,actor,action,detail,device) VALUES(?,?,?,?,?,?)");
    for (const a of tables.audit) insAudit.run(String(a.id), String(a.at), String(a.actor), String(a.action), String(a.detail), String(a.device || ""));
    const insPortal = conn.prepare("INSERT INTO portal_keys(student_id,hash,expires) VALUES(?,?,?)");
    for (const p of tables.portal_keys) insPortal.run(String(p.student_id), String(p.hash), Number(p.expires));
    const insJob = conn.prepare("INSERT INTO jobs(id,kind,user_id,status,progress,total,params,result_path,error,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)");
    for (const j of tables.jobs) insJob.run(String(j.id), String(j.kind), String(j.user_id), String(j.status), Number(j.progress), Number(j.total), String(j.params), String(j.result_path || ""), String(j.error || ""), String(j.created_at), String(j.updated_at));
    audit(actor, "Restore backup model", `Dipulihkan dari ${sourceFileName} · ${tables.records.length} record · SHA-256 terverifikasi`);
    return { records: tables.records.length, settings: tables.settings.length, checksum: expectedChecksum };
  });
}

function sqlLiteral(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "0";
  return `'${String(v).replace(/'/g, "''")}'`;
}

function sqlJsonb(raw: string): string {
  // Pastikan string adalah JSON valid sebelum cast ke ::jsonb di PostgreSQL
  const normalized = JSON.stringify(JSON.parse(raw));
  return `${sqlLiteral(normalized)}::jsonb`;
}

export function exportPostgresSql(): string {
  const schemaPath = resolve("db", "postgres", "schema.sql");
  const schemaSql = readFileSync(schemaPath, "utf8");
  const tables = readAllTables();
  const profile = institution();
  const checksum = bundleDigest(tables);
  const lines: string[] = [
    "--",
    "-- PostgreSQL database dump",
    "--",
    `-- Format: eraporpk-postgres-backup`,
    `-- SchemaVersion: 1`,
    `-- Checksum: ${checksum}`,
    `-- Dump Migrasi PostgreSQL eRaporPK v${APP_VERSION}`,
    `-- Lembaga: ${profile.name.replace(/[\r\n]+/g, " ")} (NPSN: ${profile.npsn || "-"})`,
    `-- Semester aktif: ${profile.semester.replace(/[\r\n]+/g, " ")}`,
    `-- Dibuat pada: ${new Date().toISOString()}`,
    "--",
    "",
    "SET statement_timeout = 0;",
    "SET client_encoding = 'UTF8';",
    "SET standard_conforming_strings = on;",
    "SET check_function_bodies = false;",
    "SET xmloption = content;",
    "SET client_min_messages = warning;",
    "SET row_security = off;",
    "",
    "BEGIN;",
    "",
    schemaSql.trim(),
    ""
  ];
  for (const r of tables.records) {
    lines.push(`INSERT INTO records (kind, id, data) VALUES (${sqlLiteral(r.kind)}, ${sqlLiteral(r.id)}, ${sqlJsonb(r.data)}) ON CONFLICT (kind, id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW();`);
  }
  for (const s of tables.settings) {
    lines.push(`INSERT INTO settings (key, value) VALUES (${sqlLiteral(s.key)}, ${sqlJsonb(s.value)}) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW();`);
  }
  for (const c of tables.credentials) {
    lines.push(`INSERT INTO credentials (user_id, email, password) VALUES (${sqlLiteral(c.user_id)}, ${sqlLiteral(c.email)}, ${sqlLiteral(c.password)}) ON CONFLICT (user_id) DO UPDATE SET email = EXCLUDED.email, password = EXCLUDED.password;`);
  }
  for (const a of tables.audit) {
    lines.push(`INSERT INTO audit (id, at, actor, action, detail, device) VALUES (${sqlLiteral(a.id)}, ${sqlLiteral(a.at)}::timestamptz, ${sqlLiteral(a.actor)}, ${sqlLiteral(a.action)}, ${sqlLiteral(a.detail)}, ${sqlLiteral(a.device || "")}) ON CONFLICT (id) DO NOTHING;`);
  }
  for (const p of tables.portal_keys) {
    lines.push(`INSERT INTO portal_keys (student_id, hash, expires) VALUES (${sqlLiteral(p.student_id)}, ${sqlLiteral(p.hash)}, ${sqlLiteral(p.expires)}) ON CONFLICT (student_id) DO UPDATE SET hash = EXCLUDED.hash, expires = EXCLUDED.expires;`);
  }
  for (const j of tables.jobs) {
    lines.push(`INSERT INTO jobs (id, kind, user_id, status, progress, total, params, result_path, error, created_at, updated_at) VALUES (${sqlLiteral(j.id)}, ${sqlLiteral(j.kind)}, ${sqlLiteral(j.user_id)}, ${sqlLiteral(j.status)}, ${sqlLiteral(j.progress)}, ${sqlLiteral(j.total)}, ${sqlJsonb(j.params || "{}")}, ${sqlLiteral(j.result_path || "")}, ${sqlLiteral(j.error || "")}, ${sqlLiteral(j.created_at)}::timestamptz, ${sqlLiteral(j.updated_at)}::timestamptz) ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, progress = EXCLUDED.progress, total = EXCLUDED.total, params = EXCLUDED.params, updated_at = EXCLUDED.updated_at;`);
  }
  lines.push("", "COMMIT;", "");
  return lines.join("\n");
}

function parseSqlValues(valuesText: string): (string | number)[] {
  const out: (string | number)[] = [];
  let i = 0;
  const n = valuesText.length;
  while (i < n) {
    while (i < n && /\s/.test(valuesText[i])) i++;
    if (i >= n) break;
    if (valuesText[i] === "'") {
      i++;
      let s = "";
      while (i < n) {
        if (valuesText[i] === "'") {
          if (i + 1 < n && valuesText[i + 1] === "'") {
            s += "'";
            i += 2;
          } else {
            i++;
            break;
          }
        } else {
          s += valuesText[i++];
        }
      }
      // skip optional PostgreSQL type cast like ::jsonb or ::timestamptz
      while (i < n && valuesText[i] !== ",") i++;
      out.push(s);
    } else {
      let token = "";
      while (i < n && valuesText[i] !== ",") token += valuesText[i++];
      const trimmed = token.trim();
      if (/^-?\d+(\.\d+)?$/.test(trimmed)) out.push(Number(trimmed));
      else if (/^NULL$/i.test(trimmed)) out.push("");
      else out.push(trimmed);
    }
    if (i < n && valuesText[i] === ",") i++;
  }
  return out;
}

export function restorePostgresSql(rawSql: string, actor: string, sourceFileName = "backup.sql") {
  if (!/INSERT\s+INTO\s+(records|settings|credentials|audit|portal_keys|jobs)\s*\(/i.test(rawSql)) {
    throw new Error("Format backup PostgreSQL (.sql) tidak dikenali atau tidak berisi tabel eRaporPK.");
  }

  const tables: ModelBundleTables = {
    records: [],
    settings: [],
    credentials: [],
    audit: [],
    portal_keys: [],
    jobs: []
  };

  const stmtRegex = /^INSERT INTO (records|settings|credentials|audit|portal_keys|jobs) \([^)]+\) VALUES \(([\s\S]*?)\) ON CONFLICT /;
  for (const line of rawSql.split(/\r?\n/)) {
    const m = stmtRegex.exec(line.trim());
    if (!m) continue;
    const table = m[1] as keyof ModelBundleTables;
    const vals = parseSqlValues(m[2]);
    if (table === "records" && vals.length >= 3) {
      tables.records.push({ kind: String(vals[0]), id: String(vals[1]), data: String(vals[2]) });
    } else if (table === "settings" && vals.length >= 2) {
      tables.settings.push({ key: String(vals[0]), value: String(vals[1]) });
    } else if (table === "credentials" && vals.length >= 3) {
      tables.credentials.push({ user_id: String(vals[0]), email: String(vals[1]), password: String(vals[2]) });
    } else if (table === "audit" && vals.length >= 6) {
      tables.audit.push({ id: String(vals[0]), at: String(vals[1]), actor: String(vals[2]), action: String(vals[3]), detail: String(vals[4]), device: String(vals[5]) });
    } else if (table === "portal_keys" && vals.length >= 3) {
      tables.portal_keys.push({ student_id: String(vals[0]), hash: String(vals[1]), expires: Number(vals[2]) });
    } else if (table === "jobs" && vals.length >= 11) {
      tables.jobs.push({ id: String(vals[0]), kind: String(vals[1]), user_id: String(vals[2]), status: String(vals[3]), progress: Number(vals[4]), total: Number(vals[5]), params: String(vals[6]), result_path: String(vals[7]), error: String(vals[8]), created_at: String(vals[9]), updated_at: String(vals[10]) });
    }
  }

  const checksumMatch = /^--\s*Checksum:\s*([a-f0-9]{64})\s*$/im.exec(rawSql);
  const actualChecksum = bundleDigest(tables);
  if (checksumMatch && checksumMatch[1] !== actualChecksum) {
    throw new Error("Checksum SHA-256 backup PostgreSQL (.sql) tidak cocok. Berkas mungkin rusak atau telah diubah.");
  }
  if (!tables.credentials.length) {
    throw new Error("Backup PostgreSQL (.sql) tidak memiliki akun kredensial administrator.");
  }

  return transaction(() => {
    const conn = db();
    conn.exec("DELETE FROM sessions; DELETE FROM attempts; DELETE FROM records; DELETE FROM settings; DELETE FROM credentials; DELETE FROM audit; DELETE FROM portal_keys; DELETE FROM jobs;");
    const insRec = conn.prepare("INSERT INTO records(kind,id,data) VALUES(?,?,?)");
    for (const r of tables.records) insRec.run(r.kind, r.id, r.data);
    const insSet = conn.prepare("INSERT INTO settings(key,value) VALUES(?,?)");
    for (const s of tables.settings) insSet.run(s.key, s.value);
    const insCred = conn.prepare("INSERT INTO credentials(user_id,email,password) VALUES(?,?,?)");
    for (const c of tables.credentials) insCred.run(c.user_id, c.email, c.password);
    const insAudit = conn.prepare("INSERT INTO audit(id,at,actor,action,detail,device) VALUES(?,?,?,?,?,?)");
    for (const a of tables.audit) insAudit.run(a.id, a.at, a.actor, a.action, a.detail, a.device);
    const insPortal = conn.prepare("INSERT INTO portal_keys(student_id,hash,expires) VALUES(?,?,?)");
    for (const p of tables.portal_keys) insPortal.run(p.student_id, p.hash, p.expires);
    const insJob = conn.prepare("INSERT INTO jobs(id,kind,user_id,status,progress,total,params,result_path,error,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)");
    for (const j of tables.jobs) insJob.run(j.id, j.kind, j.user_id, j.status, j.progress, j.total, j.params, j.result_path, j.error, j.created_at, j.updated_at);
    audit(actor, "Restore backup PostgreSQL", `Dipulihkan dari ${sourceFileName} · ${tables.records.length} record · SHA-256 ${actualChecksum.slice(0, 12)}`);
    return { records: tables.records.length, settings: tables.settings.length, checksum: actualChecksum };
  });
}

function toSemesterId(semester: string): string {
  const year = semester.match(/(\d{4})/)?.[1] || String(new Date().getFullYear());
  return `${year}${/genap|2$/i.test(semester) ? "2" : "1"}`;
}

export function exportEraporCompatPackage() {
  const profile = institution();
  const semester = profile.semester;
  const semesterId = toSemesterId(semester);
  const classrooms = all<Classroom>("classrooms").filter(c => c.semester === semester);
  const classIds = new Set(classrooms.map(c => c.id));
  const students = all<Student>("students").filter(s => classIds.has(s.classroomId));
  const studentIds = new Set(students.map(s => s.id));
  const subjects = all<Subject>("subjects").filter(s => s.semester === semester);
  const subjectIds = new Set(subjects.map(s => s.id));
  const objectives = all<Objective>("objectives").filter(o => subjectIds.has(o.subjectId));
  const published = all<Report>("reports").filter(r => r.semester === semester && r.status === "PUBLISHED" && studentIds.has(r.studentId));
  const latestPublished = new Map<string, Report>();
  for (const r of published) {
    if (!latestPublished.has(r.studentId) || latestPublished.get(r.studentId)!.revision < r.revision) {
      latestPublished.set(r.studentId, r);
    }
  }
  const midtermGrades = all<MidtermGrade>("midtermGrades").filter(m => m.semester === semester && studentIds.has(m.studentId));
  const homerooms = all<Homeroom>("homeroom").filter(h => h.semester === semester && studentIds.has(h.studentId));
  const warnings: string[] = [];
  const unmappedSubjects = subjects.filter(s => !s.dapodikId);
  if (unmappedSubjects.length) warnings.push(`${unmappedSubjects.length} mata pelajaran belum memiliki mata_pelajaran_id Dapodik.`);
  const missingNisn = students.filter(s => !s.nisn);
  if (missingNisn.length) warnings.push(`${missingNisn.length} warga belajar belum memiliki NISN.`);

  const payload = {
    format: "eraporpk-kemendikdasmen-compat",
    schemaVersion: 1,
    appVersion: APP_VERSION,
    exportedAt: new Date().toISOString(),
    compatibilityNote: "Paket data terstruktur selaras kaidah semester_id dan pemetaan Dapodik/e-Rapor Kemendikdasmen. eRaporPK bukan aplikasi e-Rapor resmi pemerintah; pengiriman resmi ke Dapodik tetap melalui Web Service Dapodik.",
    semester,
    semester_id: semesterId,
    sekolah: {
      nama: profile.name,
      npsn: profile.npsn,
      alamat: profile.address,
      kota: profile.city,
      kepala_satuan: profile.head,
      nip_kepala: profile.headNip,
      kurikulum: profile.curriculum
    },
    rombongan_belajar: classrooms.map(c => ({
      rombongan_belajar_id: c.id.replace(/^dapodik:/, ""),
      nama: c.name,
      paket: `Paket ${c.program}`,
      fase: c.phase,
      tingkat_pendidikan: c.level,
      semester_id: semesterId
    })),
    peserta_didik: students.map(s => ({
      peserta_didik_id: s.id.replace(/^dapodik:/, ""),
      rombongan_belajar_id: s.classroomId.replace(/^dapodik:/, ""),
      nama: s.name,
      nisn: s.nisn,
      nipd: s.nis,
      jenis_kelamin: s.gender,
      tempat_lahir: s.birthPlace,
      tanggal_lahir: s.birthDate
    })),
    mata_pelajaran: subjects.map(s => ({
      id: s.id,
      mata_pelajaran_id: s.dapodikId || "",
      kode: s.code,
      nama: s.reportName || s.name,
      nama_singkat: s.shortName || "",
      paket: `Paket ${s.program}`,
      kelompok: s.group,
      skk: s.skk
    })),
    tujuan_pembelajaran: objectives.map(o => ({
      id: o.id,
      subject_id: o.subjectId,
      kode: o.code,
      fase: o.phase || "",
      deskripsi: o.description,
      pengalaman_belajar: o.experience
    })),
    nilai_rapor_terbit: [...latestPublished.values()].flatMap(r =>
      r.snapshot.grades.map((g: Grade & { subject: Subject }) => ({
        peserta_didik_id: r.studentId.replace(/^dapodik:/, ""),
        rombongan_belajar_id: r.snapshot.classroom.id.replace(/^dapodik:/, ""),
        semester_id: semesterId,
        mata_pelajaran_id: g.subject.dapodikId || "",
        kode_mapel: g.subject.code,
        nilai_akhir: g.score,
        capaian_kompetensi: g.description,
        revisi_rapor: r.revision,
        checksum_snapshot: r.checksum
      }))
    ),
    nilai_pts: midtermGrades.map(m => ({
      peserta_didik_id: m.studentId.replace(/^dapodik:/, ""),
      subject_id: m.subjectId,
      semester_id: semesterId,
      nilai_pts: m.score,
      catatan: m.description
    })),
    kehadiran_dan_catatan: homerooms.map(h => ({
      peserta_didik_id: h.studentId.replace(/^dapodik:/, ""),
      semester_id: semesterId,
      sakit: h.sick,
      izin: h.permitted,
      tanpa_keterangan: h.absent,
      ekstrakurikuler: h.extracurricular,
      kokurikuler: h.cocurricular,
      prestasi: h.achievement,
      catatan_wali: h.note,
      keputusan: h.decision
    })),
    warnings
  };

  return {
    ...payload,
    checksum: createHash("sha256").update(JSON.stringify(payload)).digest("hex")
  };
}
