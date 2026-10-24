import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool, initializeDatabase, writeAudit, ensureCampusCard } from './db.js';
import {
  canCreateModule,
  canManageModule,
  canReadModule,
  getRoleModules,
  moduleDefinitions,
  requestCategoriesForModule,
  requestCategoryLabels,
  requestOwner,
  roleDefinitions
} from '../shared/roles.js';
import {
  MAX_SEMESTER_CREDITS,
  PASS_MARK,
  exceedsCreditLimit,
  prerequisiteGaps
} from '../shared/academic.js';
import { validateTermDates } from '../shared/calendar.js';
import { canUseBeforeAdmissionApproval, isOnboardingLocked } from '../shared/onboarding.js';

const app = express();
const port = Number(process.env.PORT || 4000);
const jwtSecret = process.env.JWT_SECRET || (process.env.NODE_ENV === 'production' ? '' : 'local-development-secret-change-me');

if (!jwtSecret) throw new Error('JWT_SECRET must be set in production.');

app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
app.use(express.json({ limit: '8mb' }));

const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
const fail = (status, message) => Object.assign(new Error(message), { status });

async function notifyUser(userId, type, title, message) {
  if (!userId) return;
  await pool.execute(
    'INSERT INTO notifications (user_id, type, title, message) VALUES (?, ?, ?, ?)',
    [userId, type, title.slice(0, 160), message.slice(0, 1000)]
  );
}

async function notifyRole(role, type, title, message) {
  const [users] = await pool.execute('SELECT id FROM users WHERE role = ? AND disabled_at IS NULL', [role]);
  for (const user of users) await notifyUser(user.id, type, title, message);
}

async function notifyStudent(studentId, type, title, message) {
  if (!studentId) return;
  const [[student]] = await pool.execute('SELECT user_id FROM students WHERE id = ?', [studentId]);
  if (!student) return;
  const [guardians] = await pool.execute(
    'SELECT guardian_user_id FROM guardian_links WHERE student_id = ?',
    [studentId]
  );
  const userIds = [...new Set([student.user_id, ...guardians.map((guardian) => guardian.guardian_user_id)])];
  for (const userId of userIds) {
    await pool.execute(
      'INSERT INTO notifications (user_id, student_id, type, title, message) VALUES (?, ?, ?, ?, ?)',
      [userId, studentId, type, title.slice(0, 160), message.slice(0, 1000)]
    );
  }
}

async function notifyTermAudience(termNames, type, title, message) {
  const names = [...new Set(termNames.map((name) => String(name || '').trim()).filter(Boolean))];
  if (!names.length) return;
  const placeholders = names.map(() => '?').join(', ');
  const [instructors] = await pool.execute(
    `SELECT DISTINCT instructor_id AS user_id
       FROM sections
      WHERE semester IN (${placeholders}) AND instructor_id IS NOT NULL`,
    names
  );
  for (const instructor of instructors) {
    await notifyUser(instructor.user_id, type, title, message);
  }
  const [students] = await pool.execute(
    `SELECT DISTINCT e.student_id
       FROM enrollments e
       JOIN sections s ON s.id = e.section_id
      WHERE s.semester IN (${placeholders}) AND e.status = 'enrolled'`,
    names
  );
  for (const student of students) {
    await notifyStudent(student.student_id, type, title, message);
  }
}

// Every role uses the admission onboarding form except the Admissions Officer,
// who reviews and approves the applications.
const onboardingRoles = Object.keys(roleDefinitions).filter((role) => role !== 'admissions_officer');
const usesStaffFields = (role) => role !== 'student';
const admissionScoreConfig = (role) => usesStaffFields(role)
  ? { max: 4, label: 'CGPA', document: 'degree document' }
  : { max: 100, label: 'Grade 12 score', document: 'Grade 12 score document' };

const validId = (value) => /^\d+$/.test(String(value)) && Number(value) > 0;

function authenticate(req, _res, next) {
  const token = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice(7)
    : null;
  if (!token) return next(fail(401, 'Sign in to continue.'));
  try {
    req.user = jwt.verify(token, jwtSecret);
    next();
  } catch {
    next(fail(401, 'Your session has expired. Please sign in again.'));
  }
}

function allow(...roles) {
  return (req, _res, next) => roles.includes(req.user.role)
    ? next()
    : next(fail(403, 'You do not have permission to perform this action.'));
}

function gradeLetter(score) {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'F';
}

async function getStudentId(userId) {
  const [[student]] = await pool.execute('SELECT id FROM students WHERE user_id = ?', [userId]);
  if (!student) throw fail(404, 'Student profile not found.');
  return student.id;
}

async function allocateDormBed(connection, studentId, allocatedBy, rejectExisting = false) {
  const [[student]] = await connection.execute('SELECT id FROM students WHERE id = ? FOR UPDATE', [studentId]);
  if (!student) throw fail(404, 'Student record not found.');
  const [[existing]] = await connection.execute(
    `SELECT blk.block_name, r.room_no, b.bed_no, da.allocated_at
       FROM dorm_allocations da
       JOIN dorm_blocks blk ON blk.id = da.block_id
       JOIN dorm_rooms r ON r.id = da.room_id
       JOIN dorm_beds b ON b.id = da.bed_id
      WHERE da.student_id = ? AND da.released_at IS NULL
      FOR UPDATE`,
    [studentId]
  );
  if (existing) {
    if (rejectExisting) throw fail(409, 'You already have a dorm bed allocation.');
    return existing;
  }

  const [[bed]] = await connection.execute(
    `SELECT b.id AS bed_id, b.bed_no, r.id AS room_id, r.room_no,
            blk.id AS block_id, blk.block_name
       FROM dorm_beds b
       JOIN dorm_rooms r ON r.id = b.room_id
       JOIN dorm_blocks blk ON blk.id = r.block_id
      WHERE b.status = 'free'
      ORDER BY blk.block_name, r.room_no, b.bed_no
      LIMIT 1 FOR UPDATE`
  );
  if (!bed) {
    throw fail(400, 'No free beds are available. Your dorm application was not submitted; contact the Housing Office.');
  }

  await connection.execute(
    'DELETE FROM dorm_allocations WHERE student_id = ? AND released_at IS NOT NULL',
    [studentId]
  );
  await connection.execute(
    'INSERT INTO dorm_allocations (student_id, block_id, room_id, bed_id, allocated_by, allocated_at) VALUES (?, ?, ?, ?, ?, NOW())',
    [studentId, bed.block_id, bed.room_id, bed.bed_id, allocatedBy]
  );
  await connection.execute("UPDATE dorm_beds SET status = 'occupied', student_id = ? WHERE id = ?", [studentId, bed.bed_id]);
  await connection.execute(
    'UPDATE students SET dorm_block_id = ?, dorm_room_id = ?, dorm_bed_id = ? WHERE id = ?',
    [bed.block_id, bed.room_id, bed.bed_id, studentId]
  );
  return { block_name: bed.block_name, room_no: bed.room_no, bed_no: bed.bed_no, allocated_at: new Date() };
}

async function releaseDormBed(connection, studentId) {
  await connection.execute('SELECT id FROM students WHERE id = ? FOR UPDATE', [studentId]);
  const [[allocation]] = await connection.execute(
    'SELECT id, bed_id FROM dorm_allocations WHERE student_id = ? AND released_at IS NULL FOR UPDATE',
    [studentId]
  );
  if (!allocation) return;
  await connection.execute(
    "UPDATE dorm_beds SET status = 'free', student_id = NULL WHERE id = ? AND student_id = ?",
    [allocation.bed_id, studentId]
  );
  await connection.execute(
    'UPDATE students SET dorm_block_id = NULL, dorm_room_id = NULL, dorm_bed_id = NULL WHERE id = ? AND dorm_bed_id = ?',
    [studentId, allocation.bed_id]
  );
  await connection.execute('DELETE FROM dorm_allocations WHERE id = ?', [allocation.id]);
}

/* ── Automatic attendance ───────────────────────────────────────
   The instructor activates a session, students scan their digital ID at the
   class-entry scanner, and the roster is filled in automatically:
     · scanned inside the grace window  → present
     · scanned after the grace window   → late
     · never scanned when the class ends → absent
   Sessions close themselves at the scheduled end of the class, so the absent
   sweep happens even if the instructor forgets to press "End attendance". */
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const weekdayName = (dateString) => WEEKDAYS[new Date(`${dateString}T00:00:00`).getDay()];

function mysqlDateTime(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

// Close one session: mark every enrolled student who never scanned as absent.
async function finalizeAttendanceSession(session) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute(
      `INSERT IGNORE INTO attendance (enrollment_id, class_date, status, source)
       SELECT e.id, ?, 'absent', 'auto' FROM enrollments e
       WHERE e.section_id = ? AND e.status = 'enrolled'`,
      [session.session_date, session.section_id]
    );
    await connection.execute(
      "UPDATE attendance_sessions SET status = 'closed', closed_at = NOW() WHERE id = ? AND status = 'open'",
      [session.id]
    );
    await connection.commit();
    const [absentStudents] = await pool.execute(
      `SELECT DISTINCT e.student_id FROM attendance a
         JOIN enrollments e ON e.id = a.enrollment_id
        WHERE e.section_id = ? AND a.class_date = ? AND a.status = 'absent'`,
      [session.section_id, session.session_date]
    );
    for (const student of absentStudents) {
      await notifyStudent(student.student_id, 'attendance', 'Attendance marked absent', `You were marked absent for class on ${session.session_date}.`);
    }
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

// Lazily finalise any session whose window has ended.
async function finalizeDueAttendanceSessions() {
  const [due] = await pool.execute(
    `SELECT id, section_id, DATE_FORMAT(session_date, '%Y-%m-%d') AS session_date
     FROM attendance_sessions WHERE status = 'open' AND auto_close_at <= NOW() LIMIT 50`
  );
  for (const session of due) await finalizeAttendanceSession(session);
}

// A scan is "present" inside the grace window after the class was scheduled to
// start, and "late" afterwards. The scheduled class time is used (not the moment
// the instructor pressed Start), so students who arrive late are judged fairly
// even when attendance is activated mid-class.
function attendanceGraceEnd({ startedAt, sessionDate, dayOfWeek, startTime, lateAfterMinutes }) {
  const graceMs = Number(lateAfterMinutes || 0) * 60 * 1000;
  if (sessionDate && dayOfWeek && startTime && weekdayName(sessionDate) === dayOfWeek) {
    const scheduled = new Date(`${sessionDate}T${startTime}:00`);
    if (Number.isFinite(scheduled.getTime())) return scheduled.getTime() + graceMs;
  }
  const started = new Date(startedAt).getTime();
  return (Number.isFinite(started) ? started : Date.now()) + graceMs;
}

// Resolve a scanned code (QR token, printed card number, or student number) to a user.
async function resolveScannedCard(code) {
  let userId = null;
  try {
    const payload = jwt.verify(code, jwtSecret);
    if (payload.typ === 'campus_id' && payload.uid) userId = payload.uid;
  } catch { /* not a QR token — fall through to the printed identifiers */ }
  if (!userId) {
    const [[byCard]] = await pool.execute('SELECT user_id FROM campus_id_cards WHERE card_id = ?', [code]);
    if (byCard) userId = byCard.user_id;
  }
  if (!userId) {
    const [[byNumber]] = await pool.execute('SELECT user_id FROM students WHERE student_number = ?', [code]);
    if (byNumber) userId = byNumber.user_id;
  }
  return userId;
}

// Turn a stored profile-picture blob into a ready-to-use data URL (or null).
function photoUrl(row) {
  if (!row?.photo_data) return null;
  return `data:${row.photo_type || 'image/jpeg'};base64,${Buffer.from(row.photo_data).toString('base64')}`;
}

// The database's max_allowed_packet is 1 MB, so anything stored in a BLOB
// column has to stay comfortably under it. The client compresses pictures and
// checks document sizes before uploading; these guards are the backstop.
const MAX_BLOB_BYTES = 900 * 1024;
const blobTooLarge = (what) => fail(400, `${what} is too large. Please upload a file smaller than 900 KB.`);
function decodeBlob(data, what) {
  if (typeof data !== 'string' || !data) return null;
  const buffer = Buffer.from(data, 'base64');
  if (!buffer.length) return null;
  if (buffer.length > MAX_BLOB_BYTES) throw blobTooLarge(what);
  return buffer;
}

// Decode an incoming base64 profile picture, enforcing a sane size limit.
function decodePhoto(data) {
  return decodeBlob(data, 'Profile picture');
}

// Decode an incoming base64 admission document (Grade 12 score / degree).
function decodeDocument(data) {
  return decodeBlob(data, 'Document');
}

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

app.post('/api/auth/login', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({
    error: 'Too many sign-in attempts. Please wait a few minutes and try again.'
  })
}), asyncRoute(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!email || !password) throw fail(400, 'Email and password are required.');
  const [[user]] = await pool.execute(
    'SELECT id, name, email, password_hash, role, onboarding_status, photo_data, photo_type, disabled_at, lockout_until, failed_login_count FROM users WHERE email = ?',
    [email]
  );
  if (user?.disabled_at) throw fail(403, 'This account has been disabled. Contact the administrator.');
  if (user?.lockout_until && new Date(user.lockout_until) > new Date()) {
    throw fail(429, 'Account temporarily locked due to too many failed sign-in attempts. Try again later.');
  }
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    if (user) {
      const fails = Number(user.failed_login_count || 0) + 1;
      if (fails >= 5) {
        await pool.execute('UPDATE users SET failed_login_count = ?, lockout_until = DATE_ADD(NOW(), INTERVAL 15 MINUTE) WHERE id = ?', [fails, user.id]);
      } else {
        await pool.execute('UPDATE users SET failed_login_count = ? WHERE id = ?', [fails, user.id]);
      }
      await writeAudit(user.id, 'login_failed', 'user', user.id);
    }
    throw fail(401, 'Email or password is incorrect.');
  }
  await pool.execute('UPDATE users SET failed_login_count = 0, lockout_until = NULL WHERE id = ?', [user.id]);
  const token = jwt.sign({ id: user.id, role: user.role, name: user.name, email: user.email }, jwtSecret, { expiresIn: '8h' });
  await writeAudit(user.id, 'login', 'user', user.id);
  res.json({
    token,
    user: {
      id: user.id, name: user.name, email: user.email, role: user.role,
      onboarding_status: user.onboarding_status, photo: photoUrl(user)
    }
  });
}));

app.use('/api', authenticate);

app.use('/api', asyncRoute(async (req, _res, next) => {
  if (canUseBeforeAdmissionApproval(req.user.role, req.method, req.path)) return next();
  const [[user]] = await pool.execute(
    'SELECT onboarding_status FROM users WHERE id = ?',
    [req.user.id]
  );
  if (!user) throw fail(401, 'Account no longer exists.');
  if (isOnboardingLocked(req.user.role, user.onboarding_status)) {
    throw fail(403, 'Your account is awaiting Admissions approval. You can use Admissions and My profile until your application is approved.');
  }
  next();
}));

app.get('/api/auth/me', asyncRoute(async (req, res) => {
  const [[user]] = await pool.execute(
    'SELECT id, name, email, role, onboarding_status, photo_data, photo_type FROM users WHERE id = ?', [req.user.id]
  );
  if (!user) throw fail(401, 'Account no longer exists.');

  if (isOnboardingLocked(user.role, user.onboarding_status)) {
    const [[approvedApp]] = await pool.execute(
      "SELECT user_id FROM admission_applications WHERE user_id = ? AND status = 'approved'",
      [user.id]
    );
    if (approvedApp) {
      await pool.execute("UPDATE users SET onboarding_status = 'complete' WHERE id = ?", [user.id]);
      user.onboarding_status = 'complete';
    }
  }

  res.json({
    user: {
      id: user.id, name: user.name, email: user.email, role: user.role,
      onboarding_status: user.onboarding_status, photo: photoUrl(user)
    }
  });
}));

app.get('/api/dashboard', asyncRoute(async (req, res) => {
  const [courseCount] = await pool.execute('SELECT COUNT(*) AS count FROM courses');
  if (req.user.role === 'student') {
    const studentId = await getStudentId(req.user.id);
    const [[enrolled]] = await pool.execute(
      "SELECT COUNT(*) AS count FROM enrollments WHERE student_id = ? AND status = 'enrolled'",
      [studentId]
    );
    const [[fees]] = await pool.execute(
      'SELECT COALESCE(SUM(balance), 0) AS balance FROM invoices WHERE student_id = ?',
      [studentId]
    );
    const [[att]] = await pool.execute(
      `SELECT COUNT(*) AS total, SUM(a.status IN ('present','late','excused')) AS attended
       FROM attendance a JOIN enrollments e ON e.id = a.enrollment_id
       WHERE e.student_id = ? AND e.status = 'enrolled'`,
      [studentId]
    );
    const [[clearance]] = await pool.execute(
      "SELECT COUNT(*) AS pending FROM clearances WHERE student_id = ? AND status <> 'cleared'",
      [studentId]
    );
    const [studentRequests] = await pool.execute(
      `SELECT w.id, w.module_key, w.category, w.title, w.status, w.notes AS response,
              w.created_at, w.updated_at, w.reviewed_at, response_user.name AS response_by
         FROM campus_workflows w
         LEFT JOIN users response_user ON response_user.id = w.reviewed_by
         WHERE w.student_id = ?
         ORDER BY w.updated_at DESC, w.created_at DESC`,
      [studentId]
    );
    let dormAllocation = null;
    try {
      const [[alloc]] = await pool.execute(
        `SELECT da.allocated_at, blk.block_name, r.room_no, b.bed_no
           FROM dorm_allocations da
           JOIN dorm_blocks blk ON blk.id = da.block_id
           JOIN dorm_rooms r ON r.id = da.room_id
           JOIN dorm_beds b ON b.id = da.bed_id
          WHERE da.student_id = ? AND da.released_at IS NULL`,
        [studentId]
      );
      dormAllocation = alloc || null;
    } catch {}
    if (!dormAllocation) {
      try {
        const [[s]] = await pool.execute('SELECT dorm_block_id, dorm_room_id, dorm_bed_id FROM students WHERE id = ?', [studentId]);
        if (s?.dorm_bed_id) {
          const [[alloc]] = await pool.execute(
            `SELECT NULL as allocated_at, blk.block_name, r.room_no, b.bed_no
               FROM dorm_beds b
               JOIN dorm_rooms r ON r.id = b.room_id
               JOIN dorm_blocks blk ON blk.id = r.block_id
              WHERE b.id = ?`,
            [s.dorm_bed_id]
          );
          dormAllocation = alloc || null;
        }
      } catch {}
    }
    return res.json({
      cards: [
        { label: 'Enrolled courses', value: enrolled.count, icon: 'book' },
        { label: 'Attendance', value: att.total ? `${Math.round((Number(att.attended || 0) / att.total) * 100)}%` : '—', icon: 'check' },
        { label: 'Outstanding fees', value: `$${Number(fees.balance).toLocaleString()}`, icon: 'wallet' },
        { label: 'Clearance holds', value: clearance.pending, icon: 'shield' }
      ],
      semester: 'Fall 2026',
      dormAllocation,
      requests: studentRequests.map((item) => ({
        ...item,
        module_label: moduleDefinitions[item.module_key]?.label || item.module_key,
        category_label: requestCategoryLabels[item.category] || item.category
      }))
    });
  }
  if (['registrar', 'department_head'].includes(req.user.role)) {
    const [[students]] = await pool.execute('SELECT COUNT(*) AS count FROM students');
    const [[active]] = await pool.execute("SELECT COUNT(*) AS count FROM enrollments WHERE status = 'enrolled'");
    const [[pending]] = await pool.execute("SELECT COUNT(*) AS count FROM clearances WHERE status = 'pending'");
    return res.json({
      cards: [
        { label: 'Students', value: students.count, icon: 'users' },
        { label: 'Active enrollments', value: active.count, icon: 'book' },
        { label: 'Course catalog', value: courseCount[0].count, icon: 'library' },
        { label: 'Pending clearances', value: pending.count, icon: 'shield' }
      ],
      semester: 'Fall 2026'
    });
  }
  if (req.user.role === 'finance') {
    const [[balance]] = await pool.execute('SELECT COALESCE(SUM(balance), 0) AS total FROM invoices');
    const [[payments]] = await pool.execute(
      'SELECT COALESCE(SUM(amount), 0) AS total FROM payments WHERE DATE(paid_at) = CURRENT_DATE()'
    );
    return res.json({
      cards: [
        { label: 'Outstanding balance', value: `$${Number(balance.total).toLocaleString()}`, icon: 'wallet' },
        { label: 'Collected today', value: `$${Number(payments.total).toLocaleString()}`, icon: 'check' },
        { label: 'Students', value: (await pool.query('SELECT COUNT(*) AS count FROM students'))[0][0].count, icon: 'users' },
        { label: 'Open invoices', value: (await pool.query('SELECT COUNT(*) AS count FROM invoices WHERE balance > 0'))[0][0].count, icon: 'file' }
      ],
      semester: 'Fall 2026'
    });
  }
  if (req.user.role !== 'instructor') {
    const modules = getRoleModules(req.user.role).filter((module) => module.key !== 'guardian-summary');
    const keys = modules.map((module) => module.key);
    const [[openWork]] = keys.length
      ? await pool.execute(
        `SELECT COUNT(*) AS count FROM campus_workflows
         WHERE status IN ('open','in_review','on_hold') AND module_key IN (${keys.map(() => '?').join(',')})`,
        keys
      )
      : [[{ count: 0 }]];
    const [[completedWork]] = keys.length
      ? await pool.execute(
        `SELECT COUNT(*) AS count FROM campus_workflows
         WHERE status IN ('approved','completed') AND module_key IN (${keys.map(() => '?').join(',')})`,
        keys
      )
      : [[{ count: 0 }]];
    return res.json({
      cards: [
        { label: 'Work queues', value: modules.length, icon: 'book' },
        { label: 'Open items', value: openWork.count, icon: 'file' },
        { label: 'Completed items', value: completedWork.count, icon: 'check' },
        { label: 'Course catalog', value: courseCount[0].count, icon: 'library' }
      ],
      semester: 'Fall 2026'
    });
  }
  const [[sections]] = await pool.execute(
    'SELECT COUNT(*) AS count FROM sections WHERE instructor_id = ?', [req.user.id]
  );
  const [[roster]] = await pool.execute(
    `SELECT COUNT(*) AS count FROM enrollments e JOIN sections s ON s.id = e.section_id
     WHERE s.instructor_id = ? AND e.status = 'enrolled'`,
    [req.user.id]
  );
  res.json({
    cards: [
      { label: 'My sections', value: sections.count, icon: 'book' },
      { label: 'Students in class', value: roster.count, icon: 'users' },
      { label: 'Course catalog', value: courseCount[0].count, icon: 'library' },
      { label: 'Semester', value: 'Fall 2026', icon: 'calendar' }
    ],
    semester: 'Fall 2026'
  });
}));

