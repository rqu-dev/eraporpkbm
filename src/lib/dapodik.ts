import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { all, audit, db, institution, put, setSetting, setting, transaction } from "./db";
import { accountRoles } from "./access";
import { formatPersonName, isPrefixAcademicDegree, normalizeAcademicDegree } from "./domain";
import { assertRole, syncDapodikGtk } from "./service";
import { schemas } from "./validation";
import type { Account, AssessmentScore, Assignment, Classroom, Connection, DapodikLesson, Grade, Report, Role, Student, Subject } from "./types";

// Sinkronisasi memakai Web Service lokal aplikasi Dapodik
// (http://<host>:5774/WebService) dengan token dari menu Web Service aplikasi Dapodik.
// Ini kontrak Web Service Dapodik yang diverifikasi langsung terhadap layanan berjalan,
// bukan dokumentasi endpoint resmi Dapodik pusat. Data Dapodik menimpa data tersinkron;
// data lokal, nilai, penugasan dan arsip rapor tidak pernah diubah sinkronisasi.
//
// Cakupan kategori pada menu Dapodik (diverifikasi langsung, bukan asumsi):
// tersedia: sekolah (getSekolah), guru/GTK (getGtk), siswa (getPesertaDidik),
// kelas/rombel (getRombonganBelajar), mata pelajaran (getMataPelajaran),
// pembelajaran (relasi "pembelajaran" dalam getRombonganBelajar) dan ekstrakurikuler
// (getNilai?table=ekskul). TIDAK tersedia pada Web Service ini: kelompok mapel,
// gabung mapel, mapping rapor, logo & TTD, tanggal rapor dan foto siswa — kategori
// tersebut tidak ditarik dan tidak pernah diisi dengan data karangan.
//
// Fakta kontrak yang diuji langsung (Dapodik berjalan di mesin ini):
// - Autentikasi: header "Authorization: Bearer <token>".
// - Galat datang sebagai HTTP 200 berisi blok status internal
//   ("HTTP/1.0 403 Forbidden" + {"success":false,...}) atau teks polos "Access denied...".
// - Parameter semester_id, start dan limit diterima tetapi DIABAIKAN server;
//   seluruh baris selalu dikembalikan sehingga penyaringan semester dilakukan di sini.
// - getSekolah mengirim "rows" sebagai objek tunggal; sisanya array.
const externalId = z.string().min(1).max(120).regex(/^[a-zA-Z0-9_.:-]+$/);
const gtkEntry = z.object({
  id: externalId,
  name: z.string().min(1).max(300),
  titlePrefix: z.string().max(40).optional().default(""),
  titleSuffix: z.string().max(80).optional().default(""),
  email: z.email().max(254),
  role: z.enum(["admin", "operator", "tutor", "wali", "kepala"]),
  extraRoles: z.array(z.enum(["admin", "operator", "tutor", "wali", "kepala"])).max(5).optional().default([]),
  nip: z.string().max(30)
});
// NISN sumber dilonggarkan menjadi digit 0–20; input lokal tetap memakai aturan yang sama
// pada form (boleh kosong atau 10 digit). NPSN sumber juga dilonggarkan karena aplikasi
// Dapodik pada instalasi uji memakai kode non-standar (mis. "P9999292").
const studentEntry = schemas.students.extend({ id: externalId, nisn: z.string().regex(/^\d{0,20}$/, "NISN sumber harus berupa angka.") });
// Pembelajaran rombel: berelasi di dalam baris getRombonganBelajar (bukan endpoint
// terpisah). Kolom diverifikasi langsung terhadap layanan berjalan.
const lessonEntry = z.object({
  id: externalId,
  classroomId: externalId,
  subjectCode: z.string().max(120),
  subjectName: z.string().max(300),
  teacherPtkId: z.string().max(120).default(""),
  jamPerMinggu: z.string().max(30).default(""),
  statusKurikulum: z.string().max(120).default(""),
  indukId: z.string().max(120).default("")
});
// Ekstrakurikuler: getNilai?table=ekskul. Bentuk baris tidak dapat diverifikasi penuh
// karena tabel kosong pada instalasi uji, sehingga kolom yang dikenal dipertahankan
// dan baris tanpa ID stabil memakai sidik jari isi agar tetap tersimpan apa adanya.
const ekskulEntry = z.object({
  id: externalId,
  semester: z.string().max(80).optional(),
  studentId: externalId.optional(),
  rombelId: z.string().max(120).default(""),
  anggotaRombelId: z.string().max(120).default(""),
  name: z.string().max(300).default(""),
  score: z.string().max(50).default(""),
  description: z.string().max(3000).default("")
});
const payloadSchema = z.object({
  institution: z.object({
    name: z.string().min(1).max(300),
    npsn: z.string().min(1).max(30),
    address: z.string().max(1000),
    nss: z.string().max(300).optional(),
    postalCode: z.string().max(20).optional(),
    village: z.string().max(300).optional(),
    district: z.string().max(300).optional(),
    province: z.string().max(300).optional(),
    website: z.string().max(300).optional(),
    city: z.string().max(300).optional(),
    head: z.string().max(300).optional(),
    headNip: z.string().max(300).optional(),
    phone: z.string().max(300).optional(),
    email: z.string().max(254).optional()
  }),
  classrooms: z.array(schemas.classrooms.omit({ tutorId: true, waliId: true }).extend({ id: externalId, waliPtkId: externalId.optional() })).max(2000),
  students: z.array(studentEntry).max(20000),
  gtk: z.array(gtkEntry).max(2000),
  lessons: z.array(lessonEntry).max(20000).default([]),
  eks: z.array(ekskulEntry).max(20000).default([]),
  ekskulGroups: z.array(z.object({ semester: z.string().max(80), name: z.string().min(1).max(300) })).max(20000).optional()
});
type Payload = z.infer<typeof payloadSchema>;
type Stage = { id: string; at: string; counts: Record<string, number>; payload: Payload; url:string; semester:string; warnings?: string[] };
const fallback: Connection = { url: "", status: "Belum terhubung", checkedAt: "", lastSync: "" };
function connection() { return setting<Connection>("connection", fallback); }
function token() { return setting<string>("dapodikToken", ""); }

/* ---------- Pemetaan murni (dapat diuji tanpa jaringan) ---------- */

