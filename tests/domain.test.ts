import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { backup, DatabaseSync } from "node:sqlite";
import { createServer } from "node:http";
import { spawnSync } from "node:child_process";
import { all, db, get, put, setSetting, setting, defaultInstitution } from "../src/lib/db";
import { mutate, boot, studentPortalBoot } from "../src/lib/service";
import { buildCleanUsername } from "../src/lib/access";
import { compareSubjectOrder } from "../src/lib/referensi";
import { autoSelectObjectivesForScore, composeCompetencyDescription, gradePredicate, scoreDisplay, validateReport, verifyReport, weightedScore } from "../src/lib/domain";
import { batchPortalKeys, portalKey, portalReports, portalStudent } from "../src/lib/portal";
import { createPdfZipJob, listJobs, readJobZip, retryPdfZipJob } from "../src/lib/jobs";
import { dapodikAction, derivePhase, deriveProgram, gtkEmail, gtkRole, parseSemester, rombelLevel, semesterFromId, sendReport, wsRoot } from "../src/lib/dapodik";
import { legerHtml, paperCss, parsePrintOptions, reportHtml, transcriptHtml } from "../src/lib/printing";
import { accessibleReports, studentTranscriptReports } from "../src/lib/report-access";
import type { Account, Assignment, Classroom, Grade, Homeroom, Report, Student, Subject } from "../src/lib/types";
import { isSameOrigin, publicOrigin, sanitizeHost } from "../src/lib/request";
import { analyzeLearningWithAi, analyzePromotionWithAi, defaultAiConfig, generateObjectivesWithAi, getAiConfig, saveAiConfig } from "../src/lib/ai";

const folder = mkdtempSync(join(tmpdir(), "erapor-test-"));
process.env.DATABASE_PATH = join(folder, "test.sqlite");
const profile = { ...defaultInstitution, name: "PKBM Pengujian", npsn: "12345678", address: "Jalan Pengujian", city: "Bandung", head: "Kepala Uji" };
const admin = put("users", { name: "Admin Uji", email: "admin@test.id", role: "admin" as const, active: true });
const tutor = put("users", { name: "Tutor Uji", email: "tutor@test.id", role: "tutor" as const, active: true });
const otherTutor = put("users", { name: "Tutor Lain", email: "other@test.id", role: "tutor" as const, active: true });
setSetting("institution", profile);
const classroom = mutate(admin, "save", { kind: "classrooms", record: { name: "Paket C 12", program: "C", phase: "F", level: "12", semester: profile.semester, tutorId: "", waliId: admin.id } }) as Classroom;
const student = mutate(admin, "save", { kind: "students", record: { name: "Warga <script>uji</script>", nisn: "0123456789", nis: "01", gender: "P", birthPlace: "", birthDate: "", classroomId: classroom.id, guardian: "" } }) as Student;
const subject = mutate(admin, "save", { kind: "subjects", record: { name: "Matematika", code: "MAT", program: "C", group: "Umum", skk: 4, teacherId: tutor.id, semester: profile.semester } }) as Subject;
let grade: Grade;
let report: Report;

test("urutan acuan paket, fase dan prioritas mapping tersimpan", () => {
  function sorted(program: Subject["program"], phase: string, names: string[]) {
    return names.map(name => ({ ...subject, name, program, order: 0 }))
      .sort((a, b) => compareSubjectOrder(a, b, phase)).map(s => s.name);
  }
  assert.deepEqual(sorted("A", "C", ["Bahasa Inggris", "IPAS", "PJOK"]), ["PJOK", "IPAS", "Bahasa Inggris"]);
  assert.deepEqual(sorted("B", "D", ["PJOK", "IPS", "IPA", "Bahasa Inggris"]), ["IPA", "IPS", "Bahasa Inggris", "PJOK"]);
  assert.deepEqual(sorted("C", "E", ["IPS", "IPA", "Bahasa Inggris"]), ["Bahasa Inggris", "IPA", "IPS"]);
  assert.deepEqual(sorted("C", "F", ["PJOK", "Sejarah", "Bahasa Inggris"]), ["Bahasa Inggris", "Sejarah", "PJOK"]);
  assert.ok(compareSubjectOrder({ ...subject, name: "PJOK", order: 1 }, { ...subject, order: 0 }) < 0);
});

test("origin LAN valid diterima, origin silang dan origin kosong ditolak", () => {
  assert.equal(isSameOrigin(new Request("http://0.0.0.0:5000/api/app", { headers: { origin: "http://localhost:5000", host: "localhost:5000" } })), true);
  assert.equal(isSameOrigin(new Request("http://0.0.0.0:5000/api/app", { headers: { origin: "https://evil.example", host: "localhost:5000" } })), false);
  assert.equal(isSameOrigin(new Request("http://0.0.0.0:5000/api/app", { headers: { host: "localhost:5000" } })), false);
});

test("agregasi sumatif mengecualikan formatif dan mempertahankan nol", () => {
  assert.equal(weightedScore([{ type: "Formatif", weight: 100, score: 100 }, { type: "Sumatif", weight: 1, score: 0 }, { type: "Sumatif", weight: 2, score: 100 }]), 66.67);
  assert.throws(() => weightedScore([{ type: "Sumatif", weight: 1, score: null }]), /belum lengkap/);
  assert.throws(() => weightedScore([{ type: "Sumatif", weight: 0, score: 80 }]), /tidak valid/);
});

test("nilai kosong berbeda dengan nol dan kelengkapan diperiksa", () => {
  assert.equal(scoreDisplay(null), "—");
  assert.equal(scoreDisplay(0), "0");
  const incomplete = validateReport(profile, student, classroom, [subject], [], undefined);
  assert.ok(incomplete.some(i => i.includes("Matematika")));
  grade = mutate(tutor, "save", { kind: "grades", record: { studentId: student.id, subjectId: subject.id, semester: profile.semester, score: 0, description: "Memerlukan pendampingan." } }) as Grade;
  mutate(admin, "save", { kind: "homeroom", record: { studentId: student.id, semester: profile.semester, sick: 0, permitted: 0, absent: 0, note: "Terus berlatih.", extracurricular: "", cocurricular: "", achievement: "", decision: "" } });
  assert.equal(validateReport(profile, student, classroom, [subject], [grade], all<Homeroom>("homeroom")[0]).length, 0);
});
test("otorisasi tutor dan penyaringan data tidak dapat dilewati", () => {
  assert.throws(() => mutate(otherTutor, "save", { kind: "grades", record: { ...grade, score: 90 } }), /penugasan/);
  assert.equal(boot(otherTutor).grades.length, 0);
  assert.equal(boot(tutor).homeroom.length, 0);
  assert.throws(() => mutate(tutor, "institution", { record: profile }), /izin/);
});
test("optimistic concurrency menolak perubahan usang", () => {
  const updated = mutate(tutor, "save", { kind: "grades", record: { ...grade, score: 80 } }) as Grade;
  assert.throws(() => mutate(tutor, "save", { kind: "grades", record: { ...grade, score: 70 } }), /berubah/);
  grade = updated;
});

