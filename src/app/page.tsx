import { headers } from "next/headers";
import { currentSession, needsSetup } from "@/lib/auth";
import { sanitizeHost } from "@/lib/request";
import { all, institution } from "@/lib/db";
import { boot } from "@/lib/service";
import type { Classroom, Report, Subject } from "@/lib/types";
import { AuthScreen } from "@/components/auth-screen";
import { Workspace } from "@/components/app-workspace";
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const session = await currentSession();
  const user = session?.user ?? null;
  if (!user) {
    const setup = needsSetup();
    const profile = institution();
    const fromData = setup
      ? []
      : [
          ...all<Classroom>("classrooms").map(c => c.semester),
          ...all<Subject>("subjects").map(s => s.semester),
          ...all<Report>("reports").map(r => r.semester)
        ].map(s => s.trim()).filter(Boolean);
    const semesters = fromData.length
      ? [...new Set(fromData)].sort((a, b) => b.localeCompare(a, "id"))
      : [profile.semester];
    const defaultSemester = semesters.includes(profile.semester) ? profile.semester : semesters[0];
    return (
      <AuthScreen
        setup={setup}
        pkbm={setup ? undefined : { name: profile.name, npsn: profile.npsn, logo: profile.logo, semester: defaultSemester, semesters }}
      />
    );
  }
  const h = await headers();
  const serverHost = sanitizeHost(h.get("x-forwarded-host") || "") || sanitizeHost(h.get("host") || "") || "localhost:5000";
  return <Workspace key={`${user.id}:${user.role}`} initial={{ ...boot(user), serverHost, impersonator: session?.impersonator ?? null }} initialView={(await searchParams).view || "dashboard"} />;
}