// Menerima origin (http://localhost:5774) atau alamat lengkap; akhiran /WebService
// ditambahkan hanya bila path kosong agar path kustom tetap dihormati.
export function wsRoot(url: string) {
  const parsed = new URL(url);
  if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) throw new Error("Gunakan URL HTTP(S) tanpa kredensial pada alamat.");
  const path = parsed.pathname.replace(/\/+$/, "");
  return parsed.origin + (path === "" ? "/WebService" : path);
}
// Format semester aktif wajib "2026/2027 Ganjil".
export function parseSemester(label: string) {
  const match = /^(\d{4})\/(\d{4})\s+(Ganjil|Genap)$/i.exec(String(label || "").trim());
  if (!match) throw new Error(`Format semester aktif tidak dikenal: "${label}". Gunakan format "2026/2027 Ganjil".`);
  const name = match[3].toLowerCase() === "ganjil" ? "Ganjil" : "Genap";
  return { label: `${match[1]}/${match[2]} ${name}` };
}
// e-Rapor membangun semester_id dari tahun awal ajaran + 1/2 untuk Ganjil/Genap.
export function semesterFromId(semesterId: string) {
  const match = /^(\d{4})([12])$/.exec(String(semesterId || "").trim());
  if (!match) throw new Error(`semester_id Dapodik tidak dikenal: "${semesterId}".`);
  const year = Number(match[1]);
  const name = match[2] === "1" ? "Ganjil" : "Genap";
  return `${year}/${year + 1} ${name}`;
}
// "Tingkatan 3, Kls 7" / "KELAS 12" -> tingkat.
export function rombelLevel(row: { nama?: unknown; tingkat_pendidikan_id_str?: unknown }) {
  const tingkat = String(row.tingkat_pendidikan_id_str || "");
  const nama = String(row.nama || "");
  return /Kls\s*(\d+)/i.exec(tingkat)?.[1] ?? /\b(\d+)\s*$/.exec(nama.trim())?.[1] ?? "";
}
// Paket diambil dari jurusan/kurikulum Dapodik bila tertulis; jika tidak ada petunjuk,
// diturunkan dari tingkat (≤6 → A, 7–9 → B, ≥10 → C); tanpa petunjuk sama sekali → C.
export function deriveProgram(source: string, level: string): "A" | "B" | "C" {
  const text = String(source || "");
  const explicit = text.match(/\bpaket\s*([abc])\b/i) || text.match(/(?:^|[\s\-_./])([abc])(?:$|[\s\-_./])/i);
  if (explicit) return explicit[1].toUpperCase() as "A" | "B" | "C";
  const n = Number(level);
  if (Number.isFinite(n) && n > 0) return n <= 6 ? "A" : n <= 9 ? "B" : "C";
  return "C";
}
export function derivePhase(program: "A" | "B" | "C", level: string) {
  const n = Number(level);
  if (program === "B") return "D";
  if (!Number.isInteger(n) || n < 1) return "";
  if (program === "A") return n <= 2 ? "A" : n <= 4 ? "B" : "C";
  return n === 10 ? "E" : "F";
}
// Paling sedikit kewenangan: hanya jenis PTK yang dikenal yang mendapat peran mengajar.
export function gtkRole(jenisPtk: string): Role {
  const value = String(jenisPtk || "").trim().toLowerCase();
  if (value === "guru") return "tutor";
  if (value === "kepala sekolah") return "kepala";
  return "operator";
}
// Web Service tidak mengirim email PTK. Domain .invalid (RFC 2606) tidak dapat
// dirutekan sehingga akun ini tidak dapat masuk sampai admin mengisi email asli.
export function gtkEmail(row: { nik?: unknown; nip?: unknown; nuptk?: unknown }, id: string) {
  const local = `${row.nik || row.nip || row.nuptk || ""} ${id}`.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "gtk";
  return `${local.slice(0, 60)}@dapodik.invalid`;
}
// "2026/2027 Ganjil" -> "20261" (tahun ajaran awal + 1/2), sama dengan kaidah e-Rapor.
export function semesterIdFromLabel(label: string) {
  const match = /^(\d{4})\/(\d{4})\s+(Ganjil|Genap)$/i.exec(String(label || "").trim());
  if (!match) throw new Error(`Format semester aktif tidak dikenal: "${label}".`);
  return `${match[1]}${match[3].toLowerCase() === "ganjil" ? "1" : "2"}`;
}
// Pemetaan baris ekstrakurikuler. Pada mode semester, baris dari semester lain atau
// anggota rombel di luar rombel tersaring; baris tanpa keterangan rombel tetap ikut
// karena tidak dapat dipastikan termasuk rombel lain.
export function mapEkskul(rows: Record<string, unknown>[], options: { mode: "semester" | "all"; activeSemesterId: string; memberIds: Set<string> }): Payload["eks"] {
  const out: Payload["eks"] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (options.mode === "semester") {
      const semesterId = String(row.semester_id || "").trim();
      if (semesterId && semesterId !== options.activeSemesterId) continue;
      const anggota = String(row.anggota_rombel_id || "").trim();
      if (anggota && options.memberIds.size && !options.memberIds.has(anggota)) continue;
    }
    const id = [row.nilai_ekstrakurikuler_id, row.id]
      .map(v => String(v ?? "").trim()).find(v => externalId.safeParse(v).success)
      || createHash("sha256").update(JSON.stringify(row)).digest("hex").slice(0, 40);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      semester: /^\d{4}[12]$/.test(String(row.semester_id ?? "")) ? semesterFromId(String(row.semester_id)) : undefined,
      rombelId: String(row.rombongan_belajar_id ?? "").trim(),
      anggotaRombelId: String(row.anggota_rombel_id ?? "").trim(),
      name: String(row.nama_ekskul ?? row.nama ?? "").trim(),
      score: String(row.nilai ?? "").trim(),
      description: String(row.deskripsi_ekskul ?? row.deskripsi ?? "").trim()
    });
  }
  return out;
}

/* ---------- Transport Web Service ---------- */

async function readBody(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = []; let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 20_000_000) { await reader.cancel(); throw new Error("Respons Dapodik melebihi 20 MB."); }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}
// Pesan galat Web Service dipertahankan apa adanya (bahasa Indonesia) lalu diberi
// konteks tindakan agar operator tahu langkah berikutnya.
function wsError(message: string | undefined, npsn: string) {
  const value = String(message || "");
  if (value.includes("tidak terdaftar")) return new Error("Token ditolak Dapodik: aplikasi tidak terdaftar pada Web Service. Salin token dari menu Web Service aplikasi Dapodik.");
  if (value.includes("Sekolah tidak ditemukan")) return new Error(`NPSN ${npsn} tidak ditemukan pada Dapodik.`);
  if (value.includes("Parameter NPSN")) return new Error("NPSN wajib diisi pada sinkronisasi Dapodik.");
  return new Error(value ? `Web Service Dapodik: ${value}` : "Web Service Dapodik menolak permintaan.");
}
function parseWs(text: string, endpoint: string, npsn: string) {
  // Galat datang sebagai HTTP 200 yang berisi blok status internal, lalu JSON.
  const embedded = /^HTTP\/1\.\d\s+\d{3}[^\n]*\r?\n(?:[^\n]*\r?\n)*?\r?\n([\s\S]*)$/.exec(text);
  const raw = embedded ? embedded[1] : text;
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    if (/access denied|not authorized/i.test(text)) throw new Error("Token Dapodik tidak diterima. Periksa token pada menu Web Service aplikasi Dapodik.");
    throw new Error(`Respons ${endpoint} bukan JSON yang didukung.`);
  }
  const record = body as { success?: boolean; message?: string; rows?: unknown };
  if (record.success === false) throw wsError(record.message, npsn);
  if (!("rows" in record)) throw new Error(`Respons ${endpoint} tidak memiliki baris data.`);
  return (Array.isArray(record.rows) ? record.rows : [record.rows]) as Record<string, unknown>[];
}
async function wsRows(root: string, endpoint: string, npsn: string, bearer: string, params: Record<string,string> = {}) {
  const url = new URL(`${root}/${endpoint}`);
  url.searchParams.set("npsn", npsn);
  for (const [key,value] of Object.entries(params)) url.searchParams.set(key,value);
  const response = await fetch(url, {
    headers: { Accept: "application/json", Authorization: `Bearer ${bearer}` },
    cache: "no-store", signal: AbortSignal.timeout(20000), redirect: "error"
  });
  const rows = parseWs(await readBody(response), endpoint, npsn);
  if (!response.ok) throw new Error(`Web Service Dapodik merespons HTTP ${response.status}.`);
  return rows;
}

function validateRelations(payload: Payload) {
  const classIds = new Set(payload.classrooms.map(c => c.id));
  if (classIds.size !== payload.classrooms.length) throw new Error("ID rombel duplikat pada Dapodik.");
  if (new Set(payload.students.map(s => s.id)).size !== payload.students.length) throw new Error("ID warga belajar duplikat pada Dapodik.");
  if (new Set(payload.gtk.map(g => g.id)).size !== payload.gtk.length) throw new Error("ID PTK duplikat pada Dapodik.");
  if (payload.students.some(s => !classIds.has(s.classroomId))) throw new Error("Relasi rombel warga belajar tidak lengkap pada Dapodik.");
}

function column(row: Record<string, unknown>, ...keys: string[]) {
  for (const key of keys) {
    const raw = row[key];
    if ((typeof raw === "string" || typeof raw === "number") && String(raw).trim()) return String(raw).trim();
  }
  return "";
}

function normalizeDate(raw: string) {
  const value = raw.trim();
  if (!value) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const m = value.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  const d = new Date(value);
  if (!Number.isNaN(d.getTime()) && value.length >= 8) return d.toISOString().slice(0, 10);
  return value;
}

function cleanDegree(raw: string) {
  const t = raw.trim();
  return !t || /^[-–—.]+$/.test(t) ? "" : t;
}

function eduRank(item: Record<string, unknown>) {
  const label = String(item?.jenjang_pendidikan_id_str || item?.jenjang_pendidikan_id || "").toLowerCase();
  if (/\bs3\b|doktor|strata\s*3|40/.test(label)) return 60;
  if (/\bs2\b|magister|strata\s*2|35/.test(label)) return 50;
  if (/profesi|ppg/.test(label)) return 45;
  if (/\bs1\b|\bd4\b|sarjana|strata\s*1|30|25/.test(label)) return 40;
  if (/\bd3\b|diploma\s*3|22/.test(label)) return 30;
  if (/\bd2\b|diploma\s*2|21/.test(label)) return 20;
  if (/\bd1\b|diploma\s*1|20/.test(label)) return 10;
  return 0;
}

function gtkTitles(row: WsRow) {
  let titlePrefix = normalizeAcademicDegree(column(row, "gelar_depan", "gelar_depan_str"), "prefix").slice(0, 40);
  // Khusus gelar belakang: ambil gelar terakhir saja (bukan gabungan seluruh riwayat pendidikan)
  const rawSuffix = column(row, "gelar_belakang", "gelar_belakang_str");
  let titleSuffix = "";
  if (rawSuffix) {
    if (isPrefixAcademicDegree(rawSuffix) && !titlePrefix) {
      titlePrefix = normalizeAcademicDegree(rawSuffix, "prefix").slice(0, 40);
    } else {
      titleSuffix = normalizeAcademicDegree(rawSuffix, "suffix", { latestOnly: true }).slice(0, 80);
    }
  }
  if (!titleSuffix && Array.isArray(row.rwy_pend_formal)) {
    const degrees = (row.rwy_pend_formal as Record<string, unknown>[])
      .map(item => ({
        rank: eduRank(item || {}),
        year: Number(item?.tahun_lulus || 0),
        raw: column(item || {}, "gelar_akademik", "gelar_akademik_id_str")
      }))
      .filter(x => Boolean(x.raw) && !/^[-–—.]+$/.test(x.raw))
      .sort((a, b) => a.rank - b.rank || a.year - b.year);
    const latest = degrees[degrees.length - 1];
    if (latest) {
      if (isPrefixAcademicDegree(latest.raw)) {
        if (!titlePrefix) titlePrefix = normalizeAcademicDegree(latest.raw, "prefix").slice(0, 40);
      } else {
        titleSuffix = normalizeAcademicDegree(latest.raw, "suffix", { latestOnly: true }).slice(0, 80);
      }
    }
  }
  return { titlePrefix, titleSuffix };
}

