"use client";
import { useMemo, useState } from "react";
import { AlertTriangle, BarChart3, Search, TrendingDown, TrendingUp, Users, X } from "lucide-react";
import type { Boot, Classroom, Subject } from "@/lib/types";
import { canTeach, scoreDisplay } from "@/lib/domain";

type StudentFilter = "all" | "weak" | "declining" | "empty" | "top";

function avg(nums: number[]): number | null {
  if (!nums.length) return null;
  return Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 10) / 10;
}

function median(sorted: number[]): number | null {
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : Math.round(((sorted[mid - 1] + sorted[mid]) / 2) * 10) / 10;
}

export function TutorAnalyticsView({
  data,
  semester,
  activeClasses,
  activeStudents,
  activeSubjects
}: {
  data: Boot;
  semester: string;
  activeClasses: Classroom[];
  activeStudents: { id: string; name: string; nisn?: string; classroomId: string }[];
  activeSubjects: Subject[];
}) {
  const taughtSubjects = useMemo(() => {
    const out: { subject: Subject; classroom: Classroom }[] = [];
    for (const c of activeClasses) {
      for (const s of activeSubjects) {
        if (s.program !== c.program || s.semester !== semester) continue;
        if (!canTeach(data.user, s, c, data.assignments)) continue;
        out.push({ subject: s, classroom: c });
      }
    }
    return out.sort((a, b) =>
      (a.subject.reportName || a.subject.name).localeCompare(b.subject.reportName || b.subject.name, "id") ||
      a.classroom.name.localeCompare(b.classroom.name, "id", { numeric: true })
    );
  }, [activeClasses, activeSubjects, data.assignments, data.user, semester]);

  const [selectedKey, setSelectedKey] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<StudentFilter>("all");

  const currentPair = useMemo(() => {
    if (!taughtSubjects.length) return undefined;
    const explicit = taughtSubjects.find(p => `${p.classroom.id}::${p.subject.id}` === selectedKey);
    if (explicit) return explicit;
    // Utamakan mapel/kelas yang sudah memiliki nilai terisi pada semester aktif
    const withGrades = taughtSubjects.find(p => {
      const rosterIds = new Set(activeStudents.filter(s => s.classroomId === p.classroom.id).map(s => s.id));
      const title = (p.subject.reportName || p.subject.name).trim().toLowerCase();
      const subjIds = new Set(data.subjects.filter(s => (s.reportName || s.name).trim().toLowerCase() === title).map(s => s.id));
      return data.grades.some(g => g.semester === semester && g.score !== null && rosterIds.has(g.studentId) && subjIds.has(g.subjectId));
    });
    return withGrades || taughtSubjects[0];
  }, [taughtSubjects, selectedKey, activeStudents, data.subjects, data.grades, semester]);

  const model = useMemo(() => {
    if (!currentPair) return null;
    const { subject, classroom } = currentPair;
    const subjTitle = (subject.reportName || subject.name).trim().toLowerCase();
    const roster = activeStudents
      .filter(s => s.classroomId === classroom.id)
      .sort((a, b) => a.name.localeCompare(b.name, "id"));
    const rosterIds = new Set(roster.map(s => s.id));

    const matchingSubjectIds = new Set<string>([subject.id]);
    for (const s of data.subjects) {
      if ((s.reportName || s.name).trim().toLowerCase() === subjTitle) matchingSubjectIds.add(s.id);
    }

    const relevantGrades = data.grades.filter(g => rosterIds.has(g.studentId) && matchingSubjectIds.has(g.subjectId));
    const semSet = new Set<string>([semester, ...relevantGrades.map(g => g.semester)]);
    const semesters = [...semSet].sort((a, b) => a.localeCompare(b, "id"));

    const semSeries = semesters.map(sem => {
      const nums = relevantGrades
        .filter(g => g.semester === sem && g.score !== null)
        .map(g => g.score as number)
        .sort((a, b) => a - b);
      return {
        semester: sem,
        average: avg(nums),
        med: median(nums),
        min: nums.length ? nums[0] : null,
        max: nums.length ? nums[nums.length - 1] : null,
        count: nums.length,
        masteryPct: nums.length ? Math.round((nums.filter(v => v >= 70).length / nums.length) * 100) : 0
      };
    });

    const curSemStats = semSeries.find(x => x.semester === semester) || semSeries[semSeries.length - 1];
    const prevSemStats = semSeries.length >= 2 ? semSeries[semSeries.length - 2] : undefined;
    const semDelta =
      curSemStats?.average !== null && prevSemStats?.average !== null && curSemStats && prevSemStats
        ? Math.round((curSemStats.average - prevSemStats.average) * 10) / 10
        : null;

    // PTS vs Akhir comparison
    const ptsScores = (data.midtermGrades || [])
      .filter(g => g.semester === semester && rosterIds.has(g.studentId) && g.subjectId === subject.id && g.score !== null)
      .map(g => g.score as number);
    const ptsAvg = avg(ptsScores);
    const ptsDelta = curSemStats?.average !== null && ptsAvg !== null && curSemStats
      ? Math.round((curSemStats.average - ptsAvg) * 10) / 10
      : null;

    // 6-bucket histogram for current semester
    const curNums = relevantGrades
      .filter(g => g.semester === semester && g.score !== null)
      .map(g => g.score as number);
    const buckets = [
      { label: "< 60", count: curNums.filter(v => v < 60).length, color: "#ef4444" },
      { label: "60–69", count: curNums.filter(v => v >= 60 && v < 70).length, color: "#f59e0b" },
      { label: "70–74", count: curNums.filter(v => v >= 70 && v < 75).length, color: "#3b82f6" },
      { label: "75–84", count: curNums.filter(v => v >= 75 && v < 85).length, color: "#0284c7" },
      { label: "85–92", count: curNums.filter(v => v >= 85 && v < 93).length, color: "#14b8a6" },
      { label: "93–100", count: curNums.filter(v => v >= 93).length, color: "#16a34a" }
    ];

    const studentRows = roster.map(st => {
      const scoresBySem: Record<string, number | null> = {};
      for (const sem of semesters) {
        const g = relevantGrades.find(x => x.studentId === st.id && x.semester === sem);
        scoresBySem[sem] = g?.score ?? null;
      }
      const curScore = scoresBySem[semester] ?? null;
      const prevScore = prevSemStats ? scoresBySem[prevSemStats.semester] ?? null : null;
      const ptsScore = (data.midtermGrades || []).find(g => g.semester === semester && g.studentId === st.id && g.subjectId === subject.id)?.score ?? null;
      const semDeltaRow = curScore !== null && prevScore !== null ? Math.round((curScore - prevScore) * 10) / 10 : null;
      const ptsDeltaRow = curScore !== null && ptsScore !== null ? Math.round((curScore - ptsScore) * 10) / 10 : null;
      const delta = semDeltaRow !== null ? semDeltaRow : ptsDeltaRow;
      const deltaSource = semDeltaRow !== null ? "sem" : ptsDeltaRow !== null ? "pts" : null;

      let note = "Lengkapi nilai";
      let tone: "green" | "blue" | "amber" | "red" | "neutral" = "neutral";
      if (curScore !== null) {
        if (curScore < 60) { note = "Pendampingan intensif"; tone = "red"; }
        else if (curScore < 70) { note = "Remedial konsep inti"; tone = "amber"; }
        else if (delta !== null && delta <= -5) { note = "Pantau penurunan"; tone = "amber"; }
        else if (curScore >= 90) { note = "Pengayaan mandiri"; tone = "green"; }
        else { note = "Tuntas stabil"; tone = "blue"; }
      }
      return { student: st, scoresBySem, curScore, prevScore, ptsScore, delta, deltaSource, note, tone };
    });

    return {
      subject,
      classroom,
      semesters,
      semSeries,
      curSemStats,
      prevSemStats,
      semDelta,
      ptsAvg,
      ptsCount: ptsScores.length,
      ptsDelta,
      buckets,
      curTotal: curNums.length,
      studentRows,
      weakCount: studentRows.filter(r => r.curScore !== null && r.curScore < 70).length,
      decliningCount: studentRows.filter(r => r.delta !== null && r.delta < 0).length,
      emptyCount: studentRows.filter(r => r.curScore === null).length,
      topCount: studentRows.filter(r => r.curScore !== null && r.curScore >= 90).length
    };
  }, [currentPair, activeStudents, data.subjects, data.grades, data.midtermGrades, semester]);

  const filteredRows = useMemo(() => {
    if (!model) return [];
    const q = search.trim().toLowerCase();
    return model.studentRows.filter(r => {
      if (filter === "weak" && !(r.curScore !== null && r.curScore < 70)) return false;
      if (filter === "declining" && !(r.delta !== null && r.delta < 0)) return false;
      if (filter === "empty" && r.curScore !== null) return false;
      if (filter === "top" && !(r.curScore !== null && r.curScore >= 90)) return false;
      if (q && !`${r.student.name} ${r.student.nisn || ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [model, search, filter]);

  if (!taughtSubjects.length || !model) {
    return (
      <section className="card">
        <div className="empty">
          <div className="empty-icon"><BarChart3 size={24} strokeWidth={1.5} /></div>
          <h3>Belum ada mapel yang diampu</h3>
          <p>Analisa perkembangan akan tampil otomatis setelah Anda memiliki penugasan mata pelajaran pada semester {semester}.</p>
        </div>
      </section>
    );
  }

  const maxBucket = Math.max(1, ...model.buckets.map(b => b.count));

  return (
    <div className="adm-root">
      {/* Selector Mapel & Search */}
      <div className="card">
        <div className="pts-toolbar">
          <div className="pts-input-left">
            <select
              aria-label="Pilih mapel yang diampu"
              value={`${model.classroom.id}::${model.subject.id}`}
              onChange={e => { setSelectedKey(e.target.value); setSearch(""); setFilter("all"); }}
            >
              {taughtSubjects.map(p => (
                <option key={`${p.classroom.id}::${p.subject.id}`} value={`${p.classroom.id}::${p.subject.id}`}>
                  {(p.subject.reportName || p.subject.name)} · {p.classroom.name}
                </option>
              ))}
            </select>
            <div className="stu-search">
              <Search size={14} />
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Cari siswa…" />
              {search && <button type="button" className="stu-clear-btn" onClick={() => setSearch("")}><X size={12} /></button>}
            </div>
          </div>
          <span className="stu-tab-summary">{model.semesters.length} semester · {model.studentRows.length} siswa</span>
        </div>
      </div>

      {/* 4 Compact Specific KPIs */}
      <section className="adm-kpi-grid td-kpi-4">
        <article className="adm-kpi">
          <div className="adm-kpi-top"><span>Rerata / Median</span><span className="adm-kpi-ic blue"><BarChart3 size={14} /></span></div>
          <div className="adm-kpi-val-row">
            <strong className="adm-kpi-val">{model.curSemStats?.average !== null ? scoreDisplay(model.curSemStats.average) : "—"}</strong>
            {model.semDelta !== null && (
              <span className={`adm-delta ${model.semDelta >= 0 ? "up" : "down"}`}>
                {model.semDelta >= 0 ? "+" : ""}{scoreDisplay(model.semDelta)}
              </span>
            )}
          </div>
          <small className="adm-kpi-sub">
            Med: {model.curSemStats?.med !== null ? scoreDisplay(model.curSemStats.med) : "—"} · Rentang {model.curSemStats?.min !== null ? `${model.curSemStats.min}–${model.curSemStats.max}` : "—"}
          </small>
        </article>

        <article className="adm-kpi">
          <div className="adm-kpi-top"><span>Tuntas ≥ 70</span><span className="adm-kpi-ic green"><TrendingUp size={14} /></span></div>
          <strong className="adm-kpi-val">{model.curSemStats?.masteryPct ?? 0}%</strong>
          <div className="adm-mini-track"><span style={{ width: `${model.curSemStats?.masteryPct ?? 0}%`, background: "var(--green)" }} /></div>
          <small className="adm-kpi-sub">{model.curTotal} nilai · PTS avg {model.ptsAvg !== null ? scoreDisplay(model.ptsAvg) : "—"}</small>
        </article>

        <button type="button" className="adm-kpi" onClick={() => setFilter(f => f === "weak" ? "all" : "weak")}>
          <div className="adm-kpi-top"><span>Perlu Penguatan</span><span className="adm-kpi-ic amber"><AlertTriangle size={14} /></span></div>
          <strong className="adm-kpi-val">{model.weakCount}</strong>
          <small className="adm-kpi-sub">&lt;70 · Turun: {model.decliningCount}</small>
        </button>

        <button type="button" className="adm-kpi" onClick={() => setFilter(f => f === "empty" ? "all" : "empty")}>
          <div className="adm-kpi-top"><span>Istimewa / Kosong</span><span className="adm-kpi-ic purple"><Users size={14} /></span></div>
          <strong className="adm-kpi-val">{model.topCount} / {model.emptyCount}</strong>
          <small className="adm-kpi-sub">≥90 · belum dinilai</small>
        </button>
      </section>

      {/* Two-Column Analytics Row: Histogram + Per-Semester Trend */}
      <div className="adm-two-col">
        <section className="card">
          <div className="card-heading">
            <div><h2>Distribusi Nilai ({semester})</h2><p>6 rentang capaian &amp; ambang batas 70.</p></div>
          </div>
          <div style={{ padding: "0 16px 14px", display: "grid", gap: 8 }}>
            {model.buckets.map(b => {
              const pct = model.curTotal ? Math.round((b.count / model.curTotal) * 100) : 0;
              return (
                <div key={b.label} className="rom-progress">
                  <div className="rom-progress-head">
                    <span><strong>{b.label}</strong></span>
                    <span>{b.count} siswa ({pct}%)</span>
                  </div>
                  <div className="progress-track" style={{ height: 8 }}>
                    <span style={{ width: `${Math.round((b.count / maxBucket) * 100)}%`, background: b.color }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="card">
          <div className="card-heading">
            <div><h2>Tren per Semester &amp; PTS</h2><p>Perbandingan rerata lintas semester.</p></div>
          </div>
          <div style={{ padding: "0 16px 14px", display: "grid", gap: 10 }}>
            {model.semSeries.map(item => (
              <div key={item.semester} className="rom-progress">
                <div className="rom-progress-head">
                  <span><strong>{item.semester}</strong> · {item.count} siswa · ≥70: {item.masteryPct}%</span>
                  <strong>{item.average !== null ? scoreDisplay(item.average) : "—"}</strong>
                </div>
                <div className="progress-track" style={{ height: 9 }}>
                  <span style={{ width: `${item.average !== null ? Math.max(4, item.average) : 0}%`, background: item.average !== null && item.average >= 70 ? "var(--primary)" : "var(--amber)" }} />
                </div>
              </div>
            ))}
            {model.ptsAvg !== null && (
              <div className="pr-meta-strip" style={{ paddingTop: 6, borderTop: "1px solid var(--border)" }}>
                <span>Rerata PTS: <strong>{scoreDisplay(model.ptsAvg)}</strong> ({model.ptsCount} siswa)</span>
                {model.ptsDelta !== null && (
                  <span className={`adm-delta ${model.ptsDelta >= 0 ? "up" : "down"}`}>
                    Akhir vs PTS: {model.ptsDelta >= 0 ? "+" : ""}{scoreDisplay(model.ptsDelta)}
                  </span>
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Actionable Student Table with Specific Recommendation */}
      <section className="card">
        <div className="pts-toolbar">
          <div className="adm-seg" role="tablist" aria-label="Filter analisa siswa">
            <button type="button" role="tab" aria-selected={filter === "all"} className={filter === "all" ? "is-active" : ""} onClick={() => setFilter("all")}>Semua ({model.studentRows.length})</button>
            <button type="button" role="tab" aria-selected={filter === "weak"} className={filter === "weak" ? "is-active" : ""} onClick={() => setFilter("weak")}>&lt;70 ({model.weakCount})</button>
            <button type="button" role="tab" aria-selected={filter === "declining"} className={filter === "declining" ? "is-active" : ""} onClick={() => setFilter("declining")}>Turun ({model.decliningCount})</button>
            <button type="button" role="tab" aria-selected={filter === "top"} className={filter === "top" ? "is-active" : ""} onClick={() => setFilter("top")}>≥90 ({model.topCount})</button>
            <button type="button" role="tab" aria-selected={filter === "empty"} className={filter === "empty" ? "is-active" : ""} onClick={() => setFilter("empty")}>Kosong ({model.emptyCount})</button>
          </div>
        </div>

        <div className="stu-mobile-list">
          {filteredRows.map(r => (
            <article key={r.student.id} className="stu-card">
              <div className="rom-card-top">
                <div className="pts-student-head">
                  <strong>{r.student.name}</strong>
                  <small className="muted">PTS: {r.ptsScore !== null ? scoreDisplay(r.ptsScore) : "—"} · Akhir: {r.curScore !== null ? scoreDisplay(r.curScore) : "—"}</small>
                </div>
                <span className={`badge ${r.tone}`}>{r.note}</span>
              </div>
              <div className="stu-card-tags">
                {model.semesters.map(sem => (
                  <span key={sem} className="stu-dot-tag is-muted">{sem.replace("20", "")}: <strong>{r.scoresBySem[sem] !== null ? scoreDisplay(r.scoresBySem[sem]) : "—"}</strong></span>
                ))}
                {r.delta !== null && (
                  <span className={`adm-delta ${r.delta >= 0 ? "up" : "down"}`}>
                    {r.delta >= 0 ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
                    {r.delta >= 0 ? "+" : ""}{scoreDisplay(r.delta)}
                  </span>
                )}
              </div>
            </article>
          ))}
        </div>

        <div className="stu-desktop-table">
          <table className="stu-table">
            <thead>
              <tr>
                <th style={{ width: 42 }}>No</th>
                <th>Warga Belajar</th>
                <th style={{ textAlign: "center", width: 72 }}>PTS</th>
                {model.semesters.map(sem => (
                  <th key={sem} style={{ textAlign: "center" }}>{sem}</th>
                ))}
                <th style={{ textAlign: "center", width: 84 }}>Tren</th>
                <th style={{ width: 170 }}>Tindak Lanjut</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((r, idx) => (
                <tr key={r.student.id}>
                  <td className="stu-no">{idx + 1}</td>
                  <td>
                    <strong>{r.student.name}</strong>
                    <small className="cell-sub">{r.student.nisn || "—"}</small>
                  </td>
                  <td style={{ textAlign: "center" }}>
                    {r.ptsScore !== null ? <strong>{scoreDisplay(r.ptsScore)}</strong> : <span className="muted">—</span>}
                  </td>
                  {model.semesters.map(sem => (
                    <td key={sem} style={{ textAlign: "center" }}>
                      {r.scoresBySem[sem] !== null ? <strong>{scoreDisplay(r.scoresBySem[sem])}</strong> : <span className="muted">—</span>}
                    </td>
                  ))}
                  <td style={{ textAlign: "center" }}>
                    {r.delta !== null ? (
                      <span
                        className={`adm-delta ${r.delta >= 0 ? "up" : "down"}`}
                        title={r.deltaSource === "pts" ? "Perubahan nilai dari PTS ke Akhir Semester" : "Perubahan nilai dari semester sebelumnya"}
                      >
                        {r.delta >= 0 ? "+" : ""}{scoreDisplay(r.delta)}
                        {r.deltaSource === "pts" ? " (PTS)" : ""}
                      </span>
                    ) : <span className="muted">—</span>}
                  </td>
                  <td><span className={`badge ${r.tone}`}>{r.note}</span></td>
                </tr>
              ))}
              {filteredRows.length > 0 && (
                <tr style={{ background: "var(--surface-alt)", fontWeight: 700 }}>
                  <td colSpan={2} style={{ textAlign: "right", paddingRight: 12 }}>Rata-rata kelas</td>
                  <td style={{ textAlign: "center" }}>{model.ptsAvg !== null ? scoreDisplay(model.ptsAvg) : "—"}</td>
                  {model.semesters.map(sem => {
                    const st = model.semSeries.find(x => x.semester === sem);
                    return (
                      <td key={sem} style={{ textAlign: "center" }}>
                        {st?.average !== null && st?.average !== undefined ? scoreDisplay(st.average) : "—"}
                      </td>
                    );
                  })}
                  <td style={{ textAlign: "center" }}>
                    {model.semDelta !== null ? (
                      <span className={`adm-delta ${model.semDelta >= 0 ? "up" : "down"}`}>
                        {model.semDelta >= 0 ? "+" : ""}{scoreDisplay(model.semDelta)}
                      </span>
                    ) : "—"}
                  </td>
                  <td className="muted" style={{ fontSize: 11.5 }}>{model.curTotal}/{model.studentRows.length} terisi</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
