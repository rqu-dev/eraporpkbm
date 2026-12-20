# PRD 2.0 - eRaporPK

Tanggal pembaruan: 21 Desember 2026. Versi dokumen **2.0** berbeda dari versi aplikasi: nomor versi aplikasi mengikuti `package.json` melalui `src/lib/version.ts`.

## 1. Tujuan dan batas produk
Mengelola hasil belajar pendidikan kesetaraan dari data akademik, Tujuan Pembelajaran (TP), penilaian formatif/sumatif/PTS, kelengkapan wali kelas, kokurikuler & 7 KAIH, analisis pembelajaran, penerbitan, hingga pencetakan rapor, piagam, dan dokumen pendukung PKBM.
Satu instalasi melayani satu PKBM. Paket aktif mengikuti rombel semester aktif; pengenalan Paket A/B/C pada halaman masuk bukan bukti bahwa semua paket tersedia di lembaga.
Data operasional tidak diisi data contoh otomatis. Pengujian menggunakan database terpisah dan tidak menghapus data operasional pengguna.

## 2. Pengguna dan kewenangan
| Pengguna | Ruang kerja |
| --- | --- |
| Administrator | Profil PKBM, akun & peran, penugasan, data akademik, referensi, Dapodik, salin struktur semester, penerbitan, cetak, audit, backup/restore & ekspor PostgreSQL/model; Login As untuk pemeriksaan akun lain. |
| Operator | Administrasi lembaga, data akademik, Dapodik, dan backup sesuai pemeriksaan server; tidak mengubah nilai rapor. |
| Tutor | TP dan nilai (rapor akhir & PTS) pada penugasan rombel-mapel yang dimiliki. Tutor merangkap wali memperoleh akses perwalian hanya pada rombel perwaliannya. Pembina ekstrakurikuler yang ditugaskan dapat menginput kegiatan ekstrakurikuler sesuai penugasan. |
| Wali kelas | Kehadiran, ekskul/prestasi, pemberdayaan, kokurikuler/8 DPL, 7 KAIH, mutasi digital, catatan, keputusan kolektif, penerbitan, dan cetak rombel perwalian. |
| Kepala PKBM | Pemantauan analitik, penerbitan, revisi, dan cetak sesuai otorisasi server. |
| Warga belajar / orang tua | Portal berkode akses sementara (`/portal` & `/siswa`) untuk melihat hasil belajar sesuai visibilitas pelengkap rapor yang diizinkan. |

Menu dan UI bukan batas keamanan. Setiap mutasi diperiksa di server dengan validasi dan transaksi. Peran tambahan dan pergantian peran tidak boleh memperluas penugasan tanpa otorisasi.

## 3. Alur masuk, notifikasi, dan identitas visual
1. Instalasi tanpa akun menampilkan **Aktivasi Aplikasi** (nama PKBM, administrator, email, dan kata sandi). Aktivasi bukan sistem lisensi berbayar.
2. Halaman masuk menggunakan desain ulang **Login v2** (Navy `#153B68` + Toska `#72E0CF`), mobile-first ke desktop, dukungan tema terang/gelap, serta akses cepat Portal & Panduan. Urutan isian: **Username → Password → PKBM → Semester → Masuk**.
3. Setelah aktivasi atau login dengan kata sandi awal, dialog wajib meminta kata sandi pribadi dan konfirmasinya sebelum membuka ruang kerja.
4. Setelah autentikasi berhasil maupun saat operasi selesai, sistem menampilkan **notifikasi toast mengambang modern** (`.toast-modern`) dengan bilah progres dan dukungan tema terang/gelap.
5. Navigasi sidebar dikelompokkan mengikuti alur e-Rapor SMA/SMK dan relasi penugasan akun tutor, dengan sistem tata letak CoreUI **mobile-first → desktop-expanded** (toolbar compact, tabel 1 baris `.users-compact-table`, dan kartu responsif di mobile).
6. Identitas merek menggunakan **eRaporPK** (`PK` / Buku Setara, `/icon.svg`, `/manifest.webmanifest`). Identitas produk ini bukan lambang resmi pemerintah. Pedoman: `docs/IDENTITAS-VISUAL.md`.

## 4. Inventaris implementasi
“Tersedia” berarti diimplementasikan pada kode dan tercakup pada pengujian otomatis yang relevan, bukan klaim UAT lapangan selesai pada semua instalasi.

