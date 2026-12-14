"use client";
import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Check, ListOrdered } from "lucide-react";
import type { Subject } from "@/lib/types";
import { TablePaginationBar, useTablePagination } from "./table-pagination";

interface MappingDraft {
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
  busy,
  onAct
}: {
  subjects: Subject[];
  programs: ("A" | "B" | "C")[];
  busy: boolean;
  onAct: (payload: Record<string, unknown>, message?: string) => Promise<boolean>;
}) {
  const [selectedProgram, setSelectedProgram] = useState<string>(programs[0] || "A");
  const [drafts, setDrafts] = useState<Record<string, MappingDraft>>({});

  const scoped = subjects
    .filter(s => !selectedProgram || s.program === selectedProgram)
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || a.name.localeCompare(b.name, "id"));
  const mapPagination = useTablePagination(scoped, 25);

  useEffect(() => {
    const next: Record<string, MappingDraft> = {};
    scoped.forEach((s, idx) => {
      next[s.id] = {
        order: s.order && s.order > 0 ? s.order : idx + 1,
        shortName: s.shortName || "",
        reportName: s.reportName || "",
        group: s.group,
        skk: s.skk,
        dapodikId: s.dapodikId || ""
      };
    });
    setDrafts(next);
  }, [selectedProgram, subjects]);

  const getDraft = (s: Subject, idx: number): MappingDraft =>
    drafts[s.id] || { order: s.order && s.order > 0 ? s.order : idx + 1, shortName: s.shortName || "", reportName: s.reportName || "", group: s.group, skk: s.skk, dapodikId: s.dapodikId || "" };

  function patch(id: string, fallback: MappingDraft, changes: Partial<MappingDraft>) {
    setDrafts(prev => ({ ...prev, [id]: { ...(prev[id] || fallback), ...changes } }));
  }

  function autoNumber() {
    setDrafts(prev => {
      const next = { ...prev };
      const groups: Subject["group"][] = ["Umum", "Pemberdayaan", "Keterampilan"];
      let seq = 1;
      for (const grp of groups) {
        const inGroup = scoped.filter((s, idx) => (prev[s.id]?.group || getDraft(s, idx).group) === grp);
        for (const s of inGroup) {
          const cur = prev[s.id] || getDraft(s, seq - 1);
          next[s.id] = { ...cur, order: seq++ };
        }
      }
      return next;
    });
  }

  function nudge(s: Subject, idx: number, delta: number) {
    const cur = getDraft(s, idx);
    patch(s.id, cur, { order: Math.max(1, cur.order + delta) });
  }

  const changedRecords = scoped.flatMap((s, idx) => {
    const d = drafts[s.id];
    if (!d) return [];
    const oldOrder = s.order ?? 0;
    const oldShortName = (s.shortName || "").trim();
    const oldReportName = (s.reportName || "").trim();
    const oldDapodikId = (s.dapodikId || "").trim();
    const same =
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
    await onAct({ action: "batch-subjects", records: changedRecords }, `${changedRecords.length} mapping tampilan rapor berhasil disimpan.`);
  }

  return (
    <section className="card">
      <div className="card-heading">
        <div>
          <h2>Mapping Mata Pelajaran &amp; Tampilan Rapor</h2>
          <p>Atur nomor urut cetak, kelompok mapel (Umum / Pemberdayaan / Keterampilan), nama tampilan rapor, beban belajar SKK, dan ID Dapodik sekaligus. <strong>SKK</strong> = Satuan Kredit Kompetensi (beban belajar tiap mata pelajaran).</p>
        </div>
        <div className="button-group">
          <button type="button" className="button secondary" disabled={busy || !scoped.length} onClick={autoNumber}>
            <ListOrdered size={15} />Urutkan 1, 2, 3…
          </button>
          <button type="button" className="button primary" disabled={busy || !changedRecords.length} onClick={() => void saveMapping()}>
            <Check size={15} />Simpan Mapping ({changedRecords.length})
          </button>
        </div>
      </div>

      <div className="grade-selectors">
        <label>
          Filter Paket Pendidikan
          <select value={selectedProgram} onChange={e => setSelectedProgram(e.target.value)}>
            <option value="">Semua paket</option>
            {(programs.length ? programs : (["A", "B", "C"] as const)).map(p => (
              <option key={p} value={p}>Paket {p}</option>
            ))}
          </select>
        </label>
        <span className="muted" style={{ alignSelf: "flex-end", paddingBottom: 8 }}>
          Urutan &amp; nama tampilan langsung berlaku pada cetak Rapor, Leger, dan Transkrip.
        </span>
      </div>

      {scoped.length ? (
        <>
        <div className="table-scroll">
          <table className="responsive-table ta-table">
            <thead>
              <tr>
                <th style={{ width: "120px" }}>No. Urut</th>
                <th>Mata Pelajaran</th>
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
                return (
                  <tr key={s.id}>
                    <td data-label="No. Urut">
                      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                        <input
                          className="inline-score-input"
                          style={{ width: 60 }}
                          type="number"
                          min={1}
                          max={999}
                          value={d.order}
                          onChange={e => patch(s.id, d, { order: Math.max(1, Number(e.target.value) || 1) })}
                        />
                        <button type="button" className="icon-button" style={{ width: 24, height: 24 }} title="Naikkan" onClick={() => nudge(s, idx, -1)}><ArrowUp size={13} /></button>
                        <button type="button" className="icon-button" style={{ width: 24, height: 24 }} title="Turunkan" onClick={() => nudge(s, idx, 1)}><ArrowDown size={13} /></button>
                      </div>
                    </td>
                    <td data-label="Mapel">
                      <strong>{s.name}</strong>
                      <small className="cell-sub">
                        <code>{s.code}</code> · Paket {s.program} · {s.source === "dapodik" ? "Dapodik" : "Mapel Lokal"}
                      </small>
                    </td>
                    <td data-label="Nama Singkat">
                      <input
                        placeholder="Mis. MTK"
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
                        max={100}
                        value={d.skk}
                        onChange={e => patch(s.id, d, { skk: Math.max(0, Number(e.target.value) || 0) })}
                      />
                    </td>
                    <td data-label="ID Dapodik">
                      <input
                        placeholder="Opsional"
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
          <button type="button" className="button primary" disabled={busy || !changedRecords.length} onClick={() => void saveMapping()}>
            <Check size={15} />Simpan Mapping Rapor ({changedRecords.length})
          </button>
        </div>
      )}
    </section>
  );
}
