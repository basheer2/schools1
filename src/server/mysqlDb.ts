import mysql, { type Pool, type RowDataPacket } from 'mysql2/promise';
import type {
  AcademicPeriodLock,
  PlatformSettings,
  School,
  SchoolHomepageConfig,
  StudentFeePayment,
  StudentRecord,
  SubscriptionPlanConfig,
} from '../types.ts';
import { computeRawTotals } from '../utils/grading.ts';

export interface MysqlUserRowShape {
  id: string;
  role: string;
  identifier: string;
  email?: string;
  name: string;
  title: string;
  schoolName: string;
  academicId?: string;
  seatNumber?: string;
  phone?: string;
  status: string;
  permissions: string[];
  linkedSeatNumbers?: string[];
  teacherScope?: unknown;
  mustChangePassword?: boolean;
  passwordResetReason?: string;
  biometricEnabled?: boolean;
  biometricCredential?: unknown;
  canManageGrades?: boolean;
  tokenVersion: number;
  passwordHash: string | null;
  createdAt: string;
}

export interface MysqlPasswordResetRow {
  token: string;
  userId: string;
  email: string;
  expiresAt: number;
}

export interface MysqlSnapshotPayload {
  sessionSecret: string;
  snapshotVersion: number;
  authInitialized: boolean;
  schools: School[];
  users: MysqlUserRowShape[];
  students: StudentRecord[];
  platformSettings: PlatformSettings;
  subscriptionPlans: SubscriptionPlanConfig[];
  schoolHomepages: Record<string, SchoolHomepageConfig>;
  academicPeriodLocks: AcademicPeriodLock[];
  studentFeePayments: StudentFeePayment[];
  passwordResetTokens: MysqlPasswordResetRow[];
  extraMeta: Record<string, unknown>;
}

export interface MysqlDbStatus {
  connected: boolean;
  provider: 'Aiven MySQL';
  error?: string;
}

