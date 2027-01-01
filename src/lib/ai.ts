import { z } from "zod";
import { all, audit, get, institution, put, setSetting, setting } from "./db";
import { canAccessClass, canTeach, composeCompetencyDescription, isFinalLevel, mappedSubjects, scoreDisplay } from "./domain";
import { classMapping } from "./class-mapping";
import { assertRole } from "./service";
import type {
  Account,
  AiConfig,
  AiProvider,
  AiRolePolicy,
  LessonPlan,
  Assessment,
  Assignment,
  Classroom,
  CurriculumVersion,
  GeneratedTpDraft,
  Grade,
  Homeroom,
  LearningAnalysisReport,
  Objective,
  PromotionAnalysisReport,
  Report,
  Role,
  Student,
  StudentPromotionInsight,
  Subject
} from "./types";

const PHASE_META: Record<string, { label: string; program: "A" | "B" | "C"; levelHint: string; verbs: Record<"Memahami" | "Mengaplikasi" | "Merefleksi", string[]>; context: string }> = {
  A: {
    label: "Fase A (Paket A · Setara Kelas 1–2)",
    program: "A",
    levelHint: "fondasi literasi, numerasi dasar, dan pengenalan lingkungan sekitar",
    verbs: {
      Memahami: ["mengenali", "menyebutkan", "menjelaskan secara sederhana"],
      Mengaplikasi: ["mempraktikkan", "mencontohkan", "menggunakan dalam kegiatan sehari-hari"],
      Merefleksi: ["menceritakan kembali pengalaman", "menunjukkan sikap positif saat"]
    },
    context: "konteks kehidupan sehari-hari dan pengalaman konkret"
  },
  B: {
    label: "Fase B (Paket A · Setara Kelas 3–4)",
    program: "A",
    levelHint: "pemahaman konsep dasar dan penerapan terarah",
    verbs: {
      Memahami: ["mengidentifikasi", "menjelaskan konsep", "mengelompokkan"],
      Mengaplikasi: ["menerapkan", "menyelesaikan permasalahan sederhana terkait", "mendemonstrasikan"],
      Merefleksi: ["menyimpulkan pembelajaran tentang", "mengevaluasi kebiasaan belajar dalam"]
    },
    context: "konteks lingkungan keluarga, masyarakat, dan aktivitas belajar mandiri"
  },
  C: {
    label: "Fase C (Paket A · Setara Kelas 5–6)",
    program: "A",
    levelHint: "penguatan konsep terpadu dan pemecahan masalah kontekstual",
    verbs: {
      Memahami: ["menguraikan", "membandingkan", "menjelaskan hubungan antar konsep"],
      Mengaplikasi: ["menerapkan strategi untuk menyelesaikan", "merancang karya atau solusi sederhana tentang"],
      Merefleksi: ["merefleksikan manfaat dan tantangan dalam", "menilai ketepatan langkah penyelesaian"]
    },
    context: "pemecahan masalah kontekstual dan proyek sederhana kesetaraan"
  },
  D: {
    label: "Fase D (Paket B · Setara Kelas 7–9)",
    program: "B",
    levelHint: "penalaran analitis, kolaborasi, dan penerapan lintas konteks",
    verbs: {
      Memahami: ["menganalisis konsep dan prinsip", "menelaah keterkaitan", "menginterpretasikan informasi tentang"],
      Mengaplikasi: ["menerapkan prinsip dan prosedur untuk memecahkan masalah", "merancang proyek terapan mengenai"],
      Merefleksi: ["mengevaluasi proses dan hasil belajar dalam", "merefleksikan dampak penerapan"]
    },
    context: "studi kasus nyata, pemberdayaan masyarakat, dan proyek mandiri"
  },
  E: {
    label: "Fase E (Paket C · Setara Kelas 10)",
    program: "C",
    levelHint: "penalaran kritis, sintesis konsep, dan aplikasi vokasional/sosial",
    verbs: {
      Memahami: ["menganalisis secara kritis struktur dan konsep", "mengevaluasi berbagai perspektif mengenai"],
      Mengaplikasi: ["mengembangkan solusi berbasis bukti terhadap permasalahan", "mengimplementasikan rancangan kerja terkait"],
      Merefleksi: ["merefleksikan efektivitas strategi dan etika dalam", "merumuskan rencana perbaikan berkelanjutan pada"]
    },
    context: "isu aktual, kesiapan kerja, dan kemandirian warga belajar"
  },
  F: {
    label: "Fase F (Paket C · Setara Kelas 11–12)",
    program: "C",
    levelHint: "pendalaman kompetensi, kreasi mandiri, dan kesiapan pasca-kesetaraan",
    verbs: {
      Memahami: ["mensintesis konsep mendalam dan teori terapan mengenai", "mengkaji secara komprehensif permasalahan"],
      Mengaplikasi: ["merancang dan mengeksekusi proyek inovatif terkait", "memecahkan masalah kompleks secara mandiri dalam"],
      Merefleksi: ["mengevaluasi dampak jangka panjang serta merefleksikan pembelajaran", "mempresentasikan hasil kajian dan refleksi kritis atas"]
    },
    context: "karya mandiri, kewirausahaan, studi lanjut, dan dunia kerja"
  }
};

export function defaultAiConfig(): AiConfig {
  return {
    provider: "local",
    model: "gemini-2.5-flash",
    baseUrl: "",
    hasApiKey: false,
    rolePolicies: {
      admin: { enabled: true, generateTp: true, analyzeLearning: true, draftDescription: true, dailyLimit: 0 },
      operator: { enabled: false, generateTp: false, analyzeLearning: false, draftDescription: false, dailyLimit: 10 },
      tutor: { enabled: true, generateTp: true, analyzeLearning: true, draftDescription: true, dailyLimit: 30 },
      wali: { enabled: true, generateTp: false, analyzeLearning: true, draftDescription: true, dailyLimit: 25 },
      kepala: { enabled: true, generateTp: false, analyzeLearning: true, draftDescription: false, dailyLimit: 30 },
      siswa: { enabled: false, generateTp: false, analyzeLearning: false, draftDescription: false, dailyLimit: 0 }
    }
  };
}

export function getAiConfig(): AiConfig {
  const base = defaultAiConfig();
  const saved = setting<Partial<AiConfig>>("aiConfig", {});
  const rolePolicies = { ...base.rolePolicies };
  if (saved.rolePolicies) {
    for (const role of Object.keys(rolePolicies) as Role[]) {
      if (saved.rolePolicies[role]) {
        rolePolicies[role] = { ...rolePolicies[role], ...saved.rolePolicies[role] };
      }
    }
  }
  return {
    provider: saved.provider || base.provider,
    model: saved.model ?? base.model,
    baseUrl: saved.baseUrl ?? base.baseUrl,
    hasApiKey: Boolean(setting<string>("aiApiKey", "")),
    rolePolicies
  };
}

export function getRoleAiPolicy(role: Role): AiRolePolicy {
  return getAiConfig().rolePolicies[role];
}

const rolePolicySchema = z.object({
  enabled: z.boolean(),
  generateTp: z.boolean(),
  analyzeLearning: z.boolean(),
  draftDescription: z.boolean(),
  dailyLimit: z.coerce.number().int().min(0).max(1000)
});