app.get('/api/roles', (_req, res) => {
  res.json({
    roles: Object.entries(roleDefinitions).map(([role, definition]) => ({
      role,
      label: definition.label,
      email: definition.email
    }))
  });
});

// ── User management (IT / HR) ──
app.get('/api/users', allow('it_administrator', 'hr_office', 'registrar'), asyncRoute(async (req, res) => {
  const search = `%${String(req.query.search || '').trim()}%`;
  const role = String(req.query.role || '').trim();
  const limit = Math.min(Number(req.query.limit) || 50, 200);
  const offset = Math.max(Number(req.query.offset) || 0, 0);
  let where = 'WHERE 1=1';
  const params = [];
  if (role) { where += ' AND u.role = ?'; params.push(role); }
  if (search !== '%%') { where += ' AND (u.name LIKE ? OR u.email LIKE ?)'; params.push(search, search); }
  const [users] = await pool.execute(
    `SELECT u.id, u.name, u.email, u.role, u.onboarding_status, u.created_at, u.disabled_at,
            s.student_number, s.program, s.status AS student_status, c.card_id,
            p.employee_id
     FROM users u
     LEFT JOIN students s ON s.user_id = u.id
     LEFT JOIN campus_id_cards c ON c.user_id = u.id
     LEFT JOIN user_profile_ext p ON p.user_id = u.id
     ${where}
     ORDER BY u.name
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  const [[{ total }]] = await pool.execute(
    `SELECT COUNT(*) AS total FROM users u ${where}`,
    params
  );
  res.json({ users: users.map((u) => ({
    id: u.id, name: u.name, email: u.email, role: u.role,
    onboarding_status: u.onboarding_status, created_at: u.created_at,
    disabled: Boolean(u.disabled_at),
    student_number: u.student_number || null,
    employee_id: u.employee_id || (u.role !== 'student' && u.role !== 'parent_guardian' ? u.card_id : null),
    campus_id: u.student_number || u.employee_id || u.card_id || null,
    program: u.program || null,
    student_status: u.student_status || null
  })), total, limit, offset });
}));

app.post('/api/users', allow('it_administrator', 'hr_office'), asyncRoute(async (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const role = String(req.body.role || '').trim();
  const password = String(req.body.password || '');
  if (name.length < 2 || name.length > 120) throw fail(400, 'Name must be between 2 and 120 characters.');
  if (!/^[^@]+@[^@]+\.[^@]+$/.test(email)) throw fail(400, 'Enter a valid email address.');
  if (!Object.keys(roleDefinitions).includes(role)) throw fail(400, 'Choose a valid role.');
  if (password.length < 8) throw fail(400, 'Password must be at least 8 characters.');
  const [[exists]] = await pool.execute('SELECT id FROM users WHERE email = ?', [email]);
  if (exists) throw fail(409, 'That email is already registered.');
  const passwordHash = await bcrypt.hash(password, 12);
  const [result] = await pool.execute(
    'INSERT INTO users (name, email, password_hash, role, onboarding_status) VALUES (?, ?, ?, ?, ?)',
    [name, email, passwordHash, role, 'complete']
  );
  if (role !== 'parent_guardian') {
    const card = await ensureCampusCard(result.insertId, cardPrefix(role));
    await syncCampusIdentifier(result.insertId, role, card.card_id);
  }
  await notifyUser(result.insertId, 'account', 'Your campus account is ready', 'Your account has been created. Sign in to access your campus services.');
  await writeAudit(req.user.id, 'create_user', 'user', result.insertId, { email, role });
  res.status(201).json({ message: 'User created.', userId: result.insertId });
}));

app.patch('/api/users/:id', allow('it_administrator', 'hr_office'), asyncRoute(async (req, res) => {
  if (!validId(req.params.id)) throw fail(400, 'Invalid user.');
  const { name, role, password, disabled } = req.body;
  const updates = [];
  const params = [];
  if (name !== undefined) {
    const n = String(name).trim();
    if (n.length < 2 || n.length > 120) throw fail(400, 'Name must be between 2 and 120 characters.');
    updates.push('name = ?'); params.push(n);
  }
  if (role !== undefined) {
    if (!Object.keys(roleDefinitions).includes(role)) throw fail(400, 'Choose a valid role.');
    updates.push('role = ?'); params.push(role);
  }
  if (password !== undefined && password !== '') {
    if (String(password).length < 8) throw fail(400, 'Password must be at least 8 characters.');
    const hash = await bcrypt.hash(String(password), 12);
    updates.push('password_hash = ?'); params.push(hash);
  }
  if (disabled !== undefined) {
    updates.push(disabled ? 'disabled_at = NOW()' : 'disabled_at = NULL');
  }
  if (!updates.length) throw fail(400, 'Nothing to update.');
  params.push(req.params.id);
  const [result] = await pool.execute(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, params);
  if (!result.affectedRows) throw fail(404, 'User not found.');
  if (role !== undefined && role !== 'parent_guardian') {
    const card = await ensureCampusCard(Number(req.params.id), cardPrefix(role));
    await syncCampusIdentifier(Number(req.params.id), role, card.card_id);
  }
  await notifyUser(Number(req.params.id), 'account', 'Your account was updated', 'An administrator updated your campus account settings.');
  await writeAudit(req.user.id, 'update_user', 'user', req.params.id, { updates: Object.keys(req.body) });
  res.json({ message: 'User updated.' });
}));

app.get('/api/workspace/:moduleKey', asyncRoute(async (req, res) => {
  const module = moduleDefinitions[req.params.moduleKey];
  if (!module || module.key === 'guardian-summary' || !canReadModule(req.user.role, module)) {
    throw fail(403, 'You do not have access to this work queue.');
  }
  const params = [module.key];
  // Office queues also show the student requests that are routed to them
  // (e.g. the Dormitory office sees "Dorm application" and "Roommate request").
  let filter;
  const routed = module.key === 'student-requests' ? [] : requestCategoriesForModule(module.key);
  if (routed.length) {
    const placeholders = routed.map(() => '?').join(', ');
    filter = `WHERE (w.module_key = ? OR (w.module_key = 'student-requests' AND w.category IN (${placeholders})))`;
    params.push(...routed);
  } else {
    filter = 'WHERE w.module_key = ?';
  }
  let studentId = null;
  if (req.user.role === 'student') {
    studentId = await getStudentId(req.user.id);
    filter += ' AND w.student_id = ?';
    params.push(studentId);
  }
  const [items] = await pool.execute(
    `SELECT w.id, w.module_key, w.category, w.title, w.details, w.status, w.priority,
            w.notes AS response, w.reviewed_at, response_user.name AS response_by,
            w.student_id, s.student_number, student_user.name AS student_name,
            w.created_at, w.updated_at
     FROM campus_workflows w
     LEFT JOIN students s ON s.id = w.student_id
     LEFT JOIN users student_user ON student_user.id = s.user_id
     LEFT JOIN users response_user ON response_user.id = w.reviewed_by
     ${filter}
     ORDER BY FIELD(w.priority,'urgent','high','normal','low'), w.created_at DESC
     LIMIT 200`,
    params
  );
  let dormAllocation = null;
  if (module.key === 'student-requests' && studentId) {
    const [[allocation]] = await pool.execute(
      `SELECT da.allocated_at, blk.block_name, r.room_no, b.bed_no
         FROM dorm_allocations da
         JOIN dorm_blocks blk ON blk.id = da.block_id
         JOIN dorm_rooms r ON r.id = da.room_id
         JOIN dorm_beds b ON b.id = da.bed_id
        WHERE da.student_id = ? AND da.released_at IS NULL`,
      [studentId]
    );
    dormAllocation = allocation || null;
  }
  res.json({
    module: { key: module.key, label: module.label, description: module.description, categories: module.categories },
    dormAllocation,
    permissions: {
      canCreate: canCreateModule(req.user.role, module),
      canManage: canManageModule(req.user.role, module)
    },
    items: items.map((item) => ({
      ...item,
      category_label: module.categories.find((c) => c.key === item.category)?.label
        || requestCategoryLabels[item.category]
        || item.category,
      routed: item.module_key !== module.key
    }))
  });
}));

app.post('/api/workspace/:moduleKey', asyncRoute(async (req, res) => {
  const module = moduleDefinitions[req.params.moduleKey];
  if (!module || module.key === 'guardian-summary' || !canCreateModule(req.user.role, module)) {
    throw fail(403, 'You cannot create items in this work queue.');
  }
  const category = String(req.body.category || '');
  const selectedCategory = module.categories.find((item) => item.key === category);
  if (!selectedCategory) throw fail(400, 'Choose a valid request or work-item type.');
  if (!module.noDetails && (typeof req.body.title !== 'string' || req.body.title.trim().length < 3 || req.body.title.trim().length > 160)) {
    throw fail(400, 'Title must be between 3 and 160 characters.');
  }
  if (req.body.details !== undefined && typeof req.body.details !== 'string') {
    throw fail(400, 'Details must be text.');
  }
  const details = module.noDetails ? null : String(req.body.details || '').trim().slice(0, 1200) || null;
  const title = module.noDetails ? selectedCategory.label : req.body.title.trim();
  let studentId = null;
  if (req.user.role === 'student') {
    studentId = await getStudentId(req.user.id);
  } else if (req.body.studentNumber) {
    if (!module.studentScoped || !canManageModule(req.user.role, module)) {
      throw fail(403, 'This work queue does not allow linking a student record.');
    }
    if (typeof req.body.studentNumber !== 'string' || req.body.studentNumber.length > 32) {
      throw fail(400, 'Enter a valid student number.');
    }
    const [[student]] = await pool.execute(
      'SELECT id FROM students WHERE student_number = ?', [req.body.studentNumber.trim()]
    );
    if (!student) throw fail(404, 'Student record not found.');
    studentId = student.id;
  }
  const priority = req.body.priority || 'normal';
  if (!['low', 'normal', 'high', 'urgent'].includes(priority)) {
    throw fail(400, 'Choose a valid priority.');
  }
  const ownerKey = module.key === 'student-requests' ? requestOwner(category) : module.key;
  const ownerLabel = ownerKey === 'student-requests'
    ? 'the Registrar and Academic Advisor'
    : `the ${moduleDefinitions[ownerKey]?.label || ownerKey} office`;
  const initialResponse = studentId
    ? `Request received and sent to ${ownerLabel}. The office will post its decision or update here.`
    : null;
  let result;
  let dormAllocation = null;
  const isDormApplication = module.key === 'student-requests' && category === 'housing';
  const insertValues = [module.key, category, title, details, priority, req.user.id, studentId, initialResponse];
  const insertSql = `INSERT INTO campus_workflows
      (module_key, category, title, details, priority, created_by, student_id, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;
  if (isDormApplication) {
    if (!studentId) throw fail(400, 'This dorm application has no associated student.');
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      dormAllocation = await allocateDormBed(connection, studentId, req.user.id, true);
      [result] = await connection.execute(insertSql, insertValues);
      await connection.commit();
    } catch (error) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error('Failed to roll back dorm application submission.', rollbackError);
      }
      throw error;
    } finally {
      connection.release();
    }
  } else {
    [result] = await pool.execute(insertSql, insertValues);
  }

  // "Apply for clearance" opens (or reopens) the real clearance records so the
  // Library, Finance, Dormitory, Laboratory and Department offices can act.
  if (module.key === 'student-requests' && category === 'clearance-apply' && studentId) {
    for (const office of ['library', 'finance', 'dormitory', 'laboratory', 'department']) {
      await pool.execute(
        `INSERT INTO clearances (student_id, office, status) VALUES (?, ?, 'pending')
         ON DUPLICATE KEY UPDATE status = IF(status = 'cleared', status, 'pending')`,
        [studentId, office]
      );
    }
  }

  await writeAudit(req.user.id, 'create_work_item', module.key, result.insertId, { category });
  const ownerModule = moduleDefinitions[ownerKey];
  if (ownerModule) {
    for (const role of ownerModule.managerRoles) {
      await notifyRole(role, 'work-item', 'New work item assigned', `${title} requires review in ${ownerModule.label}.`);
    }
  }
  if (studentId) {
    const submissionMessage = dormAllocation
      ? `Your dorm application was submitted. Your bed is allocated to Block ${dormAllocation.block_name}, Room ${dormAllocation.room_no}, Bed ${dormAllocation.bed_no}.`
      : `${title} was submitted${module.key === 'student-requests' ? ` to ${ownerLabel}` : ''}.`;
    await notifyStudent(studentId, 'request', 'Request submitted', submissionMessage);
  }
  res.status(201).json({
    message: `${module.label} item submitted${module.key === 'student-requests' ? ` and routed to ${ownerLabel}` : ''}.`,
    id: result.insertId,
    owner: ownerKey,
    dormAllocation
  });
}));

app.patch('/api/workspace/:moduleKey/:id', asyncRoute(async (req, res) => {
  const module = moduleDefinitions[req.params.moduleKey];
  if (!module || !validId(req.params.id) || !canManageModule(req.user.role, module)) {
    throw fail(403, 'You cannot update items in this work queue.');
  }
  // An office may update its own queue items, plus any student request that is
  // routed to it (e.g. the Dormitory office updating a "Roommate request").
  const [[existing]] = await pool.execute(
    'SELECT module_key, category, title, created_by, student_id, status, notes FROM campus_workflows WHERE id = ?', [req.params.id]
  );
  if (!existing) throw fail(404, 'Work item not found.');
  const owns = existing.module_key === module.key
    || (existing.module_key === 'student-requests' && requestOwner(existing.category) === module.key);
  if (!owns) throw fail(404, 'Work item not found.');
  const { status, priority, note } = req.body;
  if (note !== undefined && (typeof note !== 'string' || note.length > 1000)) {
    throw fail(400, 'The response must be text no longer than 1,000 characters.');
  }
  if (status !== undefined && !['open', 'in_review', 'approved', 'rejected', 'completed', 'on_hold'].includes(status)) {
    throw fail(400, 'Choose a valid workflow status.');
  }
  if (priority !== undefined && !['low', 'normal', 'high', 'urgent'].includes(priority)) {
    throw fail(400, 'Choose a valid priority.');
  }
  if (status === undefined && priority === undefined) throw fail(400, 'Provide a status or priority update.');
  const noteText = String(note || '').trim();
  if (status !== undefined && status !== existing.status && !noteText) {
    throw fail(400, 'Please add a response before changing the request status.');
  }

  const isDormApplication = existing.module_key === 'student-requests'
    && ['dormitory-application', 'housing'].includes(existing.category);
  if (isDormApplication && (status === 'approved' || status === 'rejected') && !existing.student_id) {
    throw fail(400, 'This request has no associated student.');
  }
  const updates = [];
  const values = [];
  if (status !== undefined) {
    updates.push('status = ?');
    values.push(status);
  }
  if (priority !== undefined) {
    updates.push('priority = ?');
    values.push(priority);
  }
  if (noteText) {
    updates.push('notes = ?');
    values.push(noteText);
  }
  const responseChanged = Boolean(noteText) && noteText !== String(existing.notes || '').trim();
  if ((status !== undefined && status !== existing.status) || responseChanged) {
    updates.push('reviewed_by = ?');
    values.push(req.user.id);
    updates.push('reviewed_at = NOW()');
  }
  updates.push('updated_by = ?');
  values.push(req.user.id);
  values.push(req.params.id);
  const updateSql = `UPDATE campus_workflows SET ${updates.join(', ')} WHERE id = ?`;
  let result;
  if (isDormApplication && (status === 'approved' || status === 'rejected')) {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      if (status === 'approved') {
        await allocateDormBed(connection, existing.student_id, req.user.id);
      } else {
        await releaseDormBed(connection, existing.student_id);
      }
      [result] = await connection.execute(updateSql, values);
      if (!result.affectedRows) throw fail(404, 'Work item not found.');
      await connection.commit();
    } catch (error) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error('Failed to roll back dorm application update.', rollbackError);
      }
      throw error;
    } finally {
      connection.release();
    }
  } else {
    [result] = await pool.execute(updateSql, values);
  }
  if (!result.affectedRows) throw fail(404, 'Work item not found.');
  await writeAudit(req.user.id, 'update_work_item', existing.module_key, req.params.id, { status, priority, note: noteText || undefined });

  if ((status !== undefined && status !== existing.status) || responseChanged) {
    let message = status !== undefined && status !== existing.status
      ? `${existing.title} status changed to ${status.replace('_', ' ')}.`
      : `The office responded to ${existing.title}.`;
    if (isDormApplication && status === 'approved') {
      const [[alloc]] = await pool.execute(
        `SELECT blk.block_name, r.room_no, b.bed_no FROM dorm_allocations da
         JOIN dorm_blocks blk ON blk.id = da.block_id
         JOIN dorm_rooms r ON r.id = da.room_id
         JOIN dorm_beds b ON b.id = da.bed_id
         WHERE da.student_id = ? AND da.released_at IS NULL`,
        [existing.student_id]
      );
      if (alloc) {
        message = `Your dorm application was approved. You have been allocated to Block ${alloc.block_name}, Room ${alloc.room_no}, Bed ${alloc.bed_no}.`;
      } else {
        message = `Your dorm application was approved.`;
      }
    }
    if (noteText) message += ` Response: ${noteText}`;
    if (existing.student_id) {
      const [[student]] = await pool.execute('SELECT user_id FROM students WHERE id = ?', [existing.student_id]);
      if (student?.user_id) {
        await notifyUser(student.user_id, isDormApplication && status === 'approved' ? 'Dormitory allocated' : 'Request status updated', message, { moduleKey: existing.module_key, entityType: 'work-item', entityId: Number(req.params.id), link: '?page=dormitory' });
      }
      if (existing.created_by && existing.created_by !== (student?.user_id || 0)) {
        await notifyUser(existing.created_by, 'request-status', 'Request status updated', message, { moduleKey: existing.module_key, entityType: 'work-item', entityId: Number(req.params.id), link: '?page=' + existing.module_key });
      }
    } else if (existing.created_by) {
      await notifyUser(existing.created_by, 'request-status', 'Request status updated', message, { moduleKey: existing.module_key, entityType: 'work-item', entityId: Number(req.params.id), link: '?page=' + existing.module_key });
    }
  }
  res.json({ message: 'Work item updated.' });
}));

app.get('/api/guardian/student', allow('parent_guardian'), asyncRoute(async (req, res) => {
  const [[student]] = await pool.execute(
    `SELECT s.id, s.student_number, s.program, s.year_level, u.name, gl.relationship
     FROM guardian_links gl JOIN students s ON s.id = gl.student_id
     JOIN users u ON u.id = s.user_id WHERE gl.guardian_user_id = ? LIMIT 1`,
    [req.user.id]
  );
  if (!student) throw fail(404, 'No student is linked to this guardian account.');
  const [[attendance]] = await pool.execute(
    `SELECT COUNT(*) AS total,
      SUM(a.status IN ('present','late','excused')) AS attended
     FROM attendance a JOIN enrollments e ON e.id = a.enrollment_id
     WHERE e.student_id = ?`,
    [student.id]
  );
  const [[fees]] = await pool.execute(
    'SELECT COALESCE(SUM(balance),0) AS balance FROM invoices WHERE student_id = ?',
    [student.id]
  );
  const [[clearance]] = await pool.execute(
    "SELECT COUNT(*) AS pending FROM clearances WHERE student_id = ? AND status <> 'cleared'",
    [student.id]
  );
  const [grades] = await pool.execute(
    `SELECT c.course_code, c.title, e.grade_score,
      CASE WHEN e.grade_score >= 90 THEN 'A' WHEN e.grade_score >= 80 THEN 'B'
        WHEN e.grade_score >= 70 THEN 'C' WHEN e.grade_score >= 60 THEN 'D'
        WHEN e.grade_score IS NULL THEN 'In progress' ELSE 'F' END AS grade
     FROM enrollments e JOIN sections sec ON sec.id = e.section_id
     JOIN courses c ON c.id = sec.course_id
     WHERE e.student_id = ? AND e.status IN ('enrolled','completed')
     ORDER BY c.course_code`,
    [student.id]
  );
  res.json({
    student: {
      name: student.name,
      student_number: student.student_number,
      program: student.program,
      year_level: student.year_level,
      relationship: student.relationship
    },
    attendance: {
      percentage: attendance.total ? Math.round(Number(attendance.attended || 0) / attendance.total * 100) : null,
      meetings: attendance.total
    },
    outstandingFees: Number(fees.balance),
    clearanceHolds: clearance.pending,
    grades
  });
}));

app.get('/api/dorm/my-allocation', allow('student'), asyncRoute(async (req, res) => {
  const studentId = await getStudentId(req.user.id);
  const [[alloc]] = await pool.execute(
    `SELECT da.allocated_at, blk.block_name, r.room_no, b.bed_no
       FROM dorm_allocations da
       JOIN dorm_blocks blk ON blk.id = da.block_id
       JOIN dorm_rooms r ON r.id = da.room_id
       JOIN dorm_beds b ON b.id = da.bed_id
      WHERE da.student_id = ? AND da.released_at IS NULL`,
    [studentId]
  );
  res.json({ allocation: alloc || null });
}));

app.get('/api/housing/overview', allow('dormitory'), asyncRoute(async (_req, res) => {
  const [[counts]] = await pool.execute(
    `SELECT COUNT(*) AS beds,
            COALESCE(SUM(status = 'free'), 0) AS free_beds,
            COALESCE(SUM(status = 'occupied'), 0) AS occupied_beds,
            COALESCE(SUM(status = 'maintenance'), 0) AS maintenance_beds
       FROM dorm_beds`
  );
  const [[totals]] = await pool.execute(
    `SELECT (SELECT COUNT(*) FROM dorm_blocks) AS blocks,
            (SELECT COUNT(*) FROM dorm_rooms) AS rooms,
            (SELECT COUNT(*) FROM dorm_allocations WHERE released_at IS NULL) AS allocations`
  );
  const [blocks] = await pool.execute(
    `SELECT blk.id, blk.block_name, blk.gender,
            COUNT(DISTINCT r.id) AS room_count,
            COUNT(b.id) AS bed_count,
            COALESCE(SUM(b.status = 'free'), 0) AS free_beds,
            COALESCE(SUM(b.status = 'occupied'), 0) AS occupied_beds,
            COALESCE(SUM(b.status = 'maintenance'), 0) AS maintenance_beds
       FROM dorm_blocks blk
       LEFT JOIN dorm_rooms r ON r.block_id = blk.id
       LEFT JOIN dorm_beds b ON b.room_id = r.id
      GROUP BY blk.id
      ORDER BY blk.block_name`
  );
  const [beds] = await pool.execute(
    `SELECT b.id, b.bed_no, b.status, b.student_id, r.room_no, blk.id AS block_id, blk.block_name,
            u.name AS student_name, s.student_number, da.allocated_at
       FROM dorm_beds b
       JOIN dorm_rooms r ON r.id = b.room_id
       JOIN dorm_blocks blk ON blk.id = r.block_id
       LEFT JOIN students s ON s.id = b.student_id
       LEFT JOIN users u ON u.id = s.user_id
       LEFT JOIN dorm_allocations da ON da.bed_id = b.id AND da.released_at IS NULL
      ORDER BY blk.block_name, r.room_no, b.bed_no`
  );
  res.json({ counts: { ...counts, ...totals }, blocks, beds });
}));

