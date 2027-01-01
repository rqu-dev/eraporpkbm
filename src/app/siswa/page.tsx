import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { studentPortalBoot } from "@/lib/service";
import { scoreDisplay } from "@/lib/domain";

export const metadata: Metadata = {
  title: "Portal Warga Belajar - eRaporPK"
};

export const dynamic = "force-dynamic";

function Badge({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "green" | "amber" | "blue" | "rose" }) {
  const map = {
    neutral: { bg: "#f1f5f9", fg: "#475569", border: "#e2e8f0" },
    green: { bg: "#ecfdf5", fg: "#166534", border: "#bbf7d0" },
    amber: { bg: "#fffbeb", fg: "#92400e", border: "#fde68a" },
    blue: { bg: "#eff6ff", fg: "#1d4ed8", border: "#bfdbfe" },
    rose: { bg: "#fff1f2", fg: "#be123c", border: "#fecdd3" },
  } as const;
  const s = map[tone];
  return <span style={{ display: "inline-flex", alignItems: "center", padding: "5px 10px", borderRadius: 999, fontSize: 11, fontWeight: 700, background: s.bg, color: s.fg, border: `1px solid ${s.border}` }}>{children}</span>;
}

function Stat({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 16, padding: 16, minWidth: 0 }}>
      <div style={{ fontSize: 11, color: "#64748b", fontWeight: 700, textTransform: "uppercase", letterSpacing: ".04em" }}>{label}</div>
      <div style={{ fontSize: 26, fontWeight: 800, marginTop: 8, color: "#0f172a", lineHeight: 1.1 }}>{value}</div>
      {sub ? <div style={{ fontSize: 12, color: "#64748b", marginTop: 6 }}>{sub}</div> : null}
    </div>
  );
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
  const avg = scores.length ? (scores.reduce((sum, score) => sum + score, 0) / scores.length).toFixed(2) : "-";
  const totalSubjects = report?.snapshot.grades?.length || 0;
  const studentPhoto = boot.student.photo || boot.user.photo || "";
  const waliName = boot.waliName || (report?.snapshot.classroom as any)?.waliName || "-";

  return (
    <main style={{ minHeight: "100vh", background: "linear-gradient(180deg,#eef4ff 0%,#f8fafc 220px)", color: "#0f172a" }}>
      <div style={{ maxWidth: 1180, margin: "0 auto", padding: "20px 16px 40px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 16, alignItems: "flex-start", flexWrap: "wrap", marginBottom: 20 }}>
          <div style={{ display: "flex", gap: 14, alignItems: "center", minWidth: 0 }}>
            {studentPhoto ? (
              <img src={studentPhoto} alt={boot.student.name} style={{ width: 64, height: 84, objectFit: "cover", borderRadius: 16, border: "3px solid #fff", boxShadow: "0 8px 24px rgba(15,23,42,.12)", flexShrink: 0 }} />
            ) : (
              <div style={{ width: 64, height: 64, borderRadius: 18, background: "linear-gradient(135deg,#2563eb,#0f766e)", color: "#fff", display: "grid", placeItems: "center", fontWeight: 800, fontSize: 20, boxShadow: "0 8px 24px rgba(37,99,235,.22)", flexShrink: 0 }}>
                {boot.student.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div style={{ minWidth: 0 }}>
              <p style={{ margin: 0, fontSize: 11, fontWeight: 800, letterSpacing: ".08em", textTransform: "uppercase", color: "#2563eb" }}>Portal Warga Belajar eRaporPK</p>
              <h1 style={{ margin: "4px 0 4px", fontSize: "clamp(24px,4vw,34px)", lineHeight: 1.1, wordBreak: "break-word" }}>{boot.student.name}</h1>
              <p style={{ margin: 0, color: "#475569", fontSize: 13, lineHeight: 1.6 }}>
                {boot.institution.name} • NISN {boot.student.nisn || "-"} • NIS {boot.student.nis || "-"}
              </p>
            </div>
          </div>
          <form action="/api/auth" method="post">
            <input type="hidden" name="action" value="logout" />
            <button type="submit" style={{ border: "1px solid #dbe3ef", background: "#fff", color: "#0f172a", borderRadius: 12, padding: "10px 14px", fontWeight: 700, cursor: "pointer" }}>Keluar</button>
          </form>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12, marginBottom: 18 }}>
          <Stat label="Rapor Terbit" value={boot.reports.length} sub="semester tersedia" />
          <Stat label="Rata-rata" value={avg} sub={selectedSemester} />
          <Stat label="Mata Pelajaran" value={totalSubjects} sub="pada semester dipilih" />
          <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 16, padding: 16 }}>
            <div style={{ fontSize: 11, color: "#64748b", fontWeight: 700, textTransform: "uppercase", letterSpacing: ".04em" }}>Status Rapor</div>
            <div style={{ marginTop: 10 }}>{report ? <Badge tone="green">Rapor tersedia</Badge> : <Badge tone="amber">Belum ada rapor terbit</Badge>}</div>
            <div style={{ fontSize: 12, color: "#64748b", marginTop: 10 }}>{selectedSemester}</div>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 16, marginBottom: 18 }}>
          <section style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 20, padding: 18 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center", marginBottom: 14 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 18 }}>Profil Warga Belajar</h2>
                <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: 13 }}>Data utama akun dan rombel.</p>
              </div>
              <Badge tone="blue">Paket {boot.classroom?.program || "-"}</Badge>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "minmax(120px,160px) 1fr", gap: "10px 14px", fontSize: 13 }}>
              <div style={{ color: "#64748b" }}>Nama</div><div style={{ fontWeight: 600 }}>{boot.student.name}</div>
              <div style={{ color: "#64748b" }}>NISN / NIS</div><div style={{ fontWeight: 600 }}>{boot.student.nisn || "-"} / {boot.student.nis || "-"}</div>
              <div style={{ color: "#64748b" }}>Rombel</div><div style={{ fontWeight: 600 }}>{boot.classroom?.name || "-"}</div>
              <div style={{ color: "#64748b" }}>Wali Kelas</div><div style={{ fontWeight: 600 }}>{waliName}</div>
              <div style={{ color: "#64748b" }}>Tempat, Tgl Lahir</div><div style={{ fontWeight: 600 }}>{[boot.student.birthPlace, boot.student.birthDate].filter(Boolean).join(", ") || "-"}</div>
              <div style={{ color: "#64748b" }}>Alamat</div><div style={{ fontWeight: 600 }}>{boot.student.address || "-"}</div>
            </div>
          </section>

          <section style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 20, padding: 18 }}>
            <h2 style={{ margin: 0, fontSize: 18 }}>Akses Dokumen</h2>
            <p style={{ margin: "4px 0 14px", color: "#64748b", fontSize: 13 }}>Unduh dokumen rapor semester yang dipilih.</p>
            {report ? (
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <a href={`/cetak?type=report&student=${encodeURIComponent(boot.student.id)}&id=${encodeURIComponent(report.id)}`} target="_blank" style={{ textDecoration: "none", background: "#2563eb", color: "#fff", padding: "10px 14px", borderRadius: 12, fontWeight: 700, fontSize: 13 }}>Lihat / Cetak Rapor</a>
                <a href={`/api/pdf?type=report&student=${encodeURIComponent(boot.student.id)}&id=${encodeURIComponent(report.id)}`} style={{ textDecoration: "none", background: "#fff", color: "#0f172a", padding: "10px 14px", borderRadius: 12, fontWeight: 700, fontSize: 13, border: "1px solid #dbe3ef" }}>Unduh PDF Rapor</a>
                <a href={`/cetak?type=transcript&student=${encodeURIComponent(boot.student.id)}`} target="_blank" style={{ textDecoration: "none", background: "#fff", color: "#0f172a", padding: "10px 14px", borderRadius: 12, fontWeight: 700, fontSize: 13, border: "1px solid #dbe3ef" }}>Transkrip</a>
                <a href={`/api/pdf?type=transcript&student=${encodeURIComponent(boot.student.id)}`} style={{ textDecoration: "none", background: "#fff", color: "#0f172a", padding: "10px 14px", borderRadius: 12, fontWeight: 700, fontSize: 13, border: "1px solid #dbe3ef" }}>PDF Transkrip</a>
                {boot.supplementVisible ? <a href={`/cetak?type=complete&student=${encodeURIComponent(boot.student.id)}&id=${encodeURIComponent(report.id)}`} target="_blank" style={{ textDecoration: "none", background: "#fff", color: "#0f172a", padding: "10px 14px", borderRadius: 12, fontWeight: 700, fontSize: 13, border: "1px solid #dbe3ef" }}>Pelengkap Rapor</a> : null}
              </div>
            ) : (
              <div style={{ padding: 14, borderRadius: 14, background: "#f8fafc", border: "1px dashed #cbd5e1", color: "#64748b", fontSize: 13 }}>
                Dokumen akan tersedia setelah rapor semester diterbitkan oleh PKBM.
              </div>
            )}
            <div style={{ marginTop: 16, display: "grid", gap: 8, fontSize: 13 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}><span style={{ color: "#64748b" }}>Kehadiran</span><strong>Sakit {hr?.sick ?? 0} • Izin {hr?.permitted ?? 0} • Alfa {hr?.absent ?? 0}</strong></div>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}><span style={{ color: "#64748b" }}>Keputusan</span><strong>{hr?.decision || "-"}</strong></div>
            </div>
          </section>
        </div>

        {boot.learningMedia && boot.learningMedia.length > 0 && (
          <section style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 20, padding: 18, marginBottom: 18 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center", marginBottom: 12, flexWrap: "wrap" }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 18 }}>Media &amp; Bahan Pembelajaran</h2>
                <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: 13 }}>Materi, video, modul, dan tautan belajar dari tutor untuk rombel Anda pada semester {boot.currentSemester}.</p>
              </div>
              <Badge tone="blue">{boot.learningMedia.length} media</Badge>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
              {boot.learningMedia.map(m => (
                <a
                  key={m.id}
                  href={m.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ textDecoration: "none", color: "inherit", border: "1px solid #e2e8f0", borderRadius: 14, padding: 14, display: "grid", gap: 6, background: "#f8fafc" }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                    <Badge tone="blue">{m.type}</Badge>
                    <span style={{ fontSize: 11.5, color: "#64748b", fontWeight: 600 }}>{m.subjectName}</span>
                  </div>
                  <strong style={{ fontSize: 14, color: "#0f172a" }}>{m.title}</strong>
                  {m.description && <span style={{ fontSize: 12.5, color: "#475569", lineHeight: 1.4 }}>{m.description}</span>}
                  <span style={{ fontSize: 12, color: "#2563eb", fontWeight: 700, marginTop: 2 }}>Buka Media →</span>
                </a>
              ))}
            </div>
          </section>
        )}

        <section style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 20, overflow: "hidden" }}>
          <div style={{ padding: 18, borderBottom: "1px solid #eef2f7", display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 18 }}>Rapor Semester</h2>
              <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: 13 }}>Pilih semester untuk melihat nilai dan catatan lengkap.</p>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {boot.reports.map(r => (
                <a key={r.id} href={"/siswa?semester=" + encodeURIComponent(r.semester)} style={{ textDecoration: "none", padding: "8px 12px", borderRadius: 10, fontSize: 12, fontWeight: 700, border: "1px solid " + (r.semester === selectedSemester ? "#2563eb" : "#dbe3ef"), background: r.semester === selectedSemester ? "#2563eb" : "#fff", color: r.semester === selectedSemester ? "#fff" : "#334155" }}>{r.semester}</a>
              ))}
              {!boot.reports.length && <span style={{ color: "#64748b", fontSize: 13 }}>Belum ada rapor terbit.</span>}
            </div>
          </div>

          {report ? (
            <div style={{ padding: 18 }}>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: "#f8fafc" }}>
                      <th style={{ textAlign: "left", padding: "10px 10px", borderBottom: "1px solid #e5e7eb", width: 52 }}>No</th>
                      <th style={{ textAlign: "left", padding: "10px 10px", borderBottom: "1px solid #e5e7eb" }}>Mata Pelajaran</th>
                      <th style={{ textAlign: "center", padding: "10px 10px", borderBottom: "1px solid #e5e7eb", width: 90 }}>Nilai</th>
                      <th style={{ textAlign: "left", padding: "10px 10px", borderBottom: "1px solid #e5e7eb" }}>Capaian Kompetensi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.snapshot.grades.map((g, idx) => (
                      <tr key={g.subjectId || idx}>
                        <td style={{ padding: "10px", borderBottom: "1px solid #f1f5f9", color: "#64748b" }}>{idx + 1}</td>
                        <td style={{ padding: "10px", borderBottom: "1px solid #f1f5f9" }}>
                          <div style={{ fontWeight: 700 }}>{g.subject?.reportName || g.subject?.name || "-"}</div>
                          <div style={{ fontSize: 11, color: "#64748b", marginTop: 3 }}>{g.subject?.group || ""}</div>
                        </td>
                        <td style={{ padding: "10px", borderBottom: "1px solid #f1f5f9", textAlign: "center", fontWeight: 800, color: g.score == null ? "#94a3b8" : "#0f172a" }}>{scoreDisplay(g.score)}</td>
                        <td style={{ padding: "10px", borderBottom: "1px solid #f1f5f9", whiteSpace: "pre-wrap", lineHeight: 1.6, color: "#334155" }}>{g.description || "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12, marginTop: 18 }}>
                <div style={{ padding: 16, border: "1px solid #e5e7eb", borderRadius: 16, background: "#fcfcfd" }}>
                  <div style={{ fontSize: 11, fontWeight: 800, color: "#64748b", textTransform: "uppercase", marginBottom: 10 }}>Kehadiran</div>
                  <div style={{ display: "grid", gap: 6, fontSize: 13 }}>
                    <div>Sakit: <strong>{report.snapshot.homeroom?.sick ?? 0}</strong> hari</div>
                    <div>Izin: <strong>{report.snapshot.homeroom?.permitted ?? 0}</strong> hari</div>
                    <div>Tanpa Keterangan: <strong>{report.snapshot.homeroom?.absent ?? 0}</strong> hari</div>
                  </div>
                </div>
                <div style={{ padding: 16, border: "1px solid #e5e7eb", borderRadius: 16, background: "#fcfcfd" }}>
                  <div style={{ fontSize: 11, fontWeight: 800, color: "#64748b", textTransform: "uppercase", marginBottom: 10 }}>Catatan Wali Kelas</div>
                  <div style={{ fontSize: 13, whiteSpace: "pre-wrap", lineHeight: 1.7, color: "#334155" }}>{report.snapshot.homeroom?.note || "-"}</div>
                </div>
                <div style={{ padding: 16, border: "1px solid #e5e7eb", borderRadius: 16, background: "#fcfcfd" }}>
                  <div style={{ fontSize: 11, fontWeight: 800, color: "#64748b", textTransform: "uppercase", marginBottom: 10 }}>Ekstrakurikuler / Prestasi</div>
                  <div style={{ fontSize: 13, whiteSpace: "pre-wrap", lineHeight: 1.7, color: "#334155" }}>{report.snapshot.homeroom?.extracurricular || "-"}</div>
                  {report.snapshot.homeroom?.achievement ? <div style={{ fontSize: 13, whiteSpace: "pre-wrap", lineHeight: 1.7, color: "#334155", marginTop: 8 }}><strong>Prestasi:</strong> {report.snapshot.homeroom.achievement}</div> : null}
                </div>
              </div>
            </div>
          ) : (
            <div style={{ padding: 28 }}>
              <div style={{ maxWidth: 520, padding: 20, borderRadius: 18, border: "1px dashed #cbd5e1", background: "#f8fafc" }}>
                <h3 style={{ margin: "0 0 8px", fontSize: 18 }}>Belum ada rapor terbit</h3>
                <p style={{ margin: 0, color: "#64748b", lineHeight: 1.7, fontSize: 14 }}>Rapor akan muncul di sini setelah wali kelas/admin menerbitkan rapor semester. Jika Anda merasa ini keliru, hubungi admin PKBM.</p>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
