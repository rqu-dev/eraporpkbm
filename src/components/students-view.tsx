"use client";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  Calendar,
  Camera,
  ChevronDown,
  FileSpreadsheet,
  GraduationCap,
  MoreHorizontal,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X
} from "lucide-react";
import type { Classroom, Grade, Report, Student } from "@/lib/types";
import { TablePaginationBar } from "./table-pagination";

type NisRow = {
  studentId?: string;
  version?: number;
  nisn: string;
  name: string;
  currentNis: string;
  nextNis: string;
  status: string;
};

type TabMode = "students" | "classrooms";

type StudentsViewProps = {
  initialTab?: TabMode;
  isAdmin: boolean;
  isTutor: boolean;
  showTutorTools: boolean;
  userRole: string;
  busy: boolean;
  classrooms: Classroom[];
  scopeClasses: Classroom[];
  activeClasses: Classroom[];
  scopeStudents: Student[];
  activeStudents: Student[];
  activeGrades: Grade[];
  activeReports: Report[];
  waliPhotoClassIds: Set<string>;
  tutorGradeClassIds: Set<string>;
  electiveOrphansCount: number;
  program: string;
  classroomId: string;
  search: string;
  studentPage: number;
  studentPageSize: number;
  nisRows: NisRow[] | null;
  onSearchChange: (v: string) => void;
  onProgramChange: (v: string) => void;
  onClassroomChange: (v: string) => void;
  onResetFilters: () => void;
  onPageChange: (p: number) => void;
  onPageSizeChange: (n: number) => void;
  onUploadBatchPhotos: (files: FileList | null) => Promise<void>;
  onUploadSinglePhoto: (s: Student, file?: File) => Promise<void>;
  onPreviewNisImport: (file?: File) => Promise<void>;
  onBulkAcceptedDate: () => Promise<void>;
  onConsolidateElectives: () => void;
  onAddLocal: () => void;
  onAddClassroom: () => void;
  onEditStudent: (s: Student) => void;
  onEditClassroom: (c: Classroom) => void;
  onDeleteStudent: (s: Student) => void;
  onDeleteClassroom: (c: Classroom) => void;
  onOpenTransfer: (studentId: string) => void;
  onOpenGrades: (classroomId: string) => void;
  onOpenReports: (classroomId: string) => void;
  onCloseNisRows: () => void;
  onApplyNisRows: (records: { studentId: string; version: number; nis: string }[]) => void;
  classNameOf: (id: string) => string;
  personNameOf: (id: string) => string;
  mappedSubjectCountFor: (classroomId: string) => number;
  electiveNamesFor: (classroomId: string) => string[];
};

