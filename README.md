# eRapor PK — Pendidikan Kesetaraan

Aplikasi **Next.js 16** terpadu untuk **satu lembaga PKBM**, mendukung **Paket A, B, dan C** berdasarkan rombel aktif, pendekatan Pembelajaran Mendalam, Rapor Pendidikan (PBD → RKT/RKJP → ARKAS), Pusat Cetak 2-Panel Live Preview, serta Installer Windows `.EXE`.

## Pratinjau Tampilan

| Login Screen (Desktop) | Login Screen (Mobile) | Instalasi & Panduan |
| --- | --- | --- |
| ![Login Desktop](docs/screenshots/login-desktop.png) | ![Login Mobile](docs/screenshots/login-mobile.png) | ![Panduan Instalasi](docs/screenshots/panduan-install.png) |

## Aplikasi & Prasyarat yang Dibutuhkan

- **Sistem Operasi:** Windows 10/11 (64-bit) untuk installer `.EXE`, atau Linux/macOS via CLI.
- **Node.js LTS (>= 20)** & **npm** — dapat diperiksa/diunduh otomatis melalui `eRaporPK-Setup.exe`.
- **Google Chrome / Chromium** — untuk cetak **PDF Playwright** resmi (`npx.cmd playwright install chromium` atau otomatis via installer).
- **Database:** SQLite bawaan Node (`data/erapor.sqlite`) — tidak perlu server database tambahan.
- **Opsional:** `winget` (Windows App Installer) untuk pembaruan otomatis Node.js & Chrome; Web Service Dapodik lokal (`localhost:5774`).

## Instalasi Cepat (Windows `.EXE`)

1. Jalankan **`installer\dist\eRaporPK-Setup-v1.0.0.exe`** (atau **`installer\dist\eRaporPK-Setup.exe`**).
2. GUI installer otomatis memeriksa **Node.js LTS**, **Google Chrome / Chromium**, folder proyek, dan keamanan database lama (`data/` & `.env.local` tidak ditimpa).
3. Klik **Pasang / Perbarui eRapor PK**, lalu klik **Buka Aplikasi** (atau shortcut Desktop **`eRapor PK`**).

## Jalankan via Terminal

```powershell
npm.cmd install
npx.cmd playwright install chromium
npm.cmd run dev
```

Buka **http://localhost:5000** (panduan lengkap tersedia di **http://localhost:5000/panduan**).

Produksi:

```powershell
npm.cmd run build
npm.cmd start
```

Build ulang installer `.EXE` Windows:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\installer\build-exe.ps1
```

## Fitur Utama

- **Login Screen Modern:** Kartu kaca mengambang di desktop dengan 4 wallpaper SVG Pendidikan Kesetaraan bergantian otomatis, sapaan terpusat (`Selamat datang / Silahkan masuk`), dan tampilan mobile sederhana dengan navigasi bawah.
- **RBAC & Keamanan:** Admin, Operator, Kepala PKBM, Tutor, dan Wali Kelas; Administrator bersifat *view-only* pada input nilai; hash scrypt; validasi Zod; `X-Frame-Options: SAMEORIGIN` khusus rute `/cetak`.
- **Akademik & Pembelajaran:** Warga & Rombel (1 tabel terpadu), Mapel & Ekstrakurikuler (otomatis terhubung dengan input wali kelas & tab khusus bagi tutor pembina ekskul), TP terkelompok per **Fase & Tingkat Kelas** (form pop-up), RPP/Modul Ajar (PDF/Word + AI), Media, Jurnal & Presensi.
- **Status Penilaian & Auto-Selesai Revisi:** Kartu KPI ringkas yang dapat diklik, matriks **Nilai Mapel** berwarna dengan nama singkat, tombol **Selesaikan Semua** otomatis non-aktif ketika selesai, serta penyelesaian revisi otomatis saat periode ditutup.
- **Analisis & Leger Terpadu:** Penggabungan Analisis Mapel, TP, Deteksi Dini, perbandingan **PTS vs Semester (Δ Tren)**, rekomendasi otomatis, dan **AI Core Executive Decision Brief**.
- **Pusat Cetak 2-Panel Live Preview:** Pratinjau langsung setinggi 1 halaman penuh dengan penggaris margin drag-and-drop (`PbdMarginRuler`) untuk **Rapor**, **PTS**, **Buku Induk**, **Surat Aktif**, pratinjau penuh **Leger (+ Excel)** & **Tanda Terima**, serta editor template **Piagam** (tema, logo, TTD, upload desain latar).
- **Rapor Pendidikan (PBD → RKT/RKJP → ARKAS):** Multi-paket & multi-tahun, pagu BOSP terpisah per `(program, year)`, roadmap 3 tahun, guardrail Permendikdasmen No. 8/2025, cetak dokumen **A4 (1.5/1.5)** PDF Playwright & ekspor **PowerPoint (.pptx)** native.
- **Dapodik & Utilitas:** Staging & commit Web Service Dapodik, verifikasi QR (`/verifikasi`), backup/restore database, dan arsip ZIP PDF massal. *(Rute `/portal` telah dinonaktifkan dan diarahkan ke `/`.)*

## Pemeriksaan

```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

## Dokumentasi

- [PRD & Status Implementasi](docs/PRD.md)
- [Dasar Pengembangan & Arsitektur](docs/DASAR-PENGEMBANGAN.md)
- [Format Cetak](docs/FORMAT-CETAK.md)
- [Web Service Dapodik](docs/DAPODIK.md)
- [Panduan Operator](docs/PANDUAN-OPERATOR.md)
- [Installer Windows](installer/README-WINDOWS.md)