export const MYSQL_SCHEMA_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS platform_settings (
    id VARCHAR(64) PRIMARY KEY,
    config_json LONGTEXT,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS subscription_plans (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(255),
    price DECIMAL(12,2),
    duration_days INT,
    max_students INT,
    features_json LONGTEXT,
    is_active BOOLEAN DEFAULT TRUE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS schools (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(255),
    slug VARCHAR(255),
    principal_id VARCHAR(64),
    plan_id VARCHAR(64),
    status VARCHAR(50),
    show_public_results BOOLEAN DEFAULT TRUE,
    site_config_json LONGTEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(64) PRIMARY KEY,
    school_id VARCHAR(64),
    role VARCHAR(50),
    full_name VARCHAR(255),
    email VARCHAR(255),
    phone VARCHAR(50),
    password_hash VARCHAR(255),
    permissions_json LONGTEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS students (
    id VARCHAR(64) PRIMARY KEY,
    school_id VARCHAR(64),
    full_name VARCHAR(255),
    seat_number VARCHAR(100),
    grade_level VARCHAR(100),
    class_section VARCHAR(100),
    academic_year VARCHAR(50),
    guardian_phone VARCHAR(50),
    parent_id VARCHAR(64)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS academic_grades (
    id VARCHAR(64) PRIMARY KEY,
    school_id VARCHAR(64),
    student_id VARCHAR(64),
    seat_number VARCHAR(100),
    academic_year VARCHAR(50),
    semester VARCHAR(50),
    grade_level VARCHAR(100),
    subjects_json LONGTEXT,
    total_score DECIMAL(8,2),
    percentage DECIMAL(5,2),
    rating VARCHAR(50),
    is_locked BOOLEAN DEFAULT FALSE,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS financial_records (
    id VARCHAR(64) PRIMARY KEY,
    school_id VARCHAR(64),
    student_id VARCHAR(64),
    academic_year VARCHAR(50),
    total_fee DECIMAL(12,2),
    paid_amount DECIMAL(12,2),
    installments_json LONGTEXT,
    status VARCHAR(50)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS password_resets (
    token VARCHAR(128) PRIMARY KEY,
    user_id VARCHAR(64),
    email VARCHAR(255),
    expires_at BIGINT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

export function isMysqlConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(
    env.DB_HOST?.trim() && env.DB_USER?.trim() && env.DB_PASSWORD !== undefined && env.DB_PASSWORD !== ''
  );
}

export function buildMysqlPoolConfig(env: NodeJS.ProcessEnv = process.env) {
  return {
    host: env.DB_HOST,
    port: Number(env.DB_PORT) || 3306,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME || 'defaultdb',
    ssl: { rejectUnauthorized: false },
    waitForConnections: true,
    connectionLimit: 10,
    charset: 'utf8mb4',
  };
}

export function createMysqlPoolFromEnv(env: NodeJS.ProcessEnv = process.env): Pool {
  return mysql.createPool(buildMysqlPoolConfig(env));
}

export function mapDurationLabelToDays(label?: string): number {
  if (label === 'سنوي') return 365;
  if (label === 'فصلي') return 120;
  return 30;
}

export function buildStudentRowId(schoolId: string, seatNumber: string, academicYear: string): string {
  const safeYear = (academicYear || 'default').replace(/\s+/g, '');
  return `${schoolId}::${seatNumber}::${safeYear}`.slice(0, 64);
}

export function buildGradeRowId(studentId: string, semester = 'full'): string {
  const semTag =
    semester === 'الفصل الدراسي الأول'
      ? 't1'
      : semester === 'الفصل الدراسي الثاني'
        ? 't2'
        : 'yr';
  return `${studentId}::${semTag}`.slice(0, 64);
}

export async function checkMysqlStatus(pool: Pool | null): Promise<MysqlDbStatus> {
  if (!pool || !isMysqlConfigured()) {
    return {
      connected: false,
      provider: 'Aiven MySQL',
      error:
        'Aiven MySQL credentials are not configured yet (set DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, and DB_NAME).',
    };
  }
  try {
    await pool.query('SELECT 1');
    return { connected: true, provider: 'Aiven MySQL' };
  } catch (err) {
    return {
      connected: false,
      provider: 'Aiven MySQL',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function initMysqlDatabase(pool: Pool): Promise<void> {
  for (const ddl of MYSQL_SCHEMA_STATEMENTS) {
    await pool.query(ddl);
  }
}

export async function upsertPasswordResetInMysql(
  pool: Pool,
  record: MysqlPasswordResetRow
): Promise<void> {
  await pool.execute(
    `INSERT INTO password_resets (token, user_id, email, expires_at)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), email = VALUES(email), expires_at = VALUES(expires_at)`,
    [record.token, record.userId, record.email, record.expiresAt]
  );
}

export async function getPasswordResetFromMysql(
  pool: Pool,
  tokenHash: string
): Promise<MysqlPasswordResetRow | null> {
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT token, user_id, email, expires_at FROM password_resets WHERE token = ? LIMIT 1`,
    [tokenHash]
  );
  if (!rows || rows.length === 0) return null;
  const r = rows[0];
  return {
    token: String(r.token),
    userId: String(r.user_id || ''),
    email: String(r.email || ''),
    expiresAt: Number(r.expires_at) || 0,
  };
}

export async function deletePasswordResetFromMysql(pool: Pool, tokenHash: string): Promise<void> {
  await pool.execute(`DELETE FROM password_resets WHERE token = ?`, [tokenHash]);
}

export async function deleteUserPasswordResetsFromMysql(pool: Pool, userId: string): Promise<void> {
  await pool.execute(`DELETE FROM password_resets WHERE user_id = ?`, [userId]);
}

export async function syncSnapshotToMysql(
  pool: Pool,
  snapshot: MysqlSnapshotPayload
): Promise<void> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // 1. platform_settings (global + runtime meta)
    await conn.execute(
      `INSERT INTO platform_settings (id, config_json)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE config_json = VALUES(config_json)`,
      ['global', JSON.stringify(snapshot.platformSettings)]
    );

    const runtimeMeta = {
      sessionSecret: snapshot.sessionSecret,
      snapshotVersion: snapshot.snapshotVersion,
      authInitialized: snapshot.authInitialized,
      ...snapshot.extraMeta,
    };
    await conn.execute(
      `INSERT INTO platform_settings (id, config_json)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE config_json = VALUES(config_json)`,
      ['runtime_meta', JSON.stringify(runtimeMeta)]
    );

    // 2. subscription_plans
    const planIds = new Set<string>();
    for (const plan of snapshot.subscriptionPlans) {
      planIds.add(plan.id);
      await conn.execute(
        `INSERT INTO subscription_plans (id, name, price, duration_days, max_students, features_json, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           name = VALUES(name),
           price = VALUES(price),
           duration_days = VALUES(duration_days),
           max_students = VALUES(max_students),
           features_json = VALUES(features_json),
           is_active = VALUES(is_active)`,
        [
          plan.id,
          plan.name,
          Number(plan.priceSar) || 0,
          mapDurationLabelToDays(plan.durationLabel),
          Number(plan.maxStudents) || 0,
          JSON.stringify({
            features: plan.features || [],
            targetAudience: plan.targetAudience,
            badgeText: plan.badgeText,
            durationLabel: plan.durationLabel,
            unlimitedStudents: plan.unlimitedStudents,
            highlighted: plan.highlighted,
          }),
          plan.active ? 1 : 0,
        ]
      );
    }
    if (planIds.size > 0) {
      const placeholders = Array.from(planIds).map(() => '?').join(',');
      await conn.execute(
        `DELETE FROM subscription_plans WHERE id NOT IN (${placeholders})`,
        Array.from(planIds)
      );
    }

    // 3. schools (map name -> id for relational joins)
    const schoolIdByName = new Map<string, string>();
    const principalBySchool = new Map<string, string>();
    for (const u of snapshot.users) {
      if (u.role === 'principal' && u.schoolName) {
        principalBySchool.set(u.schoolName, u.id);
      }
    }

    const planIdByName = new Map<string, string>();
    for (const p of snapshot.subscriptionPlans) {
      planIdByName.set(p.name, p.id);
    }

    for (const sch of snapshot.schools) {
      schoolIdByName.set(sch.name, sch.id);
      const slug = (sch.subdomain || sch.id).split('.')[0] || sch.id;
      const planId = planIdByName.get(sch.plan) || sch.plan || '';
      const siteConfig = {
        school: sch,
        homepage: snapshot.schoolHomepages[sch.name] || null,
      };
      await conn.execute(
        `INSERT INTO schools (id, name, slug, principal_id, plan_id, status, show_public_results, site_config_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           name = VALUES(name),
           slug = VALUES(slug),
           principal_id = VALUES(principal_id),
           plan_id = VALUES(plan_id),
           status = VALUES(status),
           show_public_results = VALUES(show_public_results),
           site_config_json = VALUES(site_config_json)`,
        [
          sch.id,
          sch.name,
          slug,
          principalBySchool.get(sch.name) || null,
          planId,
          sch.status,
          sch.resultsPublished ? 1 : 0,
          JSON.stringify(siteConfig),
        ]
      );
    }

    // 4. users
    const userIds: string[] = [];
    for (const u of snapshot.users) {
      userIds.push(u.id);
      const schoolId = schoolIdByName.get(u.schoolName) || (u.role === 'owner' ? 'platform' : u.schoolName);
      const meta = {
        identifier: u.identifier,
        title: u.title,
        schoolName: u.schoolName,
        academicId: u.academicId,
        seatNumber: u.seatNumber,
        status: u.status,
        permissions: u.permissions || [],
        linkedSeatNumbers: u.linkedSeatNumbers,
        teacherScope: u.teacherScope,
        mustChangePassword: u.mustChangePassword,
        passwordResetReason: u.passwordResetReason,
        biometricEnabled: u.biometricEnabled,
        biometricCredential: u.biometricCredential,
        canManageGrades: u.canManageGrades,
        tokenVersion: u.tokenVersion,
        createdAt: u.createdAt,
      };
      await conn.execute(
        `INSERT INTO users (id, school_id, role, full_name, email, phone, password_hash, permissions_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           school_id = VALUES(school_id),
           role = VALUES(role),
           full_name = VALUES(full_name),
           email = VALUES(email),
           phone = VALUES(phone),
           password_hash = VALUES(password_hash),
           permissions_json = VALUES(permissions_json)`,
        [
          u.id,
          schoolId.slice(0, 64),
          u.role,
          u.name,
          u.email || u.identifier,
          u.phone || null,
          u.passwordHash || null,
          JSON.stringify(meta),
        ]
      );
    }
    if (userIds.length > 0) {
      const placeholders = userIds.map(() => '?').join(',');
      await conn.execute(`DELETE FROM users WHERE id NOT IN (${placeholders})`, userIds);
    }

    // 5. students & 6. academic_grades
    const parentBySeat = new Map<string, string>();
    for (const u of snapshot.users) {
      if (u.role === 'parent' && Array.isArray(u.linkedSeatNumbers)) {
        for (const seat of u.linkedSeatNumbers) {
          parentBySeat.set(`${u.schoolName}::${seat}`, u.id);
        }
      }
    }

    const activeStudentIds: string[] = [];
    const activeGradeIds: string[] = [];

    for (const st of snapshot.students) {
      const schoolId = (schoolIdByName.get(st.schoolName) || st.schoolName).slice(0, 64);
      const studentId = buildStudentRowId(schoolId, st.seatNumber, st.academicYear);
      activeStudentIds.push(studentId);
      const parentId = parentBySeat.get(`${st.schoolName}::${st.seatNumber}`) || null;
      const guardianPhone = st.guardian?.phone || st.studentPhone || null;

      await conn.execute(
        `INSERT INTO students (id, school_id, full_name, seat_number, grade_level, class_section, academic_year, guardian_phone, parent_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           school_id = VALUES(school_id),
           full_name = VALUES(full_name),
           seat_number = VALUES(seat_number),
           grade_level = VALUES(grade_level),
           class_section = VALUES(class_section),
           academic_year = VALUES(academic_year),
           guardian_phone = VALUES(guardian_phone),
           parent_id = VALUES(parent_id)`,
        [
          studentId,
          schoolId,
          st.name,
          st.seatNumber,
          st.grade,
          st.classSection || '',
          st.academicYear || '',
          guardianPhone,
          parentId,
        ]
      );

      const gradeRowId = buildGradeRowId(studentId, 'full');
      activeGradeIds.push(gradeRowId);
      const totals = computeRawTotals(st, snapshot.platformSettings);
      const isLocked = snapshot.academicPeriodLocks.some(
        (l) =>
          l.schoolName === st.schoolName &&
          l.academicYear === st.academicYear &&
          l.grade === st.grade &&
          l.isLocked
      );

      await conn.execute(
        `INSERT INTO academic_grades (id, school_id, student_id, seat_number, academic_year, semester, grade_level, subjects_json, total_score, percentage, rating, is_locked)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           school_id = VALUES(school_id),
           student_id = VALUES(student_id),
           seat_number = VALUES(seat_number),
           academic_year = VALUES(academic_year),
           semester = VALUES(semester),
           grade_level = VALUES(grade_level),
           subjects_json = VALUES(subjects_json),
           total_score = VALUES(total_score),
           percentage = VALUES(percentage),
           rating = VALUES(rating),
           is_locked = VALUES(is_locked)`,
        [
          gradeRowId,
          schoolId,
          studentId,
          st.seatNumber,
          st.academicYear || '',
          'العام الكامل',
          st.grade,
          JSON.stringify({ student: st, subjects: st.subjects }),
          totals.totalScore,
          totals.percentage,
          totals.appreciation,
          isLocked ? 1 : 0,
        ]
      );
    }

    if (activeStudentIds.length > 0) {
      const ph = activeStudentIds.map(() => '?').join(',');
      await conn.execute(`DELETE FROM students WHERE id NOT IN (${ph})`, activeStudentIds);
    }
    if (activeGradeIds.length > 0) {
      const ph = activeGradeIds.map(() => '?').join(',');
      await conn.execute(`DELETE FROM academic_grades WHERE id NOT IN (${ph})`, activeGradeIds);
    }

    // 7. financial_records (grouped by school + seat + academicYear)
    const feeGroups = new Map<
      string,
      { schoolId: string; studentId: string; academicYear: string; payments: StudentFeePayment[] }
    >();
    for (const pay of snapshot.studentFeePayments) {
      const schoolId = (schoolIdByName.get(pay.schoolName) || pay.schoolName).slice(0, 64);
      const studentId = buildStudentRowId(schoolId, pay.seatNumber, pay.academicYear);
      const groupId = studentId;
      const existing = feeGroups.get(groupId) || {
        schoolId,
        studentId,
        academicYear: pay.academicYear,
        payments: [],
      };
      existing.payments.push(pay);
      feeGroups.set(groupId, existing);
    }

    const activeFinanceIds: string[] = [];
    for (const [id, grp] of feeGroups.entries()) {
      activeFinanceIds.push(id);
      const totalPaid = grp.payments
        .filter((p) => p.status === 'confirmed')
        .reduce((acc, p) => acc + (Number(p.amountSar) || 0), 0);
      const totalAmount = grp.payments.reduce((acc, p) => acc + (Number(p.amountSar) || 0), 0);
      const hasPending = grp.payments.some((p) => p.status === 'pending_review');
      const status = hasPending ? 'pending_review' : totalPaid > 0 ? 'confirmed' : 'unpaid';

      await conn.execute(
        `INSERT INTO financial_records (id, school_id, student_id, academic_year, total_fee, paid_amount, installments_json, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           school_id = VALUES(school_id),
           student_id = VALUES(student_id),
           academic_year = VALUES(academic_year),
           total_fee = VALUES(total_fee),
           paid_amount = VALUES(paid_amount),
           installments_json = VALUES(installments_json),
           status = VALUES(status)`,
        [
          id,
          grp.schoolId,
          grp.studentId,
          grp.academicYear,
          totalAmount,
          totalPaid,
          JSON.stringify(grp.payments),
          status,
        ]
      );
    }
    if (activeFinanceIds.length > 0) {
      const ph = activeFinanceIds.map(() => '?').join(',');
      await conn.execute(`DELETE FROM financial_records WHERE id NOT IN (${ph})`, activeFinanceIds);
    }

    // 8. password_resets
    const now = Date.now();
    await conn.execute(`DELETE FROM password_resets WHERE expires_at <= ?`, [now]);
    for (const rec of snapshot.passwordResetTokens) {
      if (rec.expiresAt <= now) continue;
      await conn.execute(
        `INSERT INTO password_resets (token, user_id, email, expires_at)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), email = VALUES(email), expires_at = VALUES(expires_at)`,
        [rec.token, rec.userId, rec.email, rec.expiresAt]
      );
    }

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function loadSnapshotFromMysql(
  pool: Pool
): Promise<Partial<MysqlSnapshotPayload> & { hasData: boolean }> {
  const [settingsRows] = await pool.query<RowDataPacket[]>(
    `SELECT id, config_json FROM platform_settings`
  );
  if (!settingsRows || settingsRows.length === 0) {
    return { hasData: false };
  }

  let platformSettings: PlatformSettings | undefined;
  let extraMeta: Record<string, unknown> = {};
  let sessionSecret: string | undefined;
  let snapshotVersion: number | undefined;
  let authInitialized: boolean | undefined;

  for (const row of settingsRows) {
    const parsed = JSON.parse(String(row.config_json || '{}')) as Record<string, unknown>;
    if (row.id === 'global') {
      platformSettings = parsed as unknown as PlatformSettings;
    } else if (row.id === 'runtime_meta') {
      if (typeof parsed.sessionSecret === 'string') sessionSecret = parsed.sessionSecret;
      if (typeof parsed.snapshotVersion === 'number') snapshotVersion = parsed.snapshotVersion;
      if (typeof parsed.authInitialized === 'boolean') authInitialized = parsed.authInitialized;
      extraMeta = parsed;
    }
  }

  // subscription_plans
  const [planRows] = await pool.query<RowDataPacket[]>(`SELECT * FROM subscription_plans`);
  const subscriptionPlans: SubscriptionPlanConfig[] = planRows.map((r) => {
    const extra = JSON.parse(String(r.features_json || '{}')) as Record<string, unknown>;
    const days = Number(r.duration_days) || 30;
    return {
      id: String(r.id),
      name: String(r.name || ''),
      priceSar: Number(r.price) || 0,
      durationLabel:
        (extra.durationLabel as SubscriptionPlanConfig['durationLabel']) ||
        (days >= 300 ? 'سنوي' : days >= 90 ? 'فصلي' : 'شهري'),
      maxStudents: Number(r.max_students) || 0,
      unlimitedStudents: Boolean(extra.unlimitedStudents),
      targetAudience: typeof extra.targetAudience === 'string' ? extra.targetAudience : undefined,
      badgeText: typeof extra.badgeText === 'string' ? extra.badgeText : undefined,
      highlighted: Boolean(extra.highlighted),
      features: Array.isArray(extra.features) ? (extra.features as string[]) : [],
      active: Boolean(r.is_active),
    };
  });

  // schools
  const [schoolRows] = await pool.query<RowDataPacket[]>(`SELECT * FROM schools`);
  const schools: School[] = [];
  const schoolHomepages: Record<string, SchoolHomepageConfig> = {};
  for (const r of schoolRows) {
    const cfg = JSON.parse(String(r.site_config_json || '{}')) as {
      school?: School;
      homepage?: SchoolHomepageConfig | null;
    };
    if (cfg.school) {
      schools.push(cfg.school);
      if (cfg.homepage) {
        schoolHomepages[cfg.school.name] = cfg.homepage;
      }
    }
  }

  // users
  const [userRows] = await pool.query<RowDataPacket[]>(`SELECT * FROM users`);
  const users: MysqlUserRowShape[] = userRows.map((r) => {
    const meta = JSON.parse(String(r.permissions_json || '{}')) as Record<string, unknown>;
    return {
      id: String(r.id),
      role: String(r.role || 'student'),
      identifier: String(meta.identifier || r.email || r.id),
      email: typeof r.email === 'string' ? r.email : undefined,
      name: String(r.full_name || ''),
      title: String(meta.title || ''),
      schoolName: String(meta.schoolName || r.school_id || ''),
      academicId: typeof meta.academicId === 'string' ? meta.academicId : undefined,
      seatNumber: typeof meta.seatNumber === 'string' ? meta.seatNumber : undefined,
      phone: typeof r.phone === 'string' ? r.phone : undefined,
      status: String(meta.status || 'active'),
      permissions: Array.isArray(meta.permissions) ? (meta.permissions as string[]) : [],
      linkedSeatNumbers: Array.isArray(meta.linkedSeatNumbers)
        ? (meta.linkedSeatNumbers as string[])
        : undefined,
      teacherScope: meta.teacherScope,
      mustChangePassword: Boolean(meta.mustChangePassword),
      passwordResetReason:
        typeof meta.passwordResetReason === 'string' ? meta.passwordResetReason : undefined,
      biometricEnabled: Boolean(meta.biometricEnabled),
      biometricCredential: meta.biometricCredential,
      canManageGrades:
        typeof meta.canManageGrades === 'boolean' ? meta.canManageGrades : undefined,
      tokenVersion: Number(meta.tokenVersion) || 1,
      passwordHash: r.password_hash ? String(r.password_hash) : null,
      createdAt: String(meta.createdAt || new Date().toISOString().slice(0, 10)),
    };
  });

  // academic_grades -> full StudentRecord objects
  const [gradeRows] = await pool.query<RowDataPacket[]>(`SELECT * FROM academic_grades`);
  const students: StudentRecord[] = [];
  for (const r of gradeRows) {
    const payload = JSON.parse(String(r.subjects_json || '{}')) as {
      student?: StudentRecord;
      subjects?: StudentRecord['subjects'];
    };
    if (payload.student) {
      students.push({
        ...payload.student,
        subjects: Array.isArray(payload.subjects) ? payload.subjects : payload.student.subjects,
      });
    }
  }

  // financial_records
  const [finRows] = await pool.query<RowDataPacket[]>(`SELECT * FROM financial_records`);
  const studentFeePayments: StudentFeePayment[] = [];
  for (const r of finRows) {
    const list = JSON.parse(String(r.installments_json || '[]'));
    if (Array.isArray(list)) {
      studentFeePayments.push(...(list as StudentFeePayment[]));
    }
  }

  // password_resets
  const now = Date.now();
  const [resetRows] = await pool.execute<RowDataPacket[]>(
    `SELECT token, user_id, email, expires_at FROM password_resets WHERE expires_at > ?`,
    [now]
  );
  const passwordResetTokens: MysqlPasswordResetRow[] = resetRows.map((r) => ({
    token: String(r.token),
    userId: String(r.user_id || ''),
    email: String(r.email || ''),
    expiresAt: Number(r.expires_at) || 0,
  }));

  return {
    hasData: true,
    sessionSecret,
    snapshotVersion,
    authInitialized,
    platformSettings,
    subscriptionPlans: subscriptionPlans.length > 0 ? subscriptionPlans : undefined,
    schools: schools.length > 0 ? schools : undefined,
    schoolHomepages,
    users: users.length > 0 ? users : undefined,
    students: students.length > 0 ? students : undefined,
    studentFeePayments,
    passwordResetTokens,
    extraMeta,
  };
}

// Parameterized direct query helpers for canonical REST endpoints
export async function querySchoolsFromMysql(pool: Pool): Promise<RowDataPacket[]> {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT id, name, slug, principal_id, plan_id, status, show_public_results, created_at FROM schools ORDER BY created_at DESC`
  );
  return rows;
}

export async function queryStudentsFromMysql(
  pool: Pool,
  schoolId: string
): Promise<RowDataPacket[]> {
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT id, school_id, full_name, seat_number, grade_level, class_section, academic_year, guardian_phone, parent_id
     FROM students WHERE school_id = ? ORDER BY grade_level, seat_number`,
    [schoolId]
  );
  return rows;
}

export async function queryGradesFromMysql(
  pool: Pool,
  schoolId: string,
  filters?: { academicYear?: string; gradeLevel?: string; seatNumber?: string }
): Promise<RowDataPacket[]> {
  const clauses: string[] = ['school_id = ?'];
  const params: Array<string> = [schoolId];
  if (filters?.academicYear) {
    clauses.push('academic_year = ?');
    params.push(filters.academicYear);
  }
  if (filters?.gradeLevel) {
    clauses.push('grade_level = ?');
    params.push(filters.gradeLevel);
  }
  if (filters?.seatNumber) {
    clauses.push('seat_number = ?');
    params.push(filters.seatNumber);
  }
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT id, school_id, student_id, seat_number, academic_year, semester, grade_level, total_score, percentage, rating, is_locked, updated_at
     FROM academic_grades WHERE ${clauses.join(' AND ')} ORDER BY academic_year DESC, seat_number ASC`,
    params
  );
  return rows;
}

export async function queryFinanceFromMysql(
  pool: Pool,
  schoolId: string
): Promise<RowDataPacket[]> {
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT id, school_id, student_id, academic_year, total_fee, paid_amount, installments_json, status
     FROM financial_records WHERE school_id = ? ORDER BY academic_year DESC`,
    [schoolId]
  );
  return rows;
}
