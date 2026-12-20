import { createHash } from "node:crypto";
import type { Account, Assignment, Classroom, ClassMapping, Grade, Homeroom, Institution, Report, Student, Subject } from "./types";
export function mappedSubjects(subjects: Subject[], classroom: Classroom, mapping?: ClassMapping) {
  return subjects.filter(s => s.program === classroom.program && s.semester === classroom.semester && !mapping?.subjects[s.id]?.excluded)
    .map(s => ({ ...s, ...mapping?.subjects[s.id] }));
}
export function matchesObjectivePhase(phase?: string, classroomPhase?: string) {
  return !phase || !classroomPhase || phase === classroomPhase.trim().toUpperCase();
}
export function weightedScore(items: { type: string; weight: number; score: number | null }[]) {
  const included = items.filter(i => i.type === "Sumatif");
  if (!included.length) throw new Error("Belum ada asesmen sumatif.");
  if (included.some(i => i.score === null)) throw new Error("Nilai sumatif belum lengkap.");
  if (included.some(i => !Number.isFinite(i.weight) || i.weight <= 0 || !Number.isFinite(i.score) || i.score! < 0 || i.score! > 100)) throw new Error("Bobot atau nilai tidak valid.");
  return Math.round(included.reduce((sum, i) => sum + i.score! * i.weight, 0) / included.reduce((sum, i) => sum + i.weight, 0) * 100) / 100;
}
export function canAccessClass(user: Account, classroom: Classroom) {
  return ["admin", "operator", "kepala"].includes(user.role) || classroom.tutorId === user.id || classroom.waliId === user.id;
}
// Hak mengajar: admin selalu; tutor/wali/kepala yang juga bertugas mengajar lewat tutor pengampu mapel (teacherId) atau penugasan eksplisit per rombel-mapel.
export function canTeach(user: Account, subject: Subject, classroom: Classroom | null, assignments: Assignment[]) {
  if (user.role === "admin") return true;
  if (!["tutor", "wali", "kepala"].includes(user.role)) return false;
  if (classroom && (subject.program !== classroom.program || subject.semester !== classroom.semester)) return false;
  if (classroom && subject.source === "dapodik" && assignments.some(a => a.subjectId === subject.id && a.classroomId === classroom.id)) {
    return assignments.some(a => a.subjectId === subject.id && a.classroomId === classroom.id && a.userId === user.id);
  }
  if (subject.teacherId === user.id && (!classroom || (subject.program === classroom.program && subject.semester === classroom.semester))) return true;
  return assignments.some(a => a.userId === user.id && a.subjectId === subject.id && (!classroom || a.classroomId === classroom.id));
}
export function validateReport(institution: Institution, student: Student, classroom: Classroom, subjects: Subject[], grades: Grade[], homeroom?: Homeroom) {
  const issues: string[] = [];
  if (!institution.npsn || !institution.head || !institution.address || !institution.city) issues.push("Lengkapi NPSN, alamat, kota, dan kepala PKBM.");
  if (!student.nisn) issues.push("NISN warga belajar belum lengkap.");
  if (classroom.semester !== institution.semester) issues.push("Rombel tidak berada pada semester aktif.");
  const expected = subjects.filter(s => s.program === classroom.program && s.semester === institution.semester);
  if (!expected.length) issues.push("Struktur mata pelajaran belum tersedia.");
  for (const subject of expected) {
    const grade = grades.find(g => g.studentId === student.id && g.subjectId === subject.id && g.semester === institution.semester);
    if (!grade || grade.score === null || !grade.description.trim()) issues.push(`Nilai/deskripsi ${subject.name} belum lengkap.`);
  }
  if (!homeroom || !homeroom.note.trim()) issues.push("Catatan wali kelas belum lengkap.");
  return issues;
}
export function scoreDisplay(score: number | null) { return score === null ? "—" : new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(score); }
const PREFIX_DEGREE_MAP: [RegExp, string][] = [
  [/^(?:profesor|prof)\.?$/i, "Prof."],
  [/^(?:doktoranda|dokeranda|dra)\.?$/i, "Dra."],
  [/^(?:doktorandus|dokerandus|drs)\.?$/i, "Drs."],
  [/^(?:doktor|dr)\.?$/i, "Dr."],
  [/^dokter\.?$/i, "dr."],
  [/^(?:insinyur|ir)\.?$/i, "Ir."],
  [/^(?:haji|h)\.?$/i, "H."],
  [/^(?:hajjah|hj)\.?$/i, "Hj."]
];

