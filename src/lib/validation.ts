import { z } from "zod";
const text = z.string().trim().max(300);
const id = z.string().min(1).max(150);
const program = z.enum(["A", "B", "C"]);
export const classMappingInput = z.object({
  classroomId: id, version: z.number().int().nonnegative(),
  records: z.array(z.object({
    id, version: z.number().int().positive(),
    display: z.object({
      excluded: z.literal(true).optional(),
      order: z.number().int().min(0).max(999).optional(),
      shortName: z.string().trim().max(40).optional(), reportName: text.optional(),
      group: z.enum(["Umum", "Pilihan", "Pemberdayaan", "Keterampilan"]).optional(),
      skk: z.number().min(0).max(1000).optional()
    }).strict()
  })).min(1).max(200)
});
export const studentTransferSchema = z.object({
  id: z.string().min(1).max(100).optional(),
  direction: z.enum(["out", "in"]),
  date: z.string().trim().max(40),
  classLevel: text.max(80),
  schoolName: text.max(200).optional(),
  academicYear: text.max(60).optional(),
  reason: z.string().trim().max(500).optional()
});
export const rasterDataUri = z.string().max(500_000).refine(v => !v || /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v), "Gambar harus PNG/JPEG/WebP");
export const schemas = {
  classrooms: z.object({ name: text.min(1), program, phase: text, level: text, semester: text.min(1), tutorId: text, waliId: text }),
  students: z.object({
    name: text.min(1),
    nisn: z.string().regex(/^(\d{10})?$/, "NISN harus 10 digit atau kosong"),
    nis: text,
    gender: z.enum(["L", "P"]),
    birthPlace: text,
    birthDate: text,
    classroomId: id,
    guardian: text,
    religion: text.optional(),
    familyStatus: text.optional(),
    childOrder: z.string().trim().max(20).optional(),
    address: z.string().trim().max(500).optional(),
    phone: text.optional(),
    originSchool: text.optional(),
    acceptedClass: text.optional(),
    acceptedDate: text.optional(),
    fatherName: text.optional(),
    motherName: text.optional(),
    parentAddress: z.string().trim().max(500).optional(),
    parentPhone: text.optional(),
    fatherJob: text.optional(),
    motherJob: text.optional(),
    guardianAddress: z.string().trim().max(500).optional(),
    guardianPhone: text.optional(),
    guardianJob: text.optional(),
    photo: rasterDataUri.optional()
  }),
  subjects: z.object({ name: text.min(1), shortName: z.string().trim().max(40).optional(), code: text.min(1), dapodikId: z.string().trim().max(120).regex(/^[0-9]*$/, "ID mapel Dapodik harus berupa angka.").optional(), program, group: z.enum(["Umum", "Pilihan", "Pemberdayaan", "Keterampilan"]), skk: z.coerce.number().min(0).max(1000), teacherId: text, semester: text.min(1), order: z.coerce.number().int().min(0).max(999).optional(), reportName: text.optional() }),
  objectives: z.object({
    subjectId: id,
    code: text.min(1),
    description: z.string().trim().min(1).max(3000),
    criterion: z.string().max(3000),
    experience: z.enum(["Memahami", "Mengaplikasi", "Merefleksi"]),
    phase: z.union([z.enum(["A", "B", "C", "D", "E", "F"]), z.literal("")]).optional().transform(v => v || undefined),
    level: z.string().trim().max(12).optional().transform(v => v || undefined),
    kktpType: z.enum(["deskripsi", "rubrik", "interval"]).optional(),
    kktpMinScore: z.union([z.coerce.number().min(0).max(100), z.null()]).optional(),
    learningOutcome: z.string().max(5000).optional(),
    reference: text.optional()
  }),
  assessments: z.object({ name: text.min(1), classroomId: id, subjectId: id, objectiveId: text, type: z.enum(["Formatif", "Sumatif"]), weight: z.coerce.number().min(0).max(1000), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).refine(a => a.type !== "Sumatif" || a.weight > 0, "Bobot sumatif harus lebih besar dari nol"),
  assessmentScores: z.object({ assessmentId: id, studentId: id, score: z.number().min(0).max(100).nullable(), feedback: z.string().max(3000) }),
  grades: z.object({
    studentId: id,
    subjectId: id,
    semester: text.min(1),
    score: z.number().min(0).max(100).nullable(),
    description: z.string().trim().max(3000),
    achievedObjectiveIds: z.array(id).max(30).optional(),
    improvementObjectiveIds: z.array(id).max(30).optional(),
    originalScore: z.number().min(0).max(100).nullable().optional(),
    remedialScore: z.number().min(0).max(100).nullable().optional(),
    remedialPolicy: z.enum(["tertinggi", "terbaru"]).optional(),
    remedialNote: z.string().trim().max(500).optional()
  }),
  midtermGrades: z.object({
    studentId: id,
    subjectId: id,
    semester: text.min(1),
    score: z.number().min(0).max(100).nullable(),
    description: z.string().trim().max(1500)
  }),
  homeroom: z.object({ studentId: id, semester: text.min(1), sick: z.coerce.number().int().min(0).max(366), permitted: z.coerce.number().int().min(0).max(366), absent: z.coerce.number().int().min(0).max(366), note: z.string().max(3000), extracurricular: z.string().max(3000),
    activities: z.array(z.object({ name: z.string().trim().min(1).max(3000), rating: z.string().trim().max(3000), description: z.string().trim().max(3000) })).optional(),
    cocurricular: z.string().max(3000), achievement: z.string().max(3000), decision: text }),
  users: z.object({ name: text.min(1), titlePrefix: z.string().trim().max(40).optional(), titleSuffix: z.string().trim().max(80).optional(), email: z.email().max(254).transform(s => s.toLowerCase()), username: z.string().trim().toLowerCase().max(64).regex(/^(?:[a-z0-9][a-z0-9._-]*)?$/, "Username hanya boleh berisi huruf kecil, angka, titik, garis bawah atau tanda hubung.").optional(), role: z.enum(["admin", "operator", "tutor", "wali", "kepala"]), active: z.boolean(), nip: z.string().trim().max(30).optional(), password: z.string().min(10).max(128).optional() }),
  assignments: z.object({ userId: id, subjectId: id, classroomId: id }),
  extracurricularAssignments: z.object({ userId: id, activity: z.string().trim().min(1).max(120), semester: text.min(1) }),
  lessonPlans: z.object({
    classroomId: id,
    subjectId: id,
    semester: text.min(1),
    title: z.string().trim().min(1).max(240),
    meetingCount: z.coerce.number().int().min(1).max(40),
    durationJp: z.coerce.number().int().min(1).max(200),
    learningMode: z.enum(["Tatap Muka", "Tutorial", "Mandiri", "Campuran"]),
    objectiveIds: z.array(id).min(1).max(30),
    dimensions: z.array(z.string().trim().min(1).max(120)).max(8),
    studentReadiness: z.string().trim().max(3000),
    materialCharacteristics: z.string().trim().max(3000),
    pedagogicalPractice: z.string().trim().max(2000),
    learningPartnership: z.string().trim().max(2000),
    learningEnvironment: z.string().trim().max(2000),
    digitalTools: z.string().trim().max(2000),
    openingActivities: z.string().trim().max(4000),
    understandActivities: z.string().trim().max(5000),
    applyActivities: z.string().trim().max(5000),
    reflectActivities: z.string().trim().max(4000),
    closingActivities: z.string().trim().max(3000),
    diagnosticAssessment: z.string().trim().max(3000),
    formativeAssessment: z.string().trim().max(3000),
    summativeAssessment: z.string().trim().max(3000),
    lkpdNotes: z.string().trim().max(4000),
    readingMaterials: z.string().trim().max(3000),
    rubricNotes: z.string().trim().max(4000),
    reflectionNotes: z.string().trim().max(3000).optional(),
    mediaItems: z.array(z.object({
      title: z.string().trim().min(1).max(180),
      type: z.enum(["Video", "Dokumen/PDF", "Presentasi", "Tautan Web", "LKPD/Latihan", "Audio/Gambar"]),
      url: z.string().trim().max(1000).refine(v => !v || /^https?:\/\/.+/i.test(v), "Tautan media harus diawali http:// atau https://"),
      description: z.string().trim().max(400).optional()
    })).max(20).optional()
  }),
  learningMedia: z.object({
    classroomId: id,
    subjectId: id,
    semester: text.min(1),
    title: z.string().trim().min(1).max(200),
    type: z.enum(["Video", "Dokumen/PDF", "Presentasi", "Tautan Web", "LKPD/Latihan", "Audio/Gambar"]),
    url: z.string().trim().min(1).max(1000).refine(v => /^https?:\/\/.+/i.test(v), "Tautan media harus diawali http:// atau https://"),
    description: z.string().trim().max(1000),
    lessonPlanId: z.string().trim().max(120).optional(),
    objectiveIds: z.array(id).max(20).optional(),
    publishedToStudent: z.boolean()
  }),
  attendanceSessions: z.object({
    classroomId: id,
    subjectId: z.string().trim().max(120),
    semester: text.min(1),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD"),
    meetingNo: z.coerce.number().int().min(1).max(200),
    topic: z.string().trim().min(1).max(500),
    lessonPlanId: z.string().trim().max(120).optional(),
    notes: z.string().trim().max(2000).optional(),
    records: z.record(id, z.object({
      status: z.enum(["H", "S", "I", "A"]),
      note: z.string().trim().max(240).optional()
    }))
  })
};
// Kontrak baris impor GTK setelah pengelompokan per email pada /api/import.
export const gtkRecordSchema = z.object({
  name: text.min(1),
  titlePrefix: z.string().trim().max(40).optional(),
  titleSuffix: z.string().trim().max(80).optional(),
  email: z.email().max(254).transform(s => s.toLowerCase()),
  role: z.enum(["admin", "operator", "tutor", "wali", "kepala"]),
  nip: z.string().trim().max(30),
  version: z.number().int().min(0),
  assignments: z.array(z.object({ subjectId: id, classroomId: id })).max(100)
});
export const institutionSchema = z.object({
  name: text.min(1),
  npsn: z.string().regex(/^([A-Za-z0-9]{1,20})?$/, "NPSN maksimal 20 karakter huruf/angka atau kosong"),
  nss: text.optional(),
  postalCode: z.string().trim().max(20).optional(),
  address: z.string().max(1000),
  village: text.optional(),
  district: text.optional(),
  city: text,
  province: text.optional(),
  website: text.optional(),
  head: text,
  headNip: text,
  headTitle: text.optional(),
  signatureLayout: z.enum(["resmi-2-baris", "sejajar-3-kolom"]).optional(),
  headSignature: rasterDataUri.optional(),
  showSkkOnReport: z.boolean().optional(),
  enableCocurricularPrograms: z.boolean().optional(),
  enabledPrograms: z.array(program).min(1).max(3).optional(),
  phone: text,
  email: z.union([z.email(), z.literal("")]),
  semester: text.min(1),
  reportDate: z.iso.date(),
  curriculum: text.min(1),
  logo: rasterDataUri
});
export function errorMessage(error: unknown) {
  if (error instanceof z.ZodError) return error.issues.map(i => `${i.path.join(".")}: ${i.message}`).join("; ");
  return error instanceof Error ? error.message : "Terjadi kesalahan.";
}
