# PRD eRapor PK

Tanggal pembaruan: 2 Januari 2027.  
Nama resmi aplikasi: **eRapor PK** · Versi aplikasi: **1.0.0** (mengikuti `package.json` melalui `src/lib/version.ts`).

## 1. Tujuan dan Batas Produk
**eRapor PK** adalah sistem terpadu pengelolaan hasil belajar dan perencanaan mutu pendidikan kesetaraan (**Paket A, Paket B, dan Paket C**) untuk satu lembaga PKBM per instalasi. Sistem mencakup:
- Administrasi akademik, rombel, warga belajar, penugasan tutor, dan jembatan sinkronisasi Dapodik lokal.
- Perencanaan & pelaksanaan pembelajaran: Tujuan Pembelajaran (TP) terkelompok per **Fase & Tingkat Kelas**, Rencana Pembelajaran (RPP/Modul Ajar PDF & Word + AI), Media Pembelajaran, serta Jurnal & Presensi.
- Penilaian terpisah (Nilai Rapor Akhir, Formatif, Nilai PTS + generator catatan berbasis TP; Administrator bersifat **hanya lihat / view-only** untuk nilai), input **Ekstrakurikuler** otomatis bagi tutor pembina ekskul, Pemberdayaan/Kokurikuler & 7 KAIH, Kelengkapan Wali Kelas (termasuk pas foto terbatas rombel perwalian).
- Analisis Pembelajaran terpadu (gabungan Analisis Mapel, TP, Deteksi Dini, Leger, dan perbandingan PTS vs Akhir Semester) dilengkapi **AI Core Executive Decision Brief**.
- **Status Penilaian** (`?view=reports`): kartu KPI ringkas yang dapat diklik langsung ke halaman input terkait, matriks nilai per mapel berwarna dengan nama singkat, serta tombol **Selesaikan Semua** otomatis non-aktif ketika seluruh rapor selesai diterbitkan.
- **Pusat Cetak Terpadu**: tata letak **2 panel live preview** (`PbdMarginRuler` drag-and-drop margin, tinggi penuh 1 halaman) untuk **Rapor**, **PTS**, **Buku Induk**, **Surat Keterangan Aktif Belajar**, serta preview layar penuh untuk **Leger (+ Excel)**, **Tanda Terima**, dan editor template **Piagam** (tema, upload desain latar PNG/JPG/WebP, tata letak logo, tata letak TTD).
- **Rapor Pendidikan & PBD (Perencanaan Berbasis Data)**: unggah Excel resmi Kemendikdasmen multi-paket (`Paket A/B/C/PAUD`), pagu BOSP terpisah per `(program, year)`, penyusunan otomatis RKT/RKJP + analisa AI, simulasi integrasi **ARKAS** sesuai pagu (guardrail **Permendikdasmen No. 8 Tahun 2025**), roadmap **3 tahun**, cetak dokumen **A4 (spasi 1.5/1.5)** dengan **PDF Playwright** langsung dan ekspor **PowerPoint (.pptx)** native.
- **Verifikasi QR (`/verifikasi`)** dan **Installer Windows lokal** (`installer/`). *(Catatan: rute `/portal` sudah dinonaktifkan dan diarahkan kembali ke `/`.)*

> **Prinsip wajib:** Satu instalasi satu PKBM. Paket aktif mengikuti rombel semester aktif. Data operasional tidak diisi data demo otomatis. Pengujian selalu memakai database terpisah.

