import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { setting, setSetting } from "@/lib/db";
import { rasterDataUri } from "@/lib/validation";

export const dynamic = "force-dynamic";

export type CertTheme = "classic" | "royal" | "emerald" | "minimal";
export type CertLogoPos = "center" | "left" | "hidden";
export type CertSigLayout = "both" | "head" | "blank";

export interface CertTemplateConfig {
  backgroundImage?: string;
  theme: CertTheme;
  logoPos: CertLogoPos;
  sigLayout: CertSigLayout;
}

const DEFAULT_CFG: CertTemplateConfig = {
  backgroundImage: "",
  theme: "classic",
  logoPos: "center",
  sigLayout: "both"
};

export async function GET() {
  try {
    await requireUser();
    const raw = setting<Partial<CertTemplateConfig>>("cert_template_v1", {});
    return NextResponse.json({
      backgroundImage: typeof raw.backgroundImage === "string" ? raw.backgroundImage : "",
      theme: raw.theme === "royal" || raw.theme === "emerald" || raw.theme === "minimal" ? raw.theme : "classic",
      logoPos: raw.logoPos === "left" || raw.logoPos === "hidden" ? raw.logoPos : "center",
      sigLayout: raw.sigLayout === "head" || raw.sigLayout === "blank" ? raw.sigLayout : "both"
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Akses ditolak";
    return NextResponse.json({ error: msg }, { status: 401 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const origin = req.headers.get("origin");
    if (origin && origin !== req.nextUrl.origin) {
      return NextResponse.json({ error: "Asal permintaan tidak valid." }, { status: 403 });
    }
    const user = await requireUser(["admin", "kepala", "operator", "wali"]);
    const body = await req.json() as Partial<CertTemplateConfig>;
    const current = setting<Partial<CertTemplateConfig>>("cert_template_v1", {});

    let backgroundImage = typeof current.backgroundImage === "string" ? current.backgroundImage : "";
    if (body.backgroundImage !== undefined) {
      if (body.backgroundImage === "" || body.backgroundImage === null) {
        backgroundImage = "";
      } else if (typeof body.backgroundImage === "string") {
        if (body.backgroundImage.length > 5_500_000) {
          return NextResponse.json({ error: "Ukuran desain maksimal ~4 MB." }, { status: 400 });
        }
        const parsed = rasterDataUri.safeParse(body.backgroundImage);
        if (!parsed.success) {
          return NextResponse.json({ error: "Format gambar harus PNG, JPG, atau WebP." }, { status: 400 });
        }
        backgroundImage = parsed.data;
      } else {
        return NextResponse.json({ error: "Format desain tidak valid." }, { status: 400 });
      }
    }

    const theme: CertTheme = body.theme === "royal" || body.theme === "emerald" || body.theme === "minimal" || body.theme === "classic"
      ? body.theme
      : (current.theme === "royal" || current.theme === "emerald" || current.theme === "minimal" ? current.theme : DEFAULT_CFG.theme);
    const logoPos: CertLogoPos = body.logoPos === "left" || body.logoPos === "hidden" || body.logoPos === "center"
      ? body.logoPos
      : (current.logoPos === "left" || current.logoPos === "hidden" ? current.logoPos : DEFAULT_CFG.logoPos);
    const sigLayout: CertSigLayout = body.sigLayout === "head" || body.sigLayout === "blank" || body.sigLayout === "both"
      ? body.sigLayout
      : (current.sigLayout === "head" || current.sigLayout === "blank" ? current.sigLayout : DEFAULT_CFG.sigLayout);

    const saved: CertTemplateConfig = { backgroundImage, theme, logoPos, sigLayout };
    setSetting("cert_template_v1", saved);
    return NextResponse.json({ ok: true, template: saved });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal menyimpan template.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
