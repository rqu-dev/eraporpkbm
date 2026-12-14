import type { Account, Role } from "./types";

export const staffRoles = ["admin", "operator", "tutor", "wali", "kepala"] as const;
export const initialPassword = "pkbm123456";
export const studentInitialPassword = "pkbm123456";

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

export const habitCodes = ["K1", "K2", "K3", "K4", "K5", "K6", "K7"] as const;
export const habitRatings = ["SB", "B", "MB", "PB", "BT"] as const;

export const HABITS_7KAIH: { code: (typeof habitCodes)[number]; label: string }[] = [
  { code: "K1", label: "Bangun pagi" },
  { code: "K2", label: "Beribadah" },
  { code: "K3", label: "Berolahraga" },
  { code: "K4", label: "Makan sehat dan bergizi" },
  { code: "K5", label: "Gemar belajar" },
  { code: "K6", label: "Bermasyarakat" },
  { code: "K7", label: "Tidur cepat" }
];

export const HABIT_RATING_LABELS: Record<(typeof habitRatings)[number], string> = {
  SB: "Sangat Berkembang",
  B: "Berkembang",
  MB: "Mulai Berkembang",
  PB: "Perlu Bimbingan",
  BT: "Belum Teramati"
};
