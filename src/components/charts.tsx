"use client";
import { useState } from "react";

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
            <rect x="0" y="11" width={Math.max(item.publishedPct ? 4 : 0, Math.round((item.publishedPct / 100) * 320))} height="6" rx="3" fill="var(--blue)" />
          </svg>
        </div>
      ))}
      <div className="chart-legend-inline">
        <span><i style={{ background: "var(--primary)" }} />Kelengkapan nilai</span>
        <span><i style={{ background: "var(--blue)" }} />Rapor diterbitkan</span>
      </div>
    </div>
  );
}

export function ReportStatusDonut({ counts }: { counts: { published: number; reviewed: number; submitted: number; revision: number; draft: number } }) {
  const total = counts.published + counts.reviewed + counts.submitted + counts.revision + counts.draft;
  const segments = [
    { key: "published", label: "Terbit", value: counts.published, color: "var(--blue)" },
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

/* ====== Upgraded Analytics Charts (Interactive SVG) ====== */

function calcStdDev(vals: number[], avg: number): number {
  if (vals.length < 2) return 0;
  const variance = vals.reduce((acc, v) => acc + (v - avg) ** 2, 0) / vals.length;
  return Math.round(Math.sqrt(variance) * 100) / 100;
}

function calcPercentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return Math.round((sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo)) * 10) / 10;
}

