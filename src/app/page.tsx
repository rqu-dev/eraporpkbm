import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { currentSession, needsSetup } from "@/lib/auth";
import { sanitizeHost } from "@/lib/request";
import { all, institution } from "@/lib/db";
import { boot } from "@/lib/service";
import type { Classroom, Report, Student, Subject } from "@/lib/types";
import { AuthScreen } from "@/components/auth-screen";
import { InitialPasswordDialog } from "@/components/initial-password-dialog";

import { Workspace } from "@/components/app-workspace";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const session = await currentSession({ allowPasswordChange: true });
  const user = session?.user ?? null;
  if (user?.mustChangePassword && !session?.impersonator) return <InitialPasswordDialog />;
  if (!user) {
    const setup = needsSetup();
    const profile = institution();
    const semesters = setup ? [] : [...new Set([
      profile.semester,
      ...all<Classroom>("classrooms").map(c => c.semester),
      ...all<Subject>("subjects").map(s => s.semester),
      ...all<Report>("reports").map(r => r.semester)
    ].map(s => s.trim()).filter(Boolean))].sort((a, b) => b.localeCompare(a, "id"));
    return <AuthScreen setup={setup} semesters={semesters} semester={profile.semester} institutionName={profile.name} institutionLogo={profile.logo} />;
  }

  if (user.role === "siswa") redirect("/siswa");
  const view = (await searchParams).view || "dashboard";
  if ((view === "grades" || view === "assessments") && !["admin", "operator", "tutor", "wali", "kepala"].includes(user.role)) redirect("/?view=reports");
  if (view === "select-pkbm") {
    redirect("/");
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
