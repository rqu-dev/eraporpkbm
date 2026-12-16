import type { GradingLock } from "./types";

function todayJakarta() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
}

export function gradingLockReason(lock: GradingLock | undefined, classroomId?: string): string | null {
  if (!lock) return null;
  if (lock.locked) return lock.note?.trim() || "Periode input nilai ditutup oleh Administrator.";
  if (classroomId && lock.lockedClassIds?.includes(classroomId)) return lock.note?.trim() || "Rombel ini dikunci untuk input nilai.";
  const today = todayJakarta();
  const openDate = lock.openDate && /^\d{4}-\d{2}-\d{2}$/.test(lock.openDate) ? lock.openDate : "";
  const closeDate = (lock.closeDate && /^\d{4}-\d{2}-\d{2}$/.test(lock.closeDate) ? lock.closeDate : "")
    || (lock.lockDate && /^\d{4}-\d{2}-\d{2}$/.test(lock.lockDate) ? lock.lockDate : "");
  if (openDate && today < openDate) return `Periode input nilai belum dibuka. Dimulai ${openDate}.`;
  if (closeDate && today > closeDate) return lock.note?.trim() || `Periode input nilai telah berakhir (${closeDate}).`;
  return null;
}

export function isGradingLocked(lock: GradingLock | undefined, classroomId?: string) {
  return gradingLockReason(lock, classroomId) !== null;
}