test("update NIS atomik menolak nomor ganda dan versi usang", () => {
  const other = put("students", { ...student, id: randomUUID(), nisn: "1234512345", nis: "002" });
  const first = { studentId: student.id, version: student.version, nis: "001" };
  const second = { studentId: other.id, version: other.version, nis: "001" };
  assert.throws(() => mutate(admin, "update-nis", { records: [first, second] }), /sudah digunakan/);
  assert.equal(get<Student>("students", student.id)?.version, student.version);
  assert.throws(() => mutate(admin, "update-nis", { records: [{ ...first, version: first.version + 1 }] }), /berubah/);
  db().prepare("DELETE FROM records WHERE kind='students' AND id=?").run(other.id);
});
test("impor satu transaksi membatalkan seluruh batch ketika baris terakhir gagal", () => {
  const original = get<Grade>("grades", grade.id)!;
  assert.throws(() => mutate(tutor, "batch-grades", { records: [{ ...original, score: 95 }, { ...original, score: 120 }] }));
  assert.equal(get<Grade>("grades", grade.id)!.score, 80);
  assert.equal(get<Grade>("grades", grade.id)!.version, original.version);
});
test("impor GTK membuat akun dan penugasan dalam satu transaksi", () => {
  const records = [{ name: "Tutor Impor", email: "impor@test.id", role: "tutor", nip: "1987010123450001", version: 0, assignments: [{ subjectId: subject.id, classroomId: classroom.id }] }];
  const result = mutate(admin, "batch-gtk", { records }) as { created: number; assignments: number };
  assert.equal(result.created, 1);
  assert.equal(result.assignments, 1);
  const imported = boot(admin).users.find(u => u.email === "impor@test.id");
  assert.ok(imported);
  assert.equal(imported.hasPassword, false);
  assert.equal((db().prepare("SELECT count(*) AS n FROM credentials WHERE email=?").get("impor@test.id") as { n: number }).n, 0);
  assert.equal(boot(admin).assignments.length, 1);
  // Impor ulang dengan versi lama ditolak.
  assert.throws(() => mutate(admin, "batch-gtk", { records }), /berubah/);
  // Impor ulang dengan versi benar bersifat idempoten.
  const again = mutate(admin, "batch-gtk", { records: [{ ...records[0], version: 1 }] }) as { created: number; assignments: number };
  assert.equal(again.created, 0);
  assert.equal(again.assignments, 0);
  assert.equal(boot(admin).users.filter(u => u.email === "impor@test.id").length, 1);
  assert.equal(boot(admin).assignments.length, 1);
  // Pasangan rombel-mapel tidak boleh dimiliki dua akun.
  assert.throws(() => mutate(admin, "batch-gtk", { records: [{ name: "Tutor Dua", email: "dua@test.id", role: "tutor", nip: "", version: 0, assignments: [{ subjectId: subject.id, classroomId: classroom.id }] }] }), /dimiliki/);
  // Kegagalan pada baris kedua membatalkan seluruh impor.
  assert.throws(() => mutate(admin, "batch-gtk", { records: [
    { name: "Tutor Baru", email: "baru@test.id", role: "tutor", nip: "", version: 0, assignments: [] },
    { name: "Tutor Gagal", email: "tutor@test.id", role: "tutor", nip: "", version: 999, assignments: [] }
  ] }), /berubah/);
  assert.equal(boot(admin).users.some(u => u.email === "baru@test.id"), false);
  // Hanya admin yang boleh mengimpor GTK.
  assert.throws(() => mutate(tutor, "batch-gtk", { records }), /izin/);
});
test("multi-penugasan tutor per rombel-mapel memberi akses terbatas", () => {
  const classroom2 = mutate(admin, "save", { kind: "classrooms", record: { name: "Paket C 2", program: "C", phase: "F", level: "12", semester: profile.semester, tutorId: "", waliId: "" } }) as Classroom;
  const student2 = mutate(admin, "save", { kind: "students", record: { name: "Warga Dua", nisn: "0123456781", nis: "02", gender: "L", birthPlace: "", birthDate: "", classroomId: classroom2.id, guardian: "" } }) as Student;
  const operator = put("users", { name: "Operator Uji", email: "op@test.id", role: "operator" as const, active: true });
  // Operator tidak boleh mengelola penugasan.
  assert.throws(() => mutate(operator, "save", { kind: "assignments", record: { userId: otherTutor.id, subjectId: subject.id, classroomId: classroom2.id } }), /izin/);
  // Akun non-tutor tidak dapat ditugaskan mengajar.
  assert.throws(() => mutate(admin, "save", { kind: "assignments", record: { userId: operator.id, subjectId: subject.id, classroomId: classroom2.id } }), /akun tutor/);
  // Paket dan semester rombel harus sesuai mapel.
  const classroomA = mutate(admin, "save", { kind: "classrooms", record: { name: "Paket A 6", program: "A", phase: "C", level: "6", semester: profile.semester, tutorId: "", waliId: "" } }) as Classroom;
  assert.throws(() => mutate(admin, "save", { kind: "assignments", record: { userId: otherTutor.id, subjectId: subject.id, classroomId: classroomA.id } }), /Paket dan semester/);
  // Satu tutor untuk satu pasangan rombel-mapel.
  mutate(admin, "save", { kind: "assignments", record: { userId: otherTutor.id, subjectId: subject.id, classroomId: classroom2.id } });
  assert.throws(() => mutate(admin, "save", { kind: "assignments", record: { userId: tutor.id, subjectId: subject.id, classroomId: classroom2.id } }), /sudah ada/);
  // otherTutor dapat menilai di rombel 2, tetapi tetap tidak di rombel 1.
  assert.throws(() => mutate(otherTutor, "save", { kind: "grades", record: { studentId: student.id, subjectId: subject.id, semester: profile.semester, score: 90, description: "Tidak berhak." } }), /penugasan/);
  const grade2 = mutate(otherTutor, "save", { kind: "grades", record: { studentId: student2.id, subjectId: subject.id, semester: profile.semester, score: 75, description: "Cukup." } }) as Grade;
  assert.equal(grade2.score, 75);
  const view = boot(otherTutor);
  assert.ok(view.classrooms.some(c => c.id === classroom2.id));
  assert.ok(view.subjects.some(s => s.id === subject.id));
  assert.equal(view.assignments.length, 1);
  assert.equal(view.grades.length, 1);
  // Hapus penugasan mengembalikan batas akses.
  mutate(admin, "delete", { kind: "assignments", id: view.assignments[0].id });
  assert.throws(() => mutate(otherTutor, "save", { kind: "grades", record: { ...grade2, score: 80 } }), /penugasan/);
  assert.equal(boot(otherTutor).classrooms.some(c => c.id === classroom2.id), false);
});
test("status rapor berurutan, nilai terkunci, snapshot stabil dan HTML aman", () => {
  // Data lengkap langsung diterbitkan tanpa tahap konfirmasi kepala sekolah.
  report = mutate(admin, "submit", { studentId: student.id }) as Report;
  assert.equal(report.status, "PUBLISHED");
  assert.ok(report.publishedAt);
  assert.throws(() => mutate(tutor, "save", { kind: "grades", record: { ...grade, score: 85 } }), /dikunci/);
  report = get<Report>("reports", report.id)!;
  assert.equal(report.status, "PUBLISHED");
  assert.equal(report.checksum, createHash("sha256").update(JSON.stringify(report.snapshot)).digest("hex"));
  const html = reportHtml(report);
  assert.ok(!html.includes("<script>"));
  assert.ok(html.includes("&lt;script&gt;"));
  mutate(admin, "institution", { record: { ...profile, head: "Kepala Baru" } });
  assert.equal(get<Report>("reports", report.id)!.snapshot.institution.head, "Kepala Uji");
});
test("revisi baru mempertahankan arsip dan nilai lama", () => {
  assert.throws(() => mutate(admin, "report", { id: report.id, transition: "revise", reason: "" }), /Alasan/);
  mutate(admin, "report", { id: report.id, transition: "revise", reason: "Perbaikan hasil asesmen" });
  grade = mutate(tutor, "save", { kind: "grades", record: { ...grade, score: 87 } }) as Grade;
  const learner: Account = { ...student, role: "siswa", studentId: student.id, email: "", active: true };
  assert.equal(studentPortalBoot(learner).grades[0].score, 80);
  assert.throws(() => boot(learner), /portal/);
  const revised = mutate(admin, "submit", { studentId: student.id }) as Report;
  assert.equal(revised.revision, 2);
  assert.equal(revised.snapshot.grades[0].score, 87);
  assert.equal(get<Report>("reports", report.id)!.snapshot.grades[0].score, 80);
  assert.throws(() => mutate(admin, "institution", { record: { ...profile, npsn: "87654321" } }), /NPSN/);
});
test("backup dapat dipulihkan dengan arsip utuh dan seluruh sesi diakhiri", async () => {
  db().prepare("INSERT INTO sessions(token, user_id, expires) VALUES(?,?,?)").run("test-token", admin.id, Date.now() + 100000);
  const path = join(folder, "backup.sqlite");
  const destination = join(folder, "restored.sqlite");
  await backup(db(), path);
  const result = spawnSync(process.execPath, ["--import", "tsx", "scripts/restore.ts", path, "--confirm"], { env: { ...process.env, DATABASE_PATH: destination }, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  const restored = new DatabaseSync(destination);
  assert.equal((restored.prepare("SELECT count(*) AS total FROM sessions").get() as { total: number }).total, 0);
  const stored = restored.prepare("SELECT data FROM records WHERE kind='reports' AND id=?").get(report.id) as { data: string };
  assert.equal(JSON.parse(stored.data).checksum, report.checksum);
  restored.close();
});
test("sinkronisasi Web Service Dapodik memakai token Bearer, menyaring semester aktif dan menimpa data", async () => {
  // Pemetaan murni: akar URL, semester_id (dua tafsir tahun), paket/fase dan peran PTK.
  assert.equal(wsRoot("http://localhost:5774"), "http://localhost:5774/WebService");
  assert.equal(wsRoot("http://localhost:5774/WebService/"), "http://localhost:5774/WebService");
  assert.equal(wsRoot("http://localhost:5774/custom"), "http://localhost:5774/custom");
  assert.throws(() => wsRoot("ftp://localhost"), /HTTP/);
  assert.throws(() => wsRoot("http://user:pass@localhost"), /kredensial/);
  const active = parseSemester(profile.semester).label;
  const startYear = Number(active.slice(0, 4));
  const ganjil = active.endsWith("Ganjil");
  const semesterId = `${startYear}${ganjil ? 1 : 2}`;
  const oldSemesterId = `${startYear - 1}${ganjil ? 1 : 2}`;
  assert.equal(semesterFromId(semesterId), active);
  const genap = `${startYear}/${startYear + 1} Genap`;
  assert.equal(semesterFromId(`${startYear}2`), genap);
  assert.notEqual(semesterFromId(`${startYear + 1}2`), genap);
  assert.throws(() => semesterFromId("2026"), /tidak dikenal/);
  assert.throws(() => parseSemester("Ganjil"), /Format semester/);
  assert.equal(rombelLevel({ nama: "KELAS 12", tingkat_pendidikan_id_str: "Tingkatan 6, Kls 12" }), "12");
  assert.equal(rombelLevel({ nama: "KELAS 7", tingkat_pendidikan_id_str: "" }), "7");
  assert.equal(deriveProgram("Paket C Umum", "12"), "C");
  assert.equal(deriveProgram("Kurikulum Paket B Merdeka", "7"), "B");
  assert.equal(deriveProgram("KELAS 11", "11"), "C");
  assert.equal(derivePhase("A", "5"), "C");
  assert.equal(derivePhase("B", "7"), "D");
  assert.equal(derivePhase("C", "12"), "F");
  assert.equal(gtkRole("Guru"), "tutor");
  assert.equal(gtkRole("Kepala Sekolah"), "kepala");
  assert.equal(gtkRole("Tenaga Kependidikan"), "operator");
  assert.ok(gtkEmail({ nik: "187100000001" }, "ptk-1").endsWith("@dapodik.invalid"));

  // Fixture meniru bentuk Web Service Dapodik yang diverifikasi langsung terhadap
  // layanan berjalan: envelope {results,id,start,limit,rows}, rows objek tunggal untuk
  // getSekolah, parameter semester_id diabaikan server, galat sebagai HTTP 200 berisi
  // blok status internal.
  const sekolah = { sekolah_id: "sekolah-1", nama: "PKBM Dapodik", npsn: "12345678", alamat_jalan: "Jalan Pengujian", kecamatan: "Kec. Coblong", kabupaten_kota: "Kab. Bandung", provinsi: "Prov. Jawa Barat" };
  const rombel = [
    { rombongan_belajar_id: "rb-b", nama: "KELAS 7", tingkat_pendidikan_id: "37", tingkat_pendidikan_id_str: "Tingkatan 3, Kls 7", semester_id: semesterId, jenis_rombel_str: "Kelas", kurikulum_id_str: "Kurikulum Paket B Merdeka", jurusan_id: "PKBM005", jurusan_id_str: "Paket B", ptk_id: "ptk-1", ptk_id_str: "Rest Guru", anggota_rombel: [{ anggota_rombel_id: "ab-1", peserta_didik_id: "pd-1" }], pembelajaran: [
      { pembelajaran_id: "pl-1", mata_pelajaran_id: "101", nama_mata_pelajaran: "Bahasa Indonesia", ptk_id: "ptk-1", jam_mengajar_per_minggu: 4, status_di_kurikulum: "Aktif", induk_pembelajaran_id: "" },
      { pembelajaran_id: "pl-2", mata_pelajaran_id: "102", nama_mata_pelajaran: "Matematika", ptk_id: "ptk-1", jam_mengajar_per_minggu: 4, status_di_kurikulum: "Aktif", induk_pembelajaran_id: "" }
    ] },
    { rombongan_belajar_id: "rb-c", nama: "KELAS 12", tingkat_pendidikan_id: "46", tingkat_pendidikan_id_str: "Tingkatan 6, Kls 12", semester_id: semesterId, jenis_rombel_str: "Kelas", kurikulum_id_str: "Kurikulum Paket C Merdeka", jurusan_id: "PKBM006", jurusan_id_str: "Paket C Umum", ptk_id: "ptk-2", ptk_id_str: "Rest Kepala", pembelajaran: [
      { pembelajaran_id: "pl-3", mata_pelajaran_id: "103", nama_mata_pelajaran: "Pemberdayaan", ptk_id: "ptk-2", jam_mengajar_per_minggu: 6, status_di_kurikulum: "Aktif", induk_pembelajaran_id: "" }
    ] },
    { rombongan_belajar_id: "rb-old", nama: "KELAS 9", tingkat_pendidikan_id: "38", tingkat_pendidikan_id_str: "Tingkatan 4, Kls 9", semester_id: oldSemesterId, jenis_rombel_str: "Kelas", kurikulum_id_str: "Kurikulum Paket B Merdeka", jurusan_id: "PKBM005", jurusan_id_str: "Paket B", ptk_id: "ptk-1", ptk_id_str: "Rest Guru", pembelajaran: [
      { pembelajaran_id: "pl-4", mata_pelajaran_id: "101", nama_mata_pelajaran: "Bahasa Indonesia", ptk_id: "ptk-1", jam_mengajar_per_minggu: 4, status_di_kurikulum: "Aktif", induk_pembelajaran_id: "" }
    ] }
  ];
  // getNilai?table=ekskul: baris semester lain dan anggota di luar rombel tersaring
  // pada mode semester; baris tanpa ID memakai sidik jari isi agar tetap tersimpan.
  const ekskul = [
    { nilai_ekstrakurikuler_id: "eks-1", ekstrakurikuler_id: "ek-1", anggota_rombel_id: "ab-1", rombongan_belajar_id: "rb-b", semester_id: semesterId, nama_ekskul: "Pramuka", nilai: 90, deskripsi_ekskul: "Aktif" },
    { nilai_ekstrakurikuler_id: "eks-2", anggota_rombel_id: "ab-lain", rombongan_belajar_id: "rb-x", semester_id: semesterId, nama_ekskul: "Di Luar Rombel" },
    { nilai_ekstrakurikuler_id: "eks-3", anggota_rombel_id: "ab-1", semester_id: oldSemesterId, nama_ekskul: "Semester Lama" },
    { nama_ekskul: "Tanpa Relasi" }
  ];
  const siswa = [
    { peserta_didik_id: "pd-1", nama: "Siswa Satu", nisn: "0012345678", nipd: "001", jenis_kelamin: "L", tempat_lahir: "Bandung", tanggal_lahir: "2008-02-02", nama_ayah: "Ayah Satu", nama_wali: "", rombongan_belajar_id: "rb-b", nama_rombel: "KELAS 7", semester_id: semesterId, nik: "187100000001" },
    { peserta_didik_id: "pd-2", nama: "Siswa Dua", nisn: "0012345679", nipd: "002", jenis_kelamin: "P", tempat_lahir: "Bandung", tanggal_lahir: "2008-03-03", nama_ayah: "", nama_wali: "Wali Dua", rombongan_belajar_id: "rb-b", nama_rombel: "KELAS 7", semester_id: semesterId, nik: "187100000002" },
    { peserta_didik_id: "pd-3", nama: "Siswa Tiga", nisn: "0012345680", nipd: "", jenis_kelamin: "L", tempat_lahir: "Belitung", tanggal_lahir: "2012-05-05", nama_ayah: "Ayah Tiga", nama_wali: "", rombongan_belajar_id: "rb-c", nama_rombel: "KELAS 12", semester_id: semesterId, nik: "187100000003" },
    { peserta_didik_id: "pd-4", nama: "Siswa Semester Lama", nisn: "0012345681", nipd: "", jenis_kelamin: "L", tempat_lahir: "Bandung", tanggal_lahir: "2007-04-04", nama_ayah: "Ayah Empat", nama_wali: "", rombongan_belajar_id: "rb-old", nama_rombel: "KELAS 9", semester_id: oldSemesterId, nik: "187100000004" },
    { peserta_didik_id: "pd-5", nama: "Siswa Tanpa Rombel", nisn: "0012345682", nipd: "", jenis_kelamin: "P", tempat_lahir: "Bandung", tanggal_lahir: "2010-06-06", nama_ayah: "", nama_wali: "", rombongan_belajar_id: "", nama_rombel: "", semester_id: semesterId, nik: "187100000005" }
  ];
  const ptk = [
    { ptk_id: "ptk-1", nama: "Rest Guru", nik: "187200000001", nuptk: "30000000001", nip: "", jenis_ptk_id_str: "Guru", jabatan_ptk_id_str: "Tutor", tahun_ajaran_id: "2026" },
    { ptk_id: "ptk-2", nama: "Rest Kepala", nik: "187200000002", nuptk: "", nip: "198001012005011001", jenis_ptk_id_str: "Kepala Sekolah", jabatan_ptk_id_str: "Kepala Sekolah", tahun_ajaran_id: "2026" },
    { ptk_id: "ptk-3", nama: "Rest Tendik", nik: "187200000003", nuptk: "30000000003", nip: "", jenis_ptk_id_str: "Tenaga Kependidikan", jabatan_ptk_id_str: "Tenaga Administrasi Sekolah", tahun_ajaran_id: "2026" }
  ];
  const failure = (message: string) => `HTTP/1.0 403 Forbidden\r\nCache-Control: no-cache\r\nDate: Wed, 09 Dec 2026 00:00:00 GMT\r\n\r\n${JSON.stringify({ success: false, http_code: 403, status_code: "Forbidden", message })}`;
  let failEkskul = false;
  const server = createServer((req, res) => {
    res.setHeader("Content-Type", "text/html");
    const url = new URL(req.url || "/", "http://localhost");
    if (req.headers.authorization !== "Bearer token-uji") { res.end(failure("Aplikasi tidak terdaftar pada Web Service Dapodik")); return; }
    if (!url.searchParams.get("npsn")) { res.end(failure("Parameter NPSN harap diisi")); return; }
    // Parameter semester_id, start dan limit diterima tetapi diabaikan: seluruh baris
    // selalu dikembalikan, sehingga penyaringan semester dilakukan di sisi klien.
    let rows: unknown = [];
    if (url.pathname === "/WebService/getSekolah") rows = sekolah;
    else if (url.pathname === "/WebService/getRombonganBelajar") rows = rombel;
    else if (url.pathname === "/WebService/getPesertaDidik") rows = siswa;
    else if (url.pathname === "/WebService/getGtk") rows = ptk;
    else if (url.pathname === "/WebService/getNilai" && url.searchParams.get("table") === "ekskul") {
      if (failEkskul) { res.end(failure("Endpoint tidak ditemukan")); return; }
      rows = ekskul;
    }
    else { res.end(failure("Endpoint tidak ditemukan")); return; }
    res.end(JSON.stringify({ results: Array.isArray(rows) ? rows.length : 1, id: "id", start: 0, limit: 20, rows }));
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const config = { url: origin, npsn: "12345678" };
  try {
    // Token salah ditolak dengan pesan galat Web Service (bukan kode status).
    await assert.rejects(dapodikAction(admin, "stage", { ...config, token: "token-salah", mode: "semester" }), /tidak terdaftar/);
    // NPSN berbeda dari NPSN PKBM ditolak sebelum permintaan jaringan.
    await assert.rejects(dapodikAction(admin, "stage", { ...config, npsn: "99999999", token: "token-uji", mode: "semester" }), /berbeda/);
    // Token disimpan lebih dulu sehingga tes koneksi memakai isian terbaru.
    await dapodikAction(admin, "test", { ...config, token: "token-uji", mode: "test" });
    assert.equal(setting<string>("dapodikToken", ""), "token-uji");
    const stored = setting<Record<string, unknown>>("connection", {});
    assert.equal(JSON.stringify(stored).includes("token-uji"), false);
    assert.equal(JSON.stringify(boot(admin)).includes("token-uji"), false);
    assert.equal(stored.hasToken, true);
    assert.equal(stored.mode, "test");

    // Mode semester: hanya rombel dan warga belajar semester aktif yang ikut;
    // parameter semester_id diabaikan server sehingga penyaringan terjadi di klien.
    await dapodikAction(admin, "stage", { ...config, token: "token-uji", mode: "semester" });
    const stage = setting<{ id: string; counts: Record<string, number>; warnings?: string[]; payload: { classrooms: { name: string; program: string; phase: string; level: string; semester: string }[]; lessons: { id: string; classroomId: string; subjectCode: string; subjectName: string }[]; eks: { id: string; name: string; score: string }[] } } | null>("stage", null);
    assert.ok(stage);
    assert.deepEqual(stage!.counts, { classrooms: 2, students: 3, gtk: 3, lessons: 3, eks: 2 });
    assert.match(stage!.warnings!.join(" "), /Identitas pelengkap belum lengkap/);
    // Pembelajaran ikut ditarik dari relasi rombel; ekskul tersaring per semester dan
    // keanggotaan rombel, baris tanpa relasi tetap ikut dengan sidik jari isi.
    assert.deepEqual(stage!.payload.lessons.map(l => l.subjectCode), ["101", "102", "103"]);
    assert.equal(stage!.payload.lessons[0].classroomId, "rb-b");
    assert.equal(stage!.payload.lessons[0].subjectName, "Bahasa Indonesia");
    assert.deepEqual(stage!.payload.eks.map(e => e.name).sort(), ["Pramuka", "Tanpa Relasi"]);
    assert.equal(stage!.payload.eks.find(e => e.name === "Pramuka")!.score, "90");
    assert.equal(stage!.payload.eks.find(e => e.name === "Tanpa Relasi")!.id.length, 40);
    const rombelB = stage!.payload.classrooms.find(c => c.name === "KELAS 7")!;
    assert.equal(rombelB.program, "B");
    assert.equal(rombelB.phase, "D");
    assert.equal(rombelB.level, "7");
    assert.equal(rombelB.semester, active);
    const rombelC = stage!.payload.classrooms.find(c => c.name === "KELAS 12")!;
    assert.equal(rombelC.program, "C");
    assert.equal(rombelC.phase, "F");

    const committed = await dapodikAction(admin, "commit", { stageId: stage!.id }) as { gtk: { created: number; updated: number } };
    assert.equal(committed.gtk.created, 3);
    // Pembelajaran dan ekskul hasil penarikan tersimpan; cakupan terakhir tercatat.
    assert.equal(setting<unknown[]>("dapodikLessons", []).length, 3);
    assert.equal(setting<unknown[]>("dapodikEkskul", []).length, 2);
    assert.deepEqual(boot(admin).extracurricularCatalog, ["Pramuka"]);
    assert.deepEqual(boot(admin).extracurricularResults, [{ studentId: "dapodik:pd-1", name: "Pramuka", score: "90", description: "Aktif" }]);
    assert.deepEqual(boot(admin).connection.lastCounts, { classrooms: 2, students: 3, gtk: 3, lessons: 3, eks: 2 });
    const synced = boot(admin);
    assert.equal(synced.students.filter(s => s.source === "dapodik").length, 3);
    assert.equal(synced.classrooms.filter(c => c.source === "dapodik").length, 2);
    // Profil PKBM menurut data sekolah & GTK Dapodik (termasuk kepala sekolah, NIP, dan kota/kabupaten).
    assert.equal(synced.institution.name, "PKBM Dapodik");
    assert.equal(synced.institution.address, "Jalan Pengujian");
    assert.equal(synced.institution.province, "Prov. Jawa Barat");
    assert.equal(synced.institution.city, "Kab. Bandung");
    assert.equal(synced.institution.head, "Rest Kepala");
    assert.equal(synced.institution.headNip, "198001012005011001");
    // Mata pelajaran & penugasan ikut diselaraskan dari pembelajaran rombel Dapodik.
    const syncedSubjs = synced.subjects.filter(s => s.source === "dapodik");
    assert.equal(syncedSubjs.length, 3);
    assert.equal(syncedSubjs.find(s => s.dapodikId === "103")?.group, "Pemberdayaan");
    assert.equal(syncedSubjs.find(s => s.dapodikId === "101")?.name, "Bahasa Indonesia");
    // Aksi sinkronkan profil & mapel langsung dari Dapodik berjalan idempoten.
    await dapodikAction(admin, "sync-profile", {});
    await dapodikAction(admin, "sync-subjects", {});
    assert.equal(boot(admin).subjects.filter(s => s.source === "dapodik").length, 3);
    // Wali rombel ditautkan ke akun GTK yang berasal dari ptk_id rombel.
    const waliId = synced.classrooms.find(c => c.name === "KELAS 7")!.waliId;
    assert.equal(synced.users.find(u => u.id === waliId)?.name, "Rest Guru");
    const gtkUsers = synced.users.filter(u => u.email.endsWith("@dapodik.invalid"));
    assert.equal(gtkUsers.length, 3);
    assert.equal(gtkUsers.every(u => !u.hasPassword), true);
    assert.equal(gtkUsers.find(u => u.name === "Rest Guru")!.role, "tutor");
    assert.equal(gtkUsers.find(u => u.name === "Rest Kepala")!.role, "kepala");
    assert.equal(gtkUsers.find(u => u.name === "Rest Tendik")!.role, "operator");
    for (const user of gtkUsers) assert.equal((db().prepare("SELECT count(*) AS n FROM credentials WHERE email=?").get(user.email) as { n: number }).n, 0);

    // Perubahan pada data tersinkron DITIMPA oleh sinkronisasi berikutnya.
    // (Identitas sumber Dapodik memang tidak boleh disunting lewat form — lihat
    // saveRecord — sehingga perubahan disiapkan langsung lewat penyimpanan.)
    const target = synced.students.find(s => s.nisn === "0012345678")!;
    put("students", { ...target, name: "Diubah Lokal" });
    assert.equal(boot(admin).students.find(s => s.id === target.id)!.name, "Diubah Lokal");
    await dapodikAction(admin, "stage", {});
    const stage2 = setting<{ id: string } | null>("stage", null);
    const diff = boot(admin).staged?.diff;
    assert.ok(diff);
    assert.equal(diff!.updatedCount >= 1, true);
    assert.ok(diff!.items.some(i => i.entity === "students" && i.status === "updated" && i.changes?.some(c => c.before === "Diubah Lokal" && c.after === "Siswa Satu")));
    await dapodikAction(admin, "commit", { stageId: stage2!.id });
    const overwritten = boot(admin);
    assert.equal(overwritten.students.find(s => s.id === target.id)!.name, "Siswa Satu");
    assert.equal(overwritten.students.filter(s => s.source === "dapodik").length, 3);
    assert.equal(overwritten.classrooms.filter(c => c.source === "dapodik").length, 2);
    assert.equal(overwritten.users.filter(u => u.email.endsWith("@dapodik.invalid")).length, 3);

    // Mode semua data: semester lain ikut serta, warga belajar tanpa rombel dihitung.
    await dapodikAction(admin, "stage", { mode: "all" });
    const stageAll = setting<{ counts: Record<string, number> } | null>("stage", null);
    assert.deepEqual(stageAll!.counts, { classrooms: 3, students: 4, gtk: 3, lessons: 4, eks: 4, skipped: 1 });

    // Kegagalan menarik ekskul tidak menggagalkan penarikan inti: kegagalannya
    // dicatat sebagai peringatan jujur, bukan data karangan.
    failEkskul = true;
    await dapodikAction(admin, "stage", { mode: "semester" });
    const stageWarn = setting<{ counts: Record<string, number>; warnings?: string[] } | null>("stage", null);
    assert.equal(stageWarn!.counts.eks, 0);
    assert.equal(stageWarn!.warnings?.length, 2);
    assert.match(stageWarn!.warnings![0], /Ekstrakurikuler tidak dapat ditarik/);
    failEkskul = false;

    // Operator dapat menarik data tetapi tidak dapat menyinkronkan GTK.
    const operator = put("users", { name: "Operator Sinkron", email: "op-sync@test.id", role: "operator" as const, active: true });
    await dapodikAction(operator, "stage", { mode: "semester" });
    const operatorStage = setting<{ id: string } | null>("stage", null);
    await assert.rejects(dapodikAction(operator, "commit", { stageId: operatorStage!.id }), /izin/);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(e => e ? reject(e) : resolve()));
  }
});
test("pengiriman pratinjau, kegagalan parsial dan konfirmasi ulang memakai identitas stabil", async () => {
  const groupId = randomUUID(), pupilId = randomUUID(), memberId = randomUUID(), updater = randomUUID();
  const lessons = ["101","102"].map(code => ({ pembelajaran_id: randomUUID(), mata_pelajaran_id: code }));
  const snapshot = { ...report.snapshot, institution: profile, student: { ...student,id:`dapodik:${pupilId}`,source:"dapodik" }, classroom: { ...classroom,id:`dapodik:${groupId}`,source:"dapodik" }, grades: lessons.map((lesson,i) => ({ ...grade, subject:{ ...subject,dapodikId:lesson.mata_pelajaran_id },score:i*88 })) };
  const record = put("reports",{ ...report,id:randomUUID(),studentId:snapshot.student.id,snapshot,publishedAt:new Date().toISOString(),status:"PUBLISHED",checksum:createHash("sha256").update(JSON.stringify(snapshot)).digest("hex") });
  const matev: Record<string,unknown>[] = [], values: Record<string,unknown>[] = [];
  const ws = createServer(async (req,res) => {
    const url = new URL(req.url!, "http://localhost");
    assert.equal(req.headers.authorization,"Bearer token-fixture");
    const endpoints: Record<string,unknown> = {
      getSekolah:{ npsn:profile.npsn }, getPengguna:[{ username:admin.email,pengguna_id:updater }],
      getRombonganBelajar:[{ rombongan_belajar_id:groupId,semester_id:"20261",anggota_rombel:[{ peserta_didik_id:pupilId,anggota_rombel_id:memberId }],pembelajaran:lessons }],
      getMatevNilai:matev, getMataPelajaran:[{ mata_pelajaran_id:101,nama:"Mapel uji",jurusan_id:"PKBM" }]
    };
    const endpoint = url.pathname.split("/").pop()!;
    if (req.method === "GET") { res.end(JSON.stringify({rows:endpoints[endpoint]})); return; }
    let text = ""; for await (const chunk of req) text += chunk;
    const body = JSON.parse(text);
    if (endpoint === "postMatevRapor") matev.push(body);
    else {
      assert.equal(endpoint,"postNilai"); assert.equal(url.searchParams.get("table"),"rapor");
      assert.equal(body.updater_id,updater); assert.equal(body.anggota_rombel_id,memberId);
      values.push(body);
    }
    res.end(JSON.stringify({success:!(endpoint === "postNilai" && values.length === 2)}));
  });
  await new Promise<void>(resolve => ws.listen(0,"127.0.0.1",resolve));
  try {
    setSetting("dapodikToken","token-fixture");
    setSetting("connection",{ url:`http://127.0.0.1:${(ws.address() as {port:number}).port}/WebService`,npsn:profile.npsn });
    await dapodikAction(admin,"dictionary",{});
    assert.deepEqual(setting("dictionary",[]),[{ code:"101",name:"Mapel uji",program:"PKBM" }]);
    await assert.rejects(sendReport(tutor,record.id),/izin/);
    const preview = await sendReport(admin,record.id);
    assert.equal(values.length,0);
    await assert.rejects(sendReport(admin,record.id,"usang"),/berubah/);
    await assert.rejects(sendReport(admin,record.id,preview.confirmation),/1\/2/);
    assert.equal(values[0].nilai_kognitif_angka,0);
    assert.equal((await sendReport(admin,record.id,preview.confirmation)).acknowledged,2);
    assert.equal(values[1].nilai_id,values[2].nilai_id);
    await sendReport(admin,record.id,preview.confirmation);
    assert.equal(values.length,3); assert.equal(matev.length,2);
  } finally { await new Promise<void>(resolve => ws.close(() => resolve())); }
});
test("trace olah nilai dipertahankan saat deskripsi disunting dan dihapus saat skor diubah manual", () => {
  const cls = mutate(admin, "save", { kind: "classrooms", record: { name: "Paket B Trace", program: "B", phase: "D", level: "8", semester: profile.semester, tutorId: "", waliId: "" } }) as Classroom;
  const st = mutate(admin, "save", { kind: "students", record: { name: "Siswa Trace", nisn: "0999888777", nis: "99", gender: "L", birthPlace: "", birthDate: "", classroomId: cls.id, guardian: "" } }) as Student;
  const subj = mutate(admin, "save", { kind: "subjects", record: { name: "IPA", code: "IPA-TR", program: "B", group: "Umum", skk: 4, teacherId: tutor.id, semester: profile.semester } }) as Subject;
  const a1 = mutate(tutor, "save", { kind: "assessments", record: { name: "Sumatif 1", classroomId: cls.id, subjectId: subj.id, objectiveId: "", type: "Sumatif", weight: 1, date: "2026-10-01" } }) as { id: string };
  const a2 = mutate(tutor, "save", { kind: "assessments", record: { name: "Sumatif 2", classroomId: cls.id, subjectId: subj.id, objectiveId: "", type: "Sumatif", weight: 2, date: "2026-11-01" } }) as { id: string };
  mutate(tutor, "save", { kind: "assessmentScores", record: { assessmentId: a1.id, studentId: st.id, score: 60, feedback: "Baik" } });
  mutate(tutor, "save", { kind: "assessmentScores", record: { assessmentId: a2.id, studentId: st.id, score: 90, feedback: "Sangat baik" } });
  mutate(tutor, "calculate", { classroomId: cls.id, subjectId: subj.id });
  const calculated = boot(tutor).grades.find(g => g.studentId === st.id && g.subjectId === subj.id)!;
  assert.equal(calculated.score, 80);
  assert.equal(calculated.version, 1);
  assert.equal(calculated.calculation?.formula, "weighted-sumative-v1");
  assert.equal(calculated.calculation?.inputs.length, 2);
  // Sunting deskripsi mempertahankan trace perhitungan.
  const withDesc = mutate(tutor, "save", { kind: "grades", record: { ...calculated, description: "Menguasai konsep IPA dengan baik." } }) as Grade;
  assert.equal(withDesc.calculation?.formula, "weighted-sumative-v1");
  // Ubah nilai secara manual menghapus trace olah otomatis.
  const manual = mutate(tutor, "save", { kind: "grades", record: { ...withDesc, score: 85 } }) as Grade;
  assert.equal(manual.calculation, undefined);
});
test("versi referensi kurikulum, rubrik kokurikuler, revisi, portal, dan verifikasi QR", () => {
  mutate(admin, "curriculum-version", { title: "Keputusan BSKAP", edition: "2025.1", program: "C", source: "BSKAP 2025", content: "Acuan Fase F" });
  assert.throws(() => mutate(admin, "curriculum-version", { title: "Keputusan BSKAP", edition: "2025.1", program: "C", source: "BSKAP 2025", content: "Duplikat" }), /tersimpan/);
  const ver = boot(admin).curriculumVersions.find(v => v.edition === "2025.1")!;
  const obj = mutate(tutor, "save", { kind: "objectives", record: { subjectId: subject.id, code: "TP-VER", description: "Menganalisis fungsi.", criterion: "Tepat", experience: "Mengaplikasi", curriculumVersionId: ver.id } }) as { reference?: string };
  assert.match(obj.reference || "", /2025\.1/);
  // Rapor revisi 2 sudah terbit langsung; buka revisi 3 untuk menguji rubrik & alasan revisi.
  const pending = all<Report>("reports").filter(r => r.studentId === student.id).sort((a, b) => b.revision - a.revision)[0];
  assert.equal(pending.status, "PUBLISHED");
  mutate(admin, "report", { id: pending.id, transition: "revise", reason: "Lengkapi rubrik dimensi profil lulusan" });
  assert.equal(boot(admin).revisions?.[student.id], "Lengkapi rubrik dimensi profil lulusan");
  // Rubrik 8 dimensi dicetak dan di-escape pada rapor HTML.
  const currentHome = all<Homeroom>("homeroom").find(h => h.studentId === student.id)!;
  mutate(admin, "save", { kind: "homeroom", record: { ...currentHome, rubric: { "Keimanan dan ketakwaan terhadap Tuhan Yang Maha Esa": "Mandiri", "Penalaran kritis": "Konsisten" } } });
  // Aktifkan fitur kokurikuler agar data kokurikuler/rubrik dicetak (data lama tidak dicetak saat fitur nonaktif).
  const instNow = setting<typeof profile>("institution", profile);
  mutate(admin, "institution", { record: { ...instNow, enableCocurricularPrograms: true } });
  // Lengkapi nilai untuk mapel Paket C hasil sinkronisasi Dapodik sebelum pengajuan revisi 3.
  for (const s of all<Subject>("subjects").filter(x => x.program === classroom.program && x.semester === profile.semester)) {
    if (!all<Grade>("grades").some(g => g.studentId === student.id && g.subjectId === s.id && g.semester === profile.semester)) {
      put("assignments", { classroomId: classroom.id, subjectId: s.id, userId: tutor.id });
      mutate(tutor, "save", { kind: "grades", record: { studentId: student.id, subjectId: s.id, semester: profile.semester, score: 82, description: "Aktif berpartisipasi." } });
    }
  }
  const resubmitted = mutate(admin, "submit", { studentId: student.id }) as Report;
  assert.equal(boot(admin).revisions?.[student.id], undefined);
  assert.equal(resubmitted.status, "PUBLISHED");
  const latest = get<Report>("reports", resubmitted.id)!;
  assert.match(reportHtml(latest), /Keimanan dan ketakwaan terhadap Tuhan Yang Maha Esa/);
  assert.match(reportHtml(latest, { qrCode: true }), /QR verifikasi rapor/);
  for (const group of ["Pemberdayaan", "Keterampilan"] as const) {
    const sample = structuredClone(latest);
    const grade = sample.snapshot.grades[0];
    sample.snapshot.grades = [grade];
    grade.subject = { ...grade.subject, name: group, reportName: group, group };
    grade.description = "Mampu menyusun rencana. Mampu menyusun rencana.";
    sample.snapshot.homeroom.cocurricular = `Melalui kegiatan kokurikuler "${group}", peserta aktif. Mampu menyusun rencana. Memerlukan bimbingan saat evaluasi.`;
    const html = reportHtml(sample, { kmFormat: true });
    const cells = [...html.matchAll(/<td class="description">([\s\S]*?)<\/td>/g)].map(m => m[1]);
    const subjectCell = cells[0] || "";
    // Capaian kompetensi dicetak persis seperti yang ditulis tutor: kalimat berulang
    // tetap utuh dan narasi wali tidak lagi menimpa sel milik mata pelajaran.
    assert.equal(subjectCell.match(/Mampu menyusun rencana/g)?.length, 2);
    assert.ok(!subjectCell.includes("Memerlukan bimbingan saat evaluasi"));
    const cocurricularCell = cells.find(c => c.includes("Memerlukan bimbingan saat evaluasi")) || "";
    assert.match(cocurricularCell, /Melalui kegiatan kokurikuler/);
    assert.match(html, /<td>Kokurikuler /);
  }
  // Verifikasi QR menolak checksum salah atau snapshot yang dimodifikasi.
  assert.equal(verifyReport(latest, latest.checksum), true);
  assert.equal(verifyReport(latest, "0".repeat(64)), false);
  assert.equal(verifyReport({ ...latest, snapshot: { ...latest.snapshot, waliName: "Diubah" } }, latest.checksum), false);
  // Portal warga belajar: hanya admin, akses hanya rapor terbit terbaru, dan dapat dicabut.
  assert.throws(() => portalKey(tutor, student.id, false), /izin/);
  const key = portalKey(admin, student.id, false);
  assert.ok(key.length >= 20);
  assert.equal(boot(admin).portalKeys?.[student.id] ? true : false, true);
  const found = portalStudent(key);
  assert.equal(found?.id, student.id);
  const portalList = portalReports(found!);
  assert.equal(portalList.length, 1);
  assert.equal(portalList[0].id, latest.id);
  portalKey(admin, student.id, true);
  assert.equal(portalStudent(key), undefined);
});
test("antrean persisten ZIP PDF massal mendukung progres, kegagalan, retry dan otorisasi", async () => {
  await assert.rejects(createPdfZipJob(tutor, { docType: "report" }, { immediate: true }), /Tutor/);
  let failOnce = true;
  const mockRenderer = async (reports: Report[], _docType: string, onProgress: (done: number) => void) => {
    if (failOnce) { failOnce = false; throw new Error("Render gagal sementara"); }
    const out: Record<string, Uint8Array> = {};
    reports.forEach((r, idx) => {
      out[`rapor-${idx + 1}.pdf`] = new TextEncoder().encode(`%PDF-1.4 ${r.id}`);
      onProgress(idx + 1);
    });
    return out;
  };
  const failed = await createPdfZipJob(admin, { docType: "report" }, { immediate: true, renderer: mockRenderer });
  assert.equal(failed.status, "failed");
  assert.match(failed.error || "", /Render gagal sementara/);
  const retried = await retryPdfZipJob(admin, failed.id, { immediate: true, renderer: mockRenderer });
  assert.equal(retried.status, "done");
  assert.equal(retried.progress, retried.total);
  assert.ok(listJobs(admin).some(j => j.id === retried.id && j.status === "done"));
  const archive = readJobZip(admin, retried.id);
  assert.equal(archive.bytes[0], 0x50); // 'P'
  assert.equal(archive.bytes[1], 0x4b); // 'K'
  assert.throws(() => readJobZip(tutor, retried.id), /Tutor/);
});
test("transkrip lintas semester, kertas F4, dan status konfirmasi kiriman Dapodik", () => {
  assert.throws(() => studentTranscriptReports(tutor, student.id), /Tutor/);
  const list = studentTranscriptReports(admin, student.id);
  assert.equal(list.length, 1);
  assert.equal(list[0].status, "PUBLISHED");
  const html = transcriptHtml(list);
  assert.match(html, /TRANSKRIP NILAI LINTAS SEMESTER/);
  assert.match(html, /10 SKK/);
  assert.match(html, /Rest Kepala/);
  assert.match(html, /Kab\. Bandung/);
  assert.ok(!html.includes("<script>"));
  assert.match(paperCss("f4"), /215mm 330mm/);
  assert.match(paperCss("a4"), /size:A4/);
  // Pastikan sentReceipts tercatat untuk rapor yang sudah terkonfirmasi Dapodik.
  const receipts = boot(admin).sentReceipts || {};
  assert.ok(Object.values(receipts).some(r => r.sent === 2 && r.total === 2));
});
test("alur e-Rapor SMA/SMP/SD: batch TP, checklist TP nilai, hapus draft, batch wali kelas, dan pengajuan/terbit massal", () => {
  const desc = composeCompetencyDescription("Bahasa Indonesia", ["Peserta didik dapat menganalisis teks eksposisi"], ["menyusun paragraf argumentasi."], 88);
  assert.equal(desc, "Pada Bahasa Indonesia, menganalisis teks eksposisi sudah dikuasai dengan sangat baik, sedangkan menyusun paragraf argumentasi masih perlu pendampingan dan latihan berulang.");
  // Ragam kalimat berbeda untuk tiap kombinasi TP agar catatan tidak terdengar seperti templat berulang.
  assert.equal(
    composeCompetencyDescription("Matematika", ["memecahkan masalah kontekstual"], [], 92),
    "Menunjukkan penguasaan yang sangat baik dan mendalam pada Matematika, khususnya dalam memecahkan masalah kontekstual."
  );
  assert.equal(
    composeCompetencyDescription("Matematika", [], ["menginterpretsikan grafik"], 78),
    "Pada Matematika, masih memerlukan pendampingan dan latihan bertahap untuk menginterpretsikan grafik."
  );
  assert.equal(
    composeCompetencyDescription("Bahasa Inggris", [], [], 90),
    "Menunjukkan penguasaan yang sangat baik dan konsisten pada seluruh kompetensi Bahasa Inggris."
  );

  const waliAlur = put("users", { name: "Wali Alur", email: "wali-alur@test.id", role: "wali" as const, active: true });
  const kepalaAlur = put("users", { name: "Kepala Alur", email: "kepala-alur@test.id", role: "kepala" as const, active: true });
  const sem = setting<typeof profile>("institution", profile).semester;
  const cls = mutate(admin, "save", { kind: "classrooms", record: { name: "Paket C Alur", program: "C", phase: "E", level: "10", semester: sem, tutorId: tutor.id, waliId: waliAlur.id } }) as Classroom;
  const st1 = mutate(admin, "save", { kind: "students", record: { name: "Warga Alur 1", nisn: "0099887761", nis: "A1", gender: "L", birthPlace: "Bandung", birthDate: "2008-01-01", classroomId: cls.id, guardian: "Wali 1" } }) as Student;
  const st2 = mutate(admin, "save", { kind: "students", record: { name: "Warga Alur 2", nisn: "0099887762", nis: "A2", gender: "P", birthPlace: "Bandung", birthDate: "2008-02-02", classroomId: cls.id, guardian: "Wali 2" } }) as Student;
  const subj = mutate(admin, "save", { kind: "subjects", record: { name: "Matematika Alur", code: "MTK-ALUR", program: "C", group: "Umum", skk: 4, teacherId: tutor.id, semester: sem } }) as Subject;

  // Batch TP
  const tps = mutate(tutor, "batch-objectives", {
    records: [
      { subjectId: subj.id, code: "TP-1", description: "memahami sistem persamaan linear", criterion: "Benar 80%", experience: "Memahami" },
      { subjectId: subj.id, code: "TP-2", description: "menerapkan konsep trigonometri dasar", criterion: "Mampu menghitung", experience: "Mengaplikasi" },
      { subjectId: subj.id, code: "TP-3", description: "mengevaluasi data statistika", criterion: "Tepat", experience: "Merefleksi" }
    ]
  }) as { id: string }[];
  assert.equal(tps.length, 3);

  // Checklist TP tumpang tindih ditolak
  assert.throws(() => mutate(tutor, "batch-grades", {
    records: [{ studentId: st1.id, subjectId: subj.id, semester: sem, score: 85, description: "Baik", achievedObjectiveIds: [tps[0].id], improvementObjectiveIds: [tps[0].id] }]
  }), /tidak boleh sama/);

  // Simpan nilai + checklist TP valid untuk semua mapel Paket C aktif pada semester ini
  const pkgCSubjects = all<Subject>("subjects").filter(s => s.program === "C" && s.semester === sem);
  const gradeRecords = [st1, st2].flatMap(s => pkgCSubjects.map(m => ({
    studentId: s.id,
    subjectId: m.id,
    semester: sem,
    score: 86,
    description: m.id === subj.id ? composeCompetencyDescription(m.name, ["memahami sistem persamaan linear"], ["menerapkan konsep trigonometri dasar"], 86) : "Menguasai kompetensi dengan baik.",
    ...(m.id === subj.id ? { achievedObjectiveIds: [tps[0].id], improvementObjectiveIds: [tps[1].id] } : {})
  })));
  assert.throws(() => mutate(admin, "batch-grades", { records: gradeRecords }), /izin/);
  for (const m of pkgCSubjects) put("assignments", { classroomId: cls.id, subjectId: m.id, userId: tutor.id });
  const savedGrades = mutate(tutor, "batch-grades", { records: gradeRecords }) as Grade[];
  assert.equal(savedGrades.length, pkgCSubjects.length * 2);

  // TP yang dipakai di nilai tidak boleh dihapus; TP yang belum dipakai boleh dihapus
  assert.throws(() => mutate(tutor, "delete", { kind: "objectives", id: tps[0].id }), /sudah digunakan/);
  mutate(tutor, "delete", { kind: "objectives", id: tps[2].id });
  assert.equal(get("objectives", tps[2].id), undefined);

  // Hapus nilai draft boleh dilakukan, lalu isi kembali
  const targetGrade = savedGrades.find(g => g.studentId === st2.id && g.subjectId === subj.id)!;
  mutate(tutor, "delete", { kind: "grades", id: targetGrade.id });
  assert.equal(get("grades", targetGrade.id), undefined);
  mutate(tutor, "save", { kind: "grades", record: { studentId: st2.id, subjectId: subj.id, semester: sem, score: 88, description: "Menguasai sangat baik.", achievedObjectiveIds: [tps[0].id], improvementObjectiveIds: [] } });

  // Batch kelengkapan wali kelas
  mutate(waliAlur, "batch-homeroom", {
    records: [
      { studentId: st1.id, semester: sem, sick: 1, permitted: 0, absent: 0, extracurricular: "Pramuka (Baik)", cocurricular: "Aktif kolaborasi", achievement: "", note: "Perkembangan sangat baik.", decision: "Naik ke tingkat berikutnya", rubric: { Kolaborasi: "Konsisten" } },
      { studentId: st2.id, semester: sem, sick: 0, permitted: 1, absent: 0, extracurricular: "KIR (Sangat Baik)", cocurricular: "Mandiri", achievement: "Juara 1", note: "Pertahankan prestasi.", decision: "Naik ke tingkat berikutnya", rubric: { Kemandirian: "Mandiri" } }
    ]
  });

  // Penerbitan massal per rombel: data lengkap langsung terbit tanpa konfirmasi kepala
  const batchPublished = mutate(waliAlur, "batch-submit", { classroomId: cls.id }) as Report[];
  assert.equal(batchPublished.length, 2);
  assert.ok(batchPublished.every(r => r.status === "PUBLISHED"));
  // Nilai terkunci oleh rapor terbit tidak boleh dihapus
  const lockedGrade = all<Grade>("grades").find(g => g.studentId === st1.id && g.subjectId === subj.id)!;
  assert.throws(() => mutate(tutor, "delete", { kind: "grades", id: lockedGrade.id }), /dikunci/);
  // batch-report tetap memberi penerbitan massal bagi data lama yang belum terbit
  assert.throws(
    () => mutate(kepalaAlur, "batch-report", { classroomId: cls.id, transition: "publish" }),
    /menunggu penerbitan/
  );
});
test("AI generator TP sesuai fase, kebijakan akses per role, dan analisis pembelajaran", async () => {
  const operatorAi = put("users", { name: "Operator AI", email: "op-ai@test.id", role: "operator" as const, active: true });
  const tutorAi = put("users", { name: "Tutor AI", email: "tutor-ai@test.id", role: "tutor" as const, active: true });
  const sem = setting<typeof profile>("institution", profile).semester;
  const subj = mutate(admin, "save", { kind: "subjects", record: { name: "Informatika AI", code: "INF-AI", program: "C", group: "Keterampilan", skk: 4, teacherId: tutorAi.id, semester: sem } }) as Subject;

  // Hanya admin dapat menyimpan pengaturan AI; API key tidak pernah bocor ke getAiConfig / boot
  const cfg = defaultAiConfig();
  assert.throws(() => saveAiConfig(tutorAi, cfg), /izin/);
  const saved = saveAiConfig(admin, { ...cfg, provider: "local", apiKey: "rahasia-super-key" });
  assert.equal(saved.hasApiKey, true);
  assert.equal(JSON.stringify(getAiConfig()).includes("rahasia-super-key"), false);
  assert.equal(JSON.stringify(boot(admin)).includes("rahasia-super-key"), false);

  // Operator default tidak punya akses AI
  await assert.rejects(generateObjectivesWithAi(operatorAi, { subjectId: subj.id, phase: "E", count: 3 }), /tidak diaktifkan/);
  await assert.rejects(analyzeLearningWithAi(operatorAi, {}), /tidak diaktifkan/);

  // Tutor dapat men-generate TP sesuai fase E dengan format huruf kecil e-Rapor
  const generated = await generateObjectivesWithAi(tutorAi, { subjectId: subj.id, phase: "E", topic: "algoritma dasar, keamanan data", count: 3, focusExperience: "Semua" });
  assert.equal(generated.provider, "local");
  assert.equal(generated.phase, "E");
  assert.equal(generated.drafts.length, 3);
  assert.ok(!/^Peserta didik dapat/i.test(generated.drafts[0].description));
  assert.equal(generated.drafts[0].description[0], generated.drafts[0].description[0].toLowerCase());

  // Admin dapat mematikan izin generateTp khusus untuk role tutor
  saveAiConfig(admin, {
    ...cfg,
    rolePolicies: {
      ...cfg.rolePolicies,
      tutor: { ...cfg.rolePolicies.tutor, generateTp: false }
    }
  });
  await assert.rejects(generateObjectivesWithAi(tutorAi, { subjectId: subj.id, phase: "E", count: 2 }), /tidak diaktifkan/);

  // Analisis pembelajaran nyata oleh admin mengembalikan metrik & rekomendasi
  const analysis = await analyzeLearningWithAi(admin, {});
  assert.equal(analysis.provider, "local");
  assert.ok(analysis.metrics.studentCount > 0);
  assert.ok(analysis.summary.length > 10);
  assert.ok(analysis.strengths.length > 0);
  assert.ok(analysis.recommendations.length > 0);
});
test("aturan tanda tangan resmi, mapping tampilan mapel, dan leger matriks per kelas", () => {
  const curProfile = setting<typeof profile>("institution", profile);
  // Tanda tangan kepala hanya menerima raster data URI (PNG/JPEG/WebP), tolak SVG
  assert.throws(() => mutate(admin, "institution", { record: { ...curProfile, headSignature: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=" } }), /PNG\/JPEG\/WebP/);
  const tinyPng = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  mutate(admin, "institution", { record: { ...curProfile, headTitle: "Ketua PKBM", signatureLayout: "resmi-2-baris", headSignature: tinyPng, showSkkOnReport: true } });

  const publishedReports = all<Report>("reports").filter(r => r.status === "PUBLISHED");
  assert.ok(publishedReports.length > 0);
  const sample: Report = {
    ...publishedReports[0],
    snapshot: {
      ...publishedReports[0].snapshot,
      institution: { ...publishedReports[0].snapshot.institution, headTitle: "Ketua PKBM", signatureLayout: "resmi-2-baris", headSignature: tinyPng, showSkkOnReport: true },
      waliNip: "198501012010011009",
      grades: publishedReports[0].snapshot.grades.map((g, idx) => ({
        ...g,
        subject: { ...g.subject, order: idx === 0 ? 1 : 2, reportName: idx === 0 ? "Mapel Tampilan Khusus" : g.subject.name }
      }))
    }
  };
  const kmHtml = reportHtml(sample);
  assert.match(kmHtml, /Lembar Isi Mata Pelajaran/);
  assert.match(kmHtml, /Kegiatan Ekstrakurikuler/);
  assert.match(kmHtml, /Tanggapan Orang Tua\/Wali Murid/);
  const narrative = 'Melalui kegiatan kokurikuler "Keterampilan" (Menjahit Dasar), peserta didik menunjukkan kemandirian.';
  const skillGrade = sample.snapshot.grades[0];
  const skillsReport: Report = { ...sample, snapshot: { ...sample.snapshot,
    institution: { ...sample.snapshot.institution, enableCocurricularPrograms: true },
    grades: [{ ...skillGrade, subject: { ...skillGrade.subject, group: "Keterampilan", reportName: "Keterampilan" }, description: "Mampu membuat pola." }],
    homeroom: { ...sample.snapshot.homeroom, cocurricular: narrative, rubric: { Kemandirian: "Mandiri", Kesehatan: "Mandiri" } }
  } };
  const skillHtml = reportHtml(skillsReport);
  const skillRow = skillHtml.match(/<tr>(?:(?!<\/tr>)[\s\S])*?<td>Keterampilan<\/td>[\s\S]*?<\/tr>/)?.[0] || "";
  assert.match(skillRow, /Mampu membuat pola/);
  // Narasi kokurikuler & dimensi wali tidak lagi digabung ke sel capaian mapel.
  assert.ok(!skillRow.includes("Menjahit Dasar"));
  const cocurricularRow = skillHtml.match(/<tr><td class="center">\d+<\/td><td>Kokurikuler Keterampilan<\/td>[\s\S]*?<\/tr>/)?.[0] || "";
  assert.match(cocurricularRow, /Menjahit Dasar/);
  assert.match(cocurricularRow, /Kesehatan secara mandiri/);
  assert.equal(skillHtml.split("Menjahit Dasar").length, 2);
  assert.doesNotMatch(skillHtml, /Kemandirian: Mandiri|Capaian Kokurikuler dan Dimensi Profil Lulusan/);
  for (const [program, phase, level, roman] of [
    ["A", "A", "1", "I"], ["A", "B", "3", "III"], ["A", "C", "5", "V"],
    ["B", "D", "7", "VII"], ["C", "E", "10", "X"], ["C", "F", "11", "XI"]
  ] as const) {
    const snapshot = { ...sample.snapshot, classroom: { ...sample.snapshot.classroom, program, phase, level } };
    const html = reportHtml({ ...sample, snapshot });
    assert.ok(html.includes(`<span>Kelas/Fase</span><b>:</b> <span class="identity-value">${roman} / ${phase}</span></div>`));
  }
  // Snapshot versi lama tetap memakai tata letak arsip.
  sample.snapshot.templateVersion = "kesetaraan-2025.1";
  assert.match(reportHtml(sample, parsePrintOptions({ format: "km" })), /Lembar Isi Mata Pelajaran/);
  const rHtml = reportHtml(sample, { waliNames: { [sample.snapshot.classroom.waliId]: "Hj. Wali Uji, S.Pd." } });
  assert.match(rHtml, /signatures-official/);
  assert.match(rHtml, /Ketua PKBM/);
  assert.match(rHtml, /Admin Uji/); // rapor terbit memakai nama wali dari snapshot (stabil historis)
  assert.doesNotMatch(rHtml, /Hj\. Wali Uji, S\.Pd\./);
  assert.doesNotMatch(rHtml, /\bNIP\b/);
  assert.doesNotMatch(rHtml, /alt="Logo PKBM"/);
  assert.match(rHtml, /Mapel Tampilan Khusus/);
  assert.match(rHtml, /Ringkasan capaian/);
  assert.match(rHtml, /sig-img/);
  const rHtmlWithNip = reportHtml(sample, { nipMode: "show" });
  assert.match(rHtmlWithNip, /NIP 198501012010011009/);

  const lHtml = legerHtml([sample], { waliNames: { [sample.snapshot.classroom.waliId]: "Hj. Wali Uji, S.Pd." } });
  assert.match(lHtml, /LEGER NILAI/);
  assert.doesNotMatch(lHtml, />Keputusan</);
  assert.match(lHtml, /Admin Uji/); // snapshot terbit stabil
  assert.doesNotMatch(lHtml, /\bNIP\b/);
  assert.match(lHtml, /Rata-rata Kelas/);
  assert.match(lHtml, /Ketua PKBM/);

  // Opsi Pengaturan Hasil Cetak: margin, halaman pertama, tanpa TTD, posisi KS sejajar, kosongkan nama wali
  const opts = parsePrintOptions({ paper: "a4", ml: "20", mr: "20", mt: "20", mb: "10", pageStart: "3", sigMode: "none", ksPos: "sejajar", waliNameMode: "blank" });
  assert.match(paperCss(opts), /@page\{size:A4;margin:20mm 20mm 10mm 20mm\}/);
  const customHtml = reportHtml(sample, opts, 0);
  assert.match(customHtml, /class="signatures"/);
  assert.ok(!customHtml.includes("sig-img"));
  assert.ok(!customHtml.includes(sample.snapshot.waliName));
  assert.match(customHtml, /Halaman ke-3/);
  assert.match(customHtml, /eRaporPK v/);
  assert.doesNotMatch(customHtml, /SHA-256 snapshot/);
});
test("generate-all-accounts membuat username bersih tanpa titik pemisah & sandi awal per kelompok user", () => {
  assert.equal(buildCleanUsername("Adelia Isroleta"), "adeliaisroleta");
  assert.equal(buildCleanUsername("Hj. Rita Indriani"), "hj.ritaindriani");
  assert.equal(buildCleanUsername("Nike Putri Pandan Wangi"), "nikeputripandanwangi");
  assert.equal(buildCleanUsername("Anneke Putri", { nip: "199204092024212027", preferNip: true }), "199204092024212027");
  const g1 = put("users", { name: "Siti Aminah", email: "1902044904920003-ea38b7a4-2da9-11e4-91db-9bbe6e755430@dapodik.invalid", role: "tutor" as const, active: true });
  const res = mutate(admin, "generate-all-accounts", { group: "tutor" }) as { count: number };
  assert.ok(res.count >= 1);
  const updated = get<Account>("users", g1.id)!;
  assert.equal(updated.username, "sitiaminah");
  assert.equal(updated.mustChangePassword, true);
});
test("generate-report & batch-generate-reports menerbitkan rapor langsung dan menjaga snapshot revisi", () => {
  const sem = setting<typeof profile>("institution", profile).semester;
  const waliGen = put("users", { name: "Wali Generate", email: "wali-gen@test.id", role: "wali" as const, active: true, nip: "198801012015011002" });
  const cls = mutate(admin, "save", { kind: "classrooms", record: { name: "Paket B Cepat", program: "B", phase: "D", level: "8", semester: sem, tutorId: tutor.id, waliId: waliGen.id } }) as Classroom;
  const st = mutate(admin, "save", { kind: "students", record: { name: "Warga Cepat", nisn: "0088776655", nis: "C1", gender: "L", birthPlace: "Bandung", birthDate: "2010-05-05", classroomId: cls.id, guardian: "Ortu Cepat" } }) as Student;
  const pkgBSubjects = all<Subject>("subjects").filter(s => s.program === "B" && s.semester === sem);
  if (!pkgBSubjects.length) {
    pkgBSubjects.push(mutate(admin, "save", { kind: "subjects", record: { name: "IPA Cepat", code: "IPA-CPT", program: "B", group: "Umum", skk: 4, teacherId: tutor.id, semester: sem } }) as Subject);
  }
  for (const m of pkgBSubjects) put("assignments", { classroomId: cls.id, subjectId: m.id, userId: waliGen.id });
  mutate(waliGen, "batch-grades", {
    records: pkgBSubjects.map(m => ({ studentId: st.id, subjectId: m.id, semester: sem, score: 90, description: "Menguasai kompetensi dengan sangat baik." }))
  });
  mutate(waliGen, "save", { kind: "homeroom", record: { studentId: st.id, semester: sem, sick: 0, permitted: 0, absent: 0, note: "Sangat aktif dan disiplin.", extracurricular: "Pramuka", cocurricular: "Kolaborasi", achievement: "", decision: "Naik ke tingkat berikutnya" } });

  const batch = mutate(waliGen, "batch-generate-reports", { classroomId: cls.id }) as { generated: number; skipped: number };
  assert.equal(batch.generated, 1);
  const pub = all<Report>("reports").filter(r => r.studentId === st.id && r.status === "PUBLISHED");
  assert.equal(pub.length, 1);
  assert.equal(pub[0].snapshot.waliNip, "198801012015011002");

  // Generate ulang tanpa buka revisi ditolak
  assert.throws(() => mutate(waliGen, "generate-report", { studentId: st.id }), /revisi/);
  // Buka revisi lalu generate langsung menghasilkan revisi v2 dengan arsip v1 tetap utuh
  mutate(admin, "report", { id: pub[0].id, transition: "revise", reason: "Perbaikan catatan" });
  const rev2 = mutate(waliGen, "generate-report", { studentId: st.id }) as Report;
  assert.equal(rev2.status, "PUBLISHED");
  assert.equal(rev2.revision, 2);
  assert.equal(all<Report>("reports").filter(r => r.studentId === st.id && r.status === "PUBLISHED").length, 2);
});
test("origin Cloudflare Tunnel / X-Forwarded-Host diterima dan cross-site tetap ditolak", () => {
  const cfReq = new Request("http://localhost:5000/api/auth", {
    method: "POST",
    headers: {
      origin: "https://erapor.pkbmcahayailmu.sch.id",
      host: "localhost:5000",
      "x-forwarded-host": "erapor.pkbmcahayailmu.sch.id",
      "x-forwarded-proto": "https",
      "sec-fetch-site": "same-origin"
    }
  });
  assert.equal(isSameOrigin(cfReq), true);
  const evilReq = new Request("http://localhost:5000/api/auth", {
    method: "POST",
    headers: {
      origin: "https://evil.example",
      host: "localhost:5000",
      "x-forwarded-host": "erapor.pkbmcahayailmu.sch.id",
      "sec-fetch-site": "cross-site"
    }
  });
  assert.equal(isSameOrigin(evilReq), false);
});
test("batch-subjects menyimpan mapping tampilan rapor, urutan, kelompok & SKK secara atomik", () => {
  const sem = setting<typeof profile>("institution", profile).semester;
  const s1 = mutate(admin, "save", { kind: "subjects", record: { name: "Muatan Lokal Uji", code: "MLK-UJI", program: "B", group: "Umum", skk: 2, teacherId: tutor.id, semester: sem } }) as Subject;
  const updated = mutate(admin, "batch-subjects", {
    records: [{ ...s1, order: 1, reportName: "Bahasa Daerah (Mulok)", group: "Keterampilan", skk: 3 }]
  }) as Subject[];
  assert.equal(updated.length, 1);
  assert.equal(updated[0].order, 1);
  assert.equal(updated[0].reportName, "Bahasa Daerah (Mulok)");
  assert.equal(updated[0].group, "Keterampilan");
  assert.equal(updated[0].skk, 3);
  assert.throws(() => mutate(tutor, "batch-subjects", { records: [{ ...updated[0], order: 2 }] }), /izin/);
});
test("tutor merangkap wali kelas mendapat akses penuh rombel perwaliannya dan tetap dibatasi pada rombel lain", () => {
  const sem = setting<typeof profile>("institution", profile).semester;
  const tutorWali = put("users", { name: "Tutor Merangkap Wali", email: "tutor-wali@test.id", role: "tutor" as const, active: true });
  const clsWali = mutate(admin, "save", { kind: "classrooms", record: { name: "Rombel Perwalian Tutor", program: "B", phase: "D", level: "7", semester: sem, tutorId: tutorWali.id, waliId: tutorWali.id } }) as Classroom;
  const stWali = mutate(admin, "save", { kind: "students", record: { name: "Warga Perwalian", nisn: "0077665544", nis: "TW1", gender: "P", birthPlace: "Bandung", birthDate: "2011-03-03", classroomId: clsWali.id, guardian: "Ortu TW" } }) as Student;
  const pkgBSubjects = all<Subject>("subjects").filter(s => s.program === "B" && s.semester === sem);
  for (const m of pkgBSubjects) put("assignments", { classroomId: clsWali.id, subjectId: m.id, userId: tutor.id });
  mutate(tutor, "batch-grades", {
    records: pkgBSubjects.map(m => ({ studentId: stWali.id, subjectId: m.id, semester: sem, score: 87, description: "Baik sekali dalam mengikuti pembelajaran." }))
  });
  // Tutor merangkap wali dapat mengisi kehadiran, ekskul, catatan wali, dan langsung generate rapor rombel perwaliannya
  mutate(tutorWali, "batch-homeroom", {
    records: [{ studentId: stWali.id, semester: sem, sick: 1, permitted: 0, absent: 0, extracurricular: "Pramuka (Sangat Baik)", cocurricular: "Kolaborasi", achievement: "", note: "Aktif dan bertanggung jawab.", decision: "Naik ke tingkat berikutnya" }]
  });
  const rep = mutate(tutorWali, "generate-report", { studentId: stWali.id }) as Report;
  assert.equal(rep.status, "PUBLISHED");
  assert.equal(accessibleReports(tutorWali, rep.id).length, 1);
  assert.equal(boot(tutorWali).homeroom.some(h => h.studentId === stWali.id), true);
  // Tutor murni tanpa rombel perwalian tetap ditolak akses rapor & homeroom
  assert.throws(() => mutate(tutor, "generate-report", { studentId: stWali.id }), /wali kelas/);
  assert.throws(() => accessibleReports(tutor, rep.id), /Tutor/);
});
test("generate user sesuai role spesifik, batch akses portal siswa/orang tua, delete aman & proteksi host injection", () => {
  const sem = setting<typeof profile>("institution", profile).semester;
  const op1 = put("users", { name: "Operator Satu", email: "op1@lokal.invalid", role: "operator" as const, active: true });
  const wali1 = put("users", { name: "Wali Satu", email: "wali1@lokal.invalid", role: "wali" as const, active: true });
  // Generate hanya untuk role operator -> hanya akun ber-role operator yang digenerate, wali1 belum ikut digenerate
  const genOp = mutate(admin, "generate-all-accounts", { role: "operator" }) as { count: number; generated: { id: string; username: string; role: string }[] };
  assert.ok(genOp.count >= 1);
  assert.ok(genOp.generated.some(g => g.id === op1.id));
  assert.ok(genOp.generated.every(g => g.role === "operator"));
  assert.equal(get<Account>("users", op1.id)?.username, "operatorsatu");
  assert.equal(Boolean(get<Account>("users", wali1.id)?.username), false);

  // Generate untuk role wali & uji reformat-usernames untuk username lama bertitik
  const genWali = mutate(admin, "generate-all-accounts", { role: "wali" }) as { count: number; generated: { id: string; username: string }[] };
  assert.ok(genWali.generated.some(item => item.id === wali1.id));
  assert.equal(get<Account>("users", wali1.id)?.username, "walisatu");

  const legacyDotted = put("users", { name: "Adelia Isroleta", username: "adelia.isroleta", email: "adelia@lokal.invalid", role: "tutor" as const, active: true });
  const reformatted = mutate(admin, "reformat-usernames", {}) as { updated: number };
  assert.ok(reformatted.updated >= 1);
  assert.equal(get<Account>("users", legacyDotted.id)?.username, "adeliaisroleta");
  mutate(admin, "delete", { kind: "users", id: legacyDotted.id });

  // Batch portal untuk orang tua hanya menyasar siswa yang memiliki nama orang tua/wali
  const clsTemp = mutate(admin, "save", { kind: "classrooms", record: { name: "Rombel Lokal Sementara", program: "B", phase: "D", level: "8", semester: sem, tutorId: "", waliId: "" } }) as Classroom;
  const stWithParent = mutate(admin, "save", { kind: "students", record: { name: "Siswa Berwali", nisn: "0099112233", nis: "LP1", gender: "L", birthPlace: "", birthDate: "", classroomId: clsTemp.id, guardian: "Ibu Sari" } }) as Student;
  const stNoParent = mutate(admin, "save", { kind: "students", record: { name: "Siswa Tanpa Wali", nisn: "0099112244", nis: "LP2", gender: "P", birthPlace: "", birthDate: "", classroomId: clsTemp.id, guardian: "" } }) as Student;
  const parentBatch = batchPortalKeys(admin, { classroomId: clsTemp.id, audience: "parents", onlyMissing: true });
  assert.equal(parentBatch.count, 1);
  assert.equal(parentBatch.issued[0].studentId, stWithParent.id);
  assert.equal(portalStudent(parentBatch.issued[0].key)?.id, stWithParent.id);

  // Proteksi delete: tidak bisa hapus akun sendiri & tidak bisa hapus rombel yang masih berisi warga belajar
  assert.throws(() => mutate(admin, "delete", { kind: "users", id: admin.id }), /sedang digunakan/);
  assert.throws(() => mutate(admin, "delete", { kind: "classrooms", id: clsTemp.id }), /anggota/);
  // Hapus warga belajar lokal belum dinilai, lalu hapus rombel lokal kosong & pengguna tidak mengampu
  mutate(admin, "delete", { kind: "students", id: stWithParent.id });
  mutate(admin, "delete", { kind: "students", id: stNoParent.id });
  mutate(admin, "delete", { kind: "classrooms", id: clsTemp.id });
  mutate(admin, "delete", { kind: "users", id: op1.id });
  assert.equal(get("classrooms", clsTemp.id), undefined);
  assert.equal(get("users", op1.id), undefined);

  // Proteksi Host Header Injection pada publicOrigin & sanitizeHost
  assert.equal(sanitizeHost("evil.com/path@attacker.com"), "");
  assert.equal(sanitizeHost("erapor.pkbmcahayailmu.sch.id"), "erapor.pkbmcahayailmu.sch.id");
  const poisonedReq = new Request("http://localhost:5000/api/auth", {
    headers: { "x-forwarded-host": "evil.example/phish", host: "localhost:5000", "x-forwarded-proto": "javascript" }
  });
  assert.equal(publicOrigin(poisonedReq), "http://localhost:5000");
});
test("gelar user tersinkron dari Dapodik, tercetak pada rapor, dan visibilitas pelengkap rapor tersimpan", () => {
  const { formatPersonName } = require("../src/lib/domain") as typeof import("../src/lib/domain");
  const { syncDapodikGtk } = require("../src/lib/service") as typeof import("../src/lib/service");
  assert.equal(formatPersonName({ name: "Rita Indriani", titlePrefix: "Hj.", titleSuffix: "S.Pd., M.Pd." }), "Hj. Rita Indriani, M.Pd.");
  assert.equal(formatPersonName({ name: "Budi Santoso", titleSuffix: "Sarjana Pendidikan" }), "Budi Santoso, S.Pd.");
  assert.equal(formatPersonName({ name: "Siti Rahma", titlePrefix: "Dokeranda", titleSuffix: "Sarjana Pendidikan, Magister Pendidikan" }), "Dra. Siti Rahma, M.Pd.");
  assert.equal(formatPersonName({ name: "Supardi", titlePrefix: "Doktorandus" }), "Drs. Supardi");
  const synced = syncDapodikGtk(admin, [
    { id: "ptk-gelar-1", name: "Ahmad Fauzi", titlePrefix: "Dr.", titleSuffix: "M.Pd.", email: "ahmad.gelar@test.id", role: "tutor", nip: "198505052010011001" }
  ]);
  assert.equal(synced.created, 1);
  const acc = all<Account>("users").find(u => u.email === "ahmad.gelar@test.id");
  assert.equal(acc?.titlePrefix, "Dr.");
  assert.equal(acc?.titleSuffix, "M.Pd.");
  // Toggle visibilitas pelengkap rapor per siswa
  const visOff = mutate(admin, "toggle-supplement-visibility", { studentId: student.id, visible: false }) as { visible: boolean };
  assert.equal(visOff.visible, false);
  assert.equal(boot(admin).supplementVisibility?.[student.id], false);
  const visOn = mutate(admin, "toggle-supplement-visibility", { studentId: student.id, visible: true }) as { visible: boolean };
  assert.equal(visOn.visible, true);
  assert.equal(boot(admin).supplementVisibility?.[student.id], true);
});
test("v1.1: buka/tutup periode input nilai, pas foto siswa pada pelengkap rapor, referensi ekskul & visibilitas portal", () => {
  const { identityHtml } = require("../src/lib/printing") as typeof import("../src/lib/printing");
  const { portalSupplementVisible } = require("../src/lib/portal") as typeof import("../src/lib/portal");
  const tinyPng = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  // Pas foto siswa tersimpan dan muncul pada Pelengkap Rapor Halaman 3
  const withPhoto = mutate(admin, "save-student-photo", { studentId: student.id, photo: tinyPng }) as Student;
  assert.equal(withPhoto.photo, tinyPng);
  const bioHtml = identityHtml({ ...report, snapshot: { ...report.snapshot, student: withPhoto } });
  assert.match(bioHtml, /class="student-photo"/);
  assert.match(bioHtml, /data:image\/png;base64/);
  // Visibilitas pelengkap rapor tersambung ke helper portal
  mutate(admin, "toggle-supplement-visibility", { studentId: student.id, visible: false });
  assert.equal(portalSupplementVisible(student.id), false);
  mutate(admin, "toggle-supplement-visibility", { studentId: student.id, visible: true });
  assert.equal(portalSupplementVisible(student.id), true);
  // Master referensi ekstrakurikuler
  const catalog = mutate(admin, "save-extracurricular-catalog", { items: ["Pramuka", "Desain Grafis", "Pramuka"] }) as string[];
  assert.deepEqual(catalog, ["Pramuka", "Desain Grafis"]);
  // Buka / tutup periode input nilai memblokir tutor/wali tetapi tidak memblokir admin
  mutate(admin, "save-grading-lock", { lock: { locked: true, lockDate: "", lockedClassIds: [], note: "Input nilai ditutup sementara." } });
  const objective = mutate(tutor, "save", { kind: "objectives", record: { subjectId: subject.id, code: "TP-OPEN", description: "Menjelaskan konsep.", criterion: "", experience: "Memahami" } }) as import("../src/lib/types").Objective;
  const edited = mutate(tutor, "save", { kind: "objectives", record: { ...objective, description: "Menjelaskan konsep dengan contoh." } }) as typeof objective;
  assert.equal(edited.description, "Menjelaskan konsep dengan contoh.");
  const sem = setting<typeof profile>("institution", profile).semester;
  assert.throws(
    () => mutate(tutor, "save", { kind: "grades", record: { studentId: student.id, subjectId: subject.id, semester: sem, score: 88, description: "Coba ubah saat terkunci" } }),
    /ditutup sementara/
  );
  // Buka kembali periode input nilai
  mutate(admin, "save-grading-lock", { lock: { locked: false, lockDate: "", lockedClassIds: [], note: "" } });
  assert.equal(boot(admin).gradingLock?.locked, false);
});
test("periode input nilai: kunci tanggal diberlakukan server, dan buka nilai membersihkan kunci lama", () => {
  const sem = setting<typeof profile>("institution", profile).semester;
  const s = put("students", { name: "Siswa Lock", nisn: "0099001100", nis: "099", gender: "L" as const, birthPlace: "", birthDate: "", classroomId: classroom.id, guardian: "" });
  // Tanggal batas lewat => server menolak simpan nilai non-admin.
  mutate(admin, "save-grading-lock", { lock: { locked: false, openDate: "", closeDate: "2000-01-01", lockDate: "2000-01-01", lockedClassIds: [], note: "" } });
  assert.throws(
    () => mutate(tutor, "save", { kind: "grades", record: { studentId: s.id, subjectId: subject.id, semester: sem, score: 77, description: "Coba saat lewat batas" } }),
    /berakhir/
  );
  // Jadwal belum dibuka => server menolak.
  mutate(admin, "save-grading-lock", { lock: { locked: false, openDate: "2999-01-01", closeDate: "", lockDate: "", lockedClassIds: [], note: "" } });
  assert.throws(
    () => mutate(tutor, "save", { kind: "grades", record: { studentId: s.id, subjectId: subject.id, semester: sem, score: 77, description: "Coba sebelum buka" } }),
    /belum dibuka/
  );
  // Buka Nilai global membersihkan tanggal/rombel lama agar benar-benar terbuka.
  mutate(admin, "save-grading-lock", { lock: { locked: false, openDate: "2999-01-01", closeDate: "2999-12-31", lockDate: "2999-12-31", lockedClassIds: [classroom.id], note: "jadwal" } });
  const opened = mutate(admin, "set-global-grading-lock", { locked: false }) as { locked: boolean; openDate?: string; closeDate?: string; lockDate?: string; lockedClassIds?: string[] };
  assert.equal(opened.locked, false);
  assert.deepEqual(opened.lockedClassIds, []);
  assert.equal(opened.openDate, "");
  assert.equal(opened.closeDate || opened.lockDate, "");
  const saved = mutate(tutor, "save", { kind: "grades", record: { studentId: s.id, subjectId: subject.id, semester: sem, score: 90, description: "Berhasil setelah dibuka." } }) as Grade;
  assert.equal(saved.score, 90);
});

test("consolidateElectiveClassrooms menggabungkan rombel mapel pilihan (status_di_kurikulum=11) ke kelas utama", () => {
  const { consolidateElectiveClassrooms } = require("../src/lib/dapodik") as typeof import("../src/lib/dapodik");
  const sem = setting<typeof profile>("institution", profile).semester;
  const mainClass = put("classrooms", { id: "dapodik:main-xi", name: "KELAS XI", program: "C" as const, phase: "F", level: "11", semester: sem, tutorId: "", waliId: "", source: "dapodik" as const });
  put("students", { id: "dapodik:stu-xi-1", name: "Siswa XI", nisn: "0123456781", nis: "1101", gender: "L" as const, birthPlace: "Jakarta", birthDate: "2008-01-01", classroomId: mainClass.id, guardian: "Ortu", source: "dapodik" as const });
  const electiveClass = put("classrooms", { id: "dapodik:elec-xi-geo", name: "XI.GEOGRAFI", program: "C" as const, phase: "F", level: "11", semester: sem, tutorId: "", waliId: "", source: "dapodik" as const });
  const geoSubj = put("subjects", { id: "dapodik:C:20261:401220000", name: "Geografi", code: "401220000", dapodikId: "401220000", program: "C" as const, group: "Umum" as const, skk: 2, teacherId: tutor.id, semester: sem, source: "dapodik" as const });
  put("assignments", { userId: tutor.id, subjectId: geoSubj.id, classroomId: electiveClass.id });
  const prevLessons = setting<unknown[]>("dapodikLessons", []);
  setSetting("dapodikLessons", [...prevLessons, { id: "les-geo-1", classroomId: "elec-xi-geo", subjectCode: "401220000", subjectName: "Geografi", teacherPtkId: "", jamPerMinggu: "2", statusKurikulum: "11", indukId: "" }]);

  const res = consolidateElectiveClassrooms(admin.name);
  assert.equal(res.mergedClassrooms, 1);
  assert.equal(get("classrooms", electiveClass.id), undefined);
  assert.equal(get<Subject>("subjects", geoSubj.id)?.group, "Pilihan");
  assert.ok(all<{ classroomId: string; subjectId: string }>("assignments").some(a => a.classroomId === mainClass.id && a.subjectId === geoSubj.id));
  assert.ok(!all<{ classroomId: string; subjectId: string }>("assignments").some(a => a.classroomId === electiveClass.id));
});
test("v1.1: pemantauan 7 KAIH (K1-K7), konfirmasi sinkron pusat terpisah & validasi cakupan paket pengiriman Dapodik", async () => {
  const { sendReport } = require("../src/lib/dapodik") as typeof import("../src/lib/dapodik");
  const sem = setting<typeof profile>("institution", profile).semester;
  const clsB = put("classrooms", { name: "Kelas VII-B", program: "B" as const, phase: "D", level: "7", semester: sem, tutorId: tutor.id, waliId: tutor.id });
  const stuB = put("students", { name: "Warga Paket B", nisn: "0099887766", nis: "B-01", gender: "P" as const, birthPlace: "Bandung", birthDate: "2012-03-04", classroomId: clsB.id, guardian: "Wali B" });

  // Simpan observasi 7 KAIH (termasuk BT = Belum Teramati) melalui batch-homeroom
  const saved = mutate(admin, "batch-homeroom", {
    records: [{
      studentId: stuB.id,
      semester: sem,
      sick: 0,
      permitted: 0,
      absent: 0,
      extracurricular: "",
      achievement: "",
      cocurricular: "Mengikuti program 7 KAIH semester ini.",
      note: "Semangat belajar baik.",
      decision: "",
      rubric: { Kemandirian: "Mandiri" },
      habits: { K1: "SB", K2: "B", K3: "BT", K5: "MB" }
    }]
  }) as { habits?: Record<string, string> }[];
  assert.equal(saved[0].habits?.K1, "SB");
  assert.equal(saved[0].habits?.K3, "BT");
  // Validasi menolak rating 7 KAIH tidak dikenal
  assert.throws(() => mutate(admin, "save", {
    kind: "homeroom",
    record: { studentId: stuB.id, semester: sem, sick: 0, permitted: 0, absent: 0, note: "", extracurricular: "", cocurricular: "", achievement: "", decision: "", habits: { K1: "GAGAL" } }
  }));

  // Konfirmasi sinkron pusat: ditolak untuk tutor, diterima untuk admin, dan terpisah dari kirim lokal
  assert.throws(() => mutate(tutor, "confirm-central-sync", { program: "B", semester: sem, status: "confirmed" }), /tidak memiliki izin|akses/i);
  const conf = mutate(admin, "confirm-central-sync", { program: "B", semester: sem, status: "confirmed", note: "Sinkron resmi berhasil" }) as { key: string; entry: { status: string; note?: string } };
  assert.equal(conf.key, `${sem}:B`);
  assert.equal(conf.entry.status, "confirmed");
  assert.equal(boot(admin).centralSyncConfirmations?.[`${sem}:B`]?.note, "Sinkron resmi berhasil");

  // Validasi cakupan paket pada sendReport mencegah pengiriman silang paket (UAT D08)
  const expectedMismatch = report.snapshot.classroom.program === "C" ? "B" : "C";
  await assert.rejects(
    () => sendReport(admin, report.id, undefined, expectedMismatch),
    /tidak sesuai dengan cakupan pengiriman Paket/
  );
});
test("PRD 2.0: tanggal rapor hanya admin, nilai tersimpan otomatis masuk rekap wali kelas, remedial, dan penerbitan langsung", () => {
  const sem = setting<typeof profile>("institution", profile).semester;
  const curDate = setting<typeof profile>("institution", profile).reportDate;
  const op = put("users", { name: "Operator Uji", email: "op.prd2@test.id", role: "operator" as const, active: true }) as Account;
  const waliOnly = put("users", { name: "Wali Pantau", email: "wali.prd2@test.id", role: "tutor" as const, active: true }) as Account;
  const tutorMapel = put("users", { name: "Tutor Mapel", email: "tutor.prd2@test.id", role: "tutor" as const, active: true }) as Account;

  // 1. Tanggal rapor hanya admin (operator & tutor ditolak)
  assert.throws(() => mutate(op, "report-date", { semester: sem, previous: curDate, date: "2026-12-20" }), /izin|akses/i);
  assert.throws(() => mutate(tutorMapel, "report-date", { semester: sem, previous: curDate, date: "2026-12-20" }), /izin|akses/i);

  // 2. Setup kelas perwalian + mapel tutor lain + 1 siswa
  const cls = put("classrooms", { name: "Kelas VIII-Pantau", program: "B" as const, phase: "D", level: "8", semester: sem, tutorId: tutorMapel.id, waliId: waliOnly.id });
  const subj = put("subjects", { name: "IPA Terpadu", code: "IPA-8", program: "B" as const, group: "Umum" as const, skk: 3, teacherId: tutorMapel.id, semester: sem });
  const st = put("students", { name: "Siswa Pantau", nisn: "0011223344", nis: "P-01", gender: "L" as const, birthPlace: "Bogor", birthDate: "2011-05-05", classroomId: cls.id, guardian: "Ortu Pantau" });

  // 3. Input nilai + remedial oleh tutorMapel. Nilai lengkap langsung masuk rekap wali kelas
  // (tanpa tombol kirim/konfirmasi) dan tetap bisa diperbaiki sebelum rapor diterbitkan.
  const g1 = mutate(tutorMapel, "save", {
    kind: "grades",
    record: { studentId: st.id, subjectId: subj.id, semester: sem, score: 82, originalScore: 65, remedialScore: 82, remedialPolicy: "tertinggi", description: "Menguasai konsep dasar IPA dengan baik." }
  }) as { id: string; version: number; originalScore?: number; remedialScore?: number; workflowStatus?: string };
  assert.equal(g1.originalScore, 65);
  assert.equal(g1.remedialScore, 82);
  assert.equal(g1.workflowStatus, "TERKIRIM");

  // 4. Wali kelas dapat melihat nilai di boot() (rekap), tetapi TIDAK BISA mengubah nilai tutor lain.
  const waliBoot = boot(waliOnly);
  assert.ok(waliBoot.subjects.some(s => s.id === subj.id));
  assert.ok(waliBoot.grades.some(g => g.studentId === st.id && g.subjectId === subj.id && g.score === 82));
  assert.throws(
    () => mutate(waliOnly, "save", { kind: "grades", record: { id: g1.id, version: g1.version, studentId: st.id, subjectId: subj.id, semester: sem, score: 95, description: "Coba ubah oleh wali" } }),
    /penugasan penilaian/i
  );

  // 5. Tutor masih bisa memperbaiki nilai sebelum rapor diterbitkan (tanpa alur kirim/konfirmasi).
  const revised = mutate(tutorMapel, "save", {
    kind: "grades",
    record: { id: g1.id, version: g1.version, studentId: st.id, subjectId: subj.id, semester: sem, score: 84, description: "Menguasai konsep dan praktikum IPA dengan baik." }
  }) as { id: string; version: number; score: number | null; workflowStatus?: string };
  assert.equal(revised.score, 84);
  assert.equal(revised.workflowStatus, "TERKIRIM");

  // 6. Rapor terbit langsung (tanpa konfirmasi kepala sekolah) dan nilai terkunci setelah terbit.
  // Lengkapi seluruh mapel Paket B aktif agar syarat rapor terpenuhi.
  const pkgBSubjects = all<Subject>("subjects").filter(s => s.program === "B" && s.semester === sem);
  for (const m of pkgBSubjects) {
    if (all<Assignment>("assignments").some(a => a.classroomId === cls.id && a.subjectId === m.id && a.userId === tutorMapel.id)) continue;
    put("assignments", { classroomId: cls.id, subjectId: m.id, userId: tutorMapel.id });
  }
  for (const m of pkgBSubjects) {
    if (all<Grade>("grades").some(g => g.studentId === st.id && g.subjectId === m.id && g.semester === sem && g.score != null && g.description.trim())) continue;
    mutate(tutorMapel, "save", { kind: "grades", record: { studentId: st.id, subjectId: m.id, semester: sem, score: 82, description: "Menguasai kompetensi dengan baik." } });
  }
  mutate(waliOnly, "save", { kind: "homeroom", record: { studentId: st.id, semester: sem, sick: 0, permitted: 0, absent: 0, note: "Rajin dan disiplin.", extracurricular: "Pramuka", cocurricular: "Kolaborasi", achievement: "", decision: "Naik ke tingkat berikutnya" } });
  const report = mutate(waliOnly, "generate-report", { studentId: st.id }) as Report;
  assert.equal(report.status, "PUBLISHED");
  assert.ok(report.publishedAt);
  assert.throws(
    () => mutate(tutorMapel, "save", { kind: "grades", record: { id: revised.id, version: revised.version, studentId: st.id, subjectId: subj.id, semester: sem, score: 90, description: "Edit setelah terbit" } }),
    /dikunci|revisi/i
  );

  // 7. Pengaturan KKTP lengkap per mapel (interval / rubrik / deskripsi) & otorisasi tutor pengampu vs tutor lain
  assert.throws(
    () => mutate(waliOnly, "save-kktp-config", { subjectId: subj.id, config: { approach: "interval", passThreshold: 72 } }),
    /izin/i
  );
  const kktpSaved = mutate(tutorMapel, "save-kktp-config", {
    subjectId: subj.id,
    config: {
      approach: "interval",
      passThreshold: 72,
      intervals: [
        { min: 0, max: 59, label: "Belum Mencapai", followUp: "Remedial seluruh bagian" },
        { min: 60, max: 71, label: "Cukup", followUp: "Remedial bagian tertentu" },
        { min: 72, max: 89, label: "Tuntas", followUp: "Tidak perlu remedial" },
        { min: 90, max: 100, label: "Mahir", followUp: "Pengayaan" }
      ]
    }
  }) as { subjectId: string; config: { approach: string; passThreshold?: number } };
  assert.equal(kktpSaved.config.approach, "interval");
  assert.equal(kktpSaved.config.passThreshold, 72);
  assert.equal(boot(tutorMapel).kktpConfigs?.[subj.id]?.passThreshold, 72);

  // Simpan TP dengan field Fase & KKTP terstruktur
  const tpSaved = mutate(tutorMapel, "save", {
    kind: "objectives",
    record: { subjectId: subj.id, code: "TP-IPA-1", phase: "D", kktpType: "interval", kktpMinScore: 72, description: "menganalisis sistem organ manusia", criterion: "Mampu menjelaskan fungsi minimal 3 organ utama (≥72)", experience: "Memahami", learningOutcome: "CP IPA Fase D" }
  }) as { phase?: string; kktpType?: string; kktpMinScore?: number | null };
  assert.equal(tpSaved.phase, "D");
  assert.equal(tpSaved.kktpType, "interval");
  assert.equal(tpSaved.kktpMinScore, 72);
});
test("Penilaian Tengah Semester (PTS): simpan terpisah, kosong vs nol, otorisasi, kunci jadwal, dan cetak PTS", () => {
  const { midtermReports } = require("../src/lib/report-access") as typeof import("../src/lib/report-access");
  const { printableHtml } = require("../src/lib/printing") as typeof import("../src/lib/printing");
  const sem = setting<typeof profile>("institution", profile).semester;
  const waliPts = put("users", { name: "Wali PTS", email: "wali-pts@lokal.invalid", role: "wali" as const, active: true });
  const tutorPts = put("users", { name: "Tutor PTS", email: "tutor-pts@lokal.invalid", role: "tutor" as const, active: true });
  const tutorLain = put("users", { name: "Tutor Lain PTS", email: "tutor-lain-pts@lokal.invalid", role: "tutor" as const, active: true });
  const clsPts = put("classrooms", { name: "Paket B Kelas 7 PTS", program: "B" as const, phase: "D", level: "7", semester: sem, tutorId: "", waliId: waliPts.id });
  const subjPts = put("subjects", { name: "Bahasa Indonesia PTS", code: "BIN-PTS", program: "B" as const, group: "Umum" as const, skk: 4, teacherId: tutorPts.id, semester: sem });
  const st1 = put("students", { name: "Budi PTS", nisn: "0088776655", nis: "PTS-1", gender: "L" as const, birthPlace: "Bandung", birthDate: "2011-05-01", classroomId: clsPts.id, guardian: "Pak Budi" });
  const st2 = put("students", { name: "Siti PTS", nisn: "0088776656", nis: "PTS-2", gender: "P" as const, birthPlace: "Bandung", birthDate: "2011-06-02", classroomId: clsPts.id, guardian: "Bu Siti" });

  // Otorisasi: tutor tanpa penugasan dan operator ditolak
  assert.throws(
    () => mutate(tutorLain, "batch-midterm-grades", { records: [{ studentId: st1.id, subjectId: subjPts.id, semester: sem, score: 80, description: "Coba" }] }),
    /penugasan/i
  );
  const operatorPts = put("users", { name: "Operator PTS", email: "op-pts@lokal.invalid", role: "operator" as const, active: true });
  assert.throws(
    () => mutate(operatorPts, "batch-midterm-grades", { records: [{ studentId: st1.id, subjectId: subjPts.id, semester: sem, score: 80, description: "Coba" }] }),
    /izin/i
  );

  // Simpan batch PTS: nilai 0 sah & berbeda dari null (kosong), tidak mengubah nilai akhir
  const saved = mutate(tutorPts, "batch-midterm-grades", {
    records: [
      { studentId: st1.id, subjectId: subjPts.id, semester: sem, score: 0, description: "Perlu pendampingan <script>x</script>" },
      { studentId: st2.id, subjectId: subjPts.id, semester: sem, score: null, description: "" }
    ]
  }) as import("../src/lib/types").MidtermGrade[];
  assert.equal(saved.length, 2);
  assert.equal(saved[0].score, 0);
  assert.equal(saved[1].score, null);
  assert.equal(all<Grade>("grades").some(g => g.studentId === st1.id && g.subjectId === subjPts.id), false);

  // Expected version conflict ditolak
  assert.throws(
    () => mutate(tutorPts, "save", { kind: "midtermGrades", record: { id: saved[0].id, version: 0, studentId: st1.id, subjectId: subjPts.id, semester: sem, score: 75, description: "Stale" } }),
    /berubah/i
  );

  // Jadwal kunci nilai berlaku pada PTS
  mutate(admin, "save-grading-lock", { lock: { locked: true, lockDate: "", lockedClassIds: [], note: "Tutup PTS." } });
  assert.throws(
    () => mutate(tutorPts, "save", { kind: "midtermGrades", record: { id: saved[0].id, version: saved[0].version, studentId: st1.id, subjectId: subjPts.id, semester: sem, score: 85, description: "Terkunci" } }),
    /Tutup PTS/
  );
  mutate(admin, "save-grading-lock", { lock: { locked: false, lockDate: "", lockedClassIds: [], note: "" } });

  // Cetak PTS: wali kelas dapat mengakses, tutor murni ditolak; HTML melakukan escaping dan membedakan 0 vs kosong
  assert.throws(() => midtermReports(tutorPts, st1.id), /Tutor/);
  const ptsReports = midtermReports(waliPts, null, clsPts.id);
  assert.equal(ptsReports.length, 2);
  const html = printableHtml(ptsReports, "midterm");
  assert.match(html, /LAPORAN HASIL PENILAIAN TENGAH SEMESTER \(PTS\)/);
  assert.match(html, /eRaporPK v/);
  assert.match(html, /&lt;script&gt;x&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script>x<\/script>/);
  const st1Report = ptsReports.find(r => r.studentId === st1.id)!;
  const st2Report = ptsReports.find(r => r.studentId === st2.id)!;
  assert.equal(st1Report.snapshot.grades.find(g => g.subject.id === subjPts.id)?.score, 0);
  assert.equal(st2Report.snapshot.grades.find(g => g.subject.id === subjPts.id)?.score, null);

  // Hapus nilai PTS
  mutate(tutorPts, "delete", { kind: "midtermGrades", id: saved[1].id });
  assert.equal(get("midtermGrades", saved[1].id), undefined);
});
test("Piagam Penghargaan/Prestasi, Buku Induk, dan Surat Keterangan Aktif Belajar: format, filter, dan HTML escaping", () => {
  const { previewReports, studentHistoryMap } = require("../src/lib/report-access") as typeof import("../src/lib/report-access");
  const { parsePrintOptions, printableHtml } = require("../src/lib/printing") as typeof import("../src/lib/printing");
  const reps = previewReports(admin, null, classroom.id);
  assert.ok(reps.length >= 1);
  // 1. Piagam dengan judul/catatan kustom yang mengandung HTML berbahaya wajib di-escape
  const certOpts = parsePrintOptions(new URLSearchParams({
    paper: "a4",
    certMode: "all",
    certTitle: "PIAGAM <img src=x onerror=alert(1)>",
    certNote: "Juara 1 <script>evil()</script> lomba keterampilan."
  }));
  const certHtml = printableHtml(reps, "certificate", { ...certOpts, landscape: true });
  assert.match(certHtml, /cert-frame/);
  assert.match(certHtml, /PIAGAM &lt;img src=x onerror=alert\(1\)&gt;/);
  assert.doesNotMatch(certHtml, /<script>evil\(\)<\/script>/);
  assert.match(certHtml, /eRaporPK v/);

  // 2. Surat Keterangan Aktif Belajar dengan nomor surat & keperluan ter-escape
  const letterOpts = parsePrintOptions(new URLSearchParams({
    paper: "f4",
    letterNo: "042/PKBM/XII/2026",
    letterPurpose: "pengajuan beasiswa <b>resmi</b>"
  }));
  const letterHtml = printableHtml([reps[0]], "active-letter", letterOpts);
  assert.match(letterHtml, /SURAT KETERANGAN AKTIF BELAJAR/);
  assert.match(letterHtml, /042\/PKBM\/XII\/2026/);
  assert.match(letterHtml, /pengajuan beasiswa &lt;b&gt;resmi&lt;\/b&gt;/);
  assert.doesNotMatch(letterHtml, /<b>resmi<\/b>/);

  // 3. Lembar Buku Induk memuat identitas, pas foto / kotak foto, dan riwayat hasil belajar
  const indukHtmlOut = printableHtml([reps[0]], "induk", { paper: "f4", historyByStudent: studentHistoryMap([reps[0]]) });
  assert.match(indukHtmlOut, /LEMBAR BUKU INDUK WARGA BELAJAR/);
  assert.match(indukHtmlOut, /Rekap Riwayat Hasil Belajar/);
  assert.match(indukHtmlOut, new RegExp(reps[0].snapshot.student.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
});
test("DEC-01 & ZIP-01: validasi keputusan semester/paket/tingkat, keputusan kolektif, dan izin ulang unduh ZIP", async () => {
  const { createPdfZipJob, readJobZip } = require("../src/lib/jobs") as typeof import("../src/lib/jobs");
  const semGanjil = "2026/2027 Ganjil";
  const semGenap = "2026/2027 Genap";
  const waliDec = put("users", { name: "Wali Keputusan", email: "wali-dec@lokal.invalid", role: "wali" as const, active: true });
  const tutorAsing = put("users", { name: "Tutor Asing Dec", email: "tutor-dec@lokal.invalid", role: "tutor" as const, active: true });
  const clsGanjil = put("classrooms", { name: "Paket B 9 Ganjil", program: "B" as const, phase: "D", level: "9", semester: semGanjil, tutorId: "", waliId: waliDec.id });
  const clsGenapAkhir = put("classrooms", { name: "Paket B 9 Genap", program: "B" as const, phase: "D", level: "9", semester: semGenap, tutorId: "", waliId: waliDec.id });
  const clsGenapNonAkhir = put("classrooms", { name: "Paket B 7 Genap", program: "B" as const, phase: "D", level: "7", semester: semGenap, tutorId: "", waliId: waliDec.id });
  const stGanjil = put("students", { name: "Siswa Ganjil Dec", nisn: "0077112201", nis: "D1", gender: "L" as const, birthPlace: "", birthDate: "", classroomId: clsGanjil.id, guardian: "" });
  const stAkhir1 = put("students", { name: "Siswa Akhir 1", nisn: "0077112202", nis: "D2", gender: "P" as const, birthPlace: "", birthDate: "", classroomId: clsGenapAkhir.id, guardian: "" });
  const stAkhir2 = put("students", { name: "Siswa Akhir 2", nisn: "0077112203", nis: "D3", gender: "L" as const, birthPlace: "", birthDate: "", classroomId: clsGenapAkhir.id, guardian: "" });
  const stNonAkhir = put("students", { name: "Siswa Non Akhir", nisn: "0077112204", nis: "D4", gender: "P" as const, birthPlace: "", birthDate: "", classroomId: clsGenapNonAkhir.id, guardian: "" });

  // Ganjil menolak Lulus / Naik Kelas
  assert.throws(
    () => mutate(waliDec, "batch-decision", { classroomId: clsGanjil.id, semester: semGanjil, decision: "Lulus" }),
    /Genap/i
  );
  assert.throws(
    () => mutate(waliDec, "save", { kind: "homeroom", record: { studentId: stGanjil.id, semester: semGanjil, sick: 0, permitted: 0, absent: 0, note: "Baik", extracurricular: "", cocurricular: "", achievement: "", decision: "Naik Kelas" } }),
    /Genap/i
  );
  // Genap tingkat akhir (Paket B kelas 9) menolak Naik Kelas, menerima Lulus
  assert.throws(
    () => mutate(waliDec, "batch-decision", { classroomId: clsGenapAkhir.id, semester: semGenap, decision: "Naik Kelas" }),
    /kelulusan/i
  );
  // Genap tingkat non-akhir (Paket B kelas 7) menolak Lulus, menerima Naik Kelas
  assert.throws(
    () => mutate(waliDec, "batch-decision", { classroomId: clsGenapNonAkhir.id, semester: semGenap, decision: "Lulus" }),
    /kenaikan kelas/i
  );
  // Tutor tanpa penugasan rombel ditolak
  assert.throws(
    () => mutate(tutorAsing, "batch-decision", { classroomId: clsGenapAkhir.id, semester: semGenap, decision: "Lulus" }),
    /wali kelas/i
  );
  // Isi catatan & keputusan salah satu siswa, lalu terapkan kolektif dengan onlyEmpty=true
  mutate(waliDec, "save", { kind: "homeroom", record: { studentId: stAkhir1.id, semester: semGenap, sick: 2, permitted: 1, absent: 0, note: "Sangat tekun.", extracurricular: "", cocurricular: "", achievement: "", decision: "Belum Lulus" } });
  const resOnlyEmpty = mutate(waliDec, "batch-decision", { classroomId: clsGenapAkhir.id, semester: semGenap, decision: "Lulus", onlyEmpty: true }) as { updated: number; skippedFilled: number };
  assert.equal(resOnlyEmpty.updated, 1);
  assert.equal(resOnlyEmpty.skippedFilled, 1);
  assert.equal(all<Homeroom>("homeroom").find(h => h.studentId === stAkhir1.id)?.decision, "Belum Lulus");
  assert.equal(all<Homeroom>("homeroom").find(h => h.studentId === stAkhir2.id)?.decision, "Lulus");
  // Terapkan ke semua mempertahankan catatan & kehadiran siswa yang sudah ada
  const resAll = mutate(waliDec, "batch-decision", { classroomId: clsGenapAkhir.id, semester: semGenap, decision: "Lulus", onlyEmpty: false }) as { updated: number };
  assert.equal(resAll.updated, 2);
  const hr1 = all<Homeroom>("homeroom").find(h => h.studentId === stAkhir1.id)!;
  assert.equal(hr1.decision, "Lulus");
  assert.equal(hr1.note, "Sangat tekun.");
  assert.equal(hr1.sick, 2);
  // Genap non-akhir berhasil dengan Naik Kelas
  const resPromo = mutate(waliDec, "batch-decision", { classroomId: clsGenapNonAkhir.id, semester: semGenap, decision: "Naik Kelas" }) as { updated: number };
  assert.equal(resPromo.updated, 1);
  assert.equal(all<Homeroom>("homeroom").find(h => h.studentId === stNonAkhir.id)?.decision, "Naik Kelas");

  // ZIP-01: wali buat job ZIP lalu dilepas dari rombel -> unduh ZIP harus ditolak saat pemeriksaan izin ulang
  const curClass = get<Classroom>("classrooms", classroom.id)!;
  const oldWaliId = curClass.waliId;
  put("classrooms", { ...curClass, waliId: waliDec.id });
  try {
    const job = await createPdfZipJob(waliDec, { classroomId: classroom.id, docType: "report" }, {
      immediate: true,
      renderer: async (reps) => Object.fromEntries(reps.map(r => [`${r.id}.pdf`, new Uint8Array([37, 80, 68, 70])]))
    });
    assert.equal(job.status, "done");
    // Saat masih menjadi wali, unduh berhasil
    assert.ok(readJobZip(waliDec, job.id).bytes.length > 0);
    // Setelah wali dilepas dari rombel, unduh ditolak
    put("classrooms", { ...get<Classroom>("classrooms", classroom.id)!, waliId: oldWaliId });
    assert.throws(() => readJobZip(waliDec, job.id), /tidak berlaku|akses/i);
  } finally {
    put("classrooms", { ...get<Classroom>("classrooms", classroom.id)!, waliId: oldWaliId });
  }
});
test("copy-semester menyalin rombel, mapel, mapping, dan penugasan secara atomik & idempoten tanpa mengubah arsip lama", () => {
  const { classMapping, saveClassMapping } = require("../src/lib/class-mapping") as typeof import("../src/lib/class-mapping");
  const srcSem = "2028/2029 Ganjil";
  const dstSem = "2028/2029 Genap";
  const tutorCopy = put("users", { name: "Tutor Copy", email: "tutor-copy@lokal.invalid", role: "tutor" as const, active: true });
  const waliCopy = put("users", { name: "Wali Copy", email: "wali-copy@lokal.invalid", role: "wali" as const, active: true });
  const srcCls = put("classrooms", { name: "Paket C Kelas 10 Copy", program: "C" as const, phase: "E", level: "10", semester: srcSem, tutorId: "", waliId: waliCopy.id });
  const srcSubj = put("subjects", { name: "Matematika Copy", shortName: "MTK", code: "MTK-CPY", program: "C" as const, group: "Umum" as const, skk: 4, teacherId: tutorCopy.id, semester: srcSem });
  put("assignments", { userId: tutorCopy.id, classroomId: srcCls.id, subjectId: srcSubj.id });
  // Simpan mapping khusus pada semester sumber
  saveClassMapping(srcCls, { version: 1, subjects: { [srcSubj.id]: { shortName: "Mat", order: 1, skk: 5 } } });
  // Tutor tidak boleh menyalin semester
  assert.throws(
    () => mutate(tutorCopy, "copy-semester", { sourceSemester: srcSem, targetSemester: dstSem }),
    /izin/i
  );
  // Semester sama ditolak
  assert.throws(
    () => mutate(admin, "copy-semester", { sourceSemester: srcSem, targetSemester: srcSem }),
    /tidak boleh sama/i
  );
  // Salin pertama membuat seluruh entitas baru & memetakan mapping + penugasan ke ID baru
  const first = mutate(admin, "copy-semester", { sourceSemester: srcSem, targetSemester: dstSem, switchActive: false }) as {
    createdClassrooms: number; createdSubjects: number; createdAssignments: number; skippedClassrooms: number;
  };
  assert.equal(first.createdClassrooms, 1);
  assert.equal(first.createdSubjects, 1);
  assert.equal(first.createdAssignments, 1);
  const dstCls = all<Classroom>("classrooms").find(c => c.semester === dstSem && c.name === "Paket C Kelas 10 Copy")!;
  const dstSubj = all<Subject>("subjects").find(s => s.semester === dstSem && s.code === "MTK-CPY")!;
  assert.notEqual(dstCls.id, srcCls.id);
  assert.notEqual(dstSubj.id, srcSubj.id);
  assert.equal(classMapping(dstCls).subjects[dstSubj.id]?.shortName, "Mat");
  assert.equal(all<Assignment>("assignments").some(a => a.classroomId === dstCls.id && a.subjectId === dstSubj.id && a.userId === tutorCopy.id), true);
  // Salin ulang bersifat idempoten (tidak menggandakan rombel, mapel, maupun penugasan)
  const second = mutate(admin, "copy-semester", { sourceSemester: srcSem, targetSemester: dstSem, switchActive: false }) as {
    createdClassrooms: number; skippedClassrooms: number; createdSubjects: number; skippedSubjects: number; createdAssignments: number; skippedAssignments: number;
  };
  assert.equal(second.createdClassrooms, 0);
  assert.equal(second.skippedClassrooms, 1);
  assert.equal(second.createdSubjects, 0);
  assert.equal(second.skippedSubjects, 1);
  assert.equal(second.createdAssignments, 0);
  assert.equal(second.skippedAssignments, 1);
  // Arsip semester sumber tetap utuh
  assert.equal(get<Classroom>("classrooms", srcCls.id)?.semester, srcSem);
});
test("mutasi digital warga belajar: simpan, hapus, otorisasi, dan tercetak aman pada Pelengkap Rapor & Buku Induk", () => {
  const { previewReports, studentHistoryMap } = require("../src/lib/report-access") as typeof import("../src/lib/report-access");
  const { printableHtml } = require("../src/lib/printing") as typeof import("../src/lib/printing");
  const stMut = put("students", { name: "Raka Mutasi", nisn: "0066554433", nis: "MUT-1", gender: "L" as const, birthPlace: "Bandung", birthDate: "2008-03-10", classroomId: classroom.id, guardian: "Pak Raka" });
  // Tutor tidak boleh mencatat mutasi
  assert.throws(
    () => mutate(tutor, "save-student-transfer", { studentId: stMut.id, transfer: { direction: "out", date: "2026-11-10", classLevel: "8", reason: "Pindah" } }),
    /izin/i
  );
  // Admin mencatat pindah keluar & pindah masuk (dengan teks yang harus di-escape)
  const afterOut = mutate(admin, "save-student-transfer", {
    studentId: stMut.id,
    transfer: { direction: "out", date: "2026-11-10", classLevel: "8", schoolName: "PKBM Tujuan", reason: "Ikut orang tua <script>x</script>" }
  }) as Student;
  assert.equal(afterOut.transfers?.length, 1);
  const afterIn = mutate(admin, "save-student-transfer", {
    studentId: stMut.id,
    transfer: { direction: "in", date: "2026-07-15", classLevel: "8", schoolName: "PKBM Asal", academicYear: "2026/2027" }
  }) as Student;
  assert.equal(afterIn.transfers?.length, 2);

  const rep = previewReports(admin, stMut.id, classroom.id)[0];
  // Halaman Pelengkap Rapor (Pindah Keluar & Pindah Masuk) memuat data mutasi & di-escape
  const coverHtmlOut = printableHtml([rep], "cover", { paper: "f4" });
  assert.match(coverHtmlOut, /PKBM Tujuan/);
  assert.match(coverHtmlOut, /PKBM Asal/);
  assert.match(coverHtmlOut, /Ikut orang tua &lt;script&gt;x&lt;\/script&gt;/);
  assert.doesNotMatch(coverHtmlOut, /<script>x<\/script>/);
  // Lembar Buku Induk juga memuat Riwayat Mutasi
  const indukOut = printableHtml([rep], "induk", { paper: "f4", historyByStudent: studentHistoryMap([rep]) });
  assert.match(indukOut, /Riwayat Mutasi/);
  assert.match(indukOut, /Pindah Keluar/);
  assert.match(indukOut, /Pindah Masuk/);

  // Hapus satu catatan mutasi
  const afterDel = mutate(admin, "delete-student-transfer", { studentId: stMut.id, transferId: afterOut.transfers![0].id }) as Student;
  assert.equal(afterDel.transfers?.length, 1);
  assert.equal(afterDel.transfers![0].direction, "in");
});
test("backup model portabel (JSON + SHA-256), dump migrasi PostgreSQL (.sql), dan paket kompatibel e-Rapor", () => {
  const { exportEraporCompatPackage, exportModelBundle, exportPostgresSql, restoreModelBundle } = require("../src/lib/backup-model") as typeof import("../src/lib/backup-model");
  // 1. Export & validasi Backup Model + proteksi tamper SHA-256
  const bundle = exportModelBundle();
  assert.equal(bundle.format, "eraporpk-model-bundle");
  assert.equal(bundle.schemaVersion, 1);
  assert.ok(bundle.counts.records > 0);
  assert.match(bundle.checksum, /^[a-f0-9]{64}$/);
  const tampered = JSON.stringify({ ...bundle, tables: { ...bundle.tables, settings: [] } });
  assert.throws(() => restoreModelBundle(tampered, admin.name), /Checksum SHA-256/);
  // Round-trip restore model bundle mengembalikan seluruh record secara atomik
  const restored = restoreModelBundle(JSON.stringify(bundle), admin.name, "uji-model.json");
  assert.equal(restored.records, bundle.counts.records);
  assert.equal(restored.checksum, bundle.checksum);

  // 2. Dump PostgreSQL (.sql) lengkap dengan DDL JSONB, views relasional, dan transaksi
  const pgSql = exportPostgresSql();
  assert.match(pgSql, /^-- Dump Migrasi PostgreSQL eRaporPK/m);
  assert.match(pgSql, /\bBEGIN;/);
  assert.match(pgSql, /CREATE TABLE IF NOT EXISTS records/);
  assert.match(pgSql, /CREATE OR REPLACE VIEW v_grades/);
  assert.match(pgSql, /INSERT INTO records \(kind, id, data\) VALUES/);
  assert.match(pgSql, /\bCOMMIT;/);

  // 3. Paket kompatibel e-Rapor memuat semester_id, struktur standar, disclaimer, dan checksum
  const compat = exportEraporCompatPackage();
  assert.equal(compat.format, "eraporpk-kemendikdasmen-compat");
  assert.match(compat.semester_id, /^\d{4}[12]$/);
  assert.ok(Array.isArray(compat.rombongan_belajar));
  assert.ok(Array.isArray(compat.nilai_rapor_terbit));
  assert.match(compat.compatibilityNote, /bukan aplikasi e-Rapor resmi pemerintah/i);
  assert.match(compat.checksum, /^[a-f0-9]{64}$/);
});
test("stabilitas sistem: listJobs tahan terhadap params JSON rusak dan isJobQueueRunning akurat saat idle", () => {
  const { isJobQueueRunning, listJobs } = require("../src/lib/jobs") as typeof import("../src/lib/jobs");
  assert.equal(isJobQueueRunning(), false);
  const badId = "job-corrupt-params-test";
  const now = new Date().toISOString();
  db().prepare("INSERT INTO jobs VALUES(?,?,?,?,?,?,?,?,?,?,?)")
    .run(badId, "pdf-zip", admin.id, "failed", 0, 1, "{not-valid-json", "", "Simulasi rusak", now, now);
  try {
    const jobs = listJobs(admin);
    const found = jobs.find(j => j.id === badId);
    assert.ok(found);
    assert.equal(found.docType, "report");
  } finally {
    db().prepare("DELETE FROM jobs WHERE id=?").run(badId);
  }
});
test("rencana pembelajaran berbasis TP, ekspor HTML/Word aman, absensi pertemuan, dan sinkron S/I/A ke wali", () => {
  const { attendanceSheetHtml, lessonPlanHtml, wrapDocumentHtml } = require("../src/lib/lesson-print") as typeof import("../src/lib/lesson-print");
  const sem = setting<typeof profile>("institution", profile).semester;
  const waliRpp = put("users", { name: "Wali RPP", email: "wali-rpp@lokal.invalid", role: "wali" as const, active: true });
  const tutorRpp = put("users", { name: "Tutor RPP", email: "tutor-rpp@lokal.invalid", role: "tutor" as const, active: true });
  const tutorAsing = put("users", { name: "Tutor Asing RPP", email: "tutor-asing@lokal.invalid", role: "tutor" as const, active: true });
  const clsRpp = put("classrooms", { name: "Paket C Kelas 10 RPP", program: "C" as const, phase: "E", level: "10", semester: sem, tutorId: "", waliId: waliRpp.id });
  const subjRpp = put("subjects", { name: "Bahasa Indonesia RPP", code: "BIN-RPP", program: "C" as const, group: "Umum" as const, skk: 4, teacherId: tutorRpp.id, semester: sem });
  const tpRpp = put("objectives", { subjectId: subjRpp.id, code: "TP-RPP-1", phase: "E" as const, description: "Menyusun teks laporan hasil observasi", criterion: "Struktur lengkap", experience: "Mengaplikasi" as const });
  const stRpp = put("students", { name: "Nadia <script>x</script>", nisn: "0099112233", nis: "RPP-1", gender: "P" as const, birthPlace: "Solo", birthDate: "2008-03-04", classroomId: clsRpp.id, guardian: "Bu Nadia" });

  // Tutor tanpa penugasan ditolak menyimpan RPP
  assert.throws(() => mutate(tutorAsing, "save", {
    kind: "lessonPlans",
    record: {
      classroomId: clsRpp.id, subjectId: subjRpp.id, semester: sem,
      title: "Teks LHO", meetingCount: 2, durationJp: 4, learningMode: "Tatap Muka",
      objectiveIds: [tpRpp.id], dimensions: ["Penalaran kritis"],
      studentReadiness: "Siap", materialCharacteristics: "Kontekstual",
      pedagogicalPractice: "PjBL", learningPartnership: "Komunitas",
      learningEnvironment: "Kelas", digitalTools: "Modul",
      openingActivities: "Apersepsi", understandActivities: "Memahami",
      applyActivities: "Mengaplikasi", reflectActivities: "Merefleksi",
      closingActivities: "Penutup", diagnosticAssessment: "Diagnostik",
      formativeAssessment: "Formatif", summativeAssessment: "Sumatif",
      lkpdNotes: "LKPD", readingMaterials: "Modul", rubricNotes: "Rubrik"
    }
  }), /ampu/i);

  // Tutor pengampu berhasil menyimpan RPP berbasis TP
  const savedPlan = mutate(tutorRpp, "save", {
    kind: "lessonPlans",
    record: {
      classroomId: clsRpp.id, subjectId: subjRpp.id, semester: sem,
      title: "Teks LHO <img src=x onerror=alert(1)>", meetingCount: 2, durationJp: 4, learningMode: "Tutorial",
      objectiveIds: [tpRpp.id], dimensions: ["Penalaran kritis", "Komunikasi"],
      studentReadiness: "Beragam", materialCharacteristics: "Aplikatif",
      pedagogicalPractice: "Diskusi kontekstual", learningPartnership: "Keluarga",
      learningEnvironment: "Ruang PKBM", digitalTools: "Gawai",
      openingActivities: "Salam & doa", understandActivities: "Baca contoh",
      applyActivities: "Susun teks", reflectActivities: "Refleksi",
      closingActivities: "Simpulan", diagnosticAssessment: "Tanya jawab",
      formativeAssessment: "Observasi", summativeAssessment: "Proyek LHO",
      lkpdNotes: "LKPD 1", readingMaterials: "Modul C", rubricNotes: "Rubrik 1-4"
    }
  }) as import("../src/lib/types").LessonPlan;
  assert.equal(savedPlan.teacherId, tutorRpp.id);
  assert.equal(boot(tutorRpp).lessonPlans?.some(p => p.id === savedPlan.id), true);
  assert.equal(boot(tutorAsing).lessonPlans?.some(p => p.id === savedPlan.id), false);
  // Wali kelas yang tidak mengampu mapel tersebut juga TIDAK boleh melihat/menyimpan RPP mapel tutor lain
  assert.equal(boot(waliRpp).lessonPlans?.some(p => p.id === savedPlan.id), false);

  // Media Pembelajaran: tolak URL tidak aman & tolak tutor/wali bukan pengampu mapel
  assert.throws(() => mutate(tutorRpp, "save", {
    kind: "learningMedia",
    record: { classroomId: clsRpp.id, subjectId: subjRpp.id, semester: sem, title: "Bad", type: "Tautan Web", url: "javascript:alert(1)", description: "", publishedToStudent: true }
  }), /http/i);
  assert.throws(() => mutate(waliRpp, "save", {
    kind: "learningMedia",
    record: { classroomId: clsRpp.id, subjectId: subjRpp.id, semester: sem, title: "Media Wali", type: "Video", url: "https://example.com/v", description: "", publishedToStudent: true }
  }), /ampu/i);
  const savedMedia = mutate(tutorRpp, "save", {
    kind: "learningMedia",
    record: { classroomId: clsRpp.id, subjectId: subjRpp.id, semester: sem, title: "Video LHO Kontekstual", type: "Video", url: "https://example.com/video-lho", description: "Tahap Memahami", lessonPlanId: savedPlan.id, publishedToStudent: true }
  }) as import("../src/lib/types").LearningMedia;
  assert.equal(boot(tutorRpp).learningMedia?.some(m => m.id === savedMedia.id), true);
  assert.equal(boot(waliRpp).learningMedia?.some(m => m.id === savedMedia.id), false);

  // HTML cetak & Word (.doc) meng-escape XSS dan memuat elemen Pembelajaran Mendalam + Media Terintegrasi
  const html = lessonPlanHtml(savedPlan, { institution: setting("institution", profile), classroom: clsRpp, subject: subjRpp, teacher: tutorRpp, objectives: [tpRpp], linkedMedia: [savedMedia] });
  assert.doesNotMatch(html, /<img src=x/i);
  assert.match(html, /Memahami \(Understand\)/);
  assert.match(html, /TP-RPP-1/);
  assert.match(html, /Video LHO Kontekstual/);
  assert.match(html, /https:\/\/example\.com\/video-lho/);
  const wordDoc = wrapDocumentHtml(html, savedPlan.title, { forWord: true });
  assert.match(wordDoc, /urn:schemas-microsoft-com:office:word/);

  // Catat 2 sesi absensi pertemuan & verifikasi sinkron S/I/A ke homeroom
  mutate(tutorRpp, "save", {
    kind: "attendanceSessions",
    record: {
      classroomId: clsRpp.id, subjectId: subjRpp.id, semester: sem,
      date: "2026-10-01", meetingNo: 1, topic: "Pertemuan 1", lessonPlanId: savedPlan.id,
      records: { [stRpp.id]: { status: "S", note: "Demam" }, "id-luar-rombel": { status: "A" } }
    }
  });
  mutate(tutorRpp, "save", {
    kind: "attendanceSessions",
    record: {
      classroomId: clsRpp.id, subjectId: subjRpp.id, semester: sem,
      date: "2026-10-08", meetingNo: 2, topic: "Pertemuan 2",
      records: { [stRpp.id]: { status: "A", note: "Tanpa kabar" } }
    }
  });
  const sessions = boot(tutorRpp).attendanceSessions?.filter(s => s.classroomId === clsRpp.id) || [];
  assert.equal(sessions.length, 2);
  assert.equal("id-luar-rombel" in sessions[0].records, false);

  // Tutor non-wali ditolak sinkron ke homeroom; Wali kelas diizinkan
  assert.throws(() => mutate(tutorRpp, "sync-attendance-homeroom", { classroomId: clsRpp.id, subjectId: subjRpp.id }), /wali kelas/i);
  const synced = mutate(waliRpp, "sync-attendance-homeroom", { classroomId: clsRpp.id, subjectId: subjRpp.id }) as { updated: number };
  assert.equal(synced.updated, 1);
  const hrSynced = all<Homeroom>("homeroom").find(h => h.studentId === stRpp.id && h.semester === sem);
  assert.equal(hrSynced?.sick, 1);
  assert.equal(hrSynced?.absent, 1);

  // HTML daftar hadir meng-escape nama siswa
  const attHtml = attendanceSheetHtml({ institution: setting("institution", profile), classroom: clsRpp, subject: subjRpp, teacher: tutorRpp, semester: sem, students: [stRpp], sessions });
  assert.doesNotMatch(attHtml, /<script>x<\/script>/i);
  assert.match(attHtml, /Jurnal Pelaksanaan Pertemuan/);
});
test("autoSelectObjectivesForScore & composeCompetencyDescription mengikuti grade nilai dan membedakan kosong vs nol", () => {
  const tps = [
    { id: "tp3", experience: "Merefleksi" },
    { id: "tp1", experience: "Memahami" },
    { id: "tp2", experience: "Mengaplikasi" }
  ];
  assert.equal(gradePredicate(null), null);
  assert.equal(gradePredicate(0)?.letter, "D");
  assert.equal(gradePredicate(92)?.letter, "A");
  assert.equal(gradePredicate(80)?.letter, "B");
  assert.equal(gradePredicate(70)?.letter, "C");

  // Nilai kosong -> checklist kosong
  assert.deepEqual(autoSelectObjectivesForScore(null, tps), { achieved: [], improvement: [] });
  // Grade A (>=85) -> semua tercapai
  assert.deepEqual(autoSelectObjectivesForScore(90, tps), { achieved: ["tp1", "tp2", "tp3"], improvement: [] });
  // Grade B (75-84) -> Memahami & Mengaplikasi tercapai, Merefleksi perlu peningkatan
  assert.deepEqual(autoSelectObjectivesForScore(80, tps), { achieved: ["tp1", "tp2"], improvement: ["tp3"] });
  // Grade C (65-74) -> Memahami tercapai, sisanya penguatan
  assert.deepEqual(autoSelectObjectivesForScore(70, tps), { achieved: ["tp1"], improvement: ["tp2", "tp3"] });
  // Nilai 0 (sah, bukan kosong) -> semua perlu pendampingan
  assert.deepEqual(autoSelectObjectivesForScore(0, tps), { achieved: [], improvement: ["tp1", "tp2", "tp3"] });

  const descA = composeCompetencyDescription("Matematika", ["memahami aljabar"], [], 92);
  assert.match(descA, /sangat baik/i);
  const descB = composeCompetencyDescription("Matematika", ["memahami aljabar"], ["merefleksi penerapan"], 80);
  assert.match(descB, /baik/i);
  assert.match(descB, /penguatan/i);
  const descNoTp = composeCompetencyDescription("Matematika", [], [], 60);
  assert.match(descNoTp, /pendampingan/i);
});
test("otorisasi foto siswa wali kelas hanya untuk rombel perwalian dan analisa AI kenaikan kelas lintas semester", async () => {
  const sem = setting<typeof profile>("institution", profile).semester;
  const prevSem = "2024/2025 Genap";
  const waliA = put("users", { name: "Wali Foto A", email: "wali-foto-a@test.id", role: "wali" as const, active: true });
  const waliB = put("users", { name: "Wali Foto B", email: "wali-foto-b@test.id", role: "wali" as const, active: true });
  const clsA = mutate(admin, "save", { kind: "classrooms", record: { name: "Paket B 8A Promo", program: "B", phase: "D", level: "8", semester: sem, tutorId: "", waliId: waliA.id } }) as Classroom;
  const clsB = mutate(admin, "save", { kind: "classrooms", record: { name: "Paket B 8B Lain", program: "B", phase: "D", level: "8", semester: sem, tutorId: "", waliId: waliB.id } }) as Classroom;
  const stA1 = mutate(admin, "save", { kind: "students", record: { name: "Siswa Naik", nisn: "0099112233", nis: "NA1", gender: "L", birthPlace: "Bandung", birthDate: "2011-01-01", classroomId: clsA.id, guardian: "Ortu A1" } }) as Student;
  const stA2 = mutate(admin, "save", { kind: "students", record: { name: "Siswa Risiko", nisn: "0099112234", nis: "NA2", gender: "P", birthPlace: "Bandung", birthDate: "2011-02-02", classroomId: clsA.id, guardian: "Ortu A2" } }) as Student;
  const stB1 = mutate(admin, "save", { kind: "students", record: { name: "Siswa Kelas Lain", nisn: "0099112235", nis: "NB1", gender: "L", birthPlace: "Bandung", birthDate: "2011-03-03", classroomId: clsB.id, guardian: "Ortu B1" } }) as Student;

  // Foto siswa: wali A boleh ubah siswa kelas A, ditolak untuk siswa kelas B; admin boleh keduanya
  const samplePng = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
  mutate(waliA, "save-student-photo", { studentId: stA1.id, photo: samplePng });
  assert.throws(() => mutate(waliA, "save-student-photo", { studentId: stB1.id, photo: samplePng }), /izin/i);
  mutate(admin, "save-student-photo", { studentId: stB1.id, photo: samplePng });

  // Data nilai semester sebelumnya & semester kini untuk analisa kenaikan kelas
  const pkgBSubjs = all<Subject>("subjects").filter(s => s.program === "B" && s.semester === sem);
  const subj1 = pkgBSubjs[0] || (mutate(admin, "save", { kind: "subjects", record: { name: "Bahasa Indonesia Promo", code: "BIN-PRM", program: "B", group: "Umum", skk: 4, teacherId: waliA.id, semester: sem } }) as Subject);
  put("grades", { studentId: stA1.id, subjectId: subj1.id, semester: prevSem, score: 78, description: "Baik.", achievedObjectiveIds: [], improvementObjectiveIds: [] });
  put("grades", { studentId: stA2.id, subjectId: subj1.id, semester: prevSem, score: 74, description: "Cukup.", achievedObjectiveIds: [], improvementObjectiveIds: [] });
  for (const m of all<Subject>("subjects").filter(s => s.program === "B" && s.semester === sem)) {
    put("grades", { studentId: stA1.id, subjectId: m.id, semester: sem, score: 86, description: "Sangat baik.", achievedObjectiveIds: [], improvementObjectiveIds: [] });
    put("grades", { studentId: stA2.id, subjectId: m.id, semester: sem, score: 62, description: "Perlu pendampingan.", achievedObjectiveIds: [], improvementObjectiveIds: [] });
  }
  put("homeroom", { studentId: stA2.id, semester: sem, sick: 0, permitted: 0, absent: 5, extracurricular: "", cocurricular: "", achievement: "", note: "Perlu pembinaan kehadiran.", decision: "", rubric: {} });

  // Wali B ditolak menganalisa kelas A
  await assert.rejects(() => analyzePromotionWithAi(waliB, { classroomId: clsA.id }), /akses/i);
  // Wali A berhasil menjalankan analisa AI kenaikan kelas
  const promo = await analyzePromotionWithAi(waliA, { classroomId: clsA.id });
  assert.equal(promo.classroomId, clsA.id);
  assert.equal(promo.metrics.studentCount, 2);
  assert.equal(promo.metrics.readyCount, 1);
  assert.equal(promo.metrics.atRiskCount, 1);
  assert.equal(promo.previousSemester, prevSem);
  const insightUp = promo.students.find(s => s.studentId === stA1.id)!;
  const insightRisk = promo.students.find(s => s.studentId === stA2.id)!;
  assert.equal(insightUp.status, "siap");
  assert.equal(insightUp.delta, 8);
  assert.equal(insightRisk.status, "risiko");
  assert.ok((insightRisk.delta ?? 0) < 0);
});
after(() => { db().close(); rmSync(folder, { recursive: true, force: true }); });
