import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { studentAccounts, upsertStudentAccount } from "@/lib/service";
import { z } from "zod";
import { errorMessage } from "@/lib/validation";
import { isSameOrigin } from "@/lib/request";

export const runtime = "nodejs";

export async function GET() {
  try {
    const user = await requireUser();
    return NextResponse.json({ items: studentAccounts(user) });
  } catch (e) {
    return NextResponse.json({ error: errorMessage(e) }, { status: 400 });
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!isSameOrigin(req)) return NextResponse.json({ error: "Origin tidak diizinkan." }, { status: 403 });
    const user = await requireUser();
    const body = await req.json();
    const input = z.object({
      studentId: z.string().min(1),
      username: z.string().trim().max(100).optional(),
      resetPassword: z.boolean().optional(),
      active: z.boolean().optional(),
    }).parse(body);
    const saved = upsertStudentAccount(user, input);
    return NextResponse.json({ ok: true, account: { id: saved.id, username: saved.username, active: saved.active } });
  } catch (e) {
    return NextResponse.json({ error: errorMessage(e) }, { status: 400 });
  }
}