const aiConfigSchema = z.object({
  provider: z.enum(["local", "gemini", "openai"]),
  model: z.string().trim().max(120),
  baseUrl: z.string().trim().max(300).refine(v => !v || /^https?:\/\//i.test(v), "URL endpoint harus diawali http:// atau https://"),
  apiKey: z.string().trim().max(300).optional(),
  clearApiKey: z.boolean().optional(),
  rolePolicies: z.object({
    admin: rolePolicySchema,
    operator: rolePolicySchema,
    tutor: rolePolicySchema,
    wali: rolePolicySchema,
    kepala: rolePolicySchema,
    siswa: rolePolicySchema
  })
});

export function saveAiConfig(user: Account, raw: unknown): AiConfig {
  assertRole(user, ["admin"]);
  const parsed = aiConfigSchema.parse(raw);
  if (parsed.clearApiKey) {
    setSetting("aiApiKey", "");
  } else if (parsed.apiKey) {
    setSetting("aiApiKey", parsed.apiKey);
  }
  setSetting("aiConfig", {
    provider: parsed.provider,
    model: parsed.model || (parsed.provider === "openai" ? "gpt-4o-mini" : "gemini-2.5-flash"),
    baseUrl: parsed.baseUrl,
    rolePolicies: parsed.rolePolicies
  });
  audit(user.name, "Perbarui pengaturan AI", `Provider: ${parsed.provider}`);
  return getAiConfig();
}

export function assertAiAccess(user: Account, capability: "generateTp" | "analyzeLearning" | "draftDescription") {
  const config = getAiConfig();
  const policy = config.rolePolicies[user.role];
  if (!policy?.enabled || !policy[capability]) {
    throw new Error(`Akses fitur AI (${capability}) tidak diaktifkan untuk peran ${user.role}. Hubungi Administrator.`);
  }
  const today = new Date().toISOString().slice(0, 10);
  const usageKey = `ai-usage:${user.id}:${today}`;
  const used = setting<number>(usageKey, 0);
  if (policy.dailyLimit > 0 && used >= policy.dailyLimit) {
    throw new Error(`Batas pemakaian AI harian (${policy.dailyLimit} kali/hari) untuk peran ${user.role} telah tercapai.`);
  }
  return { config, policy, usageKey, used };
}

export function recordAiUsage(usageKey: string, used: number) {
  setSetting(usageKey, used + 1);
}

function normalizeTpDescription(text: string) {
  const trimmed = text.trim().replace(/\.+$/, "");
  const stripped = trimmed.replace(/^(peserta didik|warga belajar)\s+(mampu|dapat)\s+/i, "");
  return stripped ? stripped[0].toLowerCase() + stripped.slice(1) : trimmed;
}

function defaultTopicList(subject: Subject, topic?: string): string[] {
  const custom = (topic || "")
    .split(/[\n,;]+/)
    .map(t => t.trim())
    .filter(Boolean);
  if (custom.length) return custom;
  if (subject.group === "Pemberdayaan") {
    return [
      `pengembangan kemandirian dan kesadaran diri pada ${subject.name}`,
      `komunikasi efektif dan kolaborasi sosial dalam ${subject.name}`,
      `perencanaan kegiatan pemberdayaan masyarakat berbasis ${subject.name}`,
      `evaluasi partisipasi aktif dan tanggung jawab sosial pada ${subject.name}`
    ];
  }
  if (subject.group === "Keterampilan") {
    return [
      `keselamatan kerja, alat, dan bahan dasar pada ${subject.name}`,
      `teknik produksi atau praktik terstandar ${subject.name}`,
      `pengendalian mutu dan penyajian hasil karya ${subject.name}`,
      `perencanaan usaha dan refleksi nilai guna produk ${subject.name}`
    ];
  }
  return [
    `konsep inti dan prinsip dasar ${subject.name}`,
    `prosedur pemecahan masalah kontekstual dalam ${subject.name}`,
    `penerapan ${subject.name} pada studi kasus kehidupan sehari-hari`,
    `komunikasi hasil penalaran dan refleksi belajar ${subject.name}`,
    `integrasi lintas topik dan proyek mandiri ${subject.name}`
  ];
}

function generateLocalObjectives(params: {
  subject: Subject;
  phase: string;
  topic?: string;
  count: number;
  focusExperience: "Semua" | "Memahami" | "Mengaplikasi" | "Merefleksi";
  existingCount: number;
  version?: CurriculumVersion;
}): GeneratedTpDraft[] {
  const phaseKey = params.phase in PHASE_META ? params.phase : (params.subject.program === "A" ? "C" : params.subject.program === "B" ? "D" : "E");
  const meta = PHASE_META[phaseKey];
  const topics = defaultTopicList(params.subject, params.topic);
  const expCycle: ("Memahami" | "Mengaplikasi" | "Merefleksi")[] =
    params.focusExperience === "Semua"
      ? ["Memahami", "Mengaplikasi", "Merefleksi"]
      : [params.focusExperience];
  const refLabel = params.version
    ? `${params.version.title} · ${params.version.edition}`
    : `Permendikdasmen 13/2025 · Paket ${params.subject.program} · Fase ${phaseKey}`;
  const cpText = params.version?.content
    ? `${params.version.content.slice(0, 220)} (${meta.label})`
    : `Pada akhir ${meta.label}, warga belajar menguasai ${meta.levelHint} pada mata pelajaran ${params.subject.name} (${params.subject.group}).`;

  const drafts: GeneratedTpDraft[] = [];
  for (let i = 0; i < params.count; i++) {
    const exp = expCycle[i % expCycle.length];
    const verbs = meta.verbs[exp];
    const verb = verbs[Math.floor(i / expCycle.length) % verbs.length];
    const topicText = topics[i % topics.length];
    const description = normalizeTpDescription(`${verb} ${topicText} dalam ${meta.context}`);
    const criterion =
      exp === "Memahami"
        ? `Mampu menjelaskan inti konsep ${topicText} secara runtut dan tepat dengan bahasa sendiri.`
        : exp === "Mengaplikasi"
          ? `Mampu menunjukkan hasil praktik atau penyelesaian masalah terkait ${topicText} secara mandiri dan akurat.`
          : `Mampu menyampaikan refleksi kekuatan, kendala, dan langkah perbaikan belajar pada ${topicText}.`;
    drafts.push({
      code: `TP-${params.existingCount + i + 1}`,
      description,
      criterion,
      experience: exp,
      learningOutcome: cpText,
      reference: refLabel
    });
  }
  return drafts;
}

export async function callExternalLlm(config: AiConfig, prompt: string): Promise<string | null> {
  const apiKey = setting<string>("aiApiKey", "");
  if (!apiKey || config.provider === "local") return null;
  try {
    if (config.provider === "gemini") {
      const model = config.model || "gemini-2.5-flash";
      const base = (config.baseUrl || "https://generativelanguage.googleapis.com").replace(/\/+$/, "");
      const res = await fetch(`${base}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.4 } }),
        signal: AbortSignal.timeout(20000)
      });
      if (!res.ok) return null;
      const json = await res.json() as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
      return json.candidates?.[0]?.content?.parts?.[0]?.text || null;
    }
    if (config.provider === "openai") {
      const model = config.model || "gpt-4o-mini";
      const base = (config.baseUrl || "https://api.openai.com/v1").replace(/\/+$/, "");
      const res = await fetch(`${base}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ model, temperature: 0.4, messages: [{ role: "user", content: prompt }] }),
        signal: AbortSignal.timeout(20000)
      });
      if (!res.ok) return null;
      const json = await res.json() as { choices?: { message?: { content?: string } }[] };
      return json.choices?.[0]?.message?.content || null;
    }
  } catch {
    return null;
  }
  return null;
}

const generateTpInputSchema = z.object({
  subjectId: z.string().min(1),
  phase: z.enum(["A", "B", "C", "D", "E", "F"]),
  topic: z.string().trim().max(1000).optional(),
  count: z.coerce.number().int().min(1).max(10).default(4),
  focusExperience: z.enum(["Semua", "Memahami", "Mengaplikasi", "Merefleksi"]).default("Semua"),
  curriculumVersionId: z.string().max(100).optional()
});

export async function generateObjectivesWithAi(user: Account, raw: unknown): Promise<{ provider: AiProvider; phase: string; drafts: GeneratedTpDraft[] }> {
  const { config, usageKey, used } = assertAiAccess(user, "generateTp");
  const input = generateTpInputSchema.parse(raw);
  const subject = get<Subject>("subjects", input.subjectId);
  if (!subject) throw new Error("Mata pelajaran tidak ditemukan.");
  if (!canTeach(user, subject, null, all<Assignment>("assignments"))) {
    throw new Error("Anda tidak memiliki penugasan pada mata pelajaran ini.");
  }
  const existingCount = all<Objective>("objectives").filter(o => o.subjectId === subject.id).length;
  const version = input.curriculumVersionId
    ? setting<CurriculumVersion[]>("curriculumVersions", []).find(v => v.id === input.curriculumVersionId)
    : undefined;

  let drafts: GeneratedTpDraft[] | null = null;
  let usedProvider: AiProvider = "local";

  if (config.provider !== "local" && config.hasApiKey) {
    const prompt = [
      `Buat ${input.count} Tujuan Pembelajaran (TP) Kurikulum Merdeka Pendidikan Kesetaraan Paket ${subject.program} Fase ${input.phase} untuk mata pelajaran "${subject.name}" (kelompok ${subject.group}).`,
      input.topic ? `Fokus topik/elemen/CP: ${input.topic}.` : "",
      `Pendekatan Pembelajaran Mendalam: ${input.focusExperience === "Semua" ? "seimbang antara Memahami, Mengaplikasi, Merefleksi" : input.focusExperience}.`,
      `Aturan format e-Rapor: description diawali huruf kecil TANPA kata "Peserta didik dapat" atau "Warga belajar mampu".`,
      `Kembalikan HANYA JSON array valid tanpa markdown dengan objek: [{"description":"...","criterion":"...","experience":"Memahami|Mengaplikasi|Merefleksi","learningOutcome":"..."}]`
    ].filter(Boolean).join("\n");
    const rawText = await callExternalLlm(config, prompt);
    if (rawText) {
      try {
        const match = rawText.match(/\[[\s\S]*\]/);
        const arr = JSON.parse(match ? match[0] : rawText) as Record<string, unknown>[];
        if (Array.isArray(arr) && arr.length) {
          const refLabel = version ? `${version.title} · ${version.edition}` : `Permendikdasmen 13/2025 · Paket ${subject.program} · Fase ${input.phase}`;
          drafts = arr.slice(0, input.count).map((item, idx) => {
            const expRaw = String(item.experience || "");
            const exp: GeneratedTpDraft["experience"] = expRaw === "Mengaplikasi" || expRaw === "Merefleksi" ? expRaw : "Memahami";
            return {
              code: `TP-${existingCount + idx + 1}`,
              description: normalizeTpDescription(String(item.description || "")),
              criterion: String(item.criterion || "").trim() || "Menunjukkan bukti ketercapaian kompetensi sesuai kriteria.",
              experience: exp,
              learningOutcome: String(item.learningOutcome || "").trim(),
              reference: refLabel
            };
          }).filter(d => d.description.length > 0);
          if (drafts.length) usedProvider = config.provider;
        }
      } catch {
        drafts = null;
      }
    }
  }

  if (!drafts || !drafts.length) {
    drafts = generateLocalObjectives({
      subject,
      phase: input.phase,
      topic: input.topic,
      count: input.count,
      focusExperience: input.focusExperience,
      existingCount,
      version
    });
    usedProvider = "local";
  }

  recordAiUsage(usageKey, used);
  audit(user.name, "AI: Generate TP", `${subject.name} · Fase ${input.phase} · ${drafts.length} draf (${usedProvider})`);
  return { provider: usedProvider, phase: input.phase, drafts };
}

const analyzeInputSchema = z.object({
  program: z.enum(["", "A", "B", "C"]).optional(),
  classroomId: z.string().max(150).optional(),
  subjectId: z.string().max(150).optional()
});

