# Changelog — eRapor PK

Semua perubahan penting pada **eRapor PK** dicatat pada dokumen ini.

## [1.1.7] — 2027-01-02

Penambahan **Uninstaller Windows Apps** & peningkatan UI setup modern HD:

### Ditambahkan & Diperbarui
- **Uninstaller resmi di Windows Apps & Start Menu:** menambahkan `installer/uninstall-eraporpk.ps1` & `uninstall-eraporpk.cmd`, membuat shortcut Start Menu (`eRapor PK`, `Hentikan eRapor PK`, `Uninstall eRapor PK`), serta mendaftarkan aplikasi di `HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\eRaporPK` agar tampil di **Windows Settings → Apps → Installed apps** (tanpa butuh admin UAC).
- **Opsi simpan data aman saat uninstall:** secara default folder `data\` dan `.env.local` tetap dipertahankan kecuali pengguna mencentang opsi hapus data.
- **UI setup lebih modern & HD:** mengaktifkan DPI-Awareness (`SetProcessDPIAware`), merender logo pada resolusi tinggi (`128px` + `Zoom`), menambahkan aksen atas gradien biru–toska, tipografi halus (`antialiased`), serta kartu info Uninstaller pada tahap Selesai.

## [1.1.6] — 2027-01-02

Perbaikan kritis installer setelah ekstraksi & pembaruan versi aplikasi ke **`1.1.6`**:

### Diperbaiki
- **Setup GUI tidak muncul setelah ekstraksi IExpress:** menghapus pemanggilan asinkron `start ""` pada `installer/bootstrap.cmd` dan mengganti quoting ganda pada `-BundleZip` agar PowerShell dijalankan secara sinkron. Dengan demikian IExpress tidak menghapus folder sementara (`IXP*.TMP`) sebelum jendela Setup GUI terbuka.
- **Sinkronisasi versi aplikasi & installer:** memperbarui versi ke **`v1.1.6`** pada aplikasi (`package.json` / `APP_VERSION`), installer self-extracting EXE, Inno Setup, dan Tauri v2.

## [1.1.5] — 2027-01-02

Penyatuan **1 Build Lengkap & Setup** (**eRapor PK v1.1.5**):

### Diperbarui & Disatukan
- **1 build lengkap siap pasang:** menyatukan hasil build produksi (`.next/` tanpa cache), kode aplikasi, runtime **Node.js built-in (`runtime/node/`)**, launcher latar belakang tanpa pop-up, logo baru, dan wizard setup 5 langkah ke dalam satu paket **`eRaporPK-Setup-v1.1.5.exe`** & **`eRaporPK-Full-v1.1.5.zip`**.
- **Instalasi lebih cepat:** jika `.next/BUILD_ID` sudah tersedia dari paket lengkap, installer langsung melewati proses `next build` ulang yang memakan waktu (tetap dapat dipaksa build ulang dengan `-ForceRebuild`).
- **Pembersihan artefak setup lama:** menghapus file installer versi lama (`1.1.2`/`1.1.4`) dari `installer/dist/` agar hanya tersisa 1 versi setup terbaru.

## [1.1.4] — 2027-01-02

Pembaruan besar installer Windows **v1.1.4** dengan wizard profesional selaras desain halaman login, runtime Node.js bawaan, dan shortcut/panduan Desktop otomatis pasca-instalasi:

### Ditambahkan & Diperbarui
- **Runtime Node.js built-in (`runtime/node/`):** installer lengkap kini menyertakan `node.exe` dan `npm` bawaan agar **eRapor PK** dapat langsung dipasang dan dijalankan tanpa instalasi Node.js terpisah.
- **Wizard setup profesional selaras halaman login:** desain ulang penuh (`installer-tauri/src/index.html` & `installer/setup-gui.ps1`) mengikuti palet glassmorphism biru-navy halaman login (`#f5f8fe → #eaf1fb`, `#05194d`, `#005bbf → #1a73e8`, `#72E0CF`) dalam 5 langkah bersih:
  1. Selamat Datang & **Syarat dan Ketentuan** (wajib dibaca & disetujui)
  2. **Petunjuk Penggunaan Lengkap** & Lokasi Instalasi
  3. Pemeriksaan Sistem (Node.js built-in/sistem, Browser PDF Chromium/Chrome/Edge/Brave, Berkas Proyek, Keamanan Database)
  4. Proses Instalasi & Build (tersembunyi penuh di dalam jendela setup)
  5. Selesai & Ringkasan Akses
- **Shortcut Desktop `eRapor PK` & `README-eRaporPK.txt` otomatis:** dibuat otomatis **setelah** instalasi selesai dan server aktif berjalan di latar belakang tanpa pop-up.

## [1.1.2] — 2027-01-02

Pembaruan besar sistem setup & installer Windows, mode latar belakang tanpa pop-up, logo baru, dan tautan developer:

