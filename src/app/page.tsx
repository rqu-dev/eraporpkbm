import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { currentSession, needsSetup } from "@/lib/auth";
import { sanitizeHost } from "@/lib/request";
import { all, institution } from "@/lib/db";
import { boot } from "@/lib/service";
import type { Classroom, Report, Student, Subject } from "@/lib/types";
import { AuthScreen } from "@/components/auth-screen";
import { PkbmSelectScreen } from "@/components/pkbm-select-screen";
import { Workspace } from "@/components/app-workspace";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const session = await currentSession();
  const user = session?.user ?? null;
  if (!user) {
    const setup = needsSetup();
    const profile = institution();
    const semesters = setup ? [] : [...new Set([
      profile.semester,
      ...all<Classroom>("classrooms").map(c => c.semester),
      ...all<Subject>("subjects").map(s => s.semester),
      ...all<Report>("reports").map(r => r.semester)
    ].map(s => s.trim()).filter(Boolean))].sort((a, b) => b.localeCompare(a, "id"));
    return <AuthScreen setup={setup} semesters={semesters} semester={profile.semester} />;
  }

  if (user.role === "siswa") redirect("/siswa");
  const view = (await searchParams).view || "dashboard";
  if ((view === "grades" || view === "assessments") && !["tutor", "wali"].includes(user.role)) redirect("/?view=reports");
  if (view === "select-pkbm") {
    const profile = institution();
    const classrooms = all<Classroom>("classrooms");
    const activeClasses = classrooms.filter(c => c.semester === profile.semester);
    const activeClassIds = new Set(activeClasses.map(c => c.id));
    const activeStudents = all<Student>("students").filter(s => activeClassIds.has(s.classroomId));
    const fromData = [
      profile.semester,
      ...classrooms.map(c => c.semester),
      ...all<Subject>("subjects").map(s => s.semester),
      ...all<Report>("reports").map(r => r.semester)
    ]
      .map(s => s.trim())
      .filter(Boolean);
    const semesters = [...new Set(fromData)].sort((a, b) => b.localeCompare(a, "id"));
    return (
      <PkbmSelectScreen
        user={user}
        institution={profile}
        semesters={semesters.length ? semesters : [profile.semester]}
        summary={{
          classCount: activeClasses.length,
          studentCount: activeStudents.length,
          paketA: activeClasses.filter(c => c.program === "A").length,
          paketB: activeClasses.filter(c => c.program === "B").length,
          paketC: activeClasses.filter(c => c.program === "C").length
        }}
      />
    );
  }

  const h = await headers();
  const serverHost = sanitizeHost(h.get("x-forwarded-host") || "") || sanitizeHost(h.get("host") || "") || "localhost:5000";
  return (
    <Workspace
      key={`${user.id}:${user.role}`}
      initial={{ ...boot(user), serverHost, impersonator: session?.impersonator ?? null }}
      initialView={view}
    />
  );
}