## 2. Pengguna dan Kewenangan (RBAC)
| Peran | Ruang Kerja Utama |
| --- | --- |
| **Administrator** | Profil PKBM, akun & peran, penugasan, Data Pembelajaran, Warga & Rombel, Dapodik, Salin Semester, AI per role, Rapor Pendidikan (PBD), Penerbitan, Cetak, Audit, Backup & Restore, Login As. **Input nilai bersifat hanya lihat (view-only).** |
| **Operator** | Administrasi lembaga, Warga & Rombel, Dapodik, unggah/simulasi Rapor Pendidikan (PBD), backup sesuai otorisasi server; tidak mengubah nilai rapor. |
| **Kepala PKBM** | Dashboard monitoring eksekutif (pembelajaran, penilaian, rombel, AI Decision Brief), **Rapor Pendidikan (PBD)** termasuk persetujuan & penguncian RKT/RKJP, supervisi, analisis, penerbitan, revisi, dan cetak. |
| **Tutor** | Dashboard ringkas 3-tab (`Mengajar`, `Perwalian`, `Sebaran Nilai`), TP (per Fase & Tingkat Kelas), Rencana Pembelajaran & Media (`?view=objectives`), Jurnal & Presensi (`?view=teaching`), Input Nilai Rapor & PTS (`?view=grades`, otomatis menambah tab **Ekstrakurikuler** bila ditugaskan sebagai pembina ekskul), Analisis terpadu mapel yang diampu (`?view=analytics`). |
| **Wali Kelas** | Kehadiran S/I/A, Ekstrakurikuler & Prestasi, Pemberdayaan/Kokurikuler & 7 KAIH, Catatan Wali, **Foto Siswa Perwalian** (terbatas rombel perwalian), Mutasi Digital, Keputusan kolektif, **Status Penilaian** (`?view=reports`), penerbitan, dan cetak rombel perwalian. |

UI bukan batas keamanan: seluruh mutasi diverifikasi di server menggunakan autentikasi sesi, otorisasi peran, validasi Zod, dan transaksi SQLite.

## 3. Arsitektur Antarmuka & Tampilan Login Screen
- **Identitas visual:** **eRapor PK** (logo PKBM tanpa bingkai berlebih, Navy `#153B68` + Toska `#72E0CF`), dukungan tema terang/gelap, dan footer tahun otomatis (`© 2026–<tahun> eRapor PK`).
- **Login Screen Desktop (`>= 768px`):** kartu kaca mengambang (*floating glass card*) di atas 4 **wallpaper SVG Pendidikan Kesetaraan** bergantian otomatis setiap 8 detik (*cross-fade* + pemilih tema di sudut kiri bawah), sapaan terpusat **`Selamat datang` / `Silahkan masuk`**, form ringkas (`Username`, `Kata sandi` + `Lupa?`, `PKBM` & `Semester`), tanpa checkbox "Ingat saya" dan tanpa tautan portal siswa.
- **Login Screen Mobile (`< 768px`):** tata letak bersih, fleksibel, fokus pada form masuk, disertai **panel navigasi bawah** (`Masuk` / `Panduan`).
- **Pola navigasi ringkas:** Tab bar terpadu (`.stu-tabbar`, `.adm-tabs`, `.rpt-head`), semua form utama (TP/KKTP/AI, Pagu/RKAS, Tambah Pembina Ekskul) memakai **pop-up modal** agar tabel tetap bersih dan mudah dibaca.
- **Toast notifikasi modern** dengan feedback error bahasa Indonesia yang ramah pengguna.

### Pratinjau Screenshot Halaman
| Login Screen (Desktop) | Login Screen (Mobile) | Halaman Instalasi & Panduan |
| --- | --- | --- |
| ![Login Desktop](screenshots/login-desktop.png) | ![Login Mobile](screenshots/login-mobile.png) | ![Panduan Instalasi](screenshots/panduan-install.png) |

## 3.1 Aplikasi & Prasyarat Sistem yang Dibutuhkan
| Kebutuhan | Spesifikasi / Peran |
| --- | --- |
| **Sistem Operasi** | Windows 10 / 11 (64-bit) untuk installer `.EXE` lokal, atau Linux/macOS via CLI. |
| **Node.js LTS** | Versi **>= 20 LTS** (disarankan 22 LTS). Otomatis diperiksa dan dapat diunduh/diperbarui melalui `eRaporPK-Setup.exe` (`winget` / `nodejs.org`). |
| **npm** | Terbawa otomatis bersama Node.js untuk pemasangan dependensi & build. |
| **Google Chrome / Chromium** | Untuk pratinjau cetak & pembuatan **PDF Playwright** resmi. Dapat diperiksa/diperbarui otomatis dari GUI installer (`winget install Google.Chrome` / `playwright install chromium`). |
| **Database** | **SQLite bawaan Node** (`data/erapor.sqlite`) — tidak memerlukan server PostgreSQL/MySQL tambahan untuk instalasi tunggal. |
| **Browser Klien** | Chrome / Edge / Firefox versi terbaru (mendukung tampilan mobile & desktop). |
| **Opsional** | `winget` (App Installer Windows) untuk unduh/update Node.js & Chrome otomatis; Web Service **Dapodik lokal** (`localhost:5774`) bila sinkronisasi aktif. |