function schoolProfile(school: WsRow, ptks: WsRow[]) {
  const heads = ptks.filter(r => [r.jenis_ptk_id_str, r.jabatan_ptk_id_str].some(value => gtkRole(String(value || "")) === "kepala"));
  const namedHead = column(school, "kepala_sekolah", "nama_kepala_sekolah");
  const head = namedHead ? heads.find(r => column(r, "nama") === namedHead) : heads.length === 1 ? heads[0] : undefined;
  const headTitles = head ? gtkTitles(head) : { titlePrefix: "", titleSuffix: "" };
  const headName = head
    ? formatPersonName({
        name: column(head, "nama") || namedHead,
        titlePrefix: headTitles.titlePrefix,
        titleSuffix: headTitles.titleSuffix
      })
    : namedHead;
  const email = column(school, "email");
  const street = column(school, "alamat_jalan");
  const village = column(school, "desa_kelurahan");
  const district = column(school, "kecamatan");
  const city = column(school, "kabupaten_kota", "kota");
  const parts = [street];
  if (village && !street.toLowerCase().includes(village.toLowerCase())) parts.push(village.startsWith("Desa") || village.startsWith("Kel.") ? village : `Desa ${village}`);
  const fullAddress = parts.filter(Boolean).join(" ");
  return payloadSchema.shape.institution.parse({
    name: column(school, "nama"), npsn: column(school, "npsn"), nss: column(school, "nss"),
    postalCode: column(school, "kode_pos"),
    address: fullAddress || street, village,
    district, city,
    province: column(school, "provinsi"), website: column(school, "website"),
    phone: column(school, "nomor_telepon"), email: z.email().safeParse(email).success ? email : "",
    head: headName, headNip: column(head || {}, "nip") || column(school, "nip_kepala_sekolah")
  });
}

