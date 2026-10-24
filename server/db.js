import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import { roleDefinitions } from '../shared/roles.js';

export const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'campus_portal',
  waitForConnections: true,
  connectionLimit: 10,
  namedPlaceholders: true,
  decimalNumbers: true
});

const schema = [
  `CREATE TABLE IF NOT EXISTS users (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    email VARCHAR(190) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(40) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS students (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id INT UNSIGNED NOT NULL UNIQUE,
    student_number VARCHAR(32) NOT NULL UNIQUE,
    program VARCHAR(120) NOT NULL,
    year_level VARCHAR(20) NOT NULL DEFAULT '1',
    status ENUM('active','suspended','withdrawn','transferred','graduated','probation') NOT NULL DEFAULT 'active',
    department_id INT UNSIGNED NULL,
    advisor_user_id INT UNSIGNED NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL,
    FOREIGN KEY (advisor_user_id) REFERENCES users(id) ON DELETE SET NULL
  )`,
  `CREATE TABLE IF NOT EXISTS courses (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    course_code VARCHAR(24) NOT NULL UNIQUE,
    title VARCHAR(160) NOT NULL,
    credits TINYINT UNSIGNED NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sections (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    course_id INT UNSIGNED NOT NULL,
    section_code VARCHAR(24) NOT NULL,
    semester VARCHAR(40) NOT NULL,
    instructor_id INT UNSIGNED NULL,
    day_of_week ENUM('Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday') NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    room VARCHAR(50) NOT NULL,
    capacity SMALLINT UNSIGNED NOT NULL DEFAULT 40,
    UNIQUE KEY section_semester (course_id, section_code, semester),
    FOREIGN KEY (course_id) REFERENCES courses(id),
    FOREIGN KEY (instructor_id) REFERENCES users(id) ON DELETE SET NULL
  )`,
  `CREATE TABLE IF NOT EXISTS enrollments (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    student_id INT UNSIGNED NOT NULL,
    section_id INT UNSIGNED NOT NULL,
    status ENUM('enrolled','dropped','completed') NOT NULL DEFAULT 'enrolled',
    grade_score DECIMAL(5,2) NULL,
    registered_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY student_section (student_id, section_id),
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    FOREIGN KEY (section_id) REFERENCES sections(id)
  )`,
  `CREATE TABLE IF NOT EXISTS attendance (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    enrollment_id INT UNSIGNED NOT NULL,
    class_date DATE NOT NULL,
    status ENUM('present','absent','late','excused') NOT NULL,
    source ENUM('manual','scan','auto') NOT NULL DEFAULT 'manual',
    scanned_at DATETIME NULL,
    UNIQUE KEY enrollment_date (enrollment_id, class_date),
    FOREIGN KEY (enrollment_id) REFERENCES enrollments(id) ON DELETE CASCADE
  )`,
  // One attendance session per class meeting. The instructor activates it, students
  // scan their digital ID at the class-entry scanner, and the roster fills itself in
  // (present / late) with everyone else marked absent once it closes.
  `CREATE TABLE IF NOT EXISTS attendance_sessions (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    section_id INT UNSIGNED NOT NULL,
    session_date DATE NOT NULL,
    started_at DATETIME NOT NULL,
    started_by INT UNSIGNED NOT NULL,
    late_after_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 10,
    auto_close_at DATETIME NOT NULL,
    closed_at DATETIME NULL,
    status ENUM('open','closed') NOT NULL DEFAULT 'open',
    UNIQUE KEY section_date (section_id, session_date),
    FOREIGN KEY (section_id) REFERENCES sections(id) ON DELETE CASCADE,
    FOREIGN KEY (started_by) REFERENCES users(id) ON DELETE CASCADE
  )`,
  // Every scan at the wall is recorded with the correct entry time, even if
  // attendance hasn't been activated yet for that class.
  `CREATE TABLE IF NOT EXISTS attendance_scan_logs (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    section_id INT UNSIGNED NOT NULL,
    student_id INT UNSIGNED NOT NULL,
    enrollment_id INT UNSIGNED NULL,
    session_id INT UNSIGNED NULL,
    scanned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    scanned_date DATE NOT NULL DEFAULT (CURRENT_DATE),
    scanned_by INT UNSIGNED NULL,
    source ENUM('scan','manual') NOT NULL DEFAULT 'scan',
    ip VARCHAR(64) NULL,
    UNIQUE KEY one_entry_per_student_section_day (section_id, student_id, scanned_date),
    FOREIGN KEY (section_id) REFERENCES sections(id) ON DELETE CASCADE,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    FOREIGN KEY (enrollment_id) REFERENCES enrollments(id) ON DELETE SET NULL,
    FOREIGN KEY (session_id) REFERENCES attendance_sessions(id) ON DELETE SET NULL,
    FOREIGN KEY (scanned_by) REFERENCES users(id) ON DELETE SET NULL
  )`,
  `CREATE TABLE IF NOT EXISTS invoices (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    student_id INT UNSIGNED NOT NULL,
    description VARCHAR(160) NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    balance DECIMAL(10,2) NOT NULL,
    due_date DATE NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS payments (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    invoice_id INT UNSIGNED NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    reference_code VARCHAR(40) NOT NULL UNIQUE,
    paid_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (invoice_id) REFERENCES invoices(id)
  )`,
  `CREATE TABLE IF NOT EXISTS clearances (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    student_id INT UNSIGNED NOT NULL,
    office ENUM('library','finance','dormitory','laboratory','department') NOT NULL,
    status ENUM('pending','cleared','hold') NOT NULL DEFAULT 'pending',
    note VARCHAR(255) NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY student_office (student_id, office),
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS audit_logs (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    actor_id INT UNSIGNED NULL,
    action VARCHAR(80) NOT NULL,
    entity VARCHAR(80) NOT NULL,
    entity_id VARCHAR(80) NOT NULL,
    details JSON NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL
  )`,
  `CREATE TABLE IF NOT EXISTS campus_workflows (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    module_key VARCHAR(64) NOT NULL,
    category VARCHAR(64) NOT NULL,
    title VARCHAR(160) NOT NULL,
    details VARCHAR(1200) NULL,
    status ENUM('open','in_review','approved','rejected','completed','on_hold') NOT NULL DEFAULT 'open',
    priority ENUM('low','normal','high','urgent') NOT NULL DEFAULT 'normal',
    created_by INT UNSIGNED NULL,
    updated_by INT UNSIGNED NULL,
    student_id INT UNSIGNED NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX module_created (module_key, created_at),
    INDEX module_student (module_key, student_id),
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE SET NULL
  )`,
  `CREATE TABLE IF NOT EXISTS guardian_links (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    guardian_user_id INT UNSIGNED NOT NULL,
    student_id INT UNSIGNED NOT NULL,
    relationship VARCHAR(40) NOT NULL DEFAULT 'Guardian',
    UNIQUE KEY guardian_student (guardian_user_id, student_id),
    FOREIGN KEY (guardian_user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS degree_requirements (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    program VARCHAR(120) NOT NULL,
    course_id INT UNSIGNED NOT NULL,
    requirement_group VARCHAR(80) NOT NULL DEFAULT 'Core',
    UNIQUE KEY program_course (program, course_id),
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS registration_holds (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    student_id INT UNSIGNED NOT NULL,
    hold_type ENUM('financial','library','disciplinary','academic','housing') NOT NULL,
    reason VARCHAR(255) NOT NULL,
    active TINYINT(1) NOT NULL DEFAULT 1,
    placed_by INT UNSIGNED NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    cleared_at TIMESTAMP NULL,
    INDEX student_active (student_id, active),
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    FOREIGN KEY (placed_by) REFERENCES users(id) ON DELETE SET NULL
  )`,
  `CREATE TABLE IF NOT EXISTS course_evaluations (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    enrollment_id INT UNSIGNED NOT NULL UNIQUE,
    rating TINYINT UNSIGNED NOT NULL,
    comment VARCHAR(500) NULL,
    submitted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (enrollment_id) REFERENCES enrollments(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS id_scan_logs (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    student_id INT UNSIGNED NOT NULL,
    location ENUM('campus-entry','library','cafeteria','exam','other') NOT NULL DEFAULT 'campus-entry',
    scanned_by INT UNSIGNED NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    FOREIGN KEY (scanned_by) REFERENCES users(id) ON DELETE SET NULL
  )`,
  `CREATE TABLE IF NOT EXISTS campus_id_cards (
    user_id INT UNSIGNED NOT NULL PRIMARY KEY,
    card_id VARCHAR(40) NOT NULL,
    status ENUM('active','lost','reissued') NOT NULL DEFAULT 'active',
    printed_at TIMESTAMP NULL,
    lost_reported_at TIMESTAMP NULL,
    reissued_at TIMESTAMP NULL,
    approved_by INT UNSIGNED NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL
  )`,
  `CREATE TABLE IF NOT EXISTS admission_applications (
    user_id INT UNSIGNED NOT NULL PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(190) NOT NULL,
    password_hash VARCHAR(255) NULL,
    phone VARCHAR(40) NULL,
    date_of_birth DATE NULL,
    gender VARCHAR(20) NULL,
    program VARCHAR(120) NOT NULL,
    year_level VARCHAR(20) NOT NULL DEFAULT '1',
    previous_school VARCHAR(160) NULL,
    grade12_score DECIMAL(5,2) NULL,
    document_name VARCHAR(160) NULL,
    document_type VARCHAR(80) NULL,
    document_size INT UNSIGNED NULL,
    document_data LONGBLOB NULL,
    status ENUM('draft','submitted','approved','rejected') NOT NULL DEFAULT 'draft',
    student_number VARCHAR(32) NULL,
    review_note VARCHAR(255) NULL,
    reviewed_by INT UNSIGNED NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL
  )`,
  `CREATE TABLE IF NOT EXISTS prerequisites (
    course_id INT UNSIGNED NOT NULL,
    required_course_id INT UNSIGNED NOT NULL,
    PRIMARY KEY (course_id, required_course_id),
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    FOREIGN KEY (required_course_id) REFERENCES courses(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS id_counters (
    prefix VARCHAR(8) NOT NULL PRIMARY KEY,
    next_value INT UNSIGNED NOT NULL DEFAULT 1
  )`,
  `CREATE TABLE IF NOT EXISTS schools (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(160) NOT NULL,
    code VARCHAR(32) NOT NULL UNIQUE
  )`,
  `CREATE TABLE IF NOT EXISTS departments (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    school_id INT UNSIGNED NOT NULL,
    name VARCHAR(160) NOT NULL,
    code VARCHAR(32) NOT NULL UNIQUE,
    head_user_id INT UNSIGNED NULL,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (head_user_id) REFERENCES users(id) ON DELETE SET NULL
  )`,
  `CREATE TABLE IF NOT EXISTS user_profile_ext (
    user_id INT UNSIGNED NOT NULL PRIMARY KEY,
    department_id INT UNSIGNED NULL,
    employee_id VARCHAR(32) NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL
  )`,
  `CREATE TABLE IF NOT EXISTS academic_years (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(40) NOT NULL UNIQUE,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    is_current TINYINT(1) NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS academic_terms (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    academic_year_id INT UNSIGNED NOT NULL,
    name VARCHAR(40) NOT NULL,
    term_code VARCHAR(32) NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    registration_start DATE NULL,
    registration_end DATE NULL,
    add_drop_end DATE NULL,
    withdrawal_end DATE NULL,
    grade_submission_end DATE NULL,
    grades_released TINYINT(1) NOT NULL DEFAULT 0,
    is_current TINYINT(1) NOT NULL DEFAULT 0,
    UNIQUE KEY year_term (academic_year_id, term_code),
    FOREIGN KEY (academic_year_id) REFERENCES academic_years(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS student_status_history (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    student_id INT UNSIGNED NOT NULL,
    status ENUM('active','suspended','withdrawn','transferred','graduated','probation') NOT NULL,
    reason VARCHAR(255) NULL,
    changed_by INT UNSIGNED NULL,
    changed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    FOREIGN KEY (changed_by) REFERENCES users(id) ON DELETE SET NULL
  )`,
  `CREATE TABLE IF NOT EXISTS advisor_assignments (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    advisor_user_id INT UNSIGNED NOT NULL,
    student_id INT UNSIGNED NOT NULL,
    department_id INT UNSIGNED NULL,
    assigned_by INT UNSIGNED NULL,
    assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    active TINYINT(1) NOT NULL DEFAULT 1,
    UNIQUE KEY advisor_student_active (advisor_user_id, student_id, active),
    FOREIGN KEY (advisor_user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL,
    FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE SET NULL
  )`,
  `CREATE TABLE IF NOT EXISTS fee_structures (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    program VARCHAR(120) NULL,
    year_level VARCHAR(20) NULL,
    academic_year_id INT UNSIGNED NULL,
    term_code VARCHAR(32) NULL,
    description VARCHAR(160) NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    active TINYINT(1) NOT NULL DEFAULT 1,
    FOREIGN KEY (academic_year_id) REFERENCES academic_years(id) ON DELETE SET NULL
  )`,
  `CREATE TABLE IF NOT EXISTS invoice_items (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    invoice_id INT UNSIGNED NOT NULL,
    description VARCHAR(160) NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS discounts_scholarships (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    student_id INT UNSIGNED NOT NULL,
    type ENUM('discount','scholarship') NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    reason VARCHAR(255) NULL,
    applied_by INT UNSIGNED NULL,
    applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    active TINYINT(1) NOT NULL DEFAULT 1,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    FOREIGN KEY (applied_by) REFERENCES users(id) ON DELETE SET NULL
  )`,
  `CREATE TABLE IF NOT EXISTS refunds (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    invoice_id INT UNSIGNED NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    reason VARCHAR(255) NULL,
    processed_by INT UNSIGNED NULL,
    processed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
    FOREIGN KEY (processed_by) REFERENCES users(id) ON DELETE SET NULL
  )`,
  `CREATE TABLE IF NOT EXISTS notifications (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id INT UNSIGNED NULL,
    student_id INT UNSIGNED NULL,
    type VARCHAR(64) NOT NULL,
    title VARCHAR(160) NOT NULL,
    message VARCHAR(1000) NOT NULL,
    module_key VARCHAR(50) NULL,
    entity_type VARCHAR(30) NULL,
    entity_id BIGINT NULL,
    link VARCHAR(255) NULL,
    read_at TIMESTAMP NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_notifications_user (user_id, created_at),
    INDEX idx_notifications_student (student_id, created_at),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS dorm_blocks (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    block_name VARCHAR(40) NOT NULL UNIQUE,
    gender ENUM('male','female','mixed') NOT NULL DEFAULT 'mixed'
  )`,
  `CREATE TABLE IF NOT EXISTS dorm_rooms (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    block_id INT UNSIGNED NOT NULL,
    room_no VARCHAR(20) NOT NULL,
    capacity TINYINT UNSIGNED NOT NULL DEFAULT 4,
    UNIQUE KEY block_room (block_id, room_no),
    FOREIGN KEY (block_id) REFERENCES dorm_blocks(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS dorm_beds (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    room_id INT UNSIGNED NOT NULL,
    bed_no VARCHAR(10) NOT NULL,
    status ENUM('free','occupied','maintenance') NOT NULL DEFAULT 'free',
    student_id INT UNSIGNED NULL,
    UNIQUE KEY room_bed (room_id, bed_no),
    INDEX status_idx (status),
    FOREIGN KEY (room_id) REFERENCES dorm_rooms(id) ON DELETE CASCADE,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE SET NULL
  )`,
  `CREATE TABLE IF NOT EXISTS dorm_allocations (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    student_id INT UNSIGNED NOT NULL UNIQUE,
    block_id INT UNSIGNED NOT NULL,
    room_id INT UNSIGNED NOT NULL,
    bed_id INT UNSIGNED NOT NULL UNIQUE,
    allocated_by INT UNSIGNED NULL,
    allocated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    released_at TIMESTAMP NULL,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    FOREIGN KEY (block_id) REFERENCES dorm_blocks(id) ON DELETE RESTRICT,
    FOREIGN KEY (room_id) REFERENCES dorm_rooms(id) ON DELETE RESTRICT,
    FOREIGN KEY (bed_id) REFERENCES dorm_beds(id) ON DELETE RESTRICT,
    FOREIGN KEY (allocated_by) REFERENCES users(id) ON DELETE SET NULL
  )`,
  `CREATE TABLE IF NOT EXISTS grade_change_audit (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    enrollment_id INT UNSIGNED NOT NULL,
    changed_by INT UNSIGNED NULL,
    old_score DECIMAL(5,2) NULL,
    new_score DECIMAL(5,2) NULL,
    old_status VARCHAR(20) NULL,
    new_status VARCHAR(20) NULL,
    reason VARCHAR(255) NULL,
    changed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (enrollment_id) REFERENCES enrollments(id) ON DELETE CASCADE,
    FOREIGN KEY (changed_by) REFERENCES users(id) ON DELETE SET NULL
  )`,
  `CREATE TABLE IF NOT EXISTS guardian_consents (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    student_id INT UNSIGNED NOT NULL,
    guardian_user_id INT UNSIGNED NULL,
    consent_type ENUM('medical','event','trip','general') NOT NULL,
    status ENUM('pending','granted','denied') NOT NULL DEFAULT 'pending',
    note VARCHAR(500) NULL,
    granted_at TIMESTAMP NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    FOREIGN KEY (guardian_user_id) REFERENCES users(id) ON DELETE SET NULL
  )`
];