const SUFFIX_DEGREE_MAP: [RegExp, string][] = [
  [/^sarjana pendidikan islam\.?$/i, "S.Pd.I."],
  [/^sarjana pendidikan agama islam\.?$/i, "S.Pd.I."],
  [/^sarjana pendidikan\.?$/i, "S.Pd."],
  [/^sarjana terapan pendidikan\.?$/i, "S.Tr.Pd."],
  [/^sarjana terapan komputer\.?$/i, "S.Tr.Kom."],
  [/^sarjana terapan\.?$/i, "S.Tr."],
  [/^sarjana komputer\.?$/i, "S.Kom."],
  [/^sarjana ekonomi syariah\.?$/i, "S.E.Sy."],
  [/^sarjana ekonomi\.?$/i, "S.E."],
  [/^sarjana sosial\.?$/i, "S.Sos."],
  [/^sarjana hukum islam\.?$/i, "S.H.I."],
  [/^sarjana hukum\.?$/i, "S.H."],
  [/^sarjana sains\.?$/i, "S.Si."],
  [/^sarjana teknik\.?$/i, "S.T."],
  [/^sarjana pertanian\.?$/i, "S.P."],
  [/^sarjana sastra\.?$/i, "S.S."],
  [/^sarjana humaniora\.?$/i, "S.Hum."],
  [/^sarjana agama\.?$/i, "S.Ag."],
  [/^sarjana psikologi\.?$/i, "S.Psi."],
  [/^sarjana manajemen\.?$/i, "S.M."],
  [/^sarjana akuntansi\.?$/i, "S.Ak."],
  [/^sarjana ilmu komunikasi\.?$/i, "S.I.Kom."],
  [/^sarjana ilmu politik\.?$/i, "S.I.P."],
  [/^sarjana ilmu perpustakaan\.?$/i, "S.I.Pust."],
  [/^sarjana kesehatan masyarakat\.?$/i, "S.K.M."],
  [/^sarjana keperawatan\.?$/i, "S.Kep."],
  [/^sarjana kebidanan\.?$/i, "S.Keb."],
  [/^sarjana farmasi\.?$/i, "S.Farm."],
  [/^sarjana seni\.?$/i, "S.Sn."],
  [/^sarjana olahraga\.?$/i, "S.Or."],
  [/^sarjana pariwisata\.?$/i, "S.Par."],
  [/^sarjana kehutanan\.?$/i, "S.Hut."],
  [/^sarjana perikanan\.?$/i, "S.Pi."],
  [/^sarjana peternakan\.?$/i, "S.Pt."],
  [/^sarjana teologi\.?$/i, "S.Th."],
  [/^sarjana filsafat\.?$/i, "S.Fil."],
  [/^sarjana administrasi publik\.?$/i, "S.A.P."],
  [/^sarjana administrasi bisnis\.?$/i, "S.A.B."],
  [/^magister pendidikan islam\.?$/i, "M.Pd.I."],
  [/^magister pendidikan\.?$/i, "M.Pd."],
  [/^magister manajemen\.?$/i, "M.M."],
  [/^magister komputer\.?$/i, "M.Kom."],
  [/^magister sains\.?$/i, "M.Si."],
  [/^magister ekonomi\.?$/i, "M.E."],
  [/^magister hukum\.?$/i, "M.H."],
  [/^magister teknik\.?$/i, "M.T."],
  [/^magister agama\.?$/i, "M.Ag."],
  [/^magister humaniora\.?$/i, "M.Hum."],
  [/^magister psikologi\.?$/i, "M.Psi."],
  [/^magister kesehatan\.?$/i, "M.Kes."],
  [/^ahli madya pendidikan\.?$/i, "A.Md.Pd."],
  [/^ahli madya komputer\.?$/i, "A.Md.Kom."],
  [/^ahli madya kebidanan\.?$/i, "A.Md.Keb."],
  [/^ahli madya keperawatan\.?$/i, "A.Md.Kep."],
  [/^ahli madya\.?$/i, "A.Md."],
  [/^ahli pratama\.?$/i, "A.P."],
  [/^(?:pendidikan profesi guru|guru profesional|profesi guru)\.?$/i, "Gr."]
];

export function isPrefixAcademicDegree(raw?: string) {
  const cleaned = String(raw || "").trim();
  if (!cleaned) return false;
  return PREFIX_DEGREE_MAP.some(([pattern]) => pattern.test(cleaned));
}

