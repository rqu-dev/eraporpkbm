import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { APP_VERSION } from "@/lib/version";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const probe = db().prepare("SELECT 1 AS ok").get() as { ok?: number } | undefined;
    if (probe?.ok !== 1) throw new Error("Database probe failed");
    return NextResponse.json(
      { ok: true, app: "eRaporPK", version: APP_VERSION, db: "ok" },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { ok: false, app: "eRaporPK", version: APP_VERSION, db: "error" },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
