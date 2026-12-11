import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createPdfZipJob, listJobs, readJobZip, retryPdfZipJob } from "@/lib/jobs";
import { isSameOrigin } from "@/lib/request";
import { errorMessage } from "@/lib/validation";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser();
    const id = req.nextUrl.searchParams.get("id");
    const download = req.nextUrl.searchParams.get("download") === "1";
    if (id && download) {
      const { fileName, bytes } = readJobZip(user, id);
      return new NextResponse(new Uint8Array(bytes), {
        headers: {
          "Content-Type": "application/zip",
          "Content-Disposition": `attachment; filename="${fileName}"`,
          "Cache-Control": "no-store"
        }
      });
    }
    return NextResponse.json({ jobs: listJobs(user) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: errorMessage(e) }, { status: 400 });
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!isSameOrigin(req)) return NextResponse.json({ error: "Origin tidak diizinkan." }, { status: 403 });
    const user = await requireUser();
    const body = z.object({
      action: z.enum(["create", "retry"]),
      classroomId: z.string().max(150).optional(),
      docType: z.enum(["report", "complete", "cover"]).optional(),
      jobId: z.string().max(150).optional()
    }).parse(await req.json());
    const job = body.action === "retry"
      ? await retryPdfZipJob(user, z.string().min(1).parse(body.jobId))
      : await createPdfZipJob(user, { classroomId: body.classroomId, docType: body.docType });
    return NextResponse.json({ job, jobs: listJobs(user) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: errorMessage(e) }, { status: 400 });
  }
}
