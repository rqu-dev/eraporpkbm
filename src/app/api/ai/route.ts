import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { isSameOrigin } from "@/lib/request";
import { errorMessage } from "@/lib/validation";
import { analyzeInstitutionDecisionWithAi, analyzeLearningWithAi, analyzePromotionWithAi, generateLessonPlanWithAi, generateMediaSuggestionsWithAi, generateObjectivesWithAi, generateTutorReminderWithAi, getAiConfig, getRoleAiPolicy, saveAiConfig } from "@/lib/ai";

export const runtime = "nodejs";

export async function GET() {
  try {
    const user = await requireUser();
    return NextResponse.json(
      {
        policy: getRoleAiPolicy(user.role),
        ...(user.role === "admin" ? { config: getAiConfig() } : {})
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (e) {
    return NextResponse.json({ error: errorMessage(e) }, { status: 401 });
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!isSameOrigin(req)) return NextResponse.json({ error: "Origin tidak diizinkan." }, { status: 403 });
    const user = await requireUser();
    if (Number(req.headers.get("content-length")) > 500_000) throw new Error("Ukuran permintaan terlalu besar.");
    const body = await req.json() as Record<string, unknown>;
    const action = String(body.action || "");

    if (action === "save-config") {
      const config = saveAiConfig(user, body.config);
      return NextResponse.json({ ok: true, config, policy: config.rolePolicies[user.role] });
    }
    if (action === "generate-tp") {
      const result = await generateObjectivesWithAi(user, body);
      return NextResponse.json({ ok: true, ...result });
    }
    if (action === "generate-lesson-plan") {
      const result = await generateLessonPlanWithAi(user, body);
      return NextResponse.json({ ok: true, ...result });
    }
    if (action === "generate-media") {
      const result = await generateMediaSuggestionsWithAi(user, body);
      return NextResponse.json({ ok: true, ...result });
    }
    if (action === "analyze-learning") {
      const report = await analyzeLearningWithAi(user, body);
      return NextResponse.json({ ok: true, report });
    }
    if (action === "analyze-promotion") {
      const report = await analyzePromotionWithAi(user, body);
      return NextResponse.json({ ok: true, report });
    }
    if (action === "tutor-reminder") {
      const result = await generateTutorReminderWithAi(user, body);
      return NextResponse.json({ ok: true, ...result });
    }
    if (action === "executive-brief") {
      const report = await analyzeInstitutionDecisionWithAi(user, body);
      return NextResponse.json({ ok: true, report });
    }
    return NextResponse.json({ error: "Tindakan AI tidak dikenal." }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ error: errorMessage(e) }, { status: 400 });
  }
}