function applySchoolProfile(school: Payload["institution"]) {
  // Profil operasional boleh memuat pengaturan lokal; pelengkap memakai salinan sumber tersendiri.
  const supplied = Object.fromEntries(Object.entries(school).filter(([, value]) => value !== ""));
  setSetting("institution", { ...institution(), ...supplied });
  setSetting("dapodikSupplementSchool", school);
}
// Menarik seluruh data lalu memetakannya ke kontrak staging internal.
// mode "semester": hanya rombel/warga belajar semester aktif; "all": seluruh data.
async function fetchDapodik(config: Connection, npsn: string, bearer: string, mode: "semester" | "all") {
  const root = wsRoot(config.url);
  const active = parseSemester(institution().semester).label;
  const sekolah = await wsRows(root, "getSekolah", npsn, bearer);
  const school = sekolah.find(row => String(row.npsn || "").trim() === npsn);
  if (!school) throw new Error(`NPSN ${npsn} tidak ditemukan pada Dapodik.`);
  const rombelRows = await wsRows(root, "getRombonganBelajar", npsn, bearer);
  const studentRows = await wsRows(root, "getPesertaDidik", npsn, bearer);
  const ptkRows = await wsRows(root, "getGtk", npsn, bearer);

  // Rombel utama vs Rombel Mapel Pilihan (jenis_rombel=16 / "Matpel Pilihan") vs Ekskul (51):
  // Rombel Mapel Pilihan TIDAK dijadikan rombel baru; pembelajarannya dimasukkan sebagai
  // mata pelajaran kategori "Pilihan" di bawah rombel utama peserta didiknya.
  const isElectiveRombel = (row: WsRow) => {
    const jr = String(row.jenis_rombel ?? "").trim();
    const jrStr = String(row.jenis_rombel_str || "");
    const nama = String(row.nama || "");
    if (jr === "16" || /pilihan|lintas\s*minat/i.test(jrStr) || /\b(?:mapel|matpel)\s+pilihan\b/i.test(nama)) return true;
    const pemb = Array.isArray(row.pembelajaran) ? (row.pembelajaran as Record<string, unknown>[]).filter(Boolean) : [];
    return pemb.length > 0 && pemb.every(p => isElectiveStatus(String(p.status_di_kurikulum ?? "")));
  };
  const isEkskulRombel = (row: WsRow) => {
    const jr = String(row.jenis_rombel ?? "").trim();
    const jrStr = String(row.jenis_rombel_str || "");
    return jr === "51" || /ekskul|ekstrakurikuler/i.test(jrStr);
  };

  const classrooms: Payload["classrooms"] = [];
  const lessons: Payload["lessons"] = [];
  const seenLessons = new Set<string>();
  const rombelIds = new Set<string>();
  const electiveRombelRows: { row: WsRow; label: string; level: string; program: "A" | "B" | "C" }[] = [];
  const studentMainClassByPdId = new Map<string, string>();

  const pushLessonsForClass = (row: WsRow, targetClassroomId: string, forceElective: boolean) => {
    for (const raw of Array.isArray(row.pembelajaran) ? row.pembelajaran : []) {
      if (!raw || typeof raw !== "object") continue;
      const lesson = raw as Record<string, unknown>;
      const baseLessonId = String(lesson.pembelajaran_id ?? "").trim();
      const code = String(lesson.mata_pelajaran_id ?? "").trim();
      if (!baseLessonId && !code) continue;
      if (!baseLessonId) throw new Error(`Terdapat pembelajaran ${code} tanpa ID pada Dapodik.`);
      const lessonId = forceElective ? `${baseLessonId}:${targetClassroomId}` : baseLessonId;
      if (seenLessons.has(lessonId)) continue;
      seenLessons.add(lessonId);
      const rawStatus = String(lesson.status_di_kurikulum ?? "").trim();
      lessons.push({
        id: lessonId,
        classroomId: targetClassroomId,
        subjectCode: code,
        subjectName: String(lesson.nama_mata_pelajaran ?? lesson.mata_pelajaran_id_str ?? "").trim(),
        teacherPtkId: String(lesson.ptk_id ?? "").trim(),
        jamPerMinggu: String(lesson.jam_mengajar_per_minggu ?? "").trim(),
        statusKurikulum: forceElective ? "Pilihan" : rawStatus,
        indukId: String(lesson.induk_pembelajaran_id ?? "").trim()
      });
    }
  };

  // Pass 1: Rombel utama (reguler)
  const ekskulGroups: NonNullable<Payload["ekskulGroups"]> = [];
  for (const row of rombelRows) {
    const id = String(row.rombongan_belajar_id || "").trim();
    const name = String(row.nama || "").trim();
    if (!id) throw new Error("Terdapat rombel tanpa ID pada Dapodik.");
    if (!name) throw new Error("Terdapat rombel tanpa nama pada Dapodik.");
    const label = semesterFromId(String(row.semester_id || ""));
    if (mode === "semester" && label !== active) continue;
    if (isEkskulRombel(row)) {
      ekskulGroups.push({ semester: label, name });
      continue;
    }
    const level = rombelLevel(row);
    const program = deriveProgram(`${row.jurusan_id_str || ""} ${row.kurikulum_id_str || ""} ${name}`, level);
    if (isElectiveRombel(row)) {
      electiveRombelRows.push({ row, label, level, program });
      continue;
    }
    classrooms.push({ id, name, program, phase: derivePhase(program, level), level, semester: label, waliPtkId: String(row.ptk_id || "").trim() || undefined });
    rombelIds.add(id);
    for (const member of links(row, "anggota_rombel")) {
      const pdId = String(member.peserta_didik_id ?? "").trim();
      if (pdId) studentMainClassByPdId.set(pdId, id);
    }
    pushLessonsForClass(row, id, false);
  }
  if (!classrooms.length) throw new Error(mode === "semester" ? `Tidak ada rombel untuk semester ${active} pada Dapodik.` : "Tidak ada rombel pada Dapodik.");

  // Lengkapi peta siswa -> rombel utama dari studentRows sebelum memetakan rombel Mapel Pilihan
  for (const row of studentRows) {
    const pdId = String(row.peserta_didik_id || "").trim();
    const cid = String(row.rombongan_belajar_id || "").trim();
    if (pdId && cid && rombelIds.has(cid) && !studentMainClassByPdId.has(pdId)) {
      studentMainClassByPdId.set(pdId, cid);
    }
  }

  // Pass 2: Rombel Mapel Pilihan -> petakan pembelajarannya ke Rombel Utama (tanpa membuat rombel baru)
  for (const { row, label, level, program } of electiveRombelRows) {
    const targetClassIds = new Set<string>();
    for (const member of links(row, "anggota_rombel")) {
      const pdId = String(member.peserta_didik_id ?? "").trim();
      const mainCid = pdId ? studentMainClassByPdId.get(pdId) : undefined;
      if (mainCid && rombelIds.has(mainCid)) targetClassIds.add(mainCid);
    }
    if (!targetClassIds.size) {
      for (const c of classrooms) {
        if (c.semester === label && c.program === program && (!level || c.level === level)) {
          targetClassIds.add(c.id);
        }
      }
    }
    for (const mainCid of targetClassIds) {
      pushLessonsForClass(row, mainCid, true);
    }
  }

  // Warga belajar ditempatkan menurut keanggotaan rombelnya; baris tanpa rombel
  // atau rombel di luar semester aktif tidak ikut (dihitung bila mode semua data).
  const students: Payload["students"] = [];
  const seen = new Set<string>();
  let skipped = 0;
  for (const row of studentRows) {
    const id = String(row.peserta_didik_id || "").trim();
    const classroomId = String(row.rombongan_belajar_id || "").trim();
    if (!id) throw new Error("Terdapat warga belajar tanpa ID pada Dapodik.");
    if (!classroomId || !rombelIds.has(classroomId)) { if (mode === "all") skipped++; continue; }
    if (seen.has(id)) continue;
    seen.add(id);
    const name = String(row.nama || "").trim();
    if (!name) throw new Error("Terdapat warga belajar tanpa nama pada Dapodik.");
    students.push({
      id, name,
      nisn: String(row.nisn || "").trim(),
      nis: String(row.nipd || "").trim(),
      gender: z.enum(["L", "P"], "Jenis kelamin peserta tidak tersedia atau tidak dikenali pada Dapodik.").parse(column(row, "jenis_kelamin").toUpperCase()),
      birthPlace: String(row.tempat_lahir || "").trim(),
      birthDate: String(row.tanggal_lahir || "").trim(),
      classroomId,
      guardian: column(row, "nama_wali"),
      religion: column(row, "agama_id_str"), familyStatus: column(row, "status_dalam_keluarga"),
      childOrder: column(row, "anak_keberapa"), address: column(row, "alamat_jalan"),
      phone: column(row, "nomor_telepon_rumah", "nomor_telepon_seluler"),
      originSchool: column(row, "sekolah_asal"), acceptedClass: column(row, "kelas_diterima", "rombel_diterima", "kelas_diterima_id_str"),
      acceptedDate: normalizeDate(column(row, "tanggal_masuk_sekolah", "tanggal_diterima", "tgl_masuk", "tanggal_masuk")),
      fatherName: column(row, "nama_ayah"), motherName: column(row, "nama_ibu"),
      fatherJob: column(row, "pekerjaan_ayah_id_str"), motherJob: column(row, "pekerjaan_ibu_id_str"),
      parentAddress: column(row, "alamat_orang_tua"), parentPhone: column(row, "telepon_orang_tua"),
      guardianAddress: column(row, "alamat_wali"), guardianPhone: column(row, "telepon_wali"),
      guardianJob: column(row, "pekerjaan_wali_id_str")
    });
  }

  // PTK menjadi akun GTK. Web Service tidak menyediakan mapel sekolah maupun
  // penugasan mengajar, sehingga mapel tetap dikelola lokal.
  const gtk: Payload["gtk"] = [];
  const seenPtk = new Set<string>();
  for (const row of ptkRows) {
    const id = String(row.ptk_id || "").trim();
    if (!id || seenPtk.has(id)) continue;
    seenPtk.add(id);
    const name = String(row.nama || "").trim();
    if (!name) throw new Error("Terdapat PTK tanpa nama pada Dapodik.");
    const { titlePrefix, titleSuffix } = gtkTitles(row);
    const role = gtkRole(String(row.jenis_ptk_id_str || "")) as "admin" | "operator" | "tutor" | "wali" | "kepala";
    gtk.push({
      id,
      name,
      titlePrefix,
      titleSuffix,
      email: gtkEmail(row, id),
      role,
      extraRoles: role === "kepala" ? ["tutor"] : [],
      nip: String(row.nip || row.nuptk || "").trim().slice(0, 30)
    });
  }

  // Data Ekstra Kurikuler ditarik lewat getNilai?table=ekskul. Tabel ini milik Web
  // Service, bukan endpoint terpisah; bila tidak tersedia pada instalasi tertentu,
  // penarikan inti tetap berjalan dan kegagalannya dicatat sebagai peringatan jujur
  // (bukan data karangan).
  const warnings: string[] = [];
  let eks: Payload["eks"] = [];
  try {
    const memberIds = new Set<string>();
    const enrollments = new Map<string, { studentId: string; semester: string; rombelId: string } | null>();
    for (const row of rombelRows) {
      const rombelId = String(row.rombongan_belajar_id || "").trim();
      if (!rombelIds.has(rombelId) && !isEkskulRombel(row)) continue;
      const semester = semesterFromId(String(row.semester_id));
      if (mode === "semester" && semester !== active) continue;
      for (const member of links(row, "anggota_rombel")) {
        const anggota = String(member.anggota_rombel_id ?? "").trim();
        if (!anggota) continue;
        memberIds.add(anggota);
        const studentId = String(member.peserta_didik_id ?? "").trim();
        if (studentId) enrollments.set(anggota, enrollments.has(anggota) ? null : { studentId, semester, rombelId });
      }
    }
    const eksRows = await wsRows(root, "getNilai", npsn, bearer, { table: "ekskul" });
    eks = mapEkskul(eksRows, { mode, activeSemesterId: semesterIdFromLabel(active), memberIds });
    for (const entry of eks) {
      const member = enrollments.get(entry.anggotaRombelId);
      if (!member || (entry.semester && entry.semester !== member.semester) || (entry.rombelId && entry.rombelId !== member.rombelId)) continue;
      entry.semester = member.semester;
      entry.studentId = member.studentId;
    }
  } catch (error) {
    warnings.push(`Ekstrakurikuler tidak dapat ditarik: ${error instanceof Error ? error.message : String(error)}`);
  }

  const fields = {
    nis: "NIS", nisn: "NISN", religion: "agama", childOrder: "anak ke", phone: "telepon",
    familyStatus: "status keluarga", address: "alamat peserta", originSchool: "sekolah asal",
    acceptedClass: "kelas diterima", acceptedDate: "tanggal diterima", fatherName: "nama ayah",
    motherName: "nama ibu", parentAddress: "alamat orang tua", parentPhone: "telepon orang tua",
    fatherJob: "pekerjaan ayah", motherJob: "pekerjaan ibu", guardian: "nama wali",
    guardianPhone: "telepon wali", guardianAddress: "alamat wali", guardianJob: "pekerjaan wali"
  };
  const missing = Object.entries(fields).flatMap(([key, label]) => {
    const count = students.filter(s => !s[key as keyof typeof fields]).length;
    return count ? [`${label}: ${count}`] : [];
  });
  if (missing.length) warnings.push(`Identitas pelengkap belum lengkap. Jumlah peserta dengan kolom kosong dari sumber: ${missing.join("; ")}. Periksa di Dapodik lalu tarik ulang bila tersedia.`);
  const payload = payloadSchema.parse({
    institution: schoolProfile(school, ptkRows),
    classrooms, students, gtk, lessons, eks, ekskulGroups
  });
  validateRelations(payload);
  return { payload, skipped, warnings };
}

/* ---------- Aksi ---------- */

// NPSN dipakai sebagai parameter kueri; bila NPSN PKBM sudah terisi, keduanya harus sama
// agar sinkronisasi tidak pernah menarik sekolah lain.
function effectiveNpsn(config: Connection) {
  const npsn = String(config.npsn || "").trim() || institution().npsn;
  if (!npsn) throw new Error("NPSN wajib diisi pada sinkronisasi Dapodik.");
  const local = institution().npsn;
  if (local && local !== npsn) throw new Error(`NPSN ${npsn} berbeda dari NPSN PKBM (${local}). Perbaiki NPSN pada Pengaturan atau form sinkronisasi.`);
  return npsn;
}
// Konfigurasi disimpan lebih dulu agar tes dan tarikan memakai isian terbaru.
// Token bersifat tulis-saja: kolom kosong berarti mempertahankan token tersimpan.
function saveConfig(data: Record<string, unknown>): Connection {
  const current = connection();
  const name = typeof data.name === "string" && data.name.trim() ? data.name.trim().slice(0, 80) : current.name || "eRaporPK";
  const url = typeof data.url === "string" && data.url.trim() ? wsRoot(data.url.trim()) : current.url;
  if (current.url && url !== current.url && !(typeof data.token === "string" && data.token.trim())) throw new Error("Isi ulang token untuk URL Dapodik yang baru.");
  if (!url) throw new Error("URL Web Service Dapodik wajib diisi.");
  const npsn = typeof data.npsn === "string" && data.npsn.trim() ? data.npsn.trim() : current.npsn || "";
  const mode = data.mode === "test" || data.mode === "semester" || data.mode === "all" ? data.mode : current.mode || "semester";
  if (typeof data.token === "string" && data.token.trim()) setSetting("dapodikToken", data.token.trim());
  const saved: Connection = { ...current, name, url, npsn, mode, hasToken: !!token() };
  setSetting("connection", saved);
  return saved;
}

