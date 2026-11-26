import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'nilest_proposal_system.db');
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  user_id INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name TEXT NOT NULL,
  username TEXT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'student', 'supervisor')),
  department TEXT NOT NULL,
  registration_number TEXT NULL UNIQUE,
  account_status TEXT NOT NULL DEFAULT 'active' CHECK (account_status IN ('active', 'inactive')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS supervisor_assignments (
  assignment_id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL UNIQUE REFERENCES users(user_id) ON DELETE CASCADE,
  supervisor_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
  assigned_by INTEGER NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
  assigned_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS proposals (
  proposal_id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
  supervisor_id INTEGER NULL REFERENCES users(user_id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  abstract TEXT NOT NULL,
  department TEXT NOT NULL,
  document_path TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending Review' CHECK (status IN (
    'Draft', 'Pending Review', 'Under Review', 'Revision Required', 'Resubmitted', 'Approved', 'Rejected'
  )),
  submitted_at TEXT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS reviews (
  review_id INTEGER PRIMARY KEY AUTOINCREMENT,
  proposal_id INTEGER NOT NULL REFERENCES proposals(proposal_id) ON DELETE CASCADE,
  supervisor_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
  comments TEXT NOT NULL,
  decision TEXT NOT NULL,
  reviewed_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS proposal_versions (
  version_id INTEGER PRIMARY KEY AUTOINCREMENT,
  proposal_id INTEGER NOT NULL REFERENCES proposals(proposal_id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  document_path TEXT NOT NULL,
  uploaded_by INTEGER NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
  uploaded_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (proposal_id, version_number)
);

CREATE TABLE IF NOT EXISTS proposal_status_history (
  history_id INTEGER PRIMARY KEY AUTOINCREMENT,
  proposal_id INTEGER NOT NULL REFERENCES proposals(proposal_id) ON DELETE CASCADE,
  previous_status TEXT NULL,
  new_status TEXT NOT NULL,
  changed_by INTEGER NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
  remarks TEXT NULL,
  changed_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS notifications (
  notification_id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  proposal_id INTEGER NULL REFERENCES proposals(proposal_id) ON DELETE SET NULL,
  message TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS app_meta (
  meta_key TEXT PRIMARY KEY,
  meta_value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  sid TEXT PRIMARY KEY,
  user_id INTEGER NULL REFERENCES users(user_id) ON DELETE SET NULL,
  csrf_token TEXT NOT NULL,
  flash_json TEXT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
`);

const userCols = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
if (!userCols.some((c) => c.name === 'username')) {
  db.exec('ALTER TABLE users ADD COLUMN username TEXT NULL;');
}
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS uq_users_username ON users(username);');

export interface DbSessionRow {
  sid: string;
  user_id: number | null;
  csrf_token: string;
  flash_json: string | null;
  created_at: number;
  expires_at: number;
}

export function getSessionSigningSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret) return envSecret;
  const row = db.prepare("SELECT meta_value FROM app_meta WHERE meta_key = 'signing_secret' LIMIT 1").get() as { meta_value: string } | undefined;
  if (row?.meta_value) return row.meta_value;
  const generated = crypto.randomBytes(32).toString('hex');
  db.prepare("INSERT OR IGNORE INTO app_meta (meta_key, meta_value) VALUES ('signing_secret', ?)").run(generated);
  const stored = db.prepare("SELECT meta_value FROM app_meta WHERE meta_key = 'signing_secret' LIMIT 1").get() as { meta_value: string };
  return stored.meta_value;
}

export function loadDbSession(sid: string): DbSessionRow | null {
  const now = Date.now();
  const row = db.prepare('SELECT sid, user_id, csrf_token, flash_json, created_at, expires_at FROM sessions WHERE sid = ? LIMIT 1').get(sid) as DbSessionRow | undefined;
  if (!row) return null;
  if (row.expires_at < now) {
    db.prepare('DELETE FROM sessions WHERE sid = ?').run(sid);
    return null;
  }
  return row;
}

export function saveDbSession(session: DbSessionRow): void {
  db.prepare(
    `INSERT INTO sessions (sid, user_id, csrf_token, flash_json, created_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(sid) DO UPDATE SET
       user_id = excluded.user_id,
       csrf_token = excluded.csrf_token,
       flash_json = excluded.flash_json,
       expires_at = excluded.expires_at`,
  ).run(session.sid, session.user_id, session.csrf_token, session.flash_json, session.created_at, session.expires_at);
}

export function deleteDbSession(sid: string): void {
  db.prepare('DELETE FROM sessions WHERE sid = ?').run(sid);
}

export function pruneExpiredDbSessions(): void {
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
}

export interface DbUser {
  user_id: number;
  full_name: string;
  username: string | null;
  email: string;
  password_hash: string;
  role: 'admin' | 'student' | 'supervisor';
  department: string;
  registration_number: string | null;
  account_status: 'active' | 'inactive';
  created_at: string;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function hasAnyAdmin(): boolean {
  const row = db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin'").get() as { cnt: number };
  return (row?.cnt ?? 0) > 0;
}

export function getUnreadCount(userId: number): number {
  const row = db.prepare('SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ? AND is_read = 0').get(userId) as { cnt: number };
  return row?.cnt ?? 0;
}

export function createNotification(userId: number, proposalId: number | null, message: string): void {
  db.prepare(
    "INSERT INTO notifications (user_id, proposal_id, message, is_read, created_at) VALUES (?, ?, ?, 0, datetime('now'))"
  ).run(userId, proposalId, message);
}

export function recordStatusHistory(
  proposalId: number,
  previousStatus: string | null,
  newStatus: string,
  changedBy: number,
  remarks: string | null,
): void {
  db.prepare(
    "INSERT INTO proposal_status_history (proposal_id, previous_status, new_status, changed_by, remarks, changed_at) VALUES (?, ?, ?, ?, ?, datetime('now'))"
  ).run(proposalId, previousStatus, newStatus, changedBy, remarks);
}

export function getAssignedSupervisorForStudent(studentId: number): {
  user_id: number;
  full_name: string;
  email: string;
  department: string;
  assigned_at: string;
} | null {
  const row = db.prepare(
    `SELECT u.user_id, u.full_name, u.email, u.department, sa.assigned_at
     FROM supervisor_assignments sa
     INNER JOIN users u ON u.user_id = sa.supervisor_id
     WHERE sa.student_id = ? AND u.role = 'supervisor' AND u.account_status = 'active'
     LIMIT 1`
  ).get(studentId) as {
    user_id: number;
    full_name: string;
    email: string;
    department: string;
    assigned_at: string;
  } | undefined;
  return row ?? null;
}

export function runTransaction<T>(fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback error
    }
    throw err;
  }
}

function seedInitialUsersIfEmpty(): void {
  const existingAdmin = db.prepare("SELECT user_id FROM users WHERE LOWER(username) = 'admin' OR LOWER(email) = 'admin@nilest.edu.ng' LIMIT 1").get() as { user_id: number } | undefined;
  const existingSupervisor = db.prepare("SELECT user_id FROM users WHERE LOWER(username) = 'supervisor' OR LOWER(email) = 'bello@nilest.edu.ng' LIMIT 1").get() as { user_id: number } | undefined;
  const row = db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number };

  if ((row?.cnt ?? 0) > 0 && existingAdmin && existingSupervisor) {
    return;
  }

  runTransaction(() => {
    const insertUser = db.prepare(
      "INSERT INTO users (full_name, username, email, password_hash, role, department, registration_number, account_status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', datetime('now'))",
    );

    let adminId = existingAdmin?.user_id;
    if (!adminId) {
      const adminRes = insertUser.run(
        'Dr. Sadiq Abdullahi',
        'admin',
        'admin@nilest.edu.ng',
        hashPassword('admin'),
        'admin',
        'Academic Registry',
        null,
      );
      adminId = Number(adminRes.lastInsertRowid);
    }

    let supId = existingSupervisor?.user_id;
    if (!supId) {
      const supRes = insertUser.run(
        'Dr. Ibrahim Bello',
        'supervisor',
        'bello@nilest.edu.ng',
        hashPassword('1234'),
        'supervisor',
        'Leather Technology',
        null,
      );
      supId = Number(supRes.lastInsertRowid);
    }

    const existingStu = db.prepare("SELECT user_id FROM users WHERE LOWER(username) = 'amina' OR LOWER(email) = 'amina@nilest.edu.ng' LIMIT 1").get() as { user_id: number } | undefined;
    if (!existingStu && (row?.cnt ?? 0) === 0) {
      const stuRes = insertUser.run(
        'Amina Yusuf',
        'amina',
        'amina@nilest.edu.ng',
        hashPassword('StudentPass123!'),
        'student',
        'Leather Technology',
        'NILEST/LT/2026/001',
      );
      db.prepare(
        "INSERT OR IGNORE INTO supervisor_assignments (student_id, supervisor_id, assigned_by, assigned_at) VALUES (?, ?, ?, datetime('now'))",
      ).run(Number(stuRes.lastInsertRowid), supId, adminId);
    }
  });
}

seedInitialUsersIfEmpty();