export async function analyzeLearningWithAi(user: Account, raw: unknown): Promise<LearningAnalysisReport> {
  const { config, usageKey, used } = assertAiAccess(user, "analyzeLearning");
  const input = analyzeInputSchema.parse(raw || {});
  const profile = institution();
  const semester = profile.semester;
  const assignments = all<Assignment>("assignments");
  const allSubjects = all<Subject>("subjects").filter(s => s.semester === semester);

  // Scoped strictly to user's role & assignments
  const visibleClasses = all<Classroom>("classrooms").filter(c =>
    c.semester === semester && (
      user.role === "tutor"
        ? allSubjects.some(s => s.program === c.program && canTeach(user, s, c, assignments))
        : canAccessClass(user, c)
    )
  ).filter(c => (!input.program || c.program === input.program) && (!input.classroomId || c.id === input.classroomId));

  const classMap = new Map(visibleClasses.map(c => [c.id, c]));
  const students = all<Student>("students").filter(s => classMap.has(s.classroomId));
  const studentIds = new Set(students.map(s => s.id));

  const visibleSubjects = allSubjects.filter(s =>
    visibleClasses.some(c => c.program === s.program && (user.role !== "tutor" || canTeach(user, s, c, assignments))) &&
    (!input.subjectId || s.id === input.subjectId) &&
    (user.role !== "tutor" || s.teacherId === user.id || assignments.some(a => a.userId === user.id && a.subjectId === s.id))
  );
  const subjectIds = new Set(visibleSubjects.map(s => s.id));

  const grades = all<Grade>("grades").filter(g => {
    const student = students.find(s => s.id === g.studentId);
    const subject = visibleSubjects.find(s => s.id === g.subjectId);
    const classroom = student ? classMap.get(student.classroomId) : undefined;
    return g.semester === semester && studentIds.has(g.studentId) && subjectIds.has(g.subjectId) &&
      !!classroom && !!subject && (user.role !== "tutor" || canTeach(user, subject, classroom, assignments));
  });

  // Otomatis lengkapi deskripsi capaian yang kosong bila nilai sudah ada.
  let autoDescCount = 0;
  for (const g of grades) {
    if (g.score === null || (g.description || "").trim()) continue;
    const student = students.find(s => s.id === g.studentId);
    const subject = visibleSubjects.find(s => s.id === g.subjectId);
    const classroom = student ? classMap.get(student.classroomId) : undefined;
    if (!student || !subject || !classroom) continue;
    if (user.role === "tutor" && !canTeach(user, subject, classroom, assignments)) continue;
    const hasPublishedLocked = all<{ studentId: string; semester: string; status: string }>("reports").some(
      r => r.studentId === student.id && r.semester === semester && r.status === "PUBLISHED" && !setting(`revision:${student.id}:${semester}`, false)
    );
    if (hasPublishedLocked) continue;
    const subjObjectives = all<Objective>("objectives").filter(o => o.subjectId === subject.id);
    const achieved = (g.achievedObjectiveIds || []).map(id => subjObjectives.find(o => o.id === id)?.description || "").filter(Boolean);
    const improvement = (g.improvementObjectiveIds || []).map(id => subjObjectives.find(o => o.id === id)?.description || "").filter(Boolean);
    const desc = composeCompetencyDescription(subject.reportName || subject.name, achieved, improvement, g.score);
    if (!desc) continue;
    try {
      put("grades", { ...g, description: desc, workflowStatus: "TERKIRIM", submittedAt: g.submittedAt || new Date().toISOString() }, g.version);
      g.description = desc;
      autoDescCount++;
    } catch {
      // Lewati konflik versi/kunci.
    }
  }
  const scoredGrades = grades.filter(g => g.score !== null);
  const scores = scoredGrades.map(g => g.score as number);
  const averageScore = scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 100) / 100 : null;
  const masteryHigh = scores.filter(s => s >= 85).length;
  const masteryMid = scores.filter(s => s >= 70 && s < 85).length;
  const masteryLow = scores.filter(s => s < 70).length;

  const expectedGrades = students.reduce((sum, st) => {
    const cls = classMap.get(st.classroomId);
    return sum + visibleSubjects.filter(s => s.program === cls?.program &&
      (user.role !== "tutor" || (!!cls && canTeach(user, s, cls, assignments)))).length;
  }, 0);
  const emptyGrades = Math.max(0, expectedGrades - scoredGrades.length);

  const homerooms = user.role === "tutor" ? [] : all<Homeroom>("homeroom").filter(h => h.semester === semester && studentIds.has(h.studentId));
  const atRiskStudents = students.filter(st => {
    const stGrades = scoredGrades.filter(g => g.studentId === st.id);
    const hasLow = stGrades.some(g => (g.score ?? 100) < 70);
    const hr = homerooms.find(h => h.studentId === st.id);
    const highAbsence = hr ? (hr.absent >= 3 || (hr.sick + hr.permitted + hr.absent) >= 8) : false;
    return hasLow || highAbsence;
  });

  const objectives = all<Objective>("objectives").filter(o => subjectIds.has(o.subjectId));
  const assessments = all<Assessment>("assessments").filter(a => classMap.has(a.classroomId) && subjectIds.has(a.subjectId));
  const formatifCount = assessments.filter(a => a.type === "Formatif").length;
  const sumatifCount = assessments.filter(a => a.type === "Sumatif").length;

  // Per-subject stats
  const subjectStats = visibleSubjects.map(subj => {
    const subScores = scoredGrades.filter(g => g.subjectId === subj.id).map(g => g.score as number);
    const avg = subScores.length ? Math.round((subScores.reduce((a, b) => a + b, 0) / subScores.length) * 100) / 100 : null;
    const low = subScores.filter(v => v < 70).length;
    return { name: subj.name, program: subj.program, avg, count: subScores.length, low };
  });
  const topSubjects = [...subjectStats].filter(s => s.avg !== null).sort((a, b) => (b.avg! - a.avg!)).slice(0, 2);
  const weakSubjects = [...subjectStats].filter(s => s.avg !== null).sort((a, b) => (a.avg! - b.avg!)).slice(0, 2);

  // Hotspot TP perlu peningkatan (R)
  const tpNeedCounts = new Map<string, number>();
  for (const g of grades) {
    for (const oid of g.improvementObjectiveIds || []) {
      tpNeedCounts.set(oid, (tpNeedCounts.get(oid) || 0) + 1);
    }
  }
  const topNeedTp = [...tpNeedCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([oid, cnt]) => {
      const obj = objectives.find(o => o.id === oid);
      return obj ? `${obj.code} (${obj.description.slice(0, 60)} — ${cnt} warga belajar)` : "";
    })
    .filter(Boolean);

  const scopeLabel = [
    input.classroomId ? classMap.get(input.classroomId)?.name : (input.program ? `Paket ${input.program}` : "Seluruh Rombel Aktif"),
    input.subjectId ? visibleSubjects.find(s => s.id === input.subjectId)?.name : `${visibleSubjects.length} Mata Pelajaran`,
    semester
  ].filter(Boolean).join(" · ");

  // Local deterministic pedagogical synthesis
  const strengths: string[] = [];
  const priorities: string[] = [];
  const recommendations: string[] = [];

  if (averageScore !== null) {
    strengths.push(`Rata-rata capaian nilai tercatat ${averageScore.toFixed(2)} dari ${scoredGrades.length} entri nilai (${masteryHigh} sangat baik ≥85, ${masteryMid} baik 70–84).`);
  }
  if (topSubjects.length) {
    strengths.push(`Mata pelajaran dengan rerata tertinggi: ${topSubjects.map(s => `${s.name} (${s.avg})`).join(", ")}.`);
  }
  if (formatifCount > 0 || sumatifCount > 0) {
    strengths.push(`Pelaksanaan asesmen terdokumentasi: ${formatifCount} formatif (umpan balik proses) dan ${sumatifCount} sumatif.`);
  }
  if (!strengths.length) {
    strengths.push("Struktur data akademik sudah siap; lengkapi nilai sumatif dan deskripsi untuk memperoleh tren capaian lebih tajam.");
  }

  if (masteryLow > 0) {
    priorities.push(`Terdapat ${masteryLow} capaian nilai di bawah 70 yang memerlukan pendampingan terarah.`);
  }
  if (emptyGrades > 0) {
    priorities.push(`Masih ada ${emptyGrades} slot nilai akhir yang kosong (belum dinilai) dari total ${expectedGrades} ekspektasi.`);
  }
  if (weakSubjects.length && weakSubjects[0].avg !== null && weakSubjects[0].avg < 75) {
    priorities.push(`Mata pelajaran prioritas penguatan: ${weakSubjects.map(s => `${s.name} (rerata ${s.avg})`).join(", ")}.`);
  }
  if (topNeedTp.length) {
    priorities.push(`TP paling banyak membutuhkan penguatan (R): ${topNeedTp.join("; ")}.`);
  }
  if (atRiskStudents.length > 0) {
    priorities.push(`${atRiskStudents.length} warga belajar terdeteksi memerlukan pendampingan khusus (nilai <70 atau ketidakhadiran tinggi).`);
  }
  if (!priorities.length) {
    priorities.push("Tidak ditemukan anomali nilai rendah atau kekosongan kritis pada cakupan ini.");
  }

  if (masteryLow > 0 || topNeedTp.length) {
    recommendations.push("Lakukan pembelajaran terdiferensiasi dan asesmen formatif lanjutan khusus pada TP yang bertanda perlu peningkatan (R) sebelum pengolahan sumatif berikutnya.");
  }
  if (emptyGrades > 0) {
    const lock = setting<{ lockDate?: string; locked?: boolean }>("gradingLock", { locked: false });
    const deadline = lock.lockDate ? ` Batas waktu pengisian: ${lock.lockDate}.` : "";
    recommendations.push(`Lengkapi ${emptyGrades} nilai/deskripsi yang masih kosong melalui menu Penilaian agar rapor bisa diterbitkan.${deadline}`);
  }
  if (atRiskStudents.length > 0 && user.role !== "tutor") {
    recommendations.push("Wali kelas disarankan melakukan komunikasi personal dengan warga belajar/wali terkait kehadiran serta rencana belajar mandiri.");
  }
  if (objectives.length < visibleSubjects.length) {
    recommendations.push("Gunakan fitur Generate TP dengan AI di menu Tujuan Pembelajaran agar setiap mata pelajaran memiliki TP berjenjang (Memahami, Mengaplikasi, Merefleksi).");
  }
  if (autoDescCount > 0) {
    strengths.push(`${autoDescCount} deskripsi capaian otomatis dibuat dari nilai/TP yang sudah ada (masih bisa ditinjau dan diedit tutor).`);
  }
  if (!recommendations.length) {
    recommendations.push("Pertahankan konsistensi umpan balik formatif dan lanjutkan proses verifikasi serta penerbitan rapor pada menu Rapor & Leger.");
  }

  let summary = averageScore !== null
    ? `Pada cakupan ${scopeLabel}, ${students.length} warga belajar menunjukkan rata-rata capaian ${averageScore.toFixed(2)} dengan tingkat ketuntasan >=70 sebesar ${Math.round(((masteryHigh + masteryMid) / Math.max(1, scores.length)) * 100)}%. ${emptyGrades > 0 ? `Masih ada ${emptyGrades} nilai/deskripsi yang perlu dilengkapi.` : "Pengisian nilai sudah lengkap."} ${atRiskStudents.length ? `${atRiskStudents.length} warga belajar memerlukan pendampingan tambahan.` : "Tidak ada warga belajar berisiko tinggi pada data saat ini."}${autoDescCount > 0 ? ` Sistem juga membuat ${autoDescCount} deskripsi otomatis untuk nilai yang sudah ada.` : ""}`
    : `Pada cakupan ${scopeLabel}, tercatat ${students.length} warga belajar dan ${visibleSubjects.length} mata pelajaran, namun belum ada nilai akhir yang terisi untuk dianalisis.`;

  let usedProvider: AiProvider = "local";
  if (config.provider !== "local" && config.hasApiKey) {
    const prompt = [
      `Anda adalah analis pembelajaran Pendidikan Kesetaraan PKBM. Berikan analisis singkat berbasis data NYATA berikut (jangan mengarang angka):`,
      `Cakupan: ${scopeLabel}`,
      `Warga belajar: ${students.length}, Mapel: ${visibleSubjects.length}, Nilai terisi: ${scoredGrades.length}, Kosong: ${emptyGrades}, Rerata: ${averageScore ?? "belum ada"}`,
      `Distribusi: >=85=${masteryHigh}, 70-84=${masteryMid}, <70=${masteryLow}, Perlu pendampingan=${atRiskStudents.length}`,
      `Kekuatan awal: ${strengths.join(" | ")}`,
      `Prioritas awal: ${priorities.join(" | ")}`,
      `Kembalikan HANYA JSON valid: {"summary":"1-2 kalimat","strengths":["..."],"priorities":["..."],"recommendations":["..."]}`
    ].join("\n");
    const rawText = await callExternalLlm(config, prompt);
    if (rawText) {
      try {
        const match = rawText.match(/\{[\s\S]*\}/);
        const parsed = JSON.parse(match ? match[0] : rawText) as { summary?: string; strengths?: string[]; priorities?: string[]; recommendations?: string[] };
        if (parsed.summary) summary = parsed.summary;
        if (Array.isArray(parsed.strengths) && parsed.strengths.length) { strengths.length = 0; strengths.push(...parsed.strengths.slice(0, 4).map(String)); }
        if (Array.isArray(parsed.priorities) && parsed.priorities.length) { priorities.length = 0; priorities.push(...parsed.priorities.slice(0, 4).map(String)); }
        if (Array.isArray(parsed.recommendations) && parsed.recommendations.length) { recommendations.length = 0; recommendations.push(...parsed.recommendations.slice(0, 4).map(String)); }
        usedProvider = config.provider;
      } catch {
        usedProvider = "local";
      }
    }
  }

  const actions: { label: string; reason: string; kind: "grade" | "homeroom" | "objective" | "report"; classroomId?: string; subjectId?: string; studentId?: string }[] = [];
  for (const cls of visibleClasses) {
    for (const subj of visibleSubjects.filter(s => s.program === cls.program && (user.role !== "tutor" || canTeach(user, s, cls, assignments)))) {
      const members = students.filter(s => s.classroomId === cls.id);
      const missing = members.filter(st => {
        const g = grades.find(x => x.studentId === st.id && x.subjectId === subj.id);
        return !g || g.score === null || !(g.description || "").trim();
      });
      if (missing.length) actions.push({
        label: `Lengkapi nilai ${subj.reportName || subj.name}`,
        reason: `${missing.length} siswa belum lengkap nilai/deskripsi di ${cls.name}.`,
        kind: "grade", classroomId: cls.id, subjectId: subj.id
      });
    }
    if (user.role !== "tutor") {
      const missingNote = students.filter(s => s.classroomId === cls.id).filter(st => {
        const h = homerooms.find(x => x.studentId === st.id);
        return !h?.note?.trim();
      });
      if (missingNote.length) actions.push({
        label: `Lengkapi catatan wali ${cls.name}`,
        reason: `${missingNote.length} siswa belum punya catatan wali kelas.`,
        kind: "homeroom", classroomId: cls.id
      });
    }
  }
  for (const subj of visibleSubjects) {
    if (!objectives.some(o => o.subjectId === subj.id)) actions.push({
      label: `Buat TP ${subj.reportName || subj.name}`,
      reason: "Belum ada Tujuan Pembelajaran; TP membantu deskripsi otomatis dan analisis capaian.",
      kind: "objective", subjectId: subj.id
    });
  }
  const priorityOrder = { grade: 0, homeroom: 1, report: 2, objective: 3 } as const;
  actions.sort((a, b) => priorityOrder[a.kind] - priorityOrder[b.kind] || parseInt(b.reason) - parseInt(a.reason));
  const topActions = actions.slice(0, 12);

  recordAiUsage(usageKey, used);
  audit(user.name, "AI: Analisis pembelajaran", `${scopeLabel} (${usedProvider})`);

  return {
    generatedAt: new Date().toISOString(),
    provider: usedProvider,
    scopeLabel,
    summary,
    strengths,
    priorities,
    recommendations,
    actions: topActions,
    metrics: {
      studentCount: students.length,
      subjectCount: visibleSubjects.length,
      gradeCount: scoredGrades.length,
      averageScore,
      masteryHigh,
      masteryMid,
      masteryLow,
      emptyGrades,
      atRiskCount: atRiskStudents.length
    }
  };
}