export function normalizeAcademicDegree(
  raw?: string,
  position: "prefix" | "suffix" = "suffix",
  options?: { latestOnly?: boolean }
) {
  const cleaned = String(raw || "").trim();
  if (!cleaned || /^[-–—.]+$/.test(cleaned)) return "";
  const parts = cleaned
    .split(position === "prefix" ? /[,]+/ : /[,;]+/)
    .map(p => p.trim())
    .filter(p => p && !/^[-–—.]+$/.test(p));
  const table = position === "prefix" ? PREFIX_DEGREE_MAP : SUFFIX_DEGREE_MAP;
  const normalized = parts.flatMap(part => {
    // Gelar depan (Dra/Drs/Dr/Doktoranda) yang salah masuk ke suffix: buang agar tidak dobel.
    if (position === "suffix") {
      const isPrefixDegree = PREFIX_DEGREE_MAP.some(([pattern]) => pattern.test(part));
      if (isPrefixDegree) return [];
    }
    const parenAbbr = /\(([A-Za-z]{1,4}\.[A-Za-z.]+)\)/.exec(part);
    if (parenAbbr) return [parenAbbr[1].endsWith(".") ? parenAbbr[1] : `${parenAbbr[1]}.`];
    const leadAbbr = /^([A-Za-z]{1,4}\.[A-Za-z.]+)\s*\(/.exec(part);
    if (leadAbbr) return [leadAbbr[1].endsWith(".") ? leadAbbr[1] : `${leadAbbr[1]}.`];
    // Untuk gelar depan seperti "Drs. H." atau "Doktoranda Hj." yang dipisah spasi
    if (position === "prefix" && /\s+/.test(part)) {
      return [part.split(/\s+/).map(token => {
        for (const [pattern, abbr] of table) {
          if (pattern.test(token)) return abbr;
        }
        return token;
      }).join(" ")];
    }
    for (const [pattern, abbr] of table) {
      if (pattern.test(part)) return [abbr];
    }
    return [part];
  });
  const unique = [...new Set(normalized)];
  if (position === "suffix" && options?.latestOnly && unique.length > 1) {
    return unique[unique.length - 1];
  }
  return unique.join(position === "prefix" ? " " : ", ");
}

export function formatPersonName(person?: { name?: string; titlePrefix?: string; titleSuffix?: string } | null) {
  if (!person?.name) return "";
  const prefix = normalizeAcademicDegree(person.titlePrefix, "prefix");
  const base = person.name.trim();
  const suffix = normalizeAcademicDegree(person.titleSuffix, "suffix", { latestOnly: true });
  const withPrefix = prefix ? `${prefix} ${base}` : base;
  if (!suffix) return withPrefix;
  return suffix.startsWith(",") ? `${withPrefix}${suffix}` : `${withPrefix}, ${suffix}`;
}
// Verifikasi dokumen: checksum tautan harus sama dengan checksum tersimpan DAN dengan
// isi snapshot saat ini, sehingga suntingan isi terdeteksi meski checksum lama dipakai.
export function verifyReport(report: Report | undefined, sum: string | undefined): boolean {
  if (!report || report.status !== "PUBLISHED" || !sum || sum !== report.checksum) return false;
  return createHash("sha256").update(JSON.stringify(report.snapshot)).digest("hex") === sum;
}
export function escapeHtml(value: unknown) { return String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!)); }
// Menyusun deskripsi capaian kompetensi ala e-Rapor SMA/SMP/SD dari TP tercapai (T) & perlu peningkatan (R).
// Setiap kombinasi TP memakai ragam kalimat berbeda agar catatan warga belajar tidak terdengar seperti templat berulang.
export function composeCompetencyDescription(subjectName: string, achieved: string[], improvement: string[], score: number | null) {
  const clean = (list: string[]) => list.map(t => t.trim().replace(/\.+$/, "")).filter(Boolean).map(t => {
    const stripped = t.replace(/^(peserta didik|warga belajar)\s+(mampu|dapat)\s+/i, "");
    return stripped ? stripped[0].toLowerCase() + stripped.slice(1) : "";
  }).filter(Boolean);
  const joinId = (items: string[]) => items.length <= 1 ? (items[0] || "") : `${items.slice(0, -1).join(", ")}, serta ${items[items.length - 1]}`;
  const cap = (text: string) => (text ? text[0].toUpperCase() + text.slice(1) : text);
  const good = clean(achieved);
  const need = clean(improvement);
  const tone = score === null ? "" : score >= 90 ? "sangat baik" : score >= 80 ? "baik" : score >= 70 ? "cukup baik" : "";
  const parts: string[] = [];
  if (good.length && need.length) {
    parts.push(`Pada ${subjectName}, ${joinId(good)} sudah dikuasai${tone ? ` dengan ${tone}` : ""}, sedangkan ${joinId(need)} masih perlu dilatih berulang sampai mantap.`);
  } else if (good.length) {
    parts.push(`${cap(joinId(good))} sudah dikuasai${tone ? ` dengan ${tone}` : ""} pada ${subjectName}.`);
  } else if (need.length) {
    parts.push(`Pada ${subjectName}, ${joinId(need)} belum mantap dan masih perlu pendampingan serta latihan lanjutan.`);
  }
  if (!parts.length && score !== null) {
    if (score >= 85) return `Nilai akhir menunjukkan penguasaan ${subjectName} yang sangat baik.`;
    if (score >= 70) return `Nilai akhir menunjukkan pemahaman ${subjectName} yang cukup baik, tinggal dipoles pada bagian yang belum mantap.`;
    return `Masih memerlukan pendampingan lebih lanjut pada ${subjectName} agar penguasaannya meningkat.`;
  }
  return parts.join(" ");
}

