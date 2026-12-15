import type { ActivityResult, Homeroom } from "./types";

export function activityRows(home?: Pick<Homeroom, "activities" | "extracurricular">): ActivityResult[] {
  if (home?.activities) return home.activities;
  return (home?.extracurricular || "").split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
    const [activity, ...details] = line.split(" - ");
    const parts = /^(.*) \(([^()]+)\)$/.exec(activity);
    return { name: parts?.[1] ?? activity, rating: parts?.[2] ?? "", description: details.join(" - ") };
  });
}

export function activityText(rows: ActivityResult[]) {
  return rows.map(r => `${r.name}${r.rating ? ` (${r.rating})` : ""}${r.description ? ` - ${r.description}` : ""}`).join("\n");
}
