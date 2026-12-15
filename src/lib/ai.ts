import { z } from "zod";
import { all, audit, get, institution, put, setSetting, setting } from "./db";
import { canAccessClass, canTeach, composeCompetencyDescription } from "./domain";
import { assertRole } from "./service";
import type {
  Account,
  AiConfig,
  AiProvider,
  AiRolePolicy,
  Assessment,
  Assignment,
  Classroom,
  CurriculumVersion,
  GeneratedTpDraft,
  Grade,
  Homeroom,
  LearningAnalysisReport,
  Objective,
  Role,
  Student,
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

function recordAiUsage(usageKey: string, used: number) {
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

async function callExternalLlm(config: AiConfig, prompt: string): Promise<string | null> {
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
  const local = `Yth. ${input.targetName || "Bapak/Ibu Tutor"},\n\nMohon bantuan untuk melengkapi data berikut:\n${items.map((it, i) => `${i + 1}. ${it}`).join("\n")}\n\nSilakan lengkapi pada aplikasi e-Rapor PKBM agar proses penilaian dan rapor berjalan lancar. Terima kasih.`;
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
