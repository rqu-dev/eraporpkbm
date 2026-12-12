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

type UserTab = "staff" | "students" | "parents";
type StaffFilter = "all" | "pengelola" | "pendidik" | "pending";
type GenerateTargetRole = Role | "all" | "students" | "parents";

interface GeneratedStaffItem {
  id: string;
  name: string;
  username: string;
  role: Role;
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
  const [tab, setTab] = useState<UserTab>("staff");
  const [staffFilter, setStaffFilter] = useState<StaffFilter>("all");
  const [query, setQuery] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [pageSize, setPageSize] = useState<number>(10);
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

  const visibleStaff = sortedUsers.filter(u => {
    if (staffFilter === "pengelola" && !["admin", "operator", "kepala"].includes(u.role)) return false;
    if (staffFilter === "pendidik" && !["tutor", "wali"].includes(u.role) && !activeWaliIds.has(u.id)) return false;
    if (staffFilter === "pending" && !(u.active && (!u.hasPassword || !u.username))) return false;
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
          : staffFilter === "pendidik"
            ? "tutor"
            : staffFilter === "pengelola"
              ? "operator"
              : "all");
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
          [String(i + 1), r.username, r.name, ROLE_LABELS[r.role] || r.role, initialPassword].map(esc).join(",")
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

  function exportStaffCsv() {
    const esc = (v: string) => `"${String(v ?? "").replaceAll('"', '""')}"`;
    const header = ["No", "Nama Lengkap", "Username", "Sandi Awal", "Peran", "NIP", "Status"];
    const lines = [
      header.map(esc).join(","),
      ...visibleStaff.map((u, i) => [
        String(i + 1),
        formatPersonName(u),
        u.username || "",
        u.hasPassword ? initialPassword : "Belum digenerate",
        ROLE_LABELS[u.role] || u.role,
        u.nip || "",
        u.active ? "Aktif" : "Nonaktif"
      ].map(esc).join(","))
    ];
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "daftar-akun-staf-erapor.csv";
    a.click();
    URL.revokeObjectURL(url);
    onToast(`${visibleStaff.length} akun staf diekspor ke CSV.`);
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
    tab === "staff"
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
      {/* Ringkasan ringkas */}
      <section className="users-summary-grid" aria-label="Ringkasan akun">
        <button
          type="button"
          className={`users-stat card ${tab === "staff" && staffFilter === "all" ? "is-focus" : ""}`}
          onClick={() => { setTab("staff"); setStaffFilter("all"); setPage(1); }}
        >
          <span className="users-stat-icon blue"><ShieldCheck size={17} /></span>
          <div className="users-stat-body">
            <span className="users-stat-label">Staf &amp; Tutor</span>
            <strong>{sortedUsers.length}</strong>
            <small>{readyStaffCount} siap login</small>
          </div>
        </button>

        <button
          type="button"
          className={`users-stat card ${tab === "staff" && staffFilter === "pending" ? "is-focus" : ""}`}
          onClick={() => { setTab("staff"); setStaffFilter(pendingAllStaffCount > 0 ? "pending" : "all"); setPage(1); }}
        >
          <span className={`users-stat-icon ${pendingAllStaffCount > 0 ? "amber" : "green"}`}><KeyRound size={17} /></span>
          <div className="users-stat-body">
            <span className="users-stat-label">Perlu Akses</span>
            <strong>{pendingAllStaffCount}</strong>
            <small>{pendingAllStaffCount > 0 ? "Belum digenerate" : "Semua akun siap"}</small>
          </div>
        </button>

        <button
          type="button"
          className={`users-stat card ${tab === "students" ? "is-focus" : ""}`}
          onClick={() => { setTab("students"); setPage(1); }}
        >
          <span className="users-stat-icon purple"><Users size={17} /></span>
          <div className="users-stat-body">
            <span className="users-stat-label">Warga Belajar</span>
            <strong>{activeStudents.length}</strong>
            <small>{activeClasses.length} rombel aktif</small>
          </div>
        </button>

        <button
          type="button"
          className={`users-stat card ${tab === "parents" ? "is-focus" : ""}`}
          onClick={() => { setTab("parents"); setPage(1); }}
        >
          <span className="users-stat-icon green"><UserCheck size={17} /></span>
          <div className="users-stat-body">
            <span className="users-stat-label">Akses Portal</span>
            <strong>{activePortalCount}</strong>
            <small>{parentsList.length} data orang tua</small>
          </div>
        </button>
      </section>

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

      {/* Kartu utama daftar pengguna */}
      <section className="card">
        <div className="card-heading">
          <div>
            <h2>Pengguna &amp; Hak Akses</h2>
            <p>Kelola akun login staf, tutor, dan akses portal. Sandi awal: <code>{initialPassword}</code></p>
          </div>
          <div className="button-group">
            <button type="button" className="button primary" disabled={busy} onClick={() => openGenerateModal()}>
              <Sparkles size={15} />Generate Akses
            </button>
            <button type="button" className="button secondary" onClick={onAddUser}>
              <Plus size={15} />Tambah User
            </button>
            <button type="button" className="button secondary" disabled={busy} onClick={onTriggerGtkImport}>
              <FileSpreadsheet size={15} />Impor GTK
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
                    onClick={() => { setMoreOpen(false); onAddLocalTutor(); }}
                  >
                    <UserPlus size={14} />Tambah Tutor Lokal
                  </button>
                  <a
                    role="menuitem"
                    href="/api/export?type=gtk"
                    onClick={() => setMoreOpen(false)}
                  >
                    <ArrowDownToLine size={14} />Unduh Template GTK (.xlsx)
                  </a>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => { setMoreOpen(false); exportStaffCsv(); }}
                  >
                    <ArrowDownToLine size={14} />Ekspor Akun Staf (.csv)
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 3 Tab utama */}
        <div className="subtab-bar" role="tablist" aria-label="Kelompok pengguna">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "staff"}
            className={`subtab-btn ${tab === "staff" ? "active" : ""}`}
            onClick={() => { setTab("staff"); setQuery(""); setPage(1); }}
          >
            Staf &amp; Tutor ({sortedUsers.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "students"}
            className={`subtab-btn ${tab === "students" ? "active" : ""}`}
            onClick={() => { setTab("students"); setQuery(""); setPage(1); }}
          >
            Siswa ({activeStudents.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "parents"}
            className={`subtab-btn ${tab === "parents" ? "active" : ""}`}
            onClick={() => { setTab("parents"); setQuery(""); setPage(1); }}
          >
            Orang Tua / Wali ({parentsList.length})
          </button>
        </div>

        {/* Toolbar filter & pencarian */}
        <div className="users-toolbar">
          <div className="users-toolbar-left">
            {tab === "staff" ? (
              <div className="users-filter-chips" role="group" aria-label="Filter peran staf">
                <button
                  type="button"
                  className={`users-chip ${staffFilter === "all" ? "active" : ""}`}
                  onClick={() => { setStaffFilter("all"); setPage(1); }}
                >
                  Semua ({sortedUsers.length})
                </button>
                <button
                  type="button"
                  className={`users-chip ${staffFilter === "pengelola" ? "active" : ""}`}
                  onClick={() => { setStaffFilter("pengelola"); setPage(1); }}
                >
                  Pengelola ({adminUsers.length})
                </button>
                <button
                  type="button"
                  className={`users-chip ${staffFilter === "pendidik" ? "active" : ""}`}
                  onClick={() => { setStaffFilter("pendidik"); setPage(1); }}
                >
                  Tutor &amp; Wali ({tutorUsers.length})
                </button>
                {pendingAllStaffCount > 0 && (
                  <button
                    type="button"
                    className={`users-chip amber ${staffFilter === "pending" ? "active" : ""}`}
                    onClick={() => { setStaffFilter("pending"); setPage(1); }}
                  >
                    Belum digenerate ({pendingAllStaffCount})
                  </button>
                )}
              </div>
            ) : (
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
                    ? "Cari nama atau NISN siswa…"
                    : tab === "parents"
                      ? "Cari orang tua atau siswa…"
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

        {/* Daftar Staf & Tutor */}
        {tab === "staff" && (
          <div className="users-list-wrap">
            {pagedStaff.length > 0 ? (
              <div className="users-list">
                {pagedStaff.map(u => {
                  const codes = [...new Set([
                    ...data.subjects.filter(s => s.teacherId === u.id).map(s => s.code),
                    ...data.assignments.filter(a => a.userId === u.id).map(a => data.subjects.find(s => s.id === a.subjectId)?.code ?? "")
                  ].filter(Boolean))];
                  const waliRooms = activeClasses.filter(c => c.waliId === u.id).map(c => c.name);
                  const cleanEmail = isSyntheticEmail(u.email) ? "" : u.email;
                  const needsGenerate = !u.hasPassword || !u.username;
                  const isSelf = u.id === data.user.id;
                  const effectiveRoles = [
                    ...accountRoles(u).map(r => ROLE_LABELS[r] || r),
                    ...(waliRooms.length > 0 && !accountRoles(u).includes("wali") ? ["Wali Kelas"] : [])
                  ];
                  const displayName = formatPersonName(u);
                  return (
                    <div key={u.id} className={`user-row ${!u.active ? "is-inactive" : ""}`}>
                      <div className="user-row-main">
                        <div className={`user-avatar ${avatarTone(u.role)}`} aria-hidden="true">
                          {initialsOf(u.name)}
                        </div>
                        <div className="user-row-info">
                          <div className="user-row-title">
                            <strong>{displayName}</strong>
                            <span className={`ta-pill with-dot ${!u.active ? "neutral" : needsGenerate ? "amber" : "green"}`}>
                              <i />
                              {!u.active ? "Nonaktif" : needsGenerate ? "Belum digenerate" : "Aktif"}
                            </span>
                          </div>
                          <div className="user-row-meta">
                            {u.username ? (
                              <button
                                type="button"
                                className="user-handle-btn"
                                title={`Salin username ${u.username}`}
                                aria-label={`Salin ${u.username}`}
                                onClick={() => {
                                  void navigator.clipboard?.writeText(u.username || "");
                                  onToast(`Username "${u.username}" disalin.`);
                                }}
                              >
                                <span className="username-mono">@{u.username}</span>
                                <Copy size={12} />
                              </button>
                            ) : (
                              <span className="user-meta-muted">Belum ada username</span>
                            )}
                            {effectiveRoles.map(roleLabel => (
                              <span key={roleLabel} className="user-role-tag">{roleLabel}</span>
                            ))}
                            {waliRooms.length > 0 && (
                              <span className="user-meta-detail">Wali: {waliRooms.join(", ")}</span>
                            )}
                            {codes.length > 0 && (
                              <span className="user-meta-detail">Mapel: {codes.join(", ")}</span>
                            )}
                            {u.nip && <span className="user-meta-detail">NIP {u.nip}</span>}
                            {cleanEmail && (
                              <span className="user-meta-detail"><SafeEmail email={cleanEmail} /></span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="user-row-actions">
                        <button
                          type="button"
                          className={`button tiny ${needsGenerate ? "primary" : "secondary"}`}
                          disabled={busy || !u.active}
                          onClick={() => void generateSingle(u)}
                          title={needsGenerate ? "Buat username & sandi awal" : "Reset kata sandi ke sandi awal"}
                        >
                          <KeyRound size={13} />{needsGenerate ? "Generate" : "Reset Sandi"}
                        </button>
                        {data.user.role === "admin" && !data.impersonator && !isSelf && u.active && (
                          <button
                            type="button"
                            className="button tiny secondary"
                            disabled={busy}
                            onClick={() => void loginAsUser(u)}
                            title={`Masuk sebagai ${displayName}`}
                          >
                            <LogIn size={13} />Login As
                          </button>
                        )}
                        <button
                          type="button"
                          className="icon-button"
                          title="Sunting pengguna"
                          aria-label={`Sunting ${u.name}`}
                          onClick={() => onEditUser(u)}
                        >
                          <Pencil size={15} />
                        </button>
                        {!isSelf && (
                          <button
                            type="button"
                            className="icon-button danger-icon"
                            title="Hapus pengguna"
                            aria-label={`Hapus ${u.name}`}
                            disabled={busy}
                            onClick={() => void deleteUser(u)}
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="empty">
                <div className="empty-icon"><ShieldCheck size={24} strokeWidth={1.5} /></div>
                <h3>Tidak ada pengguna ditemukan</h3>
                <p>Ubah kata kunci pencarian, pilih filter lain, atau tambahkan pengguna baru.</p>
              </div>
            )}
          </div>
        )}

        {/* Daftar Siswa */}
        {tab === "students" && (
          <div className="table-scroll">
            <table className="responsive-table ta-table">
              <thead>
                <tr>
                  <th style={{ width: 54 }}>NO</th>
                  <th>SISWA</th>
                  <th>NISN</th>
                  <th>ROMBEL</th>
                  <th>STATUS PORTAL</th>
                  <th style={{ width: 170, textAlign: "right" }}>AKSI</th>
                </tr>
              </thead>
              <tbody>
                {pagedStudents.map((s, idx) => {
                  const expires = data.portalKeys?.[s.id];
                  return (
                    <tr key={s.id}>
                      <td data-label="No" className="ta-no-cell">{startIdx + idx + 1}</td>
                      <td data-label="Siswa">
                        <strong className="ta-user-name">{s.name}</strong>
                        <small className="cell-sub">{s.gender === "L" ? "Laki-laki" : "Perempuan"}</small>
                      </td>
                      <td data-label="NISN">
                        <span className="username-mono">{s.nisn || s.nis || "—"}</span>
                      </td>
                      <td data-label="Rombel">{className(s.classroomId)}</td>
                      <td data-label="Portal">
                        {expires ? (
                          <span className="ta-pill with-dot green">
                            <i />
                            Aktif s.d. {new Date(expires).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" })}
                          </span>
                        ) : (
                          <span className="ta-pill with-dot neutral"><i />Belum dibuat</span>
                        )}
                      </td>
                      <td data-label="Aksi" className="ta-actions-cell">
                        <div className="row-actions" style={{ justifyContent: "flex-end" }}>
                          <button
                            type="button"
                            className={`button tiny ${expires ? "secondary" : "primary"}`}
                            disabled={busy}
                            onClick={() => onOpenPortal(s)}
                          >
                            <KeyRound size={13} />{expires ? "Kelola Akses" : "Buat Akses"}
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
        )}

        {/* Daftar Orang Tua / Wali */}
        {tab === "parents" && (
          <div className="table-scroll">
            <table className="responsive-table ta-table">
              <thead>
                <tr>
                  <th style={{ width: 54 }}>NO</th>
                  <th>ORANG TUA / WALI</th>
                  <th>SISWA (ANAK)</th>
                  <th>ROMBEL</th>
                  <th>STATUS PORTAL</th>
                  <th style={{ width: 170, textAlign: "right" }}>AKSI</th>
                </tr>
              </thead>
              <tbody>
                {pagedParents.map((s, idx) => {
                  const expires = data.portalKeys?.[s.id];
                  return (
                    <tr key={s.id}>
                      <td data-label="No" className="ta-no-cell">{startIdx + idx + 1}</td>
                      <td data-label="Orang Tua / Wali">
                        <strong className="ta-user-name">{s.guardian?.trim() || <span className="muted">Belum diisi</span>}</strong>
                      </td>
                      <td data-label="Siswa">
                        <strong className="ta-user-name">{s.name}</strong>
                        <small className="cell-sub">NISN {s.nisn || "—"}</small>
                      </td>
                      <td data-label="Rombel">{className(s.classroomId)}</td>
                      <td data-label="Portal">
                        {expires ? (
                          <span className="ta-pill with-dot green">
                            <i />
                            Aktif s.d. {new Date(expires).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" })}
                          </span>
                        ) : (
                          <span className="ta-pill with-dot neutral"><i />Belum dibuat</span>
                        )}
                      </td>
                      <td data-label="Aksi" className="ta-actions-cell">
                        <div className="row-actions" style={{ justifyContent: "flex-end" }}>
                          <button
                            type="button"
                            className={`button tiny ${expires ? "secondary" : "primary"}`}
                            disabled={busy}
                            onClick={() => onOpenPortal(s)}
                          >
                            <UserCheck size={13} />{expires ? "Kelola Akses" : "Buat Akses"}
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
                      const text = genStaffResult.map((r, i) => `${i + 1}\t${r.username}\t${r.name}\t${initialPassword}`).join("\n");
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
                        <td><code>{initialPassword}</code></td>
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
