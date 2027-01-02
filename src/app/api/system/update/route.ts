import { NextRequest, NextResponse } from "next/server";
import { spawn } from "node:child_process";
import { requireUser } from "@/lib/auth";
import { audit } from "@/lib/db";
import { isSameOrigin } from "@/lib/request";
import { APP_VERSION } from "@/lib/version";
import { errorMessage } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const REPO = "rqu-dev/eraporpkbm";
const updateState = globalThis as unknown as { eraporUpdateRunning?: boolean };

function normalizeVersion(v: string): string {
  return v.trim().replace(/^v/i, "").split("-")[0];
}

function compareSemver(a: string, b: string): number {
  const pa = normalizeVersion(a).split(".").map(n => Number.parseInt(n, 10) || 0);
  const pb = normalizeVersion(b).split(".").map(n => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function runCommandStream(
  command: string,
  args: string[],
  onLine: (line: string) => void
): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: process.cwd(),
      windowsHide: true,
      shell: process.platform === "win32" && command.endsWith(".cmd")
    });
    const emitChunk = (buf: Buffer) => {
      const lines = buf.toString("utf8").split(/\r?\n/);
      for (const l of lines) {
        const trimmed = l.trim();
        if (trimmed) onLine(trimmed);
      }
    };
    child.stdout?.on("data", emitChunk);
    child.stderr?.on("data", emitChunk);
    child.on("error", reject);
    child.on("close", code => resolve(code ?? 1));
  });
}

export async function GET() {
  try {
    await requireUser(["admin", "operator"]);
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": `eraporpk/${APP_VERSION}`
      },
      cache: "no-store",
      signal: AbortSignal.timeout(12000)
    });
    if (!res.ok) {
      throw new Error(`Gagal menghubungi server rilis GitHub (HTTP ${res.status}).`);
    }
    const release = (await res.json()) as {
      tag_name?: string;
      name?: string;
      body?: string;
      published_at?: string;
      html_url?: string;
    };
    const latestVersion = normalizeVersion(release.tag_name || APP_VERSION);
    const hasUpdate = compareSemver(latestVersion, APP_VERSION) > 0;
    return NextResponse.json({
      currentVersion: APP_VERSION,
      latestVersion,
      hasUpdate,
      releaseName: release.name || `v${latestVersion}`,
      releaseNotes: (release.body || "").slice(0, 1200),
      publishedAt: release.published_at || "",
      releaseUrl: release.html_url || `https://github.com/${REPO}/releases/latest`
    });
  } catch (e) {
    return NextResponse.json({ error: errorMessage(e) }, { status: 400 });
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!isSameOrigin(req)) {
      return NextResponse.json({ error: "Origin tidak diizinkan." }, { status: 403 });
    }
    const user = await requireUser(["admin"]);
    if (updateState.eraporUpdateRunning) {
      return NextResponse.json({ error: "Proses pembaruan sedang berjalan. Tunggu hingga selesai." }, { status: 409 });
    }

    updateState.eraporUpdateRunning = true;
    const encoder = new TextEncoder();
    const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";

    const stream = new ReadableStream({
      async start(controller) {
        const send = (payload: { stage: string; percent: number; log?: string; done?: boolean; error?: string }) => {
          controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
        };
        try {
          send({ stage: "Memeriksa pembaruan dari GitHub…", percent: 15, log: "Menjalankan git fetch origin…" });
          const fetchCode = await runCommandStream("git", ["fetch", "origin"], log =>
            send({ stage: "Memeriksa pembaruan dari GitHub…", percent: 20, log })
          );
          if (fetchCode !== 0) {
            throw new Error("Gagal mengambil informasi pembaruan dari GitHub. Periksa koneksi internet.");
          }

          send({ stage: "Mengunduh kode versi terbaru…", percent: 35, log: "Menjalankan git pull --ff-only origin main…" });
          const pullCode = await runCommandStream("git", ["pull", "--ff-only", "origin", "main"], log =>
            send({ stage: "Mengunduh kode versi terbaru…", percent: 45, log })
          );
          if (pullCode !== 0) {
            throw new Error("Gagal menarik pembaruan otomatis. Pastikan tidak ada perubahan lokal yang bentrok.");
          }

          send({ stage: "Memperbarui dependensi aplikasi…", percent: 60, log: "Menjalankan npm ci --no-audit --no-fund…" });
          const depCode = await runCommandStream(npmCmd, ["ci", "--no-audit", "--no-fund"], log =>
            send({ stage: "Memperbarui dependensi aplikasi…", percent: 68, log })
          );
          if (depCode !== 0) {
            send({ stage: "Mencoba npm install…", percent: 70, log: "npm ci gagal, mencoba npm install…" });
            const fbCode = await runCommandStream(npmCmd, ["install", "--no-audit", "--no-fund"], log =>
              send({ stage: "Memperbarui dependensi aplikasi…", percent: 74, log })
            );
            if (fbCode !== 0) {
              throw new Error("Gagal memperbarui dependensi npm.");
            }
          }

          send({ stage: "Membangun aplikasi produksi…", percent: 85, log: "Menjalankan npm run build…" });
          const buildCode = await runCommandStream(npmCmd, ["run", "build"], log =>
            send({ stage: "Membangun aplikasi produksi…", percent: 92, log })
          );
          if (buildCode !== 0) {
            throw new Error("Build produksi gagal setelah pembaruan.");
          }

          audit(user.name, "Update sistem", `Pembaruan aplikasi selesai dijalankan dari modul Update Sistem (awal v${APP_VERSION}).`);
          send({
            stage: "Pembaruan selesai! Data & .env.local tetap aman. Restart server agar versi baru aktif.",
            percent: 100,
            log: "SELESAI: Silakan restart server eRapor PK untuk memuat versi terbaru.",
            done: true
          });
        } catch (err) {
          send({
            stage: "Pembaruan dihentikan karena kendala.",
            percent: 0,
            error: errorMessage(err),
            log: `ERROR: ${errorMessage(err)}`
          });
        } finally {
          updateState.eraporUpdateRunning = false;
          controller.close();
        }
      }
    });

    return new NextResponse(stream, {
      headers: {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff"
      }
    });
  } catch (e) {
    updateState.eraporUpdateRunning = false;
    return NextResponse.json({ error: errorMessage(e) }, { status: 400 });
  }
}
