"use client";

export interface PackageMetric {
  program: string;
  students: number;
  classrooms: number;
  gradePct: number;
  published: number;
  publishedPct: number;
}

export function PackageComparisonChart({ items }: { items: PackageMetric[] }) {
  if (!items.length) return null;
  return (
    <div className="chart-stack" role="img" aria-label="Grafik perbandingan kelengkapan nilai dan penerbitan rapor per paket">
      {items.map(item => (
        <div className="chart-bar-row" key={item.program}>
          <div className="chart-bar-head">
            <span className="chart-bar-title">
              <span className={`package-dot package-${item.program}`}>{item.program}</span>
              <strong>Paket {item.program}</strong>
              <small>{item.students} warga · {item.classrooms} rombel</small>
            </span>
            <span className="chart-bar-nums">
              <span>Nilai {item.gradePct}%</span>
              <span>Terbit {item.published}/{item.students}</span>
            </span>
          </div>
          <svg viewBox="0 0 320 18" className="chart-svg-bar" aria-hidden="true">
            <rect x="0" y="1" width="320" height="6" rx="3" fill="var(--surface-alt)" stroke="var(--border)" strokeWidth="0.6" />
            <rect x="0" y="1" width={Math.max(item.gradePct ? 4 : 0, Math.round((item.gradePct / 100) * 320))} height="6" rx="3" fill="var(--primary)" />
            <rect x="0" y="11" width="320" height="6" rx="3" fill="var(--surface-alt)" stroke="var(--border)" strokeWidth="0.6" />
            <rect x="0" y="11" width={Math.max(item.publishedPct ? 4 : 0, Math.round((item.publishedPct / 100) * 320))} height="6" rx="3" fill="var(--green)" />
          </svg>
        </div>
      ))}
      <div className="chart-legend-inline">
        <span><i style={{ background: "var(--primary)" }} />Kelengkapan nilai</span>
        <span><i style={{ background: "var(--green)" }} />Rapor diterbitkan</span>
      </div>
    </div>
  );
}

