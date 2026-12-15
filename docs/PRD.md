# PRD 1.2 - e-Rapor PKBM

Tanggal pembaruan: 14 Desember 2026. Versi dokumen **1.2** berbeda dari versi aplikasi: nomor versi aplikasi mengikuti `package.json` melalui `src/lib/version.ts`.

## 1. Tujuan dan batas produk
Mengelola hasil belajar pendidikan kesetaraan dari data akademik, TP, nilai, kelengkapan wali kelas, penerbitan, hingga distribusi rapor.
Satu instalasi melayani satu PKBM. Paket aktif mengikuti rombel semester aktif; pengenalan Paket A/B/C pada login bukan bukti bahwa semua paket tersedia di lembaga.
Data operasional tidak diisi data contoh otomatis. Pengujian menggunakan database terpisah.

## 2. Pengguna dan kewenangan
| Pengguna | Ruang kerja |
| --- | --- |
| Administrator | Profil, akun, penugasan, data akademik, Dapodik, penerbitan, cetak, audit, backup/restore; Login As untuk pemeriksaan akun lain. |
| Operator | Administrasi lembaga, data akademik, Dapodik dan backup sesuai pemeriksaan server; tidak mengubah nilai. |
| Tutor | TP dan nilai pada penugasan yang dimiliki. Tutor merangkap wali memperoleh akses perwalian. Tutor/pembina yang ditugaskan sebagai pembina ekstrakurikuler dapat menginput kegiatan ekstrakurikuler sesuai penugasan. |
| Wali kelas | Kehadiran, ekskul, kokurikuler, catatan, keputusan, penerbitan dan cetak rombel perwalian. |
| Kepala PKBM | Pemantauan, penerbitan, revisi dan cetak sesuai otorisasi server. |
| Warga belajar/orang tua | Portal berkode akses sementara untuk melihat hasil belajar yang tersedia. |

Menu bukan batas keamanan. Setiap mutasi diperiksa di server. Peran tambahan dan pergantian peran tidak boleh memperluas penugasan tanpa otorisasi.

## 3. Alur masuk dan identitas visual
1. Instalasi tanpa akun menampilkan **Aktivasi e-Rapor**: nama PKBM, administrator, email dan kata sandi. Aktivasi bukan sistem lisensi berbayar.
2. Urutan halaman masuk: **Username → Password → PKBM → Semester → Masuk**.
3. Setelah aktivasi atau login berhasil dengan kata sandi awal, dialog wajib meminta kata sandi pribadi dan konfirmasinya. Sesi belum dapat membuka data sampai perubahan berhasil. Akun yang sudah menggunakan kata sandi pribadi masuk seperti biasa.
4. Setelah autentikasi berhasil, sistem menampilkan notifikasi berhasil masuk lalu langsung membuka dashboard sesuai peran (warga belajar ke portal siswa). Halaman pemilihan PKBM lama tidak dipakai karena instalasi ini satu PKBM.
5. Perubahan semester mengikuti aturan hak akses server; pilihan login bukan izin bagi setiap peran untuk mengganti semester global.

Login menggunakan desain mobile-first, kartu masuk, warna biru/navy, tema terang/gelap, kartu Paket A/B/C pada desktop, serta portal dan panduan. Mobile memprioritaskan form. Target satu layar untuk login normal pada viewport yang diuji; keyboard, zoom, pesan kesalahan dan aktivasi tetap harus dapat diakses meskipun membutuhkan scroll.

Logo **Buku Setara**: buku terbuka, simbol setara dan PKBM, dengan wordmark e-Rapor di luar logo. Ini identitas produk, bukan lambang resmi pemerintah. Pedoman: `docs/IDENTITAS-VISUAL.md`.
Footer login dan workspace mengambil versi dari satu sumber, bukan string versi manual.

## 4. Inventaris implementasi
“Tersedia” berarti ditemukan pada kode, bukan klaim UAT atau semua pengujian telah lulus.

