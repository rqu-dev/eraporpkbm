import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { all, setting } from "@/lib/db";
import { localReferences, type MapelReferensi } from "@/lib/referensi";
import type { Classroom, DapodikLesson } from "@/lib/types";

export async function GET(req: NextRequest) {
  try { await requireUser(); } catch { return NextResponse.json({ error: "Silakan masuk." }, { status: 401 }); }
  const params = req.nextUrl.searchParams;
  const query = (params.get("q") || "").trim().slice(0, 120).toLowerCase();
  const source = params.get("source");
  const offset = Number(params.get("offset") || 0);
  if (!Number.isSafeInteger(offset) || offset < 0 || !["local", "dapodik", "lessons"].includes(source || "")) return NextResponse.json({ error: "Filter referensi tidak valid." }, { status: 400 });
  let rows: MapelReferensi[];
  if (source === "local") {
    rows = localReferences;
  } else if (source === "lessons") {
    const classMap = new Map(all<Classroom>("classrooms").map(c => [c.id, c]));
    const unique = new Map<string, MapelReferensi>();
    for (const l of setting<DapodikLesson[]>("dapodikLessons", [])) {
      const c = classMap.get(`dapodik:${l.classroomId}`) || classMap.get(l.classroomId);
      const program = c?.program || "—";
      const key = `${program}:${l.subjectCode}`;
      if (!unique.has(key)) unique.set(key, { code: l.subjectCode, name: l.subjectName || `Mapel ${l.subjectCode}`, program });
    }
    rows = [...unique.values()].sort((a, b) => a.program.localeCompare(b.program) || a.name.localeCompare(b.name));
  } else {
    rows = setting<MapelReferensi[]>("dictionary", []);
  }
  const matches = rows.filter(row => `${row.code} ${row.name} ${row.program}`.toLowerCase().includes(query));
  return NextResponse.json({ total: matches.length, rows: matches.slice(offset, offset + 30) }, { headers: { "Cache-Control": "no-store" } });
}
