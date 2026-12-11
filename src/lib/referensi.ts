export type MapelReferensi = { code: string; name: string; program: string };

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
