# PRD 1.0 — Ruang Rapor PKBM

## Tujuan
Mengelola pendidikan kesetaraan satu PKBM dari data akademik sampai rapor terbit, dengan alur operasional mirip e-Rapor SMP/SMA dan kekhasan Paket A/B/C.

## Persona dan hak akses
| Peran | Kewenangan |
| --- | --- |
| Admin | Administrasi penuh dan pengelolaan nilai/finalisasi secara eksplisit |
| Operator | Profil, konektor, master data, backup; tidak mengubah nilai |
| Tutor | CP/TP, asesmen dan nilai pada mapel yang ditugaskan |
| Wali kelas | Melengkapi dan langsung menerbitkan rapor rombel yang ditugaskan, termasuk tutor yang ditetapkan sebagai wali |
| Kepala | Membaca laporan, meninjau, menerbitkan dan membuka revisi |

Satu akun memiliki peran utama dan dapat diberi peran tambahan (`extraRoles`) dengan pemilih peran aktif; server memeriksa otorisasi berdasarkan peran aktif saat ini.

## Status implementasi
| ID | Kebutuhan | Status / penerimaan |
| --- | --- | --- |
| AUTH-01 | Aktivasi dan sesi | Tersedia; akun pertama dibuat pengguna, cookie HttpOnly, sesi 8 jam |
| AUTH-02 | Otorisasi | Tersedia; pemeriksaan server per peran/mapel/rombel (baca dan tulis) |
| AUTH-03 | Identitas masuk | Email, username dari Pengguna & Akses, atau NIP/NUPTK tersimpan; ganti kata sandi mandiri dan reset oleh admin |
| REF-01 | Data referensi | Katalog lokal per paket, kamus Dapodik dengan pencarian dan halaman, versi referensi kurikulum terkelola, pilihan mapel serta tanggal rapor |
| INS-01 | Profil PKBM | Tersedia; NPSN, logo, kepala, alamat, semester, tanggal rapor |
| ACA-01 | Paket dinamis | Tersedia; paket aktif dari rombel semester aktif |
| ACA-02 | Master akademik | Tersedia; siswa/enrollment, rombel, mapel dan penugasan lokal |
| ACA-03 | GTK dari Dapodik | Impor XLSX dan sinkronisasi akun tanpa kata sandi dari getGtk |
| ACA-04 | Multi-penugasan tutor | Tersedia; penugasan per pasangan rombel-mapel, unik per pasangan, akses penilaian menyusut saat dihapus |
| CUR-01 | CP/TP dan kriteria | Tersedia; teks CP, referensi versi kurikulum, tujuan, pengalaman belajar, kriteria |
| CUR-02 | Kesetaraan | Tersedia dasar; kelompok pemberdayaan/keterampilan dan SKK per mapel |
| ASM-01 | Asesmen | Tersedia; formatif/sumatif, bobot relatif, tanggal, tujuan dan umpan balik |
| ASM-02 | Agregasi | Tersedia; hanya sumatif, weighted average, 2 desimal, trace dipertahankan saat deskripsi disunting |
| ASM-03 | Nilai akhir | Tersedia; kosong berbeda nol, deskripsi manual, kontrol versi |
| IMP-01 | XLSX | Tersedia; template, preview, relasi, versi dan transaksi batch |
| HR-01 | Wali kelas | Tersedia; kehadiran, catatan, ekskul, prestasi dan keputusan |
| COC-01 | Kokurikuler | Tersedia; narasi kokurikuler dan rubrik pengamatan 8 dimensi profil lulusan pada wali kelas serta rapor |
| PUB-01 | Penerbitan | Setelah validasi kelengkapan, wali yang ditugaskan, admin, atau kepala dapat langsung menerbitkan per siswa atau rombel. Pengajuan dan persetujuan kepala bukan prasyarat. Status pengajuan lama tetap didukung. |
| PUB-02 | Revisi | Tersedia; alasan wajib tampil pada daftar rapor dan arsip sebelumnya dipertahankan |
| RPT-01 | Cetak/PDF | Tersedia; A4 & F4 (Folio) individual/batch, sampul, identitas, rapor, dan transkrip lintas semester |
| RPT-02 | Rekap | Tersedia; leger final PDF/XLSX, kehadiran XLSX, tanda terima PDF |
| RPT-03 | Format resmi | Menunggu verifikasi dokumen resmi kesetaraan dan UAT PKBM |
| RPT-05 | Pelengkap rapor | Sampul, identitas PKBM, identitas peserta didik, pindah keluar dan pindah masuk. Pilih seluruh lembar atau satu jenis, siswa atau rombel, kertas, margin dan footer PDF. |
| RPT-04 | Cetak besar | PDF langsung maks. 100 rapor/request; antrean persisten ZIP PDF massal dengan progres & retry (hingga 2.000 rapor/batch) tersedia pada `/api/jobs` |
| DAP-01 | Web Service langsung | Bearer server-side, pencocokan NPSN, tes koneksi, staging semester/semua data dan commit |
| DAP-02 | Dapodik nyata | Kontrak baca diperiksa pada instalasi lokal; penerimaan operasional perlu UAT PKBM |
| DAP-03 | Konflik | Tersedia; deteksi relasi/ID/semester, data hilang dipertahankan, dan pratinjau diff per-field di staging |
| DAP-04 | Kirim nilai | Admin, pratinjau rapor terbit, status kiriman per rapor, pemetaan ID rombel/anggota/pembelajaran, mata evaluasi, pengiriman per nilai dan konfirmasi; UAT tulis nyata belum |
| OPS-01 | Audit | Tersedia; 100 aktivitas terakhir di UI, semua tersimpan di database |
| OPS-02 | Backup/restore | Tersedia; backup SQLite konsisten dan script restore dengan pemeriksaan integritas |
| UI-01 | Tema/responsif | Tersedia; terang, gelap, sistem, mobile-UI-first (quick-nav dock, kartu-tabel responsif, bottom-sheet modal) serta grafik SVG analitik |
| STD-01 | Portal warga belajar | Tersedia; kode akses 90 hari dikelola admin di menu Rapor & Leger, halaman `/portal` untuk melihat dan mencetak rapor terbit |
| VER-01 | Verifikasi QR | Tersedia; QR checksum snapshot SHA-256 pada rapor terbit menuju `/verifikasi` (bukan TTE tersertifikasi) |
| SCALE-01 | Skala | Lokal satu instance; pagination & pencarian server untuk audit/siswa (`/api/records`) tersedia; migrasi PostgreSQL dan benchmark skala belum |

