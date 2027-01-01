-- Skema PostgreSQL untuk eRaporPK (Pendidikan Kesetaraan PKBM)
-- Kompatibel dengan PostgreSQL 15+
-- Jalankan: psql "$DATABASE_URL" -f db/postgres/schema.sql

CREATE TABLE IF NOT EXISTS records (
  kind TEXT NOT NULL,
  id TEXT NOT NULL,
  data JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (kind, id)
);
CREATE INDEX IF NOT EXISTS idx_records_kind ON records (kind);
CREATE INDEX IF NOT EXISTS idx_records_data_gin ON records USING GIN (data);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS credentials (
  user_id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires BIGINT NOT NULL,
  impersonator_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions (expires);

CREATE TABLE IF NOT EXISTS audit (
  id TEXT PRIMARY KEY,
  at TIMESTAMPTZ NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  detail TEXT NOT NULL,
  device TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_audit_at ON audit (at DESC);

CREATE TABLE IF NOT EXISTS attempts (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  until BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS portal_keys (
  student_id TEXT PRIMARY KEY,
  hash TEXT NOT NULL UNIQUE,
  expires BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  user_id TEXT NOT NULL,
  status TEXT NOT NULL,
  progress INTEGER NOT NULL,
  total INTEGER NOT NULL,
  params JSONB NOT NULL,
  result_path TEXT NOT NULL DEFAULT '',
  error TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);

-- View relasional siap query untuk pelaporan & integrasi struktur e-Rapor
CREATE OR REPLACE VIEW v_classrooms AS
SELECT
  id,
  data->>'name' AS nama_rombel,
  data->>'program' AS paket,
  data->>'phase' AS fase,
  data->>'level' AS tingkat,
  data->>'semester' AS semester,
  data->>'waliId' AS wali_id,
  data->>'source' AS sumber
FROM records
WHERE kind = 'classrooms';

CREATE OR REPLACE VIEW v_students AS
SELECT
  id,
  data->>'name' AS nama,
  data->>'nisn' AS nisn,
  data->>'nis' AS nipd,
  data->>'gender' AS jenis_kelamin,
  data->>'classroomId' AS rombel_id,
  data->>'source' AS sumber
FROM records
WHERE kind = 'students';

CREATE OR REPLACE VIEW v_subjects AS
SELECT
  id,
  data->>'name' AS nama_mapel,
  data->>'shortName' AS nama_singkat,
  data->>'code' AS kode_mapel,
  data->>'dapodikId' AS mata_pelajaran_id_dapodik,
  data->>'program' AS paket,
  data->>'group' AS kelompok,
  (data->>'skk')::NUMERIC AS skk,
  data->>'semester' AS semester
FROM records
WHERE kind = 'subjects';

CREATE OR REPLACE VIEW v_grades AS
SELECT
  id,
  data->>'studentId' AS student_id,
  data->>'subjectId' AS subject_id,
  data->>'semester' AS semester,
  NULLIF(data->>'score', '')::NUMERIC AS nilai_akhir,
  data->>'description' AS capaian_kompetensi,
  data->>'workflowStatus' AS status_alur
FROM records
WHERE kind = 'grades';

CREATE OR REPLACE VIEW v_reports AS
SELECT
  id,
  data->>'studentId' AS student_id,
  data->>'semester' AS semester,
  (data->>'revision')::INTEGER AS revisi,
  data->>'status' AS status,
  data->>'checksum' AS checksum_sha256,
  data->>'publishedAt' AS diterbitkan_pada
FROM records
WHERE kind = 'reports';

CREATE OR REPLACE VIEW v_lesson_plans AS
SELECT
  id,
  data->>'classroomId' AS classroom_id,
  data->>'subjectId' AS subject_id,
  data->>'teacherId' AS teacher_id,
  data->>'semester' AS semester,
  data->>'title' AS judul_rpp,
  data->>'learningMode' AS moda,
  (data->>'durationJp')::INTEGER AS jp,
  (data->>'meetingCount')::INTEGER AS jumlah_pertemuan
FROM records
WHERE kind = 'lessonPlans';

CREATE OR REPLACE VIEW v_attendance_sessions AS
SELECT
  id,
  data->>'classroomId' AS classroom_id,
  data->>'subjectId' AS subject_id,
  data->>'teacherId' AS teacher_id,
  data->>'semester' AS semester,
  data->>'date' AS tanggal,
  (data->>'meetingNo')::INTEGER AS pertemuan_ke,
  data->>'topic' AS materi
FROM records
WHERE kind = 'attendanceSessions';

CREATE OR REPLACE VIEW v_learning_media AS
SELECT
  id,
  data->>'classroomId' AS classroom_id,
  data->>'subjectId' AS subject_id,
  data->>'teacherId' AS teacher_id,
  data->>'semester' AS semester,
  data->>'type' AS jenis_media,
  data->>'title' AS judul_media,
  data->>'url' AS tautan_url,
  COALESCE((data->>'publishedToStudent')::BOOLEAN, FALSE) AS tampil_di_siswa
FROM records
WHERE kind = 'learningMedia';