export function StudentsView({
  initialTab = "students",
  isAdmin,
  isTutor,
  showTutorTools,
  userRole,
  busy,
  classrooms,
  scopeClasses,
  activeClasses,
  scopeStudents,
  activeStudents,
  activeGrades,
  activeReports,
  waliPhotoClassIds,
  tutorGradeClassIds,
  electiveOrphansCount,
  program,
  classroomId,
  search,
  studentPage,
  studentPageSize,
  nisRows,
  onSearchChange,
  onProgramChange,
  onClassroomChange,
  onResetFilters,
  onPageChange,
  onPageSizeChange,
  onUploadBatchPhotos,
  onUploadSinglePhoto,
  onPreviewNisImport,
  onBulkAcceptedDate,
  onConsolidateElectives,
  onAddLocal,
  onAddClassroom,
  onEditStudent,
  onEditClassroom,
  onDeleteStudent,
  onDeleteClassroom,
  onOpenTransfer,
  onOpenGrades,
  onOpenReports,
  onCloseNisRows,
  onApplyNisRows,
  classNameOf,
  personNameOf,
  mappedSubjectCountFor,
  electiveNamesFor
}: StudentsViewProps) {
  const batchPhotoInput = useRef<HTMLInputElement>(null);
  const nisInput = useRef<HTMLInputElement>(null);
  const moreRef = useRef<HTMLDetailsElement>(null);
  const [tab, setTab] = useState<TabMode>(initialTab);
  const [photoFilter, setPhotoFilter] = useState<"all" | "with" | "without">("all");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const scopePrograms = useMemo(
    () => [...new Set(scopeClasses.map(c => c.program))].sort(),
    [scopeClasses]
  );

  const summary = useMemo(() => {
    const male = scopeStudents.filter(s => s.gender === "L").length;
    const female = scopeStudents.filter(s => s.gender === "P").length;
    const withPhoto = scopeStudents.filter(s => Boolean(s.photo)).length;
    return { male, female, withPhoto, withoutPhoto: scopeStudents.length - withPhoto };
  }, [scopeStudents]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopeStudents
      .filter(s => {
        if (classroomId && s.classroomId !== classroomId) return false;
        if (program && classrooms.find(c => c.id === s.classroomId)?.program !== program) return false;
        if (photoFilter === "with" && !s.photo) return false;
        if (photoFilter === "without" && s.photo) return false;
        if (q && !`${s.name} ${s.nisn} ${s.nis}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name, "id") || (a.nisn || "").localeCompare(b.nisn || ""));
  }, [scopeStudents, classroomId, program, classrooms, photoFilter, search]);

  const filteredClasses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeClasses
      .filter(c => {
        if (program && c.program !== program) return false;
        if (q && !`${c.name} ${c.level} ${personNameOf(c.waliId)}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => a.program.localeCompare(b.program) || a.name.localeCompare(b.name, "id", { numeric: true }));
  }, [activeClasses, program, search, personNameOf]);

  const totalMembersInClasses = useMemo(
    () => filteredClasses.reduce((n, c) => n + activeStudents.filter(s => s.classroomId === c.id).length, 0),
    [filteredClasses, activeStudents]
  );

  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / studentPageSize));
  const safePage = Math.min(Math.max(1, studentPage), totalPages);
  const startIdx = (safePage - 1) * studentPageSize;
  const pagedStudents = filteredStudents.slice(startIdx, startIdx + studentPageSize);

  const canUploadAnyPhoto = isAdmin || (isTutor && scopeClasses.length > 0);
  const hasStudentFilter = Boolean(search || program || classroomId || photoFilter !== "all");
  const hasClassFilter = Boolean(search || program);
  const programOf = (cid: string) => classrooms.find(c => c.id === cid)?.program || "";
  const closeMenu = () => { if (moreRef.current) moreRef.current.open = false; };
  const toggleExpand = (id: string) =>
    setExpandedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const openStudentsForClass = (cid: string) => {
    onClassroomChange(cid);
    onSearchChange("");
    onPageChange(1);
    setTab("students");
  };

  return (
    <section className="card stu-root">
      <input
        ref={batchPhotoInput}
        type="file"
        hidden
        multiple
        accept="image/png,image/jpeg,image/webp"
        onChange={e => { void onUploadBatchPhotos(e.target.files); e.target.value = ""; }}
      />
      <input
        ref={nisInput}
        type="file"
        hidden
        accept=".xlsx,.xls,.csv"
        onChange={e => { void onPreviewNisImport(e.target.files?.[0]); e.target.value = ""; }}
      />

      {/* Single Unified Toolbar Row */}
      {tab === "students" && (
        <>
          <div className="stu-toolbar is-inline">
            <div className="stu-search">
              <Search size={15} aria-hidden="true" />
              <input
                aria-label="Cari warga belajar"
                value={search}
                onChange={e => { onSearchChange(e.target.value); onPageChange(1); }}
                placeholder="Cari nama, NISN, NIS…"
              />
              {search && (
                <button type="button" className="stu-clear-btn" aria-label="Hapus pencarian" onClick={() => { onSearchChange(""); onPageChange(1); }}>
                  <X size={13} />
                </button>
              )}
            </div>

            <div className="stu-filters-inline">
              {scopePrograms.length > 1 && (
                <select aria-label="Filter paket" value={program} onChange={e => { onProgramChange(e.target.value); onPageChange(1); }}>
                  <option value="">Semua paket</option>
                  {scopePrograms.map(p => <option key={p} value={p}>Paket {p}</option>)}
                </select>
              )}
              {scopeClasses.length > 1 && (
                <select aria-label="Filter rombel" value={classroomId} onChange={e => { onClassroomChange(e.target.value); onPageChange(1); }}>
                  <option value="">{isTutor ? "Semua perwalian" : "Semua rombel"}</option>
                  {scopeClasses
                    .filter(c => !program || c.program === program)
                    .sort((a, b) => a.name.localeCompare(b.name, "id", { numeric: true }))
                    .map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              )}
              <select aria-label="Filter foto" value={photoFilter} onChange={e => { setPhotoFilter(e.target.value as "all" | "with" | "without"); onPageChange(1); }}>
                <option value="all">Semua foto</option>
                <option value="with">Ada foto ({summary.withPhoto})</option>
                <option value="without">Belum foto ({summary.withoutPhoto})</option>
              </select>
              {hasStudentFilter && (
                <button type="button" className="button tiny secondary" onClick={() => { setPhotoFilter("all"); onResetFilters(); }}>
                  Reset
                </button>
              )}
            </div>

            {canUploadAnyPhoto && (
              <div className="stu-actions">
                {isAdmin ? (
                  <button type="button" className="button tiny primary" onClick={onAddLocal}>
                    <Plus size={14} /><span>Tambah</span>
                  </button>
                ) : (
                  <button type="button" className="button tiny primary" disabled={busy} onClick={() => batchPhotoInput.current?.click()}>
                    <Upload size={14} /><span>Foto Massal</span>
                  </button>
                )}

                {isAdmin && (
                  <details ref={moreRef} className="stu-more">
                    <summary className="button tiny secondary" aria-label="Aksi lainnya">
                      <MoreHorizontal size={15} />
                      <span className="stu-more-label">Lainnya</span>
                      <ChevronDown size={13} className="stu-more-caret" />
                    </summary>
                    <div className="stu-menu" role="menu">
                      <button type="button" disabled={busy} onClick={() => { closeMenu(); batchPhotoInput.current?.click(); }}>
                        <Upload size={14} /><span>Upload Foto Massal</span>
                      </button>
                      <button type="button" disabled={busy || !classroomId} onClick={() => { closeMenu(); void onBulkAcceptedDate(); }} title={classroomId ? undefined : "Pilih rombel dulu pada filter"}>
                        <Calendar size={14} /><span>Data Diterima Kelas</span>
                      </button>
                      <a href="/api/export?type=nis-template" onClick={closeMenu}>
                        <FileSpreadsheet size={14} /><span>Template Update NIS</span>
                      </a>
                      <button type="button" disabled={busy} onClick={() => { closeMenu(); nisInput.current?.click(); }}>
                        <Upload size={14} /><span>Impor Update NIS</span>
                      </button>
                    </div>
                  </details>
                )}
              </div>
            )}
          </div>

          {!filteredStudents.length ? (
            <div className="empty">
              <div className="empty-icon"><Users size={24} strokeWidth={1.5} /></div>
              <h3>{isTutor && !scopeClasses.length ? "Tidak ada rombel perwalian" : "Tidak ada data yang cocok"}</h3>
              <p>
                {isTutor && !scopeClasses.length
                  ? "Menu foto siswa dibatasi khusus rombel di mana Anda menjadi wali kelas."
                  : hasStudentFilter
                    ? "Ubah pencarian atau reset filter untuk melihat warga belajar lain."
                    : "Sinkronkan Dapodik atau tambahkan warga belajar lokal untuk memulai."}
              </p>
            </div>
          ) : (
            <>
              <div className="stu-mobile-list" role="list">
                {pagedStudents.map(s => {
                  const canEditPhoto = isAdmin || waliPhotoClassIds.has(s.classroomId);
                  const prog = programOf(s.classroomId);
                  return (
                    <article key={s.id} className="stu-card" role="listitem">
                      <div className="stu-card-main">
                        {s.photo ? (
                          <img src={s.photo} alt="" className="stu-photo" />
                        ) : (
                          <span className={`stu-avatar${s.gender === "P" ? " is-pink" : ""}`}>
                            {s.name.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                        <div className="stu-card-info">
                          <strong>{s.name}</strong>
                          <div className="stu-card-meta">
                            <span>{s.nisn || "NISN —"}</span>
                            <span>·</span>
                            <span>{classNameOf(s.classroomId)}</span>
                            {prog && <span className="stu-mini-tag">P{prog}</span>}
                          </div>
                          <div className="stu-card-tags">
                            <span className={`stu-dot-tag ${s.photo ? "is-ok" : "is-muted"}`}>
                              {s.photo ? "Foto siap" : "Belum foto"}
                            </span>
                            <span className={`stu-dot-tag ${s.source === "dapodik" ? "is-blue" : "is-muted"}`}>
                              {s.source === "dapodik" ? "Dapodik" : "Lokal"}
                            </span>
                            {Boolean(s.transfers?.length) && (
                              <span className="stu-dot-tag is-amber">Mutasi ({s.transfers!.length})</span>
                            )}
                          </div>
                        </div>
                      </div>

                      {canEditPhoto && (
                        <div className="stu-card-actions">
                          <label className="button tiny secondary stu-photo-btn">
                            <Camera size={13} /><span>Foto</span>
                            <input type="file" hidden accept="image/png,image/jpeg,image/webp" onChange={e => { void onUploadSinglePhoto(s, e.target.files?.[0]); e.target.value = ""; }} />
                          </label>
                          {isAdmin && (
                            <>
                              <button type="button" className="button tiny secondary" onClick={() => onOpenTransfer(s.id)}>Mutasi</button>
                              <button type="button" className="button tiny secondary" onClick={() => onEditStudent(s)}>Edit</button>
                              {s.source !== "dapodik" && (
                                <button type="button" className="icon-button danger-icon" aria-label={`Hapus ${s.name}`} disabled={busy} onClick={() => onDeleteStudent(s)}>
                                  <Trash2 size={14} />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>

              <div className="stu-desktop-table">
                <table className="stu-table">
                  <thead>
                    <tr>
                      <th style={{ width: 42 }}>No</th>
                      <th>Warga Belajar</th>
                      <th style={{ width: 148 }}>NISN / NIS</th>
                      <th style={{ width: 185 }}>Rombel</th>
                      <th style={{ textAlign: "right", width: 196 }}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedStudents.map((s, idx) => {
                      const canEditPhoto = isAdmin || waliPhotoClassIds.has(s.classroomId);
                      const prog = programOf(s.classroomId);
                      return (
                        <tr key={s.id}>
                          <td className="stu-no">{startIdx + idx + 1}</td>
                          <td>
                            <div className="stu-person">
                              {s.photo ? (
                                <img src={s.photo} alt="" className="stu-photo-sm" />
                              ) : (
                                <span className={`stu-avatar-sm${s.gender === "P" ? " is-pink" : ""}`}>
                                  {s.name.slice(0, 2).toUpperCase()}
                                </span>
                              )}
                              <div>
                                <strong>{s.name}</strong>
                                <small>
                                  {s.gender === "L" ? "L" : "P"}
                                  {s.source !== "dapodik" ? " · Lokal" : ""}
                                  {!s.photo ? " · Belum foto" : ""}
                                </small>
                              </div>
                            </div>
                          </td>
                          <td style={{ fontVariantNumeric: "tabular-nums" }}>
                            <span>{s.nisn || "—"}</span>
                            <small className="cell-sub">{s.nis || "—"}</small>
                          </td>
                          <td>
                            <div className="stu-rombel-cell">
                              <span>{classNameOf(s.classroomId)}</span>
                              {prog && <span className={`adm-pkg-chip pkg-${prog.toLowerCase()}`}>Paket {prog}</span>}
                            </div>
                          </td>
                          <td>
                            {canEditPhoto && (
                              <div className="stu-row-actions">
                                <label className="icon-button stu-photo-btn" title="Unggah pas foto (maks 10 MB)">
                                  <Camera size={14} />
                                  <input type="file" hidden accept="image/png,image/jpeg,image/webp" onChange={e => { void onUploadSinglePhoto(s, e.target.files?.[0]); e.target.value = ""; }} />
                                </label>
                                {isAdmin && (
                                  <>
                                    <button type="button" className="button tiny secondary" onClick={() => onOpenTransfer(s.id)}>
                                      Mutasi{s.transfers?.length ? ` (${s.transfers.length})` : ""}
                                    </button>
                                    <button type="button" className="button tiny secondary" onClick={() => onEditStudent(s)}>Edit</button>
                                    {s.source !== "dapodik" && (
                                      <button type="button" className="icon-button danger-icon" title="Hapus warga belajar lokal" aria-label={`Hapus ${s.name}`} disabled={busy} onClick={() => onDeleteStudent(s)}>
                                        <Trash2 size={14} />
                                      </button>
                                    )}
                                  </>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <TablePaginationBar
                total={filteredStudents.length}
                page={safePage}
                pageSize={studentPageSize}
                onPageChange={onPageChange}
                onPageSizeChange={n => { onPageSizeChange(n); onPageChange(1); }}
                label="warga belajar"
              />
            </>
          )}
        </>
      )}

      {/* TAB 2: ROMBEL */}
      {tab === "classrooms" && (
        <>
          <div className="stu-toolbar">
            <div className="stu-search">
              <Search size={15} aria-hidden="true" />
              <input
                aria-label="Cari rombel"
                value={search}
                onChange={e => onSearchChange(e.target.value)}
                placeholder="Cari rombel, tingkat, wali…"
              />
              {search && (
                <button type="button" className="stu-clear-btn" aria-label="Hapus pencarian" onClick={() => onSearchChange("")}>
                  <X size={13} />
                </button>
              )}
            </div>

            <div className="stu-filters">
              {scopePrograms.length > 1 && (
                <select aria-label="Filter paket rombel" value={program} onChange={e => onProgramChange(e.target.value)}>
                  <option value="">Semua paket</option>
                  {scopePrograms.map(p => <option key={p} value={p}>Paket {p}</option>)}
                </select>
              )}
              {hasClassFilter && (
                <button type="button" className="button tiny secondary" onClick={onResetFilters}>
                  Reset
                </button>
              )}
            </div>

            {isAdmin && (
              <div className="stu-actions">
                {electiveOrphansCount > 0 && (
                  <button type="button" className="button tiny secondary" disabled={busy} onClick={onConsolidateElectives}>
                    <Sparkles size={13} /><span>Gabung Pilihan ({electiveOrphansCount})</span>
                  </button>
                )}
                <button type="button" className="button tiny primary" onClick={onAddClassroom}>
                  <Plus size={14} /><span>Rombel</span>
                </button>
              </div>
            )}
          </div>

          {!filteredClasses.length ? (
            <div className="empty">
              <div className="empty-icon"><GraduationCap size={24} strokeWidth={1.5} /></div>
              <h3>Belum ada rombongan belajar</h3>
              <p>Paket A, B, dan C aktif mengikuti rombel dari sinkronisasi Dapodik atau input lokal.</p>
            </div>
          ) : (
            <>
              {/* Mobile-First Compact Rombel Cards (< 768px) */}
              <div className="stu-mobile-list" role="list">
                {filteredClasses.map(c => {
                  const members = activeStudents.filter(s => s.classroomId === c.id);
                  const memberIds = new Set(members.map(s => s.id));
                  const subjCount = mappedSubjectCountFor(c.id);
                  const expected = members.length * subjCount;
                  const filled = expected ? activeGrades.filter(g => memberIds.has(g.studentId)).length : 0;
                  const gradePct = expected ? Math.min(100, Math.round((filled / expected) * 100)) : 0;
                  const pubCount = members.filter(s => activeReports.some(r => r.studentId === s.id && r.status === "PUBLISHED")).length;
                  const electives = electiveNamesFor(c.id);
                  return (
                    <article key={c.id} className="stu-card" role="listitem">
                      <div className="rom-card-top">
                        <div className="rom-card-title">
                          <strong>{c.name}</strong>
                          <span className="stu-mini-tag">Paket {c.program}</span>
                        </div>
                        <span className={`badge ${pubCount === members.length && members.length > 0 ? "green" : "amber"}`}>
                          {pubCount}/{members.length}
                        </span>
                      </div>

                      <div className="stu-card-meta">
                        <span>{personNameOf(c.waliId)}</span>
                        <span>·</span>
                        <span>{members.length} warga</span>
                        <span>·</span>
                        <span>Fase {c.phase || "?"} / T{c.level || "?"}</span>
                      </div>

                      <div className="rom-progress">
                        <div className="rom-progress-head">
                          <span>Kelengkapan nilai</span>
                          <strong>{gradePct}%</strong>
                        </div>
                        <div className="progress-track">
                          <span style={{ width: `${gradePct}%`, background: gradePct >= 100 ? "var(--green)" : "var(--amber)" }} />
                        </div>
                      </div>

                      {electives.length > 0 && (
                        <div className="stu-card-tags">
                          {electives.slice(0, 3).map(name => (
                            <span key={name} className="stu-dot-tag is-amber">{name}</span>
                          ))}
                        </div>
                      )}

                      <div className="rom-card-actions">
                        <button type="button" className="button tiny secondary" onClick={() => openStudentsForClass(c.id)}>Warga</button>
                        {showTutorTools && tutorGradeClassIds.has(c.id) && (
                          <button type="button" className="button tiny secondary" onClick={() => onOpenGrades(c.id)}>Nilai</button>
                        )}
                        {userRole !== "tutor" && (
                          <button type="button" className="button tiny secondary" onClick={() => onOpenReports(c.id)}>Rapor</button>
                        )}
                        {isAdmin && (
                          <button type="button" className="button tiny secondary" onClick={() => onEditClassroom(c)}>Edit</button>
                        )}
                        {isAdmin && c.source !== "dapodik" && members.length === 0 && (
                          <button type="button" className="icon-button danger-icon" aria-label={`Hapus rombel ${c.name}`} disabled={busy} onClick={() => onDeleteClassroom(c)}>
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Desktop Expanded Compact Rombel Table (>= 768px) */}
              <div className="stu-desktop-table">
                <table className="stu-table">
                  <thead>
                    <tr>
                      <th style={{ width: 38 }} />
                      <th>Rombel</th>
                      <th>Paket / Fase</th>
                      <th>Wali Kelas</th>
                      <th style={{ textAlign: "center" }}>Warga</th>
                      <th style={{ width: 120 }}>Nilai</th>
                      <th style={{ textAlign: "center" }}>Rapor</th>
                      <th>Sumber</th>
                      <th style={{ textAlign: "right" }}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredClasses.map(c => {
                      const members = activeStudents.filter(s => s.classroomId === c.id);
                      const memberIds = new Set(members.map(s => s.id));
                      const subjCount = mappedSubjectCountFor(c.id);
                      const expected = members.length * subjCount;
                      const filled = expected ? activeGrades.filter(g => memberIds.has(g.studentId)).length : 0;
                      const gradePct = expected ? Math.min(100, Math.round((filled / expected) * 100)) : 0;
                      const pubCount = members.filter(s => activeReports.some(r => r.studentId === s.id && r.status === "PUBLISHED")).length;
                      const electives = electiveNamesFor(c.id);
                      const expanded = expandedIds.has(c.id);
                      return (
                        <Fragment key={c.id}>
                          <tr>
                            <td>
                              <button type="button" className="icon-button" aria-label={expanded ? `Tutup detail ${c.name}` : `Lihat detail ${c.name}`} aria-expanded={expanded} onClick={() => toggleExpand(c.id)}>
                                <ChevronDown size={15} style={{ transform: expanded ? "rotate(180deg)" : "rotate(0deg)", transition: "transform .15s" }} />
                              </button>
                            </td>
                            <td>
                              <strong>{c.name}</strong>
                              <small className="cell-sub">Tingkat {c.level || "?"}</small>
                            </td>
                            <td>
                              Paket {c.program}
                              <small className="cell-sub">Fase {c.phase || "?"}</small>
                            </td>
                            <td>{personNameOf(c.waliId)}</td>
                            <td style={{ textAlign: "center" }}>{members.length}</td>
                            <td>
                              <div className="rom-progress">
                                <div className="rom-progress-head"><strong>{gradePct}%</strong></div>
                                <div className="progress-track">
                                  <span style={{ width: `${gradePct}%`, background: gradePct >= 100 ? "var(--green)" : "var(--amber)" }} />
                                </div>
                              </div>
                            </td>
                            <td style={{ textAlign: "center" }}>
                              <span className={`badge ${pubCount === members.length && members.length > 0 ? "green" : "amber"}`}>
                                {pubCount}/{members.length}
                              </span>
                            </td>
                            <td>
                              <span className={`badge ${c.source === "dapodik" ? "green" : "neutral"}`}>
                                {c.source === "dapodik" ? "Dapodik" : "Lokal"}
                              </span>
                            </td>
                            <td>
                              <div className="stu-row-actions">
                                <button type="button" className="button tiny secondary" onClick={() => openStudentsForClass(c.id)}>Warga</button>
                                {showTutorTools && tutorGradeClassIds.has(c.id) && (
                                  <button type="button" className="button tiny secondary" onClick={() => onOpenGrades(c.id)}>Nilai</button>
                                )}
                                {userRole !== "tutor" && (
                                  <button type="button" className="button tiny secondary" onClick={() => onOpenReports(c.id)}>Rapor</button>
                                )}
                                {isAdmin && (
                                  <button type="button" className="button tiny secondary" onClick={() => onEditClassroom(c)}>Edit</button>
                                )}
                                {isAdmin && c.source !== "dapodik" && members.length === 0 && (
                                  <button type="button" className="icon-button danger-icon" aria-label={`Hapus rombel ${c.name}`} disabled={busy} onClick={() => onDeleteClassroom(c)}>
                                    <Trash2 size={14} />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                          {expanded && (
                            <tr className="rom-detail-row">
                              <td colSpan={9}>
                                <div className="rom-detail-grid">
                                  <div><span>Paket / Fase / Tingkat</span><strong>Paket {c.program} · Fase {c.phase || "?"} · T{c.level || "?"}</strong></div>
                                  <div><span>Wali Kelas</span><strong>{personNameOf(c.waliId)}</strong></div>
                                  <div><span>Mapel dipakai</span><strong>{subjCount} mapel</strong></div>
                                  <div><span>Kelengkapan nilai</span><strong>{filled}/{expected} entri ({gradePct}%)</strong></div>
                                  <div><span>Rapor terbit</span><strong>{pubCount}/{members.length} warga</strong></div>
                                </div>
                                {electives.length > 0 && (
                                  <div className="rom-electives">
                                    <span>Mapel pilihan:</span>
                                    {electives.map(name => <span key={name} className="badge amber">{name}</span>)}
                                  </div>
                                )}
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}

      {/* Update NIS Preview Modal */}
      {nisRows && (
        <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Update NIS">
          <div className="modal" style={{ maxWidth: 920, width: "min(96vw, 920px)" }}>
            <div className="modal-heading">
              <div>
                <h2>Update NIS Warga Belajar</h2>
                <p className="muted" style={{ margin: "6px 0 0", fontSize: 12 }}>
                  Cocokkan data berdasarkan NISN. Perubahan disimpan ke eRaporPK.
                </p>
              </div>
              <button type="button" className="icon-button" onClick={onCloseNisRows} aria-label="Tutup">
                <X size={16} />
              </button>
            </div>
            <div className="modal-body" style={{ maxHeight: "60vh", overflow: "auto" }}>
              <div className="table-scroll">
                <table className="responsive-table ta-table">
                  <thead><tr><th>NISN</th><th>Nama</th><th>NIS Saat Ini</th><th>NIS Baru</th><th>Status</th></tr></thead>
                  <tbody>
                    {nisRows.map((r, i) => (
                      <tr key={i}>
                        <td data-label="NISN">{r.nisn || "—"}</td>
                        <td data-label="Nama">{r.name || "—"}</td>
                        <td data-label="NIS Saat Ini">{r.currentNis || "—"}</td>
                        <td data-label="NIS Baru"><strong>{r.nextNis || "—"}</strong></td>
                        <td data-label="Status">
                          <span className={`badge ${r.status === "Siap diperbarui" ? "green" : r.status === "NIS sudah sama" ? "neutral" : "amber"}`}>
                            {r.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="modal-foot" style={{ justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
              <span className="muted" style={{ fontSize: 12 }}>
                {nisRows.filter(r => r.status === "Siap diperbarui").length} data siap diperbarui
              </span>
              <div className="button-group">
                <button type="button" className="button secondary" onClick={onCloseNisRows}>Batal</button>
                <button
                  type="button"
                  className="button primary"
                  disabled={busy || !nisRows.some(r => r.status === "Siap diperbarui")}
                  onClick={() => {
                    const records = nisRows
                      .filter((r): r is NisRow & { studentId: string; version: number } =>
                        r.status === "Siap diperbarui" && typeof r.studentId === "string" && typeof r.version === "number"
                      )
                      .map(r => ({ studentId: r.studentId, version: r.version, nis: r.nextNis }));
                    onApplyNisRows(records);
                  }}
                >
                  Terapkan Update NIS
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
