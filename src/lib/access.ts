import type { Account, Role } from "./types";

export const staffRoles = ["admin", "operator", "tutor", "wali", "kepala"] as const;
export const initialPassword = "pkbm123456";

export function accountRoles(user: Pick<Account, "role" | "extraRoles">): Role[] {
  return [...new Set([user.role, ...(user.extraRoles || [])])];
}

/**
 * Membentuk username bersih tanpa titik pemisah antar kata nama:
 * - "Adelia Isroleta" -> "adeliaisroleta"
 * - "Nike Putri Pandan Wangi" -> "nikeputripandanwangi"
 * - "Rr Suparsinah D" -> "rrsuparsinahd"
 * - "Hj. Rita Indriani" -> "hj.ritaindriani"
 * - Bila preferNip=true dan NIP angka >= 8 digit tersedia -> gunakan NIP (mis. "199204092024212027")
 */
export function buildCleanUsername(
  name: string,
  options?: { nip?: string; preferNip?: boolean; used?: Set<string>; fallback?: string }
): string {
  const cleanNip = (options?.nip || "").replace(/\s+/g, "");
  let base = "";
  if (options?.preferNip && /^\d{8,30}$/.test(cleanNip)) {
    base = cleanNip;
  } else {
    const normalized = name
      .toLowerCase()
      .trim()
      .replace(/,/g, " ")
      .replace(/\s+/g, "")
      .replace(/[^a-z0-9.]/g, "")
      .replace(/\.{2,}/g, ".")
      .replace(/^\.+|\.+$/g, "")
      .slice(0, 50);
    base = normalized || options?.fallback || "user";
    if (!/^[a-z0-9]/.test(base)) base = `user${base.replace(/[^a-z0-9]/g, "")}`;
  }
  const used = options?.used;
  if (!used) return base;
  let candidate = base;
  for (let n = 2; used.has(candidate.toLowerCase()); n++) {
    candidate = `${base}${n}`;
  }
  return candidate;
}

export const dimensions = [
  "Keimanan dan ketakwaan terhadap Tuhan Yang Maha Esa",
  "Kewargaan",
  "Penalaran kritis",
  "Kreativitas",
  "Kolaborasi",
  "Kemandirian",
  "Kesehatan",
  "Komunikasi"
] as const;
