import { NextRequest, NextResponse } from "next/server";
import { readSheet } from "read-excel-file/node";
import { requireUser } from "@/lib/auth";
import { assertRole, boot } from "@/lib/service";
import { canTeach } from "@/lib/domain";
import { gtkRecordSchema, schemas, errorMessage } from "@/lib/validation";
import { isSameOrigin } from "@/lib/request";
import type { Boot } from "@/lib/types";
export const runtime = "nodejs";
type GtkRow = { name: string; email: string; role: string; nip: string; version: number; assignments: { subjectId: string; classroomId: string }[] };

async function importGtk(rows: unknown[][], data: Boot) {
  const expected = ["NAMA", "EMAIL", "PERAN", "NIP", "PAKET", "KODE_MAPEL", "ROMBEL", "VERSI"];
  if (expected.some((header, i) => rows[0]?.[i] !== header)) throw new Error("Header tidak sesuai. Unduh template GTK dari menu Pengguna & Akses.");
  if (rows.length < 2 || rows.length > 501) throw new Error("Impor GTK harus berisi 1–500 baris.");
  const semester = data.institution.semester;
  const byEmail = new Map<string, GtkRow>();
  const owners = new Map<string, string>();
  for (const a of data.assignments) owners.set(`${a.subjectId}:${a.classroomId}`, data.users.find(u => u.id === a.userId)?.email || "");
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    try {
      const name = String(row[0] ?? "").trim();
      const email = String(row[1] ?? "").trim().toLowerCase();
      const role = String(row[2] ?? "").trim();
      const nip = String(row[3] ?? "").trim();
      const paket = String(row[4] ?? "").trim().toUpperCase();
      const code = String(row[5] ?? "").trim();
      const rombel = String(row[6] ?? "").trim();
      const version = Number(row[7]);
      if (!name || !email || !role) throw new Error("Nama, email, dan peran wajib diisi.");
      if (!["admin", "operator", "tutor", "wali", "kepala"].includes(role)) throw new Error("Peran tidak dikenal.");
      if (nip.length > 30) throw new Error("NIP maksimal 30 karakter.");
      if (!Number.isInteger(version) || version < 0) throw new Error("VERSI harus bilangan bulat.");
      const assignments: { subjectId: string; classroomId: string }[] = [];
      if (code || rombel) {
        if (!code || !rombel) throw new Error("KODE_MAPEL dan ROMBEL harus diisi bersamaan.");
        if (!["A", "B", "C"].includes(paket)) throw new Error("PAKET wajib diisi (A/B/C) untuk penugasan.");
        const subject = data.subjects.find(s => s.code === code && s.program === paket && s.semester === semester);
        if (!subject) throw new Error(`Mapel ${code} Paket ${paket} tidak ditemukan pada semester aktif.`);
        const matches = data.classrooms.filter(c => c.name === rombel && c.program === paket && c.semester === semester);
        if (!matches.length) throw new Error(`Rombel "${rombel}" Paket ${paket} tidak ditemukan pada semester aktif.`);
        if (matches.length > 1) throw new Error(`Nama rombel "${rombel}" ganda. Gunakan nama rombel yang unik.`);
        assignments.push({ subjectId: subject.id, classroomId: matches[0].id });
      }
      const parsed = gtkRecordSchema.parse({ name, email, role, nip, version, assignments });
      const duplicate = byEmail.get(parsed.email);
      if (duplicate) {
        if (duplicate.name !== parsed.name || duplicate.role !== parsed.role || duplicate.nip !== parsed.nip || duplicate.version !== parsed.version) throw new Error("Data untuk email yang sama tidak konsisten pada berkas.");
        for (const a of parsed.assignments) if (!duplicate.assignments.some(x => x.subjectId === a.subjectId && x.classroomId === a.classroomId)) duplicate.assignments.push(a);
      } else byEmail.set(parsed.email, parsed);
      const account = data.users.find(u => u.email === parsed.email);
      if (account && account.version !== parsed.version) throw new Error("Versi telah berubah. Unduh template terbaru.");
      if (!account && parsed.version !== 0) throw new Error("VERSI untuk akun baru harus 0.");
      for (const a of parsed.assignments) {
        const pair = `${a.subjectId}:${a.classroomId}`;
        const owner = owners.get(pair);
        if (owner && owner !== parsed.email) throw new Error(`Penugasan rombel-mapel sudah dimiliki ${owner}.`);
        owners.set(pair, parsed.email);
      }
    } catch (error) { throw new Error(`Baris ${i + 2}: ${errorMessage(error)}`); }
  }
  return [...byEmail.values()];
}

