import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { sendReport } from "@/lib/dapodik";
import { isSameOrigin } from "@/lib/request";
import { errorMessage } from "@/lib/validation";

export async function POST(request: NextRequest) {
  try {
    if (!isSameOrigin(request)) return NextResponse.json({ error: "Origin tidak diizinkan." }, { status: 403 });
    const user = await requireUser();
    const input = z.object({
      reportId: z.uuid(),
      confirmation: z.string().regex(/^[a-f0-9]{64}$/).optional(),
      program: z.enum(["A", "B", "C"]).optional()
    }).parse(await request.json());
    return NextResponse.json(await sendReport(user, input.reportId, input.confirmation, input.program));
  } catch (e) { return NextResponse.json({ error: errorMessage(e) }, { status: 400 }); }
}
