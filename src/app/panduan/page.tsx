import type { Metadata } from "next";
import { ArrowLeft, BookOpen, CheckCircle2, Download, GraduationCap, KeyRound, Printer, Settings2, ShieldCheck, UserCog, Users } from "lucide-react";

export const metadata: Metadata = {
  title: "Panduan — eRaporPK"
};

function Section({ icon: Icon, title, children }: { icon: React.ComponentType<{ size?: number }>; title: string; children: React.ReactNode }) {
  return (
    <section className="card" style={{ padding: 20 }}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 12, marginBottom: 12 }}>
        <span className="metric-icon blue" style={{ width: 38, height: 38, flexShrink: 0 }}><Icon size={18} /></span>
        <h2 style={{ margin: 0, fontSize: 18 }}>{title}</h2>
      </div>
      <div className="stack" style={{ gap: 10, fontSize: 14, lineHeight: 1.8, color: "var(--text)" }}>
        {children}
      </div>
    </section>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "32px 1fr", gap: 12, alignItems: "start" }}>
      <div style={{ width: 28, height: 28, borderRadius: 999, background: "var(--primary)", color: "#fff", display: "grid", placeItems: "center", fontSize: 12, fontWeight: 800 }}>{n}</div>
      <div>
        <strong style={{ display: "block", marginBottom: 4 }}>{title}</strong>
        <div className="muted" style={{ color: "var(--muted)", lineHeight: 1.75 }}>{children}</div>
      </div>
    </div>
  );
}