### Diperbarui & Diperbaiki
- **Berjalan di latar belakang tanpa pop-up:** menambahkan launcher senyap `installer/start-eraporpk.vbs`, memperbarui `installer/start-eraporpk.bat` (tanpa flag duplikat & tanpa `pause`), serta memakai `CREATE_NO_WINDOW` pada seluruh proses anak installer Tauri v2.
- **Deteksi otomatis browser PDF (Chromium / Chrome / Edge / Brave):** menambahkan `src/lib/browser.ts` untuk rute PDF (`pdf`, `pbd/pdf`, `teaching-doc`) dan memperbarui installer agar **melewati** auto-update/unduh Chromium jika salah satu browser sudah terpasang.
- **Seluruh proses di dalam box setup:** `bootstrap.cmd`, `setup-gui.ps1`, dan Tauri v2 menjalankan ekstraksi, instalasi prasyarat, `npm ci`, dan `next build` secara tersembunyi dengan progres & log terintegrasi di dalam jendela setup.
- **UI, tata letak & logo baru:** memperbarui logo (`icon.svg`, `brand-mark.tsx`, `icon.png`, `icon.ico` multi-resolusi) serta desain installer Tauri v2 & PowerShell.
- **Tanpa ceklis shortcut Desktop & perbaikan setup berulang:** menghapus ceklis shortcut Desktop di installer dan tidak menyalin ulang skrip build (`build-exe.ps1`, `build-full-bundle.ps1`, `bootstrap.cmd`, `setup-gui.ps1`) ke folder instalasi akhir.
- **Tautan developer:** menampilkan tautan `https://github.com/rqu-dev/eraporpkbm` pada footer aplikasi, halaman panduan, serta installer.

## [1.1.1] — 2027-01-02

Pembaruan sistem installer Windows (Tauri v2 & PowerShell), stabilisasi dependensi, dan *patch* keamanan:

### Diperbarui & Diperbaiki
- **Tanpa shortcut Desktop untuk Setup:** menambahkan NSIS hook (`installer-tauri/src-tauri/windows/hooks.nsh`) dan pembersihan shortcut lama agar **`eRapor PK Setup.lnk`** tidak dibuat di Desktop; menghapus `{commondesktop}\eRapor PK` dari `installer/eRaporPK.iss`.
- **Shortcut Desktop `eRapor PK` pasca-instalasi:** dibuat otomatis **hanya setelah** ekstraksi, instalasi dependensi, build produksi, dan cek stabilisasi (`.next/BUILD_ID`) selesai.
- **Auto-update prasyarat sistem:** installer Tauri v2 otomatis memasang/memperbarui **Node.js LTS (>= 20)** dan **Google Chrome** via `winget`, menyegarkan `PATH`, mendeteksi Chromium Playwright, serta menambahkan tombol **Update Prasyarat** dan item checklist **Shortcut Desktop eRapor PK**.
- **Patch keamanan dependensi:** menjalankan `npm audit fix` untuk menutup 2 kerentanan *moderate* pada `minimatch` dan `@isaacs/nonrecursive-glob-match` (**`0 vulnerabilities`**).

## [1.1.0] — 2027-01-02

Rilis gabungan terpadu (**eRapor PK v1.1.0**) yang menyatukan seluruh pembaruan dari `v1.0.0`–`v1.0.2` dan memperbaiki masalah `package.json tidak ditemukan` pada installer Tauri v2:

### Perbaikan Utama
- **Bundle aplikasi lengkap langsung di dalam Installer Tauri v2:** `resources/app-bundle.zip` kini disematkan langsung di dalam `eRapor PK Setup_1.1.0_x64-setup.exe` dan `.msi`.
- **Deteksi & ekstraksi otomatis:** pada komputer baru di mana `C:\eraporpkbm` belum ada, checklist **Berkas Proyek & Build** otomatis menampilkan status **Siap diekstrak otomatis**, dan saat tombol **Pasang / Perbarui eRapor PK** diklik, seluruh berkas aplikasi diekstrak otomatis tanpa menimpa folder `data/` maupun `.env.local`.
- **Rilis tunggal terpadu:** seluruh aset installer sebelumnya (`v1.0.0`, `v1.0.1`, `v1.0.2`) disatukan dalam satu rilis bersih **`v1.1.0`**.

## [1.0.2] — 2027-01-02

### Diperbarui
- Migrasi penuh logika installer ke **Rust / Tauri v2** (`installer-tauri/src-tauri/src/main.rs`) tanpa bergantung pada `bootstrap.cmd` / `setup-gui.ps1`.
- Penambahan build otomatis **Rust / Tauri v2 (`nsis/*.exe` & `msi/*.msi`)** pada workflow GitHub Actions `.github/workflows/release.yml`.
- Perbaikan ekstraksi `bootstrap.cmd` (bebas bug *delayed expansion*) untuk paket self-extracting cadangan.