export function AnalyticsDistributionChart({
  scores,
  midtermScores
}: {
  scores: (number | null)[];
  midtermScores?: (number | null)[];
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const valid = scores.filter((s): s is number => s !== null && Number.isFinite(s)).sort((a, b) => a - b);
  const emptyCount = scores.length - valid.length;
  const buckets = [
    { label: "< 60", desc: "Perlu bimbingan intensif", count: valid.filter(v => v < 60).length, color: "#ef4444" },
    { label: "60–69", desc: "Perlu penguatan (< 70)", count: valid.filter(v => v >= 60 && v < 70).length, color: "#f59e0b" },
    { label: "70–74", desc: "Cukup (mulai tuntas)", count: valid.filter(v => v >= 70 && v < 75).length, color: "#3b82f6" },
    { label: "75–84", desc: "Baik", count: valid.filter(v => v >= 75 && v < 85).length, color: "#0284c7" },
    { label: "85–92", desc: "Sangat baik", count: valid.filter(v => v >= 85 && v < 93).length, color: "#14b8a6" },
    { label: "93–100", desc: "Istimewa", count: valid.filter(v => v >= 93).length, color: "#16a34a" }
  ];
  const maxCount = Math.max(1, ...buckets.map(b => b.count));
  const avg = valid.length ? Math.round((valid.reduce((a, b) => a + b, 0) / valid.length) * 100) / 100 : null;
  const median = valid.length ? calcPercentile(valid, 0.5) : null;
  const q1 = valid.length ? calcPercentile(valid, 0.25) : null;
  const q3 = valid.length ? calcPercentile(valid, 0.75) : null;
  const sd = avg !== null ? calcStdDev(valid, avg) : null;

  const validMid = (midtermScores || []).filter((s): s is number => s !== null && Number.isFinite(s));
  const midAvg = validMid.length ? Math.round((validMid.reduce((a, b) => a + b, 0) / validMid.length) * 100) / 100 : null;
  const deltaPts = avg !== null && midAvg !== null ? Math.round((avg - midAvg) * 100) / 100 : null;

  const activeBucket = hovered !== null ? buckets[hovered] : null;
  const activePct = activeBucket && valid.length ? Math.round((activeBucket.count / valid.length) * 1000) / 10 : 0;

  return (
    <div className="an-dist-wrap">
      <div className="an-stat-strip">
        <div className="an-stat-cell"><span>Rerata</span><strong>{avg !== null ? avg.toFixed(1) : "—"}</strong></div>
        <div className="an-stat-cell"><span>Median</span><strong>{median !== null ? median.toFixed(1) : "—"}</strong></div>
        <div className="an-stat-cell"><span>Simp. Baku</span><strong>{sd !== null ? sd.toFixed(1) : "—"}</strong></div>
        <div className="an-stat-cell"><span>Q1 – Q3</span><strong>{q1 !== null && q3 !== null ? `${q1}–${q3}` : "—"}</strong></div>
        <div className="an-stat-cell"><span>Dinilai</span><strong>{valid.length}/{scores.length}</strong></div>
        <div className="an-stat-cell"><span>Kosong</span><strong>{emptyCount}</strong></div>
      </div>

      <div className="an-hist-box">
        <div className="an-hist-tooltip" aria-live="polite">
          {activeBucket ? (
            <>
              <span className="an-dot" style={{ background: activeBucket.color }} />
              <strong>Rentang {activeBucket.label}</strong> ({activeBucket.desc}): <strong>{activeBucket.count}</strong> nilai ({activePct}%)
            </>
          ) : (
            <span className="muted">Arahkan kursor atau ketuk batang untuk melihat detail persentase tiap rentang nilai.</span>
          )}
        </div>
        <svg viewBox="0 0 384 124" className="an-hist-svg" role="img" aria-label="Histogram sebaran 6 rentang nilai rapor">
          {[0.25, 0.5, 0.75, 1].map(ratio => {
            const y = 92 - Math.round(ratio * 66);
            return <line key={ratio} x1="8" y1={y} x2="376" y2={y} stroke="var(--border)" strokeDasharray="3 3" strokeWidth="0.8" />;
          })}
          {/* Threshold line between 60-69 and 70-74 */}
          <line x1="130" y1="16" x2="130" y2="96" stroke="#f59e0b" strokeDasharray="4 3" strokeWidth="1.2" opacity="0.8" />
          <text x="134" y="24" fontSize="8.5" fontWeight="700" fill="#d97706">Batas 70</text>
          {buckets.map((b, i) => {
            const x = 14 + i * 60;
            const barW = 44;
            const h = b.count ? Math.max(5, Math.round((b.count / maxCount) * 66)) : 0;
            const y = 92 - h;
            const pct = valid.length ? Math.round((b.count / valid.length) * 100) : 0;
            const isActive = hovered === i;
            return (
              <g
                key={b.label}
                style={{ cursor: "pointer" }}
                onMouseEnter={() => setHovered(i)}
                onMouseLeave={() => setHovered(null)}
                onClick={() => setHovered(prev => prev === i ? null : i)}
              >
                <rect x={x} y={26} width={barW} height={66} rx="6" fill="var(--surface-alt)" opacity={isActive ? 0.95 : 0.55} />
                {h > 0 && (
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={h}
                    rx="6"
                    fill={b.color}
                    opacity={hovered !== null && !isActive ? 0.45 : 1}
                  />
                )}
                <text x={x + barW / 2} y={Math.max(14, y - 5)} textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--text)">
                  {b.count}
                </text>
                <text x={x + barW / 2} y="106" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="var(--text)">{b.label}</text>
                <text x={x + barW / 2} y="118" textAnchor="middle" fontSize="8.5" fill="var(--muted)">{pct}%</text>
              </g>
            );
          })}
        </svg>
      </div>

      {midAvg !== null && (
        <div className="an-pts-compare">
          <div className="an-pts-head">
            <strong>Perbandingan PTS vs Nilai Akhir</strong>
            {deltaPts !== null && (
              <span className={`badge ${deltaPts >= 0 ? "green" : "amber"}`}>
                {deltaPts >= 0 ? `+${deltaPts.toFixed(1)}` : deltaPts.toFixed(1)} poin
              </span>
            )}
          </div>
          <div className="an-pts-bars">
            <div className="an-pts-row">
              <span>Rerata PTS ({validMid.length})</span>
              <div className="an-bar-track"><span style={{ width: `${Math.min(100, midAvg)}%`, background: "#6366f1" }} /></div>
              <strong>{midAvg.toFixed(1)}</strong>
            </div>
            <div className="an-pts-row">
              <span>Rerata Akhir ({valid.length})</span>
              <div className="an-bar-track"><span style={{ width: `${Math.min(100, avg ?? 0)}%`, background: "var(--primary)" }} /></div>
              <strong>{avg !== null ? avg.toFixed(1) : "—"}</strong>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function HorizontalCompareChart({
  items,
  threshold = 70,
  onSelect,
  emptyText = "Belum ada data untuk dibandingkan."
}: {
  items: { id: string; label: string; sub?: string; value: number | null; fillPct?: number; meta?: string }[];
  threshold?: number;
  onSelect?: (id: string) => void;
  emptyText?: string;
}) {
  if (!items.length) return <p className="muted padded" style={{ margin: 0 }}>{emptyText}</p>;
  return (
    <div className="an-compare-list">
      {items.map(item => {
        const score = item.value;
        const barWidth = score !== null ? Math.max(4, Math.min(100, score)) : (item.fillPct ?? 0);
        const barColor = score === null
          ? "var(--border)"
          : score >= 85
            ? "#16a34a"
            : score >= threshold
              ? "var(--primary)"
              : "#f59e0b";
        return (
          <div key={item.id} className="an-compare-row">
            <div className="an-compare-head">
              {onSelect ? (
                <button type="button" className="text-button an-compare-btn" onClick={() => onSelect(item.id)}>
                  <strong>{item.label}</strong>
                  {item.sub && <span className="muted"> · {item.sub}</span>}
                </button>
              ) : (
                <span className="an-compare-btn">
                  <strong>{item.label}</strong>
                  {item.sub && <span className="muted"> · {item.sub}</span>}
                </span>
              )}
              <span className="an-compare-nums">
                {item.meta && <small className="muted">{item.meta}</small>}
                <strong className={score !== null && score < threshold ? "score-low" : ""}>
                  {score !== null ? score.toFixed(1) : "—"}
                </strong>
              </span>
            </div>
            <div className="an-compare-track">
              <span className="an-compare-fill" style={{ width: `${barWidth}%`, background: barColor }} />
              <i className="an-threshold-mark" style={{ left: `${threshold}%` }} title={`Ambang batas ${threshold}`} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function DimensionRadarChart({
  items
}: {
  items: { label: string; shortLabel: string; value: number; count: number }[];
}) {
  const n = items.length;
  if (n < 3) return null;
  const cx = 130;
  const cy = 112;
  const maxR = 76;
  const levels = [1, 2, 3, 4];

  const pointAt = (index: number, ratio: number) => {
    const angle = (Math.PI * 2 * index) / n - Math.PI / 2;
    return {
      x: cx + Math.cos(angle) * maxR * ratio,
      y: cy + Math.sin(angle) * maxR * ratio
    };
  };

  const dataPoints = items.map((it, i) => pointAt(i, Math.max(0, Math.min(4, it.value)) / 4));
  const polygonPath = dataPoints.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ") + " Z";
  const hasAny = items.some(it => it.count > 0);

  return (
    <div className="an-radar-wrap">
      <svg viewBox="0 0 260 224" className="an-radar-svg" role="img" aria-label="Grafik radar 8 Dimensi Profil Lulusan">
        {levels.map(lv => {
          const pts = items.map((_, i) => pointAt(i, lv / 4));
          const d = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ") + " Z";
          return <path key={lv} d={d} fill="none" stroke="var(--border)" strokeWidth="0.8" />;
        })}
        {items.map((it, i) => {
          const outer = pointAt(i, 1);
          const labelPos = pointAt(i, 1.24);
          const anchor = Math.abs(labelPos.x - cx) < 10 ? "middle" : labelPos.x > cx ? "start" : "end";
          return (
            <g key={it.label}>
              <line x1={cx} y1={cy} x2={outer.x} y2={outer.y} stroke="var(--border)" strokeWidth="0.8" />
              <text x={labelPos.x} y={labelPos.y + 3} textAnchor={anchor} fontSize="8.8" fontWeight="600" fill="var(--muted)">
                {it.shortLabel}
              </text>
            </g>
          );
        })}
        {hasAny && (
          <>
            <path d={polygonPath} fill="rgba(20, 184, 166, 0.22)" stroke="#0d9488" strokeWidth="2" />
            {dataPoints.map((p, i) => (
              <circle key={i} cx={p.x} cy={p.y} r="3.4" fill="#0d9488" stroke="var(--surface)" strokeWidth="1.5" />
            ))}
          </>
        )}
      </svg>
      <div className="an-radar-legend">
        {items.map(it => (
          <div key={it.label} className="an-radar-row">
            <span title={it.label}>{it.label}</span>
            <strong>{it.count > 0 ? `${it.value.toFixed(1)}/4` : "—"}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

export function StackedRatioBar({
  segments,
  showLegend = true
}: {
  segments: { label: string; value: number; color: string }[];
  showLegend?: boolean;
}) {
  const total = segments.reduce((n, s) => n + s.value, 0);
  return (
    <div className="an-stacked-wrap">
      <div className="an-stacked-bar" role="img" aria-label={segments.map(s => `${s.label} ${s.value}`).join(", ")}>
        {total > 0 ? (
          segments.map(s => {
            if (!s.value) return null;
            const pct = (s.value / total) * 100;
            return <span key={s.label} style={{ width: `${pct}%`, background: s.color }} title={`${s.label}: ${s.value} (${Math.round(pct)}%)`} />;
          })
        ) : (
          <span style={{ width: "100%", background: "var(--surface-alt)" }} />
        )}
      </div>
      {showLegend && (
        <div className="an-stacked-legend">
          {segments.map(s => (
            <span key={s.label}>
              <i style={{ background: s.color }} />
              {s.label}: <strong>{s.value}</strong>
              {total > 0 && <small className="muted"> ({Math.round((s.value / total) * 100)}%)</small>}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
