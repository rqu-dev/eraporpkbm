"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowDownToLine,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileSpreadsheet,
  KeyRound,
  LoaderCircle,
  LogIn,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Wand2
} from "lucide-react";
import type { Boot, BootUser, Classroom, Role, Student } from "@/lib/types";
import { accountRoles, buildCleanUsername, initialPassword } from "@/lib/access";
import { formatPersonName } from "@/lib/domain";
import { AlpineModal, confirmAction } from "./alpine-dialog";
import { StudentAccountsManager } from "./student-accounts-manager";

type UserTab = "pengelola" | "pendidik" | "students" | "parents";
type GenerateTargetRole = Role | "all" | "students" | "parents";

interface GeneratedStaffItem {
  id: string;
  name: string;
  username: string;
  role: Role;
  usesInitialPassword: boolean;
}

interface IssuedPortalItem {
  studentId: string;
  studentName: string;
  nisn: string;
  guardian: string;
  classroomName: string;
  key: string;
}

const ROLE_LABELS: Record<string, string> = {
  admin: "Administrator",
  operator: "Operator",
  tutor: "Tutor",
  wali: "Wali Kelas",
  kepala: "Kepala PKBM"
};

function isSyntheticEmail(email?: string) {
  return !email || /@(dapodik|lokal)\.invalid$/i.test(email.trim());
}

function SafeEmail({ email }: { email: string }) {
  const at = email.indexOf("@");
  if (at === -1) return <>{email}</>;
  return <span suppressHydrationWarning>{email.slice(0, at)}<span>@</span>{email.slice(at + 1)}</span>;
}

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function avatarTone(role: Role) {
  if (role === "admin" || role === "kepala") return "blue";
  if (role === "operator") return "amber";
  return "green";
}