app.post('/api/housing/blocks', allow('dormitory'), asyncRoute(async (req, res) => {
  const blockName = typeof req.body.blockName === 'string' ? req.body.blockName.trim() : '';
  const gender = String(req.body.gender || 'mixed');
  if (!blockName || blockName.length > 40) throw fail(400, 'Block name must be between 1 and 40 characters.');
  if (!['male', 'female', 'mixed'].includes(gender)) throw fail(400, 'Choose a valid block assignment.');
  const [[existing]] = await pool.execute('SELECT id FROM dorm_blocks WHERE block_name = ?', [blockName]);
  if (existing) throw fail(409, 'A dorm block with this name already exists.');
  let result;
  try {
    [result] = await pool.execute(
      'INSERT INTO dorm_blocks (block_name, gender) VALUES (?, ?)',
      [blockName, gender]
    );
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') throw fail(409, 'A dorm block with this name already exists.');
    throw error;
  }
  await writeAudit(req.user.id, 'create_dorm_block', 'dorm_block', result.insertId, { blockName, gender });
  res.status(201).json({ message: 'Dorm block created.' });
}));

app.post('/api/housing/blocks/:blockId/rooms', allow('dormitory'), asyncRoute(async (req, res) => {
  if (!validId(req.params.blockId)) throw fail(400, 'Choose a valid dorm block.');
  const roomNo = typeof req.body.roomNo === 'string' ? req.body.roomNo.trim() : '';
  const capacity = Number(req.body.capacity);
  if (!roomNo || roomNo.length > 20) throw fail(400, 'Room number must be between 1 and 20 characters.');
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 32) throw fail(400, 'Room capacity must be between 1 and 32 beds.');
  const [[block]] = await pool.execute('SELECT id FROM dorm_blocks WHERE id = ?', [req.params.blockId]);
  if (!block) throw fail(404, 'Dorm block not found.');
  const [[existing]] = await pool.execute(
    'SELECT id FROM dorm_rooms WHERE block_id = ? AND room_no = ?',
    [block.id, roomNo]
  );
  if (existing) throw fail(409, 'This room number already exists in the selected block.');

  const connection = await pool.getConnection();
  let roomId;
  try {
    await connection.beginTransaction();
    const [roomResult] = await connection.execute(
      'INSERT INTO dorm_rooms (block_id, room_no, capacity) VALUES (?, ?, ?)',
      [block.id, roomNo, capacity]
    );
    roomId = roomResult.insertId;
    for (let bedNo = 1; bedNo <= capacity; bedNo += 1) {
      await connection.execute(
        "INSERT INTO dorm_beds (room_id, bed_no, status) VALUES (?, ?, 'free')",
        [roomId, String(bedNo)]
      );
    }
    await connection.commit();
  } catch (error) {
    try {
      await connection.rollback();
    } catch (rollbackError) {
      console.error('Failed to roll back dorm room creation.', rollbackError);
    }
    if (error.code === 'ER_DUP_ENTRY') throw fail(409, 'This room number already exists in the selected block.');
    throw error;
  } finally {
    connection.release();
  }
  await writeAudit(req.user.id, 'create_dorm_room', 'dorm_room', roomId, { blockId: block.id, roomNo, capacity });
  res.status(201).json({ message: 'Room and beds created.' });
}));

app.patch('/api/housing/beds/:bedId', allow('dormitory'), asyncRoute(async (req, res) => {
  if (!validId(req.params.bedId)) throw fail(400, 'Choose a valid bed.');
  const { status } = req.body;
  if (!['free', 'maintenance'].includes(status)) {
    throw fail(400, 'Beds can be marked available or under maintenance. Occupied beds are managed through allocations.');
  }
  const connection = await pool.getConnection();
  let bed;
  try {
    await connection.beginTransaction();
    const [[lockedBed]] = await connection.execute(
      `SELECT b.id, b.status, b.student_id, blk.block_name, r.room_no, b.bed_no
         FROM dorm_beds b
         JOIN dorm_rooms r ON r.id = b.room_id
         JOIN dorm_blocks blk ON blk.id = r.block_id
        WHERE b.id = ?
        FOR UPDATE`,
      [req.params.bedId]
    );
    if (!lockedBed) throw fail(404, 'Bed not found.');
    if (lockedBed.status === 'occupied' || lockedBed.student_id) {
      throw fail(409, 'This bed is allocated to a student and cannot be changed here.');
    }
    await connection.execute('UPDATE dorm_beds SET status = ? WHERE id = ?', [status, lockedBed.id]);
    bed = lockedBed;
    await connection.commit();
  } catch (error) {
    try {
      await connection.rollback();
    } catch (rollbackError) {
      console.error('Failed to roll back dorm bed update.', rollbackError);
    }
    throw error;
  } finally {
    connection.release();
  }
  await writeAudit(req.user.id, 'update_dorm_bed', 'dorm_bed', bed.id, { previousStatus: bed.status, status });
  res.json({ message: 'Bed availability updated.' });
}));

app.patch('/api/housing/allocations/:studentId', allow('dormitory'), asyncRoute(async (req, res) => {
  if (!validId(req.params.studentId)) throw fail(400, 'Choose a valid student.');
  const bedId = Number(req.body.bedId);
  if (!Number.isSafeInteger(bedId) || bedId < 1) throw fail(400, 'Choose a valid available bed.');
  const connection = await pool.getConnection();
  let previousAllocation;
  let nextBed;
  let studentUserId;
  let allocationId;
  try {
    await connection.beginTransaction();
    const [[student]] = await connection.execute(
      'SELECT id, user_id FROM students WHERE id = ? FOR UPDATE',
      [req.params.studentId]
    );
    if (!student) throw fail(404, 'Student record not found.');
    studentUserId = student.user_id;
    const [[allocation]] = await connection.execute(
      'SELECT id, bed_id, block_id, room_id FROM dorm_allocations WHERE student_id = ? AND released_at IS NULL FOR UPDATE',
      [student.id]
    );
    if (!allocation) throw fail(404, 'This student has no active dorm allocation.');
    allocationId = allocation.id;
    if (Number(allocation.bed_id) === bedId) throw fail(400, 'The student is already assigned to this bed.');

    const [[target]] = await connection.execute(
      `SELECT b.id, b.bed_no, r.id AS room_id, r.room_no, blk.id AS block_id, blk.block_name
         FROM dorm_beds b
         JOIN dorm_rooms r ON r.id = b.room_id
         JOIN dorm_blocks blk ON blk.id = r.block_id
        WHERE b.id = ? AND b.status = 'free'
        FOR UPDATE`,
      [bedId]
    );
    if (!target) throw fail(409, 'That bed is no longer available. Refresh the dashboard and choose another bed.');
    const [[previous]] = await connection.execute(
      `SELECT blk.block_name, r.room_no, b.bed_no
         FROM dorm_beds b
         JOIN dorm_rooms r ON r.id = b.room_id
         JOIN dorm_blocks blk ON blk.id = r.block_id
        WHERE b.id = ?`,
      [allocation.bed_id]
    );
    previousAllocation = previous;
    nextBed = target;
    await connection.execute(
      "UPDATE dorm_beds SET status = 'free', student_id = NULL WHERE id = ? AND student_id = ?",
      [allocation.bed_id, student.id]
    );
    await connection.execute(
      "UPDATE dorm_beds SET status = 'occupied', student_id = ? WHERE id = ?",
      [student.id, target.id]
    );
    await connection.execute(
      'UPDATE dorm_allocations SET block_id = ?, room_id = ?, bed_id = ?, allocated_by = ?, allocated_at = NOW() WHERE id = ?',
      [target.block_id, target.room_id, target.id, req.user.id, allocation.id]
    );
    await connection.execute(
      'UPDATE students SET dorm_block_id = ?, dorm_room_id = ?, dorm_bed_id = ? WHERE id = ?',
      [target.block_id, target.room_id, target.id, student.id]
    );
    await connection.commit();
  } catch (error) {
    try {
      await connection.rollback();
    } catch (rollbackError) {
      console.error('Failed to roll back dorm bed reassignment.', rollbackError);
    }
    throw error;
  } finally {
    connection.release();
  }
  await writeAudit(req.user.id, 'reassign_dorm_bed', 'dorm_allocation', allocationId, {
    previousAllocation,
    blockId: nextBed.block_id,
    roomId: nextBed.room_id,
    bedId: nextBed.id
  });
  if (studentUserId) {
    await notifyUser(
      studentUserId,
      'housing',
      'Dorm allocation updated',
      `Your dorm bed was changed from Block ${previousAllocation.block_name}, Room ${previousAllocation.room_no}, Bed ${previousAllocation.bed_no} to Block ${nextBed.block_name}, Room ${nextBed.room_no}, Bed ${nextBed.bed_no}.`
    );
  }
  res.json({
    message: `Student moved to Block ${nextBed.block_name}, Room ${nextBed.room_no}, Bed ${nextBed.bed_no}.`,
    previousAllocation
  });
}));

app.get('/api/profile', asyncRoute(async (req, res) => {
  const [[user]] = await pool.execute('SELECT id, name, email, role, onboarding_status, created_at, photo_data, photo_type FROM users WHERE id = ?', [req.user.id]);
  if (req.user.role !== 'student') {
    if (req.user.role !== 'parent_guardian') {
      const card = await ensureCampusCard(req.user.id, cardPrefix(req.user.role));
      await syncCampusIdentifier(req.user.id, req.user.role, card.card_id);
    }
    // Staff onboarding data lives on their own application; expose it once approved.
    const [[application]] = await pool.execute(
      'SELECT program, year_level, previous_school, grade12_score FROM admission_applications WHERE user_id = ?',
      [req.user.id]
    );
    const [[profileExtension]] = await pool.execute(
      'SELECT employee_id FROM user_profile_ext WHERE user_id = ?',
      [req.user.id]
    );
    const complete = user.onboarding_status === 'complete';
    return res.json({
      ...user,
      photo: photoUrl(user),
      student_number: null,
      employee_id: profileExtension?.employee_id || null,
      qualification: complete && application ? application.program : null,
      experience: complete && application ? application.year_level : null,
      graduated_campus: complete && application ? application.previous_school : null,
      cgpa: complete && application ? application.grade12_score : null,
      photo_data: undefined,
      photo_type: undefined
    });
  }
  const [[student]] = await pool.execute(
    'SELECT student_number, program, year_level FROM students WHERE user_id = ?', [req.user.id]
  );
  // Program and year level are only assigned once admission is complete.
  if (user.onboarding_status !== 'complete') {
    return res.json({
      ...user,
      photo: photoUrl(user),
      student_number: student?.student_number ?? null,
      program: null,
      year_level: null,
      photo_data: undefined,
      photo_type: undefined
    });
  }
  res.json({ ...user, ...student, photo: photoUrl(user), photo_data: undefined, photo_type: undefined });
}));

// Any signed-in user can change (or remove) their own profile picture.
// An empty/missing photoData clears it, which restores the initials avatar.
app.post('/api/profile/photo', asyncRoute(async (req, res) => {
  const buffer = decodePhoto(req.body?.photoData);
  const type = buffer ? String(req.body?.photoType || 'image/jpeg') : null;
  await pool.execute(
    'UPDATE users SET photo_data = ?, photo_type = ? WHERE id = ?',
    [buffer, type, req.user.id]
  );
  await writeAudit(req.user.id, 'update', 'user', req.user.id, { field: 'profile_photo', removed: !buffer });
  const [[user]] = await pool.execute('SELECT photo_data, photo_type FROM users WHERE id = ?', [req.user.id]);
  res.json({ photo: photoUrl(user), message: buffer ? 'Profile picture updated.' : 'Profile picture removed.' });
}));

// Any signed-in user can change their own password (except fixed demo accounts).
app.post('/api/profile/password', asyncRoute(async (req, res) => {
  const currentPassword = String(req.body?.currentPassword || '');
  const newPassword = String(req.body?.newPassword || '');
  const confirmPassword = String(req.body?.confirmPassword ?? req.body?.newPassword ?? '');
  const [[user]] = await pool.execute('SELECT id, email, password_hash FROM users WHERE id = ?', [req.user.id]);
  if (!user) throw fail(401, 'Account no longer exists.');
  if (user.email.toLowerCase().endsWith('@campus.test')) {
    throw fail(403, 'Demo accounts use a fixed password and cannot change it.');
  }
  if (!currentPassword || !(await bcrypt.compare(currentPassword, user.password_hash))) {
    throw fail(400, 'Your current password is incorrect.');
  }
  if (newPassword.length < 8 || newPassword.length > 128) {
    throw fail(400, 'New password must be between 8 and 128 characters.');
  }
  if (newPassword !== confirmPassword) throw fail(400, 'New password and confirmation do not match.');
  if (newPassword === currentPassword) throw fail(400, 'Choose a password different from your current one.');
  const passwordHash = await bcrypt.hash(newPassword, 12);
  await pool.execute('UPDATE users SET password_hash = ? WHERE id = ?', [passwordHash, req.user.id]);
  await writeAudit(req.user.id, 'update', 'user', req.user.id, { field: 'password' });
  res.json({ message: 'Password updated. Use it the next time you sign in.' });
}));

app.get('/api/students', allow('registrar', 'department_head', 'academic_advisor'), asyncRoute(async (req, res) => {
  const search = `%${String(req.query.search || '').trim()}%`;
  const limit = Math.min(Number(req.query.limit) || 100, 200);
  const offset = Math.max(Number(req.query.offset) || 0, 0);
  let where = 'WHERE (u.name LIKE ? OR s.student_number LIKE ? OR s.program LIKE ?)';
  const params = [search, search, search];
  if (req.user.role === 'department_head') {
    const [[headDept]] = await pool.execute(
      'SELECT d.id FROM departments d WHERE d.head_user_id = ?',
      [req.user.id]
    );
    if (headDept?.id) {
      where += ' AND s.department_id = ?';
      params.push(headDept.id);
    } else {
      // If no department assigned, return empty set rather than leaking all students
      where += ' AND 0';
    }
  }
  if (req.user.role === 'academic_advisor') {
    where += ' AND (s.advisor_user_id = ? OR EXISTS (SELECT 1 FROM advisor_assignments aa WHERE aa.advisor_user_id = ? AND aa.student_id = s.id AND aa.active = 1))';
    params.push(req.user.id, req.user.id);
  }
  const [students] = await pool.execute(
    `SELECT s.id, u.name, u.email, u.photo_data, u.photo_type, s.student_number, s.program, s.year_level, s.status, s.department_id
     FROM students s JOIN users u ON u.id = s.user_id
     ${where}
     ORDER BY u.name LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  const [[{ total }]] = await pool.execute(
    `SELECT COUNT(*) AS total FROM students s JOIN users u ON u.id = s.user_id ${where}`,
    params
  );
  res.json({ students: students.map((s) => ({
    id: s.id, name: s.name, email: s.email, photo: photoUrl(s),
    student_number: s.student_number, program: s.program, year_level: s.year_level,
    status: s.status, department_id: s.department_id
  })), total, limit, offset });
}));

// Full academic record for one student (Registrar's Office / Department Head).
app.get('/api/students/:id', allow('registrar', 'department_head', 'academic_advisor'), asyncRoute(async (req, res) => {
  if (!validId(req.params.id)) throw fail(400, 'Invalid student.');
  const [[student]] = await pool.execute(
    `SELECT s.id, s.student_number, s.program, s.year_level,
            u.name, u.email, u.created_at, u.photo_data, u.photo_type
     FROM students s JOIN users u ON u.id = s.user_id WHERE s.id = ?`,
    [req.params.id]
  );
  if (!student) throw fail(404, 'Student not found.');
  const [enrollments] = await pool.execute(
    `SELECT c.course_code, c.title, c.credits, sec.semester, sec.section_code,
            e.status, e.grade_score,
            CASE WHEN e.grade_score >= 90 THEN 'A' WHEN e.grade_score >= 80 THEN 'B'
              WHEN e.grade_score >= 70 THEN 'C' WHEN e.grade_score >= 60 THEN 'D'
              WHEN e.grade_score IS NULL THEN NULL ELSE 'F' END AS grade
     FROM enrollments e JOIN sections sec ON sec.id = e.section_id
     JOIN courses c ON c.id = sec.course_id
     WHERE e.student_id = ? ORDER BY sec.semester DESC, c.course_code`,
    [student.id]
  );
  const [[fees]] = await pool.execute(
    'SELECT COALESCE(SUM(balance), 0) AS balance FROM invoices WHERE student_id = ?', [student.id]
  );
  const [[attendance]] = await pool.execute(
    `SELECT COUNT(*) AS total, SUM(a.status IN ('present','late','excused')) AS attended
     FROM attendance a JOIN enrollments e ON e.id = a.enrollment_id WHERE e.student_id = ?`,
    [student.id]
  );
  const [holds] = await pool.execute(
    `SELECT hold_type, reason, active, created_at FROM registration_holds
     WHERE student_id = ? ORDER BY active DESC, created_at DESC`,
    [student.id]
  );
  const [clearances] = await pool.execute(
    'SELECT office, status, note FROM clearances WHERE student_id = ? ORDER BY office', [student.id]
  );
  res.json({
    student: {
      id: student.id, name: student.name, email: student.email, photo: photoUrl(student),
      student_number: student.student_number, program: student.program, year_level: student.year_level,
      member_since: student.created_at
    },
    enrollments,
    outstandingFees: Number(fees.balance),
    attendance: {
      percentage: attendance.total ? Math.round((Number(attendance.attended || 0) / attendance.total) * 100) : null,
      meetings: attendance.total
    },
    holds,
    clearances
  });
}));

app.get('/api/courses', asyncRoute(async (req, res) => {
  const studentId = req.user.role === 'student' ? await getStudentId(req.user.id) : null;
  const enrollmentProjection = studentId
    ? `, (SELECT me.id FROM enrollments me WHERE me.section_id = s.id AND me.student_id = ? AND me.status = 'enrolled' LIMIT 1) AS enrollment_id,
       EXISTS(SELECT 1 FROM enrollments enrolled WHERE enrolled.section_id = s.id AND enrolled.student_id = ? AND enrolled.status = 'enrolled') AS is_enrolled,
       EXISTS(SELECT 1 FROM enrollments completed WHERE completed.section_id = s.id AND completed.student_id = ? AND completed.status = 'completed') AS is_completed`
    : '';
  const [sections] = await pool.execute(
    `SELECT s.id AS section_id, c.id AS course_id, c.course_code, c.title, c.credits, s.section_code,
            s.semester, s.day_of_week, TIME_FORMAT(s.start_time, '%H:%i') AS start_time,
            TIME_FORMAT(s.end_time, '%H:%i') AS end_time, s.room, s.capacity,
            u.name AS instructor,
            (SELECT GROUP_CONCAT(required.course_code ORDER BY required.course_code SEPARATOR ', ')
               FROM prerequisites p JOIN courses required ON required.id = p.required_course_id
              WHERE p.course_id = c.id) AS prerequisites,
            (SELECT COUNT(*) FROM enrollments e WHERE e.section_id = s.id AND e.status = 'enrolled') AS enrolled_count
            ${enrollmentProjection}
     FROM sections s JOIN courses c ON c.id = s.course_id
     LEFT JOIN users u ON u.id = s.instructor_id
     ORDER BY FIELD(s.day_of_week, 'Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'), s.start_time`,
    studentId ? [studentId, studentId, studentId] : []
  );
  res.json({ sections });
}));

// ── Course catalogue & offerings (Registrar's Office / Department Heads) ──
// Instructors available for assignment on the offering form.
app.get('/api/instructors', allow('registrar', 'department_head'), asyncRoute(async (_req, res) => {
  const [instructors] = await pool.execute(
    "SELECT id, name, email FROM users WHERE role = 'instructor' ORDER BY name"
  );
  res.json({ instructors });
}));

// Add a brand-new course to the catalogue.
app.post('/api/courses', allow('registrar', 'department_head'), asyncRoute(async (req, res) => {
  const courseCode = String(req.body.courseCode || '').trim().toUpperCase();
  const title = String(req.body.title || '').trim();
  const credits = Number(req.body.credits);
  if (!/^[A-Z]{2,6}\d{2,4}$/.test(courseCode)) throw fail(400, 'Course code must look like CS101 or BIO101.');
  if (title.length < 3 || title.length > 160) throw fail(400, 'Course title must be between 3 and 160 characters.');
  if (!Number.isInteger(credits) || credits < 1 || credits > 30) throw fail(400, 'Credits must be a whole number from 1 to 30.');
  const [[existing]] = await pool.execute('SELECT id FROM courses WHERE course_code = ?', [courseCode]);
  if (existing) throw fail(409, `${courseCode} is already in the catalogue — pick it from the list instead.`);
  const [result] = await pool.execute(
    'INSERT INTO courses (course_code, title, credits) VALUES (?, ?, ?)', [courseCode, title, credits]
  );
  await writeAudit(req.user.id, 'create_course', 'course', result.insertId, { courseCode });
  res.status(201).json({ message: `${courseCode} added to the catalogue.`, courseId: result.insertId });
}));

// Create a course offering (section) and assign its instructor.
app.post('/api/sections', allow('registrar', 'department_head'), asyncRoute(async (req, res) => {
  const courseId = Number(req.body.courseId);
  if (!validId(courseId)) throw fail(400, 'Choose a course for this offering.');
  const [[course]] = await pool.execute('SELECT id, course_code FROM courses WHERE id = ?', [courseId]);
  if (!course) throw fail(404, 'Course not found in the catalogue.');

  const sectionCode = String(req.body.sectionCode || '').trim().toUpperCase();
  const semester = String(req.body.semester || '').trim();
  const dayOfWeek = String(req.body.dayOfWeek || '').trim();
  const startTime = String(req.body.startTime || '').trim();
  const endTime = String(req.body.endTime || '').trim();
  const room = String(req.body.room || '').trim();
  const capacity = Number(req.body.capacity);

  if (!/^[A-Z0-9]{1,8}$/.test(sectionCode)) throw fail(400, 'Section code must be 1–8 letters or numbers.');
  if (semester.length < 3 || semester.length > 40) throw fail(400, 'Enter a semester such as Fall 2026.');
  if (!['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].includes(dayOfWeek)) {
    throw fail(400, 'Choose a valid class day.');
  }
  const timeRe = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!timeRe.test(startTime) || !timeRe.test(endTime)) throw fail(400, 'Enter valid start and end times (HH:MM).');
  if (startTime >= endTime) throw fail(400, 'The end time must be after the start time.');
  if (room.length < 2 || room.length > 50) throw fail(400, 'Enter a room between 2 and 50 characters.');
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 500) throw fail(400, 'Capacity must be a whole number from 1 to 500.');

  const instructorId = req.body.instructorId ? Number(req.body.instructorId) : null;
  if (instructorId !== null) {
    const [[instructor]] = await pool.execute("SELECT id FROM users WHERE id = ? AND role = 'instructor'", [instructorId]);
    if (!instructor) throw fail(400, 'Choose a valid instructor to assign.');
  }

  const [[duplicate]] = await pool.execute(
    'SELECT id FROM sections WHERE course_id = ? AND section_code = ? AND semester = ?',
    [course.id, sectionCode, semester]
  );
  if (duplicate) throw fail(409, `Section ${sectionCode} of ${course.course_code} already exists in ${semester}.`);

  const [[roomClash]] = await pool.execute(
    `SELECT c.course_code FROM sections s JOIN courses c ON c.id = s.course_id
     WHERE s.semester = ? AND s.day_of_week = ? AND s.room = ?
       AND s.start_time < ? AND s.end_time > ? LIMIT 1`,
    [semester, dayOfWeek, room, endTime, startTime]
  );
  if (roomClash) throw fail(409, `${room} is already booked for ${roomClash.course_code} at that time.`);

  if (instructorId !== null) {
    const [[instructorClash]] = await pool.execute(
      `SELECT c.course_code FROM sections s JOIN courses c ON c.id = s.course_id
       WHERE s.instructor_id = ? AND s.semester = ? AND s.day_of_week = ?
         AND s.start_time < ? AND s.end_time > ? LIMIT 1`,
      [instructorId, semester, dayOfWeek, endTime, startTime]
    );
    if (instructorClash) throw fail(409, `That instructor already teaches ${instructorClash.course_code} at that time.`);
  }

  const [result] = await pool.execute(
    `INSERT INTO sections
       (course_id, section_code, semester, instructor_id, day_of_week, start_time, end_time, room, capacity)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [course.id, sectionCode, semester, instructorId, dayOfWeek, startTime, endTime, room, capacity]
  );
  await writeAudit(req.user.id, 'create_offering', 'section', result.insertId, { courseCode: course.course_code, semester });
  res.status(201).json({ message: `${course.course_code} section ${sectionCode} created for ${semester}.`, sectionId: result.insertId });
}));

