# Web Service Dapodik lokal

Di **Sinkronisasi Dapodik**, masukkan URL layanan (biasanya `http://localhost:5774/WebService` pada mesin Dapodik), NPSN satuan pendidikan, serta token dari menu Web Service Dapodik. URL harus dapat dijangkau **server Ruang Rapor**. Token disimpan pada server dan dikirim lewat header `Authorization: Bearer`; pada URL yang sama, kolom kosong mempertahankan token sebelumnya.

## Tarik dan terapkan

- **Tes Koneksi Dapodik** memeriksa respons sekolah dan kecocokan NPSN.
- **Ambil Semester Saja** menyaring rombel semester aktif beserta siswanya; **Ambil Semua Data** mengambil rombel lintas semester. Layanan yang diperiksa mengabaikan pagination dan filter semester. Satu siswa hanya memiliki satu penempatan saat ini dalam penyimpanan.
- Periksa jumlah rombel, siswa dan GTK pada pratinjau sebelum **Terapkan**. Operator dapat menarik data, tetapi penerapan yang membuat/mengubah akun GTK memerlukan admin. Commit menimpa data sumber yang cocok, mempertahankan data yang tidak muncul, dan mencatat jumlahnya di audit.

| GET `/WebService/…` | Penggunaan |
| --- | --- |
| `getSekolah` | `rows` berupa objek: nama, NPSN, alamat dan wilayah |
| `getRombonganBelajar` | ID rombel, semester, paket, tingkat, PTK wali |
| `getPesertaDidik` | ID siswa dan rombel, NISN/NIS, identitas serta wali |
| `getGtk` | Akun tanpa kata sandi; NIP atau NUPTK bila NIP kosong |
| `getMataPelajaran` | Kamus nasional, bukan daftar pembelajaran PKBM. Perbarui melalui **Data Referensi**. |

Permintaan baca menggunakan `npsn`. Respons umumnya `{results,id,start,limit,rows}`; kecuali sekolah, `rows` berupa array. HTTP 200 dapat berisi teks penolakan atau status HTTP 403 di dalam isi respons. Klien memeriksa isi respons, menolak redirect, membatasi waktu 20 detik dan ukuran 20 MB per respons.

## Pelengkap rapor

**Ekstrakurikuler.** Setelah tahap **Terapkan**, menu wali kelas menggunakan nama rombel ekstrakurikuler dan nama kegiatan dari hasil ekskul yang dapat dikaitkan dengan semester. Jika hasil dari `getNilai?table=ekskul` juga cocok dengan ID anggota rombel, wali dapat memakai hasil peserta tersebut sebagai draf lalu menyimpannya. Mengambil data tidak langsung mengubah penilaian wali atau rapor terbit. Apabila layanan hasil ekskul gagal, hasil terakhir yang sudah diterapkan dipertahankan. Ketersediaan kolom nilai dan deskripsi bergantung pada respons instalasi tujuan.

**Identitas pelengkap.** Setelah tarik dan terapkan, `getSekolah` mengisi NSS, jalan, desa/kelurahan, kecamatan, kabupaten/kota, provinsi, situs dan kontak. Kepala diambil dari identitas sekolah/GTK; NUPTK tidak dicetak sebagai NIP. `getPesertaDidik` menyediakan identitas, agama, urutan anak, alamat, telepon, sekolah asal, tanggal diterima, nama dan pekerjaan ayah/ibu/wali bila dikirim sumber. Kolom keluarga atau penerimaan yang tidak disediakan tetap kosong, bukan disalin dari kelas sekarang. Mutasi sekolah tetap berupa formulir kosong. Pada layanan lokal yang diperiksa, pasfoto, logo dan tanda tangan tidak tersedia. Untuk peserta Dapodik, koreksi di sumber dan tarik ulang sebelum menerbitkan. Rapor terbit tetap menggunakan snapshot revisinya.

## Kirim nilai ke Dapodik

1. Siapkan mapel **sebelum penerbitan rapor**: isi **ID mata pelajaran Dapodik** dengan `mata_pelajaran_id` dari kamus yang tercantum pada pembelajaran rombel tersebut. Kode mapel lokal boleh berbeda. Identitas pada snapshot lama tidak diubah.
2. Masuk sebagai admin dengan email yang cocok dengan `username` pengguna Dapodik. Pilih rapor terbit terbaru pada semester aktif. Siswa dan rombel harus berasal dari Dapodik.
3. **Periksa dan tampilkan pratinjau** membaca kembali sekolah, rombel, `anggota_rombel`, `pembelajaran`, `getPengguna` (hanya ID pengguna yang diperlukan) dan `getMatevNilai`. Relasi kosong/ganda atau revisi yang belum selesai menghentikan proses.
4. **Konfirmasi kirim ke Dapodik** menggunakan nilai snapshot, termasuk nol. Bila belum ada mata evaluasi, aplikasi mengirim `postMatevRapor` menggunakan urutan mapel snapshot jika sumber tidak menyediakan nomor urut. Sesudah itu `postNilai` per nilai dengan parameter `npsn`, `semester_id`, `table=rapor`. Hanya respons sukses dengan `success: true` dianggap konfirmasi.
5. Tiap nilai yang dikonfirmasi dicatat di audit. Jika koneksi terputus, cek Dapodik; muat pratinjau kembali sebelum mengulang. ID kiriman disimpan untuk dipakai ulang; nilai snapshot yang sudah memperoleh konfirmasi dilewati.

**Bukti kontrak:** [implementasi pengirim e-Rapor SMK 7.0.7](https://github.com/eraporsmk/erapor7/blob/8be40855550a5f33823afdb741e409a76db983ee/app/Console/Commands/KirimNilai.php). Endpoint baca diperiksa pada instalasi Dapodik lokal. Respons 405 terhadap GET pada endpoint tulis hanya menunjukkan metode GET ditolak. Pengiriman nilai PKBM nyata dan penerimaan pada versi Dapodik tujuan memerlukan UAT bersama operator; pengujian otomatis memakai layanan uji terpisah.