export async function generateTutorReminderWithAi(user: Account, raw: unknown): Promise<{ provider: AiProvider; message: string }> {
  const { config, usageKey, used } = assertAiAccess(user, "analyzeLearning");
  if (!["admin", "operator", "kepala"].includes(user.role)) throw new Error("Hanya admin/operator/kepala yang dapat membuat pengingat tutor.");
  const input = z.object({
    targetName: z.string().trim().max(120).optional(),
    items: z.array(z.string().trim().min(1).max(220)).max(30).default([])
  }).parse(raw || {});
  const items = input.items.length ? input.items : ["Belum ada rincian kekurangan yang dikirim."];
  const scope = input.targetName ? `untuk ${input.targetName}` : "untuk tutor";
  const local = `Yth. ${input.targetName || "Bapak/Ibu Tutor"},\n\nMohon bantuan untuk melengkapi data berikut:\n${items.map((it, i) => `${i + 1}. ${it}`).join("\n")}\n\nSilakan lengkapi pada aplikasi eRaporPK agar proses penilaian dan rapor berjalan lancar. Terima kasih.`;
  let message = local;
  let usedProvider: AiProvider = "local";
  if (config.provider !== "local" && config.hasApiKey) {
    const prompt = [
      "Buatkan pesan pengingat singkat, sopan, dan jelas dalam Bahasa Indonesia untuk tutor PKBM.",
      `Target: ${scope}`,
      "Daftar yang belum terisi:",
      ...items.map((it, i) => `${i + 1}. ${it}`),
      "Kembalikan HANYA JSON valid: {\"message\":\"...\"}"
    ].join("\n");
    const rawText = await callExternalLlm(config, prompt);
    if (rawText) {
      try {
        const match = rawText.match(/\{[\s\S]*\}/);
        const parsed = JSON.parse(match ? match[0] : rawText) as { message?: string };
        if (parsed.message && parsed.message.trim()) { message = parsed.message.trim().slice(0, 2000); usedProvider = config.provider; }
      } catch {}
    }
  }
  recordAiUsage(usageKey, used);
  audit(user.name, "AI: Pengingat tutor", `${scope} (${usedProvider})`);
  return { provider: usedProvider, message };
}

const promotionInputSchema = z.object({
  classroomId: z.string().min(1).max(150)
});

