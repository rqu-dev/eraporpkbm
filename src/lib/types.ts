export type Role = "admin" | "operator" | "tutor" | "wali" | "kepala" | "siswa";
export type Kind = "classrooms" | "students" | "subjects" | "objectives" | "assessments" | "assessmentScores" | "grades" | "midtermGrades" | "homeroom" | "reports" | "users" | "assignments" | "extracurricularAssignments" | "lessonPlans" | "attendanceSessions" | "learningMedia";
export interface Base { id: string; version: number; updatedAt: string; source?: string }
export interface Classroom extends Base { name: string; program: "A" | "B" | "C"; phase: string; level: string; semester: string; tutorId: string; waliId: string }
export interface StudentTransfer {
  id: string;
  direction: "out" | "in";
  date: string;
  classLevel: string;
  schoolName?: string;
  academicYear?: string;
  reason?: string;
}
export interface Student extends Base {
  name: string;
  nisn: string;
  nis: string;
  gender: "L" | "P";
  birthPlace: string;
  birthDate: string;
  classroomId: string;
  guardian: string;
  religion?: string;
  familyStatus?: string;
  childOrder?: string;
  address?: string;
  phone?: string;
  originSchool?: string;
  acceptedClass?: string;
  acceptedDate?: string;
  fatherName?: string;
  motherName?: string;
  parentAddress?: string;
  parentPhone?: string;
  fatherJob?: string;
  motherJob?: string;
  guardianAddress?: string;
  guardianPhone?: string;
  guardianJob?: string;
  photo?: string;
  transfers?: StudentTransfer[];
}
export interface Subject extends Base { name: string; shortName?: string; code: string; dapodikId?: string; program: "A" | "B" | "C"; group: "Umum" | "Pilihan" | "Pemberdayaan" | "Keterampilan"; skk: number; teacherId: string; semester: string; order?: number; reportName?: string }
export type KktpApproach = "deskripsi" | "rubrik" | "interval";
export interface KktpIntervalBand {
  min: number;
  max: number;
  label: string;
  followUp: string;
}
export interface KktpConfig {
  approach: KktpApproach;
  passThreshold?: number;
  minRubricLevel?: "Layak" | "Cakap" | "Mahir";
  criteriaText?: string;
  intervals?: KktpIntervalBand[];
  updatedAt?: string;
}
export interface Objective extends Base {
  subjectId: string;
  code: string;
  description: string;
  criterion: string;
  experience: "Memahami" | "Mengaplikasi" | "Merefleksi";
  phase?: "A" | "B" | "C" | "D" | "E" | "F";
  level?: string;
  kktpType?: KktpApproach;
  kktpMinScore?: number | null;
  learningOutcome?: string;
  reference?: string;
  curriculumVersionId?: string;
}
export interface Assessment extends Base { name: string; classroomId: string; subjectId: string; objectiveId: string; type: "Formatif" | "Sumatif"; weight: number; date: string }
export interface AssessmentScore extends Base { assessmentId: string; studentId: string; score: number | null; feedback: string }
export interface GradeCalculation { formula: string; at: string; inputs: { assessmentId: string; version: number; weight: number; score?: AssessmentScore }[] }
export type GradeWorkflowStatus = "DRAF" | "TERKIRIM" | "PERLU_REVISI" | "TERVERIFIKASI";
export interface Grade extends Base {
  studentId: string;
  subjectId: string;
  semester: string;
  score: number | null;
  description: string;
  calculation?: GradeCalculation;
  achievedObjectiveIds?: string[];
  improvementObjectiveIds?: string[];
  originalScore?: number | null;
  remedialScore?: number | null;
  remedialPolicy?: "tertinggi" | "terbaru";
  remedialNote?: string;
  workflowStatus?: GradeWorkflowStatus;
  reviewNote?: string;
  submittedAt?: string;
  reviewedBy?: string;
  reviewedAt?: string;
}
// Nilai Penilaian Tengah Semester (PTS): laporan kemajuan, terpisah dari nilai rapor akhir
// dan tidak pernah dihitung otomatis ke nilai rapor maupun snapshot rapor terbit.
export interface MidtermGrade extends Base {
  studentId: string;
  subjectId: string;
  semester: string;
  score: number | null;
  description: string;
}
export type HabitCode = "K1" | "K2" | "K3" | "K4" | "K5" | "K6" | "K7";
export type HabitRating = "SB" | "B" | "MB" | "PB" | "BT";
export interface ActivityResult { name: string; rating: string; description: string }
export interface Homeroom extends Base { studentId: string; semester: string; sick: number; permitted: number; absent: number; note: string; extracurricular: string; activities?: ActivityResult[]; cocurricular: string; achievement: string; decision: string; rubric?: Record<string, string>; habits?: Partial<Record<HabitCode, HabitRating>> }
export interface Account extends Base { name: string; titlePrefix?: string; titleSuffix?: string; email: string; role: Role; extraRoles?: Role[]; active: boolean; nip?: string; username?: string; mustChangePassword?: boolean; studentId?: string; photo?: string }
export interface CurriculumVersion { id: string; title: string; edition: string; source: string; program: string; content: string; at: string }
export interface Assignment extends Base { userId: string; subjectId: string; classroomId: string }
export interface ExtracurricularAssignment extends Base { userId: string; activity: string; semester: string }
export interface BootUser extends Account { hasPassword: boolean; lastSeenAt?: string }
export interface Institution {
  name: string;
  postalCode?: string;
  npsn: string;
  nss?: string;
  address: string;
  village?: string;
  district?: string;
  city: string;
  province?: string;
  website?: string;
  head: string;
  headNip: string;
  headTitle?: string;
  signatureLayout?: "resmi-2-baris" | "sejajar-3-kolom";
  headSignature?: string;
  showSkkOnReport?: boolean;
  enableCocurricularPrograms?: boolean;
  enabledPrograms?: ("A" | "B" | "C")[];
  phone: string;
  email: string;
  semester: string;
  reportDate: string;
  curriculum: string;
  logo: string;
}
export interface ReportSnapshot { institution: Institution; supplementSchool?: Partial<Institution>; student: Student; classroom: Classroom; grades: (Grade & { subject: Subject })[]; homeroom: Homeroom; waliName: string; waliNip?: string; templateVersion: string }
export interface Report extends Base { studentId: string; semester: string; revision: number; status: "SUBMITTED" | "REVIEWED" | "PUBLISHED"; reason: string; snapshot: ReportSnapshot; checksum: string; publishedAt: string }
export interface Audit { id: string; at: string; actor: string; action: string; detail: string; device?: string }
// mode "test": tes koneksi; "semester": ambil data semester aktif; "all": ambil semua data.
// Token Web Service TIDAK pernah disimpan di sini; hanya penanda hasToken.
export interface Connection { name?: string; url: string; npsn?: string; mode?: "test" | "semester" | "all"; status: string; checkedAt: string; lastSync: string; hasToken?: boolean; lastCounts?: Record<string, number> }
export interface StageDiffChange { field: string; label: string; before: string; after: string }
export interface StageDiffItem { entity: "classrooms" | "students" | "gtk"; id: string; name: string; status: "new" | "updated" | "missing" | "conflict"; changes?: StageDiffChange[]; note?: string }
export interface StageDiffSummary { newCount: number; updatedCount: number; unchangedCount: number; missingCount: number; conflictCount: number; items: StageDiffItem[] }
export interface DapodikLesson { id: string; classroomId: string; subjectCode: string; subjectName: string; teacherPtkId: string; jamPerMinggu: string; statusKurikulum: string; indukId: string }
export interface BatchJob { id: string; kind: "pdf-zip"; status: "queued" | "running" | "done" | "failed"; progress: number; total: number; classroomId?: string; docType: string; error?: string; createdAt: string; updatedAt: string; fileName?: string }
export type AiProvider = "local" | "gemini" | "openai";
export interface AiRolePolicy { enabled: boolean; generateTp: boolean; analyzeLearning: boolean; draftDescription: boolean; dailyLimit: number }
export interface AiConfig { provider: AiProvider; model: string; baseUrl: string; hasApiKey: boolean; rolePolicies: Record<Role, AiRolePolicy> }
export interface GeneratedTpDraft { code: string; description: string; criterion: string; experience: "Memahami" | "Mengaplikasi" | "Merefleksi"; learningOutcome: string; reference: string }
export interface LearningAction {
  label: string;
  reason: string;
  kind: "grade" | "homeroom" | "objective" | "report";
  classroomId?: string;
  subjectId?: string;
  studentId?: string;
}