## 4. Inventaris Modul eRapor PK
| Modul | Route / Komponen | Status |
| --- | --- | --- |
| Aktivasi, Login & Sesi | `auth-screen.tsx`, `auth-shell.tsx`, `login-wallpaper.tsx`, `/api/auth` | Tersedia |
| Dashboard Eksekutif & AI Decision Brief | `admin-dashboard.tsx`, `kepala-dashboard.tsx`, `tutor-dashboard.tsx`, `ai-executive-brief-card.tsx` | Tersedia |
| Warga & Rombel (1 Tabel Terpadu) | `?view=students` (`students-view.tsx`) | Tersedia |
| Data Pembelajaran (Mapel, Mapping, Input Nilai, Ekstrakurikuler) | `?view=subjects` (`app-workspace.tsx`, `grading-ekskul-panel.tsx`) | Tersedia |
| TP (Fase & Tingkat, Form Pop-up), RPP & Media | `?view=objectives` (`objectives-module.tsx`, `objectives-panel.tsx`, `teaching-panel.tsx`) | Tersedia |
| Jurnal & Presensi Pertemuan | `?view=teaching` (`teaching-panel.tsx`) | Tersedia |
| Input Nilai (Rapor, PTS & Ekstrakurikuler Pembina) | `?view=grades` (`grades-panel.tsx`, `homeroom-panel.tsx`) | Tersedia |
| Pemberdayaan / Kokurikuler & 7 KAIH (Ringkas) | `?view=cocurricular` (`cocurricular-panel.tsx`) | Tersedia |
| Kelengkapan Wali Kelas & Foto Siswa Perwalian | `?view=homeroom` (`homeroom-panel.tsx`) | Tersedia |
| Analisis & Leger Terpadu (PTS vs Semester) | `?view=analytics` (`tutor-analytics-view.tsx`, `analytics-panel.tsx`, `progress-panel.tsx`) | Tersedia |
| Status Penilaian & Auto-Selesai Revisi | `?view=reports` (`reports-panel.tsx`, `service.ts`) | Tersedia |
| Pusat Cetak 2-Panel Live Preview & Template Piagam | `?view=printReports`, `?view=printMidterm`, `?view=printLeger`, `?view=printReceipt`, `?view=printDocuments`, `/api/certificate-template` | Tersedia |
| Rapor Pendidikan (PBD → RKT/RKJP → ARKAS, 3-Tahun, PDF & PPT) | `?view=pbd` (`rapor-pendidikan-panel.tsx`, `lib/pbd.ts`, `lib/pbd-print.ts`, `/api/pbd`, `/api/pbd/pdf`, `/api/pbd/ppt`) | Tersedia |
| Pengaturan, AI per Role, Backup & Restore | `?view=settings`, `/api/backup`, `/api/health` | Tersedia |
| Dapodik Bridge, Staging & Commit | `?view=dapodik`, `lib/dapodik.ts`, `/api/dapodik/nilai` | Tersedia |
| Verifikasi QR Dokumen | `/verifikasi` | Tersedia |
| Installer Windows Lokal | `installer/install-windows.ps1`, `start-eraporpk.bat`, `stop-eraporpk.bat`, `README-WINDOWS.md` | Tersedia |

