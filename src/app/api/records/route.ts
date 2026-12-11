import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { all, db, institution } from "@/lib/db";
import { adminRoles, visibleClasses } from "@/lib/service";
import type { Audit, Student } from "@/lib/types";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser();
    const params = req.nextUrl.searchParams;
    const kind = params.get("kind");
    const q = (params.get("q") || "").trim().slice(0, 120).toLowerCase();
    const offset = Number(params.get("offset") || 0);
    const limit = Math.min(100, Math.max(1, Number(params.get("limit") || 50)));
    if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit)) {
      return NextResponse.json({ error: "Parameter halaman tidak valid." }, { status: 400 });
    }
    if (kind === "audit") {
      if (!adminRoles.includes(user.role) && user.role !== "kepala") {
        return NextResponse.json({ error: "Anda tidak memiliki izin." }, { status: 403 });
      }
      if (q) {
        const escaped = q.replace(/[\\%_]/g, m => `\\${m}`);
        const pattern = `%${escaped}%`;
        const total = (db().prepare("SELECT count(*) AS n FROM audit WHERE lower(actor) LIKE ? ESCAPE '\\' OR lower(action) LIKE ? ESCAPE '\\' OR lower(detail) LIKE ? ESCAPE '\\'")
          .get(pattern, pattern, pattern) as { n: number }).n;
        const rows = db().prepare("SELECT * FROM audit WHERE lower(actor) LIKE ? ESCAPE '\\' OR lower(action) LIKE ? ESCAPE '\\' OR lower(detail) LIKE ? ESCAPE '\\' ORDER BY at DESC LIMIT ? OFFSET ?")
          .all(pattern, pattern, pattern, limit, offset) as unknown as Audit[];
        return NextResponse.json({ total, rows }, { headers: { "Cache-Control": "no-store" } });
      }
      const total = (db().prepare("SELECT count(*) AS n FROM audit").get() as { n: number }).n;
      const rows = db().prepare("SELECT * FROM audit ORDER BY at DESC LIMIT ? OFFSET ?").all(limit, offset) as unknown as Audit[];
      return NextResponse.json({ total, rows }, { headers: { "Cache-Control": "no-store" } });
    }
    if (kind === "students") {
      const program = (params.get("program") || "").trim();
      const classroom = (params.get("classroom") || "").trim();
      const semester = institution().semester;
      const classes = visibleClasses(user).filter(c => c.semester === semester);
      const classMap = new Map(classes.map(c => [c.id, c]));
      const matches = all<Student>("students").filter(s => {
        const c = classMap.get(s.classroomId);
        if (!c) return false;
        if (program && c.program !== program) return false;
        if (classroom && s.classroomId !== classroom) return false;
        return !q || `${s.name} ${s.nisn} ${s.nis}`.toLowerCase().includes(q);
      });
      return NextResponse.json({ total: matches.length, rows: matches.slice(offset, offset + limit) }, { headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json({ error: "Jenis kueri tidak didukung." }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Silakan masuk kembali." }, { status: 401 });
  }
}