| Modul | Status dan bukti utama |
| --- | --- |
| Aktivasi, login, sesi | Tersedia; `auth-screen.tsx`, `api/auth`, `lib/auth.ts`. Pemeriksaan origin, validasi, hash sandi dan sesi server. |
| Pemilihan PKBM | Tersedia setelah login; `pkbm-select-screen.tsx`, `app/page.tsx`. Hanya lembaga instalasi ini. |
| Profil dan kepala PKBM | Tersedia; nama, NIP, jabatan, logo, spesimen tanda tangan dan aturan cetak pada pengaturan. |
| Akun dan Login As | Tersedia; peran tambahan, generate/reset akun, impor GTK, audit dan kembali ke admin. |
| Master akademik | Tersedia; siswa, rombel, mapel, sumber data, penugasan dan referensi. Mapel mendukung **nama singkat** (manual, bisa diedit cepat di tabel mapel/mapping) untuk tampilan leger/cetak yang sempit. |
| Pas foto | Unggah satuan/massal sudah ditemukan di workspace dan operasi service. Foto lokal tidak diklaim berasal dari Web Service Dapodik. Verifikasi menyeluruh tetap diperlukan. |
| Tujuan pembelajaran | Tersedia; fase, referensi, checklist dan generator AI sesuai kebijakan akses. |
| Input nilai | Tersedia; nilai dan TP, deskripsi, nilai tersimpan serta Excel. Deskripsi otomatis disusun dari TP tercapai/perlu peningkatan dengan ragam kalimat yang berbeda tiap kombinasi. UI asesmen telah disederhanakan; mesin domain lama tetap ada. |
| SKK | Dijelaskan sebagai Satuan Kredit Kompetensi/beban belajar, bukan nilai. Isi sesuai struktur kurikulum lembaga. |
| Kelengkapan wali | Kehadiran, ekskul/prestasi, kokurikuler/8 DPL, catatan/keputusan dan rekap tersedia. Setiap kegiatan ekstrakurikuler memiliki kolom nama, predikat, dan keterangan; catatan lama tetap bisa dibuka. Admin dapat menetapkan **penugasan pembina ekstrakurikuler** per kegiatan/semester; pembina yang ditugaskan dapat menginput ekstrakurikuler. |
| Perkembangan siswa | Grafik lintas semester, perbandingan mapel, kehadiran dan keputusan tersedia. Rekomendasi bukan keputusan otomatis. |
| Pemberdayaan | Tersedia sebagai tab pada modul Kokurikuler; memilih rombel, menampilkan kegiatan pemberdayaan Dapodik beserta rujukan Tujuan Pembelajaran dan catatan capaian tiap warga belajar. Nilai dan deskripsi tetap ditulis lewat Input Nilai; catatan belum tersimpan ditandai sebagai pratinjau dari TP. |
| Penerbitan | Draf lengkap dapat diterbitkan langsung oleh peran berwenang; tidak wajib persetujuan berjenjang kepala. |
| Revisi | Snapshot dan checksum rapor lama dipertahankan; proses revisi membuka perubahan sesuai aturan. |
| Cetak | Rapor, pelengkap lima lembar, leger, tanda terima, transkrip; opsi kertas/margin dan PDF. Renderer bersama di `printing.ts`. |
| Portal | Kode akses, riwayat, foto/grafik dan kontrol pelengkap ditemukan di `app/portal/page.tsx` dan `lib/portal.ts`. PRD lama yang menyebut kontrol pelengkap belum terhubung sudah tidak mutakhir. |
| Dapodik | Baca, staging, rekonsiliasi, profil/GTK/mapel dan pratinjau kirim tersedia. Alamat lembaga dari profil Dapodik disusun otomatis (jalan + desa/kelurahan; tanpa kecamatan/kabupaten) untuk menghindari alamat terlalu panjang/terpotong. UAT tulis nyata belum dinyatakan lulus. |
| Antrean ZIP | Antrean/progres/retry tersedia; cakupan job belum sepenuhnya dibekukan saat eksekusi (lihat risiko). |
| Backup dan audit | Backup SQLite, restore dan audit tersedia; pengamanan restore serentak bukan jaminan atomisitas seluruh proses. Log aktivitas dapat dibuka dari **Profil**: user melihat log sendiri, admin melihat semua log. |

## 5. Aturan domain yang wajib dipertahankan
- Nilai kosong berbeda dari nol; formatif tidak otomatis dihitung ke nilai rapor.
- Identitas sumber, semester dan relasi nilai tidak boleh berubah diam-diam.
- Semua mutasi memakai otorisasi, validasi dan transaksi sesuai operasi; perubahan record memakai versi.
- Nilai terkunci saat proses pengajuan/terbit; revisi menjaga snapshot lama.
- HTML cetak di-escape; gambar operasional harus raster tervalidasi.
- Keputusan akhir semester ditetapkan manusia berwenang. Ambang rekomendasi yang ada pada kode bukan standar kelulusan nasional.
- Pembelajaran Mendalam adalah pendekatan; CP/regulasi perlu versi dan verifikasi.
- Struktur Paket A/B/C dan beban SKK harus sesuai dokumen kurikulum lembaga.