export async function analyzePromotionWithAi(user: Account, raw: unknown): Promise<PromotionAnalysisReport> {
  const { config, usageKey, used } = assertAiAccess(user, "analyzeLearning");
  const input = promotionInputSchema.parse(raw || {});
  const classroom = get<Classroom>("classrooms", input.classroomId);
  if (!classroom) throw new Error("Rombongan belajar tidak ditemukan.");
  const canInspectWali = ["admin", "kepala"].includes(user.role)
    || ((user.role === "wali" || user.role === "tutor") && (classroom.waliId === user.id || classroom.tutorId === user.id));
  if (!canInspectWali) {
    throw new Error("Anda tidak memiliki akses analisa kenaikan kelas untuk rombel ini.");
  }

  const profile = institution();
  const semester = classroom.semester || profile.semester;
  const finalLevel = isFinalLevel(classroom.level, classroom.program);
  const allSubjects = all<Subject>("subjects").filter(s => s.semester === semester);
  const subjects = mappedSubjects(allSubjects, classroom, classMapping(classroom));
  const students = all<Student>("students")
    .filter(s => s.classroomId === classroom.id)
    .sort((a, b) => a.name.localeCompare(b.name, "id", { sensitivity: "base" }));
  const allGrades = all<Grade>("grades");
  const allReports = all<Report>("reports");
  const homerooms = all<Homeroom>("homeroom").filter(h => h.semester === semester);

  const avgOf = (nums: number[]) => nums.length ? Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 100) / 100 : null;
  const prevSemCounts = new Map<string, number>();

  const insights: StudentPromotionInsight[] = students.map(st => {
    const curGrades = subjects.map(subj =>
      allGrades.find(g => g.studentId === st.id && g.subjectId === subj.id && g.semester === semester)
    );
    const curNums = curGrades.map(g => g?.score ?? null).filter((v): v is number => v !== null);
    const filledSubjects = curNums.length;
    const currentAvg = avgOf(curNums);
    const belowKktpCount = curNums.filter(v => v < 70).length;

    // Cari data semester sebelumnya: prioritaskan rapor terbit semester lalu, fallback ke nilai semester lain.
    const prevReport = allReports
      .filter(r => r.studentId === st.id && r.status === "PUBLISHED" && r.semester !== semester)
      .sort((a, b) => b.semester.localeCompare(a.semester, "id") || b.revision - a.revision)[0];
    let previousAvg: number | null = null;
    let previousSemester: string | null = null;
    if (prevReport) {
      previousSemester = prevReport.semester;
      const prevNums = prevReport.snapshot.grades.map(g => g.score).filter((v): v is number => v !== null);
      previousAvg = avgOf(prevNums);
    } else {
      const otherGrades = allGrades.filter(g => g.studentId === st.id && g.semester !== semester && g.score !== null);
      if (otherGrades.length) {
        const latestPrevSem = [...new Set(otherGrades.map(g => g.semester))].sort((a, b) => b.localeCompare(a, "id"))[0];
        previousSemester = latestPrevSem;
        previousAvg = avgOf(otherGrades.filter(g => g.semester === latestPrevSem).map(g => g.score as number));
      }
    }
    if (previousSemester) {
      prevSemCounts.set(previousSemester, (prevSemCounts.get(previousSemester) || 0) + 1);
    }

    const delta = currentAvg !== null && previousAvg !== null
      ? Math.round((currentAvg - previousAvg) * 100) / 100
      : null;
    const hr = homerooms.find(h => h.studentId === st.id);
    const absentCount = hr?.absent ?? 0;

    let status: StudentPromotionInsight["status"] = "siap";
    let recommendation = finalLevel ? "Direkomendasikan Lulus" : "Direkomendasikan Naik Kelas";
    const reasons: string[] = [];

    if (currentAvg === null || (subjects.length > 0 && filledSubjects < Math.ceil(subjects.length * 0.5))) {
      status = "belum_lengkap";
      recommendation = "Lengkapi Nilai Terlebih Dahulu";
      reasons.push(`Baru ${filledSubjects} dari ${subjects.length} mapel yang memiliki nilai akhir.`);
    } else {
      const severeDrop = delta !== null && delta <= -7;
      const moderateDrop = delta !== null && delta < -3;
      const highAbsent = absentCount >= 5;
      const warnAbsent = absentCount >= 3;

      if (currentAvg < 65 || belowKktpCount >= 3 || (currentAvg < 70 && (severeDrop || highAbsent))) {
        status = "risiko";
        recommendation = finalLevel ? "Perlu Pertimbangan Khusus Kelulusan" : "Berisiko Tinggal Kelas";
        if (currentAvg < 70) reasons.push(`Rerata nilai ${scoreDisplay(currentAvg)} (<70).`);
        if (belowKktpCount > 0) reasons.push(`${belowKktpCount} mapel di bawah ketuntasan 70.`);
        if (severeDrop && delta !== null) reasons.push(`Turun signifikan ${scoreDisplay(delta)} poin dari ${previousSemester}.`);
        if (highAbsent) reasons.push(`Ketidakhadiran tanpa keterangan tinggi (${absentCount} hari alpha).`);
      } else if (currentAvg < 72 || belowKktpCount >= 1 || moderateDrop || warnAbsent) {
        status = "pembinaan";
        recommendation = finalLevel ? "Perlu Pembinaan Menjelang Kelulusan" : "Naik Kelas dengan Pembinaan";
        if (belowKktpCount > 0) reasons.push(`${belowKktpCount} mapel masih <70 dan perlu penguatan.`);
        if (moderateDrop && delta !== null) reasons.push(`Tren menurun ${scoreDisplay(delta)} poin dari ${previousSemester}.`);
        if (warnAbsent) reasons.push(`Perlu pemantauan kehadiran (${absentCount} hari alpha).`);
        if (!reasons.length) reasons.push(`Rerata ${scoreDisplay(currentAvg)} mendekati batas minimal ketuntasan.`);
      } else {
        status = "siap";
        recommendation = finalLevel ? "Direkomendasikan Lulus" : "Direkomendasikan Naik Kelas";
        reasons.push(
          `Rerata ${scoreDisplay(currentAvg)} tuntas di seluruh mapel dinilai${delta !== null ? ` (${delta >= 0 ? "+" : ""}${scoreDisplay(delta)} vs ${previousSemester})` : ""}, alpha ${absentCount} hari.`
        );
      }
      if (filledSubjects < subjects.length) {
        reasons.push(`${subjects.length - filledSubjects} mapel belum terisi nilai.`);
      }
    }

    return {
      studentId: st.id,
      name: st.name,
      nisn: st.nisn,
      currentAvg,
      previousAvg,
      delta,
      previousSemester,
      filledSubjects,
      totalSubjects: subjects.length,
      belowKktpCount,
      absentCount,
      status,
      recommendation,
      rationale: reasons.join(" ")
    };
  });

  const curAvgs = insights.map(s => s.currentAvg).filter((v): v is number => v !== null);
  const prevAvgs = insights.map(s => s.previousAvg).filter((v): v is number => v !== null);
  const classAvgCurrent = avgOf(curAvgs);
  const classAvgPrevious = avgOf(prevAvgs);
  const classDelta = classAvgCurrent !== null && classAvgPrevious !== null
    ? Math.round((classAvgCurrent - classAvgPrevious) * 100) / 100
    : null;
  const previousSemester = [...prevSemCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  const readyCount = insights.filter(s => s.status === "siap").length;
  const coachingCount = insights.filter(s => s.status === "pembinaan").length;
  const atRiskCount = insights.filter(s => s.status === "risiko").length;
  const incompleteCount = insights.filter(s => s.status === "belum_lengkap").length;
  const improvedCount = insights.filter(s => s.delta !== null && s.delta > 0.5).length;
  const declinedCount = insights.filter(s => s.delta !== null && s.delta < -0.5).length;

  const targetTerm = finalLevel ? "kelulusan" : "kenaikan kelas";
  const highlights: string[] = [];
  if (classAvgCurrent !== null) {
    highlights.push(
      `Rerata kelas ${classroom.name} saat ini ${scoreDisplay(classAvgCurrent)}${classDelta !== null && previousSemester ? ` (${classDelta >= 0 ? "+" : ""}${scoreDisplay(classDelta)} dibanding ${previousSemester})` : ""}.`
    );
  }
  highlights.push(
    `Kesiapan ${targetTerm}: ${readyCount} siap, ${coachingCount} perlu pembinaan, ${atRiskCount} berisiko${incompleteCount ? `, ${incompleteCount} data nilai belum lengkap` : ""}.`
  );
  if (previousSemester) {
    highlights.push(`Perkembangan lintas semester: ${improvedCount} warga belajar meningkat dan ${declinedCount} menurun dibanding ${previousSemester}.`);
  } else {
    highlights.push("Belum ditemukan arsip rapor/nilai semester sebelumnya untuk perbandingan tren lintas semester.");
  }

  const recommendations: string[] = [];
  if (atRiskCount > 0) {
    const names = insights.filter(s => s.status === "risiko").slice(0, 4).map(s => s.name).join(", ");
    recommendations.push(`Prioritaskan pendampingan intensif dan diskusi orang tua/wali untuk ${atRiskCount} warga belajar berisiko (${names}${atRiskCount > 4 ? ", dll." : ""}) sebelum rapat ${targetTerm}.`);
  }
  if (coachingCount > 0) {
    recommendations.push(`Susun program penguatan/remedial terarah pada mapel <70 bagi ${coachingCount} warga belajar dalam kategori pembinaan.`);
  }
  if (incompleteCount > 0) {
    recommendations.push(`Koordinasikan dengan tutor mapel untuk melengkapi nilai ${incompleteCount} warga belajar sebelum menetapkan keputusan kolektif.`);
  }
  recommendations.push(`Rekomendasi AI ini bersifat pendukung keputusan; keputusan akhir ${targetTerm} tetap ditetapkan wali kelas dan pimpinan PKBM pada menu Catatan & Keputusan.`);

  let summary = classAvgCurrent !== null
    ? `Dari ${students.length} warga belajar di ${classroom.name} (Paket ${classroom.program}), sebanyak ${readyCount} siap untuk ${targetTerm}, ${coachingCount} perlu pembinaan, dan ${atRiskCount} memerlukan perhatian khusus. Rerata kelas tercatat ${scoreDisplay(classAvgCurrent)}${classDelta !== null ? ` (${classDelta >= 0 ? "+" : ""}${scoreDisplay(classDelta)} dari semester sebelumnya)` : ""}.`
    : `Rombel ${classroom.name} memiliki ${students.length} warga belajar, namun nilai akhir semester ${semester} belum mencukupi untuk analisa ${targetTerm}.`;

  let usedProvider: AiProvider = "local";
  if (config.provider !== "local" && config.hasApiKey && students.length > 0) {
    const prompt = [
      `Anda adalah konselor akademik Pendidikan Kesetaraan PKBM. Buat ringkasan analisa ${targetTerm} berbasis data NYATA berikut (jangan mengarang angka):`,
      `Rombel: ${classroom.name} (Paket ${classroom.program}, Tingkat ${classroom.level || "-"}), Semester: ${semester}`,
      `Total siswa: ${students.length}, Rerata kini: ${classAvgCurrent ?? "-"}, Rerata sem lalu (${previousSemester || "-"}): ${classAvgPrevious ?? "-"}, Delta: ${classDelta ?? "-"}`,
      `Siap: ${readyCount}, Pembinaan: ${coachingCount}, Risiko: ${atRiskCount}, Belum lengkap: ${incompleteCount}, Naik: ${improvedCount}, Turun: ${declinedCount}`,
      `Sorotan awal: ${highlights.join(" | ")}`,
      `Kembalikan HANYA JSON valid: {"summary":"2 kalimat ringkas","highlights":["..."],"recommendations":["..."]}`
    ].join("\n");
    const rawText = await callExternalLlm(config, prompt);
    if (rawText) {
      try {
        const match = rawText.match(/\{[\s\S]*\}/);
        const parsed = JSON.parse(match ? match[0] : rawText) as { summary?: string; highlights?: string[]; recommendations?: string[] };
        if (parsed.summary) summary = parsed.summary;
        if (Array.isArray(parsed.highlights) && parsed.highlights.length) {
          highlights.length = 0;
          highlights.push(...parsed.highlights.slice(0, 4).map(String));
        }
        if (Array.isArray(parsed.recommendations) && parsed.recommendations.length) {
          recommendations.length = 0;
          recommendations.push(...parsed.recommendations.slice(0, 4).map(String));
        }
        usedProvider = config.provider;
      } catch {
        usedProvider = "local";
      }
    }
  }

  recordAiUsage(usageKey, used);
  audit(user.name, "AI: Analisa kenaikan kelas", `${classroom.name} · ${semester} (${usedProvider})`);

  return {
    generatedAt: new Date().toISOString(),
    provider: usedProvider,
    classroomId: classroom.id,
    classroomName: classroom.name,
    program: classroom.program,
    level: classroom.level,
    semester,
    previousSemester,
    isFinalLevel: finalLevel,
    summary,
    highlights,
    recommendations,
    metrics: {
      studentCount: students.length,
      classAvgCurrent,
      classAvgPrevious,
      classDelta,
      readyCount,
      coachingCount,
      atRiskCount,
      incompleteCount,
      improvedCount,
      declinedCount
    },
    students: insights
  };
}

export interface GeneratedLessonPlanDraft {
  studentReadiness: string;
  materialCharacteristics: string;
  dimensions: string[];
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
  reflectionNotes: string;
}

