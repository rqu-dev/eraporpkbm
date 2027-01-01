import { NextRequest, NextResponse } from "next/server";
import { chromium } from "playwright";
import { requireUser } from "@/lib/auth";
import { all, audit, get, institution } from "@/lib/db";
import { canTeach } from "@/lib/domain";
import { attendanceSheetHtml, lessonPlanHtml, wrapDocumentHtml } from "@/lib/lesson-print";
import type { Account, Assignment, AttendanceSession, Classroom, LearningMedia, LessonPlan, Objective, Student, Subject } from "@/lib/types";
import { errorMessage } from "@/lib/validation";

export const runtime = "nodejs";
export const maxDuration = 120;

const pdfRenderState = globalThis as unknown as { eraporPdfRendering?: boolean };

function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 72) || "dokumen";
}

export async function GET(req: NextRequest) {
  let ownsLock = false;
  try {
    const user = await requireUser();
    if (user.role === "siswa") {
      return NextResponse.json({ error: "Dokumen pembelajaran hanya dapat diakses oleh staf PKBM." }, { status: 403 });
    }
    const type = req.nextUrl.searchParams.get("type") || "lesson-plan";
    const format = (req.nextUrl.searchParams.get("format") || "pdf").toLowerCase();
    const inst = institution();
    const assignments = all<Assignment>("assignments");

    let bodyHtml = "";
    let docTitle = "Dokumen Pembelajaran";
    let fileBase = "dokumen-pembelajaran";
    let landscape = false;

    if (type === "lesson-plan") {
      const id = req.nextUrl.searchParams.get("id") || "";
      const plan = get<LessonPlan>("lessonPlans", id);
      if (!plan) return NextResponse.json({ error: "Rencana pembelajaran tidak ditemukan." }, { status: 404 });
      const classroom = get<Classroom>("classrooms", plan.classroomId);
      const subject = get<Subject>("subjects", plan.subjectId);
      if (!classroom || !subject) return NextResponse.json({ error: "Rombel atau mapel tidak ditemukan." }, { status: 404 });
      if (["tutor", "wali"].includes(user.role) && !canTeach(user, subject, classroom, assignments)) {
        return NextResponse.json({ error: "Anda hanya dapat mengunduh rencana pembelajaran pada mata pelajaran yang Anda ampu." }, { status: 403 });
      }
      const teacher = get<Account>("users", plan.teacherId);
      const objectiveSet = new Set(plan.objectiveIds);
      const objectives = all<Objective>("objectives").filter(o => objectiveSet.has(o.id));
      const linkedMedia = all<LearningMedia>("learningMedia").filter(m =>
        m.classroomId === plan.classroomId && m.subjectId === plan.subjectId && m.lessonPlanId === plan.id
      );
      bodyHtml = lessonPlanHtml(plan, { institution: inst, classroom, subject, teacher, objectives, linkedMedia });
      docTitle = `Rencana Pembelajaran - ${plan.title}`;
      fileBase = `rpp-${slugify(subject.reportName || subject.name)}-${slugify(classroom.name)}-${slugify(plan.title)}`;
    } else if (type === "attendance") {
      const classroomId = req.nextUrl.searchParams.get("classroom") || "";
      const subjectId = req.nextUrl.searchParams.get("subject") || "";
      const classroom = get<Classroom>("classrooms", classroomId);
      if (!classroom) return NextResponse.json({ error: "Rombel tidak ditemukan." }, { status: 404 });
      const subject = subjectId ? get<Subject>("subjects", subjectId) : undefined;
      if (subjectId && !subject) return NextResponse.json({ error: "Mata pelajaran tidak ditemukan." }, { status: 404 });
      if (["tutor", "wali"].includes(user.role)) {
        const allowed = classroom.waliId === user.id || (subject ? canTeach(user, subject, classroom, assignments) : classroom.tutorId === user.id);
        if (!allowed) return NextResponse.json({ error: "Tidak memiliki izin mengakses absensi rombel ini." }, { status: 403 });
      }
      const students = all<Student>("students")
        .filter(s => s.classroomId === classroom.id)
        .sort((a, b) => a.name.localeCompare(b.name, "id", { sensitivity: "base" }));
      const sessions = all<AttendanceSession>("attendanceSessions").filter(s =>
        s.classroomId === classroom.id && s.semester === classroom.semester && (!subjectId || s.subjectId === subjectId)
      );
      const teacher = get<Account>("users", subject?.teacherId || classroom.waliId || user.id);
      bodyHtml = attendanceSheetHtml({ institution: inst, classroom, subject, teacher, semester: classroom.semester, students, sessions });
      docTitle = `Daftar Hadir - ${classroom.name}`;
      fileBase = `absensi-${slugify(classroom.name)}${subject ? `-${slugify(subject.reportName || subject.name)}` : ""}`;
      landscape = sessions.length > 6;
    } else {
      return NextResponse.json({ error: "Jenis dokumen tidak dikenali." }, { status: 400 });
    }

    if (format === "doc" || format === "word") {
      const docHtml = "\uFEFF" + wrapDocumentHtml(bodyHtml, docTitle, { landscape, forWord: true });
      audit(user.name, "Unduh Word (.doc)", docTitle);
      return new NextResponse(docHtml, {
        headers: {
          "Content-Type": "application/msword; charset=utf-8",
          "Content-Disposition": `attachment; filename="${fileBase}.doc"`,
          "Cache-Control": "no-store"
        }
      });
    }

    if (format === "html") {
      const html = wrapDocumentHtml(bodyHtml, docTitle, { landscape });
      return new NextResponse(html, {
        headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }
      });
    }

    if (pdfRenderState.eraporPdfRendering) {
      return NextResponse.json({ error: "Server sedang mencetak dokumen lain. Coba kembali sesaat lagi." }, { status: 429 });
    }
    pdfRenderState.eraporPdfRendering = true;
    ownsLock = true;
    const browser = await chromium.launch({ headless: true });
    try {
      const page = await browser.newPage();
      await page.route("**/*", route => route.abort());
      await page.setContent(wrapDocumentHtml(bodyHtml, docTitle, { landscape }), { waitUntil: "load", timeout: 30000 });
      const pdf = await page.pdf({
        format: "A4",
        landscape,
        margin: { top: "14mm", right: "14mm", bottom: "14mm", left: "14mm" },
        printBackground: true,
        preferCSSPageSize: true
      });
      audit(user.name, "Unduh PDF Pembelajaran", docTitle);
      return new NextResponse(new Uint8Array(pdf), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${fileBase}.pdf"`,
          "Cache-Control": "no-store"
        }
      });
    } finally {
      await browser.close().catch(() => {});
    }
  } catch (e) {
    const message = errorMessage(e);
    return NextResponse.json({ error: message.includes("Executable doesn't exist") ? "Chromium belum terpasang pada server." : message }, { status: 400 });
  } finally {
    if (ownsLock) pdfRenderState.eraporPdfRendering = false;
  }
}