## [1.0.1] — 2027-01-02

### Diperbaiki & Ditingkatkan
- **Installer Windows Penuh (`eRaporPK-Setup-v1.0.1.exe` & `eRaporPK-Full-v1.0.1.zip`):** kini menyertakan **seluruh berkas aplikasi eRapor PK** (`src/`, `public/`, `docs/`, `db/`, `scripts/`, `package.json`, `package-lock.json`, konfigurasi, dan installer) sehingga dapat dipasang langsung pada komputer Windows baru tanpa perlu clone GitHub manual.
- **Perbaikan pemanggilan PowerShell:** menggunakan path penuh `%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe` di `bootstrap.cmd` dan `setup-gui.ps1` agar tidak gagal dengan error `'powershell.exe' is not recognized`.
- **Keamanan data terjamin:** ekstraksi dan pembaruan tidak pernah menimpa folder `data/` (database SQLite) maupun `.env.local`.

## [1.0.0] — 2027-01-02

### Ditambahkan
- **Installer Windows GUI `.EXE` 1-file gabungan** (`installer/dist/eRaporPK-Setup-v1.0.0.exe`):
  - Identitas visual Navy (`#153B68`) & Toska (`#72E0CF`) dengan versi & tanggal build otomatis (`build-info.json`).
  - Checklist kelengkapan sistem jelas untuk **Node.js LTS (>= 20)**, **Google Chrome / Chromium PDF**, berkas proyek (`package.json`), dan keamanan database lama (`data/` & `.env.local`).
  - Tombol **Unduh / Perbarui otomatis** untuk Node.js LTS & Google Chrome melalui `winget` / sumber resmi.
- **Skrip Release & Update**: `installer/update-windows.ps1`, `installer/release.ps1`, dan GitHub Actions `.github/workflows/release.yml`.
- **Pusat Cetak 2-Panel Live Preview**:
  - Live preview langsung setinggi 1 halaman penuh (`1260px`) dengan penggaris margin drag-and-drop (`PbdMarginRuler`) untuk **Rapor**, **PTS**, **Buku Induk**, dan **Surat Keterangan Aktif**.
  - Preview layar penuh tanpa panel samping untuk **Leger (+ Excel)** dan **Tanda Terima**.
  - Editor template **Piagam Penghargaan / Prestasi** 1 baris dengan 4 tema warna, upload desain latar (`PNG`/`JPG`/`WebP`), tata letak logo, dan tata letak TTD (`/api/certificate-template`).
- **Rapor Pendidikan (PBD → RKT / RKJP → ARKAS)**:
  - Pagu BOSP terpisah per `(program, year)`, roadmap **3 tahun**, cetak dokumen **A4 (spasi 1.5 / 1.5)** dengan **PDF Playwright** langsung dan ekspor **PowerPoint (`.pptx`)** native.
- **AI Core Executive Decision Brief** terintegrasi di Dashboard & Analisis.
- **Input Ekstrakurikuler** otomatis muncul di `/?view=grades` untuk tutor yang ditugaskan sebagai pembina ekskul.
- **Pemisahan Tujuan Pembelajaran (TP)** per **Fase & Tingkat Kelas** (`level?: string`) dengan form pop-up modal (Pengaturan KKTP, Generate TP AI, Tambah TP).
- **Preview Screenshot Live** di `docs/screenshots/` (`login-desktop.png`, `login-mobile.png`, `panduan-install.png`).

### Diperbaiki & Disederhanakan
- Login screen desktop dengan 4 wallpaper SVG Pendidikan Kesetaraan bergantian otomatis & mobile navigasi bawah sederhana.
- Header keamanan `X-Frame-Options: SAMEORIGIN` / `frame-ancestors 'self'` khusus rute pratinjau `/cetak` dan `/api/teaching/:path*`.
- Status Penilaian (`/?view=reports`): kartu KPI ringkas dapat diklik ke halaman input terkait, matriks **Nilai Mapel** berwarna dengan nama singkat, tombol **Selesaikan Semua** otomatis non-aktif ketika selesai, dan auto-selesai revisi saat periode ditutup.
- Analisis & Leger (`/?view=analytics`): digabung menjadi 1 dashboard utuh dengan perbandingan **PTS vs Akhir Semester (Δ Tren)** dan menghapus tabel ganda pada tampilan Tutor.
- Kokurikuler (`/?view=cocurricular`): header ringkas 1 baris dengan badge status inline.
- Rute `/portal` dinonaktifkan dan diarahkan kembali ke `/`.
- Dokumentasi `PRD.md`, `DASAR-PENGEMBANGAN.md`, `README.md`, dan `/panduan` diperbarui lengkap.
