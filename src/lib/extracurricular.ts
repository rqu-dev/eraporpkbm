import type { ActivityResult, Homeroom } from "./types";

export function activityRows(home?: Pick<Homeroom, "activities" | "extracurricular">): ActivityResult[] {
  if (home?.activities) return home.activities;
  return (home?.extracurricular || "").split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
    // Format umum: "Nama (Predikat) - Keterangan". Toleran terhadap spasi/tanda hubung yang tidak konsisten.
    const sep = line.match(/\s[-–—]\s*/);
    const activity = sep && sep.index !== undefined ? line.slice(0, sep.index).trim() : line;
    const description = sep && sep.index !== undefined ? line.slice(sep.index + sep[0].length).trim() : "";
    const parts = /^(.*)\s+\(([^()]+)\)\s*$/.exec(activity);
    return { name: (parts?.[1] ?? activity).trim(), rating: (parts?.[2] ?? "").trim(), description };
  });
}

export function activityText(rows: ActivityResult[]) {
  return rows.map(r => `${r.name}${r.rating ? ` (${r.rating})` : ""}${r.description ? ` - ${r.description}` : ""}`).join("\n");
}
