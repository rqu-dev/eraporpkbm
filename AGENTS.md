# Pedoman pengembangan Ruang Rapor

Baca `docs/DASAR-PENGEMBANGAN.md`, `docs/PRD.md` dan dokumen domain yang relevan sebelum mengubah fitur.

## Aturan inti
- Satu instalasi satu PKBM. Paket aktif mengikuti rombel semester aktif.
- Jangan mengisi data operasional dengan data demo tanpa pilihan eksplisit.
- Jangan mengarang API Dapodik atau menyebut bridge/mock sebagai integrasi resmi yang sudah berhasil.
- Pembelajaran Mendalam adalah pendekatan; referensi CP dan regulasi harus berversi.
- Nilai kosong berbeda dari nol. Formatif tidak otomatis dihitung ke nilai rapor.
- Semua mutasi wajib otorisasi server dan validasi; UI bukan batas keamanan.
- Nilai dikunci selama pengajuan/terbit; revisi mempertahankan snapshot lama.
- Semua output HTML melakukan escaping; logo hanya raster data URI tervalidasi.
- Identitas sumber, semester dan relasi nilai tidak boleh berubah diam-diam.

## Struktur
- `src/lib/service.ts`: otorisasi dan operasi domain dalam transaksi.
- `src/lib/db.ts`: repository SQLite dan pengaturan.
- `src/lib/validation.ts`: kontrak input.
- `src/lib/dapodik.ts`: adapter bridge, staging, commit.
- `src/lib/printing.ts`: template tunggal untuk browser dan PDF.
- `src/components/workspace.tsx`: UI modul.
- `src/app/api`: transport autentikasi, data, Excel, PDF dan backup.

## Pemeriksaan
Jalankan typecheck dan pengujian domain untuk perubahan aturan. Jalankan E2E ketika alur, API atau UI berubah; build untuk perubahan konfigurasi/runtime. Pengujian harus menggunakan database terpisah. Jangan menghapus data pengguna untuk memperbaiki tes.

Gunakan patch untuk perubahan kode. Ikuti skill proyek sesuai tugas. Jangan melakukan delegasi kecuali diminta pengguna.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