export async function POST(req: NextRequest) {
  try {
    if (!isSameOrigin(req)) return NextResponse.json({ error: "Origin tidak diizinkan." }, { status: 403 });
    const user = await requireUser(["admin", "tutor", "wali"]);
    const form = await req.formData();
    assertRole(user, form.get("kind") === "gtk" ? ["admin"] : ["tutor", "wali"]);
    const file = form.get("file");
    if (!(file instanceof File) || !file.name.endsWith(".xlsx") || file.size > 2_000_000) throw new Error("Gunakan berkas .xlsx maksimal 2 MB.");
    const rows = await readSheet(Buffer.from(await file.arrayBuffer()));
    const data = boot(user);
    if (form.get("kind") === "gtk") {
      assertRole(user, ["admin"]);
      return NextResponse.json({ records: await importGtk(rows, data) });
    }
    const expected = ["ID_WARGA_BELAJAR", "NAMA", "ID_MAPEL", "MATA_PELAJARAN", "SEMESTER", "NILAI", "DESKRIPSI", "VERSI"];
    if (expected.some((header, i) => rows[0]?.[i] !== header)) throw new Error("Header tidak sesuai. Unduh template dari menu Penilaian.");
    if (rows.length < 2 || rows.length > 2001) throw new Error("Impor harus berisi 1–2.000 baris.");
    const seen = new Set<string>();
    const records = rows.slice(1).map((row, i) => {
      try {
        const parsed = schemas.grades.parse({ studentId: row[0], subjectId: row[2], semester: row[4], score: row[5] === null || row[5] === undefined || row[5] === "" ? null : Number(row[5]), description: String(row[6] || "") });
        if (parsed.semester !== data.institution.semester) throw new Error("Semester bukan semester aktif.");
        const student = data.students.find(s => s.id === parsed.studentId);
        const subject = data.subjects.find(s => s.id === parsed.subjectId);
        if (!student || !subject) throw new Error("Warga belajar atau mapel tidak termasuk akses Anda.");
        const classroom = data.classrooms.find(c => c.id === student.classroomId);
        if (!classroom || classroom.program !== subject.program || classroom.semester !== parsed.semester || subject.semester !== parsed.semester) throw new Error("Relasi rombel, paket, atau semester tidak sesuai.");
        if (!canTeach(user, subject, classroom, data.assignments)) throw new Error("Tidak memiliki penugasan penilaian pada rombel dan mapel ini.");
        const unique = `${parsed.studentId}:${parsed.subjectId}`;
        if (seen.has(unique)) throw new Error("Nilai duplikat pada berkas.");
        seen.add(unique);
        const previous = data.grades.find(g => g.studentId === parsed.studentId && g.subjectId === parsed.subjectId && g.semester === parsed.semester);
        const version = Number(row[7]);
        if (!Number.isInteger(version) || version < 0 || version !== (previous?.version || 0)) throw new Error("Versi telah berubah. Unduh template terbaru.");
        return { ...parsed, ...(previous ? { id: previous.id, version } : {}) };
      } catch (error) { throw new Error(`Baris ${i + 2}: ${errorMessage(error)}`); }
    });
    return NextResponse.json({ records });
  } catch (e) { return NextResponse.json({ error: errorMessage(e) }, { status: 400 }); }
}
