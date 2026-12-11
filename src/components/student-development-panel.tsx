"use client";
import { useMemo, useState } from "react";
import { TrendingDown, TrendingUp, UserRound } from "lucide-react";
import type { Boot } from "@/lib/types";
import { isEvenSemester, recommendPromotion, scoreDisplay } from "@/lib/domain";

function avg(values: Array<number | null | undefined>) {
  const nums = values.filter((v): v is number => typeof v === "number");
  if (!nums.length) return null;
  return Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 100) / 100;
}

export function StudentDevelopmentPanel({ data }: { data: Boot }) {
  const [classroomId, setClassroomId] = useState(data.classrooms[0]?.id || "");
  const students = data.students.filter(s => !classroomId || s.classroomId === classroomId).sort((a,b)=>a.name.localeCompare(b.name,"id"));
  const [studentId, setStudentId] = useState(students[0]?.id || "");
  const selectedStudentId = students.some(s => s.id === studentId) ? studentId : (students[0]?.id || "");
  const student = data.students.find(s => s.id === selectedStudentId);
  const classroom = data.classrooms.find(c => c.id === (student?.classroomId || classroomId));

  const reports = useMemo(() => data.reports
    .filter(r => r.studentId === selectedStudentId && r.status === "PUBLISHED")
    .sort((a,b)=>a.semester.localeCompare(b.semester,"id") || a.revision - b.revision)
    .reduce((acc, r) => { acc.set(r.semester, r); return acc; }, new Map<string, typeof data.reports[number]>()),
  [data.reports, selectedStudentId]);
  const history = [...reports.values()];
  const points = history.map(r => ({ semester: r.semester, average: avg(r.snapshot.grades.map(g => g.score)), report: r }));

  const subjectNames = [...new Set(history.flatMap(r => r.snapshot.grades.map(g => (g.subject.reportName || g.subject.name).trim() || g.subject.name)))];
  const recommendation = recommendPromotion(points.map(p => ({ semester: p.semester, average: p.average })), classroom?.level);
  const latest = history[history.length - 1];
  const attendance = history.map(r => ({ semester: r.semester, sick: r.snapshot.homeroom.sick, permitted: r.snapshot.homeroom.permitted, absent: r.snapshot.homeroom.absent }));
  const width = 720;
  const height = 260;
  const pad = { l: 42, r: 20, t: 20, b: 42 };
  const innerW = width - pad.l - pad.r;
  const innerH = height - pad.t - pad.b;
  const xPos = (i: number) => pad.l + (points.length <= 1 ? innerW / 2 : (i * innerW) / (points.length - 1));
  const yPos = (v: number) => pad.t + innerH - (Math.max(0, Math.min(100, v)) / 100) * innerH;
  const line = points.map((p, i) => `${i === 0 ? "M" : "L"} ${xPos(i).toFixed(1)} ${yPos(p.average ?? 0).toFixed(1)}`).join(" ");

  return <section className="card">
    <div className="card-heading">
      <div>
        <h2>Perkembangan Nilai Siswa</h2>
        <p>Grafik lintas semester, perbandingan mapel, dan rekomendasi kenaikan/kelulusan berdasarkan tren nilai.</p>
      </div>
      <div className="button-group">
        <select className="input" value={classroomId} onChange={e => { setClassroomId(e.target.value); setStudentId(""); }}>
          <option value="">Semua rombel</option>
          {data.classrooms.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select className="input" value={selectedStudentId} onChange={e => setStudentId(e.target.value)}>
          {students.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>
    </div>

    {!student ? <p className="muted">Pilih warga belajar untuk melihat perkembangan nilai.</p> : <>
      <div className="metrics" style={{ marginBottom: 16 }}>
        <div className="metric"><span className="metric-label">Rata-rata terakhir</span><strong className="metric-value">{scoreDisplay(recommendation.last)}</strong><span className="metric-sub">{latest?.semester || "Belum ada rapor terbit"}</span></div>
        <div className="metric"><span className="metric-label">Tren</span><strong className="metric-value" style={{ display: "flex", gap: 8, alignItems: "center" }}>{recommendation.trend === null ? "—" : <>{recommendation.trend >= 0 ? <TrendingUp size={18} /> : <TrendingDown size={18} />}{recommendation.trend > 0 ? "+" : ""}{scoreDisplay(recommendation.trend)}</>}</strong><span className="metric-sub">Dibanding semester sebelumnya</span></div>
        <div className="metric"><span className="metric-label">Rekomendasi sistem</span><strong className="metric-value"><span className={`badge ${recommendation.tone}`}>{recommendation.label}</span></strong><span className="metric-sub">{recommendation.final ? "Keputusan akhir semester" : "Keputusan kenaikan kelas"}</span></div>
        <div className="metric"><span className="metric-label">Semester genap</span><strong className="metric-value">{isEvenSemester(data.institution.semester) ? "Ya" : "Bukan"}</strong><span className="metric-sub">Keputusan: {recommendation.final ? "Lulus/Belum Lulus" : "Naik/Tinggal Kelas"}</span></div>
      </div>

      <div className={`alert ${recommendation.tone === "green" ? "success" : recommendation.tone === "red" ? "danger" : ""}`} style={{ marginBottom: 16 }}>
        <strong>Rekomendasi:</strong> {recommendation.reason} Keputusan akhir tetap ditetapkan wali kelas/kepala PKBM pada catatan wali.
      </div>

      {points.length ? <div className="chart-wrap" style={{ overflowX: "auto" }}>
        <svg viewBox={`0 0 ${width} ${height}`} style={{ width: "100%", minWidth: 420, height: "auto", display: "block" }}>
          {[0,25,50,75,100].map(v => <g key={v}><line x1={pad.l} y1={yPos(v)} x2={width-pad.r} y2={yPos(v)} stroke="var(--border)" /><text x={pad.l-8} y={yPos(v)+4} textAnchor="end" fontSize="10" fill="var(--muted)">{v}</text></g>)}
          {points.length > 1 && <path d={line} fill="none" stroke="var(--accent)" strokeWidth="2.5" />}
          {points.map((p, i) => <g key={p.semester}><circle cx={xPos(i)} cy={yPos(p.average ?? 0)} r="4" fill="var(--accent)" /><text x={xPos(i)} y={yPos((p.average ?? 0)) - 10} textAnchor="middle" fontSize="11" fill="var(--text)">{scoreDisplay(p.average)}</text><text x={xPos(i)} y={height-10} textAnchor="middle" fontSize="10" fill="var(--muted)">{p.semester.replace("Tahun Ajaran ","").replace("Semester ","")}</text></g>)}
        </svg>
      </div> : <div className="empty"><div className="empty-icon"><UserRound size={24} /></div><h3>Belum ada riwayat rapor terbit</h3><p>Terbitkan rapor semester ini dan semester berikutnya agar grafik perkembangan muncul.</p></div>}

      {history.length > 0 && <div className="table-wrap" style={{ marginTop: 16 }}>
        <table className="data-table">
          <thead><tr><th>Mata pelajaran</th>{history.map(r => <th key={r.id}>{r.semester}</th>)}<th>Tren</th></tr></thead>
          <tbody>
            {subjectNames.map(name => {
              const values = history.map(r => r.snapshot.grades.find(g => ((g.subject.reportName || g.subject.name).trim() || g.subject.name) === name)?.score ?? null);
              const last = [...values].reverse().find(v => v !== null) ?? null;
              const prev = values.filter(v => v !== null).slice(-2);
              const trend = prev.length === 2 ? (prev[1]! - prev[0]!) : null;
              return <tr key={name}><td>{name}</td>{values.map((v, i) => <td key={i}>{scoreDisplay(v)}</td>)}<td>{trend === null ? "—" : <span className={`badge ${trend >= 0 ? "green" : "amber"}`}>{trend > 0 ? "+" : ""}{scoreDisplay(trend)}</span>}</td></tr>;
            })}
            <tr className="summary-row"><td><strong>Rata-rata</strong></td>{points.map(p => <td key={p.semester}><strong>{scoreDisplay(p.average)}</strong></td>)}<td><strong>{recommendation.trend === null ? "—" : `${recommendation.trend > 0 ? "+" : ""}${scoreDisplay(recommendation.trend)}`}</strong></td></tr>
          </tbody>
        </table>
      </div>}

      {attendance.length > 0 && <div className="table-wrap" style={{ marginTop: 16 }}>
        <table className="data-table">
          <thead><tr><th>Semester</th><th>Sakit</th><th>Izin</th><th>Alpha</th><th>Keputusan</th></tr></thead>
          <tbody>{attendance.map((a, i) => <tr key={a.semester}><td>{a.semester}</td><td>{a.sick}</td><td>{a.permitted}</td><td>{a.absent}</td><td>{history[i]?.snapshot.homeroom.decision || <span className="muted">Belum ditetapkan</span>}</td></tr>)}</tbody>
        </table>
      </div>}
    </>}
  </section>;
}