export function ReportStatusDonut({ counts }: { counts: { published: number; reviewed: number; submitted: number; revision: number; draft: number } }) {
  const total = counts.published + counts.reviewed + counts.submitted + counts.revision + counts.draft;
  const segments = [
    { key: "published", label: "Terbit", value: counts.published, color: "var(--green)" },
    { key: "reviewed", label: "Siap terbit (lama)", value: counts.reviewed, color: "var(--primary)" },
    { key: "submitted", label: "Diproses (lama)", value: counts.submitted, color: "var(--amber)" },
    { key: "revision", label: "Revisi", value: counts.revision, color: "var(--purple)" },
    { key: "draft", label: "Belum terbit", value: counts.draft, color: "var(--border)" }
  ];
  const r = 42;
  const c = 2 * Math.PI * r;
  let offset = 0;
  const publishedPct = total ? Math.round((counts.published / total) * 100) : 0;

  return (
    <div className="donut-wrap">
      <div className="donut-svg-box">
        <svg viewBox="0 0 110 110" className="donut-svg" role="img" aria-label={`Status rapor: ${counts.published} terbit dari ${total} warga belajar`}>
          <circle cx="55" cy="55" r={r} fill="none" stroke="var(--surface-alt)" strokeWidth="14" />
          {total > 0 && segments.map(seg => {
            if (!seg.value) return null;
            const len = (seg.value / total) * c;
            const dashOffset = -offset;
            offset += len;
            return (
              <circle
                key={seg.key}
                cx="55"
                cy="55"
                r={r}
                fill="none"
                stroke={seg.color}
                strokeWidth="14"
                strokeDasharray={`${len} ${c - len}`}
                strokeDashoffset={dashOffset}
                transform="rotate(-90 55 55)"
              />
            );
          })}
          <text x="55" y="53" textAnchor="middle" className="donut-pct">{publishedPct}%</text>
          <text x="55" y="67" textAnchor="middle" className="donut-sub">{counts.published}/{total}</text>
        </svg>
      </div>
      <div className="donut-legend">
        {segments.map(seg => (
          <div key={seg.key} className="donut-legend-row">
            <span className="donut-dot" style={{ background: seg.color }} />
            <span className="donut-label">{seg.label}</span>
            <strong>{seg.value}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ScoreDistributionChart({ scores }: { scores: (number | null)[] }) {
  const valid = scores.filter((s): s is number => s !== null && Number.isFinite(s));
  const emptyCount = scores.length - valid.length;
  const buckets = [
    { label: "< 60", count: valid.filter(v => v < 60).length, color: "var(--amber)" },
    { label: "60–69", count: valid.filter(v => v >= 60 && v < 70).length, color: "var(--purple)" },
    { label: "70–79", count: valid.filter(v => v >= 70 && v < 80).length, color: "var(--blue)" },
    { label: "80–89", count: valid.filter(v => v >= 80 && v < 90).length, color: "var(--primary)" },
    { label: "90–100", count: valid.filter(v => v >= 90).length, color: "var(--green)" }
  ];
  const max = Math.max(1, ...buckets.map(b => b.count));
  const avg = valid.length ? (valid.reduce((a, b) => a + b, 0) / valid.length).toFixed(1) : "—";
  const min = valid.length ? Math.min(...valid) : null;
  const maxVal = valid.length ? Math.max(...valid) : null;

  return (
    <div className="dist-card">
      <div className="dist-stats">
        <div><span>Rata-rata</span><strong>{avg}</strong></div>
        <div><span>Rentang</span><strong>{min !== null && maxVal !== null ? `${min}–${maxVal}` : "—"}</strong></div>
        <div><span>Dinilai</span><strong>{valid.length}/{scores.length}</strong></div>
        <div><span>Kosong</span><strong>{emptyCount}</strong></div>
      </div>
      <svg viewBox="0 0 300 84" className="dist-svg" role="img" aria-label="Distribusi nilai akhir">
        {buckets.map((b, i) => {
          const x = 10 + i * 58;
          const h = Math.round((b.count / max) * 44);
          const y = 58 - h;
          return (
            <g key={b.label}>
              <rect x={x} y={14} width="42" height="44" rx="5" fill="var(--surface-alt)" />
              {b.count > 0 && <rect x={x} y={y} width="42" height={Math.max(4, h)} rx="5" fill={b.color} />}
              <text x={x + 21} y="11" textAnchor="middle" className="dist-count">{b.count}</text>
              <text x={x + 21} y="75" textAnchor="middle" className="dist-label">{b.label}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function AttendanceSummaryChart({ items }: { items: { sick: number; permitted: number; absent: number; rubricCount: number; noted: boolean }[] }) {
  const totalSick = items.reduce((n, i) => n + i.sick, 0);
  const totalPermitted = items.reduce((n, i) => n + i.permitted, 0);
  const totalAbsent = items.reduce((n, i) => n + i.absent, 0);
  const notedCount = items.filter(i => i.noted).length;
  const rubricFilled = items.filter(i => i.rubricCount > 0).length;
  const maxDays = Math.max(1, totalSick, totalPermitted, totalAbsent);

  const bars = [
    { label: "Sakit", value: totalSick, color: "var(--blue)" },
    { label: "Izin", value: totalPermitted, color: "var(--amber)" },
    { label: "Alpha", value: totalAbsent, color: "var(--purple)" }
  ];

  return (
    <div className="attendance-strip">
      <div className="attendance-bars" role="img" aria-label={`Rekap ketidakhadiran: ${totalSick} sakit, ${totalPermitted} izin, ${totalAbsent} tanpa keterangan`}>
        {bars.map(b => (
          <div className="attendance-bar-item" key={b.label}>
            <span>{b.label} <strong>{b.value} hr</strong></span>
            <svg viewBox="0 0 120 8" aria-hidden="true">
              <rect x="0" y="0" width="120" height="8" rx="4" fill="var(--surface-alt)" />
              <rect x="0" y="0" width={b.value ? Math.max(6, Math.round((b.value / maxDays) * 120)) : 0} height="8" rx="4" fill={b.color} />
            </svg>
          </div>
        ))}
      </div>
      <div className="attendance-meta">
        <span>Catatan lengkap: <strong>{notedCount}/{items.length}</strong></span>
        <span>Rubrik profil: <strong>{rubricFilled}/{items.length}</strong></span>
      </div>
    </div>
  );
}