export function isElectiveStatus(status?: string) {
  const s = String(status || "").trim();
  return s === "11" || /pilihan|lintas\s*minat/i.test(s);
}

// Gabungkan rombel Mapel Pilihan (hasil sinkronisasi sebelumnya atau status_di_kurikulum=11)
// ke rombel utama pada semester, paket, dan tingkat yang sama tanpa menghapus data nilai/siswa.
function consolidateElectiveClassroomsInTx(actorName?: string) {
  const classrooms = all<Classroom>("classrooms");
    const students = all<Student>("students");
    const assignments = all<Assignment>("assignments");
    const subjects = all<Subject>("subjects");
    const grades = all<Grade>("grades");
    const reports = all<Report>("reports");
    const homerooms = all<{ classroomId?: string }>("homeroom");
    const objectives = all<{ classroomId?: string }>("objectives");
    const lessons = setting<DapodikLesson[]>("dapodikLessons", []);

    const studentCountByClass = new Map<string, number>();
    for (const s of students) studentCountByClass.set(s.classroomId, (studentCountByClass.get(s.classroomId) || 0) + 1);
    const subjectById = new Map(subjects.map(s => [s.id, s]));
    const lockedClassIds = new Set<string>([
      ...grades.map(g => students.find(s => s.id === g.studentId)?.classroomId || ""),
      ...reports.map(r => r.snapshot.classroom.id),
      ...homerooms.map(h => h.classroomId || ""),
      ...objectives.map(o => o.classroomId || "")
    ].filter(Boolean));

    const rawId = (cid: string) => cid.replace(/^dapodik:/, "");
    const nextLessons = [...lessons];
    const existingAssignKeys = new Set(assignments.map(a => `${a.userId}|${a.subjectId}|${a.classroomId}`));
    const updatedSubjectIds = new Set<string>();
    const details: string[] = [];
    let mergedClassrooms = 0;
    let remappedLessons = 0;
    let remappedAssignments = 0;

    for (const c of classrooms) {
      if (c.source !== "dapodik") continue;
      if ((studentCountByClass.get(c.id) || 0) > 0) continue;
      if (lockedClassIds.has(c.id)) continue;

      const cRaw = rawId(c.id);
      const classLessons = nextLessons.filter(l => l.classroomId === cRaw || l.classroomId === c.id);
      const classAssigns = assignments.filter(a => a.classroomId === c.id);
      const isElectiveByLessons = classLessons.length > 0 && classLessons.every(l => isElectiveStatus(l.statusKurikulum));
      const isElectiveByAssigns = classAssigns.length > 0 && classAssigns.every(a => subjectById.get(a.subjectId)?.group === "Pilihan");
      const isElectiveByName = /\b(?:mapel|matpel)\s+pilihan\b/i.test(c.name);
      if (!isElectiveByLessons && !isElectiveByAssigns && !isElectiveByName) continue;

      const sameSemProg = classrooms.filter(
        t => t.id !== c.id && t.semester === c.semester && t.program === c.program && (studentCountByClass.get(t.id) || 0) > 0
      );
      const exactLevel = c.level ? sameSemProg.filter(t => t.level === c.level) : [];
      const targets = exactLevel.length ? exactLevel : sameSemProg;
      if (!targets.length) continue;

      // 1. Pindahkan pembelajaran (dapodikLessons) ke rombel utama dengan status Pilihan
      for (const l of classLessons) {
        const idx = nextLessons.indexOf(l);
        if (idx >= 0) nextLessons.splice(idx, 1);
        for (const t of targets) {
          const tRaw = rawId(t.id);
          const dup = nextLessons.some(x => (x.classroomId === tRaw || x.classroomId === t.id) && x.subjectCode === l.subjectCode);
          if (!dup) {
            nextLessons.push({
              ...l,
              id: `${l.id.split(":")[0]}:${tRaw}`,
              classroomId: tRaw,
              statusKurikulum: "Pilihan"
            });
            remappedLessons++;
          }
        }
        // Tandai mapel terkait sebagai kategori Pilihan
        for (const subj of subjects) {
          if (
            subj.source === "dapodik" &&
            subj.program === c.program &&
            subj.semester === c.semester &&
            (subj.dapodikId === l.subjectCode || subj.code === l.subjectCode) &&
            subj.group !== "Pilihan" &&
            !updatedSubjectIds.has(subj.id)
          ) {
            const updatedSubj = put("subjects", { ...subj, group: "Pilihan" as const }, subj.version);
            subjectById.set(subj.id, updatedSubj);
            updatedSubjectIds.add(subj.id);
          }
        }
      }

      // 2. Pindahkan penugasan tutor ke rombel utama & hapus penugasan lama pada rombel pilihan
      for (const a of classAssigns) {
        const subj = subjectById.get(a.subjectId);
        if (subj && subj.source === "dapodik" && subj.group !== "Pilihan" && !updatedSubjectIds.has(subj.id)) {
          const updatedSubj = put("subjects", { ...subj, group: "Pilihan" as const }, subj.version);
          subjectById.set(subj.id, updatedSubj);
          updatedSubjectIds.add(subj.id);
        }
        for (const t of targets) {
          const key = `${a.userId}|${a.subjectId}|${t.id}`;
          if (!existingAssignKeys.has(key)) {
            put("assignments", { userId: a.userId, subjectId: a.subjectId, classroomId: t.id });
            existingAssignKeys.add(key);
            remappedAssignments++;
          }
        }
        db().prepare("DELETE FROM records WHERE kind='assignments' AND id=?").run(a.id);
      }

      // 3. Hapus rombel pilihan kosong
      db().prepare("DELETE FROM records WHERE kind='classrooms' AND id=?").run(c.id);
      mergedClassrooms++;
      details.push(`${c.name} → ${targets.map(t => t.name).join(", ")}`);
    }

    if (mergedClassrooms > 0 || remappedLessons > 0) {
      setSetting("dapodikLessons", nextLessons);
      if (actorName) {
        audit(actorName, "Gabungkan rombel Mapel Pilihan", `${mergedClassrooms} rombel pilihan digabung ke kelas utama (${details.join("; ")})`);
      }
    }
    return { mergedClassrooms, remappedLessons, remappedAssignments, updatedSubjects: updatedSubjectIds.size, details };
}

export function consolidateElectiveClassrooms(actorName?: string) {
  return transaction(() => consolidateElectiveClassroomsInTx(actorName));
}

// Sinkronisasi mata pelajaran dan penugasan tutor dari daftar pembelajaran rombel Dapodik.
export function syncSubjectsFromDapodikLessons(
  lessons: DapodikLesson[],
  classrooms: Classroom[],
  accountByPtk: Map<string, string>
) {
  if (!lessons.length) return { created: 0, updated: 0, assignments: 0 };
  const classMap = new Map(classrooms.map(c => [c.id, c]));
  const existingSubjects = all<Subject>("subjects");
  const existingAssignments = all<Assignment>("assignments");
  const users = new Map(all<Account>("users").map(u => [u.id, u]));
  const dictionary = new Map(setting<{ code: string; name: string }[]>("dictionary", []).map(d => [d.code, d.name]));
  let created = 0, updated = 0, assignments = 0;
  const subjectByKey = new Map<string, Subject>();

  for (const lesson of lessons) {
    const classroom = classMap.get(`dapodik:${lesson.classroomId}`) || classMap.get(lesson.classroomId);
    if (!classroom || !lesson.subjectCode) continue;
    const code = lesson.subjectCode.trim();
    const semId = /^\d{4}\/\d{4}\s+(Ganjil|Genap)$/i.test(classroom.semester) ? semesterIdFromLabel(classroom.semester) : classroom.semester;
    const key = `${classroom.program}:${classroom.semester}:${code}`;
    let subject = subjectByKey.get(key)
      || existingSubjects.find(s => s.program === classroom.program && s.semester === classroom.semester && (s.dapodikId === code || s.id === `dapodik:${classroom.program}:${semId}:${code}`));

    const rawName = (lesson.subjectName || dictionary.get(code) || `Mapel ${code}`).trim();
    const isElectiveLesson = isElectiveStatus(lesson.statusKurikulum);
    const derivedGroup: Subject["group"] = isElectiveLesson
      ? "Pilihan"
      : /pemberdayaan/i.test(rawName)
        ? "Pemberdayaan"
        : /keterampilan/i.test(rawName)
          ? "Keterampilan"
          : "Umum";
    const tutorCandidate = lesson.teacherPtkId ? accountByPtk.get(lesson.teacherPtkId) || "" : "";
    const tutorAccount = tutorCandidate ? users.get(tutorCandidate) : undefined;
    const validTutorId = tutorAccount && accountRoles(tutorAccount).some(r => r === "tutor" || r === "admin" || r === "kepala") ? tutorAccount.id : "";
    const dapodikId = /^[0-9]+$/.test(code) ? code : undefined;

    if (!subject) {
      let localCode = code;
      if (existingSubjects.some(s => s.code === localCode && s.program === classroom.program && s.semester === classroom.semester)) {
        localCode = `DAP-${code}`;
      }
      const skk = Number.isFinite(Number(lesson.jamPerMinggu)) && Number(lesson.jamPerMinggu) >= 0 ? Number(lesson.jamPerMinggu) : 0;
      subject = put<Omit<Subject, "id" | "version" | "updatedAt"> & { id: string }>("subjects", {
        id: `dapodik:${classroom.program}:${semId}:${code}`,
        name: rawName,
        code: localCode,
        ...(dapodikId ? { dapodikId } : {}),
        program: classroom.program,
        group: derivedGroup,
        skk,
        teacherId: validTutorId,
        semester: classroom.semester,
        source: "dapodik"
      });
      existingSubjects.push(subject);
      created++;
    } else if (subject.source === "dapodik") {
      const nextName = rawName || subject.name;
      const nextTeacher = subject.teacherId || validTutorId;
      const nextGroup = isElectiveLesson ? "Pilihan" : subject.group;
      if (nextName !== subject.name || nextTeacher !== subject.teacherId || nextGroup !== subject.group || (dapodikId && subject.dapodikId !== dapodikId)) {
        subject = put("subjects", { ...subject, name: nextName, group: nextGroup, teacherId: nextTeacher, ...(dapodikId ? { dapodikId } : {}) }, subject.version);
        updated++;
      }
    }
    subjectByKey.set(key, subject);

    if (validTutorId && !existingAssignments.some(a => a.subjectId === subject!.id && a.classroomId === classroom.id)) {
      const saved = put("assignments", { userId: validTutorId, subjectId: subject.id, classroomId: classroom.id });
      existingAssignments.push(saved);
      assignments++;
    }
  }
  return { created, updated, assignments };
}

