import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import { readSheet } from "read-excel-file/node";
import writeExcelFile from "write-excel-file/node";
import { read, utils } from "@e965/xlsx";
import type { Boot, Grade } from "../../src/lib/types";
test("aktivasi, sinkronisasi idempoten, nilai, finalisasi, Excel, PDF dan tema", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Aktivasi Aplikasi" })).toBeVisible();
  await page.getByLabel("Nama PKBM").fill("PKBM Cakrawala Belajar");
  await page.getByLabel("Nama administrator").fill("Administrator PKBM");
  await page.getByLabel("Email Administrator").fill("admin@example.test");
  await page.locator('input[name="password"]').fill("pkbm123456");
  await page.getByRole("button", { name: "Aktifkan eRaporPK" }).click();
  const initialPassword = page.getByRole("dialog", { name: "Ganti kata sandi awal" });
  await expect(initialPassword).toBeVisible();
  expect((await page.request.get("/api/app")).ok()).toBeFalsy();
  await page.reload();
  await initialPassword.getByLabel("Kata sandi baru", { exact: true }).fill("PengujianRapor123!");
  await initialPassword.getByLabel("Konfirmasi kata sandi baru").fill("PengujianRapor123!");
  await initialPassword.getByRole("button", { name: "Simpan dan lanjutkan" }).click();
  await expect(page.getByRole("heading", { name: /Selamat datang, Administrator/ })).toBeVisible();
  await page.goto("/?view=profile");
  await expect(page.getByRole("region", { name: "Identitas pengguna" })).toContainText("PKBM Cakrawala Belajar");
  await expect(page.getByText("admin@example.test", { exact: true }).first()).toBeVisible();
  const security = page.locator("details").filter({ has: page.locator("summary", { hasText: "Ganti kata sandi" }) });
  await expect(security.getByLabel("Kata sandi saat ini")).toBeHidden();
  await security.locator("summary").focus();
  await page.keyboard.press("Enter");
  await expect(security.getByLabel("Kata sandi saat ini")).toBeVisible();
  await page.goto("/");
  const post = async (body: object) => {
    const response = await page.request.post("/api/app", { data: body, headers: { Origin: "http://localhost:3101" } });
    const result = await response.json();
    expect(response.ok(), JSON.stringify(result)).toBeTruthy();
    return result.data as Boot;
  };
  let data = await (await page.request.get("/api/app")).json() as Boot;
  const semester = data.institution.semester;
  const programs = ["A", "B", "C"];
  const fixture: Record<string, unknown> = {
    getSekolah: { nama: "PKBM Cakrawala Belajar", npsn: "12345678", alamat_jalan: "Jl. Pendidikan No. 12" },
    getRombonganBelajar: programs.map((p, i) => ({ rombongan_belajar_id: `kelas-${p}`, nama: `Paket ${p} ${[6,9,12][i]}`, semester_id: `${semester.slice(0,4)}1`,
      pembelajaran: p === "C" ? [
        { pembelajaran_id: "ipa-c", mata_pelajaran_id: "9001", nama_mata_pelajaran: "IPA" },
        { pembelajaran_id: "daya-c", mata_pelajaran_id: "9002", nama_mata_pelajaran: "Pemberdayaan Masyarakat", ptk_id: "ptk-0" }
      ] : []
    })),
    getPesertaDidik: programs.flatMap((p, index) => ["Alya Putri", "Bima Pratama", "Citra Lestari", "Dimas Saputra"].map((name, i) => ({ peserta_didik_id: `pd-${p}-${i}`, nama: `${name} ${p}`, nisn: `${index}${String(i).padStart(9,"0")}`, nipd: `WB-${p}${i}`, jenis_kelamin: "P", tanggal_lahir: "2005-04-12", tempat_lahir: "Bandung", nama_wali: "Wali", rombongan_belajar_id: `kelas-${p}` }))),
    getGtk: ["Guru", "Kepala Sekolah"].map((role,i) => ({ ptk_id: `ptk-${i}`, nama: `GTK ${i}`, jenis_ptk_id_str: role, nip: `1960000${i}` }))
  };
  const bridge = createServer((req, res) => {
    const url = new URL(req.url!, "http://localhost");
    const rows = fixture[url.pathname.replace(/^\/WebService\//, "")];
    if (!rows || req.headers.authorization !== "Bearer token-e2e" || url.searchParams.get("npsn") !== "12345678") {
      res.end('HTTP/1.0 403 Forbidden\r\n\r\n{"success":false}'); return;
    }
    res.end(JSON.stringify({ results: Array.isArray(rows) ? rows.length : 1, rows }));
  });
  (fixture.getRombonganBelajar as Record<string, unknown>[]).push({
    rombongan_belajar_id: "eks-teater", jenis_rombel: 51, nama: "Teater", semester_id: `${semester.slice(0, 4)}1`
  });
  await new Promise<void>(resolve => bridge.listen(0, "127.0.0.1", resolve));
  const address = bridge.address() as { port: number };
  try {
    await post({ action: "dapodik", operation: "test", url: `http://127.0.0.1:${address.port}`, npsn: "12345678", token: "token-e2e" });
    data = await post({ action: "dapodik", operation: "stage" });
    expect(data.students).toHaveLength(0);
    data = await post({ action: "dapodik", operation: "commit", stageId: data.staged!.id });
    expect(data.students).toHaveLength(12);
    (fixture.getPesertaDidik as Record<string, unknown>[])[0].nama_ayah = "Ayah Pengujian";
    data = await post({ action: "dapodik", operation: "stage" });
    data = await post({ action: "dapodik", operation: "commit", stageId: data.staged!.id });
    expect(data.students).toHaveLength(12);
    expect(data.students.some(s => s.fatherName === "Ayah Pengujian")).toBeTruthy();
  } finally { await new Promise<void>((resolve, reject) => bridge.close(e => e ? reject(e) : resolve())); }
  const teacherId = data.users.find(u => u.role === "tutor")!.id;
  async function switchTeacher(enter: boolean) {
    const response = await page.request.post("/api/auth", { headers: { Origin: "http://localhost:3101" }, data: enter ? { action: "impersonate", userId: teacherId } : { action: "stop-impersonate" } });
    expect(response.ok(), await response.text()).toBeTruthy();
  }
  for (const program of programs) for (const [i,name] of ["Bahasa Indonesia","Matematika","Pemberdayaan","Keterampilan"].entries()) {
    data = await post({ action: "save", kind: "subjects", record: { program, name, code: `M${i}`, group: i < 2 ? "Umum" : name, skk: 4, teacherId, semester } });
  }
  data = await post({ action: "institution", record: { ...data.institution, city: "Bandung", head: "Dr. Ratna Wulandari", headNip: "", reportDate: "2026-12-18" } });
  for (const classroom of [...data.classrooms]) data = await post({ action: "save", kind: "classrooms", record: { ...classroom, waliId: data.user.id } });
  const student = data.students[0];
  const classroom = data.classrooms.find(c => c.id === student.classroomId)!;
  const subjects = data.subjects.filter(s => s.program === classroom.program);
  data = await post({ action: "save", kind: "homeroom", record: { studentId: student.id, semester, sick: 1, permitted: 0, absent: 0, note: "Pertahankan semangat belajar dan kemandirian.", extracurricular: "Pramuka — aktif berkolaborasi.", cocurricular: "Proyek kebun bersama: menunjukkan kolaborasi dan kepedulian kesehatan.", achievement: "Partisipasi pameran keterampilan.", decision: "" } });
  await page.goto("/?view=extracurricular");
  await page.getByLabel("Pilih kegiatan ekstrakurikuler").selectOption("Teater");
  await page.getByRole("row").filter({ hasText: student.name }).getByRole("button", { name: "+ Tambah kegiatan" }).click();
  await page.getByLabel(`Keterangan ${student.name} 2`, { exact: true }).fill("Mandiri - dalam latihan.");
  await page.getByRole("button", { name: "Simpan (1)", exact: true }).click();
  await expect.poll(async () => ((await (await page.request.get("/api/app")).json()) as Boot).homeroom.find(h => h.studentId === student.id)?.extracurricular).toContain("Teater (Baik)");
  await page.reload();
  await expect(page.getByLabel(`Keterangan ${student.name} 2`, { exact: true })).toHaveValue("Mandiri - dalam latihan.");
  await switchTeacher(true);
  await page.goto("/?view=dashboard");
  const subject = subjects.find(s => s.teacherId === teacherId)!;
  const slot = page.getByRole("row").filter({ has: page.getByRole("button", { name: "TP", exact: true }) })
    .filter({ hasText: classroom.name }).filter({ hasText: subject.reportName || subject.name });
  await slot.first().getByRole("button", { name: "TP", exact: true }).click();
  await expect(page.getByLabel("Filter kelas", { exact: true })).toHaveValue(classroom.id);
  await expect(page.getByLabel("Filter mata pelajaran")).toHaveValue(subject.id);
  await expect(page.getByRole("button", { name: "Tambah TP", exact: true })).toHaveCount(1);
  await page.locator("section.card").getByRole("button", { name: "Input Nilai", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "Rombongan belajar", exact: true })).toHaveValue(classroom.id);
  await expect(page.getByRole("combobox", { name: "Mata pelajaran", exact: true })).toHaveValue(subject.id);
  await page.getByRole("button", { name: "Kelola TP" }).click();
  await expect(page.getByLabel("Filter kelas", { exact: true })).toHaveValue(classroom.id);
  await expect(page.getByLabel("Filter mata pelajaran")).toHaveValue(subject.id);
  expect((await page.request.get("/api/export?type=akun")).status()).toBe(403);
  for (const subject of subjects) data = await post({ action: "save", kind: "grades", record: { studentId: student.id, subjectId: subject.id, semester, score: 85, description: "Mampu memahami konsep dan menerapkannya dalam kehidupan sehari-hari. Terus tingkatkan kemampuan merefleksi proses belajar." } });
  data = await post({ action: "batch-objectives", records: [{ subjectId: subject.id, code: "TP-EDIT", description: "menjelaskan konsep dasar", criterion: "Menjelaskan satu konsep", experience: "Memahami" }] });
  await page.locator("section.card").getByRole("button", { name: "Input Nilai", exact: true }).click();
  await page.reload();
  await page.getByRole("combobox", { name: "Rombongan belajar", exact: true }).selectOption(classroom.id);
  await page.getByRole("combobox", { name: "Mata pelajaran", exact: true }).selectOption(subject.id);
  await page.getByRole("button", { name: /Nilai Tersimpan/ }).click();
  await page.getByRole("button", { name: `Edit nilai dan TP ${student.name}`, exact: true }).click();
  const scoreInput = page.getByLabel(`Nilai ${student.name}`, { exact: true });
  await expect(scoreInput).toBeFocused();
  await scoreInput.fill("80");
  await page.getByRole("row").filter({ has: scoreInput }).getByTitle("Tandai TP-EDIT Tercapai Optimal (T)", { exact: true }).click();
  await page.getByRole("button", { name: "Simpan 1 perubahan" }).click();
  await expect.poll(async () => {
    const current: Boot = await (await page.request.get("/api/app")).json();
    const grade = current.grades.find(g => g.studentId === student.id && g.subjectId === subject.id);
    return [grade?.score, grade?.achievedObjectiveIds];
  }).toEqual([80, [data.objectives.find(o => o.code === "TP-EDIT")!.id]]);
  const templateResponse = await page.request.get(`/api/export?type=template&classroom=${classroom.id}&subject=${subjects[0].id}`);
  expect(templateResponse.ok()).toBeTruthy();
  const workbook = await readSheet(Buffer.from(await templateResponse.body()));
  expect(workbook[0][5]).toBe("NILAI");
  workbook[1][5] = 88;
  const upload = await writeExcelFile(workbook).toBuffer();
  const preview = await page.request.post("/api/import", { headers: { Origin: "http://localhost:3101" }, multipart: { file: { name: "nilai.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: upload } } });
  expect(preview.ok(), await preview.text()).toBeTruthy();
  const imported = await preview.json();
  data = await post({ action: "batch-grades", records: imported.records });
  expect(data.grades.find(g => g.studentId === student.id && g.subjectId === subjects[0].id)!.score).toBe(88);
  // Impor GTK: template, pratinjau, penerapan, dan ulang-impor idempoten.
  await switchTeacher(false);
  const gtkTemplate = await page.request.get("/api/export?type=gtk");
  expect(gtkTemplate.ok(), await gtkTemplate.text()).toBeTruthy();
  const gtkBook = await readSheet(Buffer.from(await gtkTemplate.body()));
  expect(gtkBook[0]).toEqual(["NAMA", "EMAIL", "PERAN", "NIP", "PAKET", "KODE_MAPEL", "ROMBEL", "VERSI"]);
  gtkBook.push(["Tutor Impor", "tutor@impor.test", "tutor", "19870101", classroom.program, subjects[0].code, classroom.name, 0]);
  const gtkUpload = await writeExcelFile(gtkBook).toBuffer();
  const gtkPreview = await page.request.post("/api/import", { headers: { Origin: "http://localhost:3101" }, multipart: { kind: "gtk", file: { name: "gtk.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: gtkUpload } } });
  expect(gtkPreview.ok(), await gtkPreview.text()).toBeTruthy();
  const gtkRecords = (await gtkPreview.json()).records as { email: string; assignments: { subjectId: string }[] }[];
  expect(gtkRecords).toHaveLength(4);
  const tutorRecord = gtkRecords.find(r => r.email === "tutor@impor.test")!;
  expect(tutorRecord.assignments).toHaveLength(1);
  data = await post({ action: "batch-gtk", records: gtkRecords });
  expect(data.users).toHaveLength(4);
  expect(data.assignments).toHaveLength(2);
  // Akun impor belum memiliki kata sandi sehingga belum dapat masuk.
  const noPassword = await page.request.post("/api/auth", { headers: { Origin: "http://localhost:3101" }, data: { action: "login", email: "tutor@impor.test", password: "KataSandiUji123!" } });
  expect(noPassword.status()).toBe(400);
  // Ekspor ulang lalu impor ulang: versi cocok dan tidak ada akun/penugasan ganda.
  const gtkAgain = await readSheet(Buffer.from(await (await page.request.get("/api/export?type=gtk")).body()));
  expect(gtkAgain.find(r => r[1] === "tutor@impor.test")?.[7]).toBe(1);
  const gtkUpload2 = await writeExcelFile(gtkAgain).toBuffer();
  const gtkPreview2 = await page.request.post("/api/import", { headers: { Origin: "http://localhost:3101" }, multipart: { kind: "gtk", file: { name: "gtk-ulang.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: gtkUpload2 } } });
  expect(gtkPreview2.ok(), await gtkPreview2.text()).toBeTruthy();
  data = await post({ action: "batch-gtk", records: (await gtkPreview2.json()).records });
  expect(data.users).toHaveLength(4);
  expect(data.assignments).toHaveLength(2);
  data = await post({ action: "generate-report", studentId: student.id });
  const report = data.reports[0];
  expect(report.status).toBe("PUBLISHED");
  await page.goto(`/cetak?id=${report.id}&type=complete`);
  await expect(page.locator(".pdf-paper canvas").first()).toHaveAttribute("width", /\d+/);
  await expect(page.locator(".sheet.supplement")).toHaveCount(3);
  await expect(page.locator(".report-sheet").getByRole("row").filter({ hasText: "Teater" })).toContainText("Baik");
  await expect(page.getByRole("columnheader", { name: "Tanggapan Orang Tua/Wali Murid" })).toBeVisible();
  await page.getByRole("button", { name: "Opsi Cetak" }).click();
  const watermark = page.getByRole("combobox", { name: "Watermark", exact: true });
  await expect(watermark).toHaveValue("logo");
  await watermark.selectOption("none");
  await expect(page.getByRole("link", { name: "Unduh PDF" })).toHaveAttribute("href", /watermark=none/);
  await expect(page.locator(".print-watermark")).toHaveCount(0);
  await page.getByRole("button", { name: "Opsi Cetak" }).click();
  const margins = page.getByRole("group", { name: "Margin manual (mm)" });
  await margins.getByLabel("Kiri").fill("15");
  await margins.getByLabel("Bawah").fill("12");
  await margins.getByRole("button", { name: "Terapkan margin" }).click();
  const pdfLink = page.getByRole("link", { name: "Unduh PDF" });
  await expect(pdfLink).toHaveAttribute("href", /ml=15/);
  await expect(pdfLink).toHaveAttribute("href", /mb=12/);
  await expect(pdfLink).toHaveAttribute("href", /watermark=none/);
  await page.goto(`/cetak?id=${report.id}&type=cover`);
  await expect(page.locator(".pdf-paper")).toHaveCount(5);
  const sheets = page.locator(".sheet.supplement");
  await expect(sheets).toHaveCount(5);
  await expect(sheets.nth(2)).toContainText("Ayah Pengujian");
  const bounds = await page.locator(".pdf-paper canvas").first().boundingBox();
  // Chromium rounds paper dimensions when it writes the PDF MediaBox.
  expect(Math.abs(bounds!.width - 215 * 96 / 25.4)).toBeLessThan(1);
  expect(Math.abs(bounds!.height - 330 * 96 / 25.4)).toBeLessThan(1);
  await page.goto("/?view=printSupplement");
  await page.getByLabel("Pilih Kelas").selectOption(classroom.id);
  const generate = page.getByRole("link", { name: /^(Cetak|Buat) PDF$/ });
  await expect(generate).toHaveAttribute("href", /\/api\/pdf\?.*type=cover/);
  await page.getByRole("button", { name: "Tanda Terima", exact: true }).click();
  await page.getByLabel("Pilih Kelas").selectOption(classroom.id);
  const receiptLink = await page.getByRole("link", { name: "Cetak / Pratinjau", exact: true }).getAttribute("href");
  await page.goto(receiptLink!);
  await expect(page.locator(".pdf-paper").first()).toBeVisible();
  await expect(page.locator(".receipt tbody tr")).toHaveCount(data.students.filter(s => s.classroomId === classroom.id).length);
  await expect(page.locator(".receipt-sign .sig-name")).toHaveText(report.snapshot.waliName);
  // Verifikasi cetak Rapor Tengah Semester (PTS)
  await page.goto("/?view=printMidterm");
  await page.getByLabel("Pilih Kelas").selectOption(classroom.id);
  await expect(page.getByRole("link", { name: "Unduh PDF PTS Rombel" })).toHaveAttribute("href", /\/api\/pdf\?.*type=midterm/);
  const ptsPdf = await page.request.get(`/api/pdf?classroom=${classroom.id}&type=midterm&paper=f4`);
  expect(ptsPdf.ok(), ptsPdf.ok() ? "" : await ptsPdf.text()).toBeTruthy();
  expect((await ptsPdf.body()).subarray(0, 4).toString()).toBe("%PDF");
  for (const paper of ["a4", "f4", "letter"]) {
    const supplement = await page.request.get(`/api/pdf?id=${report.id}&type=cover&paper=${paper}&footer=0`);
    expect(supplement.ok()).toBeTruthy();
    expect((await supplement.body()).toString("latin1").match(/\/Type\s*\/Page\b/g)).toHaveLength(5);
  }
  const rejected = await page.request.post("/api/app", { headers: { Origin: "http://localhost:3101" }, data: { action: "save", kind: "grades", record: { ...data.grades[0], score: 99 } } });
  expect(rejected.status()).toBe(400);
  const pdf = await page.request.get(`/api/pdf?id=${report.id}&type=complete`);
  expect(pdf.ok(), pdf.ok() ? "" : await pdf.text()).toBeTruthy();
  const mediaBox = (await pdf.body()).toString("latin1").match(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)/);
  expect(mediaBox, "Ukuran halaman PDF bawaan").not.toBeNull();
  expect(Math.abs(Number(mediaBox![1]) * 25.4 / 72 - 215)).toBeLessThan(1);
  expect(Math.abs(Number(mediaBox![2]) * 25.4 / 72 - 330)).toBeLessThan(1);
  const transcriptPdf = await page.request.get(`/api/pdf?student=${student.id}&type=transcript&paper=f4`);
  expect(transcriptPdf.ok(), transcriptPdf.ok() ? "" : await transcriptPdf.text()).toBeTruthy();
  expect((await transcriptPdf.body()).subarray(0, 4).toString()).toBe("%PDF");
  const leger = await page.request.get("/api/export?type=leger");
  const legerRows = await readSheet(Buffer.from(await leger.body()));
  expect(legerRows[1][legerRows[0].indexOf(subjects[0].name)]).toBe(88);
  const backup = await page.request.get("/api/backup");
  expect((await backup.body()).subarray(0, 15).toString()).toBe("SQLite format 3");
  const anonymous = await request.get("/api/app");
  expect(anonymous.status()).toBe(401);
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto("/");
  await expect(page.getByText("12", { exact: true }).first()).toBeVisible();
  await page.screenshot({ path: "test-results/dashboard-light.png", fullPage: true });
  await page.getByRole("button", { name: /Ganti tema/ }).click();
  await page.getByRole("button", { name: /Ganti tema/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.screenshot({ path: "test-results/dashboard-dark.png", fullPage: true });
  await page.getByRole("button", { name: "Data Warga Belajar", exact: true }).click();
  await expect(page.getByText("Alya Putri A")).toBeVisible();
  const nisBook = await readSheet(await (await page.request.get("/api/export?type=nis-template")).body());
  const nisRow = nisBook.find(row => row[0] === student.nisn)!;
  nisRow[4] = "0000123";
  await page.locator('input[type=file][accept*=".csv"]').setInputFiles({
    name: "nis.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: await writeExcelFile([nisBook[0], nisRow]).toBuffer()
  });
  await expect(page.getByRole("dialog").getByText("Siap diperbarui", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Terapkan Update NIS" }).click();
  await expect(page.getByRole("row").filter({ hasText: student.name }).getByText("0000123")).toBeVisible();
  await page.goto("/?view=grades");
  await expect(page.getByLabel("Nilai Bima Pratama A")).toHaveCount(0);
  await switchTeacher(true);
  await page.goto("/?view=grades");
  const gradePanel = page.locator("section.card", { has: page.getByRole("heading", { name: /^Input Nilai/ }) });
  await gradePanel.locator("label", { hasText: "Rombongan belajar" }).locator("select").selectOption({ label: `${classroom.name} · Paket ${classroom.program}` });
  await gradePanel.locator("label", { hasText: "Mata pelajaran" }).locator("select").selectOption({ label: `${subjects[0].name} · Paket ${subjects[0].program}` });
  await expect(gradePanel.getByRole("row").filter({ hasText: student.name }).getByText("88", { exact: true })).toBeVisible();
  // Mode input cepat massal + isi draf deskripsi + simpan batch untuk siswa kedua yang belum terkunci.
  await gradePanel.getByRole("button", { name: /1\. Edit Nilai/ }).click();
  await gradePanel.getByLabel("Nilai Bima Pratama A").fill("91");
  await gradePanel.getByRole("button", { name: /2\. Deskripsi Rapor/ }).click();
  await gradePanel.getByRole("button", { name: "Susun deskripsi otomatis" }).click();
  await gradePanel.getByRole("button", { name: "Simpan 1 perubahan" }).click();
  await gradePanel.getByRole("button", { name: /Nilai Tersimpan/ }).click();
  await expect(gradePanel.getByText("91", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Pemberdayaan & Kokurikuler" }).click();
  await page.getByLabel("Rombel pemberdayaan").selectOption(data.classrooms.find(c => c.program === "C")!.id);
  await page.getByRole("button", { name: "Buka input nilai pemberdayaan" }).click();
  await gradePanel.getByLabel("Nilai Bima Pratama C", { exact: true }).fill("0");
  await gradePanel.getByRole("button", { name: /2\. Deskripsi Rapor/ }).click();
  await gradePanel.getByLabel("Deskripsi Bima Pratama C").fill("Masih memerlukan pendampingan.");
  await gradePanel.getByRole("button", { name: "Simpan 1 perubahan" }).click();
  await gradePanel.getByRole("button", { name: "Lihat rekap pemberdayaan" }).click();
  const empowermentRow = page.getByRole("row").filter({ hasText: "Bima Pratama C" });
  await expect(empowermentRow.getByRole("cell", { name: "0", exact: true })).toBeVisible();
  await expect(empowermentRow).toContainText("Masih memerlukan pendampingan.");
  // Modal penugasan per rombel-mapel.
  await switchTeacher(false);
  await page.goto("/");
  await page.getByRole("button", { name: "Data Mata Pelajaran", exact: true }).click();
  await expect(page.getByRole("button", { name: "Penugasan", exact: true }).first()).toBeVisible();
  await page.getByRole("row").filter({ hasText: "9001" }).getByRole("button", { name: "Penugasan", exact: true }).click();
  const assignDialog = page.getByRole("dialog");
  await expect(assignDialog.getByText(/Tutor pengampu utama/).first()).toBeVisible();
  await assignDialog.getByLabel("Rombel").selectOption({ index: 1 });
  await assignDialog.getByLabel("Tutor").selectOption({ label: "Tutor Impor · Tutor" });
  await assignDialog.getByRole("button", { name: "Tambah penugasan" }).click();
  await expect(assignDialog.getByRole("cell", { name: "Tutor Impor", exact: true })).toBeVisible();
  await assignDialog.getByRole("button", { name: "Tutup", exact: true }).last().click();
  // Menu Pengguna & Akses menampilkan impor GTK dan status kata sandi.
  await page.getByRole("button", { name: "Data Pengguna", exact: true }).click();
  const accountLink = page.getByRole("link", { name: "Ekspor Akun (.xls)" });
  const accountExport = await page.request.get((await accountLink.getAttribute("href"))!);
  expect(accountExport.headers()["content-type"]).toBe("application/vnd.ms-excel");
  const accountRows = utils.sheet_to_json<string[]>(read(await accountExport.body()).Sheets.Akun, { header: 1, defval: "" });
  expect(accountRows[0]).toEqual(["Nama", "Username", "Kata sandi awal"]);
  expect(accountRows).toContainEqual(["Administrator PKBM", "admin@example.test", ""]);
  await expect(page.getByRole("button", { name: "Impor GTK" })).toBeVisible();
  await expect(page.getByText("Belum digenerate").first()).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Buka menu" }).click();
  await expect(page.getByRole("button", { name: "Data Warga Belajar", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Data Warga Belajar", exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
  await page.screenshot({ path: "test-results/mobile.png", fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/");
  await page.getByRole("button", { name: "Ambil Data Dapodik", exact: true }).click();
  await page.getByRole("button", { name: "Ubah Koneksi", exact: true }).click();
  for (const label of ["Token Web Service", "URL Ambil Data Dapodik", "NPSN Sekolah", "Nama Koneksi"]) await expect(page.getByLabel(label).first()).toBeVisible();
  expect(errors).toEqual([]);
  await page.getByRole("button",{name:"Data Referensi",exact:true}).click();
  await page.getByLabel("Cari referensi mata pelajaran").fill("Bahasa Prancis");
  await expect(page.getByRole("cell",{name:/Bahasa Prancis/}).first()).toBeVisible();
  await page.goto("/?view=printReports");
  await page.getByRole("button", {name:/Tanggal Rapor & Kesiapan Semester/}).click();
  await page.getByLabel(/Tanggal Rapor Semester/).fill("2026-12-19");
  await page.getByRole("button",{name:/Simpan Tanggal Rapor/i}).click();
  await expect.poll(async () => ((await (await page.request.get("/api/app")).json()) as Boot).institution.reportDate).toBe("2026-12-19");
  const archived = ((await (await page.request.get("/api/app")).json()) as Boot).reports.find(r => r.id === report.id)!;
  expect(archived.snapshot.institution.reportDate).toBe("2026-12-18");
  await page.getByRole("button",{name:"Kirim Nilai ke Dapodik",exact:true}).click();
  await page.getByRole("combobox",{name:"Rapor terbit",exact:true}).selectOption(report.id);
  await expect(page.getByRole("button",{name:"Periksa dan tampilkan pratinjau"})).toBeEnabled();
  // Portal warga belajar, arsip ZIP PDF persisten, audit server & verifikasi QR.
  await page.getByRole("button", { name: "Status Penilaian", exact: true }).click();
  await page.getByRole("button", { name: "Buat arsip ZIP" }).click();
  await expect(page.getByRole("link", { name: "Unduh ZIP" }).first()).toBeVisible({ timeout: 30000 });
  const zipHref = (await page.getByRole("link", { name: "Unduh ZIP" }).first().getAttribute("href"))!;
  const zipRes = await page.request.get(zipHref);
  expect(zipRes.ok()).toBeTruthy();
  const zipBytes = await zipRes.body();
  expect(zipBytes[0]).toBe(0x50);
  expect(zipBytes[1]).toBe(0x4b);
  const auditRes = await page.request.get("/api/records?kind=audit&limit=10");
  expect(auditRes.ok()).toBeTruthy();
  expect((await auditRes.json()).total).toBeGreaterThan(0);
  await page.getByRole("row").filter({ hasText: student.name }).getByRole("button", { name: "Portal", exact: true }).click();
  const portalDialog = page.getByRole("dialog");
  await portalDialog.getByRole("button", { name: "Buat akses portal" }).click();
  const portalKeyText = (await portalDialog.locator(".portal-key-box code").textContent())!;
  expect(portalKeyText.length).toBeGreaterThan(15);
  await portalDialog.getByRole("button", { name: "Tutup", exact: true }).last().click();
  const verifyPage = await page.context().newPage();
  await verifyPage.goto(`/verifikasi?id=${report.id}&sum=${report.checksum}`);
  await expect(verifyPage.getByRole("heading", { name: "DOKUMEN TERVERIFIKASI", exact: true })).toBeVisible();
  await verifyPage.goto("/portal");
  await verifyPage.getByLabel("Kode akses dari PKBM").fill(portalKeyText);
  await verifyPage.getByRole("button", { name: "Buka portal rapor" }).click();
  await expect(verifyPage.getByRole("heading", { name: student.name, exact: true })).toBeVisible();
  await verifyPage.close();
  await page.goto("/?view=subjects");
  await page.getByLabel("Filter paket").selectOption("C");
  await page.getByRole("button", { name: "Tambah mapel lokal" }).click();
  const subjectDialog = page.getByRole("dialog");
  await expect(subjectDialog.getByRole("combobox", { name: /Paket pendidikan/ })).toHaveValue("C");
  await subjectDialog.getByRole("button", { name: "Batal" }).click();
  await page.getByRole("button", { name: "Keterampilan Komputer / TIK" }).click();
  await expect(subjectDialog.getByRole("combobox", { name: /Paket pendidikan/ })).toHaveValue("C");
  await subjectDialog.getByRole("button", { name: "Simpan perubahan" }).click();
  const localSubject = page.getByRole("row").filter({ hasText: "KTR-TIK" });
  await expect(localSubject).toContainText("Paket C");
  await page.reload();
  await localSubject.getByRole("button", { name: "Sunting" }).click();
  await expect(subjectDialog.getByRole("combobox", { name: /Paket pendidikan/ })).toHaveValue("C");
  await subjectDialog.getByRole("button", { name: "Batal" }).click();
  // One long table (not two explicit sheet sections) must paginate in preview.
  await page.getByRole("button", { name: /Mapping Tampilan Rapor/ }).click();
  await page.getByLabel("Filter Paket Pendidikan").selectOption("C");
  const classC = data.classrooms.find(c => c.program === "C")!;
  await page.getByLabel("Berlaku untuk").selectOption(classC.id);
  const mappingRow = page.getByRole("row").filter({ hasText: "KTR-TIK" });
  await mappingRow.getByPlaceholder("Mis. MTK").fill("TIK Kelas C");
  await page.getByRole("button", { name: "Simpan Mapping (1)", exact: true }).click();
  await expect(page.getByLabel("Berlaku untuk")).toBeEnabled();
  await page.getByLabel("Berlaku untuk").selectOption("");
  await expect(mappingRow.getByPlaceholder("Mis. MTK")).toHaveValue("");
  await page.getByLabel("Berlaku untuk").selectOption(classC.id);
  await expect(mappingRow.getByPlaceholder("Mis. MTK")).toHaveValue("TIK Kelas C");
  const ipaRow = page.getByRole("row").filter({ hasText: "9001" });
  const topMapel = page.getByRole("row").filter({ has: page.getByLabel("Posisi Bahasa Indonesia", { exact: true }) });
  await ipaRow.getByTitle("Seret IPA", { exact: true }).dragTo(topMapel);
  await expect(ipaRow.getByRole("button", { name: "Naikkan IPA", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: /^Simpan Mapping \(\d+\)$/ }).click();
  await expect(page.getByLabel("Berlaku untuk")).toBeEnabled();
  await expect(ipaRow.getByLabel("Posisi IPA", { exact: true })).toHaveValue("0");
  await page.getByRole("button", { name: "Gunakan acuan Paket C" }).click();
  await expect(topMapel.getByLabel("Posisi Bahasa Indonesia", { exact: true })).toHaveValue("0");
  await page.getByRole("button", { name: "Batalkan perubahan" }).click();
  await ipaRow.getByRole("button", { name: "Hapus dari mapping" }).click();
  await page.getByRole("button", { name: "Simpan Mapping (1)", exact: true }).click();
  await expect(page.getByLabel("Berlaku untuk")).toBeEnabled();
  await expect(ipaRow.getByRole("button", { name: "Gunakan kembali" })).toBeVisible();
  await page.getByRole("button", { name: "Sesuaikan dengan Dapodik" }).click();
  await expect(ipaRow.getByRole("button", { name: "Hapus dari mapping" })).toBeVisible();
  await page.getByRole("button", { name: "Simpan Mapping (1)", exact: true }).click();
  await expect(page.getByLabel("Berlaku untuk")).toBeEnabled();
  const empowermentSubject = data.subjects.find(s => s.name === "Pemberdayaan Masyarakat")!;
  await post({ action: "batch-objectives", records: [{ subjectId: empowermentSubject.id, code: "TP-1", description: "memahami hak dan kewajiban warga masyarakat", criterion: "Menyebutkan minimal tiga hak", experience: "Memahami" }] });
  await page.goto("/?view=cocurricular");
  await page.getByLabel("Rombel pemberdayaan").selectOption(classC.id);
  await expect(page.getByRole("heading", { name: "Pemberdayaan Masyarakat" })).toBeVisible();
  // Rujukan TP tampil pada kartu kegiatan, bukan hanya di menu Input Nilai.
  await expect(page.getByText(/Kegiatan ini belum memiliki Tujuan Pembelajaran/)).toHaveCount(0);
  await expect(page.getByText("TP-1", { exact: true })).toBeVisible();
  await expect(page.getByText("memahami hak dan kewajiban warga masyarakat", { exact: true })).toBeVisible();
  await page.screenshot({ path: "test-results/pemberdayaan.png", fullPage: true });
  await expect(page.getByRole("tab", { name: /Pemantauan 7 KAIH/ })).toHaveCount(0);
  await page.getByLabel("Rombel pemberdayaan").selectOption(classroom.id);
  await expect(page.getByText(/Belum ada mapel pemberdayaan Dapodik/)).toBeVisible();
  await page.goto("/?view=settings");
  await page.getByRole("checkbox", { name: /Aktifkan Program Kokurikuler/ }).check();
  await page.getByRole("button", { name: "Simpan Profil PKBM" }).click();
  await expect.poll(async () => (await (await page.request.get("/api/app")).json()).institution.enableCocurricularPrograms).toBe(true);
  await page.goto("/?view=cocurricular");
  await expect(page.getByRole("tab", { name: /Program Kokurikuler/ })).toBeVisible();
  await page.getByRole("tab", { name: /Pemantauan 7 KAIH/ }).click();
  await expect(page.getByLabel("Pilih rombel 7 KAIH")).toBeVisible();
  for (let i = 0; i < 36; i++) {
    await post({ action: "save", kind: "students", record: {
      name: `Peserta Uji Cetak ${i + 1}`, nis: `C-${i + 1}`, nisn: "", gender: "P",
      classroomId: classroom.id, birthPlace: "", birthDate: "", guardian: ""
    } });
  }
  const receiptQuery = `type=receipt&classroom=${classroom.id}`;
  await page.goto(`/cetak?${receiptQuery}`);
  const papers = page.locator(".pdf-paper");
  await expect(papers).toHaveCount(2);
  await expect(papers.last().locator("figcaption")).toHaveText("Halaman 2 dari 2");
  await papers.last().scrollIntoViewIfNeeded();
  await expect(papers.last().locator("canvas")).toHaveAttribute("width", /\d+/);
  const firstPage = (await papers.first().locator("canvas").boundingBox())!;
  const secondPage = (await papers.last().locator("canvas").boundingBox())!;
  expect(secondPage.y).toBeGreaterThan(firstPage.y + firstPage.height);
  expect(secondPage.height).toEqual(firstPage.height);
  const receiptPdf = await page.request.get(`/api/pdf?${receiptQuery}`);
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const receiptTask = getDocument({ data: new Uint8Array(await receiptPdf.body()) });
  const receiptDocument = await receiptTask.promise;
  try {
    expect(receiptDocument.numPages).toBe(2);
    for (const number of [1, 2]) {
      const content = await (await receiptDocument.getPage(number)).getTextContent();
      const text = content.items.map(item => "str" in item ? item.str : "").join(" ");
      expect(text.match(/eRaporPK v/g)).toHaveLength(1);
    }
  } finally {
    await receiptTask.destroy();
  }
  const synced = data.users.find(account => account.email.endsWith("@dapodik.invalid"))!;
  await post({ action:"save",kind:"users",record:{...synced,username:"gtk.uji",password:"KataSandiUji123!"} });
  for (const identifier of ["GTK.UJI",synced.nip,synced.email]) {
    const login = await request.post("/api/auth",{ headers:{ Origin:"http://localhost:3101" },data:{action:"login",identifier,password:"KataSandiUji123!"} });
    expect(login.ok(),await login.text()).toBeTruthy();
  }
});
