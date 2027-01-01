# e-Rapor Pendidikan Kesetaraan (Next.js) — Terintegrasi Dapodik

Aplikasi **Next.js 16** terpadu (**eRapor PK `v1.1.7`**) untuk **satu lembaga PKBM**, mendukung **Paket A, B, dan C** berdasarkan rombel semester aktif, pendekatan Pembelajaran Mendalam, **integrasi Web Service Dapodik lokal**, Rapor Pendidikan (PBD → RKT/RKJP → ARKAS), Pusat Cetak 2-Panel Live Preview, Backup standar PostgreSQL (`.sql`), serta Installer Windows lengkap.

> **Catatan:** e-Rapor Pendidikan Kesetaraan ini **bukan** aplikasi e-Rapor resmi pemerintah. Sinkronisasi dan pengiriman nilai ke Dapodik menggunakan **Web Service Dapodik lokal** (`localhost:5774`) dan konfirmasi sinkronisasi pusat dicatat terpisah oleh operator.

## Pratinjau Tampilan

| Halaman Login (Desktop) | Halaman Login (Mobile) | Panduan & Instalasi |
| --- | --- | --- |
| ![Login Desktop](docs/screenshots/login-desktop.png) | ![Login Mobile](docs/screenshots/login-mobile.png) | ![Panduan Instalasi](docs/screenshots/panduan-install.png) |

## Prasyarat & Lingkungan

- **Sistem Operasi:** Windows 10/11 (64-bit) untuk installer lengkap, atau Linux/macOS via CLI.
- **Node.js Runtime:** sudah **built-in** di dalam paket installer Windows lengkap (atau Node.js LTS `>= 22.13` bila menjalankan dari source).
- **Browser PDF:** otomatis mendeteksi **Chromium**, **Google Chrome**, **Microsoft Edge**, atau **Brave** yang sudah terpasang (tanpa auto-update/unduh ulang).
- **Database:** SQLite lokal (`data/erapor.sqlite`) dengan **backup & restore standar PostgreSQL (`.sql` / `pg_dump`)** ber-checksum SHA-256.
- **Integrasi Dapodik:** Web Service Dapodik lokal (`http://localhost:5774/WebService`) dengan token Bearer resmi dari menu Web Service aplikasi Dapodik.

## Fitur Utama

- **Halaman Login & Navigasi Modern:** Kartu glassmorphism responsif dengan wallpaper SVG Pendidikan Kesetaraan bergantian otomatis, dukungan mode gelap/terang, logo baru `eRapor PK`, dan tampilan mobile rapi dengan navigasi bawah.
- **Dashboard Admin & RBAC:** Peran Admin, Operator, Kepala PKBM, Tutor, dan Wali Kelas; Administrator *view-only* pada input nilai; hash `scrypt`; validasi Zod; proteksi CSRF `isSameOrigin` di seluruh endpoint mutasi; header keamanan (`CSP`, `COOP`, `CORP`, `X-Frame-Options`).
- **Halaman Tutor & Penilaian:** Warga & Rombel terpadu, Mapel & Ekstrakurikuler, TP per Fase/Tingkat, RPP/Modul Ajar (PDF/Word + AI), Media, Jurnal, Presensi, Penilaian Tengah Semester (PTS), serta status penilaian & matriks warna (`nilai kosong ≠ nol`).
- **Pusat Cetak 2-Panel Live Preview:** Pratinjau langsung setinggi 1 halaman penuh dengan penggaris margin drag-and-drop (`PbdMarginRuler`) untuk **Rapor**, **PTS**, **Buku Induk**, **Surat Aktif**, **Leger (+ Excel)**, **Tanda Terima**, dan **Piagam**. Footer cetak menampilkan border tipis halus (`0.5px solid #cbd5e1`), `eRaporPK v1.1.7` di kiri, dan **`Halaman ke-<n>`** di kanan.
- **Integrasi Web Service Dapodik:** Staging & commit sinkronisasi GTK, Warga Belajar, Rombel, Pembelajaran, dan Ekstrakurikuler; **Kirim Nilai ke Dapodik** dengan alur 2 tahap (Pratinjau → Konfirmasi SHA-256), cakupan per paket (`A`/`B`/`C`), *receipt* idempoten untuk retry aman, dan pencatatan status sinkron pusat terpisah.
- **Backup Standar PostgreSQL (1 File `.sql`):** Modul Backup disederhanakan menjadi **1 berkas `.sql`** berformat standar `pg_dump` (`backup-eraporpk-<NPSN>-<TANGGAL>.sql`) lengkap dengan header `SET ...`, transaksi `BEGIN ... COMMIT`, dan verifikasi checksum SHA-256.
- **Performa & Kestabilan:** Optimasi payload `/api/app` (`-15 MB` per muat halaman) tanpa mengubah snapshot rapor asli di SQLite.
- **Rapor Pendidikan (PBD → RKT/RKJP → ARKAS):** Multi-paket & multi-tahun, guardrail Permendikdasmen No. 8/2025, cetak PDF A4, dan ekspor `.pptx` native.

## Menjalankan dari Source (Terminal)

```powershell
npm.cmd install
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd start
```

Akses aplikasi di **http://localhost:5000** (panduan lengkap: **http://localhost:5000/panduan**).

## Installer Windows (`v1.1.7`)

Installer desktop Tauri v2 (`installer-tauri/`) menyediakan:
- Wizard 5 langkah selaras desain halaman login (**Syarat & Ketentuan → Petunjuk & Lokasi → Pemeriksaan Sistem → Instalasi dalam box → Selesai**).
- Runtime **Node.js built-in** & pengemasan 1 build lengkap (kode + `.next` produksi tanpa cache/dev).
- Server berjalan otomatis **di latar belakang tanpa pop-up**, shortcut Desktop **`eRapor PK`**, **`README-eRaporPK.txt`**, shortcut Start Menu, serta **Uninstaller resmi di Windows Apps** (data sekolah tetap aman secara default).

## Pengembang

- **Repository & Developer:** https://github.com/rqu-dev/eraporpkbm

## Dokumentasi

- [PRD & Status Implementasi](docs/PRD.md)
- [Dasar Pengembangan & Arsitektur](docs/DASAR-PENGEMBANGAN.md)
- [Format Cetak](docs/FORMAT-CETAK.md)
- [Web Service Dapodik](docs/DAPODIK.md)
- [Panduan Operator](docs/PANDUAN-OPERATOR.md)
