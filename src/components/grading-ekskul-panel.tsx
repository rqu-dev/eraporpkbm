"use client";
import { useEffect, useState } from "react";
import { Award, Check, Lock, Plus, Search, Trash2, X } from "lucide-react";
import type { Boot } from "@/lib/types";

export function GradingEkskulPanel({
  data,
  busy,
  onAct,
  mode = "both"
}: {
  data: Boot;
  busy: boolean;
  onAct: (payload: Record<string, unknown>, message?: string) => Promise<boolean>;
  mode?: "both" | "grading" | "ekskul";
}) {
  const showGrading = mode === "both" || mode === "grading";
  const showEkskul = mode === "both" || mode === "ekskul";
  const isAdminOnly = data.user.role === "admin";
  const activeClasses = data.classrooms.filter(c => c.semester === data.institution.semester);
  const [lockGlobal, setLockGlobal] = useState(Boolean(data.gradingLock?.locked));
  const [openDate, setOpenDate] = useState(data.gradingLock?.openDate || "");
  const [closeDate, setCloseDate] = useState(data.gradingLock?.closeDate || data.gradingLock?.lockDate || "");
  const [lockNote, setLockNote] = useState(data.gradingLock?.note || "");
  const [lockedClassIds, setLockedClassIds] = useState<string[]>(data.gradingLock?.lockedClassIds || []);

  useEffect(() => {
    setLockGlobal(Boolean(data.gradingLock?.locked));
    setOpenDate(data.gradingLock?.openDate || "");
    setCloseDate(data.gradingLock?.closeDate || data.gradingLock?.lockDate || "");
    setLockNote(data.gradingLock?.note || "");
    setLockedClassIds(data.gradingLock?.lockedClassIds || []);
  }, [
    data.gradingLock?.locked,
    data.gradingLock?.openDate,
    data.gradingLock?.closeDate,
    data.gradingLock?.lockDate,
    data.gradingLock?.note,
    JSON.stringify(data.gradingLock?.lockedClassIds || [])
  ]);

  const ekskulList = data.extracurricularCatalog || [];
  const ekskulAssignments = data.extracurricularAssignments || [];
  const semesterAssignments = ekskulAssignments.filter(a => a.semester === data.institution.semester);
  const [coachUserId, setCoachUserId] = useState("");
  const [coachActivity, setCoachActivity] = useState("");
  const [ekskulFilter, setEkskulFilter] = useState("");
  const [ekskulSourceFilter, setEkskulSourceFilter] = useState<"" | "dapodik" | "local">("");
  const [ekskulClassFilter, setEkskulClassFilter] = useState("");
  const [ekskulSearch, setEkskulSearch] = useState("");
  const [ekskulPage, setEkskulPage] = useState(1);
  const [ekskulPageSize, setEkskulPageSize] = useState(15);
  const [showCoachModal, setShowCoachModal] = useState(false);

  const normalizePredicate = (v: string) => {
    const low = v.trim().toLowerCase();
    if (!low) return "";
    if (low === "sangat baik" || low === "sb") return "Sangat Baik";
    if (low === "baik" || low === "b") return "Baik";
    if (low === "cukup" || low === "c") return "Cukup";
    if (low === "kurang" || low === "k") return "Kurang";
    return v.trim();
  };

  // Normalisasi nama kegiatan agar variasi ejaan & predikat dalam kurung disatukan
  function parseActivityNameAndRating(raw: string): { name: string; rating: string } {
    let cleaned = String(raw || "").trim().replace(/\s+/g, " ");
    let rating = "";
    const paren = cleaned.match(/\((Sangat Baik|Baik|Cukup|Kurang|SB|B|C|K)\)\s*$/i);
    if (paren) {
      const r = paren[1].toLowerCase();
      rating = r === "sb" || r === "sangat baik" ? "Sangat Baik"
        : r === "b" || r === "baik" ? "Baik"
          : r === "c" || r === "cukup" ? "Cukup"
            : "Kurang";
      cleaned = cleaned.slice(0, paren.index).trim();
    }
    return { name: cleaned, rating };
  }

  function activityKey(raw: string): string {
    return parseActivityNameAndRating(raw).name
      .toLowerCase()
      .replace(/['’`\-_]/g, "")
      .replace(/\btahfidz?\b|\btahfiz\b/g, "tahfiz")
      .replace(/\bquran\b/g, "quran")
      .replace(/\s+/g, "")
      .trim();
  }

  function prettyCanonicalName(raw: string): string {
    const { name } = parseActivityNameAndRating(raw);
    if (/sepak\s*bola/i.test(name)) return "Sepak Bola";
    if (/tahfi[dz]+.*quran|tahfi[dz]+.*qur['’]an/i.test(name)) return "Tahfiz Qur'an";
    return name;
  }

  // Petakan nama kanonik: prioritaskan ejaan dari Dapodik bila cocok
  const dapodikKeyMap = new Map<string, string>();
  for (const d of ekskulList) {
    const k = activityKey(d);
    if (k && !dapodikKeyMap.has(k)) dapodikKeyMap.set(k, parseActivityNameAndRating(d).name);
  }
  const canonicalize = (raw: string): { key: string; name: string; source: "dapodik" | "local"; parsedRating: string } => {
    const { name, rating } = parseActivityNameAndRating(raw);
    const key = activityKey(name);
    const dapodikName = dapodikKeyMap.get(key);
    if (dapodikName) {
      return { key, name: dapodikName, source: "dapodik", parsedRating: rating };
    }
    return { key, name: prettyCanonicalName(name), source: "local", parsedRating: rating };
  };

  // Hubungkan seluruh data ekstrakurikuler yang sudah diinput wali kelas (terstruktur maupun teks)
  const studentById = new Map(data.students.map(s => [s.id, s]));
  const classById = new Map(activeClasses.map(c => [c.id, c]));
  const homeroomEntries: {
    key: string;
    studentId: string;
    studentName: string;
    classroomId: string;
    classroomName: string;
    program: string;
    activityKey: string;
    activity: string;
    source: "dapodik" | "local";
    predicate: string;
    description: string;
  }[] = [];
  for (const hr of data.homeroom) {
    if (hr.semester !== data.institution.semester) continue;
    const st = studentById.get(hr.studentId);
    const cls = st ? classById.get(st.classroomId) : undefined;
    if (!st || !cls) continue;
    if (Array.isArray(hr.activities) && hr.activities.length > 0) {
      hr.activities.forEach((act, idx) => {
        const rawName = String(act.name || "").trim();
        if (!rawName) return;
        const c = canonicalize(rawName);
        homeroomEntries.push({
          key: `${hr.id}-a-${idx}`,
          studentId: st.id,
          studentName: st.name,
          classroomId: cls.id,
          classroomName: cls.name,
          program: cls.program,
          activityKey: c.key,
          activity: c.name,
          source: c.source,
          predicate: String(act.rating || c.parsedRating || "").trim(),
          description: String(act.description || "").trim()
        });
      });
    } else if (hr.extracurricular?.trim()) {
      const rawLines = hr.extracurricular.split(/\r?\n|;/).map(v => v.trim()).filter(Boolean);
      rawLines.forEach((line, idx) => {
        const [rawName, ...rest] = line.split(/[:—–-]/);
        const rawTrim = (rawName || line).trim();
        if (!rawTrim) return;
        const c = canonicalize(rawTrim);
        homeroomEntries.push({
          key: `${hr.id}-t-${idx}`,
          studentId: st.id,
          studentName: st.name,
          classroomId: cls.id,
          classroomName: cls.name,
          program: cls.program,
          activityKey: c.key,
          activity: c.name,
          source: c.source,
          predicate: c.parsedRating,
          description: rest.join(" - ").trim()
        });
      });
    }
  }
  homeroomEntries.sort((a, b) => a.activity.localeCompare(b.activity, "id") || a.studentName.localeCompare(b.studentName, "id"));

  // Gabungkan & pisahkan daftar unik Dapodik vs Lokal
  const dapodikActivities = [...new Set([...dapodikKeyMap.values()])].sort((a, b) => a.localeCompare(b, "id"));
  const localKeyMap = new Map<string, string>();
  for (const e of homeroomEntries) {
    if (e.source === "local" && e.activityKey && !localKeyMap.has(e.activityKey)) {
      localKeyMap.set(e.activityKey, e.activity);
    }
  }
  const localActivities = [...localKeyMap.values()].sort((a, b) => a.localeCompare(b, "id"));
  const allActivityNames = [...dapodikActivities, ...localActivities];

  const qEkskul = ekskulSearch.trim().toLowerCase();
  const filteredEntries = homeroomEntries.filter(e =>
    (!ekskulFilter || e.activity === ekskulFilter) &&
    (!ekskulSourceFilter || e.source === ekskulSourceFilter) &&
    (!ekskulClassFilter || e.classroomId === ekskulClassFilter) &&
    (!qEkskul || `${e.studentName} ${e.activity} ${e.classroomName} ${e.description}`.toLowerCase().includes(qEkskul))
  );
  const uniqueStudentsInEntries = new Set(filteredEntries.map(e => e.studentId)).size;
  const totalEkskulPages = Math.max(1, Math.ceil(filteredEntries.length / ekskulPageSize));
  const safeEkskulPage = Math.min(ekskulPage, totalEkskulPages);
  const pagedEntries = filteredEntries.slice((safeEkskulPage - 1) * ekskulPageSize, safeEkskulPage * ekskulPageSize);

  return (
    <div className="stack">
      {showGrading && isAdminOnly && (
        <section className="card">
          <div className="card-heading">
            <div>
              <h2>Buka / Tutup Periode Input Nilai</h2>
              <p>Mengatur input nilai, skor asesmen, impor nilai, dan hapus nilai. Tujuan Pembelajaran tetap dapat disunting oleh administrator dan pengampu mapel.</p>
            </div>
            <span className={`badge ${lockGlobal ? "amber" : "green"}`}>
              {lockGlobal ? "Input nilai ditutup" : (openDate || closeDate) ? `Jadwal ${openDate || "?"} s.d. ${closeDate || "?"}` : "Terbuka"}
            </span>
          </div>
          <form
            className="form-panel stack"
            style={{ gap: 14 }}
            onSubmit={e => {
              e.preventDefault();
              void onAct(
                { action: "save-grading-lock", lock: { locked: lockGlobal, openDate, closeDate, lockDate: closeDate, lockedClassIds, note: lockNote } },
                lockGlobal ? "Periode input nilai ditutup untuk seluruh rombel." : "Pengaturan jadwal input nilai disimpan."
              );
            }}
          >
            <div className="form-grid">
              <label>
                Status Input Nilai Global
                <select value={lockGlobal ? "locked" : "open"} onChange={e => setLockGlobal(e.target.value === "locked")}>
                  <option value="open">Terbuka (mengikuti jadwal/rombel)</option>
                  <option value="locked">Tutup / Kunci Semua Rombel</option>
                </select>
              </label>
              <label>
                Mulai Buka (opsional)
                <input type="date" value={openDate} onChange={e => setOpenDate(e.target.value)} />
                <small>Sebelum tanggal ini (WIB), input nilai non-admin terkunci.</small>
              </label>
              <label>
                Batas Tutup (opsional)
                <input type="date" value={closeDate} onChange={e => setCloseDate(e.target.value)} />
                <small>Setelah tanggal ini (WIB), input nilai non-admin terkunci.</small>
              </label>
              <label className="full-width">
                Pesan Pemberitahuan Saat Terkunci (opsional)
                <input value={lockNote} onChange={e => setLockNote(e.target.value)} placeholder="Contoh: Periode input nilai semester Ganjil telah ditutup untuk proses cetak rapor." />
              </label>
            </div>

            {!lockGlobal && activeClasses.length > 0 && (
              <div>
                <strong style={{ display: "block", fontSize: 12, marginBottom: 8 }}>Kunci Rombel Tertentu (opsional):</strong>
                <div className="button-group" style={{ flexWrap: "wrap" }}>
                  {activeClasses.map(c => {
                    const checked = lockedClassIds.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        className={`button tiny ${checked ? "primary" : "secondary"}`}
                        onClick={() => setLockedClassIds(prev => checked ? prev.filter(id => id !== c.id) : [...prev, c.id])}
                      >
                        {checked ? <Lock size={12} /> : null}{c.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="form-actions">
              <button type="submit" className="button primary" disabled={busy}>
                <Check size={15} />Simpan Pengaturan Jadwal
              </button>
            </div>
          </form>
        </section>
      )}

      {showEkskul && (
        <section className="card" style={{ overflow: "hidden" }}>
          <div className="card-heading" style={{ flexWrap: "wrap", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <h2 style={{ margin: 0 }}>Ekstrakurikuler</h2>
              <span className="badge blue">{filteredEntries.length} entri · {uniqueStudentsInEntries} warga</span>
              <span className="badge neutral">Dapodik: {dapodikActivities.length}</span>
              <span className="badge neutral">Lokal: {localActivities.length}</span>
            </div>
            {isAdminOnly && (
              <button
                type="button"
                className="button tiny primary"
                disabled={!allActivityNames.length}
                onClick={() => setShowCoachModal(true)}
              >
                <Plus size={13} />Pembina
              </button>
            )}
          </div>

          {/* Active Coach Assignment Chips (only shown when assigned) */}
          {semesterAssignments.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, padding: "0 16px 10px" }}>
              {semesterAssignments.map(a => {
                const u = data.users.find(x => x.id === a.userId);
                return (
                  <span key={a.id} className="badge neutral" style={{ padding: "4px 8px", gap: 6, alignItems: "center" }}>
                    <Award size={11} />
                    <strong>{u?.name || "Akun"}</strong>
                    <span>· {a.activity}</span>
                    {isAdminOnly && (
                      <button
                        type="button"
                        aria-label="Hapus pembina"
                        disabled={busy}
                        style={{ border: 0, background: "transparent", padding: 0, cursor: "pointer", display: "inline-flex", color: "inherit" }}
                        onClick={() => void onAct({ action: "delete", kind: "extracurricularAssignments", id: a.id }, "Penugasan pembina dihapus.")}
                      >
                        <X size={12} />
                      </button>
                    )}
                  </span>
                );
              })}
            </div>
          )}

          {/* Compact single-row filter bar */}
          <div className="stu-toolbar is-inline" style={{ borderTop: "1px solid var(--border)" }}>
            <div className="stu-search">
              <Search size={14} aria-hidden="true" />
              <input
                aria-label="Cari warga belajar atau kegiatan"
                value={ekskulSearch}
                onChange={e => { setEkskulSearch(e.target.value); setEkskulPage(1); }}
                placeholder="Cari nama, kegiatan, keterangan…"
              />
              {ekskulSearch && (
                <button type="button" className="stu-clear-btn" aria-label="Hapus pencarian" onClick={() => { setEkskulSearch(""); setEkskulPage(1); }}>
                  <X size={12} />
                </button>
              )}
            </div>
            <div className="stu-filters-inline">
              <select aria-label="Filter sumber" value={ekskulSourceFilter} onChange={e => { setEkskulSourceFilter(e.target.value as "" | "dapodik" | "local"); setEkskulPage(1); }}>
                <option value="">Semua sumber</option>
                <option value="dapodik">Dapodik ({dapodikActivities.length})</option>
                <option value="local">Lokal ({localActivities.length})</option>
              </select>
              {allActivityNames.length > 0 && (
                <select aria-label="Filter kegiatan" value={ekskulFilter} onChange={e => { setEkskulFilter(e.target.value); setEkskulPage(1); }}>
                  <option value="">Semua kegiatan</option>
                  {dapodikActivities.length > 0 && (
                    <optgroup label="Dapodik">
                      {dapodikActivities.map(name => <option key={`fd-${name}`} value={name}>{name}</option>)}
                    </optgroup>
                  )}
                  {localActivities.length > 0 && (
                    <optgroup label="Lokal">
                      {localActivities.map(name => <option key={`fl-${name}`} value={name}>{name}</option>)}
                    </optgroup>
                  )}
                </select>
              )}
              {activeClasses.length > 1 && (
                <select aria-label="Filter rombel" value={ekskulClassFilter} onChange={e => { setEkskulClassFilter(e.target.value); setEkskulPage(1); }}>
                  <option value="">Semua rombel</option>
                  {activeClasses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              )}
            </div>
          </div>

          <div className="table-scroll">
            <table className="stu-table">
              <thead>
                <tr>
                  <th>Warga Belajar</th>
                  <th style={{ width: 170 }}>Rombel</th>
                  <th style={{ width: 190 }}>Kegiatan</th>
                  <th style={{ width: 118 }}>Predikat</th>
                  <th>Keterangan</th>
                </tr>
              </thead>
              <tbody>
                {pagedEntries.map(row => {
                  const pred = normalizePredicate(row.predicate);
                  const predTone = pred === "Sangat Baik" ? "blue" : pred === "Baik" ? "green" : pred === "Cukup" ? "amber" : "neutral";
                  return (
                    <tr key={row.key}>
                      <td style={{ padding: "8px 12px" }}><strong>{row.studentName}</strong></td>
                      <td style={{ padding: "8px 12px" }}>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                          <span>{row.classroomName}</span>
                          <span className={`adm-pkg-chip pkg-${row.program.toLowerCase()}`}>Paket {row.program}</span>
                        </div>
                      </td>
                      <td style={{ padding: "8px 12px" }}>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                          <strong>{row.activity}</strong>
                          <span className={`badge ${row.source === "dapodik" ? "blue" : "neutral"}`} style={{ fontSize: 10 }}>
                            {row.source === "dapodik" ? "Dapodik" : "Lokal"}
                          </span>
                        </div>
                      </td>
                      <td style={{ padding: "8px 12px" }}>
                        {pred ? <span className={`badge ${predTone}`}>{pred}</span> : <span className="muted">—</span>}
                      </td>
                      <td style={{ padding: "8px 12px" }} className="muted">{row.description || "—"}</td>
                    </tr>
                  );
                })}
                {!pagedEntries.length && (
                  <tr>
                    <td colSpan={5} className="muted" style={{ padding: 18, textAlign: "center" }}>
                      Belum ada data ekstrakurikuler pada filter ini.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {filteredEntries.length > ekskulPageSize && (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, padding: "8px 14px", borderTop: "1px solid var(--border)", fontSize: 12 }}>
              <span className="muted">
                Menampilkan {(safeEkskulPage - 1) * ekskulPageSize + 1}–{Math.min(safeEkskulPage * ekskulPageSize, filteredEntries.length)} dari {filteredEntries.length} entri
              </span>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <select className="users-size-select" aria-label="Jumlah baris" value={ekskulPageSize} onChange={e => { setEkskulPageSize(Number(e.target.value) || 15); setEkskulPage(1); }}>
                  <option value={15}>15</option>
                  <option value={30}>30</option>
                  <option value={50}>50</option>
                </select>
                <button type="button" className="button tiny secondary" disabled={safeEkskulPage <= 1} onClick={() => setEkskulPage(p => Math.max(1, p - 1))}>←</button>
                <span style={{ fontWeight: 600, minWidth: 44, textAlign: "center" }}>{safeEkskulPage}/{totalEkskulPages}</span>
                <button type="button" className="button tiny secondary" disabled={safeEkskulPage >= totalEkskulPages} onClick={() => setEkskulPage(p => Math.min(totalEkskulPages, p + 1))}>→</button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Popup Modal: Penugasan Pembina Ekstrakurikuler */}
      {showCoachModal && isAdminOnly && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="coach-modal-title"
          onClick={e => { if (e.target === e.currentTarget) setShowCoachModal(false); }}
          style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(15,23,42,.5)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, backdropFilter: "blur(3px)" }}
        >
          <section className="card" style={{ width: "100%", maxWidth: 460, overflow: "hidden" }}>
            <div className="rpt-head" style={{ justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <strong id="coach-modal-title" style={{ fontSize: 14.5 }}>Tambah Pembina Ekstrakurikuler</strong>
                <small className="cell-sub">Semester {data.institution.semester}</small>
              </div>
              <button type="button" className="icon-button" aria-label="Tutup" onClick={() => setShowCoachModal(false)}>
                <X size={16} />
              </button>
            </div>
            <form
              className="form-panel stack"
              style={{ gap: 12, paddingTop: 14 }}
              onSubmit={e => {
                e.preventDefault();
                if (!coachUserId || !coachActivity) return;
                void onAct(
                  { action: "save", kind: "extracurricularAssignments", record: { userId: coachUserId, activity: coachActivity, semester: data.institution.semester } },
                  "Penugasan pembina ekstrakurikuler disimpan."
                ).then(ok => {
                  if (ok) {
                    setCoachUserId("");
                    setCoachActivity("");
                    setShowCoachModal(false);
                  }
                });
              }}
            >
              <label>
                Pembina
                <select value={coachUserId} onChange={e => setCoachUserId(e.target.value)} required>
                  <option value="">Pilih akun…</option>
                  {data.users.filter(u => u.active && ["tutor", "wali", "kepala"].includes(u.role)).map(u => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({({ admin: "Admin", operator: "Operator", tutor: "Tutor", wali: "Wali Kelas", kepala: "Kepala PKBM", siswa: "Siswa" } as Record<string, string>)[u.role] || u.role})
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Kegiatan ekstrakurikuler
                <select value={coachActivity} onChange={e => setCoachActivity(e.target.value)} required>
                  <option value="">Pilih kegiatan…</option>
                  {dapodikActivities.length > 0 && (
                    <optgroup label="Ekstrakurikuler Dapodik">
                      {dapodikActivities.map(item => <option key={`d-${item}`} value={item}>{item}</option>)}
                    </optgroup>
                  )}
                  {localActivities.length > 0 && (
                    <optgroup label="Ekstrakurikuler Lokal">
                      {localActivities.map(item => <option key={`l-${item}`} value={item}>{item}</option>)}
                    </optgroup>
                  )}
                </select>
              </label>
              <div className="button-group" style={{ justifyContent: "flex-end" }}>
                <button type="button" className="button secondary" onClick={() => setShowCoachModal(false)}>Batal</button>
                <button type="submit" className="button primary" disabled={busy || !coachUserId || !coachActivity}>
                  <Check size={14} />Simpan Pembina
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