export async function generateLessonPlanWithAi(
  user: Account,
  raw: unknown
): Promise<{ provider: AiProvider; draft: GeneratedLessonPlanDraft; note: string }> {
  if (user.role === "siswa") {
    throw new Error("Fitur AI rencana pembelajaran hanya untuk pendidik dan admin PKBM.");
  }
  const input = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const classroomId = String(input.classroomId || "");
  const subjectId = String(input.subjectId || "");
  const title = String(input.title || "").trim() || "Topik Pembelajaran Kontekstual";
  const durationJp = Math.max(1, Math.min(200, Number(input.durationJp) || 4));
  const meetingCount = Math.max(1, Math.min(40, Number(input.meetingCount) || 2));
  const learningMode = String(input.learningMode || "Tatap Muka").trim();
  const objectiveIds = Array.isArray(input.objectiveIds)
    ? input.objectiveIds.map(x => String(x || "")).filter(Boolean)
    : [];

  const classroom = get<Classroom>("classrooms", classroomId);
  const subject = get<Subject>("subjects", subjectId);
  if (!classroom || !subject) throw new Error("Rombel atau mata pelajaran tidak ditemukan.");
  if (["tutor", "wali"].includes(user.role)) {
    const assignments = all<Assignment>("assignments");
    if (!canTeach(user, subject, classroom, assignments)) {
      throw new Error("Anda tidak memiliki penugasan mengajar pada mata pelajaran ini.");
    }
  }

  const allObjectives = all<Objective>("objectives");
  const pickedObjectives = objectiveIds.length
    ? allObjectives.filter(o => objectiveIds.includes(o.id))
    : allObjectives.filter(o => o.subjectId === subject.id).slice(0, 3);
  const subjectLabel = subject.reportName || subject.name;
  const tpSummary = pickedObjectives.length
    ? pickedObjectives.map((o, i) => `${i + 1}. [${o.code}] ${o.description}`).join("\n")
    : `1. Warga belajar mampu memahami, mengaplikasikan, dan merefleksikan materi ${title} pada konteks kehidupan sehari-hari.`;

  const localFallback: GeneratedLessonPlanDraft = {
    studentReadiness: `Warga belajar Paket ${classroom.program} (${classroom.name}, Fase ${classroom.phase}) memiliki latar belakang usia, pengalaman kerja, dan gaya belajar yang beragam. Pemetaan awal dilakukan melalui tanya jawab kontekstual dan identifikasi pengalaman nyata terkait "${title}".`,
    materialCharacteristics: `Materi "${title}" pada mata pelajaran ${subjectLabel} (${subject.skk} SKK) bersifat konseptual sekaligus aplikatif, sehingga mudah dikaitkan dengan praktik kerja, usaha, dan aktivitas bermasyarakat warga belajar pendidikan kesetaraan.`,
    dimensions: ["Penalaran kritis", "Kreativitas", "Kolaborasi", "Kemandirian", "Komunikasi"],
    pedagogicalPractice: `Pendekatan Pembelajaran Mendalam (Deep Learning) dengan model pembelajaran berbasis masalah/proyek kontekstual, diskusi terarah, dan pendampingan terdiferensiasi melalui moda ${learningMode}.`,
    learningPartnership: `Kolaborasi antara tutor, warga belajar, teman sebaya (tutor sebaya), serta dukungan lingkungan keluarga/komunitas kerja di sekitar PKBM.`,
    learningEnvironment: `Lingkungan belajar inklusif, aman, saling menghargai, dan mendorong warga belajar aktif berpendapat, bertanya, serta mencoba tanpa takut salah.`,
    digitalTools: `Pemanfaatan presentasi digital, video pembelajaran singkat, lembar kerja digital/cetak, serta grup komunikasi belajar atau portal siswa eRaporPK untuk akses bahan ajar.`,
    openingActivities: `1. Salam, doa bersama, dan pengondisian suasana belajar yang positif (Berkesadaran).\n2. Presensi, ice breaking singkat, dan apersepsi mengaitkan pengalaman sehari-hari warga belajar dengan topik "${title}".\n3. Penyampaian Tujuan Pembelajaran dan manfaat praktis bagi kehidupan/pekerjaan.\n4. Asesmen awal singkat untuk memetakan kesiapan belajar.`,
    understandActivities: `1. Warga belajar mengamati pemantik (contoh kasus, video, atau bacaan singkat) terkait "${title}".\n2. Tutor memfasilitasi diskusi konsep inti dan tanya jawab interaktif secara Bermakna.\n3. Warga belajar merangkum poin-poin penting menggunakan bahasa sendiri atau peta konsep sederhana.`,
    applyActivities: `1. Secara individu/kelompok kecil, warga belajar mengerjakan studi kasus atau proyek mini kontekstual berdasarkan LKPD.\n2. Warga belajar menerapkan konsep "${title}" untuk menghasilkan produk, solusi, atau simulasi nyata yang relevan.\n3. Tutor memberikan umpan balik langsung dan pendampingan terdiferensiasi (Menggembirakan).`,
    reflectActivities: `1. Setiap kelompok/warga belajar mempresentasikan hasil karya atau temuan diskusi.\n2. Tanya jawab dan umpan balik membangun dari teman sebaya dan tutor.\n3. Warga belajar menuliskan refleksi pribadi: hal baru yang dipahami, tantangan yang dihadapi, dan rencana penerapan di kehidupan nyata.`,
    closingActivities: `1. Menyimpulkan materi bersama-sama dan menguatkan konsep kunci.\n2. Menyampaikan umpan balik umum, apresiasi atas partisipasi aktif, serta informasi tindak lanjut (pengayaan/remedial).\n3. Doa penutup dan salam.`,
    diagnosticAssessment: `Pertanyaan pemantik lisan/tertulis singkat pada awal pertemuan untuk mengetahui pengetahuan awal dan pengalaman warga belajar tentang "${title}".`,
    formativeAssessment: `Observasi keaktifan diskusi, penilaian proses pengerjaan LKPD/proyek mini, cek pemahaman lisan, dan lembar refleksi diri warga belajar. (Formatif tidak otomatis menjadi nilai rapor akhir.)`,
    summativeAssessment: `Penugasan/tes tertulis kontekstual atau unjuk kerja produk akhir yang mengacu pada ketercapaian Tujuan Pembelajaran (${pickedObjectives.map(o => o.code).join(", ") || "TP"}).`,
    lkpdNotes: `LKPD "${title}" mencakup: (a) Identitas warga belajar, (b) Tujuan & petunjuk kerja, (c) Studi kasus kontekstual, (d) Tugas praktik/diskusi kelompok, dan (e) Kolom refleksi singkat.`,
    readingMaterials: `Modul Pendidikan Kesetaraan Paket ${classroom.program} mata pelajaran ${subjectLabel}, bahan tayang/ringkasan tutor, artikel atau video kontekstual terkait "${title}".`,
    rubricNotes: `Rubrik 4 tingkat: (4) Sangat Baik — memahami & menerapkan konsep dengan tepat dan kreatif; (3) Baik — menerapkan konsep dengan tepat; (2) Cukup — memerlukan sedikit bimbingan; (1) Perlu Bimbingan — belum tuntas dan perlu pendampingan lanjutan.`,
    reflectionNotes: `Catat keterlaksanaan alokasi waktu (${durationJp} JP / ${meetingCount} pertemuan), bagian materi yang paling diminati warga belajar, hambatan belajar yang muncul, serta perbaikan untuk pertemuan berikutnya.`
  };

  const config = getAiConfig();
  if (config.provider !== "local") {
    const prompt = [
      `Susun Rencana Pembelajaran Mendalam (Modul Ajar) Pendidikan Kesetaraan Indonesia dalam format JSON murni tanpa markdown.`,
      `Satuan: PKBM · Paket ${classroom.program} · Rombel: ${classroom.name} · Fase: ${classroom.phase}`,
      `Mata Pelajaran: ${subjectLabel} (${subject.skk} SKK)`,
      `Judul/Topik: ${title}`,
      `Alokasi: ${durationJp} JP (${meetingCount} pertemuan) · Moda: ${learningMode}`,
      `Tujuan Pembelajaran:\n${tpSummary}`,
      `Keluarkan objek JSON dengan kunci persis: studentReadiness, materialCharacteristics, dimensions (array string dari 8 Dimensi Profil Lulusan), pedagogicalPractice, learningPartnership, learningEnvironment, digitalTools, openingActivities, understandActivities, applyActivities, reflectActivities, closingActivities, diagnosticAssessment, formativeAssessment, summativeAssessment, lkpdNotes, readingMaterials, rubricNotes, reflectionNotes.`
    ].join("\n\n");
    try {
      const rawText = await callExternalLlm(config, prompt);
      if (rawText) {
        const match = rawText.match(/\{[\s\S]*\}/);
        if (match) {
          const parsed = JSON.parse(match[0]) as Partial<GeneratedLessonPlanDraft>;
          const merged: GeneratedLessonPlanDraft = {
            ...localFallback,
            ...Object.fromEntries(
              Object.entries(parsed).filter(([, v]) =>
                (typeof v === "string" && v.trim()) || (Array.isArray(v) && v.length > 0)
              )
            )
          };
          return {
            provider: config.provider,
            draft: merged,
            note: `Draf RPP disusun oleh AI (${config.provider.toUpperCase()}). Mohon tinjau sebelum disimpan.`
          };
        }
      }
    } catch {
      // Fallback ke generator lokal yang deterministik
    }
  }

  return {
    provider: "local",
    draft: localFallback,
    note: "Draf RPP lengkap disusun menggunakan generator lokal Pembelajaran Mendalam. Silakan tinjau dan sesuaikan."
  };
}

export interface GeneratedMediaItem {
  type: "Video" | "Dokumen/PDF" | "Presentasi" | "Tautan Web" | "LKPD/Latihan";
  title: string;
  description: string;
  url: string;
}