// Atomically reserve the next number in a card-ID sequence (STU / STF).
// The counter stores the LAST number handed out, and this function returns the
// value after incrementing it — i.e. it hands out 1, 2, 3, … with no gaps, and
// leaves the counter equal to the number it just returned.
export async function nextCardSequence(prefix) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute(
      `INSERT INTO id_counters (prefix, next_value) VALUES (?, 1)
       ON DUPLICATE KEY UPDATE next_value = next_value + 1`,
      [prefix]
    );
    const [[row]] = await conn.execute(
      'SELECT next_value FROM id_counters WHERE prefix = ?', [prefix]
    );
    await conn.commit();
    return row.next_value;
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

// Point a card-ID sequence at a specific next value (used by migrations/seeding).
export async function setCardSequence(prefix, value) {
  await pool.execute(
    `INSERT INTO id_counters (prefix, next_value) VALUES (?, ?)
     ON DUPLICATE KEY UPDATE next_value = VALUES(next_value)`,
    [prefix, value]
  );
}

// Format a digital-ID number, e.g. MTU-STU-0001 / MTU-STF-0007.
export function formatCardId(prefix, value) {
  return `MTU-${prefix}-${String(value).padStart(4, '0')}`;
}

// Create a user's campus ID card exactly once, even if two requests arrive at the
// same time (React StrictMode double-mounts effects in development, and a user can
// have two tabs open). A MySQL named lock serialises callers per user, so only one
// of them reserves a number from the counter. Without this, the losing request
// still consumed a number and the auto-increment sequence skipped a value.
export async function ensureCampusCard(userId, prefix) {
  const conn = await pool.getConnection();
  const lock = `campus_card_${userId}`;
  const select = `SELECT user_id, card_id, status, printed_at, lost_reported_at, reissued_at, approved_by
                    FROM campus_id_cards WHERE user_id = ?`;
  try {
    await conn.execute('SELECT GET_LOCK(?, 10) AS acquired', [lock]);
    const [[existing]] = await conn.execute(select, [userId]);
    if (existing) return existing;
    const cardId = formatCardId(prefix, await nextCardSequence(prefix));
    await conn.execute(
      "INSERT INTO campus_id_cards (user_id, card_id, status) VALUES (?, ?, 'active')",
      [userId, cardId]
    );
    const [[created]] = await conn.execute(select, [userId]);
    return created;
  } finally {
    try { await conn.execute('SELECT RELEASE_LOCK(?)', [lock]); } catch { /* lock is freed with the connection */ }
    conn.release();
  }
}

