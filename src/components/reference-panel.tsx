"use client";
import { useEffect, useMemo, useState } from "react";
import {
  Award,
  BookMarked,
  BookOpen,
  Building2,
  CheckCircle2,
  Database,
  ExternalLink,
  GraduationCap,
  HelpCircle,
  Layers,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  Users
} from "lucide-react";
import type { MapelReferensi } from "@/lib/referensi";
import type { Boot, Classroom, Student, Subject } from "@/lib/types";
import { formatPersonName } from "@/lib/domain";
import { AlpineModal, confirmAction } from "./alpine-dialog";
import { TablePaginationBar, useTablePagination } from "./table-pagination";

type RefTab = "dapodik" | "catalog" | "guide";
type DapodikSub = "sekolah" | "gtk" | "rombel" | "siswa" | "pembelajaran" | "ekskul";
type CatalogSub = "mapel" | "regulasi";
type CatalogSource = "local" | "lessons" | "dapodik";

const DATA_ACCESS_GUIDE: {
  data: string;
  source: string;
  available: boolean;
  accessRoles: string;
  note: string;
}[] = [
  { data: "Identitas Satuan Pendidikan (PKBM)", source: "Dapodik · getSekolah", available: true, accessRoles: "Admin, Operator", note: "Nama, NPSN, alamat, kota, email, telepon disinkron dari Dapodik; logo & TTD dikelola lokal." },
  { data: "Data GTK / Pendidik / Wali Kelas", source: "Dapodik · getGtk", available: true, accessRoles: "Admin, Operator", note: "Nama, gelar depan/belakang, NIP/NUPTK, dan peran dasar ditarik dari Dapodik." },
  { data: "Rombongan Belajar (Paket A/B/C)", source: "Dapodik · getRombonganBelajar", available: true, accessRoles: "Admin, Operator, Kepala, Wali, Tutor (terbatas)", note: "Paket aktif mengikuti rombel pada semester aktif. Mapel pilihan (kode 11) dapat digabung ke kelas utama." },
  { data: "Peserta Didik / Warga Belajar", source: "Dapodik · getPesertaDidik", available: true, accessRoles: "Admin, Operator, Kepala, Wali, Tutor (kelas ajar)", note: "Identitas utama mengikuti Dapodik; pas foto 3×4, mutasi, dan pelengkap biodata dikelola lokal." },
  { data: "Pembelajaran & Mata Pelajaran", source: "Dapodik · relasi pembelajaran & getMataPelajaran", available: true, accessRoles: "Admin, Operator, Tutor (mapel ampu)", note: "Relasi rombel-mapel-PTK membentuk penugasan; urutan tampil, nama singkat, dan SKK diatur di Mapping Rapor." },
  { data: "Referensi Ekstrakurikuler", source: "Dapodik · jenis_rombel 51 / getNilai?table=ekskul", available: true, accessRoles: "Admin, Operator, Wali, Pembina Ekskul", note: "Katalog ekskul dari Dapodik dapat ditambah katalog lokal pada Pengaturan." },
  { data: "Tujuan Pembelajaran (TP) & Acuan CP", source: "Lokal eRaporPK (Permendikdasmen 13/2025)", available: false, accessRoles: "Admin, Tutor, Wali Pengampu", note: "Tidak tersedia di Web Service Dapodik; disusun per mapel & fase dengan versi regulasi." },
  { data: "Nilai Akhir, Nilai PTS & Kokurikuler", source: "Lokal eRaporPK (kirim nilai via Web Service)", available: false, accessRoles: "Tutor, Wali, Admin/Kepala (pantau)", note: "Nilai PTS terpisah dari nilai rapor akhir. Kirim nilai resmi hanya dari snapshot rapor terbit." },
  { data: "Pas Foto, Tanggal Rapor, Piagam & Mutasi", source: "Lokal eRaporPK", available: false, accessRoles: "Admin, Operator, Wali (cetak rombel)", note: "Tidak disediakan Web Service Dapodik; dikelola lokal untuk cetak Rapor, Pelengkap, Buku Induk, dan Piagam." }
];