export async function dapodikAction(user: Account, action: string, data: Record<string, unknown>) {
  assertRole(user, ["admin", "operator"]);
  if (action === "save-config") {
    const saved = saveConfig(data);
    audit(user.name, "Simpan koneksi Dapodik", `${saved.name || "eRaporPK"} · ${saved.npsn || "—"}`);
    return saved;
  }
  if (action === "delete-connection") {
    transaction(() => {
      setSetting("dapodikToken", "");
      setSetting("stage", null);
      setSetting("connection", { name: "", url: "", npsn: "", status: "Belum terhubung", checkedAt: "", lastSync: "", hasToken: false });
      audit(user.name, "Hapus koneksi Dapodik", "Konfigurasi & token Web Service dihapus");
    });
    return;
  }
  if (action === "clear-stage") {
    setSetting("stage", null);
    audit(user.name, "Batalkan pratinjau Dapodik", "Data staging dibersihkan");
    return;
  }
  if (action === "sync-gtk-titles") {
    const config = connection();
    if (!config.url || !token()) throw new Error("Hubungkan Web Service Dapodik sebelum menarik gelar GTK.");
    const npsn = effectiveNpsn(config);
    const root = wsRoot(config.url);
    const bearer = token();
    const [schools, ptks] = await Promise.all([wsRows(root, "getSekolah", npsn, bearer), wsRows(root, "getGtk", npsn, bearer)]);
    const school = schools.find(row => column(row, "npsn") === npsn);
    const gtkRecords: Payload["gtk"] = [];
    const seenPtk = new Set<string>();
    for (const row of ptks) {
      const id = String(row.ptk_id || "").trim();
      const name = String(row.nama || "").trim();
      if (!id || !name || seenPtk.has(id)) continue;
      seenPtk.add(id);
      const { titlePrefix, titleSuffix } = gtkTitles(row);
      gtkRecords.push({
        id,
        name,
        titlePrefix,
        titleSuffix,
        email: gtkEmail(row, id),
        role: gtkRole(String(row.jenis_ptk_id_str || "")) as Role,
        nip: String(row.nip || row.nuptk || "").trim().slice(0, 30)
      } as any);
    }
    return transaction(() => {
      const res = syncDapodikGtk(user, gtkRecords);
      if (school) {
        const patch = schoolProfile(school, ptks);
        if (patch.head) setSetting("institution", { ...institution(), head: patch.head });
      }
      audit(user.name, "Sinkronkan gelar GTK dari Dapodik", `${gtkRecords.length} GTK diperiksa · ${res.updated} diperbarui · ${res.created} baru`);
      return res;
    });
  }
  if (action === "sync-profile") {
    const config = connection();
    const profile = institution();
    if (!config.url || !token()) throw new Error("Hubungkan Web Service Dapodik sebelum menarik profil.");
    const npsn = effectiveNpsn(config);
    const root = wsRoot(config.url);
    const bearer = token();
    const [schools, ptks] = await Promise.all([wsRows(root, "getSekolah", npsn, bearer), wsRows(root, "getGtk", npsn, bearer)]);
    const school = schools.find(row => column(row, "npsn") === npsn);
    if (!school) throw new Error(`NPSN ${npsn} tidak ditemukan pada Dapodik.`);
    const patch = schoolProfile(school, ptks);
    transaction(() => {
      if (connection().url !== config.url || effectiveNpsn(connection()) !== npsn || token() !== bearer || institution().npsn !== profile.npsn) throw new Error("Konfigurasi berubah selama penarikan profil.");
      applySchoolProfile(patch);
      audit(user.name, "Sinkronkan profil dari Dapodik", [patch.head && `Kepala: ${patch.head}`, patch.city && `Kota/Kab: ${patch.city}`].filter(Boolean).join(" · ") || "Profil diperbarui");
    });
    return;
  }
  if (action === "consolidate-electives") {
    return consolidateElectiveClassrooms(user.name);
  }
  if (action === "sync-subjects") {
    let lessons = setting<DapodikLesson[]>("dapodikLessons", []);
    const config = connection();
    if (!lessons.length && config.url && token()) {
      const npsn = effectiveNpsn(config);
      const rombelRows = await wsRows(wsRoot(config.url), "getRombonganBelajar", npsn, token());
      const active = parseSemester(institution().semester).label;
      const pulled: DapodikLesson[] = [];
      const seen = new Set<string>();
      for (const row of rombelRows) {
        const id = String(row.rombongan_belajar_id || "").trim();
        if (!id) continue;
        if (config.mode !== "all" && semesterFromId(String(row.semester_id || "")) !== active) continue;
        for (const raw of Array.isArray(row.pembelajaran) ? row.pembelajaran : []) {
          if (!raw || typeof raw !== "object") continue;
          const lesson = raw as Record<string, unknown>;
          const lessonId = String(lesson.pembelajaran_id ?? "").trim();
          const code = String(lesson.mata_pelajaran_id ?? "").trim();
          if (!lessonId || !code || seen.has(lessonId)) continue;
          seen.add(lessonId);
          pulled.push({
            id: lessonId, classroomId: id, subjectCode: code,
            subjectName: String(lesson.nama_mata_pelajaran ?? lesson.mata_pelajaran_id_str ?? "").trim(),
            teacherPtkId: String(lesson.ptk_id ?? "").trim(),
            jamPerMinggu: String(lesson.jam_mengajar_per_minggu ?? "").trim(),
            statusKurikulum: String(lesson.status_di_kurikulum ?? "").trim(),
            indukId: String(lesson.induk_pembelajaran_id ?? "").trim()
          });
        }
      }
      if (pulled.length) {
        lessons = pulled;
        setSetting("dapodikLessons", pulled);
      }
    }
    return transaction(() => {
      if (!lessons.length) throw new Error("Belum ada data pembelajaran Dapodik. Tarik data di menu Sinkronisasi Dapodik terlebih dahulu.");
      const accountByPtk = new Map<string, string>();
      for (const lesson of lessons) {
        if (!lesson.teacherPtkId || accountByPtk.has(lesson.teacherPtkId)) continue;
        const accountId = setting<string>(`gtk:${lesson.teacherPtkId}`, "");
        if (accountId) accountByPtk.set(lesson.teacherPtkId, accountId);
      }
      const result = syncSubjectsFromDapodikLessons(lessons, all<Classroom>("classrooms"), accountByPtk);
      const merged = consolidateElectiveClassroomsInTx();
      audit(user.name, "Sinkronkan mapel dari Dapodik", `${result.created} mapel baru · ${result.updated} diperbarui · ${result.assignments} penugasan${merged.mergedClassrooms ? ` · ${merged.mergedClassrooms} rombel pilihan digabung` : ""}`);
      return { ...result, mergedClassrooms: merged.mergedClassrooms };
    });
  }
  if (action === "dictionary") {
    const config = connection();
    const rows = await wsRows(wsRoot(config.url), "getMataPelajaran", effectiveNpsn(config), token());
    const dictionary = rows.map(row => ({
      code: externalId.parse(String(row.mata_pelajaran_id ?? "").trim()),
      name: z.string().min(1).max(300).parse(String(row.nama ?? "").trim()),
      program: String(row.jurusan_id ?? "").trim()
    }));
    if (!dictionary.length) throw new Error("Kamus Dapodik kosong. Referensi sebelumnya dipertahankan.");
    transaction(() => {
      setSetting("dictionary", dictionary);
      audit(user.name, "Perbarui referensi mapel Dapodik", `${dictionary.length} entri`);
    });
    return;
  }
  if (action === "test" || action === "stage") {
    const config = saveConfig(data);
    const npsn = effectiveNpsn(config);
    try {
      const bearer = token();
      if (!bearer) throw new Error("Token Web Service Dapodik belum diisi.");
      if (action === "test") {
        const rows = await wsRows(wsRoot(config.url), "getSekolah", npsn, bearer);
        if (!rows.some(row => String(row.npsn || "").trim() === npsn)) throw new Error("NPSN sekolah pada respons Dapodik tidak sesuai.");
        setSetting("connection", { ...config, status: "Web Service Dapodik terhubung", checkedAt: new Date().toISOString() });
        audit(user.name, "Tes koneksi Dapodik berhasil", `NPSN ${npsn} · ${String(rows[0].nama || "").trim() || "sekolah ditemukan"}`);
        return;
      }
      const mode = config.mode === "all" ? "all" : "semester";
      const semester = institution().semester;
      const { payload, skipped, warnings } = await fetchDapodik(config, npsn, bearer, mode);
      if (connection().url !== config.url || connection().npsn !== config.npsn || institution().semester !== semester || token() !== bearer) throw new Error("Konfigurasi berubah selama penarikan. Ulangi dengan konfigurasi terbaru.");
      setSetting("connection", { ...config, status: "Pratinjau siap diterapkan", checkedAt: new Date().toISOString() });
      const counts: Record<string, number> = { classrooms: payload.classrooms.length, students: payload.students.length, gtk: payload.gtk.length, lessons: payload.lessons.length, eks: payload.eks.length };
      if (skipped) counts.skipped = skipped;
      setSetting("stage", { id: randomUUID(), at: new Date().toISOString(), counts, payload, url:config.url, semester, ...(warnings.length ? { warnings } : {}) });
      audit(user.name, "Tarik data Dapodik ke staging", `${mode === "all" ? "Semua data" : `Semester ${parseSemester(institution().semester).label}`} · ${payload.classrooms.length} rombel · ${payload.students.length} warga belajar · ${payload.gtk.length} GTK · ${payload.lessons.length} pembelajaran · ${payload.eks.length} ekskul${skipped ? ` · ${skipped} tanpa rombel` : ""}${warnings.length ? ` · ${warnings[0]}` : ""}`);
      return;
    } catch (error) {
      if (connection().url === config.url) setSetting("connection", { ...config, status: "Koneksi gagal", checkedAt: new Date().toISOString() });
      audit(user.name, "Koneksi Dapodik gagal", "Periksa aplikasi Dapodik berjalan, URL, token, dan NPSN.");
      throw error;
    }
  }
  if (action === "commit") {
    return transaction(() => {
      const stage = setting<Stage | null>("stage", null);
      if (!stage || stage.id !== data.stageId) throw new Error("Pratinjau telah berubah. Tarik ulang data.");
      const payload = payloadSchema.parse(stage.payload);
      const profile = institution();
      if (stage.url !== connection().url || stage.semester !== profile.semester || effectiveNpsn(connection()) !== payload.institution.npsn) throw new Error("Sumber atau semester pratinjau berubah. Tarik ulang data.");
      if (profile.npsn && profile.npsn !== payload.institution.npsn) throw new Error("NPSN sumber berbeda dari PKBM ini.");
      const oldClasses = all<Classroom>("classrooms");
      const oldStudents = all<Student>("students");
      const reports = all<Report>("reports");
      const lockedStudents = new Set([...all<Grade>("grades"),...all<AssessmentScore>("assessmentScores"),...reports].map(row => row.studentId));
      const lockedClasses = new Set(oldStudents.filter(s => lockedStudents.has(s.id)).map(s => s.classroomId));
      for (const c of payload.classrooms) {
        const old = oldClasses.find(x => x.id === `dapodik:${c.id}`);
        if (old && lockedClasses.has(old.id) && (old.semester !== c.semester || old.program !== c.program)) throw new Error("Semester atau paket rombel yang telah dinilai berubah di sumber. Periksa keanggotaan sebelum menerapkan.");
      }
      const missingClasses = oldClasses.filter(c => c.source === "dapodik" && !payload.classrooms.some(p => `dapodik:${p.id}` === c.id)).length;
      const missingStudents = oldStudents.filter(s => s.source === "dapodik" && !payload.students.some(p => `dapodik:${p.id}` === s.id)).length;
      const updated = payload.students.filter(s => oldStudents.some(x => x.id === `dapodik:${s.id}`)).length;
      const moved = payload.students.filter(s => {
        const existing = oldStudents.find(x => x.id === `dapodik:${s.id}`);
        if (existing && lockedStudents.has(existing.id) && existing.classroomId !== `dapodik:${s.classroomId}`) throw new Error("Perpindahan rombel warga belajar yang sudah memiliki nilai memerlukan rekonsiliasi.");
        return existing && existing.classroomId !== `dapodik:${s.classroomId}`;
      }).length;
      // Akun GTK terselaraskan lebih dulu agar penautan wali kelas dapat dicocokkan.
      const gtk = payload.gtk.length ? syncDapodikGtk(user, payload.gtk) : { created: 0, updated: 0, skipped: 0 };
      const accountByPtk = new Map<string, string>();
      for (const entry of payload.gtk) {
        const accountId = setting<string>(`gtk:${entry.id}`,"");
        if (accountId) accountByPtk.set(entry.id, accountId);
      }
      // Data Dapodik menimpa data tersinkron; data lokal tidak tersentuh.
      applySchoolProfile(payload.institution);
      const savedClasses: Classroom[] = [];
      for (const c of payload.classrooms) {
        const { waliPtkId, ...rest } = c;
        const id = `dapodik:${c.id}`;
        const previous = oldClasses.find(x => x.id === id);
        const waliId = (waliPtkId && accountByPtk.get(waliPtkId)) || previous?.waliId || "";
        savedClasses.push(put("classrooms", { ...rest, id, tutorId: previous?.tutorId || "", waliId, source: "dapodik" }));
      }
      const previousStudents = new Map(oldStudents.map(s => [s.id, s]));
      for (const s of payload.students) {
        const id = `dapodik:${s.id}`;
        put("students", { ...previousStudents.get(id), ...s, id, classroomId: `dapodik:${s.classroomId}`, source: "dapodik" });
      }
      // Pembelajaran dan ekskul tersimpan apa adanya; mapel & penugasan ikut diselaraskan.
      setSetting("dapodikLessons", payload.lessons);
      const ekskulUnavailable = stage.warnings?.some(w => w.startsWith("Ekstrakurikuler tidak dapat ditarik"));
      if (!ekskulUnavailable) setSetting("dapodikEkskul", payload.eks);
      if (payload.ekskulGroups) {
        const semesters = new Set([stage.semester, ...payload.classrooms.map(c => c.semester), ...payload.ekskulGroups.map(g => g.semester), ...payload.eks.flatMap(g => g.semester ? [g.semester] : [])]);
        for (const semester of semesters) {
          const names = payload.ekskulGroups.filter(g => g.semester === semester).map(g => g.name);
          const gradeNames = ekskulUnavailable ? setting<string[]>(`dapodikEkskulGrades:${semester}`, []) : payload.eks.filter(g => g.semester === semester && g.name).map(g => g.name);
          setSetting(`dapodikEkskulGrades:${semester}`, [...new Set(gradeNames)]);
          if (!ekskulUnavailable) setSetting(`dapodikEkskulResults:${semester}`, payload.eks.filter(g => g.semester === semester && g.studentId && g.name));
          setSetting(`dapodikEkskulCatalog:${semester}`, [...new Set([...names, ...gradeNames])].sort((a, b) => a.localeCompare(b, "id")));
        }
      }
      const syncedSubjects = syncSubjectsFromDapodikLessons(payload.lessons, savedClasses, accountByPtk);
      const merged = consolidateElectiveClassroomsInTx();
      const lastCounts: Record<string, number> = { classrooms: payload.classrooms.length, students: payload.students.length, gtk: payload.gtk.length, lessons: payload.lessons.length, eks: payload.eks.length };
      if (stage.counts.skipped) lastCounts.skipped = stage.counts.skipped;
      setSetting("connection", { ...connection(), lastSync: new Date().toISOString(), status: "Sinkronisasi Dapodik selesai", lastCounts });
      setSetting("stage", null);
      const retained = missingClasses + missingStudents;
      audit(user.name, "Sinkronisasi Dapodik selesai", `${payload.students.length} warga belajar (${updated} diperbarui${moved ? `, ${moved} pindah rombel` : ""}), ${payload.classrooms.length} rombel, ${payload.lessons.length} pembelajaran (${syncedSubjects.created} mapel baru/${syncedSubjects.updated} diperbarui), ${payload.eks.length} ekskul, ${gtk.created} akun GTK baru/${gtk.updated} diperbarui/${gtk.skipped} dilewati${merged.mergedClassrooms ? `, ${merged.mergedClassrooms} rombel pilihan digabung` : ""}; ${retained} data tidak ada di sumber tetap dipertahankan; ${reports.length} arsip rapor tersimpan.`);
      return { gtk, subjects: syncedSubjects, mergedClassrooms: merged.mergedClassrooms };
    });
  }
  throw new Error("Tindakan sinkronisasi tidak didukung.");
}

