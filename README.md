# e-Rapor Pendidikan Kesetaraan (Next.js)

Aplikasi **e-Rapor Pendidikan Kesetaraan** (**eRapor PK**) berbasis **Next.js 16** yang **terintegrasi Web Service Dapodik lokal** untuk mengelola penilaian, cetak rapor, PBD, dan backup data dalam satu instalasi PKBM (Paket A, B, dan C).

![Login Desktop](docs/screenshots/login-desktop.png)

## Tentang Singkat
- **Fokus:** Paket A, B, dan C (kurikulum berbasis rombel semester aktif).
- **Integrasi Dapodik:** sinkronisasi & pengiriman nilai via Web Service Dapodik lokal (`localhost:5774`). *(Bukan aplikasi resmi pemerintah.)*
- **Backup Standar:** 1 berkas backup **PostgreSQL (`.sql` / `pg_dump`)** ber-checksum SHA-256.
- **Peran Pengguna:** Admin, Operator, Kepala PKBM, Tutor, dan Wali Kelas.

## Fitur Utama
- Halaman login modern (desktop & mobile) + panduan penggunaan (`/panduan`).
- Dashboard Admin, halaman Tutor, input nilai & PTS (`nilai kosong ≠ nol`).
- Pusat Cetak 2-Panel Live Preview (Rapor, PTS, Leger, Buku Induk, Surat Aktif, Piagam).
- Pengiriman nilai ke Dapodik 2 tahap (Pratinjau → Konfirmasi SHA-256).
- **Cek & Instal Pembaruan Sistem** langsung dari menu Pengaturan (progress bar 0–100% & log langsung, aman tanpa menimpa `data/` dan `.env.local`).
- Installer Windows Tauri v2 (Node.js built-in, berjalan di latar belakang, Uninstaller Windows Apps).

## Menjalankan Aplikasi

```powershell
npm.cmd install
npm.cmd run build
npm.cmd start
```

Buka **http://localhost:5000** (panduan: **http://localhost:5000/panduan**).

## Pemeriksaan

```powershell
npm.cmd run typecheck
npm.cmd test
```

## Pengembang
- https://github.com/rqu-dev/eraporpkbm
