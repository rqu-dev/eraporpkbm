import { NextRequest, NextResponse } from "next/server";
import writeExcelFile from "write-excel-file/node";
import { requireUser } from "@/lib/auth";
import { utils, write } from "@e965/xlsx";
import { initialPassword } from "@/lib/access";
import { audit } from "@/lib/db";
import { boot } from "@/lib/service";
import { canTeach } from "@/lib/domain";
import { accessibleReports } from "@/lib/report-access";
import { errorMessage } from "@/lib/validation";
export const runtime = "nodejs";
export async function GET(req: NextRequest) {
  try {
    const user = await requireUser();
    const data = boot(user);
    const type = req.nextUrl.searchParams.get("type") || "leger";
    if (type === "akun") {
      if (user.role !== "admin") return NextResponse.json({ error: "Ekspor akun khusus administrator." }, { status: 403 });
      const accounts = data.users.filter(u => u.active && u.hasPassword).sort((a, b) => a.name.localeCompare(b.name, "id"));
      const sheet = utils.aoa_to_sheet([
        ["Nama", "Username", "Kata sandi awal"],
        ...accounts.map(u => [u.name, u.username || u.nip || u.email, u.mustChangePassword ? initialPassword : ""])
      ]);
      sheet["!cols"] = [{ wch: 34 }, { wch: 34 }, { wch: 22 }];
      const workbook = utils.book_new();
      utils.book_append_sheet(workbook, sheet, "Akun");
      const bytes: Buffer = write(workbook, { type: "buffer", bookType: "xls" });
      audit(user.name, "Ekspor akun XLS", `${accounts.length} akun aktif`);
      return new NextResponse(new Uint8Array(bytes), { headers: {
        "Content-Type": "application/vnd.ms-excel",
        "Content-Disposition": 'attachment; filename="akun-pengguna.xls"',
        "Cache-Control": "private, no-store"
      } });
    }
    const classroom = req.nextUrl.searchParams.get("classroom");
    const subjectId = req.nextUrl.searchParams.get("subject");
    const students = data.students.filter(s => data.classrooms.some(c => c.id === s.classroomId && c.semester === data.institution.semester) && (!classroom || s.classroomId === classroom));
    let headers: string[]; const rows: (string | number | null)[][] = [];
    if (type === "template") {
      if (!["wali", "tutor"].includes(user.role)) throw new Error("Template nilai hanya untuk tutor atau wali pengampu.");
      headers = ["ID_WARGA_BELAJAR", "NAMA", "ID_MAPEL", "MATA_PELAJARAN", "SEMESTER", "NILAI", "DESKRIPSI", "VERSI"];
      for (const student of students) {
        const c = data.classrooms.find(c => c.id === student.classroomId)!;
        for (const subject of data.subjects.filter(s => s.program === c.program && s.semester === data.institution.semester && (!subjectId || s.id === subjectId) && canTeach(user, s, c, data.assignments))) {
          const grade = data.grades.find(g => g.studentId === student.id && g.subjectId === subject.id && g.semester === data.institution.semester);
          rows.push([student.id, student.name, subject.id, subject.name, data.institution.semester, grade?.score ?? null, grade?.description || "", grade?.version || 0]);
        }
      }
    } else if (type === "attendance") {
      const waliClassIds = new Set(data.classrooms.filter(c => c.waliId === user.id).map(c => c.id));
      const homeroomOnly = user.role === "tutor" || user.role === "wali";
      if (homeroomOnly && !waliClassIds.size) throw new Error("Akses rekap hanya untuk wali kelas dan pengelola.");
      headers = ["NISN", "NAMA", "ROMBEL", "SEMESTER", "SAKIT", "IZIN", "TANPA_KETERANGAN", "EKSTRAKURIKULER", "PRESTASI", "CATATAN", "KEPUTUSAN"];
      for (const s of students.filter(st => !homeroomOnly || waliClassIds.has(st.classroomId))) {
        const h = data.homeroom.find(h => h.studentId === s.id && h.semester === data.institution.semester);
        rows.push([s.nisn, s.name, data.classrooms.find(c => c.id === s.classroomId)!.name, data.institution.semester, h?.sick ?? null, h?.permitted ?? null, h?.absent ?? null, h?.extracurricular || "", h?.achievement || "", h?.note || "", h?.decision || ""]);
      }
    } else if (type === "leger") {
      const reports = accessibleReports(user, null, classroom).sort((a, b) => a.snapshot.classroom.name.localeCompare(b.snapshot.classroom.name, "id") || a.snapshot.student.name.localeCompare(b.snapshot.student.name, "id"));
      const subjectMap = new Map<string, { id: string; label: string; order: number }>();
      for (const r of reports) {
        for (const g of r.snapshot.grades) {
          if (!subjectMap.has(g.subject.id)) {
            subjectMap.set(g.subject.id, { id: g.subject.id, label: (g.subject.reportName || "").trim() || g.subject.name, order: g.subject.order ?? 999 });
          }
        }
      }
      const subjects = [...subjectMap.values()].sort((a, b) => a.order - b.order || a.label.localeCompare(b.label, "id"));
      headers = ["NISN", "NAMA", "ROMBEL", "PAKET", "SEMESTER", ...subjects.map(s => s.label), "JUMLAH", "RATA_RATA", "SAKIT", "IZIN", "ALPHA", "KEPUTUSAN", "REVISI"];
      for (const r of reports) {
        const scoresBySubj = new Map(r.snapshot.grades.map(g => [g.subject.id, g.score]));
        const vals = subjects.map(s => scoresBySubj.get(s.id) ?? null);
        const nums = vals.filter((v): v is number => v !== null);
        const sum = nums.length ? Math.round(nums.reduce((a, b) => a + b, 0) * 100) / 100 : null;
        const avg = nums.length ? Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 100) / 100 : null;
        rows.push([
          r.snapshot.student.nisn,
          r.snapshot.student.name,
          r.snapshot.classroom.name,
          r.snapshot.classroom.program,
          r.semester,
          ...vals,
          sum,
          avg,
          r.snapshot.homeroom.sick,
          r.snapshot.homeroom.permitted,
          r.snapshot.homeroom.absent,
          r.snapshot.homeroom.decision || "",
          r.revision
        ]);
      }
    } else if (type === "leger-detail") {
      headers = ["NISN", "NAMA", "ROMBEL", "PAKET", "SEMESTER", "MAPEL", "KELOMPOK", "SKK", "NILAI_FINAL", "DESKRIPSI", "REVISI"];
      for (const r of accessibleReports(user, null, classroom)) for (const g of r.snapshot.grades) rows.push([r.snapshot.student.nisn, r.snapshot.student.name, r.snapshot.classroom.name, r.snapshot.classroom.program, r.semester, (g.subject.reportName || "").trim() || g.subject.name, g.subject.group, g.subject.skk, g.score, g.description, r.revision]);
    } else if (type === "nis-template") {
      if (!["admin", "operator"].includes(user.role)) throw new Error("Template NIS hanya untuk administrator dan operator.");
      headers = ["NISN", "NAMA", "ROMBEL", "NIS_SAAT_INI", "NIS_BARU"];
      for (const s of students) rows.push([s.nisn || "", s.name, data.classrooms.find(c => c.id === s.classroomId)?.name || "", s.nis || "", ""]);
    } else if (type === "gtk") {
      if (user.role !== "admin") throw new Error("Akses template GTK hanya untuk administrator.");
      headers = ["NAMA", "EMAIL", "PERAN", "NIP", "PAKET", "KODE_MAPEL", "ROMBEL", "VERSI"];
      const gtkSemester = data.institution.semester;
      for (const u of data.users) {
        const pairs = data.assignments.filter(a => a.userId === u.id)
          .map(a => ({ subject: data.subjects.find(s => s.id === a.subjectId), classroom: data.classrooms.find(c => c.id === a.classroomId) }))
          .filter(p => p.subject && p.classroom && p.subject.semester === gtkSemester && p.classroom.semester === gtkSemester);
        if (!pairs.length) { rows.push([u.name, u.email, u.role, u.nip || "", "", "", "", u.version]); continue; }
        for (const p of pairs) rows.push([u.name, u.email, u.role, u.nip || "", p.subject!.program, p.subject!.code, p.classroom!.name, u.version]);
      }
    } else throw new Error("Jenis ekspor tidak didukung.");
    const safeCell = (cell: string | number | null): string | number | null => {
      if (typeof cell !== "string") return cell;
      return /^[=+\-@\t\r]/.test(cell) ? `'${cell}` : cell;
    };
    const sanitizedRows = rows.map(r => r.map(safeCell));
    const headerRow = headers.map(value => ({ value, fontWeight: "bold" as const, backgroundColor: "#3267E3", textColor: "#FFFFFF", height: 25 }));
    const semester = data.institution.semester || "";
    const year = semester.match(/(\d{4})/)?.[1] || new Date().getFullYear().toString();
    const semCode = `${year}${/genap|2/i.test(semester) ? "2" : "1"}`;
    const cls = classroom ? data.classrooms.find(c => c.id === classroom) : undefined;
    const subj = subjectId ? data.subjects.find(s => s.id === subjectId) : undefined;
    const labelMap: Record<string,string> = { template: "template-nilai", "nis-template": "template-nis", gtk: "template-gtk", attendance: "rekap-kehadiran", leger: "leger", "leger-detail": "leger-detail" };
    const parts = [labelMap[type] || type, cls ? `paket-${cls.program}` : "pkbm", cls?.name, subj?.name, semCode];
    const fileName = parts.filter(Boolean).join("-").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") + ".xlsx";
    const buffer = await writeExcelFile([headerRow, ...sanitizedRows], { sheet: type === "template" ? "Nilai" : type === "attendance" ? "Kehadiran" : type === "gtk" ? "GTK" : "Leger", stickyRowsCount: 1, columns: headers.map(h => ({ width: ["DESKRIPSI", "CATATAN"].includes(h) ? 65 : h.includes("ID_") ? 42 : 24 })), orientation: "landscape" }).toBuffer();
    return new NextResponse(new Uint8Array(buffer), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${fileName}"`, "Cache-Control": "no-store" } });
  } catch (e) { return NextResponse.json({ error: errorMessage(e) }, { status: 400 }); }
}
