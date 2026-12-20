import type { Metadata } from "next";
import { cookies } from "next/headers";

export const metadata: Metadata = {
  title: "Portal Warga Belajar & Orang Tua — eRaporPK"
};
import { portalStudent, portalReports, portalSupplementVisible } from "@/lib/portal";
import { liveWaliNamesMap } from "@/lib/report-access";
import { paperCss, printableHtml, printStyles } from "@/lib/printing";
import { PortalPrintButton } from "@/components/portal-actions";

export const dynamic = "force-dynamic";

function PortalTrendSvg({ points }: { points: { label: string; value: number }[] }) {
  if (!points.length) return null;
  const w = 520;
  const h = 140;
  const padX = 36;
  const padY = 20;
  const plotW = w - padX * 2;
  const plotH = h - padY * 2;
  const coords = points.map((p, i) => ({
    ...p,
    x: points.length === 1 ? w / 2 : padX + (i / (points.length - 1)) * plotW,
    y: padY + plotH - (Math.max(0, Math.min(100, p.value)) / 100) * plotH
  }));
  const d = coords.map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%", maxWidth: 560, height: "auto", display: "block" }} role="img" aria-label="Grafik perkembangan nilai warga belajar">
      {[50, 70, 85, 100].map(v => {
        const y = padY + plotH - (v / 100) * plotH;
        return (
          <g key={v}>
            <line x1={padX} y1={y} x2={w - padX} y2={y} stroke="#dbe2ec" strokeDasharray={v === 70 ? "4 3" : undefined} />
            <text x={padX - 6} y={y + 3} textAnchor="end" fontSize="9.5" fill="#64748b">{v}</text>
          </g>
        );
      })}
      {coords.length > 1 && <path d={d} fill="none" stroke="#2563eb" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />}
      {coords.map((c, i) => (
        <g key={i}>
          <circle cx={c.x} cy={c.y} r="4.5" fill="#2563eb" stroke="#fff" strokeWidth="2" />
          <text x={c.x} y={c.y - 8} textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#0f172a">{c.value.toFixed(1)}</text>
          <text x={c.x} y={h - 4} textAnchor="middle" fontSize="9.5" fill="#64748b">{c.label}</text>
        </g>
      ))}
    </svg>
  );
}

