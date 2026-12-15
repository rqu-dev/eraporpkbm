import type { Subject } from "./types";
export type MapelReferensi = { code: string; name: string; program: string };

// Lampiran II bagian I, Tabel 27–29, Permendikdasmen 13/2025.
export const structureSource = "https://kurikulum.kemendikdasmen.go.id/file/1752637369_manage_file.pdf";
const core = [/agama|kepercayaan|\bpai\b/i, /pancasila|\bpp?kn\b/i, /bahasa indonesia/i, /matematika/i];
const sport = /jasmani|\bpjok\b/i, arts = /\bseni\b/i, english = /bahasa inggris/i;
const science = /pengetahuan alam|\bipa\b/i, social = /pengetahuan sosial|\bips\b/i;
const orders = {
  A: [...core, sport, arts, /pengetahuan alam dan sosial|\bipas\b/i, english],
  B: [...core, science, social, english, sport, arts],
  C: [...core, english, science, social, /^sejarah$/i, sport, arts]
};
const religions = ["islam", "kristen", "katolik", "buddha", "hindu", "khonghucu"];
const groups = ["Umum", "Pilihan", "Pemberdayaan", "Keterampilan", "Muatan Lokal"];
export function orderGroup(subject: Subject) {
  return /^(muatan lokal|mulok)\b/i.test(subject.name) ? "Muatan Lokal" : subject.group;
}
function referenceRank(s: Subject, phase?: string) {
  if (s.group !== "Umum") return 999;
  const patterns = s.program === "C" && phase === "F" ? [...core, english, /^sejarah$/i, sport, arts] : orders[s.program];
  const index = patterns.findIndex(pattern => pattern.test(s.name));
  if (index === 0) {
    const religion = religions.findIndex(name => s.name.toLowerCase().includes(name));
    return religion < 0 ? 7 : religion;
  }
  return index < 0 ? 999 : index * 10;
}
export function compareSubjectOrder(a: Subject, b: Subject, phase?: string, referenceOnly = false) {
  const group = groups.indexOf(orderGroup(a)) - groups.indexOf(orderGroup(b));
  const explicit = (s: Subject) => s.order && s.order > 0 ? s.order : Infinity;
  return group || (!referenceOnly && explicit(a) - explicit(b)) || referenceRank(a, phase) - referenceRank(b, phase)
    || a.name.localeCompare(b.name, "id") || a.id.localeCompare(b.id);
}

// Pilihan katalog lokal; penawaran mapel dan beban SKK ditetapkan oleh PKBM.
const localGroups = [
  ["ABC", "Pendidikan Agama Islam dan Budi Pekerti", "Pendidikan Agama Kristen dan Budi Pekerti", "Pendidikan Agama Katolik dan Budi Pekerti", "Pendidikan Agama Hindu dan Budi Pekerti", "Pendidikan Agama Buddha dan Budi Pekerti", "Pendidikan Agama Khonghucu dan Budi Pekerti", "Pendidikan Pancasila", "Bahasa Indonesia", "Matematika", "Bahasa Inggris", "Pendidikan Jasmani, Olahraga, dan Kesehatan", "Seni dan Budaya", "Pemberdayaan", "Keterampilan", "Muatan Lokal"],
  ["A", "Ilmu Pengetahuan Alam dan Sosial"],
  ["BC", "Ilmu Pengetahuan Alam", "Ilmu Pengetahuan Sosial"],
  ["C", "Sejarah", "Biologi", "Fisika", "Kimia", "Geografi", "Ekonomi", "Sosiologi", "Antropologi", "Informatika", "Matematika Tingkat Lanjut", "Sejarah Tingkat Lanjut", "Bahasa Indonesia Tingkat Lanjut", "Bahasa Inggris Tingkat Lanjut", "Bahasa Arab", "Bahasa Jepang", "Bahasa Jerman", "Bahasa Korea", "Bahasa Mandarin", "Bahasa Prancis"]
];
export const localReferences: MapelReferensi[] = localGroups.flatMap(([programs,...names]) =>
  [...programs].flatMap(program => names.map(name => ({ program, name, code: `L-${name.toUpperCase().replace(/[^A-Z]+/g, "-")}` })))
);