export async function generateMediaSuggestionsWithAi(
  user: Account,
  raw: unknown
): Promise<{ provider: AiProvider; items: GeneratedMediaItem[]; note: string }> {
  if (user.role === "siswa") {
    throw new Error("Fitur AI media pembelajaran hanya untuk pendidik dan admin PKBM.");
  }
  const input = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const classroomId = String(input.classroomId || "");
  const subjectId = String(input.subjectId || "");
  const topicInput = String(input.topic || "").trim();
  const lessonPlanId = String(input.lessonPlanId || "").trim();

  const classroom = get<Classroom>("classrooms", classroomId);
  const subject = get<Subject>("subjects", subjectId);
  if (!classroom || !subject) throw new Error("Rombel atau mata pelajaran tidak ditemukan.");
  if (["tutor", "wali"].includes(user.role)) {
    const assignments = all<Assignment>("assignments");
    if (!canTeach(user, subject, classroom, assignments)) {
      throw new Error("Anda tidak memiliki penugasan mengajar pada mata pelajaran ini.");
    }
  }

  const plan = lessonPlanId ? get<LessonPlan>("lessonPlans", lessonPlanId) : undefined;
  const subjectLabel = subject.reportName || subject.name;
  const topic = topicInput || plan?.title || subjectLabel;
  const encodedQuery = encodeURIComponent(`${topic} ${subjectLabel} Paket ${classroom.program}`);

  const localItems: GeneratedMediaItem[] = [
    {
      type: "Video",
      title: `Video Pemantik: ${topic}`,
      description: `Putar pada awal sesi (5–10 menit) untuk membangun konteks nyata dan memicu diskusi awal warga belajar Paket ${classroom.program}.`,
      url: `https://www.youtube.com/results?search_query=${encodedQuery}`
    },
    {
      type: "Dokumen/PDF",
      title: `Ringkasan Materi & Bahan Bacaan: ${topic}`,
      description: `Modul ringkas Fase ${classroom.phase} berisi konsep inti, contoh kasus sehari-hari, dan glosarium untuk belajar mandiri di rumah.`,
      url: `https://www.google.com/search?q=${encodeURIComponent(`${topic} modul ${subjectLabel} pdf`)}`
    },
    {
      type: "Presentasi",
      title: `Slide Tayang Interaktif: ${topic}`,
      description: `Panduan visual terstruktur untuk sesi tatap muka/tutorial: apersepsi, konsep kunci, studi kasus, dan poin refleksi.`,
      url: `https://www.google.com/search?q=${encodeURIComponent(`${topic} presentasi ${subjectLabel}`)}`
    },
    {
      type: "LKPD/Latihan",
      title: `LKPD Kontekstual & Latihan Mandiri: ${topic}`,
      description: `Lembar kerja aplikatif berbasis masalah/proyek sederhana lengkap dengan petunjuk pengerjaan dan pertanyaan refleksi diri.`,
      url: `https://www.google.com/search?q=${encodeURIComponent(`LKPD ${topic} ${subjectLabel}`)}`
    },
    {
      type: "Tautan Web",
      title: `Referensi Digital Pendukung: ${subjectLabel}`,
      description: `Kumpulan sumber belajar terbuka untuk pengayaan bagi warga belajar yang telah menyelesaikan latihan utama.`,
      url: `https://buku.kemdikbud.go.id/`
    }
  ];

  const config = getAiConfig();
  if (config.provider !== "local") {
    const prompt = [
      `Buat 5 rekomendasi Media Pembelajaran sistematis untuk Pendidikan Kesetaraan Indonesia dalam format JSON murni tanpa markdown.`,
      `Satuan: PKBM · Paket ${classroom.program} · Rombel ${classroom.name} (Fase ${classroom.phase})`,
      `Mata Pelajaran: ${subjectLabel} · Topik: ${topic}`,
      `Keluarkan array JSON dengan 5 objek berisi kunci persis: type (pilih dari "Video" | "Dokumen/PDF" | "Presentasi" | "Tautan Web" | "LKPD/Latihan"), title, description (panduan singkat penggunaan media), url (tautan https:// yang valid).`
    ].join("\n\n");
    try {
      const rawText = await callExternalLlm(config, prompt);
      if (rawText) {
        const match = rawText.match(/\[[\s\S]*\]/);
        if (match) {
          const parsed = JSON.parse(match[0]) as GeneratedMediaItem[];
          const validTypes = new Set(["Video", "Dokumen/PDF", "Presentasi", "Tautan Web", "LKPD/Latihan"]);
          const cleaned = parsed
            .filter(item => item && typeof item.title === "string" && item.title.trim())
            .map((item, i) => ({
              type: (validTypes.has(item.type) ? item.type : localItems[i % localItems.length].type) as GeneratedMediaItem["type"],
              title: item.title.trim().slice(0, 180),
              description: String(item.description || "").trim().slice(0, 600),
              url: /^https?:\/\//i.test(String(item.url || "")) ? String(item.url) : localItems[i % localItems.length].url
            }));
          if (cleaned.length >= 2) {
            return {
              provider: config.provider,
              items: cleaned.slice(0, 6),
              note: `${cleaned.length} rekomendasi media disusun oleh AI (${config.provider.toUpperCase()}). Sesuaikan URL dengan berkas/video Anda.`
            };
          }
        }
      }
    } catch {
      // Fallback ke rekomendasi lokal
    }
  }

  return {
    provider: "local",
    items: localItems,
    note: "5 rekomendasi media sistematis disusun oleh generator lokal. Anda dapat memakai satu per satu atau menambahkan semuanya lalu menyesuaikan URL."
  };
}

export interface ExecutiveDecisionItem {
  id: string;
  domain: "Akademik" | "Kehadiran" | "PBD / Mutu" | "Anggaran BOSP" | "Rapor & Tata Kelola";
  priority: "Kritis" | "Tinggi" | "Sedang" | "Optimal";
  title: string;
  evidence: string;
  recommendation: string;
  targetView: string;
}

export interface ExecutiveDecisionDomainScore {
  domain: string;
  score: number;
  status: "Kritis" | "Perlu Perhatian" | "Baik" | "Unggul";
  summary: string;
}

export interface ExecutiveDecisionReport {
  generatedAt: string;
  provider: string;
  semester: string;
  overallScore: number;
  overallLabel: string;
  executiveSummary: string;
  domainScores: ExecutiveDecisionDomainScore[];
  decisions: ExecutiveDecisionItem[];
  metrics: {
    students: number;
    classrooms: number;
    gradeCompletionPct: number;
    avgScore: number | null;
    lowScoreCount: number;
    highScoreCount: number;
    publishedPct: number;
    revisionCount: number;
    highAlphaCount: number;
    homeroomPct: number;
    pbdUrgentCount: number;
    pbdUncoveredCount: number;
    paguTotal: number;
    rkasTotal: number;
    rkasOverBudget: boolean;
  };
}