| Modul | Status dan bukti utama |
| --- | --- |
| Aktivasi, login v2, sesi | Tersedia; `auth-screen.tsx`, `api/auth`, `lib/auth.ts`. Validasi origin/Cloudflare Tunnel, hash sandi, sesi server, dan ganti sandi wajib. |
| Profil, pengaturan & salin semester | Tersedia; `settings-panel.tsx`, `service.ts` (`copy-semester` atomik & idempoten menyalin rombel, mapel, mapping, dan penugasan tanpa mengubah arsip lama), pengaturan tanggal rapor per semester (khusus Admin), serta buka/tutup periode input nilai di server. |
| Akun, peran & Login As | Tersedia; `users-panel.tsx` (tabel compact 1 baris, pengelompokan peran jelas), generate/reset akun, impor GTK, akses portal massal, audit, dan Login As. |
| Data Referensi | Tersedia; `reference-panel.tsx` (referensi hasil sinkronisasi Dapodik ala e-Rapor SMA/SMK + tab panduan & katalog acuan CP/kurikulum berversi). |
| Mata Pelajaran & Mapping | Tersedia; `app-workspace.tsx` (`/?view=subjects` ala e-Rapor SMA/SMK: kelompok, urutan, SKK, nama singkat rapor, relasi tutor). |
| Tujuan Pembelajaran (TP) | Tersedia; `objectives-panel.tsx` (dikelompokkan per fase/mapel, pengalaman Pembelajaran Mendalam, batch TP, dan generator AI sesuai kebijakan akses). |
| Input Nilai & Nilai PTS | Tersedia; `grades-panel.tsx`, `service.ts` (`batch-midterm-grades`). Nilai rapor akhir, checklist TP, deskripsi otomatis, Excel, dan tab **4. Nilai PTS** yang terpisah dari nilai rapor akhir (kosong ≠ nol, menghormati kunci jadwal & otorisasi). |
| Pemberdayaan, Kokurikuler & 7 KAIH | Tersedia; `cocurricular-panel.tsx` (UI ringkas 1 toolbar dengan 3 tab: **1. Pemberdayaan**, **2. Kokurikuler & 8 DPL**, **3. 7 KAIH** K1–K7, legenda lipat, tabel compact 1 baris). |
| Kelengkapan Wali, Keputusan & Mutasi | Tersedia; `homeroom-panel.tsx`, `service.ts`. Kehadiran S/I/A, ekskul terstruktur & pembina, prestasi, catatan, **keputusan kolektif dengan validasi server semester/paket/tingkat (`DEC-01`)**, serta **Mutasi Digital Warga Belajar** (pindah masuk/keluar yang tercetak pada Pelengkap Rapor halaman 4–5 dan Buku Induk). |
| Analisis Pembelajaran & Leger | Tersedia; `analytics-panel.tsx`, `progress-panel.tsx`, `charts.tsx`. 6 KPI ringkas, histogram 6 rentang + statistik (rerata, median, simpangan baku, Q1–Q3, PTS vs Nilai Akhir), perbandingan rombel/mapel interaktif, radar 8 DPL, proporsi Pembelajaran Mendalam/kehadiran/rapor, 4 tab tabel dengan sorting & ekspor CSV, Analisis AI, serta grafik tren area lintas semester & profil mapel siswa. |
| Pusat Cetak Pro & Dokumen Pendukung | Tersedia; `print-center-panel.tsx`, `printing.ts`, `api/pdf`, `cetak/page.tsx`. Cetak **Rapor Akhir**, **Rapor PTS**, **Pelengkap Rapor 5 halaman**, **Leger**, **Tanda Terima**, **Transkrip**, **Piagam Penghargaan/Prestasi (landscape)**, **Buku Induk Warga Belajar**, dan **Surat Keterangan Aktif Belajar**. Dilengkapi preset cetak 1-klik tersimpan di browser, pratinjau modal cepat, filter `Siap Terbit`, seleksi & terbit massal. |
| Portal Siswa/Orang Tua | Tersedia; `app/portal/page.tsx`, `app/siswa/page.tsx`, `api/pdf`, `cetak/page.tsx`. Penegakan visibilitas pelengkap rapor & pemblokiran dokumen khusus staf untuk peran `siswa` di seluruh jalur cetak/PDF (`PORT-01`). |
| Antrean ZIP PDF Persisten | Tersedia; `lib/jobs.ts`, `api/jobs`. Cakupan job dibekukan saat pembuatan dan izin diverifikasi ulang saat proses maupun unduh (`ZIP-01`), tahan terhadap parameter JSON rusak. |
| Dapodik Bridge & Staging | Tersedia; `dapodik.ts`, `dapodik-panel.tsx`. Sinkronisasi baca, staging diff, commit, pratinjau kirim nilai, dan konfirmasi sinkron pusat. Tidak diklaim sebagai integrasi tulis resmi pemerintah sebelum UAT lapangan. |
| Backup Model, PostgreSQL & Stabilitas | Tersedia; `lib/backup-model.ts`, `db/postgres/schema.sql`, `scripts/export-postgres.ts` (`npm run export:pg`), `api/backup/route.ts`, `api/health/route.ts`. Mendukung backup/restore SQLite, **JSON Model Bundle** (checksum SHA-256 + restore atomik), **Dump Migrasi PostgreSQL (`.sql`)**, dan **Paket Kompatibel e-Rapor** (JSON). Restore dilengkapi guard antrean job aktif, `PRAGMA integrity_check`, rollback otomatis dari cadangan keselamatan (`OPS-01`), global PDF render lock, dan endpoint `GET /api/health`. |