export function UsersPanel({
  data,
  activeClasses,
  activeStudents,
  busy,
  className,
  onAddUser,
  onAddLocalTutor,
  onEditUser,
  onTriggerGtkImport,
  onOpenPortal,
  onAct,
  onMutate,
  onRefresh,
  onToast
}: {
  data: Boot;
  activeClasses: Classroom[];
  activeStudents: Student[];
  busy: boolean;
  className: (id: string) => string;
  onAddUser: () => void;
  onAddLocalTutor: () => void;
  onEditUser: (u: BootUser) => void;
  onTriggerGtkImport: () => void;
  onOpenPortal: (student: Student) => void;
  onAct: (payload: Record<string, unknown>, message?: string) => Promise<boolean>;
  onMutate: (payload: Record<string, unknown>, message?: string) => Promise<{ ok: boolean; result?: unknown }>;
  onRefresh: () => Promise<void>;
  onToast: (message: string, error?: boolean) => void;
}) {
  const [tab, setTab] = useState<UserTab>("pengelola");
  const [onlyPending, setOnlyPending] = useState(false);
  const [studentView, setStudentView] = useState<"portal" | "accounts">("portal");
  const [query, setQuery] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [pageSize, setPageSize] = useState<number>(25);
  const [page, setPage] = useState<number>(1);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement | null>(null);

  // Modal Generate User sesuai Role
  const [genOpen, setGenOpen] = useState(false);
  const [genTarget, setGenTarget] = useState<GenerateTargetRole>("tutor");
  const [genClassId, setGenClassId] = useState("");
  const [genIncludeReset, setGenIncludeReset] = useState(false);
  const [genPreferNip, setGenPreferNip] = useState(false);
  const [genReformatDots, setGenReformatDots] = useState(true);
  const [genBusy, setGenBusy] = useState(false);
  const [genStaffResult, setGenStaffResult] = useState<GeneratedStaffItem[] | null>(null);
  const [genPortalResult, setGenPortalResult] = useState<IssuedPortalItem[] | null>(null);

  useEffect(() => {
    if (!moreOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [moreOpen]);

  const sortedUsers = [...data.users].sort((a, b) => a.name.localeCompare(b.name, "id"));
  const adminUsers = sortedUsers.filter(u => ["admin", "operator", "kepala"].includes(u.role));
  const tutorUsers = sortedUsers.filter(u => ["tutor", "wali"].includes(u.role));
  const parentsList = activeStudents.filter(s => Boolean(s.guardian?.trim()));
  const activeWaliIds = new Set(activeClasses.map(c => c.waliId).filter(Boolean));

  const dottedUsernameCount = sortedUsers.filter(u => {
    if (!u.active || !u.username || !u.username.includes(".")) return false;
    return u.username !== buildCleanUsername(u.name);
  }).length;

  const readyStaffCount = sortedUsers.filter(u => u.active && u.hasPassword && u.username).length;
  const pendingAllStaffCount = sortedUsers.filter(u => u.active && (!u.hasPassword || !u.username)).length;
  const activePortalCount = activeStudents.filter(s => Boolean(data.portalKeys?.[s.id])).length;

  const q = query.trim().toLowerCase();

  const isStaffTab = tab === "pengelola" || tab === "pendidik";
  const visibleStaff = sortedUsers.filter(u => {
    if (tab === "pengelola" && !["admin", "operator", "kepala"].includes(u.role)) return false;
    if (tab === "pendidik" && !["tutor", "wali"].includes(u.role) && !activeWaliIds.has(u.id)) return false;
    if (onlyPending && !(u.active && (!u.hasPassword || !u.username))) return false;
    if (!q) return true;
    return `${u.name} ${u.username || ""} ${u.nip || ""} ${isSyntheticEmail(u.email) ? "" : u.email}`
      .toLowerCase()
      .includes(q);
  });

  const sortedStudents = [...activeStudents].sort((a, b) => a.name.localeCompare(b.name, "id"));
  const visibleStudents = sortedStudents.filter(s =>
    (!classFilter || s.classroomId === classFilter) &&
    (!q || `${s.name} ${s.nisn} ${s.nis} ${s.guardian}`.toLowerCase().includes(q))
  );

  const visibleParents = sortedStudents.filter(s =>
    (!classFilter || s.classroomId === classFilter) &&
    (!q || `${s.guardian} ${s.name} ${s.nisn}`.toLowerCase().includes(q))
  );

  function matchesRole(u: BootUser, role: Role | "all") {
    if (role === "all") return true;
    if (role === "wali") return accountRoles(u).includes("wali") || activeWaliIds.has(u.id);
    return u.role === role;
  }

  function staffStatsForRole(role: Role | "all") {
    const active = sortedUsers.filter(u => u.active && matchesRole(u, role));
    const pending = active.filter(u => !u.hasPassword || !u.username);
    const dotted = active.filter(u => u.username && u.username.includes(".") && u.username !== buildCleanUsername(u.name));
    const resettable = active.filter(u => !(u.id === data.user.id && u.hasPassword && u.username));
    return { total: active.length, pending: pending.length, dotted: dotted.length, resettable: resettable.length };
  }

  function portalStats(audience: "students" | "parents", cid: string) {
    const pool = activeStudents.filter(s => (!cid || s.classroomId === cid) && (audience !== "parents" || Boolean(s.guardian?.trim())));
    const pending = pool.filter(s => !data.portalKeys?.[s.id]);
    return { total: pool.length, pending: pending.length };
  }

  const staffRoleCards: { id: GenerateTargetRole; label: string; sub: string; total: number; pending: number }[] = [
    { id: "all", label: "Semua Staf & Tutor", sub: "Seluruh akun staf aktif", ...staffStatsForRole("all") },
    { id: "tutor", label: "Tutor", sub: "Pendidik pengampu mapel", ...staffStatsForRole("tutor") },
    { id: "wali", label: "Wali Kelas", sub: "Wali kelas rombel", ...staffStatsForRole("wali") },
    { id: "operator", label: "Operator", sub: "Pengelola data & Dapodik", ...staffStatsForRole("operator") },
    { id: "kepala", label: "Kepala PKBM", sub: "Pimpinan & supervisi", ...staffStatsForRole("kepala") },
    { id: "admin", label: "Administrator", sub: "Akses penuh sistem", ...staffStatsForRole("admin") }
  ];

  const portalRoleCards: { id: GenerateTargetRole; label: string; sub: string; total: number; pending: number }[] = [
    { id: "students", label: "Siswa / Warga Belajar", sub: "Kode akses /portal", ...portalStats("students", genClassId) },
    { id: "parents", label: "Orang Tua / Wali", sub: "Kode akses portal ortu", ...portalStats("parents", genClassId) }
  ];

  const allRoleCards = [...staffRoleCards, ...portalRoleCards];

  function openGenerateModal(defaultTarget?: GenerateTargetRole) {
    const fallback: GenerateTargetRole =
      defaultTarget ||
      (tab === "students"
        ? "students"
        : tab === "parents"
          ? "parents"
          : tab === "pendidik"
            ? "tutor"
            : "operator");
    setGenTarget(fallback);
    setGenClassId(classFilter);
    setGenIncludeReset(false);
    setGenStaffResult(null);
    setGenPortalResult(null);
    setGenOpen(true);
  }

  async function reformatAllDottedUsernames() {
    const ok = await confirmAction({
      title: "Rapikan Username Tanpa Titik Pemisah?",
      description: `Sebanyak ${dottedUsernameCount} username yang masih memakai titik pemisah kata (contoh: adelia.isroleta) akan dirapikan menjadi format bersih tanpa titik (contoh: adeliaisroleta). Kata sandi pengguna tidak berubah.`,
      variant: "primary",
      icon: "generate",
      confirmText: "Rapikan Sekarang"
    });
    if (!ok) return;
    await onAct({ action: "reformat-usernames", preferNip: false }, "Format username berhasil dirapikan tanpa titik pemisah.");
  }

  async function runGenerateByRole() {
    setGenBusy(true);
    setGenStaffResult(null);
    setGenPortalResult(null);
    try {
      if (genTarget === "students" || genTarget === "parents") {
        const res = await fetch("/api/portal", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "batch-issue",
            audience: genTarget,
            classroomId: genClassId || undefined,
            onlyMissing: !genIncludeReset
          })
        });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error);
        setGenPortalResult(Array.isArray(body.issued) ? body.issued : []);
        await onRefresh();
        onToast(`${body.count} kode akses ${genTarget === "parents" ? "Orang Tua" : "Siswa"} berhasil dibuat.`);
      } else {
        const payload: Record<string, unknown> =
          genTarget === "all"
            ? { action: "generate-all-accounts", group: "all", includeReset: genIncludeReset, preferNip: genPreferNip, reformatUsername: genReformatDots }
            : { action: "generate-all-accounts", role: genTarget, includeReset: genIncludeReset, preferNip: genPreferNip, reformatUsername: genReformatDots };
        const roleName = genTarget === "all" ? "Semua Staf & Tutor" : ROLE_LABELS[genTarget] || genTarget;
        const { ok, result } = await onMutate(
          payload,
          `Akun role ${roleName} berhasil digenerate. Kata sandi awal: ${initialPassword}.`
        );
        if (ok && result && typeof result === "object" && "generated" in result) {
          setGenStaffResult((result as { generated: GeneratedStaffItem[] }).generated);
        }
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Gagal meng-generate user.", true);
    } finally {
      setGenBusy(false);
    }
  }

  function downloadGeneratedCsv() {
    const esc = (v: string) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    let csv = "";
    let filename = "";
    if (genStaffResult?.length) {
      csv = [
        "No,Username,Nama_User,Role,Kata_Sandi_Awal",
        ...genStaffResult.map((r, i) =>
          [String(i + 1), r.username, r.name, ROLE_LABELS[r.role] || r.role, r.usesInitialPassword ? initialPassword : ""].map(esc).join(",")
        )
      ].join("\n");
      filename = `daftar-user-${genTarget}-${new Date().toISOString().slice(0, 10)}.csv`;
    } else if (genPortalResult?.length) {
      csv = [
        "No,Nama_Siswa,NISN,Orang_Tua_Wali,Rombel,Kode_Akses_Portal_90_Hari",
        ...genPortalResult.map((r, i) =>
          [String(i + 1), r.studentName, r.nisn, r.guardian, r.classroomName, r.key].map(esc).join(",")
        )
      ].join("\n");
      filename = `akses-portal-${genTarget}-${new Date().toISOString().slice(0, 10)}.csv`;
    } else {
      return;
    }
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function generateSingle(u: BootUser) {
    const isReset = u.hasPassword && !!u.username;
    const previewClean = buildCleanUsername(u.name);
    const hasDottedOld = Boolean(u.username && u.username.includes(".") && u.username !== previewClean);
    const confirmed = await confirmAction({
      title: isReset ? `Reset Kata Sandi ${u.name}?` : `Generate User ${u.name}?`,
      description: isReset
        ? `Kata sandi akun akan diatur ulang ke sandi awal (${initialPassword})${hasDottedOld ? ` dan username dirapikan menjadi ${previewClean}` : ""}.`
        : `Sistem akan membuat username bersih (${previewClean}) tanpa titik pemisah beserta kata sandi awal (${initialPassword}).`,
      detail: `${u.name} · ${ROLE_LABELS[u.role] || u.role} · Username: ${hasDottedOld || !u.username ? previewClean : u.username}`,
      variant: isReset ? "warning" : "primary",
      icon: isReset ? "reset" : "generate",
      confirmText: isReset ? "Reset Kata Sandi" : "Generate User"
    });
    if (!confirmed) return;
    if (
      await onAct(
        { action: isReset ? "reset-password" : "generate-account", id: u.id, version: u.version, reformatUsername: hasDottedOld },
        `User ${u.name} siap digunakan. Kata sandi awal: ${initialPassword}.`
      ) &&
      u.id === data.user.id
    ) {
      location.assign("/");
    }
  }

  async function loginAsUser(u: BootUser) {
    const displayName = formatPersonName(u);
    const confirmed = await confirmAction({
      title: `Login As ${displayName}?`,
      description: "Anda akan masuk ke ruang kerja sebagai pengguna ini untuk memeriksa tampilan dan hak aksesnya. Anda dapat kembali ke Administrator kapan saja dari banner di bagian atas.",
      detail: `${displayName} · ${ROLE_LABELS[u.role] || u.role}${u.username ? ` · @${u.username}` : ""}`,
      variant: "primary",
      icon: "info",
      confirmText: "Masuk sebagai Pengguna"
    });
    if (!confirmed) return;
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "impersonate", userId: u.id })
      });
      const out = await res.json() as { error?: string };
      if (!res.ok) throw new Error(out.error || "Gagal masuk sebagai pengguna.");
      window.location.href = "/?view=dashboard";
    } catch (e) {
      onToast(e instanceof Error ? e.message : "Gagal melakukan Login As.", true);
    }
  }


  async function deleteUser(u: BootUser) {
    const confirmed = await confirmAction({
      title: `Hapus Pengguna ${u.name}?`,
      description: "Akun pengguna beserta kredensial login dan penugasan tambahan pada akun ini akan dihapus permanen.",
      detail: `${u.name} · ${ROLE_LABELS[u.role] || u.role}${u.username ? ` · ${u.username}` : ""}`,
      variant: "danger",
      icon: "delete",
      confirmText: "Hapus Pengguna"
    });
    if (!confirmed) return;
    await onAct({ action: "delete", kind: "users", id: u.id }, `Pengguna ${u.name} dihapus.`);
  }

  const selectedCard = allRoleCards.find(c => c.id === genTarget) || allRoleCards[0];
  const isPortalTarget = genTarget === "students" || genTarget === "parents";
  const selectedRoleStats = !isPortalTarget ? staffStatsForRole(genTarget as Role | "all") : null;
  const actionableCount = isPortalTarget
    ? (genIncludeReset ? selectedCard.total : selectedCard.pending)
    : genIncludeReset
      ? (selectedRoleStats?.resettable || 0)
      : (selectedCard.pending + (genReformatDots ? (selectedRoleStats?.dotted || 0) : 0));

  const totalEntries =
    isStaffTab
      ? visibleStaff.length
      : tab === "students"
        ? visibleStudents.length
        : visibleParents.length;
  const totalPages = Math.max(1, Math.ceil(totalEntries / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const endIdx = Math.min(startIdx + pageSize, totalEntries);

  const pagedStaff = visibleStaff.slice(startIdx, endIdx);
  const pagedStudents = visibleStudents.slice(startIdx, endIdx);
  const pagedParents = visibleParents.slice(startIdx, endIdx);

  function buildPageNumbers(current: number, total: number): (number | "dots")[] {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    const items: (number | "dots")[] = [1];
    if (current > 3) items.push("dots");
    const from = Math.max(2, current - 1);
    const to = Math.min(total - 1, current + 1);
    for (let i = from; i <= to; i++) items.push(i);
    if (current < total - 2) items.push("dots");
    items.push(total);
    return items;
  }
  const pageItems = buildPageNumbers(safePage, totalPages);

  return (
    <div className="stack users-view">
      {dottedUsernameCount > 0 && (
        <div className="status-strip card" style={{ marginBottom: 0 }}>
          <div className="status-strip-info">
            <span className="badge amber"><Wand2 size={12} /> {dottedUsernameCount} username lama memakai titik</span>
            <span className="muted">Rapikan otomatis menjadi format tanpa titik (contoh: <code>adeliaisroleta</code>).</span>
          </div>
          <button type="button" className="button tiny primary" disabled={busy} onClick={() => void reformatAllDottedUsernames()}>
            <Wand2 size={13} />Rapikan Semua
          </button>
        </div>
      )}

      {/* Kartu utama daftar pengguna — ringkas & terkelompok jelas */}
      <section className="card">
        <div className="card-heading">
          <div>
            <h2>Pengguna &amp; Hak Akses <span className="count-pill">{readyStaffCount}/{sortedUsers.length} staf siap</span></h2>
            <p>Kelola akun pengelola, tutor/wali, warga belajar, dan portal orang tua dalam satu tempat.</p>
          </div>
          <div className="button-group">
            <button type="button" className="button primary" disabled={busy} onClick={() => openGenerateModal()}>
              <Sparkles size={15} />Generate Akses
            </button>
            <button type="button" className="button secondary" onClick={onAddUser}>
              <Plus size={15} />Tambah User
            </button>
            <div className="users-more-wrap" ref={moreRef}>
              <button
                type="button"
                className="button secondary"
                aria-expanded={moreOpen}
                aria-haspopup="menu"
                onClick={() => setMoreOpen(v => !v)}
              >
                <MoreHorizontal size={15} />Lainnya<ChevronDown size={13} />
              </button>
              {moreOpen && (
                <div className="users-more-menu" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    disabled={busy}
                    onClick={() => { setMoreOpen(false); onTriggerGtkImport(); }}
                  >
                    <FileSpreadsheet size={14} />Impor GTK (.xlsx)
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => { setMoreOpen(false); onAddLocalTutor(); }}
                  >
                    <UserPlus size={14} />Tambah Tutor Lokal
                  </button>
                  <a
                    role="menuitem"
                    href="/api/export?type=akun"
                    download
                    onClick={() => setMoreOpen(false)}
                  >
                    <ArrowDownToLine size={14} />Ekspor Akun (.xls)
                  </a>
                  <a
                    role="menuitem"
                    href="/api/export?type=gtk"
                    onClick={() => setMoreOpen(false)}
                  >
                    <ArrowDownToLine size={14} />Unduh Template GTK (.xlsx)
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 4 Kelompok Pengguna Utama */}
        <div className="subtab-bar" role="tablist" aria-label="Kelompok pengguna">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "pengelola"}
            className={`subtab-btn ${tab === "pengelola" ? "active" : ""}`}
            onClick={() => { setTab("pengelola"); setQuery(""); setPage(1); }}
          >
            <ShieldCheck size={14} />Pengelola ({adminUsers.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "pendidik"}
            className={`subtab-btn ${tab === "pendidik" ? "active" : ""}`}
            onClick={() => { setTab("pendidik"); setQuery(""); setPage(1); }}
          >
            <UserPlus size={14} />Tutor &amp; Wali ({tutorUsers.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "students"}
            className={`subtab-btn ${tab === "students" ? "active" : ""}`}
            onClick={() => { setTab("students"); setQuery(""); setPage(1); }}
          >
            <Users size={14} />Warga Belajar ({activeStudents.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "parents"}
            className={`subtab-btn ${tab === "parents" ? "active" : ""}`}
            onClick={() => { setTab("parents"); setQuery(""); setPage(1); }}
          >
            <UserCheck size={14} />Orang Tua / Wali ({parentsList.length})
          </button>
        </div>

        {/* Toolbar filter & pencarian ringkas */}
        <div className="users-toolbar">
          <div className="users-toolbar-left">
            {isStaffTab ? (
              <div className="users-filter-chips" role="group" aria-label="Filter status akses">
                <button
                  type="button"
                  className={`users-chip ${!onlyPending ? "active" : ""}`}
                  onClick={() => { setOnlyPending(false); setPage(1); }}
                >
                  Semua ({tab === "pengelola" ? adminUsers.length : tutorUsers.length})
                </button>
                {pendingAllStaffCount > 0 && (
                  <button
                    type="button"
                    className={`users-chip amber ${onlyPending ? "active" : ""}`}
                    onClick={() => { setOnlyPending(true); setPage(1); }}
                  >
                    Perlu Akses ({pendingAllStaffCount})
                  </button>
                )}
              </div>
            ) : (
              <div className="users-filter-chips">
                {tab === "students" && (
                  <>
                    <button type="button" className={`users-chip ${studentView === "portal" ? "active" : ""}`} onClick={() => setStudentView("portal")}>
                      Portal Rapor ({activePortalCount}/{activeStudents.length})
                    </button>
                    <button type="button" className={`users-chip ${studentView === "accounts" ? "active" : ""}`} onClick={() => setStudentView("accounts")}>
                      Akun Login Siswa
                    </button>
                  </>
                )}
                <select
                  aria-label="Filter rombel"
                  className="users-class-select"
                  value={classFilter}
                  onChange={e => { setClassFilter(e.target.value); setPage(1); }}
                >
                  <option value="">Semua rombel ({activeClasses.length})</option>
                  {activeClasses.map(c => (
                    <option key={c.id} value={c.id}>{c.name} · Paket {c.program}</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="users-toolbar-right">
            <div className="search-field users-search">
              <Search size={15} />
              <input
                aria-label="Cari pengguna"
                value={query}
                onChange={e => { setQuery(e.target.value); setPage(1); }}
                placeholder={
                  tab === "students"
                    ? "Cari nama / NISN siswa…"
                    : tab === "parents"
                      ? "Cari orang tua / siswa…"
                      : "Cari nama, username, NIP…"
                }
              />
            </div>
            <select
              aria-label="Jumlah baris per halaman"
              className="users-size-select"
              value={pageSize}
              onChange={e => { setPageSize(Number(e.target.value)); setPage(1); }}
            >
              {[10, 25, 50, 100].map(size => (
                <option key={size} value={size}>{size} / hal</option>
              ))}
            </select>
          </div>
        </div>

        {/* Daftar Pengelola / Tutor & Wali — 1 Baris Compact */}
        {isStaffTab && (
          <div className="users-list-wrap">
            {pagedStaff.length > 0 ? (
              <div className="table-scroll">
                <table className="responsive-table ta-table users-compact-table">
                  <thead>
                    <tr>
                      <th style={{ width: 44 }}>No</th>
                      <th>Nama</th>
                      <th style={{ width: 170 }}>Username</th>
                      <th style={{ width: 165 }}>Peran</th>
                      <th style={{ width: 130 }}>Status</th>
                      <th style={{ width: 215, textAlign: "right" }}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedStaff.map((u, idx) => {
                      const waliRooms = activeClasses.filter(c => c.waliId === u.id).map(c => c.name);
                      const cleanEmail = isSyntheticEmail(u.email) ? "" : u.email;
                      const needsGenerate = !u.hasPassword || !u.username;
                      const isSelf = u.id === data.user.id;
                      const effectiveRoles = [
                        ...accountRoles(u).map(r => ROLE_LABELS[r] || r),
                        ...(waliRooms.length > 0 && !accountRoles(u).includes("wali") ? ["Wali Kelas"] : [])
                      ];
                      const displayName = formatPersonName(u);
                      const photo = (u as any).photo || (u.studentId ? activeStudents.find(s => s.id === u.studentId)?.photo : undefined);
                      const metaTooltip = [u.nip ? `NIP ${u.nip}` : "", cleanEmail, waliRooms.length ? `Wali: ${waliRooms.join(", ")}` : ""].filter(Boolean).join(" · ");
                      const lastSeen = (u as any).lastSeenAt as string;
                      const isOnline = !!lastSeen && (Date.now() - new Date(lastSeen).getTime() < 10 * 60 * 1000);
                      return (
                        <tr key={u.id}>
                          <td data-label="No" className="ta-no-cell">{startIdx + idx + 1}</td>
                          <td data-label="Nama">
                            <div className="uc-person" title={metaTooltip || displayName}>
                              {photo ? (
                                <img src={photo} alt="" className="uc-avatar-img" />
                              ) : (
                                <span className={`uc-avatar ${avatarTone(u.role)}`}>{initialsOf(displayName)}</span>
                              )}
                              <span className="uc-name">{displayName}</span>
                              {waliRooms.length > 0 && <span className="uc-meta-pill" title={`Wali kelas: ${waliRooms.join(", ")}`}>{waliRooms[0]}{waliRooms.length > 1 ? ` +${waliRooms.length - 1}` : ""}</span>}
                            </div>
                          </td>
                          <td data-label="Username">
                            {u.username ? <span className="username-mono">@{u.username}</span> : <span className="muted">—</span>}
                          </td>
                          <td data-label="Peran" title={effectiveRoles.join(", ")}>
                            <span className="badge neutral">{effectiveRoles[0]}</span>
                            {effectiveRoles.length > 1 && <span className="uc-extra-count">+{effectiveRoles.length - 1}</span>}
                          </td>
                          <td data-label="Status">
                            <span className={`badge ${!u.active ? "neutral" : needsGenerate ? "amber" : "green"}`} title={isOnline ? "Aktif dalam 10 menit terakhir" : undefined}>
                              {isOnline && <span className="uc-online-dot" aria-label="Online" />}
                              {!u.active ? "Nonaktif" : needsGenerate ? "Belum akses" : "Aktif"}
                            </span>
                          </td>
                          <td data-label="Aksi" style={{ textAlign: "right" }}>
                            <div className="uc-actions">
                              <button type="button" className={`button tiny ${needsGenerate ? "primary" : "secondary"}`} disabled={busy || !u.active} onClick={() => void generateSingle(u)} title={needsGenerate ? "Buat username & sandi awal" : "Reset kata sandi ke sandi awal"}>
                                <KeyRound size={12} />{needsGenerate ? "Generate" : "Reset"}
                              </button>
                              {data.user.role === "admin" && !data.impersonator && !isSelf && u.active && (
                                <button type="button" className="icon-button" disabled={busy} onClick={() => void loginAsUser(u)} title={`Login As ${displayName}`} aria-label={`Login As ${displayName}`}>
                                  <LogIn size={14} />
                                </button>
                              )}
                              <button type="button" className="icon-button" title="Sunting pengguna" aria-label={`Sunting ${u.name}`} onClick={() => onEditUser(u)}>
                                <Pencil size={14} />
                              </button>
                              {!isSelf && (
                                <button type="button" className="icon-button danger-icon" title="Hapus pengguna" aria-label={`Hapus ${u.name}`} disabled={busy} onClick={() => void deleteUser(u)}>
                                  <Trash2 size={14} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty">
                <div className="empty-icon"><ShieldCheck size={24} strokeWidth={1.5} /></div>
                <h3>Tidak ada pengguna ditemukan</h3>
                <p>Ubah kata kunci pencarian, pilih kelompok lain, atau tambahkan pengguna baru.</p>
              </div>
            )}
          </div>
        )}

        {/* Daftar Warga Belajar — 1 Baris Compact */}
        {tab === "students" && (
          studentView === "accounts" ? (
            <div style={{ padding: "12px 16px" }}>
              <StudentAccountsManager classNameById={className} />
            </div>
          ) : (
            <div className="table-scroll">
              <table className="responsive-table ta-table users-compact-table">
                <thead>
                  <tr>
                    <th style={{ width: 44 }}>No</th>
                    <th>Nama Warga Belajar</th>
                    <th style={{ width: 145 }}>NISN / NIS</th>
                    <th style={{ width: 170 }}>Rombel</th>
                    <th style={{ width: 155 }}>Portal Rapor</th>
                    <th style={{ width: 135, textAlign: "right" }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedStudents.map((s, idx) => {
                    const expires = data.portalKeys?.[s.id];
                    return (
                      <tr key={s.id}>
                        <td data-label="No" className="ta-no-cell">{startIdx + idx + 1}</td>
                        <td data-label="Siswa">
                          <div className="uc-person">
                            <span className={`uc-avatar ${s.gender === "P" ? "pink" : "blue"}`}>{initialsOf(s.name)}</span>
                            <span className="uc-name">{s.name}</span>
                          </div>
                        </td>
                        <td data-label="NISN"><span className="username-mono">{s.nisn || s.nis || "—"}</span></td>
                        <td data-label="Rombel">{className(s.classroomId)}</td>
                        <td data-label="Portal">
                          <span className={`badge ${expires ? "green" : "neutral"}`}>
                            {expires ? `Aktif · ${new Date(expires).toLocaleDateString("id-ID", { day: "numeric", month: "short", timeZone: "Asia/Jakarta" })}` : "Belum dibuat"}
                          </span>
                        </td>
                        <td data-label="Aksi" style={{ textAlign: "right" }}>
                          <div className="uc-actions">
                            <button type="button" className={`button tiny ${expires ? "secondary" : "primary"}`} disabled={busy} onClick={() => onOpenPortal(s)}>
                              <KeyRound size={12} />{expires ? "Kelola" : "Buat Akses"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {!pagedStudents.length && (
                <div className="empty">
                  <div className="empty-icon"><Users size={24} strokeWidth={1.5} /></div>
                  <h3>Belum ada data siswa</h3>
                  <p>Tambahkan warga belajar atau sinkronkan dari Dapodik terlebih dahulu.</p>
                </div>
              )}
            </div>
          )
        )}

        {/* Daftar Orang Tua / Wali — 1 Baris Compact */}
        {tab === "parents" && (
          <div className="table-scroll">
            <table className="responsive-table ta-table users-compact-table">
              <thead>
                <tr>
                  <th style={{ width: 44 }}>No</th>
                  <th>Orang Tua / Wali</th>
                  <th>Warga Belajar</th>
                  <th style={{ width: 160 }}>Rombel</th>
                  <th style={{ width: 145 }}>Portal</th>
                  <th style={{ width: 135, textAlign: "right" }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {pagedParents.map((s, idx) => {
                  const expires = data.portalKeys?.[s.id];
                  return (
                    <tr key={s.id}>
                      <td data-label="No" className="ta-no-cell">{startIdx + idx + 1}</td>
                      <td data-label="Orang Tua / Wali">
                        <span className="uc-name">{s.guardian?.trim() || <span className="muted">Belum diisi</span>}</span>
                      </td>
                      <td data-label="Siswa" title={`NISN ${s.nisn || "—"}`}>
                        <span className="uc-name">{s.name}</span>
                      </td>
                      <td data-label="Rombel">{className(s.classroomId)}</td>
                      <td data-label="Portal">
                        <span className={`badge ${expires ? "green" : "neutral"}`}>
                          {expires ? `Aktif · ${new Date(expires).toLocaleDateString("id-ID", { day: "numeric", month: "short", timeZone: "Asia/Jakarta" })}` : "Belum dibuat"}
                        </span>
                      </td>
                      <td data-label="Aksi" style={{ textAlign: "right" }}>
                        <div className="uc-actions">
                          <button type="button" className={`button tiny ${expires ? "secondary" : "primary"}`} disabled={busy} onClick={() => onOpenPortal(s)}>
                            <UserCheck size={12} />{expires ? "Kelola" : "Buat Akses"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!pagedParents.length && (
              <div className="empty">
                <div className="empty-icon"><UserCheck size={24} strokeWidth={1.5} /></div>
                <h3>Belum ada data orang tua / wali</h3>
                <p>Lengkapi nama orang tua/wali pada data warga belajar atau sinkronkan dari Dapodik.</p>
              </div>
            )}
          </div>
        )}

        {/* Pagination */}
        <div className="ta-pagination-bar">
          <div className="ta-pagination-info">
            {totalEntries > 0 ? (
              <>
                Menampilkan <strong>{startIdx + 1}–{endIdx}</strong> dari <strong>{totalEntries}</strong> data
              </>
            ) : (
              "Menampilkan 0 data"
            )}
          </div>
          {totalPages > 1 && (
            <div className="ta-pagination-controls" role="navigation" aria-label="Navigasi halaman">
              <button
                type="button"
                className="ta-page-btn nav"
                aria-label="Halaman sebelumnya"
                disabled={safePage <= 1}
                onClick={() => setPage(Math.max(1, safePage - 1))}
              >
                <ChevronLeft size={16} />
              </button>
              {pageItems.map((item, i) =>
                item === "dots" ? (
                  <span key={`dots-${i}`} className="ta-page-dots">…</span>
                ) : (
                  <button
                    key={item}
                    type="button"
                    className={`ta-page-btn ${safePage === item ? "active" : ""}`}
                    aria-current={safePage === item ? "page" : undefined}
                    onClick={() => setPage(item)}
                  >
                    {item}
                  </button>
                )
              )}
              <button
                type="button"
                className="ta-page-btn nav"
                aria-label="Halaman berikutnya"
                disabled={safePage >= totalPages}
                onClick={() => setPage(Math.min(totalPages, safePage + 1))}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Modal Generate Akses */}
      <AlpineModal
        open={genOpen}
        onClose={() => { if (!genBusy) setGenOpen(false); }}
        eyebrow="MANAJEMEN PENGGUNA"
        title="Generate Akses Pengguna"
        subtitle={`Buat username bersih dan sandi awal (${initialPassword}) atau kode akses portal secara massal.`}
        tone="primary"
        icon="generate"
        wide
        busy={genBusy}
      >
        <div className="modal-body stack">
          <div>
            <span className="eyebrow" style={{ display: "block", marginBottom: 8 }}>1. PILIH TARGET — STAF &amp; PENDIDIK</span>
            <div className="role-gen-grid">
              {staffRoleCards.map(card => {
                const active = genTarget === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    className={`role-gen-card ${active ? "active" : ""}`}
                    onClick={() => {
                      setGenTarget(card.id);
                      setGenStaffResult(null);
                      setGenPortalResult(null);
                    }}
                  >
                    <div className="role-gen-top">
                      <strong>{card.label}</strong>
                      <span className={`badge ${card.pending > 0 ? "amber" : "green"}`}>
                        {card.pending > 0 ? `${card.pending} baru` : `${card.total} akun`}
                      </span>
                    </div>
                    <small>{card.sub}</small>
                  </button>
                );
              })}
            </div>

            <span className="eyebrow" style={{ display: "block", margin: "12px 0 8px" }}>PORTAL SISWA &amp; ORANG TUA</span>
            <div className="role-gen-grid">
              {portalRoleCards.map(card => {
                const active = genTarget === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    className={`role-gen-card ${active ? "active" : ""}`}
                    onClick={() => {
                      setGenTarget(card.id);
                      setGenStaffResult(null);
                      setGenPortalResult(null);
                    }}
                  >
                    <div className="role-gen-top">
                      <strong>{card.label}</strong>
                      <span className={`badge ${card.pending > 0 ? "amber" : "green"}`}>
                        {card.pending > 0 ? `${card.pending} baru` : `${card.total} data`}
                      </span>
                    </div>
                    <small>{card.sub}</small>
                  </button>
                );
              })}
            </div>
          </div>

          {isPortalTarget && (
            <label>
              Filter Rombel (opsional)
              <select
                value={genClassId}
                onChange={e => {
                  setGenClassId(e.target.value);
                  setGenPortalResult(null);
                }}
              >
                <option value="">Semua rombel semester aktif ({activeClasses.length} rombel)</option>
                {activeClasses.map(c => (
                  <option key={c.id} value={c.id}>{c.name} · Paket {c.program}</option>
                ))}
              </select>
            </label>
          )}

          <div>
            <span className="eyebrow" style={{ display: "block", marginBottom: 8 }}>2. CAKUPAN PROSES</span>
            <div className="role-mode-row">
              <label className={`role-mode-option ${!genIncludeReset ? "active" : ""}`}>
                <input
                  type="radio"
                  name="genMode"
                  checked={!genIncludeReset}
                  onChange={() => setGenIncludeReset(false)}
                />
                <div>
                  <strong>Hanya yang belum punya akses ({selectedCard.pending})</strong>
                  <small>Aman · akun yang sudah aktif tidak diubah.</small>
                </div>
              </label>
              <label className={`role-mode-option ${genIncludeReset ? "active" : ""}`}>
                <input
                  type="radio"
                  name="genMode"
                  checked={genIncludeReset}
                  onChange={() => setGenIncludeReset(true)}
                />
                <div>
                  <strong>
                    {isPortalTarget
                      ? `Perbarui semua kode (${selectedCard.total})`
                      : `Generate & reset semua (${selectedRoleStats?.resettable || 0})`}
                  </strong>
                  <small>
                    {isPortalTarget
                      ? "Buat kode portal baru (berlaku 90 hari)."
                      : `Sandi diatur ke ${initialPassword} (akun Anda tetap aman).`}
                  </small>
                </div>
              </label>
            </div>
          </div>

          {!isPortalTarget && (
            <details className="users-advanced">
              <summary>Pengaturan lanjutan format username</summary>
              <div className="users-advanced-body">
                <div className="role-mode-row">
                  <label className={`role-mode-option ${!genPreferNip ? "active" : ""}`}>
                    <input type="radio" name="usernameFmt" checked={!genPreferNip} onChange={() => setGenPreferNip(false)} />
                    <div>
                      <strong>Nama tanpa titik (Disarankan)</strong>
                      <small>Contoh: <code>adeliaisroleta</code></small>
                    </div>
                  </label>
                  <label className={`role-mode-option ${genPreferNip ? "active" : ""}`}>
                    <input type="radio" name="usernameFmt" checked={genPreferNip} onChange={() => setGenPreferNip(true)} />
                    <div>
                      <strong>Utamakan NIP jika ada</strong>
                      <small>Fallback ke nama tanpa titik</small>
                    </div>
                  </label>
                </div>
                {(selectedRoleStats?.dotted || 0) > 0 && (
                  <label className="users-check-inline">
                    <input type="checkbox" checked={genReformatDots} onChange={e => setGenReformatDots(e.target.checked)} />
                    Rapikan {selectedRoleStats?.dotted} username lama yang masih memakai titik
                  </label>
                )}
              </div>
            </details>
          )}

          {genStaffResult && genStaffResult.length > 0 && (
            <div className="gen-result-box">
              <div className="gen-result-head">
                <strong><Check size={15} /> {genStaffResult.length} User Berhasil Diproses</strong>
                <div className="button-group">
                  <button
                    type="button"
                    className="button tiny secondary"
                    onClick={() => {
                      const text = genStaffResult.map((r, i) => `${i + 1}\t${r.username}\t${r.name}\t${r.usesInitialPassword ? initialPassword : ""}`).join("\n");
                      void navigator.clipboard?.writeText(text);
                      onToast("Daftar username disalin ke papan klip.");
                    }}
                  >
                    <Copy size={13} />Salin
                  </button>
                  <button type="button" className="button tiny primary" onClick={downloadGeneratedCsv}>
                    <ArrowDownToLine size={13} />Unduh CSV
                  </button>
                </div>
              </div>
              <div className="table-scroll" style={{ maxHeight: 200 }}>
                <table>
                  <thead>
                    <tr><th>NO</th><th>USERNAME</th><th>NAMA USER</th><th>SANDI AWAL</th></tr>
                  </thead>
                  <tbody>
                    {genStaffResult.map((r, i) => (
                      <tr key={r.id}>
                        <td>{i + 1}</td>
                        <td><span className="username-mono">{r.username}</span></td>
                        <td><strong>{r.name}</strong></td>
                        <td><code>{r.usesInitialPassword ? initialPassword : "—"}</code></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {genPortalResult && genPortalResult.length > 0 && (
            <div className="gen-result-box">
              <div className="gen-result-head">
                <strong><Check size={15} /> {genPortalResult.length} Kode Akses Dibuat (Tampil Sekali)</strong>
                <div className="button-group">
                  <button
                    type="button"
                    className="button tiny secondary"
                    onClick={() => {
                      const text = genPortalResult.map(r => `${r.studentName}\t${r.guardian}\t${r.classroomName}\t${r.key}`).join("\n");
                      void navigator.clipboard?.writeText(text);
                      onToast("Seluruh kode akses disalin ke papan klip.");
                    }}
                  >
                    <Copy size={13} />Salin Semua
                  </button>
                  <button type="button" className="button tiny primary" onClick={downloadGeneratedCsv}>
                    <ArrowDownToLine size={13} />Unduh CSV
                  </button>
                </div>
              </div>
              <div className="table-scroll" style={{ maxHeight: 200 }}>
                <table>
                  <thead>
                    <tr><th>Siswa</th><th>Orang Tua/Wali</th><th>Rombel</th><th>Kode Akses (90 Hari)</th></tr>
                  </thead>
                  <tbody>
                    {genPortalResult.map(r => (
                      <tr key={r.studentId}>
                        <td><strong>{r.studentName}</strong></td>
                        <td>{r.guardian}</td>
                        <td>{r.classroomName}</td>
                        <td><code>{r.key}</code></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="button secondary" disabled={genBusy} onClick={() => setGenOpen(false)}>
            Tutup
          </button>
          <button
            type="button"
            className="button primary"
            disabled={genBusy || actionableCount === 0}
            onClick={() => void runGenerateByRole()}
          >
            {genBusy ? <LoaderCircle size={16} className="spin" /> : <Sparkles size={16} />}
            Generate {selectedCard.label} ({actionableCount})
          </button>
        </div>
      </AlpineModal>
    </div>
  );
}