export interface LearningAnalysisReport {
  generatedAt: string;
  provider: AiProvider;
  scopeLabel: string;
  summary: string;
  strengths: string[];
  priorities: string[];
  recommendations: string[];
  actions?: LearningAction[];
  metrics: {
    studentCount: number;
    subjectCount: number;
    gradeCount: number;
    averageScore: number | null;
    masteryHigh: number;
    masteryMid: number;
    masteryLow: number;
    emptyGrades: number;
    atRiskCount: number;
  };
}
export interface StudentPromotionInsight {
  studentId: string;
  name: string;
  nisn: string;
  currentAvg: number | null;
  previousAvg: number | null;
  delta: number | null;
  previousSemester: string | null;
  filledSubjects: number;
  totalSubjects: number;
  belowKktpCount: number;
  absentCount: number;
  status: "siap" | "pembinaan" | "risiko" | "belum_lengkap";
  recommendation: string;
  rationale: string;
}
export interface PromotionAnalysisReport {
  generatedAt: string;
  provider: AiProvider;
  classroomId: string;
  classroomName: string;
  program: "A" | "B" | "C";
  level: string;
  semester: string;
  previousSemester: string | null;
  isFinalLevel: boolean;
  summary: string;
  highlights: string[];
  recommendations: string[];
  metrics: {
    studentCount: number;
    classAvgCurrent: number | null;
    classAvgPrevious: number | null;
    classDelta: number | null;
    readyCount: number;
    coachingCount: number;
    atRiskCount: number;
    incompleteCount: number;
    improvedCount: number;
    declinedCount: number;
  };
  students: StudentPromotionInsight[];
}
export interface GradingLock {
  locked: boolean;
  openDate?: string;
  closeDate?: string;
  lockDate?: string;
  lockedClassIds?: string[];
  note?: string;
}
export interface CentralSyncConfirmation {
  status: "unconfirmed" | "confirmed" | "failed";
  actor: string;
  at: string;
  note?: string;
}
export type LearningMediaType = "Video" | "Dokumen/PDF" | "Presentasi" | "Tautan Web" | "LKPD/Latihan" | "Audio/Gambar";
export interface MediaAttachment {
  title: string;
  type: LearningMediaType;
  url: string;
  description?: string;
}
export interface LearningMedia extends Base {
  classroomId: string;
  subjectId: string;
  teacherId: string;
  semester: string;
  title: string;
  type: LearningMediaType;
  url: string;
  description: string;
  lessonPlanId?: string;
  objectiveIds?: string[];
  publishedToStudent: boolean;
}
export interface LessonPlan extends Base {
  classroomId: string;
  subjectId: string;
  teacherId: string;
  semester: string;
  title: string;
  meetingCount: number;
  durationJp: number;
  learningMode: "Tatap Muka" | "Tutorial" | "Mandiri" | "Campuran";
  objectiveIds: string[];
  dimensions: string[];
  studentReadiness: string;
  materialCharacteristics: string;
  pedagogicalPractice: string;
  learningPartnership: string;
  learningEnvironment: string;
  digitalTools: string;
  openingActivities: string;
  understandActivities: string;
  applyActivities: string;
  reflectActivities: string;
  closingActivities: string;
  diagnosticAssessment: string;
  formativeAssessment: string;
  summativeAssessment: string;
  lkpdNotes: string;
  readingMaterials: string;
  rubricNotes: string;
  reflectionNotes?: string;
  mediaItems?: MediaAttachment[];
}
export type AttendanceStatus = "H" | "S" | "I" | "A";
export interface AttendanceEntry {
  status: AttendanceStatus;
  note?: string;
}
export interface AttendanceSession extends Base {
  classroomId: string;
  subjectId: string;
  teacherId: string;
  semester: string;
  date: string;
  meetingNo: number;
  topic: string;
  lessonPlanId?: string;
  notes?: string;
  records: Record<string, AttendanceEntry>;
}
export interface Boot {
  empowermentSubjectIds: Record<string, string[]>;
  classMappings: Record<string, ClassMapping>;
  user: Account; institution: Institution; classrooms: Classroom[]; students: Student[]; subjects: Subject[];
  curriculumVersions: CurriculumVersion[]; objectives: Objective[]; assessments: Assessment[]; assessmentScores: AssessmentScore[];
  grades: Grade[]; midtermGrades?: MidtermGrade[]; homeroom: Homeroom[]; reports: Report[]; users: BootUser[]; assignments: Assignment[]; extracurricularAssignments: ExtracurricularAssignment[];
  lessonPlans?: LessonPlan[]; attendanceSessions?: AttendanceSession[]; learningMedia?: LearningMedia[];
  audit: Audit[];
  connection: Connection;
  staged: { id: string; at: string; counts: Record<string, number>; warnings?: string[]; diff?: StageDiffSummary } | null;
  revisions?: Record<string, string>;
  reportLockedStudentIds?: string[];
  portalKeys?: Record<string, number>;
  dapodikLessons?: DapodikLesson[];
  jobs?: BatchJob[];
  sentReceipts?: Record<string, { sent: number; total: number }>;
  centralSyncConfirmations?: Record<string, CentralSyncConfirmation>;
  aiPolicy: AiRolePolicy;
  aiConfig?: AiConfig;
  serverHost?: string;
  impersonator?: { id: string; name: string } | null;
  supplementVisibility?: Record<string, boolean>;
  gradingLock?: GradingLock;
  extracurricularCatalog?: string[];
  extracurricularResults?: { studentId: string; name: string; score: string; description: string }[];
  kktpConfigs?: Record<string, KktpConfig>;
}
export type SubjectDisplay = Partial<Pick<Subject, "order" | "shortName" | "reportName" | "group" | "skk">> & { excluded?: true };
export interface ClassMapping { version: number; subjects: Record<string, SubjectDisplay> }
