"use client";
import { useState } from "react";
import { ArrowDown, ArrowUp, Check, GripVertical, ListOrdered } from "lucide-react";
import { compareSubjectOrder, orderGroup, structureSource } from "@/lib/referensi";
import type { Boot, Classroom, DapodikLesson, Subject } from "@/lib/types";
import { TablePaginationBar, useTablePagination } from "./table-pagination";

interface MappingDraft {
  excluded: boolean;
  order: number;
  shortName: string;
  reportName: string;
  group: Subject["group"];
  skk: number;
  dapodikId: string;
}

export function SubjectMappingPanel({
  subjects,
  programs,
  classrooms,
  mappings,
  lessons,
  busy,
  onAct
}: {
  subjects: Subject[];
  programs: ("A" | "B" | "C")[];
  classrooms: Classroom[];
  mappings: Boot["classMappings"];
  lessons: DapodikLesson[];
  busy: boolean;
  onAct: (payload: Record<string, unknown>, message?: string) => Promise<boolean>;
}) {
  const [selectedProgram, setSelectedProgram] = useState<string>(programs[0] || "A");
  const [classId, setClassId] = useState("");
  const classroom = classrooms.find(c => c.id === classId);
  const mapping = classroom ? mappings[classroom.id] : undefined;
  const lessonCodes = new Set(lessons.filter(l => classroom && (classroom.id === l.classroomId || classroom.id === `dapodik:${l.classroomId}`)).map(l => l.subjectCode.trim()).filter(Boolean));
  function dapodikCode(s: Subject) {
    return s.dapodikId || (s.source === "dapodik" ? s.code.replace(/^DAP-/, "") : "");
  }
  const [drafts, setDrafts] = useState<Record<string, MappingDraft>>({});
  const [dragId, setDragId] = useState("");
  const [dropId, setDropId] = useState("");
  const effective = (s: Subject) => ({ ...s, group: drafts[s.id]?.group ?? s.group, order: drafts[s.id]?.order ?? s.order });

  const scoped = subjects
    .filter(s => (!selectedProgram || s.program === selectedProgram) && (!classroom || s.program === classroom.program))
    .map(s => ({ ...s, ...mapping?.subjects[s.id] }))
    .sort((a, b) => Number(drafts[a.id]?.excluded ?? !!a.excluded) - Number(drafts[b.id]?.excluded ?? !!b.excluded)
      || compareSubjectOrder(effective(a), effective(b), classroom?.phase));
  const included = scoped.filter(s => !(drafts[s.id]?.excluded ?? s.excluded));
  const mapPagination = useTablePagination(scoped, 25);

  const getDraft = (s: Subject, idx: number): MappingDraft =>
    drafts[s.id] || { excluded: !!mapping?.subjects[s.id]?.excluded, order: s.order ?? 0, shortName: s.shortName || "", reportName: s.reportName || "", group: s.group, skk: s.skk, dapodikId: s.dapodikId || "" };

  function patch(id: string, fallback: MappingDraft, changes: Partial<MappingDraft>) {
    setDrafts(prev => ({ ...prev, [id]: { ...(prev[id] || fallback), ...changes } }));
  }

  function numberRows(rows: Subject[]) {
    setDrafts(prev => {
      const next = { ...prev };
      rows.forEach((s, index) => { next[s.id] = { ...getDraft(s, index), order: index + 1 }; });
      return next;
    });
  }

  function move(from: number, to: number) {
    const rows = [...included];
    rows.splice(to, 0, ...rows.splice(from, 1));
    numberRows(rows);
    mapPagination.setPage(Math.floor(to / mapPagination.pageSize) + 1);
  }

  const changedRecords = scoped.flatMap((s, idx) => {
    const d = drafts[s.id];
    if (!d) return [];
    const oldOrder = s.order ?? 0;
    const oldShortName = (s.shortName || "").trim();
    const oldReportName = (s.reportName || "").trim();
    const oldDapodikId = (s.dapodikId || "").trim();
    const same =
      d.excluded === !!mapping?.subjects[s.id]?.excluded &&
      d.order === oldOrder &&
      d.shortName.trim() === oldShortName &&
      d.reportName.trim() === oldReportName &&
      d.group === s.group &&
      Number(d.skk) === Number(s.skk) &&
      d.dapodikId.trim() === oldDapodikId;
    if (same) return [];
    return [{
      id: s.id,
      version: s.version,
      name: s.name,
      code: s.code,
      program: s.program,
      semester: s.semester,
      teacherId: s.teacherId,
      group: d.group,
      skk: Math.max(0, Number(d.skk) || 0),
      order: Math.max(0, Math.min(999, Number(d.order) || 0)),
      shortName: d.shortName.trim(),
      reportName: d.reportName.trim(),
      dapodikId: d.dapodikId.trim()
    }];
  });

  async function saveMapping() {
    if (!changedRecords.length) return;
    let ok: boolean;
    if (classroom) {
      const records = changedRecords.map(row => {
        const base = subjects.find(s => s.id === row.id)!;
        const display = {
          ...(drafts[row.id].excluded && { excluded: true }),
          ...(row.order !== (base.order ?? 0) && { order: row.order }),
          ...(row.shortName !== (base.shortName || "") && { shortName: row.shortName }),
          ...(row.reportName !== (base.reportName || "") && { reportName: row.reportName }),
          ...(row.group !== base.group && { group: row.group }),
          ...(row.skk !== base.skk && { skk: row.skk })
        };
        return { id: row.id, version: row.version, display };
      });
      ok = await onAct({ action: "save-class-mapping", classroomId: classroom.id, version: mapping?.version ?? 0, records }, `Mapping kelas ${classroom.name} disimpan.`);
    } else {
      ok = await onAct({ action: "batch-subjects", records: changedRecords }, `${changedRecords.length} mapping paket disimpan.`);
    }
    if (ok) setDrafts({});
  }

  return (
    <section className="card">
      <div className="card-heading">
        <div>
          <h2>Mapping Mata Pelajaran &amp; Tampilan Rapor</h2>
          <p>Pilih rombel untuk menyesuaikan tampilan rapornya. Kolom yang tidak diubah mengikuti pengaturan paket.</p>
        </div>
        <div className="button-group">
          <button type="button" className="button secondary" disabled={busy || !included.length}
            onClick={() => numberRows([...included].sort((a, b) => compareSubjectOrder(effective(a), effective(b), classroom?.phase, true)))}>
            Gunakan acuan Paket {selectedProgram}
          </button>
          <button type="button" className="button secondary" disabled={busy || !included.length} onClick={() => numberRows(included)}>
            <ListOrdered size={15} />Rapikan nomor
          </button>
          <button type="button" className="button primary" disabled={busy || !changedRecords.length} onClick={() => void saveMapping()}>
            <Check size={15} />Simpan Mapping ({changedRecords.length})
          </button>
        </div>
      </div>

      <div className="grade-selectors">
        <label>
          Filter Paket Pendidikan
          <select disabled={busy || !!changedRecords.length} value={selectedProgram} onChange={e => { setSelectedProgram(e.target.value); setClassId(""); setDrafts({}); }}>
            {(programs.length ? programs : (["A", "B", "C"] as const)).map(p => (
              <option key={p} value={p}>Paket {p}</option>
            ))}
          </select>
        </label>
        <label>
          Berlaku untuk
          <select value={classId} disabled={busy || !!changedRecords.length} onChange={e => { setClassId(e.target.value); setDrafts({}); }}>
            <option value="">Pengaturan dasar paket</option>
            {classrooms.filter(c => !selectedProgram || c.program === selectedProgram).map(c => (
              <option key={c.id} value={c.id}>{c.name} · Paket {c.program}</option>
            ))}
          </select>
        </label>
        <span className="muted" style={{ alignSelf: "flex-end", paddingBottom: 8 }}>
          {classroom ? `Khusus ${classroom.name}.` : "Pengaturan dasar untuk seluruh rombel dalam paket."} Berlaku untuk draf dan penerbitan berikutnya.
        </span>
      </div>

      {classroom && <div className="filters">
        <div>
          <strong>{scoped.filter((s, i) => !getDraft(s, i).excluded).length} mapel digunakan</strong>
          <p className="muted">{lessonCodes.size ? "Cocokkan mapel ber-ID dengan pembelajaran Dapodik rombel ini, lalu periksa sebelum menyimpan. Mapel lokal tanpa ID tetap diatur manual." : "Belum ada pembelajaran Dapodik untuk rombel ini. Atur mapel secara manual."}</p>
        </div>
        <button type="button" className="button secondary" disabled={busy || !lessonCodes.size} onClick={() => {
          const next = { ...drafts };
          scoped.forEach((s, i) => {
            const code = dapodikCode(s);
            if (code) next[s.id] = { ...getDraft(s, i), excluded: !lessonCodes.has(code) };
          });
          setDrafts(next);
        }}>Sesuaikan dengan Dapodik</button>
      </div>}
      {scoped.length ? (
        <>
        <p className="muted padded">Seret pegangan ke baris tujuan dalam kelompok yang sama, atau pilih nomor untuk pindah lintas halaman. Simpan mapping setelah selesai. Acuan bawaan: <a href={structureSource} target="_blank" rel="noreferrer">Permendikdasmen 13/2025, Tabel {selectedProgram === "A" ? 27 : selectedProgram === "B" ? 28 : 29}</a>.</p>
        <div className="table-scroll">
          <table className="responsive-table ta-table">
            <thead>
              <tr>
                <th style={{ width: "120px" }}>No. Urut</th>
                <th>Mata Pelajaran</th>
                {classroom && <th>Penggunaan di kelas</th>}
                <th style={{ width: "120px" }}>Nama Singkat</th>
                <th>Nama Tampilan di Rapor (opsional)</th>
                <th style={{ width: "155px" }}>Kelompok Rapor</th>
                <th style={{ width: "120px" }}>SKK (Beban Belajar)</th>
                <th style={{ width: "130px" }}>ID Dapodik</th>
              </tr>
            </thead>
            <tbody>
              {mapPagination.paged.map((s, localIdx) => {
                const idx = mapPagination.startIdx + localIdx;
                const d = getDraft(s, idx);
                const positions = included.flatMap((item, i) => orderGroup(effective(item)) === orderGroup(effective(s)) ? [i] : []);
                const from = included.findIndex(item => item.id === dragId);
                const canDrop = !busy && !d.excluded && from !== idx && positions.includes(from);
                return (
                  <tr key={s.id} style={dropId === s.id ? { outline: "2px solid currentColor" } : undefined}
                    onDragOver={event => {
                      if (canDrop) { event.preventDefault(); event.dataTransfer.dropEffect = "move"; setDropId(s.id); }
                      else setDropId("");
                    }}
                    onDrop={event => {
                      event.preventDefault();
                      if (canDrop) move(from, idx);
                      setDragId(""); setDropId("");
                    }}>
                    <td data-label="No. Urut">
                      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                        {d.excluded ? <span>—</span> : <>
                          <span draggable={!busy} title={`Seret ${s.name}`} style={{ cursor: "grab", display: "inline-flex" }}
                            onDragStart={event => { event.dataTransfer.setData("text/plain", s.id); event.dataTransfer.effectAllowed = "move"; setDragId(s.id); }}
                            onDragEnd={() => { setDragId(""); setDropId(""); }}><GripVertical size={18} /></span>
                          <select aria-label={`Posisi ${s.name}`} value={idx} disabled={busy} onChange={e => move(idx, Number(e.target.value))}>
                            {positions.map(i => <option key={i} value={i}>{i + 1}</option>)}
                          </select>
                          <button type="button" className="icon-button" aria-label={`Naikkan ${s.name}`} disabled={busy || idx === positions[0]} onClick={() => move(idx, idx - 1)}><ArrowUp size={15} /></button>
                          <button type="button" className="icon-button" aria-label={`Turunkan ${s.name}`} disabled={busy || idx === positions.at(-1)} onClick={() => move(idx, idx + 1)}><ArrowDown size={15} /></button>
                        </>}
                      </div>
                    </td>
                    <td data-label="Mapel">
                      <strong>{s.name}</strong>
                      <small className="cell-sub">
                        <code>{s.code}</code> · Paket {s.program} · {s.source === "dapodik" ? "Dapodik" : "Mapel Lokal"}
                      </small>
                    </td>
                    {classroom && <td data-label="Penggunaan di kelas">
                      <span className={`badge ${d.excluded ? "neutral" : "green"}`}>{d.excluded ? "Tidak digunakan" : "Digunakan"}</span>
                      {lessonCodes.size > 0 && dapodikCode(s) && <small className="cell-sub">{lessonCodes.has(dapodikCode(s)) ? "Ada di Dapodik" : "Tidak terdaftar di rombel"}</small>}
                      <button type="button" className="button tiny secondary" disabled={busy} onClick={() => patch(s.id, d, { excluded: !d.excluded })}>
                        {d.excluded ? "Gunakan kembali" : "Hapus dari mapping"}
                      </button>
                    </td>}
                    <td data-label="Nama Singkat">
                      <input
                        placeholder="Mis. MTK"
                        maxLength={40}
                        value={d.shortName}
                        onChange={e => patch(s.id, d, { shortName: e.target.value })}
                      />
                    </td>
                    <td data-label="Nama Tampilan Rapor">
                      <input
                        placeholder={s.name}
                        value={d.reportName}
                        onChange={e => patch(s.id, d, { reportName: e.target.value })}
                      />
                    </td>
                    <td data-label="Kelompok">
                      <select value={d.group} onChange={e => patch(s.id, d, { group: e.target.value as Subject["group"] })}>
                        <option value="Umum">Umum</option>
                        <option value="Pilihan">Pilihan</option>
                        <option value="Pemberdayaan">Pemberdayaan</option>
                        <option value="Keterampilan">Keterampilan</option>
                      </select>
                    </td>
                    <td data-label="SKK (Beban Belajar)">
                      <input
                        className="inline-score-input"
                        style={{ width: 68 }}
                        type="number"
                        min={0}
                        max={1000}
                        value={d.skk}
                        onChange={e => patch(s.id, d, { skk: Math.max(0, Number(e.target.value) || 0) })}
                      />
                    </td>
                    <td data-label="ID Dapodik">
                      <input
                        placeholder="Opsional"
                        disabled={!!classroom}
                        title={classroom ? "ID Dapodik diatur pada pengaturan dasar paket." : undefined}
                        value={d.dapodikId}
                        onChange={e => patch(s.id, d, { dapodikId: e.target.value.replace(/[^0-9]/g, "") })}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <TablePaginationBar total={mapPagination.total} page={mapPagination.page} pageSize={mapPagination.pageSize} onPageChange={mapPagination.setPage} onPageSizeChange={mapPagination.setPageSize} label="mata pelajaran" />
        </>
      ) : (
        <p className="muted padded">Belum ada mata pelajaran pada paket ini.</p>
      )}

      {scoped.length > 0 && (
        <div className="bulk-save-bar">
          <span className="muted">{changedRecords.length ? `${changedRecords.length} perubahan mapping belum disimpan.` : "Semua mapping tampilan rapor sudah tersimpan."}</span>
          {!!changedRecords.length && <button type="button" className="button secondary" disabled={busy} onClick={() => setDrafts({})}>Batalkan perubahan</button>}
          <button type="button" className="button primary" disabled={busy || !changedRecords.length} onClick={() => void saveMapping()}>
            <Check size={15} />Simpan Mapping Rapor ({changedRecords.length})
          </button>
        </div>
      )}
    </section>
  );
}