export async function analyzeInstitutionDecisionWithAi(
  user: Account,
  raw: Record<string, unknown> = {}
): Promise<ExecutiveDecisionReport> {
  assertRole(user, ["admin", "operator", "kepala", "wali", "tutor"]);
  const inst = institution();
  const semester = String(raw.semester || inst.semester || "").trim() || inst.semester;
  const programFilter = ["A", "B", "C"].includes(String(raw.program || "").toUpperCase())
    ? String(raw.program).toUpperCase()
    : "";

  const classes = all<Classroom>("classrooms").filter(
    c => c.semester === semester && (!programFilter || c.program === programFilter)
  );
  const classIds = new Set(classes.map(c => c.id));
  const students = all<Student>("students").filter(s => classIds.has(s.classroomId));
  const studentIds = new Set(students.map(s => s.id));
  const subjects = all<Subject>("subjects").filter(s => s.semester === semester);
  const grades = all<Grade>("grades").filter(g => g.semester === semester && studentIds.has(g.studentId));
  const homeroom = all<Homeroom>("homeroom").filter(h => h.semester === semester && studentIds.has(h.studentId));
  const reports = all<Report>("reports").filter(r => r.semester === semester && studentIds.has(r.studentId));
  const revisions = setting<Record<string, unknown>>("revisions", {});

  // Grade expectations
  const expectedGrades = students.reduce((sum, st) => {
    const cls = classes.find(c => c.id === st.classroomId);
    if (!cls) return sum;
    return sum + mappedSubjects(subjects, cls, classMapping(cls)).length;
  }, 0);
  const gradeCompletionPct = expectedGrades > 0 ? Math.min(100, Math.round((grades.length / expectedGrades) * 100)) : 0;
  const validScores = grades.map(g => g.score).filter((v): v is number => v !== null && Number.isFinite(v));
  const avgScore = validScores.length ? Math.round((validScores.reduce((a, b) => a + b, 0) / validScores.length) * 10) / 10 : null;
  const lowScoreCount = validScores.filter(v => v < 70).length;
  const highScoreCount = validScores.filter(v => v >= 85).length;

  // Report & Homeroom status
  const publishedIds = new Set(reports.filter(r => r.status === "PUBLISHED").map(r => r.studentId));
  const publishedPct = students.length > 0 ? Math.round((publishedIds.size / students.length) * 100) : 0;
  const revisionCount = students.filter(s => Boolean(revisions[s.id])).length;
  const homeroomByStudent = new Map(homeroom.map(h => [h.studentId, h]));
  const notedCount = students.filter(s => Boolean(homeroomByStudent.get(s.id)?.note?.trim())).length;
  const homeroomPct = students.length > 0 ? Math.round((notedCount / students.length) * 100) : 0;
  const highAlphaCount = students.filter(s => (homeroomByStudent.get(s.id)?.absent ?? 0) >= 5).length;

  // PBD & BOSP read safely without circular imports
  type RawPbd = {
    year?: string;
    paguReguler?: number;
    paguKinerja?: number;
    paguByScope?: Record<string, { paguReguler: number; paguKinerja: number }>;
    indicators?: { id: string; code: string; program?: string; spectrum?: string }[];
    rktActivities?: { id: string; indicatorId?: string; program?: string }[];
    rkasItems?: { rktActivityId?: string; program?: string; totalPrice?: number; component?: string }[];
  };
  const pbd = setting<RawPbd>("pbd_rapor_pendidikan_v1", {});
  const pbdYear = String(pbd.year || new Date().getFullYear());
  const pbdIndicators = (pbd.indicators || []).filter(i => !programFilter || (i.program || "UMUM") === programFilter);
  const pbdRkt = (pbd.rktActivities || []).filter(a => !programFilter || (a.program || "UMUM") === programFilter);
  const pbdRktIds = new Set(pbdRkt.map(a => a.indicatorId));
  const pbdUrgent = pbdIndicators.filter(i => i.spectrum === "Merah" || i.spectrum === "Kuning");
  const pbdUncovered = pbdUrgent.filter(i => !pbdRktIds.has(i.id));
  const pbdRkas = (pbd.rkasItems || []).filter(r => !programFilter || (r.program || "UMUM") === programFilter);
  const rkasTotal = pbdRkas.reduce((s, r) => s + (Number(r.totalPrice) || 0), 0);
  const paguEntry =
    pbd.paguByScope?.[`${programFilter || "ALL"}:${pbdYear}`] ||
    pbd.paguByScope?.[`ALL:${pbdYear}`] ||
    { paguReguler: pbd.paguReguler || 0, paguKinerja: pbd.paguKinerja || 0 };
  const paguTotal = (paguEntry.paguReguler || 0) + (paguEntry.paguKinerja || 0);
  const rkasOverBudget = paguTotal > 0 && rkasTotal > paguTotal;
  const honorTotal = pbdRkas.filter(r => r.component === "Honor").reduce((s, r) => s + (Number(r.totalPrice) || 0), 0);
  const honorPct = paguEntry.paguReguler > 0 ? Math.round((honorTotal / paguEntry.paguReguler) * 1000) / 10 : 0;

  // Deterministic Domain Health Scores (0–100)
  const academicScore = students.length
    ? Math.round(gradeCompletionPct * 0.55 + Math.min(100, avgScore ?? 0) * 0.45)
    : 100;
  const attendanceScore = students.length
    ? Math.max(0, Math.min(100, Math.round(homeroomPct * 0.6 + (100 - (highAlphaCount / students.length) * 200) * 0.4)))
    : 100;
  const reportScore = students.length
    ? Math.max(0, Math.min(100, Math.round(publishedPct * 0.8 + (revisionCount === 0 ? 20 : Math.max(0, 20 - revisionCount * 2)))))
    : 100;
  const pbdScore = pbdIndicators.length
    ? Math.max(0, Math.min(100, Math.round(100 - (pbdUncovered.length / Math.max(1, pbdIndicators.length)) * 80 - (pbdUrgent.length / Math.max(1, pbdIndicators.length)) * 30)))
    : 60;
  const budgetScore = paguTotal === 0 ? 50 : rkasOverBudget ? 35 : honorPct > 50 ? 60 : Math.min(100, Math.round(70 + (rkasTotal > 0 ? 30 : 0)));

  const statusOf = (sc: number): ExecutiveDecisionDomainScore["status"] =>
    sc >= 85 ? "Unggul" : sc >= 70 ? "Baik" : sc >= 50 ? "Perlu Perhatian" : "Kritis";

  const domainScores: ExecutiveDecisionDomainScore[] = [
    { domain: "Akademik", score: academicScore, status: statusOf(academicScore), summary: `Ketuntasan ${gradeCompletionPct}% · Rerata ${avgScore !== null ? avgScore.toFixed(1) : "—"}` },
    { domain: "Kehadiran & Wali", score: attendanceScore, status: statusOf(attendanceScore), summary: `Catatan wali ${homeroomPct}% · ${highAlphaCount} risiko alpa` },
    { domain: "Tata Kelola Rapor", score: reportScore, status: statusOf(reportScore), summary: `Terbit ${publishedPct}% · ${revisionCount} revisi aktif` },
    { domain: "Mutu PBD", score: pbdScore, status: statusOf(pbdScore), summary: pbdIndicators.length ? `${pbdUrgent.length} prioritas (${pbdUncovered.length} belum di RKT)` : "Belum ada data impor" },
    { domain: "Anggaran BOSP", score: budgetScore, status: statusOf(budgetScore), summary: paguTotal ? `${Math.round((rkasTotal / paguTotal) * 100)}% serapan · Honor ${honorPct}%` : "Pagu belum ditetapkan" }
  ];

  const overallScore = Math.round(domainScores.reduce((s, d) => s + d.score, 0) / domainScores.length);
  const overallLabel = overallScore >= 85 ? "Sangat Baik" : overallScore >= 70 ? "Baik" : overallScore >= 55 ? "Cukup · Perlu Penguatan" : "Prioritas Intervensi";

  // Expert Ranked Decisions
  const decisions: ExecutiveDecisionItem[] = [];
  if (rkasOverBudget) {
    decisions.push({
      id: "dec-budget-over",
      domain: "Anggaran BOSP",
      priority: "Kritis",
      title: "Defisit Simulasi RKAS Terhadap Pagu BOSP",
      evidence: `Total RKAS Rp ${Math.round(rkasTotal).toLocaleString("id-ID")} melampaui pagu Rp ${Math.round(paguTotal).toLocaleString("id-ID")}.`,
      recommendation: "Tinjau ulang belanja non-prioritas, geser item ke tahap berikutnya, atau sesuaikan volume agar kembali di bawah pagu.",
      targetView: "pbd"
    });
  }
  if (gradeCompletionPct < 100 && students.length > 0) {
    decisions.push({
      id: "dec-grade-gap",
      domain: "Akademik",
      priority: gradeCompletionPct < 70 ? "Kritis" : "Tinggi",
      title: "Ketuntasan Input Nilai Belum Mencapai 100%",
      evidence: `Baru ${grades.length}/${expectedGrades} entri nilai (${gradeCompletionPct}%) terisi pada semester ${semester}.`,
      recommendation: "Lakukan koordinasi dengan tutor mata pelajaran yang belum menuntaskan nilai sebelum penguncian rapor.",
      targetView: "reports"
    });
  }
  if (lowScoreCount > 0) {
    decisions.push({
      id: "dec-remedial",
      domain: "Akademik",
      priority: lowScoreCount >= 10 ? "Tinggi" : "Sedang",
      title: "Intervensi Remedial Diperlukan",
      evidence: `Terdapat ${lowScoreCount} capaian nilai di bawah 70 dari ${validScores.length} nilai terukur.`,
      recommendation: "Jadwalkan klinik remedial berbasis Tujuan Pembelajaran (TP) yang belum tuntas serta penguatan belajar mandiri.",
      targetView: "analytics"
    });
  }
  if (highAlphaCount > 0) {
    decisions.push({
      id: "dec-alpha",
      domain: "Kehadiran",
      priority: highAlphaCount >= 5 ? "Kritis" : "Tinggi",
      title: "Deteksi Risiko Ketidakhadiran Tinggi",
      evidence: `${highAlphaCount} warga belajar tercatat tanpa keterangan (Alpa) >= 5 hari.`,
      recommendation: "Tindak lanjuti melalui pendampingan wali kelas dan komunikasi orang tua/wali guna mencegah putus belajar.",
      targetView: "homeroom"
    });
  }
  if (pbdUncovered.length > 0) {
    decisions.push({
      id: "dec-pbd-gap",
      domain: "PBD / Mutu",
      priority: "Tinggi",
      title: "Indikator Prioritas PBD Belum Terakomodasi di RKT",
      evidence: `${pbdUncovered.length} dari ${pbdUrgent.length} indikator Merah/Kuning belum memiliki kegiatan benahi.`,
      recommendation: "Tambahkan kegiatan benahi terarah (prioritaskan non-biaya terlebih dahulu) ke dalam RKT / RKJP.",
      targetView: "pbd"
    });
  }
  if (revisionCount > 0) {
    decisions.push({
      id: "dec-revision",
      domain: "Rapor & Tata Kelola",
      priority: "Sedang",
      title: "Dokumen Rapor Masih Dalam Status Revisi",
      evidence: `${revisionCount} warga belajar sedang dalam mode revisi rapor.`,
      recommendation: "Selesaikan verifikasi perubahan dan lakukan penerbitan ulang agar arsip rapor semester seragam.",
      targetView: "reports"
    });
  }
  if (honorPct > 50) {
    decisions.push({
      id: "dec-honor-cap",
      domain: "Anggaran BOSP",
      priority: "Tinggi",
      title: "Proporsi Honorarium Melebihi Ambang Acuan",
      evidence: `Honorarium tercatat ${honorPct}% dari Pagu Reguler aktif.`,
      recommendation: "Evaluasi ulang porsi honor agar sesuai ketentuan BOP Kesetaraan dan menjaga keseimbangan anggaran mutu.",
      targetView: "pbd"
    });
  }
  if (!decisions.length) {
    decisions.push({
      id: "dec-optimal",
      domain: "Rapor & Tata Kelola",
      priority: "Optimal",
      title: "Seluruh Indikator Operasional Berjalan Baik",
      evidence: `Ketuntasan nilai ${gradeCompletionPct}%, rapor terbit ${publishedPct}%, tanpa defisit anggaran.`,
      recommendation: "Pertahankan ritme evaluasi berkala dan dokumentasikan praktik baik ke dalam RKJM tahun berikutnya.",
      targetView: "analytics"
    });
  }

  let executiveSummary =
    `Skor kesehatan sistem ${semester}${programFilter ? ` (Paket ${programFilter})` : ""} berada pada angka ${overallScore}/100 (${overallLabel}). ` +
    `Ketuntasan nilai mencapai ${gradeCompletionPct}% dengan rerata ${avgScore !== null ? avgScore.toFixed(1) : "—"}, penerbitan rapor ${publishedPct}%, ` +
    `dan ${decisions.filter(d => d.priority !== "Optimal").length} poin tindakan strategis prioritas lintas akademik, kehadiran, PBD, serta anggaran.`;
  let provider = "local";

  const config = getAiConfig();
  if (config.provider !== "local") {
    const prompt = [
      "Anda adalah analis kebijakan senior pendidikan kesetaraan (PKBM) di Indonesia.",
      "Tulis ringkasan eksekutif 2–3 kalimat berbahasa Indonesia formal dan tajam HANYA berdasarkan fakta JSON berikut. Jangan mengarang angka baru.",
      JSON.stringify({
        semester,
        program: programFilter || "Semua Paket",
        overallScore,
        overallLabel,
        domainScores,
        metrics: { students: students.length, gradeCompletionPct, avgScore, lowScoreCount, publishedPct, revisionCount, highAlphaCount, pbdUrgent: pbdUrgent.length, pbdUncovered: pbdUncovered.length, paguTotal, rkasTotal, rkasOverBudget, honorPct }
      })
    ].join("\n\n");
    try {
      const text = await callExternalLlm(config, prompt);
      if (text && text.trim().length > 30) {
        executiveSummary = text.trim().slice(0, 700);
        provider = config.provider;
      }
    } catch {
      // Fallback ke sintesis analitik lokal
    }
  }

  audit(user.name, "Analisa Eksekutif AI Core", `${semester} · Skor ${overallScore} (${provider})`);

  return {
    generatedAt: new Date().toISOString(),
    provider,
    semester,
    overallScore,
    overallLabel,
    executiveSummary,
    domainScores,
    decisions,
    metrics: {
      students: students.length,
      classrooms: classes.length,
      gradeCompletionPct,
      avgScore,
      lowScoreCount,
      highScoreCount,
      publishedPct,
      revisionCount,
      highAlphaCount,
      homeroomPct,
      pbdUrgentCount: pbdUrgent.length,
      pbdUncoveredCount: pbdUncovered.length,
      paguTotal,
      rkasTotal,
      rkasOverBudget
    }
  };
}
