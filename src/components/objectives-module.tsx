"use client";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  BookMarked,
  BookOpen,
  ClipboardCheck,
  FileText,
  GitBranch,
  Search,
  X
} from "lucide-react";
import type { Boot, Classroom, Objective, Student, Subject } from "@/lib/types";
import { ObjectivesPanel } from "./objectives-panel";
import { TeachingPanel } from "./teaching-panel";

export type ObjectivesTab = "tp" | "plans" | "media" | "relations";

export function ObjectivesModule({
  data,
  semester,
  activeClasses,
  activeStudents,
  activeSubjects,
  tutorGradeSubjects,
  classroomId,
  subjectId,
  busy,
  activeTab,
  setActiveTab,
  setClassroom,
  setSubject,
  onAddSingle,
  onEdit,
  onNavigate,
  onAct,
  onToast
}: {
  data: Boot;
  semester: string;
  activeClasses: Classroom[];
  activeStudents: Student[];
  activeSubjects: Subject[];
  tutorGradeSubjects: Subject[];
  classroomId: string;
  subjectId: string;
  busy: boolean;
  activeTab: ObjectivesTab;
  setActiveTab: (t: ObjectivesTab) => void;
  setClassroom: (id: string) => void;
  setSubject: (id: string) => void;
  onAddSingle: () => void;
  onEdit: (objective: Objective) => void;
  onNavigate: (view: "grades") => void;
  onAct: (payload: Record<string, unknown>, message?: string) => Promise<boolean>;
  onToast: (message: string, error?: boolean) => void;
}) {
  const [relSearch, setRelSearch] = useState("");
  const [relFilter, setRelFilter] = useState<"all" | "linked" | "unlinked">("all");

  // Compute live cross-module relations across Objectives -> LessonPlans, Assessments, Grades
  const relations = useMemo(() => {
    const subjById = new Map(activeSubjects.map(s => [s.id, s]));
    const scopedSubjectIds = new Set(tutorGradeSubjects.map(s => s.id));
    const objectives = data.objectives.filter(o => {
      if (subjectId && o.subjectId !== subjectId) return false;
      if (!subjectId && !scopedSubjectIds.has(o.subjectId)) return false;
      return true;
    });

    const planCountByTp = new Map<string, number>();
    for (const lp of data.lessonPlans || []) {
      if (lp.semester !== semester) continue;
      if (classroomId && lp.classroomId !== classroomId) continue;
      if (subjectId && lp.subjectId !== subjectId) continue;
      for (const oid of lp.objectiveIds || []) {
        planCountByTp.set(oid, (planCountByTp.get(oid) || 0) + 1);
      }
    }

    const assessCountByTp = new Map<string, number>();
    for (const a of data.assessments || []) {
      if (!a.objectiveId) continue;
      if (classroomId && a.classroomId !== classroomId) continue;
      if (subjectId && a.subjectId !== subjectId) continue;
      assessCountByTp.set(a.objectiveId, (assessCountByTp.get(a.objectiveId) || 0) + 1);
    }

    const achievedByTp = new Map<string, number>();
    const improveByTp = new Map<string, number>();
    for (const g of data.grades || []) {
      if (g.semester !== semester) continue;
      if (subjectId && g.subjectId !== subjectId) continue;
      for (const oid of g.achievedObjectiveIds || []) {
        achievedByTp.set(oid, (achievedByTp.get(oid) || 0) + 1);
      }
      for (const oid of g.improvementObjectiveIds || []) {
        improveByTp.set(oid, (improveByTp.get(oid) || 0) + 1);
      }
    }

    const rows = objectives.map(o => {
      const subj = subjById.get(o.subjectId);
      const rppCount = planCountByTp.get(o.id) || 0;
      const assessCount = assessCountByTp.get(o.id) || 0;
      const achievedCount = achievedByTp.get(o.id) || 0;
      const improveCount = improveByTp.get(o.id) || 0;
      const links = (rppCount > 0 ? 1 : 0) + (assessCount > 0 ? 1 : 0) + (achievedCount + improveCount > 0 ? 1 : 0);
      const status: "integrated" | "partial" | "unlinked" =
        links >= 2 ? "integrated" : links === 1 ? "partial" : "unlinked";
      return { objective: o, subject: subj, rppCount, assessCount, achievedCount, improveCount, status };
    });

    const linkedRpp = rows.filter(r => r.rppCount > 0).length;
    const linkedAssess = rows.filter(r => r.assessCount > 0).length;
    const linkedGrade = rows.filter(r => r.achievedCount + r.improveCount > 0).length;
    const unlinked = rows.filter(r => r.status === "unlinked").length;

    return { rows, linkedRpp, linkedAssess, linkedGrade, unlinked };
  }, [data.objectives, data.lessonPlans, data.assessments, data.grades, activeSubjects, tutorGradeSubjects, semester, classroomId, subjectId]);

  const filteredRelRows = useMemo(() => {
    const q = relSearch.trim().toLowerCase();
    return relations.rows.filter(r => {
      if (relFilter === "linked" && r.status === "unlinked") return false;
      if (relFilter === "unlinked" && r.status !== "unlinked") return false;
      if (q && !`${r.objective.code} ${r.objective.description} ${r.subject?.name || ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [relations.rows, relFilter, relSearch]);

  return (
    <div className="stack">
      {/* Compact Single-Row Module Navigation & Live Relation Summary */}
      <div className="card" style={{ overflow: "hidden" }}>
        <div className="stu-tabbar" style={{ borderBottom: 0, flexWrap: "wrap", gap: 8 }}>
          <nav className="stu-tabs" role="tablist" aria-label="Modul Perencanaan Pembelajaran">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "tp"}
              className={activeTab === "tp" ? "is-active" : ""}
              onClick={() => setActiveTab("tp")}
            >
              <BookMarked size={14} />
              <span>TP</span>
              <span className="stu-tab-count">{relations.rows.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "plans"}
              className={activeTab === "plans" ? "is-active" : ""}
              onClick={() => setActiveTab("plans")}
            >
              <BookOpen size={14} />
              <span>RPP</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "media"}
              className={activeTab === "media" ? "is-active" : ""}
              onClick={() => setActiveTab("media")}
            >
              <FileText size={14} />
              <span>Media</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "relations"}
              className={activeTab === "relations" ? "is-active" : ""}
              onClick={() => setActiveTab("relations")}
            >
              <GitBranch size={14} />
              <span>Relasi</span>
              {relations.unlinked > 0 && <span className="stu-tab-count">{relations.unlinked}</span>}
            </button>
          </nav>
          <span className="stu-tab-summary" style={{ fontSize: 11.5 }}>
            RPP {relations.linkedRpp} · Asesmen {relations.linkedAssess} · Rapor {relations.linkedGrade}
          </span>
        </div>
      </div>

      {/* Tab Body */}
      {activeTab === "tp" && (
        <ObjectivesPanel
          activeClasses={activeClasses}
          classroomId={classroomId}
          setClassroom={setClassroom}
          data={data}
          activeSubjects={tutorGradeSubjects}
          subjectId={subjectId}
          busy={busy}
          setSubject={setSubject}
          onAddSingle={onAddSingle}
          onEdit={onEdit}
          onNavigate={onNavigate}
          onAct={onAct}
        />
      )}

      {(activeTab === "plans" || activeTab === "media") && (
        <TeachingPanel
          data={data}
          semester={semester}
          activeClasses={activeClasses}
          activeStudents={activeStudents}
          activeSubjects={activeSubjects}
          classroomId={classroomId}
          subjectId={subjectId}
          busy={busy}
          setClassroom={setClassroom}
          setSubject={setSubject}
          onSaveRecord={(kind, body, msg) => onAct({ action: "save", kind, id: body.id, record: body }, msg)}
          onDeleteRecord={(kind, id, msg) => onAct({ action: "delete", kind, id }, msg)}
          onAct={onAct}
          onToast={onToast}
          scope="planning"
          initialTab={activeTab === "media" ? "media" : "plans"}
          hideTabBar
        />
      )}

      {activeTab === "relations" && (
        <section className="card" style={{ overflow: "hidden" }}>
          <div className="stu-toolbar is-inline">
            <div className="stu-search">
              <Search size={14} aria-hidden="true" />
              <input
                aria-label="Cari relasi TP"
                value={relSearch}
                onChange={e => setRelSearch(e.target.value)}
                placeholder="Cari kode TP, uraian, mapel…"
              />
              {relSearch && (
                <button type="button" className="stu-clear-btn" aria-label="Hapus pencarian" onClick={() => setRelSearch("")}>
                  <X size={12} />
                </button>
              )}
            </div>
            <div className="adm-seg" role="tablist" aria-label="Filter status relasi TP">
              <button type="button" className={relFilter === "all" ? "is-active" : ""} onClick={() => setRelFilter("all")}>Semua ({relations.rows.length})</button>
              <button type="button" className={relFilter === "linked" ? "is-active" : ""} onClick={() => setRelFilter("linked")}>Terhubung ({relations.rows.length - relations.unlinked})</button>
              <button type="button" className={relFilter === "unlinked" ? "is-active" : ""} onClick={() => setRelFilter("unlinked")}>Belum ({relations.unlinked})</button>
            </div>
          </div>

          <div className="table-scroll">
            <table className="stu-table">
              <thead>
                <tr>
                  <th style={{ width: 96 }}>Kode</th>
                  <th>Tujuan Pembelajaran &amp; Mapel</th>
                  <th style={{ width: 76, textAlign: "center" }}>RPP</th>
                  <th style={{ width: 88, textAlign: "center" }}>Asesmen</th>
                  <th style={{ width: 112, textAlign: "center" }}>Capaian Rapor</th>
                  <th style={{ width: 118, textAlign: "center" }}>Status</th>
                  <th style={{ width: 120, textAlign: "right" }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredRelRows.map(r => (
                  <tr key={r.objective.id}>
                    <td style={{ padding: "8px 10px", verticalAlign: "top", whiteSpace: "nowrap" }}><code>{r.objective.code}</code></td>
                    <td style={{ padding: "8px 10px", verticalAlign: "top", whiteSpace: "normal", overflowWrap: "break-word", wordBreak: "break-word", minWidth: 260, maxWidth: 500 }}>
                      <strong style={{ display: "block", fontSize: 12.5, lineHeight: 1.45, fontWeight: 600 }}>{r.objective.description}</strong>
                      <small className="cell-sub" style={{ display: "block", marginTop: 2, whiteSpace: "normal" }}>{r.subject?.reportName || r.subject?.name || "—"}</small>
                    </td>
                    <td style={{ textAlign: "center", padding: "8px 8px", verticalAlign: "top" }}>
                      {r.rppCount > 0 ? <span className="badge purple">{r.rppCount}</span> : <span className="muted">0</span>}
                    </td>
                    <td style={{ textAlign: "center", padding: "8px 8px", verticalAlign: "top" }}>
                      {r.assessCount > 0 ? <span className="badge amber">{r.assessCount}</span> : <span className="muted">0</span>}
                    </td>
                    <td style={{ textAlign: "center", padding: "8px 8px", verticalAlign: "top" }}>
                      {r.achievedCount + r.improveCount > 0 ? (
                        <span className="badge green">{r.achievedCount}↑ · {r.improveCount}↗</span>
                      ) : <span className="muted">0</span>}
                    </td>
                    <td style={{ textAlign: "center", padding: "8px 8px", verticalAlign: "top" }}>
                      <span className={`badge ${r.status === "integrated" ? "green" : r.status === "partial" ? "blue" : "neutral"}`}>
                        {r.status === "integrated" ? "Terintegrasi" : r.status === "partial" ? "Sebagian" : "Belum"}
                      </span>
                    </td>
                    <td style={{ textAlign: "right", padding: "8px 10px", verticalAlign: "top" }}>
                      <div className="stu-row-actions">
                        <button
                          type="button"
                          className="button tiny secondary"
                          onClick={() => { setSubject(r.objective.subjectId); onNavigate("grades"); }}
                        >
                          Nilai <ArrowRight size={12} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!filteredRelRows.length && (
                  <tr>
                    <td colSpan={7} className="muted" style={{ padding: 18, textAlign: "center" }}>
                      Tidak ada Tujuan Pembelajaran pada filter ini.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