type WsRow = Record<string, unknown>;
function uniqueRow(rows: WsRow[], label: string) {
  if (rows.length !== 1) throw new Error(`${label}: ditemukan ${rows.length} kecocokan pada Dapodik; diperlukan tepat satu.`);
  return rows[0];
}
function links(row: WsRow, key: string): WsRow[] {
  return Array.isArray(row[key]) ? row[key].filter(v => v && typeof v === "object") : [];
}
function stableId(key: string) {
  const stored = setting<string>(key, "");
  if (stored) return stored;
  const id = randomUUID();
  setSetting(key, id);
  return id;
}
async function postWs(root: string, endpoint: string, params: Record<string,string>, bearer: string, body: WsRow) {
  const response = await fetch(`${root}/${endpoint}?${new URLSearchParams(params)}`, {
    method: "POST", headers: { Authorization: `Bearer ${bearer}`, "Content-Type": "application/json" },
    body: JSON.stringify(body), redirect: "error", signal: AbortSignal.timeout(20000)
  });
  const text = await readBody(response);
  let result;
  try { result = JSON.parse(text); } catch { throw new Error(`${endpoint}: tidak menerima konfirmasi JSON Dapodik. Periksa data di Dapodik sebelum mencoba lagi.`); }
  if (!response.ok || result?.success !== true) throw new Error(`${endpoint}: Dapodik tidak mengonfirmasi penyimpanan (HTTP ${response.status}).`);
}
const sending = new Set<string>();
export async function sendReport(user: Account, reportId: string, confirmation?: string, expectedProgram?: "A" | "B" | "C") {
  assertRole(user, ["admin"]);
  const report = all<Report>("reports").find(r => r.id === reportId);
  if (!report) throw new Error("Rapor tidak ditemukan.");
  const { student, classroom, grades } = report.snapshot;
  if (expectedProgram && classroom.program !== expectedProgram) {
    throw new Error(`Rapor ini milik Paket ${classroom.program}, tidak sesuai dengan cakupan pengiriman Paket ${expectedProgram}.`);
  }
  const current = () => report.status === "PUBLISHED" && report.semester === institution().semester &&
    !setting(`revision:${student.id}:${report.semester}`, false) &&
    !all<Report>("reports").some(r => r.studentId === student.id && r.semester === report.semester && r.revision > report.revision);
  if (!current() || classroom.source !== "dapodik" || student.source !== "dapodik") throw new Error("Pilih rapor terbit terbaru untuk anggota rombel Dapodik pada semester aktif, di luar proses revisi.");
  const config = connection();
  const npsn = effectiveNpsn(config);
  const root = wsRoot(config.url);
  const bearer = token();
  if (!bearer || npsn !== report.snapshot.institution.npsn) throw new Error("Periksa token dan NPSN pada rapor.");
  const semester_id = `${report.semester.slice(0,4)}${report.semester.endsWith("Genap") ? "2" : "1"}`;
  const params = { npsn, semester_id };
  const read = (endpoint: string, extra = {}) => wsRows(root, endpoint, npsn, bearer, { semester_id, ...extra });
  const [schools, classes, users, evaluations] = await Promise.all([read("getSekolah"), read("getRombonganBelajar"), read("getPengguna"), read("getMatevNilai",{ a_dari_template: "1" })]);
  uniqueRow(schools.filter(s => String(s.npsn).trim() === npsn), "NPSN");
  const group = uniqueRow(classes.filter(c => classroom.id === `dapodik:${c.rombongan_belajar_id}` && String(c.semester_id) === semester_id), "Rombel dan semester");
  const member = uniqueRow(links(group,"anggota_rombel").filter(s => student.id === `dapodik:${s.peserta_didik_id}`), "Keanggotaan siswa");
  const anggota_rombel_id = z.uuid().parse(member.anggota_rombel_id);
  const updater_id = z.uuid().parse(uniqueRow(users.filter(u => String(u.username).trim().toLowerCase() === user.email.toLowerCase()), "Email administrator").pengguna_id);
  const plan = grades.map((grade,index) => {
    if (grade.score === null) throw new Error(`Nilai ${grade.subject.name} kosong.`);
    const code = grade.subject.dapodikId;
    if (!code) throw new Error(`Snapshot ${grade.subject.name} belum memuat ID mapel Dapodik. Lengkapi pemetaan mapel lalu terbitkan revisi.`);
    const lesson = uniqueRow(links(group,"pembelajaran").filter(l => String(l.mata_pelajaran_id) === code), `ID mapel ${code} (${grade.subject.name})`);
    const pembelajaran_id = z.uuid().parse(lesson.pembelajaran_id);
    const matches = evaluations.filter(e => e.pembelajaran_id === pembelajaran_id && e.rombongan_belajar_id === group.rombongan_belajar_id && String(e.mata_pelajaran_id) === code && !Number(e.soft_delete));
    const existing = matches.length ? uniqueRow(matches, "Mata evaluasi") : undefined;
    const id_evaluasi = existing ? z.uuid().parse(existing.id_evaluasi) : stableId(`matev:${npsn}:${pembelajaran_id}`);
    const nilai_id = stableId(`nilai:${npsn}:${id_evaluasi}:${anggota_rombel_id}`);
    // getRombonganBelajar lokal tidak mengirim no_urut. Untuk matev baru
    // gunakan urutan tercetak pada snapshot; matev lama mempertahankan urutan.
    const no_urut = Number(existing?.no_urut ?? lesson.no_urut ?? index + 1);
    if (!Number.isInteger(no_urut) || no_urut < 0) throw new Error(`Nomor urut mata evaluasi tidak valid untuk ${grade.subject.name}.`);
    return { name: grade.subject.name, score: grade.score, nilai_id, id_evaluasi, pembelajaran_id, existing: !!existing, no_urut, code };
  });
  if (!plan.length || new Set(plan.map(p => p.nilai_id)).size !== plan.length) throw new Error("Daftar nilai kosong atau pemetaan mapel ganda.");
  const fingerprint = createHash("sha256").update(JSON.stringify([report.checksum,root,params,anggota_rombel_id,updater_id,plan.map(({existing,...item}) => item)])).digest("hex");
  const rows = plan.map(p => ({ name: p.name, score: p.score, order:p.no_urut, code:p.code }));
  if (!confirmation) return { confirmation: fingerprint, rows };
  if (confirmation !== fingerprint || !current()) throw new Error("Pratinjau berubah. Periksa kembali sebelum mengirim.");
  if (sending.has(npsn)) throw new Error("Pengiriman lain sedang berlangsung.");
  sending.add(npsn);
  let acknowledged = 0;
  try {
    for (const item of plan) {
      const receipt = `receipt:${npsn}:${report.checksum}:${item.nilai_id}`;
      if (setting(receipt,false)) { acknowledged++; continue; }
      if (!current() || connection().url !== config.url) throw new Error("Rapor atau tujuan pengiriman berubah.");
      const now = Date.now();
      const timestamp = (time: number) => new Date(time).toISOString().slice(0,19).replace("T"," ");
      const publishedTime = Date.parse(report.publishedAt);
      const stamps = { create_date: timestamp(Number.isFinite(publishedTime) ? publishedTime : now), last_update: timestamp(now), last_sync: timestamp(now - 30 * 60_000), soft_delete: 0, updater_id };
      if (!item.existing) await postWs(root,"postMatevRapor",params,bearer,{ ...stamps, id_evaluasi: item.id_evaluasi, rombongan_belajar_id: group.rombongan_belajar_id, mata_pelajaran_id: item.code, pembelajaran_id: item.pembelajaran_id, nm_mata_evaluasi: item.name.slice(0,40), no_urut: item.no_urut, a_dari_template: 1 });
      await postWs(root,"postNilai",{ ...params, table: "rapor" },bearer,{ ...stamps, nilai_id: item.nilai_id, id_evaluasi: item.id_evaluasi, anggota_rombel_id, nilai_kognitif_angka: item.score });
      transaction(() => { setSetting(receipt,true); audit(user.name,"Nilai dikonfirmasi Dapodik",`${report.id} · revisi ${report.revision} · ${item.code}`); });
      acknowledged++;
    }
    return { acknowledged, rows };
  } catch (e) {
    audit(user.name,"Pengiriman nilai terhenti",`${report.id} · ${acknowledged}/${plan.length} dikonfirmasi`);
    throw new Error(`${acknowledged}/${plan.length} nilai dikonfirmasi. ${e instanceof Error ? e.message : "Pengiriman terhenti."}`);
  } finally { sending.delete(npsn); }
}