export function ReferencePanel({
  data,
  semester,
  activeClasses,
  activeStudents,
  activeSubjects,
  busy,
  onAct,
  useSubject,
  onNavigateSubjects,
  onToast
}: {
  data: Boot;
  semester: string;
  activeClasses: Classroom[];
  activeStudents: Student[];
  activeSubjects: Subject[];
  busy: boolean;
  onAct: (payload: Record<string, unknown>, message?: string) => Promise<boolean>;
  useSubject: (row: MapelReferensi, dapodik: boolean) => void;
  onNavigateSubjects: () => void;
  onToast: (message: string, error?: boolean) => void;
}) {
  const [tab, setTab] = useState<RefTab>("dapodik");
  const [dapodikSub, setDapodikSub] = useState<DapodikSub>("rombel");
  const [dapodikQuery, setDapodikQuery] = useState("");
  const [dapodikProgram, setDapodikProgram] = useState("");
  const [dapodikClassId, setDapodikClassId] = useState("");

  // Tab 2: Acuan Referensi & Kamus Mapel
  const [catalogSub, setCatalogSub] = useState<CatalogSub>("mapel");
  const [catalogSource, setCatalogSource] = useState<CatalogSource>("local");
  const [programFilter, setProgramFilter] = useState("");
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState<{ total: number; rows: MapelReferensi[] } | null>(null);
  const [error, setError] = useState("");
  const [addVersionOpen, setAddVersionOpen] = useState(false);

  const lessons = data.dapodikLessons || [];
  const ekskulCatalog = data.extracurricularCatalog || [];
  const gtkUsers = useMemo(
    () => [...data.users].filter(u => u.role !== "siswa").sort((a, b) => a.name.localeCompare(b.name, "id")),
    [data.users]
  );
  const classMap = useMemo(() => new Map(activeClasses.map(c => [c.id, c])), [activeClasses]);
  const classByRawId = useMemo(
    () => new Map(activeClasses.flatMap(c => [[c.id, c], [c.id.replace(/^dapodik:/, ""), c]])),
    [activeClasses]
  );
  const userName = (id?: string) => formatPersonName(data.users.find(u => u.id === id)) || "—";

  const dq = dapodikQuery.trim().toLowerCase();
  const filteredGtk = useMemo(
    () => gtkUsers.filter(u => !dq || `${u.name} ${u.nip || ""} ${u.role} ${u.username || ""}`.toLowerCase().includes(dq)),
    [gtkUsers, dq]
  );
  const filteredRombel = useMemo(
    () =>
      [...activeClasses]
        .filter(c => (!dapodikProgram || c.program === dapodikProgram) && (!dq || `${c.name} ${c.level} ${c.phase} ${userName(c.waliId)}`.toLowerCase().includes(dq)))
        .sort((a, b) => a.program.localeCompare(b.program) || a.name.localeCompare(b.name, "id", { numeric: true })),
    [activeClasses, dapodikProgram, dq, data.users]
  );
  const filteredSiswa = useMemo(
    () =>
      [...activeStudents]
        .filter(s => {
          const c = classMap.get(s.classroomId);
          if (dapodikProgram && c?.program !== dapodikProgram) return false;
          if (dapodikClassId && s.classroomId !== dapodikClassId) return false;
          return !dq || `${s.name} ${s.nisn} ${s.nis} ${c?.name || ""}`.toLowerCase().includes(dq);
        })
        .sort((a, b) => a.name.localeCompare(b.name, "id")),
    [activeStudents, classMap, dapodikProgram, dapodikClassId, dq]
  );
  const filteredLessons = useMemo(
    () =>
      lessons.filter(l => {
        const c = classByRawId.get(l.classroomId);
        if (dapodikProgram && c?.program !== dapodikProgram) return false;
        if (dapodikClassId && c?.id !== dapodikClassId) return false;
        return !dq || `${l.subjectName} ${l.subjectCode} ${c?.name || ""}`.toLowerCase().includes(dq);
      }),
    [lessons, classByRawId, dapodikProgram, dapodikClassId, dq]
  );
  const filteredEkskul = useMemo(
    () => ekskulCatalog.filter(name => !dq || name.toLowerCase().includes(dq)),
    [ekskulCatalog, dq]
  );

  const gtkPager = useTablePagination(filteredGtk, 25);
  const rombelPager = useTablePagination(filteredRombel, 25);
  const siswaPager = useTablePagination(filteredSiswa, 25);
  const lessonsPager = useTablePagination(filteredLessons, 25);

  useEffect(() => {
    if (tab !== "catalog" || catalogSub !== "mapel") return;
    const controller = new AbortController();
    setResult(null);
    setError("");
    async function load() {
      const searchStr = [programFilter ? ` ${programFilter}` : "", query].join("").trim();
      const params = new URLSearchParams({ source: catalogSource, q: searchStr, offset: String(offset) });
      const response = await fetch(`/api/referensi?${params}`, { signal: controller.signal });
      if (!response.ok) throw new Error("Referensi gagal dimuat.");
      const page = await response.json();
      if (!controller.signal.aborted) setResult(page);
    }
    load().catch(e => {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Referensi gagal dimuat.");
    });
    return () => controller.abort();
  }, [tab, catalogSub, query, programFilter, catalogSource, offset, reloadKey]);

  const isRegistered = (row: MapelReferensi) =>
    activeSubjects.some(
      s =>
        (s.dapodikId && s.dapodikId === row.code && (catalogSource !== "lessons" || s.program === row.program)) ||
        (s.name.toLowerCase() === row.name.toLowerCase() && (catalogSource === "dapodik" || s.program === row.program))
    );

  async function loadPresetCurriculum2025() {
    const presets = [
      {
        program: "A",
        title: "Permendikdasmen 13/2025 · Paket A",
        edition: "2025 (Tabel 27)",
        source: "https://peraturan.go.id/files/Permendikdasmen-no-13-tahun-2025.pdf",
        content: "Struktur kurikulum pendidikan kesetaraan Paket A (Fase A–C): Kelompok Umum, Pemberdayaan, dan Keterampilan dengan pendekatan Pembelajaran Mendalam."
      },
      {
        program: "B",
        title: "Permendikdasmen 13/2025 · Paket B",
        edition: "2025 (Tabel 28)",
        source: "https://peraturan.go.id/files/Permendikdasmen-no-13-tahun-2025.pdf",
        content: "Struktur kurikulum pendidikan kesetaraan Paket B (Fase D): Kelompok Umum, Pemberdayaan, dan Keterampilan dengan pendekatan Pembelajaran Mendalam."
      },
      {
        program: "C",
        title: "Permendikdasmen 13/2025 · Paket C",
        edition: "2025 (Tabel 29)",
        source: "https://peraturan.go.id/files/Permendikdasmen-no-13-tahun-2025.pdf",
        content: "Struktur kurikulum pendidikan kesetaraan Paket C (Fase E–F): Kelompok Umum, Pilihan, Pemberdayaan, dan Keterampilan dengan pendekatan Pembelajaran Mendalam."
      }
    ];
    let added = 0;
    for (const p of presets) {
      if (data.curriculumVersions.some(v => v.program === p.program && v.title === p.title && v.edition === p.edition)) continue;
      if (await onAct({ action: "curriculum-version", ...p }, "Acuan kurikulum 2025 ditambahkan.")) added++;
    }
    if (!added) onToast("Acuan Permendikdasmen 13/2025 (Paket A, B, dan C) sudah tersimpan.");
  }

  const visibleCatalogRows = (result?.rows || []).filter(r => !programFilter || catalogSource === "dapodik" || r.program === programFilter);
  const dapodikClassCount = activeClasses.filter(c => c.source === "dapodik").length;
  const dapodikStudentCount = activeStudents.filter(s => s.source === "dapodik").length;

  return (
    <div className="stack">
      <section className="card">
        <div className="card-heading">
          <div>
            <h2>Data Referensi <span className="count-pill">{semester}</span></h2>
            <p>Referensi hasil sinkron Dapodik, acuan kurikulum &amp; kamus mapel, serta panduan akses data.</p>
          </div>
          <div className="button-group">
            {(lessons.length > 0 || data.connection.hasToken) && (
              <button
                type="button"
                className="button tiny secondary"
                disabled={busy}
                onClick={() => void onAct({ action: "dapodik", operation: "sync-subjects" }, "Mata pelajaran disinkronkan dari pembelajaran Dapodik.")}
              >
                <RefreshCw size={13} className={busy ? "spin" : ""} />Sinkron Mapel
              </button>
            )}
            <button type="button" className="button tiny secondary" onClick={onNavigateSubjects}>
              <Layers size={13} />Mapel Aktif ({activeSubjects.length})
            </button>
          </div>
        </div>

        {/* Ringkasan KPI 1 baris compact (2x2 mobile -> 4 kolom desktop) */}
        <div className="ref-kpi-strip" aria-label="Ringkasan data referensi">
          <div className="ref-kpi-item"><span>Rombel Aktif</span><strong>{activeClasses.length}</strong></div>
          <div className="ref-kpi-item"><span>Peserta Didik</span><strong>{activeStudents.length}</strong></div>
          <div className="ref-kpi-item"><span>Pembelajaran</span><strong>{lessons.length}</strong></div>
          <div className="ref-kpi-item"><span>Regulasi CP</span><strong>{data.curriculumVersions.length}</strong></div>
        </div>

        {/* 3 Tab Utama — swipeable 1 baris di mobile */}
        <div className="subtab-bar" role="tablist" aria-label="Kategori data referensi">
          <button type="button" role="tab" aria-selected={tab === "dapodik"} className={`subtab-btn ${tab === "dapodik" ? "active" : ""}`} onClick={() => setTab("dapodik")}>
            <Database size={14} />Sinkron Dapodik
          </button>
          <button type="button" role="tab" aria-selected={tab === "catalog"} className={`subtab-btn ${tab === "catalog" ? "active" : ""}`} onClick={() => setTab("catalog")}>
            <BookMarked size={14} />Acuan &amp; Kamus
          </button>
          <button type="button" role="tab" aria-selected={tab === "guide"} className={`subtab-btn ${tab === "guide" ? "active" : ""}`} onClick={() => setTab("guide")}>
            <HelpCircle size={14} />Panduan Data
          </button>
        </div>

        {/* TAB 1: REFERENSI HASIL SINKRON DAPODIK (ALA E-RAPOR SMA/SMK) */}
        {tab === "dapodik" && (
          <>
            <div className="users-toolbar">
              <div className="users-toolbar-left">
                <div className="users-filter-chips" role="group" aria-label="Entitas referensi Dapodik">
                  <button type="button" className={`users-chip ${dapodikSub === "sekolah" ? "active" : ""}`} onClick={() => { setDapodikSub("sekolah"); setDapodikQuery(""); }}>
                    <Building2 size={13} />Sekolah
                  </button>
                  <button type="button" className={`users-chip ${dapodikSub === "gtk" ? "active" : ""}`} onClick={() => { setDapodikSub("gtk"); setDapodikQuery(""); }}>
                    <UserCheck size={13} />GTK ({gtkUsers.length})
                  </button>
                  <button type="button" className={`users-chip ${dapodikSub === "rombel" ? "active" : ""}`} onClick={() => { setDapodikSub("rombel"); setDapodikQuery(""); }}>
                    <GraduationCap size={13} />Rombel ({activeClasses.length})
                  </button>
                  <button type="button" className={`users-chip ${dapodikSub === "siswa" ? "active" : ""}`} onClick={() => { setDapodikSub("siswa"); setDapodikQuery(""); }}>
                    <Users size={13} />Peserta Didik ({activeStudents.length})
                  </button>
                  <button type="button" className={`users-chip ${dapodikSub === "pembelajaran" ? "active" : ""}`} onClick={() => { setDapodikSub("pembelajaran"); setDapodikQuery(""); }}>
                    <BookOpen size={13} />Pembelajaran ({lessons.length})
                  </button>
                  <button type="button" className={`users-chip ${dapodikSub === "ekskul" ? "active" : ""}`} onClick={() => { setDapodikSub("ekskul"); setDapodikQuery(""); }}>
                    <Award size={13} />Ekskul ({ekskulCatalog.length})
                  </button>
                </div>
              </div>

              {dapodikSub !== "sekolah" && (
                <div className="users-toolbar-right">
                  {["rombel", "siswa", "pembelajaran"].includes(dapodikSub) && (
                    <select aria-label="Filter paket" className="users-size-select" value={dapodikProgram} onChange={e => { setDapodikProgram(e.target.value); setDapodikClassId(""); }}>
                      <option value="">Semua Paket</option>
                      <option value="A">Paket A</option>
                      <option value="B">Paket B</option>
                      <option value="C">Paket C</option>
                    </select>
                  )}
                  {["siswa", "pembelajaran"].includes(dapodikSub) && (
                    <select aria-label="Filter rombel" className="users-class-select" value={dapodikClassId} onChange={e => setDapodikClassId(e.target.value)}>
                      <option value="">Semua rombel</option>
                      {activeClasses.filter(c => !dapodikProgram || c.program === dapodikProgram).map(c => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  )}
                  <div className="search-field users-search">
                    <Search size={15} />
                    <input aria-label="Cari referensi Dapodik" value={dapodikQuery} onChange={e => setDapodikQuery(e.target.value)} placeholder="Cari data…" />
                  </div>
                </div>
              )}
            </div>

            {dapodikSub === "sekolah" && (
              <div className="ref-kv-grid">
                <div className="ref-kv-card"><span>Satuan Pendidikan</span><strong>{data.institution.name}</strong></div>
                <div className="ref-kv-card"><span>NPSN / NSS</span><strong>{data.institution.npsn || "—"} / {data.institution.nss || "—"}</strong></div>
                <div className="ref-kv-card"><span>Kepala PKBM</span><strong>{data.institution.head || "—"}{data.institution.headNip ? ` · NIP ${data.institution.headNip}` : ""}</strong></div>
                <div className="ref-kv-card"><span>Semester &amp; Kurikulum</span><strong>{semester} · {data.institution.curriculum}</strong></div>
                <div className="ref-kv-card"><span>Alamat</span><strong>{[data.institution.address, data.institution.city].filter(Boolean).join(", ") || "—"}</strong></div>
                <div className="ref-kv-card">
                  <span>Sinkron Dapodik</span>
                  <strong>{data.connection.lastSync ? new Date(data.connection.lastSync).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }) : "Belum sinkron"} · {dapodikClassCount} rombel · {dapodikStudentCount} siswa</strong>
                </div>
              </div>
            )}

            {dapodikSub === "gtk" && (
              <>
                <div className="table-scroll">
                  <table className="responsive-table ta-table users-compact-table">
                    <thead>
                      <tr>
                        <th style={{ width: 44 }}>No</th>
                        <th>Nama GTK / Pendidik</th>
                        <th style={{ width: 170 }}>NIP / NUPTK</th>
                        <th style={{ width: 130 }}>Peran</th>
                        <th style={{ width: 130 }}>Sumber</th>
                        <th style={{ width: 100 }}>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {gtkPager.paged.map((u, i) => (
                        <tr key={u.id}>
                          <td data-label="No" className="ta-no-cell">{gtkPager.startIdx + i + 1}</td>
                          <td data-label="Nama"><strong>{formatPersonName(u)}</strong></td>
                          <td data-label="NIP"><code>{u.nip || "—"}</code></td>
                          <td data-label="Peran"><span className="badge neutral">{u.role}</span></td>
                          <td data-label="Sumber"><span className={`badge ${u.source === "dapodik" ? "green" : "neutral"}`}>{u.source === "dapodik" ? "Dapodik" : "Lokal"}</span></td>
                          <td data-label="Status"><span className={`badge ${u.active ? "green" : "neutral"}`}>{u.active ? "Aktif" : "Nonaktif"}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <TablePaginationBar total={gtkPager.total} page={gtkPager.page} pageSize={gtkPager.pageSize} onPageChange={gtkPager.setPage} onPageSizeChange={gtkPager.setPageSize} label="GTK" />
              </>
            )}

            {dapodikSub === "rombel" && (
              <>
                <div className="table-scroll">
                  <table className="responsive-table ta-table users-compact-table">
                    <thead>
                      <tr>
                        <th style={{ width: 44 }}>No</th>
                        <th>Nama Rombel</th>
                        <th style={{ width: 95 }}>Paket</th>
                        <th style={{ width: 110 }}>Tingkat / Fase</th>
                        <th>Wali Kelas</th>
                        <th style={{ width: 85 }}>Siswa</th>
                        <th style={{ width: 105 }}>Sumber</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rombelPager.paged.map((c, i) => (
                        <tr key={c.id}>
                          <td data-label="No" className="ta-no-cell">{rombelPager.startIdx + i + 1}</td>
                          <td data-label="Rombel"><strong>{c.name}</strong></td>
                          <td data-label="Paket"><span className="badge blue">Paket {c.program}</span></td>
                          <td data-label="Tingkat">Kelas {c.level || "—"} · Fase {c.phase || "—"}</td>
                          <td data-label="Wali">{userName(c.waliId)}</td>
                          <td data-label="Siswa"><strong>{activeStudents.filter(s => s.classroomId === c.id).length}</strong></td>
                          <td data-label="Sumber"><span className={`badge ${c.source === "dapodik" ? "green" : "neutral"}`}>{c.source === "dapodik" ? "Dapodik" : "Lokal"}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!filteredRombel.length && <div className="empty"><div className="empty-icon"><GraduationCap size={24} /></div><h3>Belum ada rombel aktif</h3><p>Tarik dan terapkan data dari menu Ambil Data Dapodik atau tambahkan rombel lokal.</p></div>}
                <TablePaginationBar total={rombelPager.total} page={rombelPager.page} pageSize={rombelPager.pageSize} onPageChange={rombelPager.setPage} onPageSizeChange={rombelPager.setPageSize} label="rombel" />
              </>
            )}

            {dapodikSub === "siswa" && (
              <>
                <div className="table-scroll">
                  <table className="responsive-table ta-table users-compact-table">
                    <thead>
                      <tr>
                        <th style={{ width: 44 }}>No</th>
                        <th>Nama Peserta Didik</th>
                        <th style={{ width: 130 }}>NISN</th>
                        <th style={{ width: 110 }}>NIS / NIPD</th>
                        <th style={{ width: 60 }}>L/P</th>
                        <th>Rombel</th>
                        <th style={{ width: 105 }}>Sumber</th>
                      </tr>
                    </thead>
                    <tbody>
                      {siswaPager.paged.map((s, i) => (
                        <tr key={s.id}>
                          <td data-label="No" className="ta-no-cell">{siswaPager.startIdx + i + 1}</td>
                          <td data-label="Nama"><strong>{s.name}</strong></td>
                          <td data-label="NISN"><code>{s.nisn || "—"}</code></td>
                          <td data-label="NIS"><code>{s.nis || "—"}</code></td>
                          <td data-label="L/P">{s.gender}</td>
                          <td data-label="Rombel">{classMap.get(s.classroomId)?.name || "—"}</td>
                          <td data-label="Sumber"><span className={`badge ${s.source === "dapodik" ? "green" : "neutral"}`}>{s.source === "dapodik" ? "Dapodik" : "Lokal"}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!filteredSiswa.length && <div className="empty"><div className="empty-icon"><Users size={24} /></div><h3>Belum ada peserta didik</h3><p>Sinkronkan Dapodik untuk menampilkan data referensi peserta didik.</p></div>}
                <TablePaginationBar total={siswaPager.total} page={siswaPager.page} pageSize={siswaPager.pageSize} onPageChange={siswaPager.setPage} onPageSizeChange={siswaPager.setPageSize} label="peserta didik" />
              </>
            )}

            {dapodikSub === "pembelajaran" && (
              <>
                <div className="table-scroll">
                  <table className="responsive-table ta-table users-compact-table">
                    <thead>
                      <tr>
                        <th style={{ width: 44 }}>No</th>
                        <th>Rombel</th>
                        <th style={{ width: 115 }}>ID Mapel</th>
                        <th>Mata Pelajaran Dapodik</th>
                        <th style={{ width: 70 }}>Jam</th>
                        <th style={{ width: 130 }}>Status Kurikulum</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lessonsPager.paged.map((l, i) => {
                        const c = classByRawId.get(l.classroomId);
                        return (
                          <tr key={`${l.id}-${i}`}>
                            <td data-label="No" className="ta-no-cell">{lessonsPager.startIdx + i + 1}</td>
                            <td data-label="Rombel">{c ? `${c.name} (Paket ${c.program})` : l.classroomId}</td>
                            <td data-label="ID Mapel"><code>{l.subjectCode}</code></td>
                            <td data-label="Mapel"><strong>{l.subjectName}</strong></td>
                            <td data-label="Jam">{l.jamPerMinggu || "—"}</td>
                            <td data-label="Status"><span className="badge neutral">{l.statusKurikulum || "Reguler"}</span></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {!filteredLessons.length && <div className="empty"><div className="empty-icon"><BookOpen size={24} /></div><h3>Belum ada data pembelajaran Dapodik</h3><p>Lakukan tarik &amp; terapkan data pada menu Ambil Data Dapodik terlebih dahulu.</p></div>}
                <TablePaginationBar total={lessonsPager.total} page={lessonsPager.page} pageSize={lessonsPager.pageSize} onPageChange={lessonsPager.setPage} onPageSizeChange={lessonsPager.setPageSize} label="pembelajaran" />
              </>
            )}

            {dapodikSub === "ekskul" && (
              <div className="table-scroll">
                <table className="responsive-table ta-table users-compact-table">
                  <thead>
                    <tr>
                      <th style={{ width: 44 }}>No</th>
                      <th>Nama Kegiatan Ekstrakurikuler</th>
                      <th style={{ width: 140 }}>Pembina Ditugaskan</th>
                      <th style={{ width: 120 }}>Sumber</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredEkskul.map((name, i) => {
                      const coaches = (data.extracurricularAssignments || [])
                        .filter(a => a.semester === semester && a.activity.toLowerCase() === name.toLowerCase())
                        .map(a => userName(a.userId));
                      return (
                        <tr key={name}>
                          <td data-label="No" className="ta-no-cell">{i + 1}</td>
                          <td data-label="Kegiatan"><strong>{name}</strong></td>
                          <td data-label="Pembina">{coaches.length ? coaches.join(", ") : <span className="muted">Belum ditugaskan</span>}</td>
                          <td data-label="Sumber"><span className="badge green">Referensi Aktif</span></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {!filteredEkskul.length && <div className="empty"><div className="empty-icon"><Award size={24} /></div><h3>Belum ada referensi ekstrakurikuler</h3><p>Tarik dari Dapodik atau kelola katalog pada menu Pengaturan → Nilai &amp; Ekskul.</p></div>}
              </div>
            )}
          </>
        )}

        {/* TAB 2: ACUAN REFERENSI & KAMUS MAPEL + VERSI REGULASI */}
        {tab === "catalog" && (
          <>
            <div className="users-toolbar">
              <div className="users-toolbar-left">
                <div className="users-filter-chips" role="group" aria-label="Sub-kategori acuan">
                  <button type="button" className={`users-chip ${catalogSub === "mapel" ? "active" : ""}`} onClick={() => setCatalogSub("mapel")}>
                    <BookOpen size={13} />Kamus Mapel
                  </button>
                  <button type="button" className={`users-chip ${catalogSub === "regulasi" ? "active" : ""}`} onClick={() => setCatalogSub("regulasi")}>
                    <BookMarked size={13} />Regulasi CP ({data.curriculumVersions.length})
                  </button>
                </div>
              </div>
              {catalogSub === "regulasi" && (
                <div className="users-toolbar-right">
                  <button type="button" className="button tiny secondary" disabled={busy} onClick={() => void loadPresetCurriculum2025()}>
                    <Sparkles size={13} />Muat 2025
                  </button>
                  <button type="button" className="button tiny primary" disabled={busy} onClick={() => setAddVersionOpen(true)}>
                    <Plus size={13} />Tambah Regulasi
                  </button>
                </div>
              )}
            </div>

            {catalogSub === "regulasi" && (
              <>
                <div className="ref-section-head">
                  <div>
                    <h3>Acuan Kurikulum &amp; Regulasi Capaian Pembelajaran</h3>
                    <p>
                      Standar{" "}
                      <a href="https://peraturan.go.id/files/Permendikdasmen-no-13-tahun-2025.pdf" target="_blank" rel="noreferrer" style={{ color: "var(--primary)", textDecoration: "underline" }}>
                        Permendikdasmen 13/2025 <ExternalLink size={11} style={{ verticalAlign: "baseline" }} />
                      </a>{" "}
                      berversi untuk ditautkan pada Tujuan Pembelajaran (TP).
                    </p>
                  </div>
                </div>
                {data.curriculumVersions.length > 0 ? (
                  <div className="compact-class-grid" style={{ padding: "12px 14px" }}>
                    {data.curriculumVersions.map(v => {
                      const linkedTpCount = data.objectives.filter(o => o.curriculumVersionId === v.id).length;
                      return (
                        <article className="class-tile" key={v.id}>
                          <div className="class-tile-head">
                            <span className={`package-dot package-${v.program}`}>{v.program}</span>
                            <div className="class-tile-title">
                              <strong>{v.title}</strong>
                              <small>Paket {v.program} · {v.edition}</small>
                            </div>
                            <button
                              type="button"
                              className="icon-button danger-icon"
                              title="Hapus versi kurikulum"
                              aria-label={`Hapus ${v.title}`}
                              disabled={busy}
                              onClick={async () => {
                                if (
                                  await confirmAction({
                                    title: `Hapus Referensi ${v.title}?`,
                                    description: "Versi referensi kurikulum yang belum ditautkan ke Tujuan Pembelajaran akan dihapus.",
                                    detail: `Paket ${v.program} · ${v.edition}`,
                                    variant: "danger",
                                    icon: "delete",
                                    confirmText: "Hapus Referensi"
                                  })
                                ) {
                                  await onAct({ action: "delete", kind: "curriculumVersions", id: v.id }, "Versi referensi kurikulum dihapus.");
                                }
                              }}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                          <p style={{ fontSize: 12, color: "var(--muted)", lineHeight: 1.5 }}>{v.content}</p>
                          <div className="class-tile-wali" style={{ marginTop: "auto", paddingTop: 6, borderTop: "1px dashed var(--border)" }}>
                            <span style={{ fontSize: 11 }}>Sumber: {v.source}</span>
                            <span className={`badge ${linkedTpCount > 0 ? "green" : "neutral"}`}>{linkedTpCount} TP</span>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <div className="empty">
                    <div className="empty-icon"><BookMarked size={24} /></div>
                    <h3>Belum ada versi regulasi</h3>
                    <p>Klik Muat 2025 untuk menambahkan acuan Permendikdasmen 13/2025 Paket A, B, dan C.</p>
                  </div>
                )}
              </>
            )}

            {catalogSub === "mapel" && (
              <>
                <div className="users-toolbar" style={{ background: "var(--surface)" }}>
                  <div className="users-toolbar-left">
                    <div className="users-filter-chips">
                      <button type="button" className={`users-chip ${catalogSource === "local" ? "active" : ""}`} onClick={() => { setCatalogSource("local"); setOffset(0); }}>
                        Kesetaraan 2025
                      </button>
                      <button type="button" className={`users-chip ${catalogSource === "lessons" ? "active" : ""}`} onClick={() => { setCatalogSource("lessons"); setOffset(0); }}>
                        Dapodik PKBM ({lessons.length})
                      </button>
                      <button type="button" className={`users-chip ${catalogSource === "dapodik" ? "active" : ""}`} onClick={() => { setCatalogSource("dapodik"); setOffset(0); }}>
                        Kamus Nasional
                      </button>
                      {catalogSource === "dapodik" && (
                        <button
                          type="button"
                          className="button tiny primary"
                          disabled={busy}
                          onClick={async () => {
                            if (await onAct({ action: "dapodik", operation: "dictionary" }, "Kamus nasional Dapodik diperbarui.")) {
                              setOffset(0);
                              setReloadKey(k => k + 1);
                            }
                          }}
                        >
                          <Database size={13} />Perbarui
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="users-toolbar-right">
                    {catalogSource !== "dapodik" && (
                      <select aria-label="Filter paket" className="users-size-select" value={programFilter} onChange={e => { setProgramFilter(e.target.value); setOffset(0); }}>
                        <option value="">Semua Paket</option>
                        <option value="A">Paket A</option>
                        <option value="B">Paket B</option>
                        <option value="C">Paket C</option>
                      </select>
                    )}
                    <div className="search-field users-search">
                      <Search size={15} />
                      <input aria-label="Cari referensi mata pelajaran" value={query} placeholder="Cari mapel / kode…" onChange={e => { setQuery(e.target.value); setOffset(0); }} />
                    </div>
                  </div>
                </div>

                {error ? (
                  <p role="alert" className="padded">{error}</p>
                ) : !result ? (
                  <p className="muted padded">Memuat kamus referensi…</p>
                ) : !visibleCatalogRows.length ? (
                  <div className="empty">
                    <div className="empty-icon"><BookMarked size={24} strokeWidth={1.5} /></div>
                    <h3>Tidak ada referensi yang cocok</h3>
                    <p>{catalogSource === "dapodik" ? "Klik Perbarui untuk menarik dari Web Service Dapodik." : "Ubah kata kunci pencarian atau filter paket."}</p>
                  </div>
                ) : (
                  <>
                    <div className="table-scroll">
                      <table className="responsive-table ta-table users-compact-table">
                        <thead>
                          <tr>
                            <th style={{ width: 44 }}>No</th>
                            <th style={{ width: 120 }}>Kode</th>
                            <th>Mata Pelajaran</th>
                            <th style={{ width: 110 }}>{catalogSource === "dapodik" ? "Kelompok" : "Paket"}</th>
                            <th style={{ width: 115 }}>Status</th>
                            <th style={{ width: 120, textAlign: "right" }}>Aksi</th>
                          </tr>
                        </thead>
                        <tbody>
                          {visibleCatalogRows.map((row, i) => {
                            const used = isRegistered(row);
                            return (
                              <tr key={`${row.code}-${row.program}-${i}`}>
                                <td data-label="No" className="ta-no-cell">{offset + i + 1}</td>
                                <td data-label="Kode"><code>{row.code}</code></td>
                                <td data-label="Mata Pelajaran"><strong>{row.name}</strong></td>
                                <td data-label="Paket">
                                  {catalogSource === "dapodik" ? <span className="muted">{row.program || "Umum"}</span> : <span className="badge blue">Paket {row.program}</span>}
                                </td>
                                <td data-label="Status"><span className={`badge ${used ? "green" : "neutral"}`}>{used ? "Terdaftar" : "Tersedia"}</span></td>
                                <td data-label="Aksi" style={{ textAlign: "right" }}>
                                  <button type="button" className={`button tiny ${used ? "secondary" : "primary"}`} onClick={() => useSubject(row, catalogSource !== "local")}>
                                    <Plus size={12} />{used ? "Tambah" : "Gunakan"}
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <TablePaginationBar total={result.total} page={Math.floor(offset / 30) + 1} pageSize={30} onPageChange={p => setOffset((p - 1) * 30)} label="referensi" />
                  </>
                )}
              </>
            )}
          </>
        )}

        {/* TAB 3: PANDUAN LENGKAP & CAKUPAN DATA YANG BISA DIAKSES */}
        {tab === "guide" && (
          <div className="form-panel stack" style={{ gap: 16 }}>
            <div className="field-note">
              <ShieldCheck size={18} />
              <div>
                <strong>Panduan Cakupan Data eRaporPK &amp; Integrasi Dapodik</strong>
                <p style={{ margin: "4px 0 0" }}>
                  Tabel berikut merangkum seluruh data yang tersedia pada sistem, sumber asalnya (Web Service Dapodik vs dikelola lokal di eRaporPK), serta peran pengguna yang berhak mengaksesnya. Data bertanda <strong>Dapodik</strong> diperbarui melalui sinkronisasi agar identitas tidak menyimpang.
                </p>
              </div>
            </div>
            <div className="table-scroll">
              <table className="responsive-table ta-table users-compact-table">
                <thead>
                  <tr>
                    <th style={{ width: 44 }}>No</th>
                    <th>Jenis Data</th>
                    <th>Sumber Data</th>
                    <th style={{ width: 120 }}>Status API</th>
                    <th>Akses Peran</th>
                    <th>Keterangan</th>
                  </tr>
                </thead>
                <tbody>
                  {DATA_ACCESS_GUIDE.map((item, idx) => (
                    <tr key={item.data}>
                      <td data-label="No" className="ta-no-cell">{idx + 1}</td>
                      <td data-label="Jenis Data"><strong>{item.data}</strong></td>
                      <td data-label="Sumber"><code>{item.source}</code></td>
                      <td data-label="Status API">
                        <span className={`badge ${item.available ? "green" : "neutral"}`}>
                          {item.available ? <><CheckCircle2 size={11} /> Tersedia</> : "Lokal"}
                        </span>
                      </td>
                      <td data-label="Akses Peran" style={{ whiteSpace: "normal" }}>{item.accessRoles}</td>
                      <td data-label="Keterangan" style={{ whiteSpace: "normal" }}>{item.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      <AlpineModal
        open={addVersionOpen}
        onClose={() => { if (!busy) setAddVersionOpen(false); }}
        eyebrow="DATA REFERENSI · ERAPORPK"
        title="Tambah Versi Referensi Kurikulum"
        subtitle="Simpan dokumen acuan regulasi atau SK Capaian Pembelajaran (CP) per paket pendidikan."
        tone="primary"
        icon="add"
        busy={busy}
      >
        <form
          onSubmit={async e => {
            e.preventDefault();
            const form = e.currentTarget;
            if (await onAct({ action: "curriculum-version", ...Object.fromEntries(new FormData(form)) }, "Versi referensi kurikulum disimpan.")) {
              form.reset();
              setAddVersionOpen(false);
            }
          }}
        >
          <div className="modal-body">
            <div className="form-grid">
              <label>
                Jenjang Paket <span className="required">*</span>
                <select name="program">
                  <option value="A">Paket A</option>
                  <option value="B">Paket B</option>
                  <option value="C">Paket C</option>
                </select>
              </label>
              <label>
                Edisi / Tahun Berlaku <span className="required">*</span>
                <input name="edition" placeholder="Contoh: Edisi 2025" required />
              </label>
              <label className="full-width">
                Judul Referensi / Regulasi <span className="required">*</span>
                <input name="title" placeholder="Contoh: Keputusan Kepala BSKAP Capaian Pembelajaran" required />
              </label>
              <label className="full-width">
                Nomor SK / Tautan Sumber <span className="required">*</span>
                <input name="source" placeholder="Nomor keputusan atau URL dokumen resmi" required />
              </label>
              <label className="full-width">
                Ringkasan Ruang Lingkup &amp; Fase <span className="required">*</span>
                <textarea name="content" rows={3} placeholder="Tuliskan cakupan fase, struktur kelompok mapel, atau ketentuan yang berlaku…" required />
              </label>
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="button secondary" disabled={busy} onClick={() => setAddVersionOpen(false)}>Batal</button>
            <button type="submit" className="button primary" disabled={busy}><Plus size={15} />Simpan Referensi</button>
          </div>
        </form>
      </AlpineModal>
    </div>
  );
}
