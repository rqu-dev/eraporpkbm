import { setting, setSetting } from "./db";
import { mappedSubjects } from "./domain";
import { compareSubjectOrder } from "./referensi";
import type { ClassMapping, Classroom, Subject } from "./types";

function key(c: Classroom) {
  return `classMapping:${c.semester}:${c.program}:${c.id}`;
}

export function classMapping(c: Classroom): ClassMapping {
  return setting<ClassMapping>(key(c), { version: 0, subjects: {} });
}

export function saveClassMapping(c: Classroom, mapping: ClassMapping) {
  setSetting(key(c), mapping);
}

export function subjectsForReport(subjects: Subject[], classroom: Classroom, semester: string) {
  const mapping = classMapping(classroom);
  if (classroom.semester !== semester) return [];
  return mappedSubjects(subjects, classroom, mapping)
    .sort((a, b) => compareSubjectOrder(a, b, classroom.phase))
    .map((s, i) => ({ ...s, order: i + 1 }));
}
