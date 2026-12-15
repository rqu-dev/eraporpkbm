# Dasar Pengembangan

## Keputusan produk
Satu aplikasi melayani satu PKBM. Profil lokal dapat diubah; identitas hasil Dapodik mengikuti sumber. NPSN tidak dapat diganti setelah rapor tersedia. Paket A/B/C aktif berdasarkan rombel pada semester aktif. Tidak ada data contoh pada database operasional.

## Regulasi
Acuan awal: Permendikdasmen 13/2025 (perubahan Permendikbudristek 12/2024), Panduan Pembelajaran dan Asesmen revisi 2025, dan pedoman implementasi Pembelajaran Mendalam.

Sumber primer:
- https://kurikulum.kemendikdasmen.go.id
- https://kurikulum.kemendikdasmen.go.id/rujukan/regulasi-kurikulum
- https://kurikulum.kemendikdasmen.go.id/file/1755668120_manage_file.pdf
- [Permendikdasmen 13/2025, Tabel 27–29](https://peraturan.go.id/files/Permendikdasmen-no-13-tahun-2025.pdf): sumber katalog lokal Paket A/B/C dan fase A–F. Pemilihan mapel dan beban SKK dilakukan oleh PKBM.

Status: referensi awal telah ditemukan; belum ada pemeriksaan menyeluruh yang membuktikan tidak ada perubahan regulasi berikutnya pada 2026. Sebelum rilis operasional, cocokkan struktur kesetaraan, SKK, CP, pemberdayaan/keterampilan, kokurikuler dan format rapor terhadap dokumen berlaku.

Pembelajaran Mendalam bukan kurikulum baru. Pengalaman memahami, mengaplikasi dan merefleksi merupakan konteks perencanaan; bukan tiga kolom nilai wajib.

Urutan bawaan mapping mengikuti susunan [Lampiran II bagian I, Tabel 27–29 Permendikdasmen 13/2025](https://kurikulum.kemendikdasmen.go.id/file/1752637369_manage_file.pdf) (berlaku 15 Juli 2025). Tabel 27: Paket A; 28: Paket B; 29: Paket C (IPA/IPS fase E, Sejarah wajib fase F). Ini acuan penyajian, bukan bobot penilaian atau perintah menambahkan mapel ke rombel. Urutan khusus paket/rombel dapat disimpan oleh PKBM.

Delapan dimensi profil lulusan: keimanan dan ketakwaan terhadap Tuhan Yang Maha Esa, kewargaan, penalaran kritis, kreativitas, kolaborasi, kemandirian, kesehatan, komunikasi.

## Arsitektur aktual
- Next.js 16 App Router, React 19, TypeScript.
- CSS design tokens dan Lucide; komponen aksesibel dengan dua tema dan mode sistem.
- SQLite bawaan Node untuk deployment lokal satu instance.
- Repository record JSON berversi; relasi dan constraint domain diperiksa dalam transaksi server.
- Zod untuk validasi input.
- Sesi opaque dengan hash token di database; kata sandi scrypt.
- `read-excel-file` / `write-excel-file` untuk XLSX.
- Playwright Chromium untuk PDF; renderer HTML yang sama dengan pratinjau.

## Penyesuaian dari rancangan awal
Rancangan awal PostgreSQL/Prisma dan Tailwind/shadcn diganti SQLite dan CSS komponen untuk menghasilkan instalasi lokal yang langsung dapat dijalankan. Tidak diperlukan Redis atau service database tambahan.

Konsekuensi: belum ada skala multi-instance, antrean persisten dan indeks relasional untuk seluruh field JSON. Target 2.000 warga belajar/20 pengguna belum dibenchmark; jangan mengklaim target tersebut sudah tercapai. Migrasi PostgreSQL tetap menjadi arah jika deployment online/multi-instance dipilih.

## Integritas
- Tiap record memiliki `id`, `version`, `updatedAt` dan `source`.
- Pembaruan input menggunakan expected version.
- Input nilai final unik per warga belajar, mapel, semester.
- Hasil asesmen unik per asesmen dan warga belajar.
- Identitas rombel dan mapel yang sudah dipakai tidak dapat dipindah ke semester lain.
- Tarikan saat ini mempertahankan satu penempatan per ID warga belajar Dapodik. Perubahan rombel atau semester yang akan memindahkan relasi nilai ditolak. Pengiriman menggunakan `anggota_rombel_id` yang diverifikasi pada rombel dan semester rapor.
- Snapshot menyimpan profil, warga belajar, rombel, mapel, nilai, catatan dan penandatangan.
- Checksum SHA-256 mengidentifikasi konten snapshot, bukan tanda tangan elektronik tersertifikasi.
- Penugasan tutor unik per pasangan rombel-mapel; impor GTK divalidasi per baris dan diterapkan dalam satu transaksi.

## Mesin nilai
Asesmen formatif disimpan sebagai umpan balik. Agregasi hanya sumatif:

`nilai = round(sum(nilai_i × bobot_i) / sum(bobot_i), 2)`

Bobot relatif ditentukan tutor, harus positif untuk sumatif. Seluruh nilai sumatif wajib terisi; nol sah. Proses satu rombel/mapel atomik. Trace perhitungan mencatat formula, versi asesmen, bobot dan hasil sumber. Deskripsi harus ditinjau tutor.

## Alur rapor
Alur utama versi 1.0: draf lengkap → terbit langsung (`PUBLISHED`), tanpa pengajuan ke kepala. `SUBMITTED` dan `REVIEWED` tetap didukung untuk alur lama.

Pengembalian pengajuan membuka penyuntingan dengan alasan. Setelah terbit, admin/kepala membuka revisi; rapor lama tidak dimutasi. Pengajuan berikutnya menghasilkan nomor revisi baru.

## Pengembangan lanjutan
Normalisasi database/PostgreSQL, pagination master akademik, antrean persisten, portal warga belajar, profil lulusan terstruktur, versi template tambahan, serta UAT tulis pada Web Service Dapodik PKBM.
