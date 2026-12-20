import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Akun Warga Belajar — eRaporPK"
};
import { currentUser } from "@/lib/auth";
import { studentPortalBoot } from "@/lib/service";
import { scoreDisplay } from "@/lib/domain";

export const dynamic = "force-dynamic";

function Badge({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "green" | "amber" | "blue" }) {
  const map = { neutral: { bg: "var(--surface-alt)", fg: "var(--muted)" }, green: { bg: "#dcfce7", fg: "#166534" }, amber: { bg: "#fef3c7", fg: "#92400e" }, blue: { bg: "#dbeafe", fg: "#1d4ed8" } } as const;
  const s = map[tone];
  return <span style={{ display: "inline-flex", alignItems: "center", padding: "4px 10px", borderRadius: 999, fontSize: 11, fontWeight: 700, background: s.bg, color: s.fg }}>{children}</span>;
}

export default async function SiswaPage({ searchParams }: { searchParams: Promise<{ semester?: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/");
  if (user.role !== "siswa") redirect("/");
  const boot = studentPortalBoot(user);
  const params = await searchParams;
  const report = boot.reports.find(r => r.semester === params.semester) || boot.reports.at(-1);
  const selectedSemester = report?.semester || boot.currentSemester;
  const hr = report?.snapshot.homeroom;
  const scores = (report?.snapshot.grades ?? []).flatMap(g => g.score == null ? [] : [g.score]);
  const avg = scores.length ? (scores.reduce((sum, score) => sum + score, 0) / scores.length).toFixed(2) : "—";

  return (
    <main style={{ minHeight: "100vh", background: "var(--bg)", color: "var(--text)" }}>
      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "24px 16px 40px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 16, alignItems: "flex-start", flexWrap: "wrap", marginBottom: 20 }}>
          <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
            <div style={{ width: 52, height: 52, borderRadius: 16, background: "linear-gradient(135deg,#2563eb,#0d9488)", color: "#fff", display: "grid", placeItems: "center", fontWeight: 800, fontSize: 18 }}>WB</div>
            <div>
              <p style={{ margin: 0, fontSize: 11, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: "var(--primary)" }}>eRaporPK · Akun Warga Belajar</p>
              <h1 style={{ margin: "4px 0 2px", fontSize: 28, lineHeight: 1.15 }}>{boot.student.name}</h1>
              <p style={{ margin: 0, color: "var(--muted)", fontSize: 13 }}>{boot.institution.name} · NISN {boot.student.nisn || "—"} · {boot.classroom?.name || "Rombel belum diatur"}</p>
            </div>
          </div>
          <form action="/api/auth" method="post">
            <input type="hidden" name="action" value="logout" />
            <button className="button secondary" type="submit">Keluar</button>
          </form>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12, marginBottom: 18 }}>
          <div className="card" style={{ padding: 16 }}><div style={{ fontSize: 11, color: "var(--muted)", fontWeight: 700, textTransform: "uppercase" }}>Rapor Terbit</div><div style={{ fontSize: 28, fontWeight: 800, marginTop: 6 }}>{boot.reports.length}</div><div style={{ fontSize: 12, color: "var(--muted)" }}>semester</div></div>
          <div className="card" style={{ padding: 16 }}><div style={{ fontSize: 11, color: "var(--muted)", fontWeight: 700, textTransform: "uppercase" }}>Rata-rata</div><div style={{ fontSize: 28, fontWeight: 800, marginTop: 6 }}>{avg}</div><div style={{ fontSize: 12, color: "var(--muted)" }}>semester dipilih</div></div>
          <div className="card" style={{ padding: 16 }}><div style={{ fontSize: 11, color: "var(--muted)", fontWeight: 700, textTransform: "uppercase" }}>Kehadiran</div><div style={{ fontSize: 14, fontWeight: 700, marginTop: 10 }}>Sakit {hr?.sick ?? 0} · Izin {hr?.permitted ?? 0} · Alfa {hr?.absent ?? 0}</div><div style={{ fontSize: 12, color: "var(--muted)", marginTop: 4 }}>semester dipilih</div></div>
          <div className="card" style={{ padding: 16 }}><div style={{ fontSize: 11, color: "var(--muted)", fontWeight: 700, textTransform: "uppercase" }}>Status</div><div style={{ marginTop: 10 }}>{report ? <Badge tone="green">Rapor tersedia</Badge> : <Badge tone="amber">Belum ada rapor terbit</Badge>}</div><div style={{ fontSize: 12, color: "var(--muted)", marginTop: 8 }}>{selectedSemester}</div></div>
        </div>

        <div className="card" style={{ marginBottom: 18 }}>
          <div className="card-heading" style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            <div>
              <h2 style={{ margin: 0 }}>Rapor Semester</h2>
              <p style={{ margin: "4px 0 0", color: "var(--muted)", fontSize: 13 }}>Pilih semester untuk melihat nilai dan catatan lengkap.</p>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {boot.reports.map(r => (
                <a key={r.id} href={"/siswa?semester=" + encodeURIComponent(r.semester)} className={"button tiny " + (r.semester === selectedSemester ? "primary" : "secondary")}>{r.semester}</a>
              ))}
              {!boot.reports.length && <span className="muted">Belum ada rapor terbit.</span>}
            </div>
          </div>
          {report ? (
            <div style={{ padding: "0 18px 18px" }}>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
                <a className="button secondary tiny" href={"/cetak?type=report&student=" + encodeURIComponent(boot.student.id) + "&id=" + encodeURIComponent(report.id)} target="_blank">Lihat / Cetak Rapor</a>
                <a className="button secondary tiny" href={"/api/pdf?type=report&student=" + encodeURIComponent(boot.student.id) + "&id=" + encodeURIComponent(report.id)}>Unduh PDF</a>
                <a className="button secondary tiny" href={"/cetak?type=transcript&student=" + encodeURIComponent(boot.student.id)} target="_blank">Transkrip</a>
              </div>
              <div className="table-scroll">
                <table className="responsive-table">
                  <thead><tr><th>No</th><th>Mata Pelajaran</th><th style={{ textAlign: "center" }}>Nilai</th><th>Capaian Kompetensi</th></tr></thead>
                  <tbody>
                    {report.snapshot.grades.map((g, idx) => (
                      <tr key={g.subjectId || idx}>
                        <td data-label="No">{idx + 1}</td>
                        <td data-label="Mata Pelajaran"><strong>{g.subject?.reportName || g.subject?.name || "-"}</strong><div style={{ fontSize: 11, color: "var(--muted)" }}>{g.subject?.group || ""}</div></td>
                        <td data-label="Nilai" style={{ textAlign: "center", fontWeight: 700 }}>{scoreDisplay(g.score)}</td>
                        <td data-label="Capaian Kompetensi" style={{ whiteSpace: "pre-wrap" }}>{g.description || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12, marginTop: 16 }}>
                <div style={{ padding: 14, border: "1px solid var(--border)", borderRadius: 12, background: "var(--surface-alt)" }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", marginBottom: 8 }}>Kehadiran</div>
                  <div style={{ fontSize: 13 }}>Sakit: <strong>{report.snapshot.homeroom?.sick ?? 0}</strong></div>
                  <div style={{ fontSize: 13 }}>Izin: <strong>{report.snapshot.homeroom?.permitted ?? 0}</strong></div>
                  <div style={{ fontSize: 13 }}>Tanpa Keterangan: <strong>{report.snapshot.homeroom?.absent ?? 0}</strong></div>
                </div>
                <div style={{ padding: 14, border: "1px solid var(--border)", borderRadius: 12, background: "var(--surface-alt)" }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", marginBottom: 8 }}>Catatan Wali Kelas</div>
                  <div style={{ fontSize: 13, whiteSpace: "pre-wrap" }}>{report.snapshot.homeroom?.note || "?"}</div>
                </div>
                <div style={{ padding: 14, border: "1px solid var(--border)", borderRadius: 12, background: "var(--surface-alt)" }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", marginBottom: 8 }}>Ekstrakurikuler / Prestasi</div>
                  <div style={{ fontSize: 13, whiteSpace: "pre-wrap" }}>{report.snapshot.homeroom?.extracurricular || "?"}</div>
                  <div style={{ fontSize: 13, whiteSpace: "pre-wrap", marginTop: 8 }}>{report.snapshot.homeroom?.achievement || ""}</div>
                </div>
              </div>
            </div>
          ) : (
            <div className="empty" style={{ padding: 24 }}>
              <h3>Belum ada rapor terbit</h3>
              <p>Rapor akan muncul di sini setelah wali kelas/admin menerbitkan rapor semester.</p>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