## 6. Risiko dan pekerjaan belum selesai
| ID | Prioritas | Temuan / penerimaan yang diperlukan |
| --- | --- | --- |
| QA-01 | P0 | E2E terakhir terhenti pada locator “Generate Pelengkap Rapor (PDF)”. Cocokkan pengujian dengan UI sekarang, kemudian jalankan alur penuh sampai lulus. |
| ZIP-01 | P1 | `createPdfZipJob` menyimpan role/semester/reportIds tetapi `runJob` masih menghitung `accessibleReports` dari kondisi terkini. Bekukan snapshot/cakupan dan periksa izin ulang saat proses serta unduh. |
| OPS-01 | P1 | Restore web perlu atomisitas, koordinasi dengan request/worker, rollback saat gagal dan uji kegagalan terkontrol. |
| RPT-01 | P1 | Audit `liveWaliNamesMap` pada cetak arsip: nama terkini jangan mengubah representasi dokumen historis tanpa kebijakan revisi eksplisit. |
| DEC-01 | P1 | Verifikasi keputusan menurut semester, paket dan tingkat di server. Tinjau tingkat akhir dan ambang rekomendasi; jangan hanya mengandalkan dropdown UI. |
| PORT-01 | P1 | Uji visibilitas pelengkap melalui seluruh jalur akses, bukan sekadar menyembunyikan tombol. |
| DAP-01 | P1 | UAT kirim nilai pada instalasi tujuan, rekonsiliasi hasil dan persetujuan format cetak PKBM. |
| QA-02 | P1 | Tambah cakupan login→PKBM, pergantian peran, foto, portal, kepala PKBM, input TP/nilai dan revisi; gunakan database terpisah. |
| PERF-01 | P2 | Benchmark 2.000 siswa/20 pengguna belum dibuktikan. Batas 2.000 job bukan bukti kapasitas produksi. |

## 7. Roadmap dan kriteria penerimaan
### Fase 1 — Stabilisasi operasional
- Selesaikan QA-01/02, ZIP-01, OPS-01 dan PORT-01; pengujian izin, snapshot dan rollback harus lulus.
- Konsistensi versi pada seluruh keluaran termasuk PDF massal; audit teks dan tautan yang masih tertinggal.
- Jadwal buka/tutup nilai: server menolak perubahan di luar jadwal, termasuk lewat impor/API.
- Ekskul terstruktur: referensi kegiatan, predikat dan deskripsi; migrasi mempertahankan teks lama.
- Checklist pra-cetak serta kartu akses: distribusi kredensial tidak membuka sandi tersimpan.
- UAT baca/tulis Dapodik dan persetujuan format cetak didokumentasikan terpisah.

### Fase 2 — Siklus semester dan kelulusan
- Salin struktur lokal dan penugasan dengan pratinjau, transaksi dan pembatalan saat konflik.
- Kenaikan/kelulusan kolektif dengan keputusan eksplisit; bukan otomatis dari rerata.
- Mutasi digital mengisi halaman pindah masuk/keluar; riwayat lama tetap tersedia.
- Buku induk, SKL/transkrip ijazah dan laporan tengah semester setelah format disetujui.
- Penggabungan mapel dengan aturan bobot, jejak sumber dan versi yang jelas.

### Fase 3 — Skala dan deployment
- Ukur performa SQLite satu instance terlebih dahulu.
- Evaluasi PostgreSQL/worker terpisah berdasarkan hasil benchmark.
- Multi-PKBM membutuhkan PRD isolasi tenant tersendiri; tidak otomatis termasuk fase ini.

## 8. Strategi pengujian dan rilis
- Typecheck untuk setiap perubahan kode; domain test untuk aturan; E2E untuk UI/API/alur; build untuk runtime/config.
- Pengujian tidak menghapus atau mengubah data operasional.
- UI: desktop/mobile, terang/gelap, keyboard, nama aksesibel, status sibuk/kosong/gagal.
- Rilis diterima jika alur inti lulus, risiko P0 ditutup, serta temuan P1 memiliki keputusan dan bukti mitigasi.
- Riwayat pengujian adalah hasil pada waktu tertentu, bukan jaminan keadaan terbaru. Jangan menulis “selesai 100%” dari satu tes.

## 9. Dokumen terkait
`DASAR-PENGEMBANGAN.md`, `FORMAT-CETAK.md`, `DAPODIK.md`, `PANDUAN-OPERATOR.md`, `IDENTITAS-VISUAL.md`, `AGENTS.md`.
Versi aplikasi tidak dinaikkan hanya karena revisi PRD atau desain visual.