## 5. Rincian Modul Rapor Pendidikan (PBD)
1. **Ingestion & Parser Resmi 2026 (`lib/pbd.ts`)**: membaca 6 tab resmi (`1. PANDUAN PBD`, `2. LAPORAN RAPOR`, `2.1 REKOM. KESELURUHAN`, `2.2 REKOM. PRIORITAS`, `3. LEMBAR KERJA RKJP`, `4. LEMBAR KERJA ARKAS`).
2. **Multi-Paket & Multi-Tahun**: penyimpanan terpisah untuk `Paket A`, `Paket B`, `Paket C`, `PAUD` serta riwayat `yearlyHistory` dan pagu BOSP terpisah (`paguByScope`) per `(program, year)`.
3. **Klasifikasi Spektrum & Penanganan N/A**: `Biru` (Sangat Baik), `Hijau` (Baik), `Kuning` (Sedang/Cukup), `Merah` (Kurang), dan `Tidak Tersedia` (`null` ≠ `0`, menampilkan referensi tahun sebelumnya bila ada).
4. **Auto-Draft RKT/RKJP & Analisa AI**: menyusun draf kegiatan otomatis, dapat diedit manual lengkap, diperkuat via Gemini/OpenAI atau Analitik Lokal.
5. **Simulasi Integrasi ARKAS**: pop-up form Pagu & Tambah Belanja dengan katalog ARKAS terkelompok (`<optgroup>`), `Auto-Susun Sesuai Pagu`, Tahap 1 & Tahap 2, guardrail **Permendikdasmen No. 8 Tahun 2025**, ekspor XLSX.
6. **Dokumen PBD A4, PDF & PPT**: pratinjau langsung A4 spasi `1.5 / 1.5` dengan cover dapat dipilih, footer halaman tetap di bawah, `PbdMarginRuler` drag-and-drop, unduhan **PDF Playwright** langsung tanpa popup, dan ekspor **PowerPoint (.pptx)** 6 slide native.

## 6. Aturan Domain Wajib
- Nilai kosong (`null`) berbeda dari `0`; formatif dan PTS tidak otomatis dihitung ke nilai rapor akhir.
- Identitas sumber, semester, dan relasi nilai tidak berubah diam-diam.
- Optimistic concurrency (`version`) pada mutasi data; nilai terkunci saat pengajuan/terbit; penutupan periode otomatis menyelesaikan revisi terbuka; revisi mempertahankan snapshot lama.
- Semua output HTML di-escape; logo, pas foto, dan desain latar piagam hanya raster data URI tervalidasi.
- Header keamanan iframe ketat: `DENY` / `frame-ancestors 'none'` global; `SAMEORIGIN` / `frame-ancestors 'self'` khusus `/cetak` dan `/api/teaching/:path*`.
- Keputusan akhir semester ditetapkan manusia berwenang melalui validasi server.

## 7. Pengujian & Status Verifikasi (2 Jan 2027)
- `npm.cmd run typecheck` (`tsc --noEmit`): **Lulus (0 error)**.
- `npm.cmd test` (`tsx --test tests/domain.test.ts`): **44 / 44 lulus (0 gagal)**.

## 8. Roadmap Integrasi & Penyempurnaan Selanjutnya
1. **Pengujian Domain Khusus PBD**: unit test otomatis untuk `parseRaporPendidikanExcel`, `autoBudgetRkas`, dan `buildYearComparison`.
2. **Katalog Standar Harga Satuan (SSH/SIPLah)**: referensi harga perkiraan pada form Simulasi ARKAS.
3. **Audit Arsip & UAT Lapangan Dapodik (`RPT-01`, `DAP-01`)**: pembekuan nama wali historis pada arsip cetak lama dan UAT pengiriman nilai Dapodik pada instalasi nyata.
4. **Runtime PostgreSQL Langsung & Benchmark Beban (`PERF-01`)**: dukungan server database PostgreSQL langsung untuk PKBM berskala besar (>2.000 warga belajar).
5. **Pengujian E2E Multi-Role Tambahan (`QA-02`)**: perluasan Playwright untuk alur cetak 2-panel, template piagam, dan installer Windows.

## 9. Dokumen Terkait
`DASAR-PENGEMBANGAN.md`, `FORMAT-CETAK.md`, `DAPODIK.md`, `PANDUAN-OPERATOR.md`, `IDENTITAS-VISUAL.md`, `AGENTS.md`, `../installer/README-WINDOWS.md`.