app.post('/api/courses/:sectionId/register', allow('student'), asyncRoute(async (req, res) => {
  if (!validId(req.params.sectionId)) throw fail(400, 'Invalid section.');
  const studentId = await getStudentId(req.user.id);
  // Check student status
  const [[stu]] = await pool.execute('SELECT status FROM students WHERE id = ?', [studentId]);
  if (stu?.status && !['active', 'probation'].includes(stu.status)) {
    throw fail(403, `Registration not allowed while student status is ${stu.status}.`);
  }
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [activeHolds] = await connection.execute(
      'SELECT hold_type, reason FROM registration_holds WHERE student_id = ? AND active = 1 LIMIT 5',
      [studentId]
    );
    if (activeHolds.length) {
      throw fail(403, `Registration blocked by ${activeHolds[0].hold_type} hold: ${activeHolds[0].reason}`);
    }
    const [[section]] = await connection.execute(
      'SELECT id, course_id, semester, capacity FROM sections WHERE id = ? FOR UPDATE', [req.params.sectionId]
    );
    if (!section) throw fail(404, 'Course section not found.');
    // Registration window check
    const [[term]] = await connection.execute(
      `SELECT registration_start, registration_end FROM academic_terms WHERE is_current = 1 AND (term_code = ? OR name LIKE CONCAT('%', ?, '%')) ORDER BY id DESC LIMIT 1`,
      [section.semester.split(' ')[0], section.semester.split(' ')[0]]
    );
    if (!term) {
      throw fail(403, 'This course is not part of the active academic term. Contact the Registrar.');
    }
    const now = new Date();
    if (term?.registration_start && now < new Date(term.registration_start)) {
      throw fail(403, 'Registration is not yet open for this term.');
    }
    if (term?.registration_end && now > new Date(term.registration_end)) {
      throw fail(403, 'Registration period has closed for this term. Contact the registrar.');
    }
    const [[existing]] = await connection.execute(
      'SELECT id, status FROM enrollments WHERE student_id = ? AND section_id = ?',
      [studentId, section.id]
    );
    if (existing?.status === 'enrolled') throw fail(409, 'You are already registered for this section.');
    if (existing?.status === 'completed') throw fail(409, 'You have already completed this section.');
    const [[sameCourse]] = await connection.execute(
      `SELECT e.id FROM enrollments e JOIN sections s ON s.id = e.section_id
       WHERE e.student_id = ? AND s.course_id = ? AND s.semester = ? AND e.status = 'enrolled' LIMIT 1`,
      [studentId, section.course_id, section.semester]
    );
    if (sameCourse) throw fail(409, 'You are already enrolled in another section of this course.');
    const [[count]] = await connection.execute(
      "SELECT COUNT(*) AS count FROM enrollments WHERE section_id = ? AND status = 'enrolled'",
      [section.id]
    );
    if (count.count >= section.capacity) throw fail(409, 'This section is full.');
    const [[conflict]] = await connection.execute(
      `SELECT c.course_code FROM enrollments e
       JOIN sections current_section ON current_section.id = e.section_id
       JOIN sections candidate ON candidate.id = ?
       JOIN courses c ON c.id = current_section.course_id
       WHERE e.student_id = ? AND e.status = 'enrolled'
         AND current_section.semester = candidate.semester
         AND current_section.day_of_week = candidate.day_of_week
         AND current_section.start_time < candidate.end_time
         AND current_section.end_time > candidate.start_time LIMIT 1`,
      [section.id, studentId]
    );
    if (conflict) throw fail(409, `Schedule conflict with ${conflict.course_code}.`);

    // Prerequisites: the catalogue's required courses must already be passed. We pull
    // both sides and let the shared rule decide, so the same logic can be reused and
    // unit-tested outside the database.
    const [requiredCourses] = await connection.execute(
      `SELECT required.course_code FROM prerequisites p
         JOIN courses required ON required.id = p.required_course_id
        WHERE p.course_id = ?`,
      [section.course_id]
    );
    const [passedCourses] = await connection.execute(
      `SELECT DISTINCT c.course_code FROM enrollments passed
         JOIN sections passed_section ON passed_section.id = passed.section_id
         JOIN courses c ON c.id = passed_section.course_id
        WHERE passed.student_id = ? AND passed.status = 'completed' AND passed.grade_score >= ?`,
      [studentId, PASS_MARK]
    );
    const gaps = prerequisiteGaps(
      requiredCourses.map((row) => row.course_code),
      passedCourses.map((row) => row.course_code)
    );
    if (gaps.length) {
      throw fail(409, `Prerequisite not met — you must pass ${gaps.join(', ')} first.`);
    }

    // Credit ceiling: the term limit applies unless an overload request was approved.
    const [[termCredits]] = await connection.execute(
      `SELECT COALESCE(SUM(c.credits), 0) AS total FROM enrollments e
         JOIN sections held ON held.id = e.section_id
         JOIN courses c ON c.id = held.course_id
        WHERE e.student_id = ? AND e.status = 'enrolled' AND held.semester = ?`,
      [studentId, section.semester]
    );
    const [[candidateCourse]] = await connection.execute(
      'SELECT credits FROM courses WHERE id = ?', [section.course_id]
    );
    const [[overload]] = await connection.execute(
      `SELECT id FROM campus_workflows
        WHERE module_key = 'student-requests' AND category = 'overload'
          AND student_id = ? AND status IN ('approved', 'completed') LIMIT 1`,
      [studentId]
    );
    const projectedCredits = Number(termCredits.total) + Number(candidateCourse?.credits || 0);
    if (exceedsCreditLimit(termCredits.total, candidateCourse?.credits, Boolean(overload))) {
      throw fail(409, `This would bring ${section.semester} to ${projectedCredits} credits — the limit is ${MAX_SEMESTER_CREDITS}. Submit an "Overload" request and get it approved to register for more.`);
    }

    if (existing) {
      await connection.execute(
        "UPDATE enrollments SET status = 'enrolled', grade_score = NULL, registered_at = CURRENT_TIMESTAMP WHERE id = ?",
        [existing.id]
      );
    } else {
      await connection.execute(
        'INSERT INTO enrollments (student_id, section_id) VALUES (?, ?)', [studentId, section.id]
      );
    }
    await connection.commit();
    await writeAudit(req.user.id, 'register_course', 'section', section.id);
    await notifyUser(req.user.id, 'registration', 'Course registration successful', `You registered for ${section.semester}.`);
    res.status(201).json({ message: 'Course registered successfully.' });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

app.delete('/api/enrollments/:id', allow('student'), asyncRoute(async (req, res) => {
  if (!validId(req.params.id)) throw fail(400, 'Invalid enrollment.');
  const studentId = await getStudentId(req.user.id);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [[enrollment]] = await connection.execute(
      `SELECT e.id, s.semester, c.course_code FROM enrollments e JOIN sections s ON s.id = e.section_id
       JOIN courses c ON c.id = s.course_id
       WHERE e.id = ? AND e.student_id = ? AND e.status = 'enrolled' AND e.grade_score IS NULL FOR UPDATE`,
      [req.params.id, studentId]
    );
    if (!enrollment) throw fail(404, 'Active enrollment not found or it can no longer be dropped.');
    const [[term]] = await connection.execute(
      `SELECT add_drop_end, withdrawal_end FROM academic_terms WHERE is_current = 1 AND (term_code = ? OR name LIKE CONCAT('%', ?, '%')) ORDER BY id DESC LIMIT 1`,
      [enrollment.semester.split(' ')[0], enrollment.semester.split(' ')[0]]
    );
    const now = new Date();
    if (term?.add_drop_end && now > new Date(term.add_drop_end)) {
      if (term?.withdrawal_end && now <= new Date(term.withdrawal_end)) {
        await connection.execute(
          "UPDATE enrollments SET status = 'dropped' WHERE id = ?",
          [enrollment.id]
        );
        await writeAudit(req.user.id, 'withdraw_course', 'enrollment', enrollment.id);
        await connection.commit();
        await notifyUser(req.user.id, 'registration', 'Course withdrawal recorded', `${enrollment.course_code} has been recorded as withdrawn (W).`);
        return res.json({ message: 'Course withdrawn (W). Withdrawal recorded.' });
      }
      throw fail(403, 'Add/drop and withdrawal deadlines have passed. Contact the registrar/department head for approval.');
    }
    const [result] = await connection.execute(
      "UPDATE enrollments SET status = 'dropped' WHERE id = ?",
      [enrollment.id]
    );
    await connection.commit();
    if (!result.affectedRows) throw fail(404, 'Active enrollment not found or it can no longer be dropped.');
    await writeAudit(req.user.id, 'drop_course', 'enrollment', req.params.id);
    await notifyUser(req.user.id, 'registration', 'Course dropped', `${enrollment.course_code} was dropped from your schedule.`);
    res.json({ message: 'Course dropped.' });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

app.get('/api/timetable', allow('student', 'instructor'), asyncRoute(async (req, res) => {
  if (req.user.role === 'instructor') {
    const [rows] = await pool.execute(
      `SELECT s.id AS enrollment_id, c.course_code, c.title, c.credits, s.section_code,
              s.day_of_week, TIME_FORMAT(s.start_time, '%H:%i') AS start_time,
              TIME_FORMAT(s.end_time, '%H:%i') AS end_time, s.room, u.name AS instructor
       FROM sections s JOIN courses c ON c.id = s.course_id
       LEFT JOIN users u ON u.id = s.instructor_id
       WHERE s.instructor_id = ?
       ORDER BY FIELD(s.day_of_week, 'Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'), s.start_time`,
      [req.user.id]
    );
    return res.json({ timetable: rows });
  }
  const studentId = await getStudentId(req.user.id);
  const [rows] = await pool.execute(
    `SELECT e.id AS enrollment_id, c.course_code, c.title, c.credits, s.section_code,
            s.day_of_week, TIME_FORMAT(s.start_time, '%H:%i') AS start_time,
            TIME_FORMAT(s.end_time, '%H:%i') AS end_time, s.room, u.name AS instructor
     FROM enrollments e JOIN sections s ON s.id = e.section_id
     JOIN courses c ON c.id = s.course_id LEFT JOIN users u ON u.id = s.instructor_id
     WHERE e.student_id = ? AND e.status = 'enrolled'
     ORDER BY FIELD(s.day_of_week, 'Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'), s.start_time`,
    [studentId]
  );
  res.json({ timetable: rows });
}));

app.get('/api/grades', allow('student'), asyncRoute(async (req, res) => {
  const studentId = await getStudentId(req.user.id);
  const [grades] = await pool.execute(
    `SELECT c.course_code, c.title, c.credits, e.grade_score,
            CASE WHEN e.grade_score IS NULL THEN 'In progress'
              WHEN e.grade_score >= 90 THEN 'A' WHEN e.grade_score >= 80 THEN 'B'
              WHEN e.grade_score >= 70 THEN 'C' WHEN e.grade_score >= 60 THEN 'D' ELSE 'F' END AS grade,
            s.semester
     FROM enrollments e JOIN sections s ON s.id = e.section_id
     JOIN courses c ON c.id = s.course_id
     WHERE e.student_id = ? AND e.status IN ('enrolled','completed')
     ORDER BY s.semester DESC, c.course_code`,
    [studentId]
  );
  const gradePoints = { A: 4, B: 3, C: 2, D: 1, F: 0 };
  const completed = grades.filter((item) => item.grade_score !== null);
  const credits = completed.reduce((sum, item) => sum + item.credits, 0);
  const gpa = credits
    ? completed.reduce((sum, item) => sum + gradePoints[item.grade] * item.credits, 0) / credits
    : 0;
  res.json({ grades, gpa: Number(gpa.toFixed(2)), creditsCompleted: credits });
}));

app.get('/api/attendance', allow('student'), asyncRoute(async (req, res) => {
  const studentId = await getStudentId(req.user.id);
  const [records] = await pool.execute(
    `SELECT c.course_code, c.title, a.class_date, a.status
     FROM attendance a JOIN enrollments e ON e.id = a.enrollment_id
     JOIN sections s ON s.id = e.section_id JOIN courses c ON c.id = s.course_id
     WHERE e.student_id = ? ORDER BY a.class_date DESC LIMIT 100`,
    [studentId]
  );
  res.json({ records });
}));

app.get('/api/instructor/sections', allow('instructor'), asyncRoute(async (req, res) => {
  const [sections] = await pool.execute(
    `SELECT s.id AS section_id, c.course_code, c.title, c.credits, s.section_code, s.semester,
            s.day_of_week, TIME_FORMAT(s.start_time, '%H:%i') AS start_time,
            TIME_FORMAT(s.end_time, '%H:%i') AS end_time, s.room,
            (SELECT COUNT(*) FROM enrollments e WHERE e.section_id = s.id AND e.status = 'enrolled') AS enrolled_count
     FROM sections s JOIN courses c ON c.id = s.course_id WHERE s.instructor_id = ? ORDER BY s.day_of_week`,
    [req.user.id]
  );
  res.json({ sections });
}));

app.get('/api/instructor/sections/:sectionId/roster', allow('instructor'), asyncRoute(async (req, res) => {
  if (!validId(req.params.sectionId)) throw fail(400, 'Invalid section.');
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date || ''))
    ? String(req.query.date)
    : new Date().toISOString().slice(0, 10);
  const [[section]] = await pool.execute(
    'SELECT id FROM sections WHERE id = ? AND instructor_id = ?', [req.params.sectionId, req.user.id]
  );
  if (!section) throw fail(404, 'Section not found.');
  await finalizeDueAttendanceSessions();
  const [students] = await pool.execute(
    `SELECT e.id AS enrollment_id, s.student_number, u.name, e.grade_score,
            a.status AS attendance_status, a.source AS attendance_source, a.scanned_at,
            sl.scanned_at AS entry_at
     FROM enrollments e
     JOIN students s ON s.id = e.student_id
     JOIN users u ON u.id = s.user_id
     LEFT JOIN attendance a ON a.enrollment_id = e.id AND a.class_date = ?
     LEFT JOIN attendance_scan_logs sl ON sl.section_id = e.section_id AND sl.student_id = e.student_id AND sl.scanned_date = ?
     WHERE e.section_id = ? AND e.status = 'enrolled' ORDER BY u.name`,
    [date, date, section.id]
  );
  const [[scanCount]] = await pool.execute(
    'SELECT COUNT(*) AS count FROM attendance_scan_logs WHERE section_id = ? AND scanned_date = ?',
    [section.id, date]
  );
  const [[session]] = await pool.execute(
    `SELECT s.id, DATE_FORMAT(s.session_date, '%Y-%m-%d') AS session_date, s.started_at,
            s.late_after_minutes, s.auto_close_at, s.closed_at, s.status,
            sec.day_of_week, TIME_FORMAT(sec.start_time, '%H:%i') AS start_time
     FROM attendance_sessions s JOIN sections sec ON sec.id = s.section_id
     WHERE s.section_id = ? AND s.session_date = ?`,
    [section.id, date]
  );
  res.json({ students, session: session || null, date, scannedCount: Number(scanCount.count) });
}));

app.post('/api/instructor/sections/:sectionId/attendance', allow('instructor'), asyncRoute(async (req, res) => {
  const { date, records } = req.body;
  if (!validId(req.params.sectionId) || !/^\d{4}-\d{2}-\d{2}$/.test(String(date)) || !Array.isArray(records) || !records.length) {
    throw fail(400, 'A valid date and attendance records are required.');
  }
  if (records.length > 100 || records.some((record) =>
    !validId(record.enrollmentId) || !['present', 'absent', 'late', 'excused'].includes(record.status)
  )) throw fail(400, 'Attendance records contain invalid values.');
  const [[section]] = await pool.execute(
    'SELECT id FROM sections WHERE id = ? AND instructor_id = ?', [req.params.sectionId, req.user.id]
  );
  if (!section) throw fail(404, 'Section not found.');
  const ids = records.map((record) => Number(record.enrollmentId));
  const [owned] = await pool.query(
    `SELECT id FROM enrollments WHERE section_id = ? AND status = 'enrolled' AND id IN (${ids.map(() => '?').join(',')})`,
    [section.id, ...ids]
  );
  if (owned.length !== new Set(ids).size) throw fail(400, 'One or more students do not belong to this section.');
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    for (const record of records) {
      await connection.execute(
        `INSERT INTO attendance (enrollment_id, class_date, status) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE status = VALUES(status)`,
        [record.enrollmentId, date, record.status]
      );
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  await writeAudit(req.user.id, 'record_attendance', 'section', section.id, { date, count: records.length });
  const absentIds = records.filter((record) => record.status === 'absent').map((record) => Number(record.enrollmentId));
  if (absentIds.length) {
    const [absentStudents] = await pool.query(
      `SELECT DISTINCT student_id FROM enrollments WHERE id IN (${absentIds.map(() => '?').join(',')})`,
      absentIds
    );
    for (const student of absentStudents) {
      await notifyStudent(student.student_id, 'attendance', 'Attendance marked absent', `You were marked absent for class on ${date}.`);
    }
  }
  res.json({ message: 'Attendance saved.' });
}));

// Instructor activates automatic attendance for one class meeting.
app.post('/api/instructor/sections/:sectionId/attendance-session', allow('instructor'), asyncRoute(async (req, res) => {
  if (!validId(req.params.sectionId)) throw fail(400, 'Invalid section.');
  const [[section]] = await pool.execute(
    `SELECT s.id, s.day_of_week, TIME_FORMAT(s.end_time, '%H:%i') AS end_time
     FROM sections s WHERE s.id = ? AND s.instructor_id = ?`,
    [req.params.sectionId, req.user.id]
  );
  if (!section) throw fail(404, 'Section not found.');

  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body?.date || ''))
    ? String(req.body.date)
    : new Date().toISOString().slice(0, 10);
  const requested = Number(req.body?.lateAfterMinutes);
  const lateAfter = Number.isFinite(requested) ? Math.min(Math.max(Math.round(requested), 0), 120) : 10;

  await finalizeDueAttendanceSessions();
  const [[existing]] = await pool.execute(
    'SELECT id, status FROM attendance_sessions WHERE section_id = ? AND session_date = ?',
    [section.id, date]
  );
  if (existing && existing.status === 'open') {
    throw fail(409, 'Attendance is already active for this section.');
  }

  const start = new Date();
  // Close at the scheduled end of the class; otherwise allow a 3-hour window.
  let closeAt = new Date(start.getTime() + 3 * 60 * 60 * 1000);
  if (section.day_of_week === weekdayName(date)) {
    const scheduled = new Date(`${date}T${section.end_time}:00`);
    if (scheduled > start) closeAt = scheduled;
  }
  const graceEnds = new Date(start.getTime() + lateAfter * 60 * 1000);
  if (closeAt <= graceEnds) closeAt = new Date(graceEnds.getTime() + 15 * 60 * 1000);

  await pool.execute(
    `INSERT INTO attendance_sessions
       (section_id, session_date, started_at, started_by, late_after_minutes, auto_close_at, status, closed_at)
     VALUES (?, ?, ?, ?, ?, ?, 'open', NULL)
     ON DUPLICATE KEY UPDATE started_at = VALUES(started_at), started_by = VALUES(started_by),
       late_after_minutes = VALUES(late_after_minutes), auto_close_at = VALUES(auto_close_at),
       status = 'open', closed_at = NULL`,
    [section.id, date, mysqlDateTime(start), req.user.id, lateAfter, mysqlDateTime(closeAt)]
  );
  const [[session]] = await pool.execute(
    `SELECT s.id, DATE_FORMAT(s.session_date, '%Y-%m-%d') AS session_date, s.started_at,
            s.late_after_minutes, s.auto_close_at, s.status,
            sec.day_of_week, TIME_FORMAT(sec.start_time, '%H:%i') AS start_time
     FROM attendance_sessions s JOIN sections sec ON sec.id = s.section_id
     WHERE s.section_id = ? AND s.session_date = ?`,
    [section.id, date]
  );
  // Backfill any scan logs recorded at the wall before attendance was activated.
  if (session) {
    const graceEnd = attendanceGraceEnd({
      startedAt: session.started_at, sessionDate: session.session_date, dayOfWeek: session.day_of_week,
      startTime: session.start_time, lateAfterMinutes: session.late_after_minutes
    });
    const [logs] = await pool.execute(
      `SELECT sl.id, sl.student_id, sl.enrollment_id, sl.scanned_at
       FROM attendance_scan_logs sl
       LEFT JOIN attendance a ON a.enrollment_id = sl.enrollment_id AND a.class_date = ?
       WHERE sl.section_id = ? AND DATE(sl.scanned_at) = ? AND a.id IS NULL`,
      [date, section.id, date]
    );
    for (const log of logs) {
      const scanTime = new Date(log.scanned_at).getTime();
      const status = Number.isFinite(scanTime) && scanTime <= graceEnd ? 'present' : 'late';
      if (log.enrollment_id) {
        await pool.execute(
          `INSERT INTO attendance (enrollment_id, class_date, status, source, scanned_at)
           VALUES (?, ?, ?, 'scan', ?)
           ON DUPLICATE KEY UPDATE status = VALUES(status), source = 'scan', scanned_at = COALESCE(scanned_at, VALUES(scanned_at))`,
          [log.enrollment_id, date, status, log.scanned_at]
        );
      }
      await pool.execute(
        'UPDATE attendance_scan_logs SET session_id = ? WHERE id = ?',
        [session.id, log.id]
      );
    }
  }
  await writeAudit(req.user.id, 'start_attendance', 'section', section.id, { date });
  res.status(201).json({ message: 'Attendance is active. Students can scan their ID at the class-entry scanner.', session });
}));

// Instructor ends attendance — anyone who never scanned is marked absent.
app.post('/api/instructor/attendance-sessions/:sessionId/close', allow('instructor'), asyncRoute(async (req, res) => {
  if (!validId(req.params.sessionId)) throw fail(400, 'Invalid attendance session.');
  const [[session]] = await pool.execute(
    `SELECT s.id, s.section_id, DATE_FORMAT(s.session_date, '%Y-%m-%d') AS session_date, s.status
     FROM attendance_sessions s JOIN sections sec ON sec.id = s.section_id
     WHERE s.id = ? AND sec.instructor_id = ?`,
    [req.params.sessionId, req.user.id]
  );
  if (!session) throw fail(404, 'Attendance session not found.');
  if (session.status === 'closed') throw fail(409, 'This attendance session has already ended.');
  await finalizeAttendanceSession(session);
  const [[counts]] = await pool.execute(
    `SELECT SUM(a.status = 'present') AS present, SUM(a.status = 'late') AS late,
            SUM(a.status = 'absent') AS absent, SUM(a.status = 'excused') AS excused
     FROM attendance a JOIN enrollments e ON e.id = a.enrollment_id
     WHERE e.section_id = ? AND a.class_date = ?`,
    [session.section_id, session.session_date]
  );
  await writeAudit(req.user.id, 'close_attendance', 'section', session.section_id, { date: session.session_date });
  res.json({
    message: 'Attendance finalised. Students who never scanned were marked absent.',
    counts: {
      present: Number(counts.present || 0), late: Number(counts.late || 0),
      absent: Number(counts.absent || 0), excused: Number(counts.excused || 0)
    }
  });
}));

// The class-entry scanner (wall device) is always active. Every scan is
// recorded with its exact time; when attendance is activated, those scans
// are matched to the session to determine present/late.
app.get('/api/attendance/kiosk', asyncRoute(async (req, res) => {
  await finalizeDueAttendanceSessions();
  const [sessions] = await pool.execute(
    `SELECT s.id, sec.id AS section_id, DATE_FORMAT(s.session_date, '%Y-%m-%d') AS session_date,
            s.started_at, s.late_after_minutes, s.auto_close_at,
            c.course_code, c.title, sec.section_code, sec.room, sec.semester,
            sec.day_of_week, TIME_FORMAT(sec.start_time, '%H:%i') AS start_time,
            TIME_FORMAT(sec.end_time, '%H:%i') AS end_time, u.name AS instructor_name,
            (SELECT COUNT(*) FROM enrollments e WHERE e.section_id = sec.id AND e.status = 'enrolled') AS enrolled_count,
            (SELECT COUNT(*) FROM attendance_scan_logs asl WHERE asl.section_id = sec.id AND DATE(asl.scanned_at) = s.session_date) AS scanned_count
     FROM attendance_sessions s
     JOIN sections sec ON sec.id = s.section_id
     JOIN courses c ON c.id = sec.course_id
     LEFT JOIN users u ON u.id = sec.instructor_id
     WHERE s.status = 'open'
     ORDER BY s.started_at DESC`
  );
  // Also include any sections that are currently in session in the timetable
  // but don't yet have an attendance session started (so the wall stays active).
  const [upcoming] = await pool.execute(
    `SELECT sec.id, c.course_code, c.title, sec.section_code, sec.room, sec.semester,
            sec.day_of_week, TIME_FORMAT(sec.start_time, '%H:%i') AS start_time,
            TIME_FORMAT(sec.end_time, '%H:%i') AS end_time, u.name AS instructor_name,
            (SELECT COUNT(*) FROM enrollments e WHERE e.section_id = sec.id AND e.status = 'enrolled') AS enrolled_count,
            (SELECT COUNT(*) FROM attendance_scan_logs asl WHERE asl.section_id = sec.id AND DATE(asl.scanned_at) = CURDATE()) AS scanned_count
     FROM sections sec
     JOIN courses c ON c.id = sec.course_id
     LEFT JOIN users u ON u.id = sec.instructor_id
     WHERE NOT EXISTS (
       SELECT 1 FROM attendance_sessions s
       WHERE s.section_id = sec.id AND s.session_date = CURDATE() AND s.status = 'open'
     )
     ORDER BY (sec.day_of_week = DAYNAME(CURDATE())) DESC, sec.start_time
     LIMIT 30`
  );
  const today = new Date().toISOString().slice(0, 10);
  const mappedSessions = sessions.map((row) => ({
    ...row,
    section_id: Number(row.section_id),
    late_after_minutes: Number(row.late_after_minutes),
    enrolled_count: Number(row.enrolled_count),
    scanned_count: Number(row.scanned_count),
    entryType: 'active-session'
  }));
  const mappedUpcoming = upcoming.map((row) => ({
    id: null,
    section_id: row.id,
    session_date: today,
    started_at: null,
    late_after_minutes: 10,
    auto_close_at: null,
    course_code: row.course_code,
    title: row.title,
    section_code: row.section_code,
    room: row.room,
    semester: row.semester,
    day_of_week: row.day_of_week,
    start_time: row.start_time,
    end_time: row.end_time,
    instructor_name: row.instructor_name,
    enrolled_count: Number(row.enrolled_count),
    scanned_count: Number(row.scanned_count),
    entryType: 'pre-session'
  }));
  const combined = [...mappedSessions, ...mappedUpcoming.filter((u) => !mappedSessions.some((s) => s.section_id === u.section_id))];
  res.json({ sessions: combined });
}));

// A student scans their digital ID at the class-entry scanner.
app.post('/api/attendance/kiosk/scan', asyncRoute(async (req, res) => {
  const code = String(req.body?.code || '').trim();
  const sessionId = req.body?.sessionId || null;
  if (!code) throw fail(400, 'Scan or type a digital ID.');
  if (sessionId && !validId(sessionId)) throw fail(400, 'Choose the class that is taking attendance.');
  if (sessionId === '') throw fail(400, 'Choose the class that is taking attendance.');

  await finalizeDueAttendanceSessions();
  let session = null;
  if (sessionId) {
    const [[s]] = await pool.execute(
      `SELECT s.id, s.section_id, s.started_at, s.late_after_minutes, s.status,
              DATE_FORMAT(s.session_date, '%Y-%m-%d') AS session_date,
              c.course_code, sec.section_code,
              sec.day_of_week, TIME_FORMAT(sec.start_time, '%H:%i') AS start_time
       FROM attendance_sessions s
       JOIN sections sec ON sec.id = s.section_id
       JOIN courses c ON c.id = sec.course_id
       WHERE s.id = ?`,
      [sessionId]
    );
    session = s || null;
  }
  if (!session && sessionId) throw fail(404, 'This class-entry session was not found.');
  if (session && session.status !== 'open') throw fail(409, 'Attendance for this class has ended.');

  const userId = await resolveScannedCard(code);
  if (!userId) throw fail(404, 'This card was not recognised. Please scan it again.');
  const card = await getCampusCard(userId);
  if (card && card.status !== 'active') {
    throw fail(401, 'This ID was reported lost. Visit the Registrar or IT Office for a replacement.');
  }

  const [[student]] = await pool.execute(
    `SELECT s.id, s.student_number, u.name, u.photo_data, u.photo_type, u.id AS user_id
     FROM students s JOIN users u ON u.id = s.user_id WHERE s.user_id = ?`,
    [userId]
  );
  if (!student) throw fail(404, 'This card does not belong to a student.');

  // The class being entered is the open session's section, or — when attendance
  // hasn't been activated yet — the section the student picked on the wall device.
  let sectionId = session ? session.section_id : null;
  if (!sectionId && req.body?.sectionId && validId(req.body.sectionId)) sectionId = req.body.sectionId;
  if (!sectionId) throw fail(400, 'Choose the class that is taking attendance.');

  const [[secRow]] = await pool.execute(
    `SELECT sec.id, c.course_code, sec.section_code
     FROM sections sec JOIN courses c ON c.id = sec.course_id WHERE sec.id = ?`,
    [sectionId]
  );
  if (!secRow) throw fail(404, 'Section not found.');
  sectionId = secRow.id;

  const [[enrollment]] = await pool.execute(
    "SELECT id FROM enrollments WHERE student_id = ? AND section_id = ? AND status = 'enrolled'",
    [student.id, sectionId]
  );
  if (!enrollment) throw fail(404, 'This student is not enrolled in this class.');

  const now = new Date();
  const todayDate = now.toISOString().slice(0, 10);
  // If an attendance session is now open for this section+today, use it to determine status.
  const [[openSess]] = await pool.execute(
    `SELECT s.id, s.started_at, s.late_after_minutes, sec.day_of_week,
            TIME_FORMAT(sec.start_time, '%H:%i') AS start_time
     FROM attendance_sessions s JOIN sections sec ON sec.id = s.section_id
     WHERE s.section_id = ? AND s.session_date = ? AND s.status = 'open'`,
    [sectionId, todayDate]
  );
  // Determine auto status if there's an open session; otherwise, no status is
  // assigned yet — the entry time is recorded in the scan log for later matching.
  let autoStatus = null;
  let finalStatus = null;
  let already = false;
  if (openSess) {
    const graceEnd = attendanceGraceEnd({
      startedAt: openSess.started_at, sessionDate: todayDate, dayOfWeek: openSess.day_of_week,
      startTime: openSess.start_time, lateAfterMinutes: openSess.late_after_minutes
    });
    autoStatus = now.getTime() <= graceEnd ? 'present' : 'late';
    const [[existing]] = await pool.execute(
      'SELECT status, scanned_at FROM attendance WHERE enrollment_id = ? AND class_date = ?',
      [enrollment.id, todayDate]
    );
    already = Boolean(existing && existing.status !== 'absent');
    finalStatus = already ? existing.status : autoStatus;
    if (!already) {
      await pool.execute(
        `INSERT INTO attendance (enrollment_id, class_date, status, source, scanned_at)
         VALUES (?, ?, ?, 'scan', NOW())
         ON DUPLICATE KEY UPDATE status = VALUES(status), source = 'scan', scanned_at = NOW()`,
        [enrollment.id, todayDate, autoStatus]
      );
    }
    await pool.execute(
      `INSERT INTO attendance_scan_logs (section_id, student_id, enrollment_id, session_id, scanned_at, scanned_by, source)
       VALUES (?, ?, ?, ?, NOW(), ?, 'scan')
       ON DUPLICATE KEY UPDATE session_id = COALESCE(session_id, VALUES(session_id)), scanned_at = COALESCE(scanned_at, VALUES(scanned_at))`,
      [sectionId, student.id, enrollment.id, openSess.id, req.user?.id || null]
    );
    await writeAudit(req.user?.id || null, 'scan_attendance', 'section', sectionId,
      { student: student.student_number, status: autoStatus });
  } else {
    // No session yet: record the wall entry with the correct time. This is used
    // to determine present/late when the instructor activates attendance.
    await pool.execute(
      `INSERT INTO attendance_scan_logs (section_id, student_id, enrollment_id, scanned_at, scanned_by, source)
       VALUES (?, ?, ?, NOW(), ?, 'scan')
       ON DUPLICATE KEY UPDATE enrollment_id = COALESCE(enrollment_id, VALUES(enrollment_id)), scanned_at = COALESCE(scanned_at, VALUES(scanned_at)), scanned_by = COALESCE(scanned_by, VALUES(scanned_by))`,
      [sectionId, student.id, enrollment.id, req.user?.id || null]
    );
    // Also check if attendance was already assigned for some reason.
    const [[existing]] = await pool.execute(
      'SELECT status FROM attendance WHERE enrollment_id = ? AND class_date = ?',
      [enrollment.id, todayDate]
    );
    if (existing && existing.status !== 'absent') { already = true; finalStatus = existing.status; }
    else { already = false; finalStatus = null; }
  }

  const [[counts]] = await pool.execute(
    `SELECT COUNT(*) AS scanned FROM attendance_scan_logs WHERE section_id = ? AND DATE(scanned_at) = ?`,
    [sectionId, todayDate]
  );
  res.json({
    student: {
      name: student.name, student_number: student.student_number,
      photo: photoUrl(student)
    },
    status: finalStatus,
    alreadyRecorded: already,
    course: `${secRow.course_code} · Section ${secRow.section_code}`,
    scannedCount: Number(counts.scanned),
    recordedAt: new Date().toISOString(),
    message: already
      ? `${student.name} was already recorded as ${finalStatus}.`
      : (finalStatus
          ? `${student.name} marked ${finalStatus}.`
          : `${student.name} recorded at the class entry. Attendance will be marked when the instructor starts attendance.`)
  });
}));

app.put('/api/instructor/enrollments/:enrollmentId/grade', allow('instructor'), asyncRoute(async (req, res) => {
  const score = Number(req.body.score);
  if (!validId(req.params.enrollmentId) || !Number.isFinite(score) || score < 0 || score > 100) {
    throw fail(400, 'Enter a grade from 0 to 100.');
  }
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [[existing]] = await connection.execute(
      `SELECT e.grade_score, e.status, e.student_id, c.course_code
         FROM enrollments e JOIN sections s ON s.id = e.section_id
         JOIN courses c ON c.id = s.course_id
       WHERE e.id = ? AND s.instructor_id = ? FOR UPDATE`,
      [req.params.enrollmentId, req.user.id]
    );
    if (!existing) throw fail(404, 'Enrollment not found in your classes.');
    if (existing.status === 'dropped') throw fail(400, 'Cannot grade a dropped enrollment.');
    // Grade lock: once a grade has been submitted and the term is closed/released, lock changes.
    // We also prevent changing grades after release flag is set.
    const [[term]] = await connection.execute(
      `SELECT at.grades_released, at.grade_submission_end FROM academic_terms at
         JOIN sections s ON 1=1 JOIN enrollments e ON e.section_id = s.id AND e.id = ?
       ORDER BY at.is_current DESC, at.id DESC LIMIT 1`,
      [req.params.enrollmentId]
    );
    if (existing.grade_score !== null && term?.grades_released) {
      throw fail(403, 'Grades have been released for this term. Changes require registrar approval.');
    }
    if (existing.grade_score !== null && term?.grade_submission_end && new Date() > new Date(term.grade_submission_end)) {
      throw fail(403, 'Grade submission deadline has passed. Contact the registrar to request a grade change.');
    }
    await connection.execute(
      `UPDATE enrollments SET grade_score = ?, status = 'completed' WHERE id = ?`,
      [score, req.params.enrollmentId]
    );
    await connection.execute(
      `INSERT INTO grade_change_audit (enrollment_id, changed_by, old_score, new_score, old_status, new_status, reason)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [req.params.enrollmentId, req.user.id, existing.grade_score, score, existing.status, 'completed', req.body.reason || null]
    );
    await connection.commit();
    await writeAudit(req.user.id, 'submit_grade', 'enrollment', req.params.enrollmentId, { score });
    await notifyStudent(existing.student_id, 'grade', 'Course grade updated', `${existing.course_code} grade recorded: ${score}%.`);
    res.json({ message: 'Grade saved.' });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

// Invoice creation and management (Finance)
app.post('/api/fees/invoices', allow('finance', 'registrar'), asyncRoute(async (req, res) => {
  const studentId = Number(req.body.studentId);
  const description = String(req.body.description || '').trim();
  const amount = Number(req.body.amount);
  const dueDate = String(req.body.dueDate || '');
  if (!validId(studentId)) throw fail(400, 'Choose a valid student.');
  if (description.length < 3) throw fail(400, 'Description is required.');
  if (!Number.isFinite(amount) || amount <= 0) throw fail(400, 'Enter a valid amount.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) throw fail(400, 'Enter a valid due date.');
  const [[student]] = await pool.execute('SELECT id FROM students WHERE id = ?', [studentId]);
  if (!student) throw fail(404, 'Student not found.');
  const [result] = await pool.execute(
    'INSERT INTO invoices (student_id, description, amount, balance, due_date) VALUES (?, ?, ?, ?, ?)',
    [studentId, description, amount, amount, dueDate]
  );
  await notifyStudent(studentId, 'invoice', 'New fee invoice', `${description}: ${amount.toFixed(2)} is due by ${dueDate}.`);
  await writeAudit(req.user.id, 'create_invoice', 'invoice', result.insertId, { studentId, amount });
  res.status(201).json({ message: 'Invoice created.', invoiceId: result.insertId });
}));

app.post('/api/fees/invoices/bulk', allow('finance'), asyncRoute(async (req, res) => {
  const { program, yearLevel, description, amount, dueDate } = req.body;
  if (description.length < 3) throw fail(400, 'Description is required.');
  if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) throw fail(400, 'Enter a valid amount.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) throw fail(400, 'Enter a valid due date.');
  let where = 'WHERE 1=1';
  const params = [];
  if (program) { where += ' AND s.program = ?'; params.push(program); }
  if (yearLevel) { where += ' AND s.year_level = ?'; params.push(yearLevel); }
  const [students] = await pool.execute(`SELECT id FROM students s ${where}`, params);
  if (!students.length) throw fail(404, 'No students match the criteria.');
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    for (const st of students) {
      await connection.execute(
        'INSERT INTO invoices (student_id, description, amount, balance, due_date) VALUES (?, ?, ?, ?, ?)',
        [st.id, description, amount, amount, dueDate]
      );
    }
    await connection.commit();
    await writeAudit(req.user.id, 'bulk_invoice', 'invoice', 0, { count: students.length, amount });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  for (const student of students) {
    await notifyStudent(student.id, 'invoice', 'New fee invoice', `${description}: ${Number(amount).toFixed(2)} is due by ${dueDate}.`);
  }
  res.status(201).json({ message: `Created ${students.length} invoices.` });
}));

app.post('/api/fees/:invoiceId/discount', allow('finance'), asyncRoute(async (req, res) => {
  if (!validId(req.params.invoiceId)) throw fail(400, 'Invalid invoice.');
  const amount = Number(req.body.amount);
  const reason = String(req.body.reason || '').trim();
  if (!Number.isFinite(amount) || amount <= 0) throw fail(400, 'Enter a valid discount amount.');
  if (reason.length < 3) throw fail(400, 'Reason is required.');
  const [[invoice]] = await pool.execute('SELECT id, student_id, balance FROM invoices WHERE id = ?', [req.params.invoiceId]);
  if (!invoice) throw fail(404, 'Invoice not found.');
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute(
      'INSERT INTO discounts_scholarships (student_id, type, amount, reason, applied_by) VALUES (?, ?, ?, ?, ?)',
      [invoice.student_id, 'discount', amount, reason, req.user.id]
    );
    await connection.execute(
      'UPDATE invoices SET balance = GREATEST(balance - ?, 0) WHERE id = ?',
      [amount, invoice.id]
    );
    await connection.commit();
    await notifyStudent(invoice.student_id, 'payment', 'Discount applied', `A discount of ${amount.toFixed(2)} was applied to your invoice.`);
    await writeAudit(req.user.id, 'apply_discount', 'invoice', invoice.id, { amount });
    res.json({ message: 'Discount applied.' });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

app.post('/api/fees/:invoiceId/refund', allow('finance'), asyncRoute(async (req, res) => {
  if (!validId(req.params.invoiceId)) throw fail(400, 'Invalid invoice.');
  const amount = Number(req.body.amount);
  const reason = String(req.body.reason || '').trim();
  if (!Number.isFinite(amount) || amount <= 0) throw fail(400, 'Enter a valid refund amount.');
  if (reason.length < 3) throw fail(400, 'Reason is required.');
  const [[invoice]] = await pool.execute('SELECT id, student_id FROM invoices WHERE id = ?', [req.params.invoiceId]);
  if (!invoice) throw fail(404, 'Invoice not found.');
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute(
      'INSERT INTO refunds (invoice_id, amount, reason, processed_by) VALUES (?, ?, ?, ?)',
      [invoice.id, amount, reason, req.user.id]
    );
    await connection.execute(
      'UPDATE invoices SET balance = balance + ? WHERE id = ?',
      [amount, invoice.id]
    );
    await connection.commit();
    await notifyStudent(invoice.student_id, 'payment', 'Refund recorded', `A refund of ${amount.toFixed(2)} was recorded for your invoice.`);
    await writeAudit(req.user.id, 'issue_refund', 'invoice', invoice.id, { amount });
    res.json({ message: 'Refund recorded.' });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

app.get('/api/fees', allow('student', 'finance', 'registrar'), asyncRoute(async (req, res) => {
  let query = `SELECT i.id, i.description, i.amount, i.balance, i.due_date,
      CASE WHEN i.balance = 0 THEN 'paid' WHEN i.balance < i.amount THEN 'partial' ELSE 'due' END AS status,
      s.student_number, u.name AS student_name
    FROM invoices i JOIN students s ON s.id = i.student_id JOIN users u ON u.id = s.user_id`;
  const params = [];
  if (req.user.role === 'student') {
    query += ' WHERE i.student_id = ?';
    params.push(await getStudentId(req.user.id));
  }
  query += ' ORDER BY i.due_date';
  const [invoices] = await pool.execute(query, params);
  res.json({ invoices });
}));

app.post('/api/fees/:invoiceId/pay', allow('student', 'finance'), asyncRoute(async (req, res) => {
  if (!validId(req.params.invoiceId)) throw fail(400, 'Invalid invoice.');
  const amount = Number(req.body.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000) throw fail(400, 'Enter a valid payment amount.');
  const connection = await pool.getConnection();
  let invoice;
  try {
    await connection.beginTransaction();
    const [rows] = req.user.role === 'student'
      ? await connection.execute(
        `SELECT i.id, i.balance, i.student_id FROM invoices i JOIN students s ON s.id = i.student_id
         WHERE i.id = ? AND s.user_id = ? FOR UPDATE`,
        [req.params.invoiceId, req.user.id]
      )
      : await connection.execute('SELECT id, balance, student_id FROM invoices WHERE id = ? FOR UPDATE', [req.params.invoiceId]);
    invoice = rows[0];
    if (!invoice) throw fail(404, 'Invoice not found.');
    if (amount > Number(invoice.balance)) throw fail(400, 'Payment cannot exceed the outstanding balance.');
    const reference = `PAY-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
    await connection.execute(
      'INSERT INTO payments (invoice_id, amount, reference_code) VALUES (?, ?, ?)',
      [invoice.id, amount, reference]
    );
    await connection.execute('UPDATE invoices SET balance = balance - ? WHERE id = ?', [amount, invoice.id]);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  await writeAudit(req.user.id, 'record_payment', 'invoice', invoice.id, { amount });
  await notifyStudent(invoice.student_id, 'payment', 'Payment recorded', `A payment of ${amount.toFixed(2)} was recorded for your invoice.`);
  res.status(201).json({ message: 'Payment recorded successfully.' });
}));

app.get('/api/clearance', allow('student', 'registrar', 'finance', 'department_head', 'library', 'dormitory', 'laboratory_property'), asyncRoute(async (req, res) => {
  let query = `SELECT cl.id, cl.office, cl.status, cl.note, cl.updated_at,
      s.student_number, u.name AS student_name FROM clearances cl
      JOIN students s ON s.id = cl.student_id JOIN users u ON u.id = s.user_id`;
  const params = [];
  if (req.user.role === 'student') {
    query += ' WHERE cl.student_id = ?';
    params.push(await getStudentId(req.user.id));
  } else if (req.query.studentId && validId(req.query.studentId)) {
    query += ' WHERE cl.student_id = ?';
    params.push(req.query.studentId);
  }
  query += " ORDER BY u.name, FIELD(cl.office,'library','finance','dormitory','laboratory','department')";
  const [items] = await pool.execute(query, params);
  res.json({ clearances: items });
}));

app.put('/api/clearance/:id', allow('registrar', 'finance', 'department_head', 'library', 'dormitory', 'laboratory_property'), asyncRoute(async (req, res) => {
  if (!validId(req.params.id) || !['pending', 'cleared', 'hold'].includes(req.body.status)) {
    throw fail(400, 'Choose a valid clearance status.');
  }
  if (req.body.note !== undefined && typeof req.body.note !== 'string') {
    throw fail(400, 'Clearance note must be text.');
  }
  const note = String(req.body.note || '').trim().slice(0, 255) || null;
  const [[record]] = await pool.execute('SELECT office, student_id, status FROM clearances WHERE id = ?', [req.params.id]);
  if (!record) throw fail(404, 'Clearance record not found.');
  const permittedOffice = {
    finance: 'finance',
    department_head: 'department',
    library: 'library',
    dormitory: 'dormitory',
    laboratory_property: 'laboratory'
  }[req.user.role];
  if (permittedOffice && record.office !== permittedOffice) {
    throw fail(403, 'You can only update clearance records for your office.');
  }
  const [result] = await pool.execute(
    'UPDATE clearances SET status = ?, note = ? WHERE id = ?',
    [req.body.status, note, req.params.id]
  );
  if (!result.affectedRows) throw fail(404, 'Clearance record not found.');
  await writeAudit(req.user.id, 'update_clearance', 'clearance', req.params.id, { status: req.body.status });
  if (record.status !== req.body.status) {
    await notifyStudent(record.student_id, 'clearance', 'Clearance status updated', `${record.office} clearance is now ${req.body.status}.${note ? ` Note: ${note}` : ''}`);
  }
  res.json({ message: 'Clearance updated.' });
}));

async function getCampusCard(userId) {
  const [[card]] = await pool.execute(
    'SELECT user_id, card_id, status, printed_at, lost_reported_at, reissued_at, approved_by FROM campus_id_cards WHERE user_id = ?',
    [userId]
  );
  return card || null;
}

// Campus card IDs are also the canonical student and staff identifiers.
const cardPrefix = (role) => (role === 'student' ? 'STU' : 'STF');

async function syncCampusIdentifier(userId, role, cardId) {
  if (role === 'student') {
    await pool.execute('UPDATE students SET student_number = ? WHERE user_id = ?', [cardId, userId]);
    await pool.execute(
      "UPDATE admission_applications SET student_number = ? WHERE user_id = ? AND status = 'approved'",
      [cardId, userId]
    );
  } else if (role !== 'parent_guardian') {
    await pool.execute(
      `INSERT INTO user_profile_ext (user_id, employee_id) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE employee_id = VALUES(employee_id)`,
      [userId, cardId]
    );
  }
}

app.get('/api/student-id', asyncRoute(async (req, res) => {
  const role = req.user.role;
  let profile;
  let studentNumber = null;
  let program = null;
  let yearLevel = null;
  let qualification = null;
  let cgpa = null;
  let uses = ['campus-entry'];

  if (role === 'student') {
    const [[row]] = await pool.execute(
      `SELECT u.name, u.email, u.photo_data, u.photo_type, s.student_number, s.program, s.year_level
       FROM users u JOIN students s ON s.user_id = u.id WHERE u.id = ?`,
      [req.user.id]
    );
    if (!row) throw fail(404, 'Student profile not found.');
    profile = row;
    studentNumber = row.student_number;
    program = row.program;
    yearLevel = row.year_level;
    uses = ['campus-entry', 'library', 'cafeteria', 'exams'];
  } else {
    const [[row]] = await pool.execute(
      'SELECT id, name, email, role, photo_data, photo_type FROM users WHERE id = ?', [req.user.id]
    );
    if (!row) throw fail(404, 'Account not found.');
    profile = row;
    // Staff details come from their approved admission application.
    const [[app]] = await pool.execute(
      `SELECT program, year_level, previous_school, grade12_score
       FROM admission_applications WHERE user_id = ? AND status = 'approved'`,
      [req.user.id]
    );
    qualification = app?.program || null;
    cgpa = app?.grade12_score === undefined ? null : app?.grade12_score;
  }

  // Create the card only if the user has none. The helper serialises concurrent
  // callers, so a double request cannot burn a number from the sequence.
  let card = await getCampusCard(req.user.id);
  if (!card) {
    card = await ensureCampusCard(req.user.id, cardPrefix(role));
  }
  await syncCampusIdentifier(req.user.id, role, card.card_id);
  if (role === 'student') studentNumber = card.card_id;

  const token = jwt.sign(
    { typ: 'campus_id', uid: req.user.id, role, sid: studentNumber },
    jwtSecret,
    { expiresIn: '12h' }
  );
  const verifyPath = `/api/student-id/verify?token=${encodeURIComponent(token)}`;
  res.json({
    name: profile.name,
    email: profile.email,
    role,
    roleLabel: roleDefinitions[role]?.label || role,
    student_number: studentNumber,
    employee_id: role !== 'student' && role !== 'parent_guardian' ? card.card_id : null,
    program: program || roleDefinitions[role]?.label || role,
    year_level: yearLevel,
    qualification,
    cgpa,
    photo: photoUrl(profile),
    cardId: card.card_id,
    status: card.status,
    printed: !!card.printed_at,
    printedAt: card.printed_at || null,
    lostReportedAt: card.lost_reported_at || null,
    reissuedAt: card.reissued_at || null,
    canPrint: card.status === 'active' && !card.printed_at,
    canReportLost: card.status === 'active',
    validUntil: new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString(),
    verifyPath,
    qrPayload: token,
    uses
  });
}));

app.post('/api/student-id/print', asyncRoute(async (req, res) => {
  const card = await getCampusCard(req.user.id);
  if (!card) throw fail(404, 'Campus ID not found.');
  if (card.status !== 'active') throw fail(409, 'This ID was reported lost. Complete the reissue process first.');
  if (card.printed_at) throw fail(409, 'This ID has already been printed once. Contact the Registrar or IT Office to reissue a replacement.');
  await pool.execute(
    'UPDATE campus_id_cards SET printed_at = CURRENT_TIMESTAMP WHERE user_id = ?',
    [req.user.id]
  );
  await writeAudit(req.user.id, 'print_campus_id', 'campus_id_card', req.user.id);
  res.json({ message: 'ID marked as printed.' });
}));

app.post('/api/student-id/report-lost', asyncRoute(async (req, res) => {
  const card = await getCampusCard(req.user.id);
  if (!card) throw fail(404, 'Campus ID not found.');
  if (card.status !== 'active') throw fail(409, 'This ID is already marked as lost.');
  await pool.execute(
    'UPDATE campus_id_cards SET status = \'lost\', lost_reported_at = CURRENT_TIMESTAMP WHERE user_id = ?',
    [req.user.id]
  );
  await writeAudit(req.user.id, 'report_lost_campus_id', 'campus_id_card', req.user.id);
  res.json({ message: 'ID reported lost. The Registrar or IT Office will process a replacement.' });
}));

app.get('/api/student-id/lost-reports', allow('registrar', 'it_administrator', 'university_executive'), asyncRoute(async (req, res) => {
  const [reports] = await pool.execute(
    `SELECT c.user_id, c.card_id, c.status, c.lost_reported_at,
            u.name, u.email, u.role, u.photo_data, u.photo_type
     FROM campus_id_cards c JOIN users u ON u.id = c.user_id
     WHERE c.status = 'lost'
     ORDER BY c.lost_reported_at DESC LIMIT 200`
  );
  res.json({
    reports: reports.map((item) => {
      const { photo_data, photo_type, ...rest } = item;
      return { ...rest, photo: photoUrl({ photo_data, photo_type }) };
    })
  });
}));

app.post('/api/student-id/reissue', allow('registrar', 'it_administrator'), asyncRoute(async (req, res) => {
  const userId = Number(req.body.userId);
  const cardId = String(req.body.cardId || '').trim();
  if (!Number.isInteger(userId) && !cardId) throw fail(400, 'Provide a userId or cardId to reissue.');
  const [[card]] = cardId
    ? await pool.execute('SELECT user_id FROM campus_id_cards WHERE card_id = ?', [cardId])
    : await pool.execute('SELECT user_id FROM campus_id_cards WHERE user_id = ?', [userId]);
  if (!card) throw fail(404, 'Campus ID not found.');
  const targetUserId = card.user_id;
  await pool.execute(
    `UPDATE campus_id_cards
     SET status = 'active', printed_at = NULL, lost_reported_at = NULL,
         reissued_at = CURRENT_TIMESTAMP, approved_by = ?
     WHERE user_id = ?`,
    [req.user.id, targetUserId]
  );
  await writeAudit(req.user.id, 'reissue_campus_id', 'campus_id_card', targetUserId);
  res.json({ message: 'Replacement ID enabled. The holder may print it once.' });
}));

app.get('/api/admissions/application', allow(...onboardingRoles), asyncRoute(async (req, res) => {
  const [[application]] = await pool.execute(
    'SELECT * FROM admission_applications WHERE user_id = ?', [req.user.id]
  );
  if (!application) return res.json({ application: null, role: req.user.role });
  res.json({
    role: req.user.role,
    application: {
      ...application,
      password_hash: undefined,
      hasPassword: Boolean(application.password_hash),
      documentData: application.document_data ? application.document_data.toString('base64') : null,
      photoData: application.photo_data ? application.photo_data.toString('base64') : null,
      photo_data: undefined,
      photo_type: undefined
    }
  });
}));

app.post('/api/admissions/application', allow(...onboardingRoles), asyncRoute(async (req, res) => {
  const staff = usesStaffFields(req.user.role);
  const score = admissionScoreConfig(req.user.role);
  const fullName = String(req.body.fullName || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const program = String(req.body.program || '').trim();
  if (!fullName || !program) {
    throw fail(400, `Full name and ${staff ? 'qualification' : 'program'} are required.`);
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw fail(400, 'Enter a valid email address — you will sign in with it.');
  }
  const grade12Score = req.body.grade12Score === undefined || req.body.grade12Score === ''
    ? null
    : Number(req.body.grade12Score);
  if (grade12Score !== null && (!Number.isFinite(grade12Score) || grade12Score < 0 || grade12Score > score.max)) {
    throw fail(400, `${score.label} must be between 0 and ${score.max}.`);
  }
  const documentData = decodeDocument(req.body.documentData);
  const photoData = decodePhoto(req.body.photoData);
  const photoType = photoData ? (String(req.body.photoType || 'image/jpeg').slice(0, 80)) : null;
  const password = String(req.body.password || '');
  if (password && password.length < 8) throw fail(400, 'Password must be at least 8 characters.');
  const [[existing]] = await pool.execute(
    'SELECT status, password_hash FROM admission_applications WHERE user_id = ?', [req.user.id]
  );
  if (existing && existing.status !== 'draft') {
    throw fail(409, 'This application has already been submitted for review.');
  }
  const passwordHash = password ? await bcrypt.hash(password, 12) : (existing?.password_hash || null);
  const defaultYear = staff ? '' : '1';
  const yearLevel = String(req.body.yearLevel ?? defaultYear).trim() || defaultYear;
  await pool.execute(
    `INSERT INTO admission_applications
       (full_name, email, password_hash, phone, date_of_birth, gender, program, year_level,
        previous_school, grade12_score, document_name, document_type, document_size,
        document_data, photo_data, photo_type, user_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       full_name = VALUES(full_name), email = VALUES(email),
       password_hash = VALUES(password_hash), phone = VALUES(phone),
       date_of_birth = VALUES(date_of_birth), gender = VALUES(gender),
       program = VALUES(program), year_level = VALUES(year_level),
       previous_school = VALUES(previous_school), grade12_score = VALUES(grade12_score),
       document_name = VALUES(document_name), document_type = VALUES(document_type),
       document_size = VALUES(document_size), document_data = VALUES(document_data),
       photo_data = COALESCE(VALUES(photo_data), photo_data),
       photo_type = COALESCE(VALUES(photo_type), photo_type)`,
    [
      fullName, email, passwordHash,
      String(req.body.phone || '').trim() || null,
      String(req.body.dateOfBirth || '').trim() || null,
      String(req.body.gender || '').trim() || null,
      program, yearLevel,
      String(req.body.previousSchool || '').trim() || null,
      grade12Score,
      String(req.body.documentName || '').trim() || null,
      String(req.body.documentType || '').trim() || null,
      Number(req.body.documentSize) || null,
      documentData,
      photoData,
      photoType,
      req.user.id
    ]
  );
  // Reflect the captured picture on the account immediately (My profile / digital ID).
  if (photoData) {
    await pool.execute(
      'UPDATE users SET photo_data = ?, photo_type = ? WHERE id = ?',
      [photoData, photoType, req.user.id]
    );
  }
  res.json({ message: 'Application saved as draft.' });
}));

app.post('/api/admissions/application/submit', allow(...onboardingRoles), asyncRoute(async (req, res) => {
  const role = req.user.role;
  const score = admissionScoreConfig(role);
  const [[application]] = await pool.execute(
    'SELECT status, full_name, email, grade12_score, document_name, password_hash, photo_data, photo_type FROM admission_applications WHERE user_id = ?',
    [req.user.id]
  );
  if (!application) throw fail(404, 'Save your application before submitting.');
  if (application.status !== 'draft') throw fail(409, 'This application has already been submitted.');
  if (application.grade12_score === null && !application.document_name) {
    throw fail(400, `Complete every field with your ${score.label}, or upload your ${score.document}, before submitting.`);
  }
  if (!application.password_hash) {
    throw fail(400, 'Set the password you will use to sign in before submitting.');
  }
  const email = String(application.email || '').trim().toLowerCase();
  if (!email) throw fail(400, 'Enter the email address you will sign in with.');
  // Every applicant gets their own account, so the email must be brand new.
  const [[existingUser]] = await pool.execute('SELECT id FROM users WHERE email = ?', [email]);
  if (existingUser) {
    throw fail(409, 'That email is already registered. Please use a different email for your own account.');
  }
  const [created] = await pool.execute(
    "INSERT INTO users (name, email, password_hash, role, onboarding_status) VALUES (?, ?, ?, ?, 'incomplete')",
    [application.full_name || email, email, application.password_hash, role]
  );
  const newUserId = created.insertId;
  // Carry profile photo to the new applicant account.
  if (application.photo_data) {
    await pool.execute(
      'UPDATE users SET photo_data = ?, photo_type = ? WHERE id = ?',
      [application.photo_data, application.photo_type, newUserId]
    );
  }
  // Move the application from the shared demo entry to the applicant's own account.
  await pool.execute(
    "UPDATE admission_applications SET user_id = ?, status = 'submitted' WHERE user_id = ?",
    [newUserId, req.user.id]
  );
  await writeAudit(newUserId, 'submit_admission', 'admission_application', newUserId);
  await notifyRole('admissions_officer', 'admission', 'Application ready for review', `${application.full_name || email} submitted a ${role.replaceAll('_', ' ')} application.`);
  res.json({
    message: `Application submitted. Your own account was created — sign in with ${email} and the password you chose.`,
    email
  });
}));

app.get('/api/admissions/applications', allow('admissions_officer'), asyncRoute(async (req, res) => {
  const [applications] = await pool.execute(
    `SELECT a.user_id, u.role AS applicant_role, a.full_name, a.email, a.phone, a.program, a.year_level,
            a.previous_school, a.grade12_score, a.document_name, a.document_type,
            a.document_size, a.status, a.student_number, a.review_note, a.created_at, a.updated_at,
            a.photo_data, a.photo_type
     FROM admission_applications a
     JOIN users u ON u.id = a.user_id
     ORDER BY FIELD(a.status,'submitted','draft','approved','rejected'), a.created_at DESC
     LIMIT 200`
  );
  res.json({
    applications: applications.map((item) => {
      const { photo_data, photo_type, ...rest } = item;
      return { ...rest, photo: photoUrl({ photo_data, photo_type }) };
    })
  });
}));

// Let the Admissions Officer open/download the document an applicant uploaded.
app.get('/api/admissions/applications/:userId/document', allow('admissions_officer'), asyncRoute(async (req, res) => {
  if (!validId(req.params.userId)) throw fail(400, 'Invalid applicant.');
  const [[application]] = await pool.execute(
    `SELECT a.document_name, a.document_type, a.document_size, a.document_data, a.full_name
     FROM admission_applications a WHERE a.user_id = ?`,
    [req.params.userId]
  );
  if (!application) throw fail(404, 'Application not found.');
  if (!application.document_data) throw fail(404, 'This applicant did not upload a document.');
  res.json({
    name: application.document_name || 'application-document',
    type: application.document_type || 'application/octet-stream',
    size: application.document_size,
    applicant: application.full_name,
    data: application.document_data.toString('base64')
  });
}));

app.post('/api/admissions/applications/:userId/approve', allow('admissions_officer'), asyncRoute(async (req, res) => {
  const userId = Number(req.params.userId);
  if (!Number.isInteger(userId) || userId <= 0) throw fail(400, 'Invalid application.');
  const [[application]] = await pool.execute(
    'SELECT * FROM admission_applications WHERE user_id = ?', [userId]
  );
  if (!application) throw fail(404, 'Application not found.');
  if (application.status === 'approved') throw fail(409, 'This application is already approved.');
  const [[applicant]] = await pool.execute('SELECT id, role FROM users WHERE id = ?', [userId]);
  if (!applicant) throw fail(404, 'Applicant account not found.');
  const note = String(req.body.note || '').trim() || null;

  if (applicant.role !== 'student') {
    // Staff onboarding: no student record — just activate the account and its card.
    await pool.execute('UPDATE users SET name = ? WHERE id = ?', [application.full_name || '', userId]);
    const card = await ensureCampusCard(userId, cardPrefix(applicant.role));
    await syncCampusIdentifier(userId, applicant.role, card.card_id);
    await pool.execute(
      "UPDATE campus_id_cards SET status = 'active', printed_at = NULL WHERE user_id = ?",
      [userId]
    );
    await pool.execute(
      `UPDATE admission_applications
       SET status = 'approved', review_note = ?, reviewed_by = ?
       WHERE user_id = ?`,
      [note, req.user.id, userId]
    );
    await pool.execute("UPDATE users SET onboarding_status = 'complete' WHERE id = ?", [userId]);
    // Ensure the captured profile photo is on the approved account.
    if (application.photo_data) {
      await pool.execute('UPDATE users SET photo_data = ?, photo_type = ? WHERE id = ?', [application.photo_data, application.photo_type, userId]);
    }
    await writeAudit(req.user.id, 'approve_admission', 'admission_application', userId);
    await notifyUser(userId, 'admission', 'Application approved', 'Your application is approved. Your campus account and digital ID are now active.');
    return res.json({ message: 'Application approved. The account and digital ID are now active.', studentNumber: null });
  }

  const campusCard = await ensureCampusCard(userId, cardPrefix('student'));
  const studentNumber = campusCard.card_id;
  const [[existingStudent]] = await pool.execute(
    'SELECT id FROM students WHERE user_id = ?', [userId]
  );
  if (existingStudent) {
    await pool.execute(
      'UPDATE students SET student_number = ?, program = ?, year_level = ? WHERE user_id = ?',
      [studentNumber, application.program, application.year_level, userId]
    );
  } else {
    await pool.execute(
      'INSERT INTO students (user_id, student_number, program, year_level) VALUES (?, ?, ?, ?)',
      [userId, studentNumber, application.program, application.year_level]
    );
  }
  await syncCampusIdentifier(userId, 'student', studentNumber);
  await pool.execute(
    "UPDATE campus_id_cards SET status = 'active', printed_at = NULL WHERE user_id = ?",
    [userId]
  );
  await pool.execute(
    `UPDATE admission_applications
     SET status = 'approved', student_number = ?, review_note = ?, reviewed_by = ?
     WHERE user_id = ?`,
    [studentNumber, note, req.user.id, userId]
  );
  // Store the submitted application data on the student's own account so the digital ID reflects it.
  await pool.execute('UPDATE users SET name = ? WHERE id = ?', [application.full_name || '', userId]);
  await pool.execute(
    "UPDATE users SET onboarding_status = 'complete' WHERE id = ?",
    [userId]
  );
  // Ensure the captured profile photo is on the approved account.
  if (application.photo_data) {
    await pool.execute('UPDATE users SET photo_data = ?, photo_type = ? WHERE id = ?', [application.photo_data, application.photo_type, userId]);
  }
  await writeAudit(req.user.id, 'approve_admission', 'admission_application', userId, { studentNumber });
  await notifyUser(userId, 'admission', 'Application approved', `Your application is approved. Your student number is ${studentNumber}; your campus account and digital ID are now active.`);
  res.json({ message: 'Admission approved. Student record and digital ID are now active.', studentNumber });
}));

app.post('/api/admissions/applications/:userId/reject', allow('admissions_officer'), asyncRoute(async (req, res) => {
  const userId = Number(req.params.userId);
  if (!Number.isInteger(userId) || userId <= 0) throw fail(400, 'Invalid application.');
  const [[application]] = await pool.execute(
    'SELECT user_id FROM admission_applications WHERE user_id = ?', [userId]
  );
  if (!application) throw fail(404, 'Application not found.');
  await pool.execute(
    `UPDATE admission_applications
     SET status = 'rejected', review_note = ?, reviewed_by = ?
     WHERE user_id = ?`,
    [String(req.body.note || '').trim() || null, req.user.id, userId]
  );
  await writeAudit(req.user.id, 'reject_admission', 'admission_application', userId);
  await notifyUser(userId, 'admission', 'Application decision updated', `Your application was rejected.${String(req.body.note || '').trim() ? ` Reason: ${String(req.body.note).trim().slice(0, 700)}` : ' Contact the Admissions Office for more information.'}`);
  res.json({ message: 'Application rejected.' });
}));

app.get('/api/student-id/verify', asyncRoute(async (req, res) => {
  const token = String(req.query.token || '');
  if (!token) throw fail(400, 'Verification token is required.');
  let payload;
  try {
    payload = jwt.verify(token, jwtSecret);
  } catch {
    throw fail(401, 'This ID code is invalid or expired.');
  }
  if (payload.typ !== 'campus_id' || !payload.uid) throw fail(401, 'This ID code is invalid.');

  const [[user]] = await pool.execute(
    'SELECT id, name, email, role FROM users WHERE id = ?', [payload.uid]
  );
  if (!user) throw fail(404, 'Account not found for this ID.');

  const card = await getCampusCard(user.id);
  const isStudent = user.role === 'student' || payload.role === 'student';
  let student = null;
  if (isStudent && payload.sid) {
    const [[row]] = await pool.execute(
      `SELECT s.id, s.student_number, s.program, s.year_level, u.name, u.email
       FROM students s JOIN users u ON u.id = s.user_id WHERE s.student_number = ?`,
      [payload.sid]
    );
    if (row) {
      student = row;
    } else {
      const [[currentStudent]] = await pool.execute(
        `SELECT s.id, s.student_number, s.program, s.year_level, u.name, u.email
           FROM students s JOIN users u ON u.id = s.user_id WHERE s.user_id = ?`,
        [user.id]
      );
      student = currentStudent || null;
    }
  } else if (isStudent && !payload.sid) {
    const [[row]] = await pool.execute(
      `SELECT s.id, s.student_number, s.program, s.year_level, u.name, u.email
       FROM students s JOIN users u ON u.id = s.user_id WHERE s.user_id = ?`,
      [user.id]
    );
    student = row || null;
  }

  const studentId = student?.id || null;
  const location = ['campus-entry', 'library', 'cafeteria', 'exam', 'other'].includes(req.query.location)
    ? req.query.location
    : 'campus-entry';

  if (card && card.status === 'active' && studentId) {
    await pool.execute(
      'INSERT INTO id_scan_logs (student_id, location, scanned_by) VALUES (?, ?, ?)',
      [studentId, location, req.user?.id || null]
    );
  }

  const active = card ? card.status === 'active' : true;
  res.json({
    valid: active,
    status: card ? card.status : 'active',
    reason: active ? null : 'This ID was reported lost. A replacement must be issued by the Registrar or IT Office.',
    printed: card ? !!card.printed_at : false,
    account: {
      name: user.name,
      email: user.email,
      role: user.role,
      roleLabel: roleDefinitions[user.role]?.label || user.role
    },
    student: student ? {
      name: student.name,
      student_number: student.student_number,
      program: student.program,
      year_level: student.year_level
    } : null,
    cardId: card ? card.card_id : null,
    uses: isStudent ? ['campus-entry', 'library', 'cafeteria', 'exams'] : ['campus-entry'],
    location,
    scannedAt: new Date().toISOString()
  });
}));

app.get('/api/degree-audit', allow('student', 'academic_advisor', 'registrar'), asyncRoute(async (req, res) => {
  let studentId;
  if (req.user.role === 'student') {
    studentId = await getStudentId(req.user.id);
  } else if (req.query.studentNumber) {
    const [[row]] = await pool.execute(
      'SELECT id FROM students WHERE student_number = ?', [String(req.query.studentNumber).trim()]
    );
    if (!row) throw fail(404, 'Student not found.');
    studentId = row.id;
  } else {
    throw fail(400, 'Provide a studentNumber to audit.');
  }
  const [[student]] = await pool.execute(
    `SELECT s.program, s.year_level, s.student_number, u.name
     FROM students s JOIN users u ON u.id = s.user_id WHERE s.id = ?`,
    [studentId]
  );
  const [requirements] = await pool.execute(
    `SELECT dr.requirement_group, c.course_code, c.title, c.credits,
            (SELECT e.grade_score FROM enrollments e JOIN sections sec ON sec.id = e.section_id
             WHERE e.student_id = ? AND sec.course_id = c.id AND e.status IN ('enrolled','completed')
             ORDER BY e.status = 'completed' DESC LIMIT 1) AS grade_score,
            (SELECT e.status FROM enrollments e JOIN sections sec ON sec.id = e.section_id
             WHERE e.student_id = ? AND sec.course_id = c.id AND e.status IN ('enrolled','completed')
             ORDER BY e.status = 'completed' DESC LIMIT 1) AS enrollment_status
     FROM degree_requirements dr JOIN courses c ON c.id = dr.course_id
     WHERE dr.program = ? ORDER BY dr.requirement_group, c.course_code`,
    [studentId, studentId, student.program]
  );
  const completed = requirements.filter((item) => item.grade_score !== null && Number(item.grade_score) >= 60);
  const inProgress = requirements.filter((item) => item.enrollment_status === 'enrolled' && item.grade_score === null);
  const remaining = requirements.filter((item) => !item.enrollment_status);
  const requiredCredits = requirements.reduce((sum, item) => sum + item.credits, 0);
  const earnedCredits = completed.reduce((sum, item) => sum + item.credits, 0);
  res.json({
    student,
    progress: {
      requiredCourses: requirements.length,
      completedCourses: completed.length,
      inProgressCourses: inProgress.length,
      remainingCourses: remaining.length,
      requiredCredits,
      earnedCredits,
      percentComplete: requiredCredits ? Math.round((earnedCredits / requiredCredits) * 100) : 0
    },
    requirements: requirements.map((item) => ({
      ...item,
      state: item.grade_score !== null && Number(item.grade_score) >= 60
        ? 'completed'
        : item.enrollment_status === 'enrolled' ? 'in_progress' : 'remaining'
    }))
  });
}));

/* ── Academic transcript ─────────────────────────────────────────
   The transcript is assembled from the student's graded enrollments and grouped
   by semester. A student may open their own; the Registrar, Department Head and
   Academic Advisor may open any student's by student number. The document is
   stamped "official" once the student's transcript request has been completed
   (staff always see the official version). Download/print is done client-side
   via the browser's print dialog, which offers "Save as PDF". */
const TRANSCRIPT_GRADE_POINTS = { A: 4, B: 3, C: 2, D: 1, F: 0 };
const SEMESTER_SEASON_RANK = { Spring: 1, Summer: 2, Fall: 3 };

// Order semester labels chronologically (newest first) instead of alphabetically,
// so "Fall 2026" sorts after "Spring 2026".
function semesterOrder(label) {
  const match = /^([A-Za-z]+)\s+(\d{4})$/.exec(String(label || '').trim());
  if (!match) return 0;
  return Number(match[2]) * 10 + (SEMESTER_SEASON_RANK[match[1]] || 0);
}

function transcriptGrade(score) {
  if (score === null || score === undefined) return null;
  const value = Number(score);
  if (value >= 90) return 'A';
  if (value >= 80) return 'B';
  if (value >= 70) return 'C';
  if (value >= 60) return 'D';
  return 'F';
}

async function buildTranscript(studentId) {
  const [[student]] = await pool.execute(
    `SELECT s.id, s.student_number, s.program, s.year_level,
            u.id AS user_id, u.name, u.email, u.photo_data, u.photo_type
     FROM students s JOIN users u ON u.id = s.user_id WHERE s.id = ?`,
    [studentId]
  );
  if (!student) throw fail(404, 'Student not found.');

  const [rows] = await pool.execute(
    `SELECT c.course_code, c.title, c.credits, e.grade_score, s.semester
     FROM enrollments e JOIN sections s ON s.id = e.section_id
     JOIN courses c ON c.id = s.course_id
     WHERE e.student_id = ? AND e.status IN ('enrolled','completed')
     ORDER BY s.semester DESC, c.course_code`,
    [studentId]
  );

  const terms = [];
  const bySemester = new Map();
  for (const row of rows) {
    if (!bySemester.has(row.semester)) {
      const term = { semester: row.semester, courses: [], credits: 0, qualityPoints: 0 };
      bySemester.set(row.semester, term);
      terms.push(term);
    }
    const term = bySemester.get(row.semester);
    const grade = transcriptGrade(row.grade_score);
    const credits = Number(row.credits) || 0;
    term.courses.push({
      course_code: row.course_code,
      title: row.title,
      credits,
      score: row.grade_score === null ? null : Number(row.grade_score),
      grade,
      points: grade ? TRANSCRIPT_GRADE_POINTS[grade] : null
    });
    if (row.grade_score !== null) {
      term.credits += credits;
      term.qualityPoints += (TRANSCRIPT_GRADE_POINTS[grade] || 0) * credits;
    }
  }

  let totalCredits = 0;
  let qualityPoints = 0;
  terms.sort((a, b) => semesterOrder(b.semester) - semesterOrder(a.semester));
  for (const term of terms) {
    term.gpa = term.credits ? Number((term.qualityPoints / term.credits).toFixed(2)) : null;
    totalCredits += term.credits;
    qualityPoints += term.qualityPoints;
    delete term.qualityPoints;
  }
  const gpa = totalCredits ? Number((qualityPoints / totalCredits).toFixed(2)) : 0;

  const [[request]] = await pool.execute(
    `SELECT status FROM campus_workflows
     WHERE module_key = 'student-requests' AND category = 'transcript' AND student_id = ?
     ORDER BY FIELD(status,'completed','approved','in_review','open','on_hold','rejected'), created_at DESC
     LIMIT 1`,
    [studentId]
  );

  return {
    student: {
      id: student.id,
      user_id: student.user_id,
      name: student.name,
      email: student.email,
      photo: photoUrl(student),
      student_number: student.student_number,
      program: student.program,
      year_level: student.year_level
    },
    terms,
    summary: {
      totalCredits,
      gpa,
      terms: terms.length,
      standing: !totalCredits ? 'No graded coursework'
        : gpa >= 3.5 ? 'Distinction'
        : gpa >= 2 ? 'Good standing'
        : 'Academic warning'
    },
    requestStatus: request ? request.status : null,
    issuedAt: new Date().toISOString()
  };
}

app.get('/api/transcript', allow('student', 'registrar', 'academic_advisor', 'department_head'), asyncRoute(async (req, res) => {
  let studentId;
  if (req.user.role === 'student') {
    studentId = await getStudentId(req.user.id);
  } else {
    const number = String(req.query.studentNumber || '').trim();
    if (!number) throw fail(400, 'Provide a student number to open a transcript.');
    const [[row]] = await pool.execute('SELECT id FROM students WHERE student_number = ?', [number]);
    if (!row) throw fail(404, 'Student record not found.');
    studentId = row.id;
  }
  const data = await buildTranscript(studentId);
  const official = req.user.role !== 'student' || ['approved', 'completed'].includes(data.requestStatus);
  const token = jwt.sign(
    { typ: 'transcript', uid: data.student.user_id, sid: data.student.student_number },
    jwtSecret,
    { expiresIn: '30d' }
  );
  res.json({
    ...data,
    official,
    qrPayload: token,
    verifyPath: `/api/transcript/verify?token=${encodeURIComponent(token)}`,
    generatedFor: req.user.role
  });
}));

// Password reset flow (basic)
app.post('/api/auth/forgot-password', rateLimit({ windowMs: 15 * 60 * 1000, limit: 5 }), asyncRoute(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const [[user]] = await pool.execute('SELECT id FROM users WHERE email = ?', [email]);
  if (user) {
    await writeAudit(user.id, 'password_reset_requested', 'user', user.id);
  }
  res.json({ message: 'If an account exists with that email, password reset instructions have been sent.' });
}));

// Academic calendar endpoints
app.get('/api/calendar/current', asyncRoute(async (_req, res) => {
  const [[term]] = await pool.execute(
    `SELECT at.id, at.academic_year_id, at.name, at.term_code,
           DATE_FORMAT(at.start_date, '%Y-%m-%d') AS start_date,
           DATE_FORMAT(at.end_date, '%Y-%m-%d') AS end_date,
           DATE_FORMAT(at.registration_start, '%Y-%m-%d') AS registration_start,
           DATE_FORMAT(at.registration_end, '%Y-%m-%d') AS registration_end,
           DATE_FORMAT(at.add_drop_end, '%Y-%m-%d') AS add_drop_end,
           DATE_FORMAT(at.withdrawal_end, '%Y-%m-%d') AS withdrawal_end,
           DATE_FORMAT(at.grade_submission_end, '%Y-%m-%d') AS grade_submission_end,
           at.grades_released, at.is_current, ay.name AS academic_year_name
      FROM academic_terms at
       JOIN academic_years ay ON ay.id = at.academic_year_id
     WHERE at.is_current = 1 ORDER BY at.id DESC LIMIT 1`
  );
  const [[year]] = await pool.execute(
    `SELECT id, name, DATE_FORMAT(start_date, '%Y-%m-%d') AS start_date,
           DATE_FORMAT(end_date, '%Y-%m-%d') AS end_date, is_current
      FROM academic_years WHERE is_current = 1 LIMIT 1`
  );
  res.json({ currentTerm: term || null, currentYear: year || null });
}));

app.get('/api/calendar/years', allow('registrar', 'it_administrator'), asyncRoute(async (_req, res) => {
  const [years] = await pool.execute(
    `SELECT id, name, DATE_FORMAT(start_date, '%Y-%m-%d') AS start_date,
            DATE_FORMAT(end_date, '%Y-%m-%d') AS end_date, is_current
       FROM academic_years ORDER BY start_date DESC`
  );
  res.json({ years });
}));

app.get('/api/calendar/terms', allow('registrar', 'it_administrator'), asyncRoute(async (_req, res) => {
  const [terms] = await pool.execute(
    `SELECT at.id, at.academic_year_id, at.name, at.term_code,
            DATE_FORMAT(at.start_date, '%Y-%m-%d') AS start_date,
            DATE_FORMAT(at.end_date, '%Y-%m-%d') AS end_date,
            DATE_FORMAT(at.registration_start, '%Y-%m-%d') AS registration_start,
            DATE_FORMAT(at.registration_end, '%Y-%m-%d') AS registration_end,
            DATE_FORMAT(at.add_drop_end, '%Y-%m-%d') AS add_drop_end,
            DATE_FORMAT(at.withdrawal_end, '%Y-%m-%d') AS withdrawal_end,
            DATE_FORMAT(at.grade_submission_end, '%Y-%m-%d') AS grade_submission_end,
            at.grades_released, at.is_current, ay.name AS academic_year_name
       FROM academic_terms at
       JOIN academic_years ay ON ay.id = at.academic_year_id
     ORDER BY ay.start_date DESC, at.start_date DESC`
  );
  res.json({ terms });
}));

app.post('/api/calendar/years', allow('registrar'), asyncRoute(async (req, res) => {
  const name = String(req.body.name || '').trim();
  const { startDate, endDate } = req.body;
  const validDate = (value) => typeof value === 'string'
    && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
    && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
  if (!name || name.length > 40) throw fail(400, 'Enter an academic year name (up to 40 characters).');
  if (!validDate(startDate) || !validDate(endDate) || startDate > endDate) {
    throw fail(400, 'Enter valid academic-year dates with the end date on or after the start date.');
  }
  const isCurrent = Boolean(req.body.isCurrent);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [result] = await connection.execute(
      'INSERT INTO academic_years (name, start_date, end_date, is_current) VALUES (?, ?, ?, ?)',
      [name, startDate, endDate, isCurrent ? 1 : 0]
    );
    if (isCurrent) {
      await connection.execute('UPDATE academic_years SET is_current = 0 WHERE id <> ?', [result.insertId]);
      await connection.execute('UPDATE academic_terms SET is_current = 0');
    }
    await connection.commit();
    await writeAudit(req.user.id, 'create_academic_year', 'academic_year', result.insertId, { name, isCurrent });
    if (isCurrent) {
      const [terms] = await pool.execute(
        'SELECT name, term_code FROM academic_terms'
      );
      await notifyTermAudience(
        terms.flatMap((term) => [term.name, term.term_code]),
        'calendar',
        'Academic calendar changed',
        `${name} is now the current academic year. Check the Academic Calendar for the current term.`
      );
    }
    res.status(201).json({ message: 'Academic year created.', academicYearId: result.insertId });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

app.patch('/api/calendar/years/:id', allow('registrar'), asyncRoute(async (req, res) => {
  if (!validId(req.params.id)) throw fail(400, 'Invalid academic year.');
  const name = String(req.body.name || '').trim();
  const { startDate, endDate } = req.body;
  const validDate = (value) => typeof value === 'string'
    && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
    && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
  if (!name || name.length > 40) throw fail(400, 'Enter an academic year name (up to 40 characters).');
  if (!validDate(startDate) || !validDate(endDate) || startDate > endDate) {
    throw fail(400, 'Enter valid academic-year dates with the end date on or after the start date.');
  }
  const isCurrent = Boolean(req.body.isCurrent);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [[year]] = await connection.execute(
      'SELECT id, is_current FROM academic_years WHERE id = ? FOR UPDATE',
      [req.params.id]
    );
    if (!year) throw fail(404, 'Academic year not found.');
    const [[outsideTerm]] = await connection.execute(
      `SELECT id FROM academic_terms
        WHERE academic_year_id = ? AND (start_date < ? OR end_date > ?) LIMIT 1`,
      [year.id, startDate, endDate]
    );
    if (outsideTerm) throw fail(409, 'Expand the academic-year dates first; an existing term would fall outside them.');
    await connection.execute(
      'UPDATE academic_years SET name = ?, start_date = ?, end_date = ?, is_current = ? WHERE id = ?',
      [name, startDate, endDate, isCurrent ? 1 : 0, year.id]
    );
    if (isCurrent) {
      await connection.execute('UPDATE academic_years SET is_current = 0 WHERE id <> ?', [year.id]);
      if (!year.is_current) await connection.execute('UPDATE academic_terms SET is_current = 0');
    } else if (year.is_current) {
      await connection.execute('UPDATE academic_terms SET is_current = 0 WHERE academic_year_id = ?', [year.id]);
    }
    await connection.commit();
    await writeAudit(req.user.id, 'update_academic_year', 'academic_year', year.id, { name, isCurrent });
    const [terms] = await pool.execute(
      isCurrent
        ? 'SELECT name, term_code FROM academic_terms'
        : 'SELECT name, term_code FROM academic_terms WHERE academic_year_id = ?',
      isCurrent ? [] : [year.id]
    );
    await notifyTermAudience(
      terms.flatMap((term) => [term.name, term.term_code]),
      'calendar',
      'Academic year updated',
      `Academic year ${name} now runs from ${startDate} to ${endDate}. Check the Academic Calendar for the current term and deadlines.`
    );
    res.json({ message: 'Academic year updated.' });
  } catch (error) {
    await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') throw fail(409, 'An academic year with that name already exists.');
    throw error;
  } finally {
    connection.release();
  }
}));

app.post('/api/calendar/terms', allow('registrar'), asyncRoute(async (req, res) => {
  const { academicYearId, name, termCode, startDate, endDate, registrationStart, registrationEnd, addDropEnd, withdrawalEnd, gradeSubmissionEnd, isCurrent } = req.body;
  if (!Number.isInteger(Number(academicYearId)) || Number(academicYearId) <= 0
      || !String(name || '').trim() || String(name).length > 40
      || !String(termCode || '').trim() || String(termCode).length > 32) {
    throw fail(400, 'Choose an academic year and enter a term name and code.');
  }
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [[year]] = await connection.execute(
      `SELECT id, DATE_FORMAT(start_date, '%Y-%m-%d') AS start_date,
              DATE_FORMAT(end_date, '%Y-%m-%d') AS end_date
         FROM academic_years WHERE id = ? FOR UPDATE`,
      [academicYearId]
    );
    if (!year) throw fail(404, 'Academic year not found.');
    const dateError = validateTermDates({
      startDate,
      endDate,
      registrationStart,
      registrationEnd,
      addDropEnd,
      withdrawalEnd,
      gradeSubmissionEnd,
      academicYearStart: year.start_date,
      academicYearEnd: year.end_date
    });
    if (dateError) throw fail(400, dateError);
    const [result] = await connection.execute(
      `INSERT INTO academic_terms (academic_year_id, name, term_code, start_date, end_date, registration_start, registration_end, add_drop_end, withdrawal_end, grade_submission_end, is_current)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [academicYearId, String(name).trim(), String(termCode).trim(), startDate, endDate, registrationStart || null, registrationEnd || null, addDropEnd || null, withdrawalEnd || null, gradeSubmissionEnd || null, isCurrent ? 1 : 0]
    );
    if (isCurrent) {
      await connection.execute('UPDATE academic_terms SET is_current = 0 WHERE id <> ?', [result.insertId]);
      await connection.execute('UPDATE academic_years SET is_current = (id = ?)', [academicYearId]);
    }
    await connection.commit();
    await writeAudit(req.user.id, 'create_term', 'academic_term', result.insertId, { name, isCurrent });
    await notifyTermAudience(
      [name, termCode],
      'calendar',
      isCurrent ? 'Academic term activated' : 'Academic term created',
      `${name} is scheduled from ${startDate} to ${endDate}.${isCurrent ? ' It is now the active term.' : ''} Check the Academic Calendar for registration and deadline dates.`
    );
    res.status(201).json({ message: 'Term created.', termId: result.insertId });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

app.patch('/api/calendar/terms/:id', allow('registrar'), asyncRoute(async (req, res) => {
  if (!validId(req.params.id)) throw fail(400, 'Invalid term.');
  const { academicYearId, name, termCode, startDate, endDate, registrationStart, registrationEnd, addDropEnd, withdrawalEnd, gradeSubmissionEnd, isCurrent } = req.body;
  const normalizedName = String(name || '').trim();
  const normalizedTermCode = String(termCode || '').trim();
  if (!Number.isInteger(Number(academicYearId)) || Number(academicYearId) <= 0
      || !normalizedName || normalizedName.length > 40
      || !normalizedTermCode || normalizedTermCode.length > 32) {
    throw fail(400, 'Choose an academic year and enter a term name and code.');
  }
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [[term]] = await connection.execute(
      `SELECT id, academic_year_id, name, term_code
         FROM academic_terms WHERE id = ? FOR UPDATE`,
      [req.params.id]
    );
    if (!term) throw fail(404, 'Term not found.');
    const [[year]] = await connection.execute(
      `SELECT id, DATE_FORMAT(start_date, '%Y-%m-%d') AS start_date,
              DATE_FORMAT(end_date, '%Y-%m-%d') AS end_date
         FROM academic_years WHERE id = ? FOR UPDATE`,
      [academicYearId]
    );
    if (!year) throw fail(404, 'Academic year not found.');
    const dateError = validateTermDates({
      startDate,
      endDate,
      registrationStart,
      registrationEnd,
      addDropEnd,
      withdrawalEnd,
      gradeSubmissionEnd,
      academicYearStart: year.start_date,
      academicYearEnd: year.end_date
    });
    if (dateError) throw fail(400, dateError);

    if (normalizedName !== term.name || normalizedTermCode !== term.term_code) {
      const [sections] = await connection.execute(
        'SELECT id, semester FROM sections WHERE semester IN (?, ?)',
        [term.name, term.term_code]
      );
      if (sections.length) {
        throw fail(409, 'The term name or code cannot be changed while course sections use it. You can still correct its dates and deadlines.');
      }
    }

    await connection.execute(
      `UPDATE academic_terms
          SET academic_year_id = ?, name = ?, term_code = ?, start_date = ?, end_date = ?,
              registration_start = ?, registration_end = ?, add_drop_end = ?,
              withdrawal_end = ?, grade_submission_end = ?, is_current = ?
        WHERE id = ?`,
      [
        academicYearId, normalizedName, normalizedTermCode, startDate, endDate,
        registrationStart || null, registrationEnd || null, addDropEnd || null,
        withdrawalEnd || null, gradeSubmissionEnd || null, isCurrent ? 1 : 0, term.id
      ]
    );
    if (isCurrent) {
      await connection.execute('UPDATE academic_terms SET is_current = 0 WHERE id <> ?', [term.id]);
      await connection.execute('UPDATE academic_years SET is_current = (id = ?)', [academicYearId]);
    }
    await connection.commit();
    await writeAudit(req.user.id, 'update_academic_term', 'academic_term', term.id, { name, isCurrent });
    await notifyTermAudience(
      [term.name, term.term_code, normalizedName, normalizedTermCode],
      'calendar',
      isCurrent ? 'Active academic term updated' : 'Academic term updated',
      `${normalizedName} now runs from ${startDate} to ${endDate}. Registration: ${registrationStart || 'not set'} to ${registrationEnd || 'not set'}; add/drop deadline: ${addDropEnd || 'not set'}; withdrawal deadline: ${withdrawalEnd || 'not set'}; grade submission deadline: ${gradeSubmissionEnd || 'not set'}.`
    );
    res.json({ message: 'Term updated.' });
  } catch (error) {
    await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') throw fail(409, 'A term with that code already exists in the selected academic year.');
    throw error;
  } finally {
    connection.release();
  }
}));

app.post('/api/calendar/terms/:id/activate', allow('registrar'), asyncRoute(async (req, res) => {
  if (!validId(req.params.id)) throw fail(400, 'Invalid term.');
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [[term]] = await connection.execute(
      'SELECT id, academic_year_id, name, term_code FROM academic_terms WHERE id = ? FOR UPDATE',
      [req.params.id]
    );
    if (!term) throw fail(404, 'Term not found.');
    await connection.execute('UPDATE academic_terms SET is_current = (id = ?)', [term.id]);
    await connection.execute('UPDATE academic_years SET is_current = (id = ?)', [term.academic_year_id]);
    await connection.commit();
    await writeAudit(req.user.id, 'activate_academic_term', 'academic_term', term.id);
    await notifyTermAudience(
      [term.name, term.term_code],
      'calendar',
      'Academic term activated',
      `${term.name} is now the active academic term.`
    );
    res.json({ message: 'Term activated as the current academic term.' });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

app.get('/api/transcript/verify', asyncRoute(async (req, res) => {
  const token = String(req.query.token || '');
  if (!token) throw fail(400, 'Verification token is required.');
  let payload;
  try {
    payload = jwt.verify(token, jwtSecret);
  } catch {
    throw fail(401, 'This transcript code is invalid or expired.');
  }
  if (payload.typ !== 'transcript' || !payload.sid) throw fail(401, 'This transcript code is invalid.');
  const [[student]] = await pool.execute(
    'SELECT id FROM students WHERE student_number = ?', [payload.sid]
  );
  if (!student) throw fail(404, 'Student record not found for this transcript.');
  const data = await buildTranscript(student.id);
  res.json({
    valid: true,
    student: {
      name: data.student.name,
      student_number: data.student.student_number,
      program: data.student.program,
      year_level: data.student.year_level
    },
    gpa: data.summary.gpa,
    creditsCompleted: data.summary.totalCredits,
    terms: data.summary.terms,
    verifiedAt: new Date().toISOString()
  });
}));

app.post('/api/transcript/download', allow('student', 'registrar', 'academic_advisor', 'department_head'), asyncRoute(async (req, res) => {
  const studentId = req.user.role === 'student' ? await getStudentId(req.user.id) : null;
  const entityId = studentId || req.user.id;
  await writeAudit(req.user.id, 'download_transcript', 'transcript', entityId);
  res.json({ message: 'Transcript ready — choose "Save as PDF" in the print dialog.' });
}));

/* ── Official letters & certificates ─────────────────────────────
   The Enrollment Letter and the Certificate of Enrollment are assembled from
   the student's live registration and issued as a printable, QR-verifiable
   document. A student opens their own; the Registrar, Department Head and
   Academic Advisor can open any student's by student number. The document is
   stamped "official" once the matching request has been completed. */
const DOCUMENT_TYPES = {
  'enrollment-letter': {
    label: 'Enrollment Letter',
    category: 'enrollment-letter',
    heading: 'To Whom It May Concern'
  },
  certificate: {
    label: 'Certificate of Enrollment',
    category: 'certificate',
    heading: 'Certificate of Enrollment'
  }
};

function studentYearLabel(value) {
  if (value === undefined || value === null || value === '') return '—';
  return String(value) === 'Remedial' ? 'Remedial' : `Year ${value}`;
}

async function buildDocument(studentId, type) {
  const meta = DOCUMENT_TYPES[type];
  if (!meta) throw fail(400, 'Choose a valid document type.');

  // Reuse the transcript builder for identity + semester/academic facts.
  const transcript = await buildTranscript(studentId);
  const latest = transcript.terms[0] || null;
  const registeredCredits = latest
    ? latest.courses.reduce((sum, course) => sum + (course.credits || 0), 0)
    : 0;
  const courseCount = latest ? latest.courses.length : 0;

  const [[request]] = await pool.execute(
    `SELECT status FROM campus_workflows
     WHERE module_key = 'student-requests' AND category = ? AND student_id = ?
     ORDER BY FIELD(status,'completed','approved','in_review','open','on_hold','rejected'), created_at DESC
     LIMIT 1`,
    [meta.category, studentId]
  );

  const yearLabel = studentYearLabel(transcript.student.year_level);
  const name = transcript.student.name;
  const number = transcript.student.student_number;
  const program = transcript.student.program || 'the degree';
  const gpa = transcript.summary.gpa;
  const levelPhrase = String(transcript.student.year_level) === 'Remedial'
    ? 'the Remedial programme'
    : `${yearLabel} of the ${program} programme`;

  const paragraphs = type === 'enrollment-letter'
    ? [
        `This is to certify that ${name} (Student ID ${number}) is a bona fide registered student of Mizan-Tepi University, currently in ${levelPhrase}.`,
        latest
          ? `During the ${latest.semester} semester, ${name} is registered for ${courseCount} course${courseCount === 1 ? '' : 's'} totalling ${registeredCredits} credit hour${registeredCredits === 1 ? '' : 's'}.`
          : 'Registration details for the current semester are not yet available in the system.',
        `${name} is expected to continue in good standing. This letter is issued at the student's request and for whatever lawful purpose it may serve.`
      ]
    : [
        `This is to certify that ${name} (Student ID ${number}) is duly enrolled at Mizan-Tepi University as a student in ${levelPhrase}.`,
        latest
          ? `The student is currently registered for ${courseCount} course${courseCount === 1 ? '' : 's'} (${registeredCredits} credit hours) in the ${latest.semester} semester${transcript.summary.totalCredits ? `, with a cumulative GPA of ${gpa.toFixed(2)} over ${transcript.summary.totalCredits} completed credit hours` : ''}.`
          : 'The student is enrolled and their semester registration is being finalised.',
        `This certificate is issued by the Office of the Registrar and may be verified using the QR code shown below.`
      ];

  return {
    type,
    label: meta.label,
    heading: meta.heading,
    reference: `MTU/REG/${new Date().getFullYear()}/${String(studentId).padStart(4, '0')}`,
    student: transcript.student,
    enrollment: {
      semester: latest ? latest.semester : null,
      courses: latest ? latest.courses : [],
      courses_count: courseCount,
      credits: registeredCredits,
      gpa: transcript.summary.gpa,
      completedCredits: transcript.summary.totalCredits
    },
    paragraphs,
    requestStatus: request ? request.status : null,
    issuedAt: new Date().toISOString()
  };
}

app.get('/api/document', allow('student', 'registrar', 'academic_advisor', 'department_head'), asyncRoute(async (req, res) => {
  const type = String(req.query.type || 'enrollment-letter');
  if (!DOCUMENT_TYPES[type]) throw fail(400, 'Choose a valid document type.');
  let studentId;
  if (req.user.role === 'student') {
    studentId = await getStudentId(req.user.id);
  } else {
    const number = String(req.query.studentNumber || '').trim();
    if (!number) throw fail(400, 'Provide a student number to open a document.');
    const [[row]] = await pool.execute('SELECT id FROM students WHERE student_number = ?', [number]);
    if (!row) throw fail(404, 'Student record not found.');
    studentId = row.id;
  }
  const data = await buildDocument(studentId, type);
  const official = req.user.role !== 'student' || ['approved', 'completed'].includes(data.requestStatus);
  const token = jwt.sign(
    { typ: 'document', ctype: type, uid: data.student.user_id, sid: data.student.student_number },
    jwtSecret,
    { expiresIn: '30d' }
  );
  res.json({
    ...data,
    official,
    signatory: {
      office: 'Office of the Registrar',
      title: 'Registrar',
      name: req.user.role === 'registrar' ? req.user.name : null
    },
    qrPayload: token,
    verifyPath: `/api/document/verify?token=${encodeURIComponent(token)}`,
    generatedFor: req.user.role
  });
}));

app.get('/api/document/verify', asyncRoute(async (req, res) => {
  const token = String(req.query.token || '');
  if (!token) throw fail(400, 'Verification token is required.');
  let payload;
  try {
    payload = jwt.verify(token, jwtSecret);
  } catch {
    throw fail(401, 'This document code is invalid or expired.');
  }
  if (payload.typ !== 'document' || !payload.sid) throw fail(401, 'This document code is invalid.');
  const [[student]] = await pool.execute(
    `SELECT s.id, s.student_number, s.program, s.year_level, u.name
     FROM students s JOIN users u ON u.id = s.user_id WHERE s.student_number = ?`,
    [payload.sid]
  );
  if (!student) throw fail(404, 'Student record not found for this document.');
  res.json({
    valid: true,
    type: payload.ctype,
    document: DOCUMENT_TYPES[payload.ctype]?.label || payload.ctype,
    student: {
      name: student.name,
      student_number: student.student_number,
      program: student.program,
      year_level: student.year_level
    },
    verifiedAt: new Date().toISOString()
  });
}));

app.post('/api/document/download', allow('student', 'registrar', 'academic_advisor', 'department_head'), asyncRoute(async (req, res) => {
  const type = String(req.body.type || 'enrollment-letter');
  if (!DOCUMENT_TYPES[type]) throw fail(400, 'Choose a valid document type.');
  const studentId = req.user.role === 'student' ? await getStudentId(req.user.id) : null;
  const entityId = studentId || req.user.id;
  await writeAudit(req.user.id, 'download_document', type, entityId);
  res.json({ message: `${DOCUMENT_TYPES[type].label} ready — choose "Save as PDF" in the print dialog.` });
}));

app.get('/api/evaluations', allow('student'), asyncRoute(async (req, res) => {
  const studentId = await getStudentId(req.user.id);
  const [courses] = await pool.execute(
    `SELECT e.id AS enrollment_id, c.course_code, c.title, s.semester, u.name AS instructor,
            ev.rating, ev.comment, ev.submitted_at,
            CASE WHEN e.grade_score IS NULL THEN 0 ELSE 1 END AS grades_released
     FROM enrollments e
     JOIN sections s ON s.id = e.section_id
     JOIN courses c ON c.id = s.course_id
     LEFT JOIN users u ON u.id = s.instructor_id
     LEFT JOIN course_evaluations ev ON ev.enrollment_id = e.id
     WHERE e.student_id = ? AND e.status IN ('enrolled','completed')
     ORDER BY s.semester DESC, c.course_code`,
    [studentId]
  );
  res.json({
    courses: courses.map((course) => ({
      ...course,
      canEvaluate: !course.rating && !course.grades_released,
      gradesLockedUntilEval: !course.rating && !course.grades_released
    }))
  });
}));

// Notifications
app.get('/api/notifications', allow(...Object.keys(roleDefinitions)), asyncRoute(async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 50, 200);
  const offset = Math.max(Number(req.query.offset) || 0, 0);
  const where = 'WHERE n.user_id = ?';
  const params = [req.user.id];
  const [notifications] = await pool.execute(
    `SELECT id, type, title, message, read_at, created_at FROM notifications n ${where}
     ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  const [[{ unread }]] = await pool.execute(
    `SELECT COUNT(*) AS unread FROM notifications n ${where} AND read_at IS NULL`,
    params
  );
  res.json({ notifications, unread: Number(unread), limit, offset });
}));

app.post('/api/notifications/:id/read', allow(...Object.keys(roleDefinitions)), asyncRoute(async (req, res) => {
  if (!validId(req.params.id)) throw fail(400, 'Invalid notification.');
  const [result] = await pool.execute(
    'UPDATE notifications SET read_at = NOW() WHERE id = ? AND user_id = ? AND read_at IS NULL',
    [req.params.id, req.user.id]
  );
  if (!result.affectedRows) throw fail(404, 'Notification not found or already read.');
  res.json({ message: 'Marked as read.' });
}));

app.post('/api/notifications/read-all', allow(...Object.keys(roleDefinitions)), asyncRoute(async (req, res) => {
  const [result] = await pool.execute(
    'UPDATE notifications SET read_at = NOW() WHERE user_id = ? AND read_at IS NULL',
    [req.user.id]
  );
  res.json({ message: 'Notifications marked as read.', updated: result.affectedRows });
}));

// Advisor-advisee
app.get('/api/advising/advisees', allow('academic_advisor', 'department_head', 'registrar'), asyncRoute(async (req, res) => {
  let where = 'WHERE 1=1';
  const params = [];
  if (req.user.role === 'academic_advisor') {
    where += ' AND (s.advisor_user_id = ? OR EXISTS (SELECT 1 FROM advisor_assignments aa WHERE aa.advisor_user_id = ? AND aa.student_id = s.id AND aa.active = 1))';
    params.push(req.user.id, req.user.id);
  }
  const [advisees] = await pool.execute(
    `SELECT s.id, s.student_number, s.program, s.year_level, s.status, u.name, u.email
     FROM students s JOIN users u ON u.id = s.user_id ${where}
     ORDER BY u.name`,
    params
  );
  res.json({ advisees });
}));

app.post('/api/advising/assign', allow('registrar', 'department_head', 'academic_advisor'), asyncRoute(async (req, res) => {
  const studentId = Number(req.body.studentId);
  const advisorUserId = Number(req.body.advisorUserId);
  if (!validId(studentId) || !validId(advisorUserId)) throw fail(400, 'Invalid student or advisor.');
  const [[student]] = await pool.execute('SELECT id FROM students WHERE id = ?', [studentId]);
  const [[advisor]] = await pool.execute("SELECT id FROM users WHERE id = ? AND role IN ('academic_advisor','instructor','department_head')", [advisorUserId]);
  if (!student || !advisor) throw fail(404, 'Student or advisor not found.');
  await pool.execute(
    `INSERT INTO advisor_assignments (advisor_user_id, student_id, assigned_by, active)
     VALUES (?, ?, ?, 1)
     ON DUPLICATE KEY UPDATE active = 1, assigned_by = VALUES(assigned_by), assigned_at = CURRENT_TIMESTAMP`,
    [advisorUserId, studentId, req.user.id]
  );
  await pool.execute('UPDATE students SET advisor_user_id = ? WHERE id = ?', [advisorUserId, studentId]);
  await writeAudit(req.user.id, 'assign_advisor', 'student', studentId, { advisorUserId });
  res.json({ message: 'Advisor assigned.' });
}));

app.post('/api/evaluations', allow('student'), asyncRoute(async (req, res) => {
  const enrollmentId = Number(req.body.enrollmentId);
  const rating = Number(req.body.rating);
  const comment = String(req.body.comment || '').trim().slice(0, 500);
  if (!validId(enrollmentId) || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw fail(400, 'Provide a valid enrollment and a rating from 1 to 5.');
  }
  const studentId = await getStudentId(req.user.id);
  const [[enrollment]] = await pool.execute(
    `SELECT e.id, e.grade_score FROM enrollments e
     WHERE e.id = ? AND e.student_id = ? AND e.status IN ('enrolled','completed')`,
    [enrollmentId, studentId]
  );
  if (!enrollment) throw fail(404, 'Enrollment not found.');
  if (enrollment.grade_score !== null) {
    throw fail(409, 'Course evaluations close once grades are released.');
  }
  try {
    await pool.execute(
      'INSERT INTO course_evaluations (enrollment_id, rating, comment) VALUES (?, ?, ?)',
      [enrollmentId, rating, comment || null]
    );
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') throw fail(409, 'You already submitted an evaluation for this course.');
    throw error;
  }
  await writeAudit(req.user.id, 'submit_evaluation', 'enrollment', enrollmentId, { rating });
  res.status(201).json({ message: 'Anonymous evaluation submitted. Grades remain locked until the evaluation window closes.' });
}));

app.get('/api/holds', allow('student', 'registrar', 'finance', 'library', 'student_affairs'), asyncRoute(async (req, res) => {
  let query = `SELECT h.id, h.hold_type, h.reason, h.active, h.created_at, h.cleared_at,
      s.student_number, u.name AS student_name
     FROM registration_holds h
     JOIN students s ON s.id = h.student_id
     JOIN users u ON u.id = s.user_id`;
  const params = [];
  if (req.user.role === 'student') {
    query += ' WHERE h.student_id = ?';
    params.push(await getStudentId(req.user.id));
  } else if (req.query.active === '1') {
    query += ' WHERE h.active = 1';
  }
  query += ' ORDER BY h.active DESC, h.created_at DESC LIMIT 200';
  const [holds] = await pool.execute(query, params);
  res.json({ holds });
}));

app.post('/api/holds', allow('registrar', 'finance', 'library', 'student_affairs'), asyncRoute(async (req, res) => {
  const holdType = String(req.body.holdType || '');
  const reason = String(req.body.reason || '').trim().slice(0, 255);
  const studentNumber = String(req.body.studentNumber || '').trim();
  if (!['financial', 'library', 'disciplinary', 'academic', 'housing'].includes(holdType) || reason.length < 5) {
    throw fail(400, 'Provide a valid hold type and reason.');
  }
  const [[student]] = await pool.execute('SELECT id FROM students WHERE student_number = ?', [studentNumber]);
  if (!student) throw fail(404, 'Student not found.');
  const [result] = await pool.execute(
    `INSERT INTO registration_holds (student_id, hold_type, reason, active, placed_by)
     VALUES (?, ?, ?, 1, ?)`,
    [student.id, holdType, reason, req.user.id]
  );
  await writeAudit(req.user.id, 'place_hold', 'registration_hold', result.insertId, { holdType, studentNumber });
  res.status(201).json({ message: 'Hold placed.' });
}));

app.patch('/api/holds/:id/clear', allow('registrar', 'finance', 'library', 'student_affairs'), asyncRoute(async (req, res) => {
  if (!validId(req.params.id)) throw fail(400, 'Invalid hold.');
  const [result] = await pool.execute(
    'UPDATE registration_holds SET active = 0, cleared_at = CURRENT_TIMESTAMP WHERE id = ? AND active = 1',
    [req.params.id]
  );
  if (!result.affectedRows) throw fail(404, 'Active hold not found.');
  await writeAudit(req.user.id, 'clear_hold', 'registration_hold', req.params.id);
  res.json({ message: 'Hold cleared.' });
}));

app.get('/api/instructor/at-risk', allow('instructor'), asyncRoute(async (req, res) => {
  const [rows] = await pool.execute(
    `SELECT c.course_code, s.section_code, st.student_number, u.name,
            COALESCE(ROUND(100 * SUM(a.status IN ('present','late','excused')) / NULLIF(COUNT(a.id), 0), 0), 100) AS attendance_pct,
            e.grade_score AS midterm_or_current_score
     FROM enrollments e
     JOIN sections s ON s.id = e.section_id
     JOIN courses c ON c.id = s.course_id
     JOIN students st ON st.id = e.student_id
     JOIN users u ON u.id = st.user_id
     LEFT JOIN attendance a ON a.enrollment_id = e.id
     WHERE s.instructor_id = ? AND e.status = 'enrolled'
     GROUP BY e.id, c.course_code, s.section_code, st.student_number, u.name, e.grade_score
     HAVING attendance_pct < 75 OR (midterm_or_current_score IS NOT NULL AND midterm_or_current_score < 60)
     ORDER BY attendance_pct ASC, u.name`,
    [req.user.id]
  );
  res.json({
    alerts: rows.map((row) => ({
      ...row,
      reasons: [
        ...(Number(row.attendance_pct) < 75 ? ['low attendance'] : []),
        ...(row.midterm_or_current_score !== null && Number(row.midterm_or_current_score) < 60 ? ['failing score'] : [])
      ]
    }))
  });
}));

app.get('/api/audit-logs', allow('registrar', 'it_administrator', 'university_executive'), asyncRoute(async (req, res) => {
  const [logs] = await pool.execute(
    `SELECT al.id, al.action, al.entity, al.entity_id, al.details, al.created_at, u.name AS actor_name, u.role AS actor_role
     FROM audit_logs al LEFT JOIN users u ON u.id = al.actor_id
     ORDER BY al.created_at DESC LIMIT 150`
  );
  res.json({
    logs: logs.map((log) => ({
      ...log,
      details: typeof log.details === 'string' ? JSON.parse(log.details || '{}') : (log.details || {})
    }))
  });
}));

app.use((error, _req, res, _next) => {
  const status = error.status || (error.code === 'ER_DUP_ENTRY' ? 409 : 500);
  if (status >= 500) console.error(error);
  res.status(status).json({
    error: status === 409 && error.code === 'ER_DUP_ENTRY'
      ? 'This record already exists.'
      : status >= 500 ? 'An unexpected server error occurred.' : error.message
  });
});

await initializeDatabase();
app.listen(port, () => console.log(`Campus API listening on http://localhost:${port}`));
