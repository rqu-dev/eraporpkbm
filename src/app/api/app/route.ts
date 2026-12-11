import { NextRequest, NextResponse } from "next/server";
import { currentImpersonator, requireUser } from "@/lib/auth";
import { boot, mutate } from "@/lib/service";
import { dapodikAction } from "@/lib/dapodik";
import { errorMessage } from "@/lib/validation";
import { isSameOrigin, sanitizeHost } from "@/lib/request";

export const runtime = "nodejs";

function requestHost(req: NextRequest) {
  return sanitizeHost(req.headers.get("x-forwarded-host") || "") || sanitizeHost(req.headers.get("host") || "") || "localhost:5000";
}

export async function GET(req: NextRequest) {
  try {
    return NextResponse.json({ ...boot(await requireUser()), serverHost: requestHost(req), impersonator: await currentImpersonator() }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: errorMessage(e) }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!isSameOrigin(req)) return NextResponse.json({ error: "Origin tidak diizinkan." }, { status: 403 });
    const user = await requireUser();
    if (Number(req.headers.get("content-length")) > 5_000_000) throw new Error("Ukuran permintaan terlalu besar.");
    const body = await req.json();
    let result: unknown = null;
    if (body.action === "dapodik") result = await dapodikAction(user, body.operation, body);
    else result = mutate(user, body.action, body);
    return NextResponse.json({ ok: true, result, data: { ...boot(user), serverHost: requestHost(req), impersonator: await currentImpersonator() } }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: errorMessage(e) }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
}
