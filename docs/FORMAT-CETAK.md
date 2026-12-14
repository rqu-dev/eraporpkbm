# Format Cetak

## Implementasi
Renderer tunggal `src/lib/printing.ts` menghasilkan HTML untuk pratinjau browser dan PDF Chromium. Format `km-paket-2026.1` mengikuti workbook KM Paket A fase A/B/C, Paket B fase D, dan Paket C fase E/F. Paket lengkap KM terdiri dari sampul, identitas sekolah, identitas peserta, dan lembar isi mata pelajaran. Mapel, identitas, ekskul, dan penandatangan berasal dari snapshot; nilai dan tanggal contoh dalam workbook tidak digunakan. Formulir pindah tetap tersedia lewat Pelengkap Rapor.

Rapor lama secara bawaan dicetak dengan versi arsipnya. Untuk mencetak arsip dengan tampilan KM tanpa menerbitkan revisi, pilih **Cetak Rapor → Pengaturan cetak → Format cetak → KM Paket A/B/C**.

## Dokumen
- Rapor semester: identitas, mapel umum/pemberdayaan/keterampilan, nilai, deskripsi, kokurikuler, ekskul, prestasi, kehadiran, catatan, keputusan jika relevan, tanda tangan.
- Sampul dan identitas: nama lembaga, logo, NPSN, warga belajar, paket, semester, identitas peserta dan lembaga.
- Pelengkap: lima lembar berurutan (sampul Paket A/B/C, profil PKBM, identitas peserta dengan tempat pasfoto, keterangan pindah keluar dan masuk). Masing-masing formulir pindah menyediakan tiga blok isian manual. Pilihan lembar, margin, ukuran kertas dan footer PDF tersedia di Cetak Pelengkap.
- Pratinjau pelengkap memakai lembar A4 210 × 297 mm secara default dengan margin cetak yang dipilih. Layar sempit dapat digeser tanpa mengubah lebar isi cetakan. Untuk peserta Dapodik, identitas peserta dan profil pelengkap diambil dari tarikan yang diterapkan sebelum penerbitan; sumber yang kosong tidak diganti dengan perkiraan.
- Paket lengkap: kelima lembar pelengkap + rapor. Isian yang belum tersedia pada snapshot dibiarkan kosong.
- Transkrip lintas semester: rekap seluruh rapor terbit per semester, total SKK, dan rata-rata kumulatif (bukan ijazah resmi).
- Leger final: warga belajar, mapel, nilai dan nomor revisi.
- Tanda terima: warga belajar, rombel, tanggal dan tanda tangan penerima.
- XLSX: leger terbit, rekap kehadiran dan template nilai.

## Tata letak
- A4, margin 15 mm vertikal / 13 mm horizontal.
- Tema cetak selalu terang.
- Font Arial/system lokal; tidak memerlukan layanan font eksternal.
- Header tabel berulang, judul tidak ditinggalkan di akhir halaman, blok tanda tangan tidak dipotong.
- HTML mengalir lintas halaman untuk deskripsi panjang.
- Draft diberi penanda; cetak massal mengambil revisi terbit terbaru per warga belajar.
- PDF memakai nomor halaman dan checksum snapshot.
- PDF tidak memakai tanda tangan elektronik tersertifikasi.

## Penggunaan
Rapor & Leger → Pratinjau / Cetak massal → pilih jenis dokumen → Cetak atau PDF.

Pilih A4 dan matikan header/footer browser. PDF server membatasi 100 rapor dan satu render per proses. Filter rombel untuk cetak banyak warga belajar.

## Verifikasi wajib sebelum operasional
Cocokkan istilah, kelompok mapel, struktur nilai, kokurikuler, keputusan dan penandatangan dengan format resmi pendidikan kesetaraan yang berlaku. Ukuran kertas **A4** dan **F4 (215×330 mm)**, transkrip lintas semester, serta QR verifikasi checksum SHA-256 pada `/verifikasi` (bukan TTE tersertifikasi) telah tersedia; atur `ERAPOR_PUBLIC_URL` atau `APP_ORIGIN` bila memakai domain publik. Tata letak khusus lembaga merupakan pengembangan berikutnya.

Template ini tidak digunakan untuk membuat ijazah resmi.
