import type { Account, AttendanceSession, Classroom, Institution, LearningMedia, LessonPlan, MediaAttachment, Objective, Student, Subject } from "./types";
import { dimensions as ALL_DIMENSIONS } from "./access";
import { formatPersonName } from "./domain";

export function escHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function nl2br(value: string | undefined): string {
  const clean = (value || "").trim();
  if (!clean) return "<span style='color:#64748b'>—</span>";
  return escHtml(clean).replace(/\r?\n/g, "<br/>");
}

function validLogo(logo: string | undefined): string {
  if (!logo) return "";
  return /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(logo) ? logo : "";
}

function formatDateId(iso?: string): string {
  const d = iso ? new Date(iso + (iso.length === 10 ? "T00:00:00" : "")) : new Date();
  if (Number.isNaN(d.getTime())) return iso || "";
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
}

const DOC_STYLES = `
  body { font-family: "Times New Roman", Georgia, serif; font-size: 11pt; line-height: 1.45; color: #0f172a; margin: 0; }
  .doc-wrap { max-width: 100%; }
  .kop { width: 100%; border-collapse: collapse; border-bottom: 2.5px solid #0f172a; margin-bottom: 12px; padding-bottom: 8px; }
  .kop td { border: 0; padding: 2px 6px; vertical-align: middle; }
  .kop-logo { width: 64px; height: 64px; object-fit: contain; }
  .kop-title { font-size: 14pt; font-weight: 700; text-transform: uppercase; letter-spacing: .02em; }
  .kop-sub { font-size: 9.5pt; color: #334155; }
  .doc-heading { text-align: center; margin: 10px 0 14px; }
  .doc-heading h1 { font-size: 13pt; margin: 0; text-transform: uppercase; letter-spacing: .03em; }
  .doc-heading p { font-size: 10pt; margin: 3px 0 0; color: #334155; }
  h2.sec-title { font-size: 11pt; font-weight: 700; text-transform: uppercase; background: #f1f5f9; border: 1px solid #94a3b8; border-left: 4px solid #153b68; padding: 5px 8px; margin: 14px 0 6px; page-break-after: avoid; }
  table.info-tbl, table.data-tbl { width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 10.5pt; }
  table.info-tbl td, table.info-tbl th, table.data-tbl td, table.data-tbl th { border: 1px solid #94a3b8; padding: 5px 7px; vertical-align: top; }
  table.info-tbl th, table.data-tbl th { background: #f8fafc; font-weight: 700; text-align: left; }
  table.data-tbl th.center, table.data-tbl td.center { text-align: center; }
  .dpl-grid { width: 100%; border-collapse: collapse; margin: 4px 0 8px; }
  .dpl-grid td { border: 1px solid #cbd5e1; padding: 4px 7px; font-size: 10pt; width: 50%; }
  .sig-tbl { width: 100%; border-collapse: collapse; margin-top: 22px; page-break-inside: avoid; }
  .sig-tbl td { border: 0; width: 50%; text-align: center; vertical-align: top; padding: 4px 12px; font-size: 10.5pt; }
  .sig-space { height: 58px; }
  .badge-st { display: inline-block; padding: 1px 5px; border-radius: 3px; font-weight: 700; font-size: 9pt; }
  .st-H { color: #15803d; }
  .st-S { color: #1d4ed8; }
  .st-I { color: #b45309; }
  .st-A { color: #b91c1c; }
  .page-break { page-break-before: always; break-before: page; }
  .cover-page { min-height: 258mm; display: flex; flex-direction: column; justify-content: space-between; border: 2px solid #153b68; border-radius: 6px; padding: 0; overflow: hidden; box-sizing: border-box; page-break-after: always; break-after: page; font-family: "Segoe UI", Arial, sans-serif; }
  .cover-top-band { background: linear-gradient(135deg, #153b68 0%, #0f2d52 62%, #0d9488 100%); color: #ffffff; padding: 18px 28px; display: flex; align-items: center; gap: 16px; }
  .cover-logo { width: 62px; height: 62px; object-fit: contain; background: #fff; border-radius: 8px; padding: 4px; flex-shrink: 0; }
  .cover-inst-name { font-size: 14pt; font-weight: 800; letter-spacing: .03em; text-transform: uppercase; margin: 0; }
  .cover-inst-sub { font-size: 9pt; opacity: .9; margin-top: 3px; }
  .cover-body { padding: 42px 34px 28px; text-align: center; flex: 1; display: flex; flex-direction: column; justify-content: center; align-items: center; }
  .cover-badge { display: inline-block; padding: 5px 16px; border-radius: 999px; background: #e0f2fe; color: #153b68; border: 1px solid #bae6fd; font-size: 9pt; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; margin-bottom: 18px; }
  .cover-title { font-size: 24pt; font-weight: 800; color: #0f172a; line-height: 1.2; margin: 0 0 12px; letter-spacing: -.01em; }
  .cover-accent-line { width: 84px; height: 4px; border-radius: 2px; background: #0d9488; margin: 4px auto 18px; }
  .cover-subject { font-size: 13pt; font-weight: 700; color: #153b68; margin: 0 0 6px; }
  .cover-program { font-size: 10.5pt; color: #475569; margin: 0; }
  .cover-meta-card { width: 100%; max-width: 155mm; margin: 28px auto 0; border: 1px solid #cbd5e1; border-radius: 8px; overflow: hidden; text-align: left; }
  .cover-meta-card table { width: 100%; border-collapse: collapse; font-size: 10pt; }
  .cover-meta-card th { width: 36%; background: #f1f5f9; color: #334155; padding: 7px 12px; border-bottom: 1px solid #e2e8f0; font-weight: 700; }
  .cover-meta-card td { padding: 7px 12px; border-bottom: 1px solid #e2e8f0; color: #0f172a; }
  .cover-meta-card tr:last-child th, .cover-meta-card tr:last-child td { border-bottom: 0; }
  .cover-footer { background: #f8fafc; border-top: 2px solid #153b68; padding: 12px 24px; text-align: center; font-size: 9.5pt; color: #334155; font-weight: 600; }
  .toc-tbl { width: 100%; border-collapse: collapse; font-size: 10pt; margin-top: 8px; }
  .toc-tbl td { border-bottom: 1px dotted #94a3b8; padding: 6px 8px; }
  .toc-tbl td.toc-code { width: 42px; font-weight: 700; color: #153b68; }
  .mini-kop { border-bottom: 1.5px solid #153b68; padding-bottom: 5px; margin-bottom: 10px; font-size: 8.5pt; color: #475569; display: flex; justify-content: space-between; font-family: "Segoe UI", Arial, sans-serif; }
  @media print { .no-print { display: none !important; } }
`;