## Aturan bisnis
1. Paket aktif dan jumlah statistik berasal dari data; tidak boleh angka contoh.
2. Sumber lokal tidak ditandai sebagai Dapodik.
3. Data staging tidak boleh tampak sebagai sinkronisasi selesai sebelum commit berhasil.
4. Identitas eksternal dipetakan dengan ID, bukan nama.
5. Pengolahan formatif tidak masuk nilai akhir secara otomatis.
6. Nilai tidak dapat diubah selama pengajuan/penerbitan tanpa pengembalian/revisi.
7. Operator tidak mendapatkan akses mutasi nilai hanya karena mengelola sistem.
8. Leger final berasal dari snapshot rapor terbit, bukan nilai draft yang mungkin sedang direvisi.
9. Perubahan profil dan penandatangan tidak boleh mengubah arsip.
10. Seluruh output HTML di-escape; endpoint ekspor memeriksa otorisasi.

## Kriteria penerimaan operasional
- Siklus aktifkan → data → penugasan → asesmen → nilai → wali kelas → terbit langsung → revisi. Snapshot lama tetap tersimpan.
- Pengujian hak akses negatif, nilai kosong/nol, versi konflik dan rollback lulus.
- Excel diekspor dan diimpor ulang tanpa kehilangan identitas/versi.
- PDF dapat diunduh; nama panjang, banyak mapel dan deskripsi panjang diperiksa.
- Restore dari backup menghasilkan data konsisten, sesi lama berakhir.
- Integrasi Dapodik nyata diuji pada versi dan jaringan PKBM.
- Format cetak disetujui setelah verifikasi regulasi.

## Roadmap
1. Selesaikan UAT Dapodik (termasuk tulis nilai operasional) dan pencocokan format cetak resmi kesetaraan bersama PKBM.
2. Selesai: impor GTK via XLSX, multi-penugasan tutor per rombel-mapel, rubrik kokurikuler 8 dimensi profil lulusan, versi referensi kurikulum, pratinjau diff Dapodik, portal warga belajar, QR verifikasi checksum, antrean persisten ZIP PDF massal (progres & retry), pencarian/pagination server untuk audit, grafik SVG analitik, dan peningkatan mobile-UI-first (2026-12).
3. Pengiriman nilai lanjutan jika layanan Web Service Dapodik mendukung perubahan kontrak tambahan.
4. PostgreSQL dan benchmark skala multi-instance jika kapasitas/deployment memerlukan.

Versi produk: 1.0 (`package.json`: `1.0.0`). Penerimaan operasional mengikuti kriteria dan batas verifikasi di atas.