export default async function Portal({ searchParams }: { searchParams: Promise<{ invalid?: string; locked?: string; doc?: string }> }) {
  const key = (await cookies()).get("erapor_portal")?.value;
  const student = key ? portalStudent(key) : undefined;
  const params = await searchParams;
  if (!student) {
    return (
      <main className="guide-page" style={{ maxWidth: 480, margin: "48px auto" }}>
        <span className="eyebrow">ERAPORPK · PORTAL SISWA &amp; ORANG TUA</span>
        <h1>Portal Warga Belajar &amp; Orang Tua</h1>
        <p>Masukkan kode akses resmi dari PKBM untuk memantau perkembangan belajar, kehadiran, catatan wali kelas, dan mencetak rapor terbit.</p>
        <form className="stack" method="post" action="/api/portal" style={{ marginTop: 20 }}>
          <label>Kode akses dari PKBM<input name="key" type="password" required autoComplete="off" placeholder="Masukkan kode akses 90 hari" /></label>
          <button className="button primary align-start">Buka portal rapor</button>
        </form>
        {params.locked && <p role="alert" className="alert error" style={{ marginTop: 14 }}>Terlalu banyak percobaan. Coba lagi dalam 15 menit.</p>}
        {params.invalid && <p role="alert" className="alert error" style={{ marginTop: 14 }}>Kode akses tidak berlaku atau sudah kedaluwarsa.</p>}
      </main>
    );
  }

  const reports = portalReports(student);
  const canViewSupplement = portalSupplementVisible(student.id);
  const activeTab: "overview" | "report" | "supplement" =
    params.doc === "supplement" && canViewSupplement && reports.length > 0
      ? "supplement"
      : params.doc === "report"
        ? "report"
        : "overview";
  const showSupplement = activeTab === "supplement";
  const waliNames = liveWaliNamesMap();
  const bySem = new Map<string, typeof reports[number]>();
  for (const r of reports) {
    const prev = bySem.get(r.semester);
    if (!prev || r.revision > prev.revision) bySem.set(r.semester, r);
  }
  const latestPerSem = [...bySem.values()].sort((a, b) => a.semester.localeCompare(b.semester));
  const latest = latestPerSem[latestPerSem.length - 1];
  const trendPoints = latestPerSem.map(r => {
    const nums = r.snapshot.grades.map(g => g.score).filter((v): v is number => v !== null);
    return {
      label: r.semester,
      value: nums.length ? Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 100) / 100 : 0
    };
  });
  const allScores = latestPerSem.flatMap(r => r.snapshot.grades.map(g => g.score).filter((v): v is number => v !== null));
  const cumulativeAvg = allScores.length ? (allScores.reduce((a, b) => a + b, 0) / allScores.length).toFixed(2) : "—";
  const totalSkk = latestPerSem.reduce((sum, r) => sum + r.snapshot.grades.reduce((gs, g) => gs + (Number(g.subject.skk) || 0), 0), 0);

  return (
    <main>
      <style>{`${printStyles}\n${paperCss()}`}</style>
      <header className="guide-page no-print" style={{ maxWidth: 880, margin: "20px auto", padding: "22px 24px", background: "var(--surface)", borderRadius: 14, border: "1px solid var(--border)" }}>
        <div className="card-heading" style={{ padding: 0, flexWrap: "wrap", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            {student.photo && (
              <img src={student.photo} alt={`Foto ${student.name}`} style={{ width: 54, height: 72, objectFit: "cover", borderRadius: 8, border: "1px solid var(--border)", flexShrink: 0 }} />
            )}
            <div>
              <span className="eyebrow">PORTAL WARGA BELAJAR &amp; ORANG TUA</span>
              <h1 style={{ margin: "6px 0 4px", textAlign: "left", fontSize: 22 }}>{student.name}</h1>
              <p style={{ margin: 0, color: "var(--muted)" }}>
                NISN {student.nisn || "—"} · Orang tua/wali: {student.guardian || "—"} · {latestPerSem.length} semester terbit
              </p>
            </div>
          </div>
          <div className="button-group">
            {reports.length > 0 && <PortalPrintButton />}
            <form method="post" action="/api/portal">
              <button className="button secondary" name="action" value="logout">Keluar</button>
            </form>
          </div>
        </div>

        <nav aria-label="Menu Portal Siswa" className="subtab-bar" style={{ marginTop: 16, padding: "8px 0 0", borderTop: "1px solid var(--border)", borderBottom: 0, background: "transparent" }}>
          <a className={`subtab-btn ${activeTab === "overview" ? "active" : ""}`} href="/portal">
            1. Profil &amp; Perkembangan
          </a>
          <a className={`subtab-btn ${activeTab === "report" ? "active" : ""}`} href="/portal?doc=report">
            2. Nilai Rapor ({latestPerSem.length})
          </a>
          {canViewSupplement && reports.length > 0 && (
            <a className={`subtab-btn ${activeTab === "supplement" ? "active" : ""}`} href="/portal?doc=supplement">
              3. Pelengkap Rapor
            </a>
          )}
        </nav>

        {activeTab === "overview" && latest && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: 10, marginTop: 18 }}>
            <div style={{ padding: "12px 14px", borderRadius: 10, background: "var(--surface-alt)", border: "1px solid var(--border)" }}>
              <small style={{ color: "var(--muted)", display: "block" }}>Rata-rata Kumulatif</small>
              <strong style={{ fontSize: 20, color: "var(--text)" }}>{cumulativeAvg}</strong>
            </div>
            <div style={{ padding: "12px 14px", borderRadius: 10, background: "var(--surface-alt)", border: "1px solid var(--border)" }}>
              <small style={{ color: "var(--muted)", display: "block" }}>Total SKK Terbit</small>
              <strong style={{ fontSize: 20, color: "var(--text)" }}>{totalSkk} SKK</strong>
            </div>
            <div style={{ padding: "12px 14px", borderRadius: 10, background: "var(--surface-alt)", border: "1px solid var(--border)" }}>
              <small style={{ color: "var(--muted)", display: "block" }}>Kehadiran Terakhir</small>
              <strong style={{ fontSize: 16, color: "var(--text)" }}>
                {latest.snapshot.homeroom.sick}S · {latest.snapshot.homeroom.permitted}I · {latest.snapshot.homeroom.absent}A
              </strong>
            </div>
            <div style={{ padding: "12px 14px", borderRadius: 10, background: "var(--surface-alt)", border: "1px solid var(--border)" }}>
              <small style={{ color: "var(--muted)", display: "block" }}>Rombel Terakhir</small>
              <strong style={{ fontSize: 16, color: "var(--text)" }}>{latest.snapshot.classroom.name} (Paket {latest.snapshot.classroom.program})</strong>
            </div>
          </div>
        )}

        {activeTab === "overview" && trendPoints.length > 0 && (
          <div style={{ marginTop: 18, padding: "14px 16px", borderRadius: 10, background: "var(--surface-alt)", border: "1px solid var(--border)" }}>
            <strong style={{ display: "block", marginBottom: 8, fontSize: 13 }}>Grafik Perkembangan Rata-rata Nilai</strong>
            <PortalTrendSvg points={trendPoints} />
          </div>
        )}

        {activeTab === "overview" && latest?.snapshot.homeroom.note && (
          <div style={{ marginTop: 14, padding: "12px 14px", borderRadius: 10, background: "#eff6ff", border: "1px solid #bfdbfe" }}>
            <strong style={{ display: "block", fontSize: 12.5, color: "#1e40af", marginBottom: 4 }}>
              Catatan Wali Kelas ({latest.semester} · {latest.snapshot.waliName})
            </strong>
            <p style={{ margin: 0, fontSize: 13, color: "#1e293b" }}>{latest.snapshot.homeroom.note}</p>
            {latest.snapshot.homeroom.decision && (
              <p style={{ margin: "6px 0 0", fontSize: 12.5, fontWeight: 700, color: "#15803d" }}>
                Keputusan: {latest.snapshot.homeroom.decision}
              </p>
            )}
          </div>
        )}
      </header>
      {reports.length ? (
        showSupplement && latest ? (
          <article dangerouslySetInnerHTML={{ __html: printableHtml([latest], "cover", { waliNames }) }} />
        ) : (
          reports.map(r => <article key={r.id} dangerouslySetInnerHTML={{ __html: printableHtml([r], "report", { waliNames }) }} />)
        )
      ) : <div className="guide-page"><p>Belum ada rapor terbit untuk akun ini.</p></div>}
    </main>
  );
}
