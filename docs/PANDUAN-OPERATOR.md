# Panduan Operator

## Awal instalasi
1. Jalankan aplikasi dan buat admin pertama.
2. Buka Pengaturan. Isi NPSN, alamat, kota, kepala, semester dan tanggal rapor.
3. Buat akun pengguna lewat impor GTK atau sunting manual. Akun hasil impor belum memiliki kata sandi — atur kata sandi lewat sunting akun sebelum dibagikan. Pengguna dapat mengganti kata sandi sendiri melalui tombol kunci di kaki bilah samping; reset kata sandi oleh admin otomatis mengakhiri sesi akun tersebut.
4. Konfigurasi Web Service sesuai `DAPODIK.md`, atau masukkan data lokal.
5. Tetapkan akun wali pada rombel dan tutor pada mapel, atau tentukan penugasan per rombel melalui tombol Penugasan pada tabel mata pelajaran.

## Semester
Semester aktif di Pengaturan menjadi konteks seluruh statistik dan input. Untuk semester baru, buat/sinkronkan rombel dan enrollment baru. Jangan mengubah semester rombel lama yang sudah berisi data.

## Asesmen
1. Tutor membuat CP/TP dan kriteria.
2. Buat asesmen sesuai rombel dan mapel.
3. Isi nilai dan umpan balik hasil asesmen.
4. Sumatif memakai bobot relatif (contoh 1 dan 2 berarti 1/3 dan 2/3). Formatif tidak termasuk agregasi.
5. Olah nilai akhir jika seluruh sumatif lengkap. Setelah itu, tinjau deskripsi di Penilaian.
6. Tutor juga dapat mengisi nilai akhir langsung sesuai kebijakan lembaga; semua perubahan diaudit.

## Excel
Unduh template setelah memilih rombel/mapel. Jangan mengubah kolom ID, semester dan versi. Nilai kosong berarti belum dinilai. Unggah untuk pratinjau; klik Terapkan. Jika versi berubah sejak template diunduh, unduh ulang dan rekonsiliasi.

## Impor GTK
1. Pengguna & Akses → Template GTK (hanya admin). Isi NAMA, EMAIL, PERAN, NIP, PAKET, KODE_MAPEL, ROMBEL, VERSI.
2. Satu email = satu akun. Beberapa baris dengan email sama boleh jika data sama; gabungkan penugasan rombel-mapel di baris-baris tersebut.
3. PAKET, KODE_MAPEL, ROMBEL wajib diisi bersamaan untuk penugasan; kosongkan ketiganya bila tanpa penugasan. VERSI akun baru harus 0.
4. Unggah untuk pratinjau; klik Terapkan. Seluruh berkas diterapkan dalam satu transaksi — satu baris gagal berarti tidak ada perubahan.
5. Satu pasangan rombel-mapel hanya boleh dimiliki satu tutor. Jika sudah dimiliki tutor lain, baris ditolak.
6. Akun baru aktif tanpa kata sandi. Sunting akun tersebut untuk mengatur kata sandi (minimal 10 karakter) sebelum membagikannya.

## Integrasi Dapodik
1. Buka **Sinkronisasi Dapodik**. Isi URL Web Service, token dan NPSN. Jalankan **Tes Koneksi Dapodik**.
2. Pilih **Ambil Semester Saja** atau **Ambil Semua Data**. Periksa jumlah rombel, warga belajar dan GTK, lalu terapkan sebagai admin.
3. Pada **Pengguna & Akses**, atur kata sandi GTK. Login mendukung email, username yang ditetapkan admin, atau NIP/NUPTK tersimpan.
4. Pada **Data Referensi**, perbarui kamus Dapodik. Gunakan entri kamus untuk membuat mapel semester dengan kode Dapodik. Katalog lokal juga tersedia. Pastikan tanggal rapor dan penandatangan benar sebelum penerbitan.
5. Setelah terbit, administrator membuka **Kirim Nilai ke Dapodik**, memilih rapor, meninjau nilai lalu mengonfirmasi. Lihat [rincian pengiriman](DAPODIK.md).
6. Data yang hilang dari sumber tidak otomatis dihapus. Nilai dan arsip rapor tidak tersentuh oleh tarikan.

## Rapor
Lengkapi nilai/deskripsi, profil, NISN dan catatan wali. Wali yang ditugaskan, admin atau kepala memilih **Generate & Terbitkan** untuk siswa atau rombel. Tidak perlu pengajuan ke kepala. Dokumen terbit menyimpan snapshot dan checksum.

Koreksi: kepala/admin membuka revisi dengan alasan → ubah nilai/catatan → terbitkan kembali. Rapor lama tetap di arsip.

## Portal warga belajar & verifikasi QR
Admin dapat menerbitkan atau mencabut kode akses portal (berlaku 90 hari) dari menu **Rapor & Leger** melalui tombol **Akses portal**. Warga belajar atau orang tua membuka `/portal` dan memasukkan kode tersebut untuk melihat dan mencetak rapor terbit. Rapor terbit juga memuat kode QR menuju `/verifikasi` untuk mencocokkan checksum SHA-256 snapshot (bukan tanda tangan elektronik tersertifikasi). Atur `ERAPOR_PUBLIC_URL` pada environment bila QR perlu mengarah ke alamat domain PKBM.

## Backup
Pengaturan → Unduh backup database. Atau:

```powershell
npm.cmd run backup
```

Backup menggunakan API online SQLite sehingga konsisten walaupun database memakai WAL. Logo, akun, nilai dan snapshot ikut tersimpan. PDF dapat dibuat ulang dari snapshot.

## Restore
1. Hentikan seluruh proses aplikasi.
2. Pastikan backup merupakan milik PKBM yang tepat.
3. Jalankan:

```powershell
npx.cmd tsx scripts/restore.ts backups/eraporpk-TANGGAL.sqlite --confirm
```

Script memeriksa integritas dan tabel yang dibutuhkan, menyimpan salinan database lama, serta menghapus sesi lama. WAL/SHM aktif menyebabkan restore ditolak. Setelah restore selesai, mulai aplikasi dan masuk ulang. Jika environment database berbeda, set `DATABASE_PATH` untuk script.

## Deployment LAN
Aplikasi mendengar pada `0.0.0.0:5000`. Akses dari komputer lain menggunakan IP server. Atur firewall hanya untuk jaringan PKBM. Database berada pada disk lokal server, bukan shared drive. Gunakan HTTPS jika melewati jaringan yang tidak terpercaya.

## Troubleshooting
- `npm.ps1 cannot be loaded`: gunakan `npm.cmd` pada PowerShell.
- PDF meminta Chromium: jalankan `npx.cmd playwright install chromium`.
- Login gagal: cek email, kata sandi dan status aktif; setelah 10 percobaan tunggu 15 menit.
- Nilai terkunci: kembalikan pengajuan atau buka revisi melalui akun kepala/admin.
- Impor konflik versi: unduh template terbaru.
- Dapodik gagal: periksa URL, token Web Service, NPSN dan pesan respons.
- Template belum sesuai lembaga: jangan mengubah snapshot; tambahkan versi template setelah verifikasi format.