export default function Guide() {
  return (
    <main className="guide-page" style={{ maxWidth: 980, margin: "0 auto", padding: "24px 16px 40px" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", justifyContent: "space-between", marginBottom: 18 }}>
        <a className="button secondary" href="/"><ArrowLeft size={16} />Beranda</a>
        <span className="badge neutral">Panduan Pengguna</span>
      </div>

      <div style={{ marginBottom: 20 }}>
        <h1 style={{ display: "flex", alignItems: "center", gap: 10, margin: "0 0 8px", fontSize: 30 }}><BookOpen size={28} />Panduan eRaporPK</h1>
        <p className="muted" style={{ margin: 0, fontSize: 15, lineHeight: 1.8 }}>
          Panduan alur kerja eRaporPK untuk satu lembaga PKBM. Ikuti urutan sesuai peran agar data, nilai, dan rapor tersusun rapi.
        </p>
      </div>

      <div className="stack" style={{ gap: 16 }}>

        <Section icon={ShieldCheck} title="A. Administrator — Instalasi & Pengaturan Awal">
          <Step n={1} title="Instal aplikasi (server/lokal)">
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              <li>Siapkan Node.js (LTS) dan npm.</li>
              <li>Pasang dependensi: <code>npm install</code></li>
              <li>Jalankan pengembangan: <code>npm run dev</code> (default <code>http://localhost:5000</code>).</li>
              <li>Produksi: <code>npm run build</code> lalu <code>npm start</code>.</li>
              <li>Atur lokasi database jika perlu melalui <code>DATABASE_PATH</code> (default <code>data/erapor.sqlite</code>).</li>
            </ul>
          </Step>
          <Step n={2} title="Aktivasi pertama & login admin">
            Saat pertama dibuka, buat akun Administrator dan profil PKBM. Login menggunakan <strong>Nama pengguna</strong>, <strong>Kata sandi</strong>, dan <strong>Semester</strong>, lalu pilih PKBM.
          </Step>
          <Step n={3} title="Lengkapi profil lembaga">
            Buka <strong>Pengaturan / Identitas Lembaga</strong>. Isi nama PKBM, NPSN, alamat, kota, kepala PKBM, NIP kepala, semester aktif, dan tanggal rapor.
          </Step>
          <Step n={4} title="Buat akun pengguna (Tutor/Wali/Operator/Kepala)">
            Buka <strong>Pengguna</strong>. Tambah akun, atur peran, lalu <strong>Generate/Reset</strong> kata sandi awal bila diperlukan. Admin dapat mengelola akun siswa (NISN/username) agar warga belajar bisa login.
          </Step>
          <Step n={5} title="Ambil data Dapodik (opsional, Web Service lokal)">
            Buka <strong>Ambil Data Dapodik</strong>. Isi alamat (contoh <code>localhost:5774</code>), token Web Service Dapodik, dan NPSN. Lakukan <strong>Tes Koneksi</strong>, lalu <strong>Ambil Data</strong> (pratinjau) dan <strong>Terapkan</strong> jika sudah sesuai. Gunakan tombol <strong>Update</strong> per data (Profil/GTK/Mapel/Kamus) bila hanya butuh pembaruan tertentu.
            <div className="field-note" style={{ marginTop: 8 }}><ShieldCheck size={14} /><span>Ambil Data Dapodik menggunakan Web Service Dapodik lokal. Sinkronisasi ke Dapodik pusat tetap dilakukan manual melalui aplikasi Dapodik resmi oleh operator.</span></div>
          </Step>
          <Step n={6} title="Cek data master">
            Pastikan data <strong>Warga Belajar</strong>, <strong>Rombel</strong>, <strong>Mata Pelajaran</strong>, dan <strong>GTK/Pengguna</strong> sudah benar. Tetapkan wali kelas pada rombel dan tutor pengampu pada mata pelajaran/penugasan.
          </Step>
        </Section>

        <Section icon={UserCog} title="B. Tutor — Pengisian Nilai & Pembelajaran">
          <Step n={1} title="Login dan pilih rombel/mapel">
            Login dengan akun tutor. Tutor hanya melihat rombel/mapel yang ditugaskan.
          </Step>
          <Step n={2} title="Siapkan Tujuan Pembelajaran (TP)">
            Buka <strong>TP / Tujuan Pembelajaran</strong>. Isi TP per mata pelajaran/fase. Gunakan fitur AI (jika diaktifkan admin) untuk membantu menyusun draf TP.
          </Step>
          <Step n={3} title="Input asesmen/nilai">
            Buka <strong>Input Nilai</strong>. Pilih rombel dan mata pelajaran, lalu isi nilai. Nilai kosong berbeda dengan nol. Pastikan nilai dan deskripsi/capaian terisi sesuai kebutuhan rapor.
          </Step>
          <Step n={4} title="Kirim/selesaikan nilai">
            Setelah nilai lengkap, informasikan ke wali kelas. Wali kelas dapat memantau status kelengkapan nilai per mapel pada menu <strong>Status Penilaian</strong>.
          </Step>
        </Section>

        <Section icon={Users} title="C. Wali Kelas — Data Rombel sampai Rapor Siap">
          <Step n={1} title="Pantau status nilai mapel">
            Buka <strong>Status Penilaian</strong> / <strong>Nilai per Mapel</strong>. Cek progress nilai dan deskripsi tiap mata pelajaran (hijau = lengkap, merah = belum).
          </Step>
          <Step n={2} title="Lengkapi data wali kelas">
            Isi menu wali: <strong>Kehadiran</strong>, <strong>Kokurikuler</strong>, <strong>Ekstrakurikuler</strong>, <strong>Prestasi</strong>, dan <strong>Catatan Wali Kelas</strong>.
          </Step>
          <Step n={3} title="Generate rapor">
            Buka <strong>Status &amp; Rapor</strong>. Pastikan data lengkap, lalu klik <strong>Generate Rapor Rombel</strong> (atau generate per siswa sesuai kebutuhan). Rapor terbit akan tersimpan sebagai snapshot.
          </Step>
          <Step n={4} title="Cetak rapor">
            Buka <strong>Cetak</strong>. Gunakan tab <strong>Cetak Rapor</strong>, <strong>Pelengkap Rapor</strong>, <strong>Leger</strong>, atau <strong>Tanda Terima Rapor</strong>. Pratinjau/cetak melalui browser atau unduh PDF/Excel sesuai menu.
          </Step>
        </Section>

        <Section icon={GraduationCap} title="D. Siswa / Warga Belajar">
          <p>Jika akun siswa dibuat admin, warga belajar dapat login dengan NISN/username dan kata sandi. Setelah login, siswa diarahkan ke halaman rapor untuk melihat/unduh rapor miliknya (rapor yang sudah diterbitkan).</p>
        </Section>

        <Section icon={Printer} title="E. Cetak & PDF">
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            <li>Cetak browser: gunakan ukuran kertas A4 dan matikan header/footer bawaan browser.</li>
            <li>PDF server membutuhkan Chromium Playwright: <code>npx playwright install chromium</code>.</li>
            <li>Jika PDF server belum tersedia, gunakan pratinjau cetak browser.</li>
          </ul>
        </Section>

        <Section icon={Download} title="F. Backup & Pemulihan">
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            <li>Unduh backup dari menu <strong>Pengaturan</strong> (khusus admin).</li>
            <li>Untuk pemulihan: hentikan aplikasi, simpan salinan database lama, lalu jalankan <code>npx tsx scripts/restore.ts path-backup.sqlite --confirm</code>.</li>
            <li>Nyalakan kembali aplikasi setelah restore selesai.</li>
          </ul>
        </Section>

        <Section icon={Settings2} title="G. Catatan Penting">
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            <li>Satu instalasi untuk satu PKBM. Paket aktif mengikuti rombel semester aktif.</li>
            <li>Nilai kosong berbeda dari nol. Perubahan nilai/rapor mengikuti aturan status rapor yang berlaku.</li>
            <li>Log Aktivitas mencatat aksi penting (termasuk waktu dan perangkat).</li>
            <li>Pengaturan AI dapat diatur admin (Lokal atau API eksternal/custom) beserta izin per peran.</li>
          </ul>
        </Section>

      </div>
    </main>
  );
}