async function audit(actorId, action, entity, entityId, details = {}) {
  await pool.execute(
    'INSERT INTO audit_logs (actor_id, action, entity, entity_id, details) VALUES (?, ?, ?, ?, ?)',
    [actorId, action, entity, String(entityId), JSON.stringify(details)]
  );
}

export async function initializeDatabase() {
  for (const statement of schema) await pool.query(statement);
  const password = await bcrypt.hash(process.env.DEMO_PASSWORD || 'Campus123!', 12);
  await pool.query('ALTER TABLE users MODIFY role VARCHAR(40) NOT NULL');
  // Year level can hold a number (1-4) or the label "Remedial".
  await pool.query("ALTER TABLE students MODIFY year_level VARCHAR(20) NOT NULL DEFAULT '1'");
  await pool.query("ALTER TABLE admission_applications MODIFY year_level VARCHAR(20) NOT NULL DEFAULT '1'");
  const [[onboardingCol]] = await pool.execute(
    `SELECT COUNT(*) AS count FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'onboarding_status'`
  );
  if (!onboardingCol.count) {
    await pool.execute(
      "ALTER TABLE users ADD COLUMN onboarding_status ENUM('complete','incomplete') NOT NULL DEFAULT 'complete'"
    );
  }
  const ensureColumn = async (table, column, definition) => {
    const [[row]] = await pool.execute(
      `SELECT COUNT(*) AS count FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
      [table, column]
    );
    if (!row.count) await pool.query(`ALTER TABLE ${table} ADD COLUMN ${definition}`);
  };
  await ensureColumn('admission_applications', 'password_hash', 'password_hash VARCHAR(255) NULL');
  // Attendance captured automatically: manual entry, ID scan, or the absent sweep.
  await ensureColumn('attendance', 'source', "source ENUM('manual','scan','auto') NOT NULL DEFAULT 'manual'");
  await ensureColumn('attendance', 'scanned_at', 'scanned_at DATETIME NULL');
  // Profile pictures are captured on the admission form and stored on the account.
  await ensureColumn('users', 'photo_data', 'photo_data LONGBLOB NULL');
  await ensureColumn('users', 'photo_type', 'photo_type VARCHAR(80) NULL');
  await ensureColumn('admission_applications', 'photo_data', 'photo_data LONGBLOB NULL');
  await ensureColumn('admission_applications', 'photo_type', 'photo_type VARCHAR(80) NULL');
  await ensureColumn('students', 'status', "status ENUM('active','suspended','withdrawn','transferred','graduated','probation') NOT NULL DEFAULT 'active'");
  await ensureColumn('students', 'department_id', 'department_id INT UNSIGNED NULL');
  await ensureColumn('students', 'advisor_user_id', 'advisor_user_id INT UNSIGNED NULL');
  await ensureColumn('students', 'dorm_block_id', 'dorm_block_id INT UNSIGNED NULL');
  await ensureColumn('students', 'dorm_room_id', 'dorm_room_id INT UNSIGNED NULL');
  await ensureColumn('students', 'dorm_bed_id', 'dorm_bed_id INT UNSIGNED NULL');
  await ensureColumn('users', 'disabled_at', 'disabled_at TIMESTAMP NULL');
  await ensureColumn('users', 'lockout_until', 'lockout_until DATETIME NULL');
  await ensureColumn('users', 'failed_login_count', 'failed_login_count INT UNSIGNED NOT NULL DEFAULT 0');
  const dropColumnIfExists = async (table, column) => {
    const [[row]] = await pool.execute(
      `SELECT COUNT(*) AS count FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
      [table, column]
    );
    if (row.count) await pool.query(`ALTER TABLE ${table} DROP COLUMN ${column}`);
  };
  await dropColumnIfExists('users', 'username');
  await dropColumnIfExists('admission_applications', 'username');
  for (const [role, definition] of Object.entries(roleDefinitions)) {
    const [[existingRole]] = await pool.execute(
      'SELECT id FROM users WHERE role = ? LIMIT 1', [role]
    );
    if (existingRole) continue;
    await pool.execute(
      'INSERT IGNORE INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
      [definition.label, definition.email, password, role]
    );
  }
  const [[studentUser]] = await pool.execute(
    "SELECT id FROM users WHERE role = 'student' ORDER BY id ASC LIMIT 1"
  );
  const [[instructor]] = await pool.execute(
    "SELECT id FROM users WHERE role = 'instructor' ORDER BY id ASC LIMIT 1"
  );
  const [[existingStudent]] = await pool.execute(
    'SELECT id FROM students WHERE user_id = ?', [studentUser.id]
  );
  let studentId = existingStudent?.id;
  if (!studentId) {
    const [result] = await pool.execute(
      'INSERT INTO students (user_id, student_number, program, year_level) VALUES (?, ?, ?, ?)',
      [studentUser.id, 'MTU-STU-0001', 'BSc Information Systems', 2]
    );
    studentId = result.insertId;
  }
  await pool.execute(
    `INSERT IGNORE INTO guardian_links (guardian_user_id, student_id, relationship)
     SELECT u.id, ?, 'Parent / Guardian' FROM users u WHERE u.email = ?`,
    [studentId, roleDefinitions.parent_guardian.email]
  );
  // Demo accounts model applicants too: keep their role's services locked until
  // Admissions approves an application. The Admissions Officer remains usable to
  // review those applications.
  for (const [role, definition] of Object.entries(roleDefinitions)) {
    if (role === 'admissions_officer') {
      await pool.execute(
        "UPDATE users SET onboarding_status = 'complete' WHERE email = ? AND role = ?",
        [definition.email, role]
      );
      continue;
    }
    await pool.execute(
      `UPDATE users u
          SET u.onboarding_status = CASE WHEN EXISTS (
            SELECT 1 FROM admission_applications a
             WHERE a.user_id = u.id AND a.status = 'approved'
          ) THEN 'complete' ELSE 'incomplete' END
        WHERE u.email = ? AND u.role = ?`,
      [definition.email, role]
    );
  }
  for (const [role] of Object.entries(roleDefinitions)) {
    const [[cardUser]] = await pool.execute(
      'SELECT id FROM users WHERE role = ? ORDER BY id ASC LIMIT 1', [role]
    );
    if (!cardUser) continue;
    const [[existingCard]] = await pool.execute(
      'SELECT card_id FROM campus_id_cards WHERE user_id = ?', [cardUser.id]
    );
    if (existingCard) continue;
    const prefix = role === 'student' ? 'STU' : 'STF';
    const cardId = formatCardId(prefix, await nextCardSequence(prefix));
    await pool.execute(
      'INSERT INTO campus_id_cards (user_id, card_id, status) VALUES (?, ?, \'active\')',
      [cardUser.id, cardId]
    );
  }
  // Self-heal the card-ID sequences: never let a counter fall behind the highest
  // number already handed out, so auto-increment can never produce a duplicate.
  // The counter holds the LAST number handed out, and nextCardSequence increments
  // before returning, so the floor is the highest existing card number itself
  // (setting it to max + 1 would skip a number on the next issue).
  for (const prefix of ['STU', 'STF']) {
    const [[maxRow]] = await pool.execute(
      `SELECT COALESCE(MAX(CAST(SUBSTRING_INDEX(card_id, '-', -1) AS UNSIGNED)), 0) AS max_num
         FROM campus_id_cards WHERE card_id LIKE ?`,
      [`MTU-${prefix}-%`]
    );
    const floor = Number(maxRow.max_num);
    const [[counter]] = await pool.execute(
      'SELECT next_value FROM id_counters WHERE prefix = ?', [prefix]
    );
    if (!counter || Number(counter.next_value) < floor) await setCardSequence(prefix, floor);
  }

  const [usersWithoutCards] = await pool.execute(
    `SELECT id, role FROM users
      WHERE onboarding_status = 'complete' AND disabled_at IS NULL
        AND role <> 'parent_guardian'
        AND id NOT IN (SELECT user_id FROM campus_id_cards)`
  );
  for (const user of usersWithoutCards) {
    await ensureCampusCard(user.id, user.role === 'student' ? 'STU' : 'STF');
  }

  await pool.execute(
    `UPDATE students s
       JOIN campus_id_cards c ON c.user_id = s.user_id
        SET s.student_number = c.card_id
      WHERE c.card_id LIKE 'MTU-STU-%' AND s.student_number <> c.card_id`
  );
  await pool.execute(
    `UPDATE admission_applications a
       JOIN students s ON s.user_id = a.user_id
        SET a.student_number = s.student_number
      WHERE a.status = 'approved' AND a.student_number <> s.student_number`
  );
  await pool.execute(
    `INSERT INTO user_profile_ext (user_id, employee_id)
     SELECT c.user_id, c.card_id
       FROM campus_id_cards c
       JOIN users u ON u.id = c.user_id
      WHERE u.role NOT IN ('student', 'parent_guardian')
        AND c.card_id LIKE 'MTU-STF-%'
     ON DUPLICATE KEY UPDATE employee_id = VALUES(employee_id)`
  );

  try { await pool.execute("ALTER TABLE notifications ADD COLUMN module_key VARCHAR(50) NULL"); } catch {}
  try { await pool.execute("ALTER TABLE notifications ADD COLUMN entity_type VARCHAR(30) NULL"); } catch {}
  try { await pool.execute("ALTER TABLE notifications ADD COLUMN entity_id BIGINT NULL"); } catch {}
  try { await pool.execute("ALTER TABLE notifications ADD COLUMN link VARCHAR(255) NULL"); } catch {}
  try { await pool.execute("ALTER TABLE campus_workflows ADD COLUMN reviewed_by INT UNSIGNED NULL"); } catch {}
  try { await pool.execute("ALTER TABLE campus_workflows ADD COLUMN reviewed_at DATETIME NULL"); } catch {}
  try { await pool.execute("ALTER TABLE campus_workflows ADD COLUMN notes VARCHAR(1000) NULL"); } catch {}
  await pool.execute(
    `UPDATE campus_workflows
        SET notes = CASE
          WHEN reviewed_at IS NOT NULL
            THEN CONCAT('The office marked this request ', REPLACE(status, '_', ' '), '.')
          ELSE 'Request received. The office will post its decision or update here.'
        END,
        updated_at = COALESCE(reviewed_at, created_at)
      WHERE student_id IS NOT NULL AND (notes IS NULL OR TRIM(notes) = '')`
  );

  const [[dormBlockCount]] = await pool.execute('SELECT COUNT(*) AS count FROM dorm_blocks');
  const [[demoBlock]] = await pool.execute("SELECT id FROM dorm_blocks WHERE block_name = 'Demo Block A'");
  if (!Number(dormBlockCount.count) || demoBlock) {
    await pool.execute("INSERT IGNORE INTO dorm_blocks (block_name, gender) VALUES ('Demo Block A', 'mixed')");
    const [[block]] = await pool.execute("SELECT id FROM dorm_blocks WHERE block_name = 'Demo Block A'");
    for (const roomNo of ['101', '102']) {
      await pool.execute(
        'INSERT IGNORE INTO dorm_rooms (block_id, room_no, capacity) VALUES (?, ?, 4)',
        [block.id, roomNo]
      );
      const [[room]] = await pool.execute(
        'SELECT id FROM dorm_rooms WHERE block_id = ? AND room_no = ?',
        [block.id, roomNo]
      );
      for (const bedNo of ['1', '2', '3', '4']) {
        await pool.execute(
          "INSERT IGNORE INTO dorm_beds (room_id, bed_no, status) VALUES (?, ?, 'free')",
          [room.id, bedNo]
        );
      }
    }
  }

  const courses = [
    ['CS101', 'Introduction to Programming', 3],
    ['IS202', 'Database Systems', 4],
    ['MA115', 'Applied Mathematics', 3],
    ['EC110', 'Principles of Economics', 3]
  ];
  for (const course of courses) {
    await pool.execute('INSERT IGNORE INTO courses (course_code, title, credits) VALUES (?, ?, ?)', course);
  }
  const [[databaseCourse]] = await pool.execute("SELECT id FROM courses WHERE course_code = 'IS202'");
  const [[programmingCourse]] = await pool.execute("SELECT id FROM courses WHERE course_code = 'CS101'");
  const [[mathematicsCourse]] = await pool.execute("SELECT id FROM courses WHERE course_code = 'MA115'");
  const [[economicsCourse]] = await pool.execute("SELECT id FROM courses WHERE course_code = 'EC110'");
  const sections = [
    [programmingCourse.id, 'A', 'Fall 2026', instructor.id, 'Monday', '09:00', '10:30', 'Science 204', 35],
    [databaseCourse.id, 'A', 'Spring 2026', instructor.id, 'Wednesday', '11:00', '12:30', 'Lab 3', 30],
    [mathematicsCourse.id, 'A', 'Fall 2026', instructor.id, 'Tuesday', '10:00', '11:30', 'Hall 112', 40],
    [economicsCourse.id, 'A', 'Fall 2026', instructor.id, 'Friday', '13:00', '14:30', 'Hall 208', 40]
  ];
  for (const section of sections) {
    await pool.execute(
      `INSERT IGNORE INTO sections
        (course_id, section_code, semester, instructor_id, day_of_week, start_time, end_time, room, capacity)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      section
    );
  }
  // Two extra offerings used to demonstrate the prerequisite rule:
  //   · CS201 Data Structures        requires CS101 (the demo student has it enrolled,
  //     not passed → registering is blocked with a clear message).
  //   · IS301 Advanced Database Sys. requires IS202 (already passed with 87 → allowed).
  for (const course of [
    ['CS201', 'Data Structures', 3],
    ['IS301', 'Advanced Database Systems', 4]
  ]) {
    await pool.execute('INSERT IGNORE INTO courses (course_code, title, credits) VALUES (?, ?, ?)', course);
  }
  const [[dataStructures]] = await pool.execute("SELECT id FROM courses WHERE course_code = 'CS201'");
  const [[advancedDatabase]] = await pool.execute("SELECT id FROM courses WHERE course_code = 'IS301'");
  for (const section of [
    [dataStructures.id, 'A', 'Fall 2026', instructor.id, 'Monday', '11:00', '12:30', 'Science 205', 35],
    [advancedDatabase.id, 'A', 'Fall 2026', instructor.id, 'Thursday', '09:00', '10:30', 'Lab 3', 25]
  ]) {
    await pool.execute(
      `INSERT IGNORE INTO sections
        (course_id, section_code, semester, instructor_id, day_of_week, start_time, end_time, room, capacity)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      section
    );
  }
  for (const [courseId, requiredCourseId] of [
    [dataStructures.id, programmingCourse.id],
    [advancedDatabase.id, databaseCourse.id]
  ]) {
    await pool.execute(
      'INSERT IGNORE INTO prerequisites (course_id, required_course_id) VALUES (?, ?)',
      [courseId, requiredCourseId]
    );
  }
  for (const [courseId, status, grade] of [
    [programmingCourse.id, 'enrolled', null],
    [databaseCourse.id, 'completed', 87]
  ]) {
    const [[section]] = await pool.execute(
      'SELECT id FROM sections WHERE course_id = ? AND section_code = ? ORDER BY semester DESC LIMIT 1',
      [courseId, 'A']
    );
    await pool.execute(
      'INSERT IGNORE INTO enrollments (student_id, section_id, status, grade_score) VALUES (?, ?, ?, ?)',
      [studentId, section.id, status, grade]
    );
  }
  await pool.execute(
    `INSERT IGNORE INTO invoices (student_id, description, amount, balance, due_date)
     VALUES (?, 'Fall 2026 Tuition', 2400.00, 850.00, '2026-11-01')`,
    [studentId]
  );
  for (const office of ['library', 'finance', 'dormitory', 'laboratory', 'department']) {
    await pool.execute(
      'INSERT IGNORE INTO clearances (student_id, office, status) VALUES (?, ?, ?)',
      [studentId, office, office === 'library' ? 'cleared' : 'pending']
    );
  }
  for (const courseId of [programmingCourse.id, databaseCourse.id, mathematicsCourse.id, economicsCourse.id]) {
    await pool.execute(
      `INSERT IGNORE INTO degree_requirements (program, course_id, requirement_group)
       VALUES ('BSc Information Systems', ?, 'Core')`,
      [courseId]
    );
  }
  const [[existingHold]] = await pool.execute(
    "SELECT id FROM registration_holds WHERE student_id = ? AND hold_type = 'financial' AND active = 1 LIMIT 1",
    [studentId]
  );
  if (!existingHold) {
    await pool.execute(
      `INSERT INTO registration_holds (student_id, hold_type, reason, active, placed_by)
       VALUES (?, 'financial', 'Outstanding tuition balance — clear with Finance before registration.', 1, NULL)`,
      [studentId]
    );
  }
  await audit(null, 'seed_demo_accounts', 'system', studentId);
}

export async function writeAudit(actorId, action, entity, entityId, details) {
  return audit(actorId, action, entity, entityId, details);
}
