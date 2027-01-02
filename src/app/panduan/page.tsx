import type { Metadata } from "next";
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  ClipboardCheck,
  GraduationCap,
  Printer,
  ShieldCheck,
  Sparkles,
  UserCog,
  Users
} from "lucide-react";

export const metadata: Metadata = {
  title: "Panduan Penggunaan — e-Rapor Pendidikan Kesetaraan (Terintegrasi Dapodik)"
};

function Section({
  icon: Icon,
  title,
  children
}: {
  icon: React.ComponentType<{ size?: number }>;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="card" style={{ padding: 20 }}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 12, marginBottom: 12 }}>
        <span className="metric-icon blue" style={{ width: 38, height: 38, flexShrink: 0 }}>
          <Icon size={18} />
        </span>
        <h2 style={{ margin: 0, fontSize: 18 }}>{title}</h2>
      </div>
      <div className="stack" style={{ gap: 10, fontSize: 14, lineHeight: 1.75, color: "var(--text)" }}>
        {children}
      </div>
    </section>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "32px 1fr", gap: 12, alignItems: "start" }}>
      <div
        style={{
          width: 28,
          height: 28,
          borderRadius: 999,
          background: "var(--primary)",
          color: "#fff",
          display: "grid",
          placeItems: "center",
          fontSize: 12,
          fontWeight: 800
        }}
      >
        {n}
      </div>
      <div>
        <strong style={{ display: "block", marginBottom: 3 }}>{title}</strong>
        <div className="muted" style={{ color: "var(--muted)", lineHeight: 1.7 }}>
          {children}
        </div>
      </div>
    </div>
  );
}

