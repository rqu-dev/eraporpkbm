import { NextRequest, NextResponse } from "next/server";
import { rateLimit, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { batchPortalKeys, portalKey, portalStudent } from "@/lib/portal";
import { clientIp, isHttpsRequest, isSameOrigin, publicOrigin } from "@/lib/request";
import { errorMessage } from "@/lib/validation";
import { z } from "zod";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    if (!isSameOrigin(req)) throw new Error("Origin tidak diizinkan.");
    if (req.headers.get("content-type")?.includes("application/json")) {
      const user = await requireUser(["admin"]);
      const raw = (await req.json()) as Record<string, unknown>;
      if (raw.action === "batch-issue") {
        const parsed = z.object({
          action: z.literal("batch-issue"),
          classroomId: z.string().max(150).optional(),
          onlyMissing: z.boolean().optional(),
          audience: z.enum(["students", "parents"]).optional()
        }).parse(raw);
        return NextResponse.json(batchPortalKeys(user, parsed), { headers: { "Cache-Control": "no-store" } });
      }
      const body = z.object({ studentId: z.string().min(1), action: z.enum(["issue", "revoke"]) }).parse(raw);
      return NextResponse.json({ key: portalKey(user, body.studentId, body.action === "revoke") }, { headers: { "Cache-Control": "no-store" } });
    }
    const base = publicOrigin(req);
    const form = await req.formData();
    const response = NextResponse.redirect(new URL("/portal", base), 303);
    if (form.get("action") === "logout") response.cookies.delete("erapor_portal");
    else {
      const rateKey = `portal:${clientIp(req)}`;
      try { rateLimit(rateKey, 10); } catch { return NextResponse.redirect(new URL("/portal?locked=1", base), 303); }
      const key = String(form.get("key") || "").trim();
      if (!key || key.length > 128 || !portalStudent(key)) return NextResponse.redirect(new URL("/portal?invalid=1", base), 303);
      db().prepare("DELETE FROM attempts WHERE key=?").run(rateKey);
      response.cookies.set("erapor_portal", key, { httpOnly: true, path: "/", sameSite: "lax", secure: isHttpsRequest(req), maxAge: 3600 });
    }
    return response;
  } catch (e) { return NextResponse.json({ error: errorMessage(e) }, { status: 400, headers: { "Cache-Control": "no-store" } }); }
}