function kopHtml(inst: Institution): string {
  const logo = validLogo(inst.logo);
  return `
    <table class="kop">
      <tr>
        ${logo ? `<td style="width:74px;text-align:center"><img src="${logo}" alt="Logo" class="kop-logo" /></td>` : ""}
        <td style="text-align:center">
          <div class="kop-title">${escHtml(inst.name)}</div>
          <div class="kop-sub">${escHtml([inst.address, inst.city, inst.province].filter(Boolean).join(", "))}</div>
          <div class="kop-sub">${escHtml([inst.npsn ? `NPSN: ${inst.npsn}` : "", inst.phone ? `Telp: ${inst.phone}` : "", inst.email ? `Email: ${inst.email}` : ""].filter(Boolean).join(" · "))}</div>
        </td>
      </tr>
    </table>
  `;
}

export function lessonPlanHtml(
  plan: LessonPlan,
  ctx: {
    institution: Institution;
    classroom: Classroom;
    subject: Subject;
    teacher?: Account;
    objectives: Objective[];
    linkedMedia?: LearningMedia[];
  }
): string {
  const { institution, classroom, subject, teacher, objectives, linkedMedia = [] } = ctx;
  const combinedMedia: MediaAttachment[] = [
    ...(plan.mediaItems || []),
    ...linkedMedia
      .filter(m => !(plan.mediaItems || []).some(p => p.url && p.url === m.url))
      .map(m => ({ title: m.title, type: m.type, url: m.url, description: m.description }))
  ];
  const selectedDims = new Set(plan.dimensions || []);
  const dimPairs: [string, string | undefined][] = [];
  for (let i = 0; i < ALL_DIMENSIONS.length; i += 2) {
    dimPairs.push([ALL_DIMENSIONS[i], ALL_DIMENSIONS[i + 1]]);
  }
  const logo = validLogo(institution.logo);
  const teacherName = teacher ? formatPersonName(teacher) : "Tutor Pengampu";
  const headName = institution.head || "Kepala PKBM";
  const subjectName = subject.reportName || subject.name;
  const addrLine = [institution.address, institution.city, institution.province].filter(Boolean).join(", ");
  const contactLine = [institution.npsn ? `NPSN: ${institution.npsn}` : "", institution.phone ? `Telp: ${institution.phone}` : "", institution.email ? `Email: ${institution.email}` : ""].filter(Boolean).join(" · ");

  return `
    <div class="doc-wrap">
      <!-- HALAMAN 1: COVER / SAMPUL RESMI -->
      <section class="cover-page">
        <div class="cover-top-band">
          ${logo ? `<img src="${logo}" alt="Logo" class="cover-logo" />` : ""}
          <div>
            <div class="cover-inst-name">${escHtml(institution.name)}</div>
            ${addrLine ? `<div class="cover-inst-sub">${escHtml(addrLine)}</div>` : ""}
            ${contactLine ? `<div class="cover-inst-sub">${escHtml(contactLine)}</div>` : ""}
          </div>
        </div>

        <div class="cover-body">
          <div class="cover-badge">Modul Ajar · Pembelajaran Mendalam</div>
          <h1 class="cover-title">${escHtml(plan.title)}</h1>
          <div class="cover-accent-line"></div>
          <p class="cover-subject">${escHtml(subjectName)} (${escHtml(subject.skk)} SKK)</p>
          <p class="cover-program">Pendidikan Kesetaraan Paket ${escHtml(classroom.program)} · ${escHtml(classroom.name)} · Fase ${escHtml(classroom.phase)}</p>

          <div class="cover-meta-card">
            <table>
              <tr><th>Satuan Pendidikan</th><td>${escHtml(institution.name)}</td></tr>
              <tr><th>Penyusun / Tutor</th><td>${escHtml(teacherName)}</td></tr>
              <tr><th>Semester / Kurikulum</th><td>${escHtml(plan.semester)} · Kurikulum ${escHtml(institution.curriculum || "Merdeka")}</td></tr>
              <tr><th>Alokasi Waktu</th><td>${escHtml(plan.durationJp)} JP (${escHtml(plan.meetingCount)} pertemuan)</td></tr>
              <tr><th>Moda Pembelajaran</th><td>${escHtml(plan.learningMode)}</td></tr>
              <tr><th>Jumlah TP Tertaut</th><td>${objectives.length} Tujuan Pembelajaran</td></tr>
            </table>
          </div>
        </div>

        <div class="cover-footer">
          Dokumen Perencanaan Pembelajaran Resmi · ${escHtml(institution.name)} · ${escHtml(plan.semester)}
        </div>
      </section>

      <!-- HALAMAN 2: LEMBAR PENGESAHAN & DAFTAR ISI -->
      <section>
        ${kopHtml(institution)}
        <div class="doc-heading">
          <h1>Lembar Pengesahan Modul Ajar</h1>
          <p>Rencana Pembelajaran Mendalam Pendidikan Kesetaraan</p>
        </div>

        <p style="text-align:justify;font-size:10.5pt;margin:12px 0">
          Modul Ajar / Rencana Pembelajaran Mendalam berikut ini telah disusun dan diperiksa untuk digunakan dalam kegiatan pembelajaran di <strong>${escHtml(institution.name)}</strong> pada Semester <strong>${escHtml(plan.semester)}</strong>:
        </p>

        <table class="info-tbl">
          <tr><th style="width:30%">Judul / Topik Modul</th><td><strong>${escHtml(plan.title)}</strong></td></tr>
          <tr><th>Mata Pelajaran</th><td>${escHtml(subjectName)} (${escHtml(subject.skk)} SKK)</td></tr>
          <tr><th>Program / Rombel / Fase</th><td>Paket ${escHtml(classroom.program)} · ${escHtml(classroom.name)} (Fase ${escHtml(classroom.phase)})</td></tr>
          <tr><th>Alokasi Waktu &amp; Moda</th><td>${escHtml(plan.durationJp)} JP (${escHtml(plan.meetingCount)} pertemuan) · ${escHtml(plan.learningMode)}</td></tr>
          <tr><th>Penyusun / Tutor Pengampu</th><td>${escHtml(teacherName)}${teacher?.nip ? ` (NIP. ${escHtml(teacher.nip)})` : ""}</td></tr>
        </table>

        <table class="sig-tbl">
          <tr>
            <td>
              Mengetahui &amp; Mengesahkan,<br/>
              ${escHtml(institution.headTitle || "Kepala PKBM")}<br/>
              <div class="sig-space"></div>
              <strong>${escHtml(headName)}</strong><br/>
              ${institution.headNip ? `NIP. ${escHtml(institution.headNip)}` : ""}
            </td>
            <td>
              ${escHtml(institution.city || "Kota")}, ${escHtml(formatDateId(institution.reportDate))}<br/>
              Tutor Pengampu,<br/>
              <div class="sig-space"></div>
              <strong>${escHtml(teacherName)}</strong><br/>
              ${teacher?.nip ? `NIP. ${escHtml(teacher.nip)}` : ""}
            </td>
          </tr>
        </table>

        <h2 class="sec-title" style="margin-top:26px">Daftar Isi Sistematis</h2>
        <table class="toc-tbl">
          <tr><td class="toc-code">I.</td><td>Informasi Umum Modul Ajar</td></tr>
          <tr><td class="toc-code">A.</td><td>Identifikasi (Kesiapan Warga Belajar, Karakteristik Materi &amp; 8 Dimensi Profil Lulusan)</td></tr>
          <tr><td class="toc-code">B.</td><td>Desain Pembelajaran (Tujuan Pembelajaran, Pedagogis, Kemitraan, Lingkungan &amp; Digital)</td></tr>
          <tr><td class="toc-code">C.</td><td>Pengalaman Belajar &amp; Langkah Pembelajaran (Memahami, Mengaplikasi, Merefleksi)</td></tr>
          <tr><td class="toc-code">D.</td><td>Asesmen Pembelajaran (Diagnostik, Formatif, Sumatif)</td></tr>
          <tr><td class="toc-code">E.</td><td>Lampiran, Media Pembelajaran, LKPD, Bahan Bacaan &amp; Rubrik Penilaian</td></tr>
          <tr><td class="toc-code">F.</td><td>Refleksi Pendidik &amp; Tindak Lanjut (Pengayaan / Remedial)</td></tr>
        </table>
      </section>

      <!-- HALAMAN 3+: ISI LENGKAP MODUL AJAR -->
      <section class="page-break">
        <div class="mini-kop">
          <span><strong>${escHtml(institution.name)}</strong> · Modul Ajar ${escHtml(subjectName)}</span>
          <span>${escHtml(classroom.name)} · ${escHtml(plan.semester)}</span>
        </div>

        <h2 class="sec-title">I. Informasi Umum</h2>
        <table class="info-tbl">
          <tr>
            <th style="width:24%">Satuan Pendidikan</th><td style="width:26%">${escHtml(institution.name)}</td>
            <th style="width:22%">Mata Pelajaran</th><td style="width:28%">${escHtml(subjectName)} (${escHtml(subject.skk)} SKK)</td>
          </tr>
          <tr>
            <th>Penyusun / Tutor</th><td>${escHtml(teacherName)}</td>
            <th>Jenjang / Rombel</th><td>Paket ${escHtml(classroom.program)} · ${escHtml(classroom.name)} (Fase ${escHtml(classroom.phase)})</td>
          </tr>
          <tr>
            <th>Topik / Judul</th><td><strong>${escHtml(plan.title)}</strong></td>
            <th>Alokasi &amp; Moda</th><td>${escHtml(plan.durationJp)} JP (${escHtml(plan.meetingCount)} pertemuan) · ${escHtml(plan.learningMode)}</td>
          </tr>
        </table>

        <h2 class="sec-title">A. Identifikasi (Pemetaan Awal)</h2>
        <table class="info-tbl">
          <tr><th style="width:28%">Kesiapan &amp; Karakteristik Warga Belajar</th><td>${nl2br(plan.studentReadiness)}</td></tr>
          <tr><th>Karakteristik Materi Pelajaran</th><td>${nl2br(plan.materialCharacteristics)}</td></tr>
        </table>
        <p style="margin:4px 0;font-weight:700;font-size:10.5pt">Integrasi 8 Dimensi Profil Lulusan:</p>
        <table class="dpl-grid">
          ${dimPairs.map(([a, b]) => `
            <tr>
              <td>${selectedDims.has(a) ? "&#9745;" : "&#9744;"} ${escHtml(a)}</td>
              <td>${b ? `${selectedDims.has(b) ? "&#9745;" : "&#9744;"} ${escHtml(b)}` : ""}</td>
            </tr>
          `).join("")}
        </table>

        <h2 class="sec-title">B. Desain Pembelajaran</h2>
        <p style="margin:4px 0;font-weight:700;font-size:10.5pt">Tujuan Pembelajaran (TP) Acuan:</p>
        <table class="data-tbl">
          <thead>
            <tr><th style="width:14%">Kode TP</th><th>Rumusan Tujuan Pembelajaran</th><th style="width:18%">Pengalaman</th></tr>
          </thead>
          <tbody>
            ${objectives.length ? objectives.map(o => `
              <tr>
                <td><strong>${escHtml(o.code)}</strong></td>
                <td>${escHtml(o.description)}</td>
                <td>${escHtml(o.experience)}</td>
              </tr>
            `).join("") : `<tr><td colspan="3" style="text-align:center;color:#64748b">Belum ada TP tertaut.</td></tr>`}
          </tbody>
        </table>
        <table class="info-tbl">
          <tr><th style="width:28%">Praktik Pedagogis</th><td>${nl2br(plan.pedagogicalPractice)}</td></tr>
          <tr><th>Kemitraan Pembelajaran</th><td>${nl2br(plan.learningPartnership)}</td></tr>
          <tr><th>Lingkungan Pembelajaran</th><td>${nl2br(plan.learningEnvironment)}</td></tr>
          <tr><th>Pemanfaatan Teknologi Digital</th><td>${nl2br(plan.digitalTools)}</td></tr>
        </table>

        <h2 class="sec-title">C. Pengalaman Belajar &amp; Langkah Pembelajaran</h2>
        <p style="margin:2px 0 6px;font-size:9.5pt;color:#334155"><em>Prinsip Pembelajaran Mendalam: Berkesadaran (Mindful), Bermakna (Meaningful), dan Menggembirakan (Joyful).</em></p>
        <table class="info-tbl">
          <tr><th style="width:28%">1. Pendahuluan (Apersepsi &amp; Berkesadaran)</th><td>${nl2br(plan.openingActivities)}</td></tr>
          <tr><th>2a. Inti — Memahami (Understand)</th><td>${nl2br(plan.understandActivities)}</td></tr>
          <tr><th>2b. Inti — Mengaplikasi (Apply)</th><td>${nl2br(plan.applyActivities)}</td></tr>
          <tr><th>2c. Inti — Merefleksi (Reflect)</th><td>${nl2br(plan.reflectActivities)}</td></tr>
          <tr><th>3. Penutup &amp; Umpan Balik</th><td>${nl2br(plan.closingActivities)}</td></tr>
        </table>

        <h2 class="sec-title">D. Asesmen Pembelajaran</h2>
        <table class="info-tbl">
          <tr><th style="width:28%">Asesmen Awal (Diagnostik)</th><td>${nl2br(plan.diagnosticAssessment)}</td></tr>
          <tr><th>Asesmen Proses (Formatif)</th><td>${nl2br(plan.formativeAssessment)}</td></tr>
          <tr><th>Asesmen Akhir (Sumatif)</th><td>${nl2br(plan.summativeAssessment)}</td></tr>
        </table>

        <h2 class="sec-title">E. Lampiran &amp; Media Pembelajaran</h2>
        ${combinedMedia.length ? `
        <p style="margin:4px 0;font-weight:700;font-size:10.5pt">Media Pembelajaran Terintegrasi:</p>
        <table class="data-tbl">
          <thead>
            <tr><th style="width:18%">Jenis</th><th style="width:28%">Judul Media</th><th>Tautan / Sumber &amp; Keterangan</th></tr>
          </thead>
          <tbody>
            ${combinedMedia.map(m => `
              <tr>
                <td><strong>${escHtml(m.type)}</strong></td>
                <td>${escHtml(m.title)}</td>
                <td>${m.url ? `<div style="word-break:break-all">${escHtml(m.url)}</div>` : ""}${m.description ? `<div style="color:#334155;font-size:9.5pt">${escHtml(m.description)}</div>` : ""}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
        ` : ""}
        <table class="info-tbl">
          <tr><th style="width:28%">LKPD / Lembar Kerja</th><td>${nl2br(plan.lkpdNotes)}</td></tr>
          <tr><th>Bahan Bacaan / Sumber Belajar</th><td>${nl2br(plan.readingMaterials)}</td></tr>
          <tr><th>Instrumen &amp; Rubrik Penilaian</th><td>${nl2br(plan.rubricNotes)}</td></tr>
        </table>

        <h2 class="sec-title">F. Refleksi Pendidik &amp; Tindak Lanjut</h2>
        <table class="info-tbl">
          <tr><th style="width:28%">Catatan Refleksi Tutor</th><td>${nl2br(plan.reflectionNotes || "Diisi setelah pembelajaran berlangsung untuk evaluasi keterlaksanaan dan perbaikan pertemuan berikutnya.")}</td></tr>
          <tr><th>Program Pengayaan &amp; Remedial</th><td>Pengayaan diberikan kepada warga belajar yang telah melampaui ketercapaian TP melalui proyek lanjutan/studi kasus mandiri; remedial diberikan melalui bimbingan terfokus pada indikator yang belum tuntas.</td></tr>
        </table>

        <table class="sig-tbl">
          <tr>
            <td>
              Mengetahui,<br/>
              ${escHtml(institution.headTitle || "Kepala PKBM")}<br/>
              <div class="sig-space"></div>
              <strong>${escHtml(headName)}</strong><br/>
              ${institution.headNip ? `NIP. ${escHtml(institution.headNip)}` : ""}
            </td>
            <td>
              ${escHtml(institution.city || "Kota")}, ${escHtml(formatDateId(institution.reportDate))}<br/>
              Tutor Pengampu,<br/>
              <div class="sig-space"></div>
              <strong>${escHtml(teacherName)}</strong><br/>
              ${teacher?.nip ? `NIP. ${escHtml(teacher.nip)}` : ""}
            </td>
          </tr>
        </table>
      </section>
    </div>
  `;
}

export function attendanceSheetHtml(ctx: {
  institution: Institution;
  classroom: Classroom;
  subject?: Subject;
  teacher?: Account;
  semester: string;
  students: Student[];
  sessions: AttendanceSession[];
}): string {
  const { institution, classroom, subject, teacher, semester, students, sessions } = ctx;
  const orderedSessions = [...sessions].sort((a, b) => a.date.localeCompare(b.date) || a.meetingNo - b.meetingNo);
  const teacherName = teacher ? formatPersonName(teacher) : "Tutor / Wali Kelas";
  const headName = institution.head || "Kepala PKBM";

  return `
    <div class="doc-wrap">
      ${kopHtml(institution)}
      <div class="doc-heading">
        <h1>Daftar Hadir &amp; Jurnal Pertemuan Warga Belajar</h1>
        <p>${escHtml(classroom.name)} · Paket ${escHtml(classroom.program)} · ${subject ? escHtml(subject.reportName || subject.name) : "Presensi Harian Rombel"} · Semester ${escHtml(semester)}</p>
      </div>

      <h2 class="sec-title">Rekapitulasi Kehadiran (${orderedSessions.length} Pertemuan)</h2>
      <table class="data-tbl">
        <thead>
          <tr>
            <th class="center" style="width:28px">No</th>
            <th>Nama Warga Belajar</th>
            <th style="width:88px">NISN</th>
            ${orderedSessions.map(s => `<th class="center" style="width:32px" title="${escHtml(s.date)}">P${escHtml(s.meetingNo)}<br/><span style="font-size:8pt;font-weight:400">${escHtml(s.date.slice(5))}</span></th>`).join("")}
            <th class="center" style="width:26px">H</th>
            <th class="center" style="width:26px">S</th>
            <th class="center" style="width:26px">I</th>
            <th class="center" style="width:26px">A</th>
            <th class="center" style="width:44px">%</th>
          </tr>
        </thead>
        <tbody>
          ${students.map((st, idx) => {
            let h = 0; let s = 0; let i = 0; let a = 0;
            const cells = orderedSessions.map(ses => {
              const status = ses.records[st.id]?.status || "";
              if (status === "H") h++;
              else if (status === "S") s++;
              else if (status === "I") i++;
              else if (status === "A") a++;
              return `<td class="center"><span class="badge-st st-${escHtml(status)}">${escHtml(status || "—")}</span></td>`;
            }).join("");
            const totalRecorded = h + s + i + a;
            const pct = totalRecorded ? Math.round((h / totalRecorded) * 100) : 0;
            return `
              <tr>
                <td class="center">${idx + 1}</td>
                <td><strong>${escHtml(st.name)}</strong></td>
                <td>${escHtml(st.nisn || "—")}</td>
                ${cells}
                <td class="center"><strong>${h}</strong></td>
                <td class="center">${s}</td>
                <td class="center">${i}</td>
                <td class="center">${a}</td>
                <td class="center"><strong>${totalRecorded ? `${pct}%` : "—"}</strong></td>
              </tr>
            `;
          }).join("")}
        </tbody>
      </table>

      <h2 class="sec-title">Jurnal Pelaksanaan Pertemuan</h2>
      <table class="data-tbl">
        <thead>
          <tr>
            <th class="center" style="width:48px">Pert.</th>
            <th style="width:92px">Tanggal</th>
            <th>Materi / Topik Pembelajaran</th>
            <th class="center" style="width:110px">H / S / I / A</th>
            <th>Catatan</th>
          </tr>
        </thead>
        <tbody>
          ${orderedSessions.length ? orderedSessions.map(ses => {
            const vals = Object.values(ses.records || {});
            const cH = vals.filter(v => v.status === "H").length;
            const cS = vals.filter(v => v.status === "S").length;
            const cI = vals.filter(v => v.status === "I").length;
            const cA = vals.filter(v => v.status === "A").length;
            return `
              <tr>
                <td class="center">Ke-${escHtml(ses.meetingNo)}</td>
                <td>${escHtml(ses.date)}</td>
                <td>${escHtml(ses.topic)}</td>
                <td class="center">${cH} / ${cS} / ${cI} / ${cA}</td>
                <td>${escHtml(ses.notes || "—")}</td>
              </tr>
            `;
          }).join("") : `<tr><td colspan="5" style="text-align:center;color:#64748b">Belum ada catatan pertemuan.</td></tr>`}
        </tbody>
      </table>

      <table class="sig-tbl">
        <tr>
          <td>
            Mengetahui,<br/>
            ${escHtml(institution.headTitle || "Kepala PKBM")}<br/>
            <div class="sig-space"></div>
            <strong>${escHtml(headName)}</strong><br/>
            ${institution.headNip ? `NIP. ${escHtml(institution.headNip)}` : ""}
          </td>
          <td>
            ${escHtml(institution.city || "Kota")}, ${escHtml(formatDateId(institution.reportDate))}<br/>
            ${subject ? "Tutor Pengampu" : "Wali Kelas"},<br/>
            <div class="sig-space"></div>
            <strong>${escHtml(teacherName)}</strong><br/>
            ${teacher?.nip ? `NIP. ${escHtml(teacher.nip)}` : ""}
          </td>
        </tr>
      </table>
    </div>
  `;
}

export function wrapDocumentHtml(bodyHtml: string, title: string, opts: { landscape?: boolean; forWord?: boolean } = {}): string {
  const pageRule = opts.landscape
    ? "@page { size: 297mm 210mm; margin: 14mm 14mm 14mm 14mm; }"
    : "@page { size: 210mm 297mm; margin: 16mm 16mm 16mm 16mm; }";
  const ns = opts.forWord
    ? ' xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"'
    : "";
  return `<!DOCTYPE html>
<html lang="id"${ns}>
<head>
  <meta charset="utf-8" />
  <title>${escHtml(title)}</title>
  <style>${pageRule}\n${DOC_STYLES}</style>
</head>
<body>${bodyHtml}</body>
</html>`;
}
