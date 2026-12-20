# eRaporPK — Pendidikan Kesetaraan

Aplikasi Next.js untuk **satu PKBM**, mendukung Paket A/B/C berdasarkan rombel aktif, pendekatan Pembelajaran Mendalam, dan antarmuka terang/gelap/sistem.

## Jalankan

Prasyarat: Node.js >= 22.13, npm, Windows/Linux. Database SQLite dibuat otomatis pada aktivasi.

```powershell
npm.cmd install
npx.cmd playwright install chromium
npm.cmd run dev
```

Buka **http://localhost:5000**, buat akun administrator pertama, lalu lengkapi profil PKBM. Form aktivasi sudah terisi saran default nama `Administrator` dan email `administrator@pkbm.sch.id` — ubah sesuai kebutuhan sebelum disimpan; kata sandi selalu ditentukan sendiri. Tidak ada kata sandi bawaan atau data siswa contoh pada instalasi utama.

Produksi:

```powershell
npm.cmd run build
npm.cmd start
```

Di Linux/macOS gunakan `npm`/`npx` tanpa `.cmd`. Untuk mengatur environment, salin `.env.example` menjadi `.env.local`. Aktifkan `COOKIE_SECURE=true` saat memakai HTTPS. Jangan membuka instalasi awal ke jaringan publik sebelum akun administrator dibuat.

## Fitur tersedia

- Login sesi 8 jam, scrypt password hashing, pembatasan percobaan masuk, pengguna aktif/nonaktif dan reset kata sandi oleh admin.
- Profil lembaga, logo, semester, penandatangan dan pengaturan rapor.
- Rombel, warga belajar, mapel, kelompok pemberdayaan/keterampilan dan SKK.
- Hak akses admin, operator, tutor, wali kelas dan kepala PKBM, dukungan peran tambahan serta ganti kata sandi mandiri.
- CP/TP, kriteria ketercapaian, versi referensi kurikulum terkelola, dan pengalaman memahami–mengaplikasi–merefleksi.
- Asesmen formatif/sumatif, hasil dan umpan balik; pengolahan sumatif berbobot dengan pembulatan 2 desimal dan trace perhitungan.
- Nilai akhir, deskripsi, impor XLSX berpratinjau dengan transaksi atomik dan deteksi versi usang.
- Impor GTK via XLSX (nama, email, peran, NIP, penugasan) tanpa kata sandi, plus penugasan tutor per pasangan rombel-mapel yang unik.
- Kehadiran, kokurikuler (narasi dan rubrik 8 dimensi profil lulusan), ekstrakurikuler, prestasi, catatan dan keputusan wali kelas.
- Penerbitan langsung oleh wali kelas yang ditugaskan, admin atau kepala setelah data lengkap, tanpa wajib mengajukan ke kepala. Revisi mempertahankan snapshot lama; warga belajar mengakses hasil melalui `/portal`.
- Cetak A4/PDF individual dan batch: rapor, sampul, identitas, leger, tanda terima, QR verifikasi checksum snapshot (`/verifikasi`), serta antrean persisten arsip ZIP PDF massal dengan progres dan retry (`/api/jobs`).
- Analitik visual SVG (perbandingan paket, status penerbitan rapor, distribusi nilai akhir, ringkasan kehadiran) dan antarmuka mobile-first yang compact.
- Leger nilai terbit dan rekap kehadiran XLSX.
- Audit dengan pencarian & pagination server (`/api/records`), backup database konsisten dan script pemulihan.
- Web Service Dapodik langsung: tes koneksi, staging dengan pratinjau diff per-field, sinkronisasi GTK, referensi mapel dan pengiriman nilai rapor terbit.

## Batas dukungan yang perlu diketahui

**eRaporPK bukan aplikasi e-Rapor resmi pemerintah.** Template kesetaraan masih memerlukan pencocokan dengan panduan resmi dan persetujuan PKBM sebelum penggunaan operasional.

Kontrak baca diperiksa pada layanan Dapodik lokal. Alur kirim nilai memakai Web Service Dapodik dan memerlukan konfirmasi administrator; penerimaan tulisan pada instalasi operasional masih perlu UAT.

PDF langsung dibatasi 100 rapor per request (gunakan antrean **Arsip ZIP PDF massal** untuk batch lebih besar hingga 2.000 rapor). Migrasi PostgreSQL dan benchmark skala multi-instance belum tersedia. Lihat `docs/PRD.md`.

## Penyimpanan

- Database: `data/erapor.sqlite`; bisa diubah melalui `DATABASE_PATH`.
- SQLite dipilih untuk instalasi lokal tanpa layanan database tambahan. Ini merupakan penyesuaian dari rancangan awal PostgreSQL/Prisma.
- Satu instance Node/server per database lokal. Jangan letakkan database SQLite di shared network drive.
- Tidak cocok untuk deployment serverless dengan filesystem sementara. Migrasi PostgreSQL diperlukan untuk skala multi-instance.
- File logo dan snapshot ikut dalam database; PDF dihasilkan ulang dari snapshot.

## Pemeriksaan

```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run test:e2e
npm.cmd run build
npm.cmd audit
```

E2E menggunakan server port 3101, database terpisah dan fixture Web Service.

## Dokumentasi

- [Dasar arsitektur](docs/DASAR-PENGEMBANGAN.md)
- [PRD & status implementasi](docs/PRD.md)
- [Format cetak](docs/FORMAT-CETAK.md)
- [Web Service Dapodik](docs/DAPODIK.md)
- [Panduan operator & pemulihan](docs/PANDUAN-OPERATOR.md)
- [Skill proyek](docs/SKILLS.md)

Skill OpenCode terdapat pada `.opencode/skills/`. Tidak diperlukan untuk menjalankan aplikasi.