export function isEvenSemester(semester: string) { return /genap/i.test(semester || ""); }
export function isFinalLevel(level?: string, program?: "A" | "B" | "C") {
  const clean = (level || "").trim();
  if (program === "A") return clean === "6";
  if (program === "B") return clean === "9";
  if (program === "C") return clean === "12" || clean === "13";
  return /^(6|9|12|13)$/.test(clean);
}
export function decisionOptions(semester: string, level?: string, program?: "A" | "B" | "C") {
  if (!isEvenSemester(semester)) return ["Lanjut ke Semester Berikutnya", "Perlu Pembinaan"];
  return isFinalLevel(level, program) ? ["Lulus", "Belum Lulus"] : ["Naik Kelas", "Tinggal di Kelas"];
}
export function validateDecision(decision: string, semester: string, program: "A" | "B" | "C", level?: string): string | null {
  const text = (decision || "").trim();
  if (!text) return null;
  const isGrad = /^(lulus|belum lulus)$/i.test(text);
  const isPromo = /^(naik kelas|tinggal di kelas)$/i.test(text);
  if (!isEvenSemester(semester)) {
    if (isGrad || isPromo) return `Keputusan "${text}" hanya dapat ditetapkan pada semester Genap.`;
    return null;
  }
  const final = isFinalLevel(level, program);
  if (final && isPromo) return `Tingkat akhir Paket ${program} (Kelas ${level || "—"}) menggunakan keputusan kelulusan (Lulus / Belum Lulus), bukan "${text}".`;
  if (!final && isGrad) return `Tingkat non-akhir Paket ${program} (Kelas ${level || "—"}) menggunakan keputusan kenaikan kelas (Naik Kelas / Tinggal di Kelas), bukan "${text}".`;
  return null;
}
export function recommendPromotion(values: { semester: string; average: number | null }[], level?: string) {
  const valid = values.filter(v => v.average !== null) as { semester: string; average: number }[];
  const last = valid[valid.length - 1]?.average ?? null;
  const prev = valid[valid.length - 2]?.average ?? null;
  const trend = last !== null && prev !== null ? Math.round((last - prev) * 100) / 100 : null;
  const low = last !== null && last < 70;
  const declining = trend !== null && trend < -5;
  const final = isFinalLevel(level);
  let label = "Belum cukup data";
  let tone: "green" | "amber" | "red" | "neutral" = "neutral";
  let reason = "Lengkapi nilai lintas semester untuk melihat rekomendasi.";
  if (last !== null) {
    if (!low && !declining) { label = final ? "Cenderung Lulus" : "Cenderung Naik Kelas"; tone = "green"; reason = `Rata-rata terakhir ${scoreDisplay(last)}${trend !== null ? ` (${trend >= 0 ? "+" : ""}${scoreDisplay(trend)} dari semester sebelumnya)` : ""}.`; }
    else if (low && declining) { label = final ? "Perlu Perhatian Serius" : "Berisiko Tinggal Kelas"; tone = "red"; reason = `Rata-rata ${scoreDisplay(last)} dan tren menurun ${scoreDisplay(trend || 0)}.`; }
    else { label = "Perlu Pembinaan"; tone = "amber"; reason = low ? `Rata-rata terakhir ${scoreDisplay(last)} masih di bawah 70.` : `Tren nilai menurun ${scoreDisplay(trend || 0)}.`; }
  }
  return { label, tone, reason, trend, last, final };
}
export const KM_REPORT_TEMPLATE = "km-paket-2026.1";