## 5. Aturan domain yang wajib dipertahankan
- Nilai kosong berbeda dari nol; formatif dan PTS tidak otomatis dihitung ke nilai rapor akhir.
- Identitas sumber, semester, dan relasi nilai tidak boleh berubah diam-diam.
- Semua mutasi memakai otorisasi server, validasi skema, dan transaksi; pembaruan record memakai optimistic concurrency (`version`).
- Nilai terkunci selama pengajuan/terbit; revisi mempertahankan snapshot dan checksum lama.
- Semua HTML cetak melakukan escaping; logo dan pas foto hanya raster data URI tervalidasi.
- Keputusan akhir semester ditetapkan manusia berwenang dengan validasi server (semester/paket/tingkat); rekomendasi bukan keputusan otomatis.
- Pembelajaran Mendalam adalah pendekatan; referensi CP dan regulasi harus berversi.
- Struktur Paket A/B/C dan beban SKK mengikuti dokumen kurikulum lembaga.

## 6. Status risiko dan tindak lanjut
| ID | Prioritas | Status & catatan |
| --- | --- | --- |
| QA-01 | P0 | **Selesai** — Locator E2E dan overflow PDF pelengkap 5 halaman pada Letter diperbaiki; alur penuh termasuk PTS tercakup pada `tests/e2e/workflow.spec.ts`. |
| ZIP-01 | P1 | **Dimitigasi** — Cakupan job dibekukan dan otorisasi diverifikasi ulang saat eksekusi serta pengunduhan ZIP (`lib/jobs.ts`, `tests/domain.test.ts`). |
| OPS-01 | P1 | **Dimitigasi** — Restore memeriksa `isJobQueueRunning()`, menjalankan `PRAGMA integrity_check`, rollback otomatis dari `safetyPath` bila gagal, global PDF lock, serta `GET /api/health`. |
| DEC-01 | P1 | **Dimitigasi** — Validasi keputusan berdasarkan semester/paket/tingkat dan `batch-decision` diberlakukan di server (`service.ts`, `tests/domain.test.ts`). |
| PORT-01 | P1 | **Dimitigasi** — `portalSupplementVisible` dan pemblokiran dokumen staf bagi `siswa` ditegakkan pada `/api/pdf` dan `/cetak`. |
| RPT-01 | P1 | **Terbuka** — Audit `liveWaliNamesMap` pada cetak arsip historis agar perubahan nama terkini tidak mengubah dokumen lama tanpa kebijakan revisi eksplisit. |
| DAP-01 | P1 | **Terbuka** — UAT tulis/kirim nilai Dapodik nyata pada instalasi tujuan dan persetujuan format cetak PKBM tetap didokumentasikan terpisah. |
| QA-02 | P1 | **Berjalan** — Perluasan cakupan E2E tambahan (pergantian peran, kepala PKBM, mutasi, backup/restore UI) pada database terpisah. |
| PERF-01 | P2 | **Terbuka** — Benchmark beban 2.000 siswa/20 pengguna serentak dan evaluasi runtime PostgreSQL langsung untuk instalasi skala besar. |

## 7. Roadmap lanjutan
### Fase 1 — Selesai & pemeliharaan stabilitas
- Seluruh risiko inti (`QA-01`, `ZIP-01`, `OPS-01`, `DEC-01`, `PORT-01`), PTS, Piagam/Buku Induk/Surat Aktif, Mutasi Digital, Salin Struktur Semester, Model Backup/PostgreSQL, dan upgrade UI modern mobile-first telah diimplementasikan.
- Tindak lanjut berkala: audit `RPT-01` dan UAT lapangan Dapodik (`DAP-01`).

### Fase 2 — Operasional PostgreSQL penuh & skala
- Uji performa SQLite pada beban target (`PERF-01`).
- Tambahkan driver koneksi runtime PostgreSQL (menggunakan `db/postgres/schema.sql` dan `export:pg` yang sudah tersedia) bagi PKBM yang memilih server database terpisah.
- Isolasi multi-PKBM hanya dipertimbangkan melalui PRD arsitektur tenant tersendiri.

## 8. Strategi pengujian dan rilis
- `npm run typecheck` untuk setiap perubahan kode; `npm test` (41 pengujian domain) untuk aturan bisnis & stabilitas; `npm run test:e2e` untuk alur UI/API/PDF; `npm run build` untuk bundle produksi.
- Pengujian menggunakan database terpisah dan tidak menghapus data operasional.
- UI diuji pada desktop & mobile, tema terang & gelap, navigasi keyboard, serta status kosong/sibuk/galat.
- Riwayat pengujian mencerminkan kondisi saat eksekusi, bukan jaminan permanen tanpa verifikasi ulang.

## 9. Dokumen terkait
`DASAR-PENGEMBANGAN.md`, `FORMAT-CETAK.md`, `DAPODIK.md`, `PANDUAN-OPERATOR.md`, `IDENTITAS-VISUAL.md`, `AGENTS.md`.
Versi aplikasi mengikuti `package.json` dan tidak dinaikkan semata-mata karena pembaruan dokumen PRD.