export default function Guide() {
  return (
    <main className="guide-page" style={{ maxWidth: 980, margin: "0 auto", padding: "24px 16px 48px" }}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 10,
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 18
        }}
      >
        <a className="button secondary" href="/">
          <ArrowLeft size={16} />Beranda
        </a>
        <span className="badge blue">e-Rapor Pendidikan Kesetaraan · Next.js &amp; Dapodik</span>
      </div>

      <div style={{ marginBottom: 16 }}>
        <h1 style={{ display: "flex", alignItems: "center", gap: 10, margin: "0 0 8px", fontSize: 28 }}>
          <BookOpen size={26} />Instalasi &amp; Panduan e-Rapor Pendidikan Kesetaraan
        </h1>
        <p className="muted" style={{ margin: "0 0 12px", fontSize: 14.5, lineHeight: 1.7 }}>
          Panduan lengkap <strong>e-Rapor Pendidikan Kesetaraan</strong> berbasis <strong>Next.js 16</strong> yang <strong>terintegrasi Web Service Dapodik lokal</strong> (Paket A, B, dan C), mencakup instalasi Windows, backup standar PostgreSQL (<code>.sql</code>), serta alur kerja seluruh peran PKBM.
        </p>
        <nav aria-label="Navigasi cepat panduan" style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          <a href="#install" className="badge blue" style={{ textDecoration: "none", padding: "6px 12px" }}>1. Instalasi Windows (.EXE)</a>
          <a href="#admin" className="badge neutral" style={{ textDecoration: "none", padding: "6px 12px" }}>2. Admin &amp; Operator</a>
          <a href="#tutor" className="badge neutral" style={{ textDecoration: "none", padding: "6px 12px" }}>3. Tutor</a>
          <a href="#wali" className="badge neutral" style={{ textDecoration: "none", padding: "6px 12px" }}>4. Wali Kelas</a>
          <a href="#pbd" className="badge neutral" style={{ textDecoration: "none", padding: "6px 12px" }}>5. PBD &amp; BOSP</a>
          <a href="#cetak" className="badge neutral" style={{ textDecoration: "none", padding: "6px 12px" }}>6. Pusat Cetak</a>
          <a href="#checklist" className="badge green" style={{ textDecoration: "none", padding: "6px 12px" }}>7. Checklist</a>
        </nav>
      </div>

      <div className="stack" style={{ gap: 16 }}>
        <div id="install" style={{ scrollMarginTop: 14 }}>
          <Section icon={ShieldCheck} title="A. Instalasi Aplikasi Windows (eRaporPK-Setup.exe)">
            <Step n={1} title="Pastikan Node.js LTS (>= 20) terpasang">
              Unduh dan pasang Node.js LTS dari <code>https://nodejs.org</code>, lalu cek dengan perintah{" "}
              <code>node -v</code> di Command Prompt / PowerShell.
            </Step>
            <Step n={2} title="Jalankan Installer Windows (.EXE)">
              Klik ganda berkas <strong><code>installer\dist\eRaporPK-Setup.exe</code></strong>. Installer otomatis
              menyalin skrip, memasang dependensi (<code>npm ci</code>), menyiapkan Chromium untuk cetak PDF,
              membuat <code>.env.local</code> (<strong>tanpa menimpa database lama</strong>), menjalankan build
              produksi, dan membuat shortcut <strong>eRapor PK</strong> di Desktop.
            </Step>
            <Step n={3} title="Alternatif PowerShell / Build ulang .EXE">
              <pre style={{ margin: "6px 0 0", padding: "10px 12px", borderRadius: 8, background: "var(--surface-alt)", border: "1px solid var(--border)", fontSize: 12.5, overflowX: "auto" }}>
{`# Instalasi langsung via PowerShell
.\installer\install-windows.ps1

# Build ulang file eRaporPK-Setup.exe (menggunakan IExpress bawaan Windows)
.\installer\build-exe.ps1`}
              </pre>
            </Step>
            <Step n={4} title="Jalankan & Hentikan Server Lokal">
              Klik shortcut <strong>eRapor PK</strong> di Desktop atau <code>installer\start-eraporpk.bat</code> untuk
              membuka <code>http://localhost:5000</code>. Gunakan <code>installer\stop-eraporpk.bat</code> untuk
              menghentikan server.
            </Step>
          </Section>
        </div>

        <div id="admin" style={{ scrollMarginTop: 14 }}>
        <Section icon={ShieldCheck} title="B. Administrator & Operator — Setup Data Master">
          <Step n={1} title="Instalasi & menjalankan server (Windows Installer)">
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              <li><strong>Instalasi otomatis Windows:</strong> jalankan <code>installer\install-windows.ps1</code> (PowerShell) untuk cek Node.js, pasang dependensi, Chromium PDF, build produksi, dan buat shortcut Desktop.</li>
              <li><strong>Jalankan / hentikan:</strong> klik <code>installer\start-eraporpk.bat</code> untuk membuka <code>http://localhost:5000</code>, atau <code>installer\stop-eraporpk.bat</code> untuk berhenti.</li>
              <li><strong>Manual CLI:</strong> <code>npm.cmd install</code>, <code>npm.cmd run dev</code> (dev), atau <code>npm.cmd run build</code> lalu <code>npm.cmd start</code> (produksi).</li>
            </ul>
          </Step>
          <Step n={2} title="Aktivasi awal & profil PKBM">
            Buat akun Administrator pertama, lalu lengkapi profil PKBM, NPSN, alamat, kepala PKBM, NIP, semester aktif,
            dan pengaturan AI per peran melalui menu <strong>Pengaturan</strong>. Backup dan restore database tersedia
            pada tab <strong>Backup &amp; Restore</strong>.
          </Step>
          <Step n={3} title="Kelola Warga & Rombel (?view=students)">
            Menu <strong>Warga &amp; Rombel</strong> kini terpadu dalam 2 tab: <strong>Warga Belajar</strong> dan{" "}
            <strong>Rombel</strong>. Impor data melalui Excel, mutasi masuk/keluar digital, atau tarik data dari{" "}
            <strong>Dapodik lokal</strong> (Web Service <code>localhost:5774</code>).
          </Step>
          <Step n={4} title="Kelola Data Pembelajaran (?view=subjects)">
            Berisi 3 tab admin: <strong>Daftar Mapel</strong> (filter kelompok dinamis sesuai data + edit singkatan
            inline), <strong>Mapping Rapor</strong> per rombel, dan <strong>Nilai &amp; Ekskul</strong>. Tetapkan
            penugasan tutor per rombel agar tutor dapat menginput nilai dengan benar.
          </Step>
          <Step n={5} title="Pengaturan akun & akses">
            Kelola akun Tutor, Wali Kelas, Operator, dan Kepala PKBM pada menu <strong>Pengguna</strong>. Gunakan{" "}
            <strong>Generate / Reset Sandi</strong> bila diperlukan dan pastikan peran sesuai kewenangan.
          </Step>
        </Section>
        </div>

        <div id="tutor" style={{ scrollMarginTop: 14 }}>
        <Section icon={UserCog} title="C. Tutor — TP, Rencana Pembelajaran, Jurnal & Input Nilai">
          <Step n={1} title="Dashboard Tutor ringkas">
            Berisi 3 tab: <strong>Mengajar</strong> (akses cepat mapel yang diampu), <strong>Perwalian</strong>, dan{" "}
            <strong>Sebaran Nilai</strong>.
          </Step>
          <Step n={2} title="TP, Rencana Pembelajaran & Media (?view=objectives)">
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              <li><strong>Tujuan Pembelajaran (TP):</strong> terkelompok per <strong>Fase &amp; Tingkat Kelas</strong>. Semua form (<strong>Pengaturan KKTP</strong>, <strong>Generate TP AI</strong>, dan <strong>Tambah TP</strong>) tampil dalam bentuk <strong>pop-up modal</strong> agar tabel tetap rapi.</li>
              <li><strong>Rencana Pembelajaran (RPP/Modul Ajar):</strong> Lengkapi dengan AI, lengkap dengan Cover, Lembar Pengesahan, Daftar Isi, Bagian A–F, siap cetak <strong>PDF</strong> atau ekspor <strong>Word</strong>.</li>
              <li><strong>Media Pembelajaran:</strong> Kelola materi dan tautan referensi pembelajaran per mata pelajaran dan rombel.</li>
            </ul>
          </Step>
          <Step n={3} title="Jurnal & Presensi (?view=teaching)">
            Catat jurnal pertemuan dan kehadiran <strong>H / S / I / A</strong> per rombel. Rekap ketidakhadiran dapat
            disinkronkan langsung ke kelengkapan wali kelas.
          </Step>
          <Step n={4} title="Input Nilai Rapor, PTS & Ekstrakurikuler (?view=grades)">
            Tersedia tab <strong>Nilai Rapor</strong> (akhir semester + checklist TP + deskripsi otomatis) dan{" "}
            <strong>Nilai PTS</strong> (tengah semester). Jika tutor ditugaskan sebagai{" "}
            <strong>pembina ekstrakurikuler</strong>, tab <strong>Ekstrakurikuler</strong> otomatis tampil di halaman ini.
            Ingat: <strong>nilai kosong berbeda dengan nol (0)</strong>, dan Administrator hanya memiliki akses lihat
            (<em>view-only</em>) pada nilai.
          </Step>
          <Step n={5} title="Analisis & Leger Terpadu (?view=analytics)">
            Satu halaman dashboard utuh menampilkan rerata/median, distribusi nilai, perbandingan <strong>PTS vs Akhir Semester</strong>,
            serta baris <strong>Rata-rata kelas</strong> untuk memantau perkembangan siswa.
          </Step>
        </Section>
        </div>

        <div id="wali" style={{ scrollMarginTop: 14 }}>
        <Section icon={Users} title="D. Wali Kelas — Pemberdayaan, Kelengkapan & Penerbitan">
          <Step n={1} title="Pemberdayaan / Kokurikuler & 7 KAIH (?view=cocurricular)">
            Label menu otomatis mengikuti pengaturan lembaga (<strong>Kokurikuler</strong> atau <strong>Pemberdayaan</strong>).
            Isi penilaian karakter dan pemantauan 7 Kebiasaan Anak Indonesia Hebat secara ringkas.
          </Step>
          <Step n={2} title="Kelengkapan Wali Kelas & Foto Siswa (?view=homeroom)">
            Lengkapi kehadiran S/I/A, <strong>Ekstrakurikuler</strong>, prestasi, catatan wali, mutasi digital, dan
            unggahan <strong>Foto Siswa</strong> (dibatasi khusus rombel perwalian).
          </Step>
          <Step n={3} title="Status Penilaian & Penerbitan (?view=reports)">
            Halaman langsung menampilkan matriks <strong>Nilai Mapel</strong> berwarna (<strong>Hijau</strong> lengkap,
            <strong> Kuning</strong> tanpa deskripsi, <strong>Merah</strong> kosong) dengan 4 kartu KPI ringkas yang
            langsung terhubung ke halaman input terkait. Tombol <strong>Selesaikan Semua</strong> otomatis non-aktif jika
            seluruh rapor sudah terbit, dan revisi terbuka otomatis diselesaikan saat periode penilaian ditutup.
          </Step>
        </Section>
        </div>

        <div id="pbd" style={{ scrollMarginTop: 14 }}>
        <Section icon={Sparkles} title="E. Kepala PKBM & Operator — Rapor Pendidikan (PBD → RKT / RKJP → ARKAS)">
          <Step n={1} title="Unggah Excel resmi Rapor Pendidikan (?view=pbd)">
            Unduh file Excel resmi (<code>.xlsx</code>) dari platform Rapor Pendidikan Kemendikdasmen. Pilih paket (
            <strong>Otomatis / Paket A / Paket B / Paket C / PAUD</strong>) lalu klik <strong>Unggah Excel</strong>.
            Data tiap paket dan tahun disimpan terpisah sehingga tidak saling menimpa.
          </Step>
          <Step n={2} title="Tinjau Ringkasan, IRB & Skor N/A">
            Sistem memisahkan indikator terukur (<strong>Merah, Kuning, Hijau, Biru</strong>) dari indikator{" "}
            <strong>Tidak Tersedia (N/A)</strong> agar tidak mengotori skor prioritas MCDA. Indikator N/A tetap menampilkan
            skor referensi tahun sebelumnya (jika ada) beserta catatan tindak lanjut.
          </Step>
          <Step n={3} title="Susun RKT / RKJP otomatis & analisa AI">
            Sesaat setelah unggah, draf <strong>RKT / RKJP</strong> tersusun otomatis lengkap dengan tingkat dampak,
            jadwal, penanggung jawab, target keberhasilan, dan padanan ARKAS. Klik <strong>Analisa AI</strong> untuk
            memperkuat rencana (otomatis memakai Gemini/OpenAI jika dikonfigurasi di <strong>Pengaturan → AI</strong>,
            atau fallback ke Analitik Lokal). Semua item dapat diedit manual.
          </Step>
          <Step n={4} title="Simulasi Integrasi ARKAS sesuai Pagu">
            Atur <strong>Pagu BOSP Reguler/Kinerja</strong> di tab <strong>Ringkasan</strong>. Buka tab{" "}
            <strong>Simulasi RKAS</strong> lalu klik <strong>Auto-Susun Sesuai Pagu</strong>. Sistem memantau tahap
            penyaluran (<strong>Tahap 1 &amp; Tahap 2</strong>), bulan dianggarkan, dan batas{" "}
            <strong>Permendikdasmen No. 8 Tahun 2025</strong> (Buku min. 10%, Sarpras maks. 20%, Honor maks. 40%). Klik{" "}
            <strong>Export XLSX ARKAS</strong> untuk file kerja siap input ke aplikasi ARKAS.
          </Step>
          <Step n={5} title="Tren Tahunan & Rekomendasi Sesuai Kemampuan PKBM">
            Buka tab <strong>Tren Tahunan</strong>. Pilih <strong>Tahun Dasar</strong> dan <strong>Pembanding</strong>{" "}
            (mis. 2025 vs 2026) untuk melihat grafik peningkatan, evaluasi dampak RKT terkait, serta mengatur{" "}
            <strong>Kapasitas PKBM &amp; Kesiapan SDM (1–5)</strong> agar rekomendasi otomatis menyesuaikan kemampuan
            lembaga.
          </Step>
        </Section>
        </div>

        <div id="cetak" style={{ scrollMarginTop: 14 }}>
        <Section icon={Printer} title="F. Pusat Cetak 2-Panel Live Preview & Template Piagam">
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            <li><strong>Rapor, PTS, Buku Induk &amp; Surat Aktif:</strong> tata letak <strong>2 panel langsung</strong> — pilih kelas &amp; klik nama siswa di panel kiri, live preview penuh 1 halaman langsung tampil di kanan lengkap dengan penggaris margin drag-and-drop (<code>PbdMarginRuler</code>).</li>
            <li><strong>Leger &amp; Tanda Terima:</strong> pratinjau layar penuh tanpa panel samping; tombol <strong>Excel</strong> tersedia di sebelah <strong>PDF</strong> pada tab Leger.</li>
            <li><strong>Piagam Penghargaan / Prestasi (?view=printDocuments):</strong> pengaturan 1 baris lengkap — cakupan, judul, <strong>tema warna</strong>, <strong>tata letak logo</strong>, <strong>tata letak TTD</strong>, serta <strong>Upload Desain latar</strong> (PNG/JPG/WebP) yang langsung sinkron dengan unduhan PDF.</li>
          </ul>
        </Section>
        </div>

        <div id="checklist" style={{ scrollMarginTop: 14 }}>
        <Section icon={BarChart3} title="G. Checklist Input Cepat Sebelum Penerbitan">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 8 }}>
            {[
              "Semester aktif & profil PKBM benar",
              "Mapping mapel & penugasan tutor lengkap",
              "Nilai Rapor Akhir 100% (kosong ≠ nol)",
              "Deskripsi capaian TP terisi rapi",
              "Kehadiran S/I/A & catatan wali lengkap",
              "Tanggal cetak rapor sudah disesuaikan"
            ].map(item => (
              <div
                key={item}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "8px 10px",
                  borderRadius: 8,
                  background: "var(--surface-alt)",
                  fontSize: 13
                }}
              >
                <ClipboardCheck size={15} style={{ flexShrink: 0, color: "var(--primary)" }} />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </Section>
        </div>

        <footer style={{ textAlign: "center", paddingTop: 12, fontSize: 13, color: "var(--muted)" }}>
          Pengembang aplikasi:{" "}
          <a
            href="https://github.com/rqu-dev/eraporpkbm"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: "var(--primary)", fontWeight: 600, textDecoration: "underline" }}
          >
            github.com/rqu-dev/eraporpkbm
          </a>
        </footer>
      </div>
    </main>
  );
}
