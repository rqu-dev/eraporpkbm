"use client";
import { useEffect, useMemo, useState } from "react";
import { ArrowDownToLine, FileSpreadsheet, FileText, GraduationCap, KeyRound, LoaderCircle, Printer, Search, Sparkles, TrendingUp, Users } from "lucide-react";
import type { Boot, Classroom, Student, Subject } from "@/lib/types";
import { canTeach, mappedSubjects, scoreDisplay } from "@/lib/domain";
import { compareSubjectOrder } from "@/lib/referensi";
import { HorizontalCompareChart } from "./charts";
import { TablePaginationBar, useTablePagination } from "./table-pagination";

type ProgressTab = "leger" | "student";

function subjectTitle(s: Subject) {
  return (s.reportName || "").trim() || s.name;
}

function TrendLineSvg({ points, classAvg }: { points: { label: string; value: number }[]; classAvg?: number | null }) {
  if (!points.length) return null;
  const w = 540;
  const h = 175;
  const padX = 40;
  const padY = 24;
  const plotW = w - padX * 2;
  const plotH = h - padY * 2;
  const coords = points.map((p, i) => {
    const x = points.length === 1 ? w / 2 : padX + (i / (points.length - 1)) * plotW;
    const y = padY + plotH - (Math.max(0, Math.min(100, p.value)) / 100) * plotH;
    return { ...p, x, y };
  });
  const path = coords.map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(" ");
  const baselineY = padY + plotH;
  const areaPath = coords.length > 1
    ? `${path} L${coords[coords.length - 1].x.toFixed(1)} ${baselineY} L${coords[0].x.toFixed(1)} ${baselineY} Z`
    : "";
  const classAvgY = classAvg != null ? padY + plotH - (Math.max(0, Math.min(100, classAvg)) / 100) * plotH : null;
  const delta = points.length >= 2 ? Math.round((points[points.length - 1].value - points[points.length - 2].value) * 10) / 10 : null;

  return (
    <div className="trend-chart-wrap">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: 6, fontSize: 12 }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><i className="an-dot" style={{ background: "var(--primary)" }} />Rerata Siswa</span>
          {classAvg != null && <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><i className="an-dot" style={{ background: "#0ea5e9" }} />Rerata Kelas ({classAvg.toFixed(1)})</span>}
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><i className="an-dot" style={{ background: "#d97706" }} />Batas 70</span>
        </div>
        {delta !== null && (
          <span className={`badge ${delta >= 0 ? "green" : "amber"}`}>
            Tren: {delta >= 0 ? `+${delta.toFixed(1)}` : delta.toFixed(1)} poin
          </span>
        )}
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="trend-svg" role="img" aria-label="Grafik perkembangan nilai lintas semester">
        <defs>
          <linearGradient id="trendAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.26" />
            <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {[0, 50, 70, 85, 100].map(v => {
          const y = padY + plotH - (v / 100) * plotH;
          return (
            <g key={v}>
              <line x1={padX} y1={y} x2={w - padX} y2={y} stroke={v === 70 ? "#d97706" : "var(--border)"} strokeDasharray={v === 70 ? "4 3" : undefined} strokeOpacity={v === 70 ? 0.8 : 1} />
              <text x={padX - 6} y={y + 3} textAnchor="end" fontSize="9.5" fill={v === 70 ? "#d97706" : "var(--muted)"}>{v}</text>
            </g>
          );
        })}
        {classAvgY !== null && (
          <g>
            <line x1={padX} y1={classAvgY} x2={w - padX} y2={classAvgY} stroke="#0ea5e9" strokeDasharray="5 4" strokeWidth="1.4" />
            <text x={w - padX + 4} y={classAvgY + 3} textAnchor="start" fontSize="9" fontWeight="700" fill="#0284c7">Kls</text>
          </g>
        )}
        {areaPath && <path d={areaPath} fill="url(#trendAreaGrad)" />}
        {coords.length > 1 && <path d={path} fill="none" stroke="var(--primary)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />}
        {coords.map((c, i) => (
          <g key={i}>
            <circle cx={c.x} cy={c.y} r="4.8" fill="var(--primary)" stroke="var(--surface)" strokeWidth="2" />
            <text x={c.x} y={Math.max(12, c.y - 10)} textAnchor="middle" fontSize="10.5" fontWeight="700" fill="var(--text)">{c.value.toFixed(1)}</text>
            <text x={c.x} y={h - 5} textAnchor="middle" fontSize="9.5" fill="var(--muted)">{c.label}</text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export function ProgressPanel({
  data,
  semester,
  activeClasses: suppliedClasses,
  activeStudents,
  activeSubjects,
  classroomId,
  setClassroom,
  onOpenPortal,
  initialStudentId
}: {
  data: Boot;
  semester: string;
  activeClasses: Classroom[];
  activeStudents: Student[];
  activeSubjects: Subject[];
  classroomId: string;
  setClassroom: (id: string) => void;
  onOpenPortal?: (student: Student) => void;
  initialStudentId?: string;
}) {
  const [tab, setTab] = useState<ProgressTab>(initialStudentId ? "student" : "leger");
  const [selectedStudentId, setSelectedStudentId] = useState(initialStudentId || "");
  useEffect(() => {
    if (initialStudentId) {
      setSelectedStudentId(initialStudentId);
      setTab("student");
    }
  }, [initialStudentId]);
  const [publishedOnly, setPublishedOnly] = useState(false);
  const [studentSearch, setStudentSearch] = useState("");
  const activeClasses = useMemo(() => suppliedClasses.filter(c => c.semester === semester &&
    (data.user.role !== "tutor" || activeSubjects.some(s => s.semester === semester && s.program === c.program && canTeach(data.user, s, c, data.assignments)))),
  [suppliedClasses, semester, data.user, data.assignments, activeSubjects]);

  const effectiveClassId = activeClasses.some(c => c.id === classroomId) ? classroomId : activeClasses[0]?.id || "";
  const selectedClass = activeClasses.find(c => c.id === effectiveClassId);
  const classStudents = useMemo(
    () => activeStudents.filter(s => !!effectiveClassId && s.classroomId === effectiveClassId).sort((a, b) => a.name.localeCompare(b.name, "id")),
    [activeStudents, effectiveClassId]
  );
  const classSubjects = useMemo(() => {
    const list = selectedClass ? mappedSubjects(activeSubjects, selectedClass, data.classMappings[selectedClass.id]).filter(s =>
      data.user.role !== "tutor" || canTeach(data.user, s, selectedClass, data.assignments)) : [];
    return [...list].sort((a, b) => compareSubjectOrder(a, b, selectedClass?.phase));
  }, [activeSubjects, selectedClass, semester, data.user, data.assignments]);

  const effectiveStudent = classStudents.find(s => s.id === selectedStudentId) || classStudents[0];

  const legerRows = useMemo(() => {
    return classStudents.map(st => {
      const latestPublished = data.reports
        .filter(r => r.studentId === st.id && r.semester === semester && r.status === "PUBLISHED")
        .sort((a, b) => b.revision - a.revision)[0];
      const hr = publishedOnly && latestPublished
        ? latestPublished.snapshot.homeroom
        : data.homeroom.find(h => h.studentId === st.id && h.semester === semester);
      const scores = classSubjects.map(subj => {
        if (publishedOnly) {
          if (!latestPublished) return null;
          return latestPublished.snapshot.grades.find(g => g.subject.id === subj.id)?.score ?? null;
        }
        return data.grades.find(g => g.studentId === st.id && g.subjectId === subj.id && g.semester === semester)?.score ?? null;
      });
      const nums = scores.filter((v): v is number => v !== null);
      const sum = nums.length ? Math.round(nums.reduce((a, b) => a + b, 0) * 100) / 100 : null;
      const avg = nums.length ? Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 100) / 100 : null;
      return { student: st, scores, sum, avg, hr, latestPublished };
    });
  }, [classStudents, classSubjects, data.grades, data.homeroom, data.reports, publishedOnly, semester]);

  // Student cross-semester progression
  const studentHistory = useMemo(() => {
    if (!effectiveStudent) return { publishedReports: [], trendPoints: [], activeGrades: [], totalSkk: 0, cumulativeAvg: null as number | null };
    const publishedReports = data.reports
      .filter(r => r.studentId === effectiveStudent.id && r.status === "PUBLISHED")
      .map(r => data.user.role !== "tutor" ? r : ({
        ...r, snapshot: { ...r.snapshot, grades: r.snapshot.grades.filter(g =>
          canTeach(data.user, g.subject, r.snapshot.classroom, data.assignments)) }
      }))
      .sort((a, b) => a.semester.localeCompare(b.semester) || b.revision - a.revision);
    // Keep latest revision per semester
    const bySem = new Map<string, typeof publishedReports[number]>();
    for (const r of publishedReports) {
      const prev = bySem.get(r.semester);
      if (!prev || r.revision > prev.revision) bySem.set(r.semester, r);
    }
    const ordered = [...bySem.values()].sort((a, b) => a.semester.localeCompare(b.semester));
    const trendPoints: { label: string; value: number }[] = [];
    for (const r of ordered) {
      const nums = r.snapshot.grades.map(g => g.score).filter((v): v is number => v !== null);
      if (nums.length) {
        trendPoints.push({ label: r.semester, value: Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 100) / 100 });
      }
    }
    const activeGrades = classSubjects.map(subj => ({
      subject: subj,
      grade: data.grades.find(g => g.studentId === effectiveStudent.id && g.subjectId === subj.id && g.semester === semester)
    }));
    const activeNums = activeGrades.map(x => x.grade?.score ?? null).filter((v): v is number => v !== null);
    if (activeNums.length && !bySem.has(semester)) {
      trendPoints.push({
        label: `${semester} (berjalan)`,
        value: Math.round((activeNums.reduce((a, b) => a + b, 0) / activeNums.length) * 100) / 100
      });
    }
    const allNums = [
      ...ordered.flatMap(r => r.snapshot.grades.map(g => g.score).filter((v): v is number => v !== null)),
      ...(!bySem.has(semester) ? activeNums : [])
    ];
    const totalSkk = ordered.reduce((s, r) => s + r.snapshot.grades.reduce((gs, g) => gs + (Number(g.subject.skk) || 0), 0), 0)
      + (!bySem.has(semester) ? activeGrades.filter(x => x.grade?.score != null).reduce((s, x) => s + (Number(x.subject.skk) || 0), 0) : 0);
    const cumulativeAvg = allNums.length ? Math.round((allNums.reduce((a, b) => a + b, 0) / allNums.length) * 100) / 100 : null;
    return { publishedReports: ordered, trendPoints, activeGrades, totalSkk, cumulativeAvg };
  }, [effectiveStudent, data.reports, data.grades, classSubjects, semester, data.user, data.assignments]);

  const filteredLegerRows = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return legerRows;
    return legerRows.filter(r => `${r.student.name} ${r.student.nisn} ${r.student.nis}`.toLowerCase().includes(q));
  }, [legerRows, studentSearch]);

  const legerPager = useTablePagination(filteredLegerRows, 25);
  const [reminderBusy, setReminderBusy] = useState(false);
  const [reminderText, setReminderText] = useState("");

  async function makeTutorReminder() {
    if (!selectedClass) return;
    const missing: string[] = [];
    for (const subject of classSubjects) {
      const empty = classStudents.filter(st => !data.grades.find(g => g.studentId === st.id && g.subjectId === subject.id && g.semester === semester && g.score !== null)).length;
      if (empty > 0) {
        const tutor = data.users.find(u => u.id === subject.teacherId)?.name || "Tutor belum ditetapkan";
        missing.push(`${subjectTitle(subject)} (${tutor}): ${empty} siswa belum ada nilai`);
      }
    }
    if (missing.length === 0) {
      setReminderText(`Semua nilai untuk ${selectedClass.name} sudah terisi lengkap. Tidak ada pengingat yang perlu dikirim.`);
      return;
    }
    setReminderBusy(true);
    try {
      const res = await fetch("/api/ai", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "tutor-reminder", targetName: "Tutor " + selectedClass.name, items: missing.slice(0, 20) }) });
      const body = await res.json() as { error?: string; message?: string };
      if (!res.ok) throw new Error(body.error || "Gagal membuat pengingat.");
      setReminderText(body.message || "");
    } catch (e) {
      setReminderText(e instanceof Error ? e.message : "Gagal membuat pengingat.");
    } finally {
      setReminderBusy(false);
    }
  }

  return (
    <div className="stack">
      <section className="card">
        <div className="card-heading">
          <div>
            <h2>Leger kelas &amp; perkembangan warga belajar</h2>
            <p>Matriks nilai per kelas, grafik perkembangan lintas semester per siswa, serta cetak leger dan transkrip</p>
          </div>
          {data.user.role !== "tutor" && (
            <div className="button-group">
              <button type="button" className="button secondary" disabled={reminderBusy || !effectiveClassId} onClick={() => void makeTutorReminder()}>
                {reminderBusy ? <LoaderCircle size={15} className="spin" /> : <Sparkles size={15} />}Pengingat AI
              </button>
              <a className="button secondary" href={`/api/export?type=leger&classroom=${encodeURIComponent(effectiveClassId)}`}>
                <FileSpreadsheet size={15} />Leger Excel
              </a>
              <a className="button secondary" target="_blank" href={`/cetak?type=leger&classroom=${encodeURIComponent(effectiveClassId)}`}>
                <Printer size={15} />Cetak Leger
              </a>
              <a className="button secondary" target="_blank" href={`/cetak?type=receipt&classroom=${encodeURIComponent(effectiveClassId)}`}>
                <ArrowDownToLine size={15} />Tanda Terima
              </a>
            </div>
          )}
        </div>

        {reminderText && (
          <div className="field-note" style={{ margin: "0 0 14px", display: "grid", gap: 10, background: "var(--surface-alt)", border: "1px solid var(--border)", borderRadius: 14, padding: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <strong style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><Sparkles size={15} />Pengingat Pintar untuk Tutor</strong>
              <div className="button-group">
                <button type="button" className="button tiny secondary" onClick={() => { void navigator.clipboard?.writeText(reminderText); }}>Salin</button>
                <button type="button" className="button tiny secondary" onClick={() => setReminderText("")}>Tutup</button>
              </div>
            </div>
            <pre style={{ margin: 0, whiteSpace: "pre-wrap", font: "inherit", fontSize: 12.5, lineHeight: 1.75, color: "var(--text)" }}>{reminderText}</pre>
          </div>
        )}

        <div className="grade-selectors">
          <label>
            Rombongan belajar
            <select value={effectiveClassId} onChange={e => { setClassroom(e.target.value); setSelectedStudentId(""); }}>
              {activeClasses.map(c => <option key={c.id} value={c.id}>{c.name} · Paket {c.program}</option>)}
              {!activeClasses.length && <option value="">Belum ada rombel aktif</option>}
            </select>
          </label>
          {tab === "student" && (
            <label>
              Warga belajar
              <select value={effectiveStudent?.id || ""} onChange={e => setSelectedStudentId(e.target.value)}>
                {classStudents.map(s => <option key={s.id} value={s.id}>{s.name} ({s.nisn || "NISN kosong"})</option>)}
                {!classStudents.length && <option value="">Belum ada warga belajar</option>}
              </select>
            </label>
          )}
          {tab === "leger" && (
            <label>
              Cari warga belajar
              <div className="search-field" style={{ marginTop: 4 }}>
                <Search size={14} />
                <input
                  value={studentSearch}
                  onChange={e => setStudentSearch(e.target.value)}
                  placeholder="Nama atau NISN…"
                />
              </div>
            </label>
          )}
          {tab === "leger" && data.user.role !== "tutor" && (
            <label style={{ display: "inline-flex", alignItems: "center", gap: 8, flexDirection: "row", alignSelf: "flex-end", paddingBottom: 8 }}>
              <input type="checkbox" checked={publishedOnly} onChange={e => setPublishedOnly(e.target.checked)} />
              Hanya snapshot rapor terbit
            </label>
          )}
        </div>

        <div className="subtab-bar">
          <button type="button" className={`subtab-btn ${tab === "leger" ? "active" : ""}`} onClick={() => setTab("leger")}>
            1. Leger Nilai per Kelas ({classStudents.length})
          </button>
          <button type="button" className={`subtab-btn ${tab === "student" ? "active" : ""}`} onClick={() => setTab("student")}>
            2. Perkembangan per Siswa
          </button>
        </div>

        {tab === "leger" && (
          classStudents.length ? (
            <div className="table-scroll">
              <table className="ta-table">
                <thead>
                  <tr>
                    <th style={{ width: "44px", position: "sticky", left: 0, zIndex: 2, background: "var(--surface-alt)" }}>No</th>
                    <th style={{ minWidth: "185px", position: "sticky", left: 44, zIndex: 2, background: "var(--surface-alt)", boxShadow: "2px 0 6px -2px rgba(15,23,42,.08)" }}>Warga belajar</th>
                    {classSubjects.map(s => (
                      <th key={s.id} title={subjectTitle(s)} style={{ textAlign: "center", minWidth: "96px", maxWidth: "135px", whiteSpace: "normal", lineHeight: 1.3 }}>
                        {subjectTitle(s)}
                      </th>
                    ))}
                    <th style={{ textAlign: "center" }}>Jml</th>
                    <th style={{ textAlign: "center" }}>Rata</th>
                    {data.user.role !== "tutor" && <th style={{ textAlign: "center" }}>S/I/A</th>}
                    <th>Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {legerPager.paged.map((row, idx) => (
                    <tr key={row.student.id}>
                      <td className="ta-no-cell" style={{ position: "sticky", left: 0, zIndex: 1, background: "var(--surface)" }}>{legerPager.startIdx + idx + 1}</td>
                      <td style={{ position: "sticky", left: 44, zIndex: 1, background: "var(--surface)", boxShadow: "2px 0 6px -2px rgba(15,23,42,.08)" }}>
                        <button
                          type="button"
                          className="text-button"
                          style={{ padding: 0, textAlign: "left", fontWeight: 600 }}
                          onClick={() => { setSelectedStudentId(row.student.id); setTab("student"); }}
                        >
                          {row.student.name}
                        </button>
                        <small className="cell-sub">{row.student.nisn || "NISN kosong"}</small>
                      </td>
                      {row.scores.map((sc, sIdx) => (
                        <td key={classSubjects[sIdx].id} style={{ textAlign: "center" }}>
                          <span className={sc !== null && sc < 70 ? "score-low" : ""}>{scoreDisplay(sc)}</span>
                        </td>
                      ))}
                      <td style={{ textAlign: "center", fontWeight: 600 }}>{row.sum !== null ? scoreDisplay(row.sum) : "—"}</td>
                      <td style={{ textAlign: "center", fontWeight: 700 }}>
                        {row.avg !== null ? (
                          <span className={`badge ${row.avg >= 85 ? "green" : row.avg >= 70 ? "blue" : "amber"}`}>
                            {scoreDisplay(row.avg)}
                          </span>
                        ) : "—"}
                      </td>
                      {data.user.role !== "tutor" && (
                        <td style={{ textAlign: "center" }}>{row.hr ? `${row.hr.sick}/${row.hr.permitted}/${row.hr.absent}` : "—"}</td>
                      )}
                      <td>
                        <button
                          type="button"
                          className="button tiny secondary"
                          onClick={() => { setSelectedStudentId(row.student.id); setTab("student"); }}
                        >
                          Perkembangan
                        </button>
                      </td>
                    </tr>
                  ))}
                  {classSubjects.length > 0 && (
                    <tr style={{ fontWeight: 700, background: "var(--surface-2)" }}>
                      <td colSpan={2}>Rata-rata kelas</td>
                      {classSubjects.map((s, sIdx) => {
                        const nums = legerRows.map(r => r.scores[sIdx]).filter((v): v is number => v !== null);
                        const avg = nums.length ? (nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(1) : "—";
                        return <td key={s.id} style={{ textAlign: "center" }}>{avg}</td>;
                      })}
                      <td colSpan={data.user.role !== "tutor" ? 4 : 3} />
                    </tr>
                  )}
                </tbody>
              </table>
              <TablePaginationBar total={legerPager.total} page={legerPager.page} pageSize={legerPager.pageSize} onPageChange={legerPager.setPage} onPageSizeChange={legerPager.setPageSize} label="siswa" />
            </div>
          ) : (
            <div className="empty">
              <div className="empty-icon"><Users size={26} strokeWidth={1.5} /></div>
              <h3>Belum ada data leger</h3>
              <p>Pilih rombel yang memiliki warga belajar dan mata pelajaran pada semester aktif.</p>
            </div>
          )
        )}

        {tab === "student" && (
          effectiveStudent ? (
            <div className="form-panel stack" style={{ gap: 16 }}>
              <div className="student-progress-header">
                <div>
                  <h3 style={{ margin: 0, fontSize: "17px" }}>{effectiveStudent.name}</h3>
                  <p className="muted" style={{ margin: "3px 0 0", fontSize: "13px" }}>
                    NISN {effectiveStudent.nisn || "—"} · NIS {effectiveStudent.nis || "—"} · {selectedClass?.name || "—"} (Paket {selectedClass?.program || "—"}) · Wali: {effectiveStudent.guardian || "—"}
                  </p>
                </div>
                <div className="button-group">
                  {data.user.role !== "tutor" && studentHistory.publishedReports.length > 0 && (
                    <>
                      <a className="button tiny secondary" target="_blank" href={`/cetak?id=${studentHistory.publishedReports[studentHistory.publishedReports.length - 1].id}`}>
                        <FileText size={14} />Rapor Terbit
                      </a>
                      <a className="button tiny secondary" target="_blank" href={`/cetak?student=${effectiveStudent.id}&type=transcript`}>
                        <GraduationCap size={14} />Transkrip
                      </a>
                    </>
                  )}
                  {data.user.role === "admin" && onOpenPortal && (
                    <button type="button" className="button tiny primary" onClick={() => onOpenPortal(effectiveStudent)}>
                      <KeyRound size={14} />{data.portalKeys?.[effectiveStudent.id] ? "Portal Aktif" : "Akses Portal Ortu/Siswa"}
                    </button>
                  )}
                </div>
              </div>

              <div className="metrics" style={{ marginBottom: 0 }}>
                <article className="metric card">
                  <div className="metric-top"><span>Rata-rata kumulatif</span><span className="metric-icon blue"><TrendingUp size={18} /></span></div>
                  <strong>{studentHistory.cumulativeAvg !== null ? scoreDisplay(studentHistory.cumulativeAvg) : "—"}</strong>
                  <small>{studentHistory.trendPoints.length} titik semester</small>
                </article>
                <article className="metric card">
                  <div className="metric-top"><span>Total SKK tercatat</span><span className="metric-icon purple"><GraduationCap size={18} /></span></div>
                  <strong>{studentHistory.totalSkk}</strong>
                  <small>{studentHistory.publishedReports.length} rapor terbit</small>
                </article>
                <article className="metric card">
                  <div className="metric-top"><span>Nilai semester ini</span><span className="metric-icon green"><FileText size={18} /></span></div>
                  <strong>{studentHistory.activeGrades.filter(x => x.grade?.score != null).length}/{studentHistory.activeGrades.length}</strong>
                  <small>Semester {semester}</small>
                </article>
              </div>

              {studentHistory.trendPoints.length > 0 && (() => {
                const clsAvgs = legerRows.map(r => r.avg).filter((v): v is number => v !== null);
                const clsAvg = clsAvgs.length ? Math.round((clsAvgs.reduce((a, b) => a + b, 0) / clsAvgs.length) * 10) / 10 : null;
                return (
                  <div className="an-charts-grid">
                    <div className="card" style={{ padding: "14px 16px" }}>
                      <h4 style={{ margin: "0 0 8px", fontSize: "13.5px" }}>Grafik perkembangan rata-rata lintas semester</h4>
                      <TrendLineSvg points={studentHistory.trendPoints} classAvg={clsAvg} />
                    </div>
                    <div className="card" style={{ padding: "14px 16px" }}>
                      <h4 style={{ margin: "0 0 8px", fontSize: "13.5px" }}>Profil nilai per mata pelajaran ({semester})</h4>
                      <HorizontalCompareChart
                        threshold={70}
                        items={studentHistory.activeGrades
                          .map(({ subject, grade }) => ({
                            id: subject.id,
                            label: subjectTitle(subject),
                            sub: `${subject.skk} SKK`,
                            value: grade?.score ?? null
                          }))
                          .sort((a, b) => (b.value ?? -1) - (a.value ?? -1))}
                        emptyText="Belum ada nilai pada semester ini."
                      />
                    </div>
                  </div>
                );
              })()}

              <div className="table-scroll">
                <table className="responsive-table ta-table">
                  <thead>
                    <tr>
                      <th>Mata pelajaran</th>
                      <th>Kelompok / SKK</th>
                      <th style={{ width: "95px" }}>Nilai</th>
                      <th>Deskripsi capaian kompetensi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {studentHistory.activeGrades.map(({ subject, grade }) => (
                      <tr key={subject.id}>
                        <td data-label="Mapel"><strong>{subjectTitle(subject)}</strong><small className="cell-sub">{subject.code}</small></td>
                        <td data-label="Kelompok">{subject.group} · {subject.skk} SKK</td>
                        <td data-label="Nilai"><span className={`score-value ${grade?.score != null && grade.score < 70 ? "score-low" : ""}`}>{scoreDisplay(grade?.score ?? null)}</span></td>
                        <td data-label="Deskripsi" className="description-cell">{grade?.description || <span className="muted">Belum ada deskripsi</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="empty">
              <div className="empty-icon"><GraduationCap size={26} strokeWidth={1.5} /></div>
              <h3>Pilih warga belajar</h3>
              <p>Belum ada warga belajar pada rombel terpilih.</p>
            </div>
          )
        )}
      </section>
    </div>
  );
}
