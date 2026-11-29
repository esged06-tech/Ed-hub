import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import nodemailer from 'nodemailer';
import * as XLSX from 'xlsx';
import type {
  AuthUser,
  Brand,
  CandidateSummary,
  LeadPriority,
  LeadRecord,
  LeadStats,
  LeadStatus,
  NotificationDeliveryStatus,
  NotificationLog,
} from './src/shared/types.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT =
  process.env.NODE_ENV === 'production' ? Number(process.env.PORT) || 3000 : 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

const VALID_BRANDS: ReadonlySet<string> = new Set(['EduSetGo', 'ESG EdTech']);
const VALID_PRIORITIES: ReadonlySet<string> = new Set(['Hot', 'Warm', 'Cold']);
const VALID_STATUSES: ReadonlySet<string> = new Set([
  'New',
  'Contacted',
  'Counseling Scheduled',
  'Enrolled',
  'Not Interested',
]);

// --- Database Initialization ---
const dataDir = path.resolve(__dirname, 'data');
fs.mkdirSync(dataDir, { recursive: true });
const dbPath = path.resolve(dataDir, 'leads.db');
const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS admin_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    admin_id TEXT NOT NULL DEFAULT 'ADMIN',
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS candidates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    login_id TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    department TEXT NOT NULL DEFAULT 'Outreach & Counseling',
    phone TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS leads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lead_code TEXT NOT NULL UNIQUE,
    brand TEXT NOT NULL,
    student_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    phone_normalized TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    course TEXT NOT NULL,
    qualification TEXT NOT NULL DEFAULT '',
    city TEXT NOT NULL DEFAULT '',
    source TEXT NOT NULL DEFAULT 'Direct Referral',
    priority TEXT NOT NULL DEFAULT 'Warm',
    status TEXT NOT NULL DEFAULT 'New',
    candidate_remarks TEXT NOT NULL DEFAULT '',
    admin_remarks TEXT NOT NULL DEFAULT '',
    punched_by_id INTEGER NOT NULL DEFAULT 0,
    punched_by_login_id TEXT NOT NULL,
    punched_by_name TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS notification_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lead_id INTEGER NOT NULL DEFAULT 0,
    lead_code TEXT NOT NULL,
    brand TEXT NOT NULL,
    student_name TEXT NOT NULL,
    recipient_email TEXT NOT NULL,
    subject TEXT NOT NULL,
    status TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '',
    punched_by_login_id TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_leads_brand ON leads(brand);
  CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status);
  CREATE INDEX IF NOT EXISTS idx_leads_punched_by ON leads(punched_by_id);
  CREATE INDEX IF NOT EXISTS idx_leads_phone_brand ON leads(phone_normalized, brand);
  CREATE INDEX IF NOT EXISTS idx_notification_logs_created ON notification_logs(id DESC);
`);

// Safe incremental schema migration for lead assignment columns
const leadColumns = db.prepare('PRAGMA table_info(leads)').all() as Array<{ name: string }>;
const leadColumnNames = new Set(leadColumns.map((c) => c.name));
if (!leadColumnNames.has('assigned_to_id')) {
  db.exec(`ALTER TABLE leads ADD COLUMN assigned_to_id INTEGER NOT NULL DEFAULT 0`);
}
if (!leadColumnNames.has('assigned_to_login_id')) {
  db.exec(`ALTER TABLE leads ADD COLUMN assigned_to_login_id TEXT NOT NULL DEFAULT ''`);
}
if (!leadColumnNames.has('assigned_to_name')) {
  db.exec(`ALTER TABLE leads ADD COLUMN assigned_to_name TEXT NOT NULL DEFAULT ''`);
}
if (!leadColumnNames.has('assigned_at')) {
  db.exec(`ALTER TABLE leads ADD COLUMN assigned_at TEXT NOT NULL DEFAULT ''`);
}
db.exec(`CREATE INDEX IF NOT EXISTS idx_leads_assigned_to ON leads(assigned_to_id);`);

// --- Security & Crypto Helpers ---
function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

function verifyEnvPasscode(input: string, envPasscode: string): boolean {
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(envPasscode).digest();
  return crypto.timingSafeEqual(a, b);
}

interface TokenPayload extends AuthUser {
  exp: number;
}

function signToken(user: AuthUser): string {
  const payload: TokenPayload = {
    ...user,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

// --- Input Sanitization & Masking ---
function cleanText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().replace(/\s+/g, ' ').slice(0, maxLen);
}

function normalizePhone(raw: string): string {
  return raw.replace(/\D/g, '');
}

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 6) return '******';
  const lastFour = digits.slice(-4);
  return `******${lastFour}`;
}

function maskEmail(email: string): string {
  if (!email) return '';
  const atIdx = email.indexOf('@');
  if (atIdx <= 1) return '***';
  return `${email[0]}***${email.slice(atIdx)}`;
}

function safeExcelCell(value: string): string {
  if (!value) return '';
  // Guard against spreadsheet formula injection while allowing standard +country phones
  if (/^[=@\t\r]/.test(value)) {
    return `'${value}`;
  }
  if (/^[+-]/.test(value) && !/^\+\d[\d\s-]{5,}$/.test(value)) {
    return `'${value}`;
  }
  return value;
}

function getEnvAdminPasscode(): string {
  const raw = (process.env.ADMIN_PASSCODE || '').trim();
  const unquoted = raw.replace(/^["'](.*)["']$/, '$1').trim();
  if (
    !unquoted ||
    unquoted === 'MY_ADMIN_PASSCODE' ||
    unquoted === 'YOUR_ADMIN_PASSCODE' ||
    unquoted === 'ADMIN_PASSCODE'
  ) {
    return '';
  }
  return unquoted;
}

function cleanEnvValue(raw: string | undefined, placeholders: string[] = []): string {
  const trimmed = (raw || '').trim().replace(/^["'](.*)["']$/, '$1').trim();
  if (!trimmed || placeholders.includes(trimmed)) return '';
  return trimmed;
}

function getEmailAlertConfig() {
  const smtpHost = cleanEnvValue(process.env.SMTP_HOST) || 'smtp.gmail.com';
  const portRaw = Number(cleanEnvValue(process.env.SMTP_PORT) || '465');
  const smtpPort = Number.isInteger(portRaw) && portRaw > 0 && portRaw <= 65535 ? portRaw : 465;
  const smtpUser = cleanEnvValue(process.env.SMTP_USER, ['MY_SMTP_USER', 'SMTP_USER']);
  const smtpPass = cleanEnvValue(process.env.SMTP_PASS, ['MY_SMTP_PASS', 'SMTP_PASS']);
  const recipientRaw = cleanEnvValue(process.env.ALERT_RECIPIENT_EMAIL);
  const recipientEmail =
    recipientRaw && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientRaw)
      ? recipientRaw
      : 'edusetgo06@gmail.com';

  return {
    smtpHost,
    smtpPort,
    smtpUser,
    smtpPass,
    recipientEmail,
    smtpConfigured: smtpUser.length > 0 && smtpPass.length > 0,
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function recordNotificationLog(entry: {
  leadId: number;
  leadCode: string;
  brand: string;
  studentName: string;
  recipientEmail: string;
  subject: string;
  status: NotificationDeliveryStatus;
  detail: string;
  punchedByLoginId: string;
}): NotificationLog {
  const now = new Date().toISOString();
  const info = db
    .prepare(
      `INSERT INTO notification_logs (
        lead_id, lead_code, brand, student_name, recipient_email,
        subject, status, detail, punched_by_login_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      entry.leadId,
      entry.leadCode,
      entry.brand,
      entry.studentName,
      entry.recipientEmail,
      entry.subject,
      entry.status,
      entry.detail.slice(0, 500),
      entry.punchedByLoginId,
      now
    );

  return {
    id: Number(info.lastInsertRowid),
    leadId: entry.leadId,
    leadCode: entry.leadCode,
    brand: entry.brand,
    studentName: entry.studentName,
    recipientEmail: entry.recipientEmail,
    subject: entry.subject,
    status: entry.status,
    detail: entry.detail.slice(0, 500),
    punchedByLoginId: entry.punchedByLoginId,
    createdAt: now,
  };
}

async function sendNewLeadAlertEmail(lead: LeadRow): Promise<NotificationLog> {
  const cfg = getEmailAlertConfig();
  const subject = `[${lead.brand}] New Lead Punched: ${lead.student_name} (${lead.lead_code})`;

  if (!cfg.smtpConfigured) {
    return recordNotificationLog({
      leadId: lead.id,
      leadCode: lead.lead_code,
      brand: lead.brand,
      studentName: lead.student_name,
      recipientEmail: cfg.recipientEmail,
      subject,
      status: 'SMTP Not Configured',
      detail: 'Set SMTP_USER and SMTP_PASS in Settings -> Secrets to deliver automated emails.',
      punchedByLoginId: lead.punched_by_login_id,
    });
  }

  const textBody = [
    `New Lead Punched — ${lead.brand}`,
    ``,
    `Lead ID: ${lead.lead_code}`,
    `Brand: ${lead.brand}`,
    `Student / Lead Name: ${lead.student_name}`,
    `Mobile Number: ${lead.phone}`,
    `Email Address: ${lead.email || 'Not provided'}`,
    `Course / Program: ${lead.course}`,
    `Qualification: ${lead.qualification || 'Not specified'}`,
    `City / State: ${lead.city || 'Not specified'}`,
    `Lead Source: ${lead.source}`,
    `Priority: ${lead.priority}`,
    `Punched By: ${lead.punched_by_name} (${lead.punched_by_login_id})`,
    `Remarks: ${lead.candidate_remarks || 'None'}`,
    `Submitted At: ${lead.created_at}`,
  ].join('\n');

  const htmlBody = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden;">
      <div style="background: #0f172a; color: #ffffff; padding: 18px 24px;">
        <div style="font-size: 12px; color: #94a3b8;">EduSetGo &middot; ESG EdTech Lead Hub</div>
        <h2 style="margin: 6px 0 0; font-size: 18px;">New ${escapeHtml(lead.brand)} Lead Punched</h2>
      </div>
      <div style="padding: 20px 24px; background: #ffffff;">
        <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
          <tr><td style="padding: 8px 0; color: #64748b; width: 165px;">Lead ID</td><td style="padding: 8px 0; font-weight: 600; font-family: monospace;">${escapeHtml(lead.lead_code)}</td></tr>
          <tr><td style="padding: 8px 0; color: #64748b;">Student / Lead Name</td><td style="padding: 8px 0; font-weight: 600;">${escapeHtml(lead.student_name)}</td></tr>
          <tr><td style="padding: 8px 0; color: #64748b;">Mobile Number</td><td style="padding: 8px 0; font-weight: 600; font-family: monospace;">${escapeHtml(lead.phone)}</td></tr>
          <tr><td style="padding: 8px 0; color: #64748b;">Email Address</td><td style="padding: 8px 0;">${escapeHtml(lead.email || 'Not provided')}</td></tr>
          <tr><td style="padding: 8px 0; color: #64748b;">Course / Program</td><td style="padding: 8px 0;">${escapeHtml(lead.course)}</td></tr>
          <tr><td style="padding: 8px 0; color: #64748b;">Qualification</td><td style="padding: 8px 0;">${escapeHtml(lead.qualification || 'Not specified')}</td></tr>
          <tr><td style="padding: 8px 0; color: #64748b;">City / State</td><td style="padding: 8px 0;">${escapeHtml(lead.city || 'Not specified')}</td></tr>
          <tr><td style="padding: 8px 0; color: #64748b;">Source &amp; Priority</td><td style="padding: 8px 0;">${escapeHtml(lead.source)} &middot; ${escapeHtml(lead.priority)}</td></tr>
          <tr><td style="padding: 8px 0; color: #64748b;">Punched By</td><td style="padding: 8px 0;">${escapeHtml(lead.punched_by_name)} (${escapeHtml(lead.punched_by_login_id)})</td></tr>
          <tr><td style="padding: 8px 0; color: #64748b; vertical-align: top;">Candidate Remarks</td><td style="padding: 8px 0;">${escapeHtml(lead.candidate_remarks || 'None')}</td></tr>
        </table>
      </div>
    </div>
  `;

  try {
    const transporter = nodemailer.createTransport({
      host: cfg.smtpHost,
      port: cfg.smtpPort,
      secure: cfg.smtpPort === 465,
      auth: {
        user: cfg.smtpUser,
        pass: cfg.smtpPass,
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
    });

    const info = await transporter.sendMail({
      from: `"EduSetGo & ESG Lead Hub" <${cfg.smtpUser}>`,
      to: cfg.recipientEmail,
      replyTo: lead.email || undefined,
      subject,
      text: textBody,
      html: htmlBody,
    });

    return recordNotificationLog({
      leadId: lead.id,
      leadCode: lead.lead_code,
      brand: lead.brand,
      studentName: lead.student_name,
      recipientEmail: cfg.recipientEmail,
      subject,
      status: 'Sent',
      detail: `Delivered (${info.messageId || 'SMTP OK'})`,
      punchedByLoginId: lead.punched_by_login_id,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'SMTP delivery error';
    return recordNotificationLog({
      leadId: lead.id,
      leadCode: lead.lead_code,
      brand: lead.brand,
      studentName: lead.student_name,
      recipientEmail: cfg.recipientEmail,
      subject,
      status: 'Failed',
      detail: msg,
      punchedByLoginId: lead.punched_by_login_id,
    });
  }
}

function hasAdminRow(): boolean {
  const row = db.prepare('SELECT id FROM admin_config WHERE id = 1').get();
  return Boolean(row);
}

interface AuthedRequest extends Request {
  authUser?: AuthUser;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = header.slice(7).trim();
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }

  if (payload.role === 'candidate') {
    const candidate = db
      .prepare('SELECT id, login_id, full_name, department, is_active FROM candidates WHERE id = ?')
      .get(payload.userId) as
      | { id: number; login_id: string; full_name: string; department: string; is_active: number }
      | undefined;

    if (!candidate || candidate.is_active !== 1) {
      res.status(401).json({ error: 'Candidate account is inactive or unavailable.' });
      return;
    }

    req.authUser = {
      role: 'candidate',
      userId: candidate.id,
      loginId: candidate.login_id,
      fullName: candidate.full_name,
      department: candidate.department,
    };
    next();
    return;
  }

  req.authUser = {
    role: 'admin',
    userId: 0,
    loginId: payload.loginId,
    fullName: payload.fullName,
  };
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser || req.authUser.role !== 'admin') {
    res.status(403).json({ error: 'Admin permissions required for this action.' });
    return;
  }
  next();
}

// --- Lead Query Builder ---
interface LeadRow {
  id: number;
  lead_code: string;
  brand: Brand;
  student_name: string;
  phone: string;
  phone_normalized: string;
  email: string;
  course: string;
  qualification: string;
  city: string;
  source: string;
  priority: LeadPriority;
  status: LeadStatus;
  candidate_remarks: string;
  admin_remarks: string;
  punched_by_id: number;
  punched_by_login_id: string;
  punched_by_name: string;
  assigned_to_id: number;
  assigned_to_login_id: string;
  assigned_to_name: string;
  assigned_at: string;
  created_at: string;
  updated_at: string;
}

function queryFilteredLeads(query: Request['query'], authUser: AuthUser): LeadRow[] {
  const conditions: string[] = [];
  const params: unknown[] = [];

  const brand = typeof query.brand === 'string' ? query.brand.trim() : '';
  if (brand && VALID_BRANDS.has(brand)) {
    conditions.push('brand = ?');
    params.push(brand);
  }

  const status = typeof query.status === 'string' ? query.status.trim() : '';
  if (status && VALID_STATUSES.has(status)) {
    conditions.push('status = ?');
    params.push(status);
  }

  if (authUser.role === 'candidate') {
    // Counsellors see leads they punched or leads manually assigned to them by Admin
    conditions.push('(punched_by_id = ? OR assigned_to_id = ?)');
    params.push(authUser.userId, authUser.userId);
  } else {
    const candidateId = typeof query.candidateId === 'string' ? Number(query.candidateId) : NaN;
    if (Number.isInteger(candidateId) && candidateId >= 0) {
      conditions.push('punched_by_id = ?');
      params.push(candidateId);
    }

    const assignedToRaw =
      typeof query.assignedToId === 'string' ? query.assignedToId.trim() : '';
    if (assignedToRaw === 'unassigned') {
      conditions.push('assigned_to_id = 0');
    } else if (assignedToRaw) {
      const assignedId = Number(assignedToRaw);
      if (Number.isInteger(assignedId) && assignedId > 0) {
        conditions.push('assigned_to_id = ?');
        params.push(assignedId);
      }
    }
  }

  const from = typeof query.from === 'string' ? query.from.trim() : '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(from)) {
    conditions.push('substr(created_at, 1, 10) >= ?');
    params.push(from);
  }

  const to = typeof query.to === 'string' ? query.to.trim() : '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    conditions.push('substr(created_at, 1, 10) <= ?');
    params.push(to);
  }

  const search = typeof query.search === 'string' ? query.search.trim().toLowerCase() : '';
  if (search) {
    const terms = search.split(/\s+/).filter(Boolean).slice(0, 8);
    for (const term of terms) {
      const like = `%${term}%`;
      if (authUser.role === 'admin') {
        conditions.push(
          '(lower(lead_code) LIKE ? OR lower(student_name) LIKE ? OR lower(phone) LIKE ? OR lower(email) LIKE ? OR lower(course) LIKE ? OR lower(city) LIKE ? OR lower(status) LIKE ? OR lower(punched_by_login_id) LIKE ? OR lower(punched_by_name) LIKE ? OR lower(assigned_to_login_id) LIKE ? OR lower(assigned_to_name) LIKE ?)'
        );
        params.push(like, like, like, like, like, like, like, like, like, like, like);
      } else {
        conditions.push(
          '(lower(lead_code) LIKE ? OR lower(student_name) LIKE ? OR lower(course) LIKE ? OR lower(city) LIKE ? OR lower(status) LIKE ? OR lower(punched_by_login_id) LIKE ? OR lower(punched_by_name) LIKE ? OR lower(assigned_to_login_id) LIKE ? OR lower(assigned_to_name) LIKE ? OR ((punched_by_id = ? OR assigned_to_id = ?) AND (lower(phone) LIKE ? OR lower(email) LIKE ?)))'
        );
        params.push(
          like,
          like,
          like,
          like,
          like,
          like,
          like,
          like,
          like,
          authUser.userId,
          authUser.userId,
          like,
          like
        );
      }
    }
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const sql = `SELECT * FROM leads ${whereClause} ORDER BY id DESC LIMIT 2000`;
  return db.prepare(sql).all(...params) as LeadRow[];
}

function serializeLead(row: LeadRow, authUser: AuthUser): LeadRecord {
  const isMine =
    (authUser.role === 'candidate' &&
      (row.punched_by_id === authUser.userId || row.assigned_to_id === authUser.userId)) ||
    (authUser.role === 'admin' && row.punched_by_id === 0);
  const canViewContacts = authUser.role === 'admin' || isMine;

  return {
    id: row.id,
    leadCode: row.lead_code,
    brand: row.brand,
    studentName: row.student_name,
    phone: canViewContacts ? row.phone : maskPhone(row.phone),
    email: canViewContacts ? row.email : maskEmail(row.email),
    course: row.course,
    qualification: row.qualification,
    city: row.city,
    source: row.source,
    priority: row.priority,
    status: row.status,
    candidateRemarks: row.candidate_remarks,
    adminRemarks: row.admin_remarks,
    punchedById: row.punched_by_id,
    punchedByLoginId: row.punched_by_login_id,
    punchedByName: row.punched_by_name,
    assignedToId: row.assigned_to_id || 0,
    assignedToLoginId: row.assigned_to_login_id || '',
    assignedToName: row.assigned_to_name || '',
    assignedAt: row.assigned_at || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    isMine,
  };
}

function computeStats(authUser: AuthUser): LeadStats {
  const todayIso = new Date().toISOString().slice(0, 10);
  if (authUser.role === 'candidate') {
    const row = db
      .prepare(
        `SELECT
          COUNT(*) AS total,
          COALESCE(SUM(CASE WHEN brand = 'EduSetGo' THEN 1 ELSE 0 END), 0) AS edusetgo,
          COALESCE(SUM(CASE WHEN brand = 'ESG EdTech' THEN 1 ELSE 0 END), 0) AS esgEdtech,
          COALESCE(SUM(CASE WHEN status = 'Enrolled' THEN 1 ELSE 0 END), 0) AS enrolled,
          COALESCE(SUM(CASE WHEN substr(created_at, 1, 10) = ? THEN 1 ELSE 0 END), 0) AS newToday,
          COUNT(*) AS mine
        FROM leads
        WHERE punched_by_id = ? OR assigned_to_id = ?`
      )
      .get(todayIso, authUser.userId, authUser.userId) as LeadStats;
    return row;
  }

  const row = db
    .prepare(
      `SELECT
        COUNT(*) AS total,
        COALESCE(SUM(CASE WHEN brand = 'EduSetGo' THEN 1 ELSE 0 END), 0) AS edusetgo,
        COALESCE(SUM(CASE WHEN brand = 'ESG EdTech' THEN 1 ELSE 0 END), 0) AS esgEdtech,
        COALESCE(SUM(CASE WHEN status = 'Enrolled' THEN 1 ELSE 0 END), 0) AS enrolled,
        COALESCE(SUM(CASE WHEN substr(created_at, 1, 10) = ? THEN 1 ELSE 0 END), 0) AS newToday,
        COALESCE(SUM(CASE WHEN punched_by_id = 0 THEN 1 ELSE 0 END), 0) AS mine
      FROM leads`
    )
    .get(todayIso) as LeadStats;

  return row;
}

// --- Express App ---
const app = express();
app.use(express.json({ limit: '256kb' }));

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

// Auth status
app.get('/api/auth/status', (_req: Request, res: Response) => {
  const envOverrideActive = getEnvAdminPasscode().length > 0;
  const adminConfigured = envOverrideActive || hasAdminRow();
  res.json({ adminConfigured, envOverrideActive });
});

// First-run Admin Setup (only when ADMIN_PASSCODE env is unset and no admin exists yet)
app.post('/api/auth/admin/setup', (req: Request, res: Response) => {
  if (getEnvAdminPasscode().length > 0) {
    res.status(409).json({ error: 'Admin passcode is already managed via server environment.' });
    return;
  }
  if (hasAdminRow()) {
    res.status(409).json({ error: 'Admin account has already been configured.' });
    return;
  }

  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const adminId = cleanText(req.body?.adminId, 32).toUpperCase() || 'ADMIN';

  if (!/^[A-Z0-9_-]{3,32}$/.test(adminId)) {
    res.status(400).json({ error: 'Admin ID must be 3–32 characters (letters, numbers, - or _).' });
    return;
  }
  if (password.length < 8 || password.length > 128) {
    res.status(400).json({ error: 'Admin password must be between 8 and 128 characters.' });
    return;
  }

  const passwordHash = hashPassword(password);
  const now = new Date().toISOString();

  try {
    db.prepare(
      'INSERT INTO admin_config (id, admin_id, password_hash, created_at) VALUES (1, ?, ?, ?)'
    ).run(adminId, passwordHash, now);
  } catch {
    res.status(409).json({ error: 'Admin account was already configured.' });
    return;
  }

  const user: AuthUser = {
    role: 'admin',
    userId: 0,
    loginId: adminId,
    fullName: 'Platform Admin',
  };
  res.status(201).json({ token: signToken(user), user });
});

// Admin Sign In
app.post('/api/auth/admin/login', (req: Request, res: Response) => {
  const loginIdInput = cleanText(req.body?.loginId, 32).toUpperCase() || 'ADMIN';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!password) {
    res.status(400).json({ error: 'Password is required.' });
    return;
  }

  const envPasscode = getEnvAdminPasscode();
  if (envPasscode.length > 0) {
    if (!verifyEnvPasscode(password, envPasscode)) {
      res.status(401).json({ error: 'Invalid admin credentials.' });
      return;
    }
    const user: AuthUser = {
      role: 'admin',
      userId: 0,
      loginId: loginIdInput || 'ADMIN',
      fullName: 'Platform Admin',
    };
    res.json({ token: signToken(user), user });
    return;
  }

  const adminRow = db
    .prepare('SELECT admin_id, password_hash FROM admin_config WHERE id = 1')
    .get() as { admin_id: string; password_hash: string } | undefined;

  if (!adminRow) {
    res.status(400).json({ error: 'Admin account is not set up yet.' });
    return;
  }

  if (loginIdInput !== adminRow.admin_id.toUpperCase() && loginIdInput !== 'ADMIN') {
    res.status(401).json({ error: 'Invalid admin ID or password.' });
    return;
  }

  if (!verifyPassword(password, adminRow.password_hash)) {
    res.status(401).json({ error: 'Invalid admin ID or password.' });
    return;
  }

  const user: AuthUser = {
    role: 'admin',
    userId: 0,
    loginId: adminRow.admin_id,
    fullName: 'Platform Admin',
  };
  res.json({ token: signToken(user), user });
});

// Candidate Sign In
app.post('/api/auth/candidate/login', (req: Request, res: Response) => {
  const loginId = cleanText(req.body?.loginId, 32).toUpperCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!loginId || !password) {
    res.status(400).json({ error: 'Candidate Login ID and Password are required.' });
    return;
  }

  const candidate = db
    .prepare(
      'SELECT id, login_id, full_name, department, password_hash, is_active FROM candidates WHERE login_id = ?'
    )
    .get(loginId) as
    | {
        id: number;
        login_id: string;
        full_name: string;
        department: string;
        password_hash: string;
        is_active: number;
      }
    | undefined;

  if (!candidate || !verifyPassword(password, candidate.password_hash)) {
    res.status(401).json({ error: 'Invalid Login ID or Password.' });
    return;
  }

  if (candidate.is_active !== 1) {
    res.status(403).json({
      error: 'Your candidate account is currently deactivated. Please contact the Admin.',
    });
    return;
  }

  const user: AuthUser = {
    role: 'candidate',
    userId: candidate.id,
    loginId: candidate.login_id,
    fullName: candidate.full_name,
    department: candidate.department,
  };
  res.json({ token: signToken(user), user });
});

// Session validation
app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
  res.json({ user: req.authUser });
});

// --- Leads Endpoints ---
app.get('/api/leads', requireAuth, (req: AuthedRequest, res: Response) => {
  const authUser = req.authUser!;
  const rows = queryFilteredLeads(req.query, authUser);
  const leads = rows.map((row) => serializeLead(row, authUser));
  const stats = computeStats(authUser);
  res.json({ leads, stats });
});

app.post('/api/leads', requireAuth, (req: AuthedRequest, res: Response) => {
  const authUser = req.authUser!;
  const brand = cleanText(req.body?.brand, 30);
  const studentName = cleanText(req.body?.studentName, 100);
  const phone = cleanText(req.body?.phone, 24);
  const email = cleanText(req.body?.email, 120).toLowerCase();
  const course = cleanText(req.body?.course, 120);
  const qualification = cleanText(req.body?.qualification, 80);
  const city = cleanText(req.body?.city, 80);
  const source = cleanText(req.body?.source, 80) || 'Direct Referral';
  const priority = cleanText(req.body?.priority, 20) || 'Warm';
  const candidateRemarks = cleanText(req.body?.candidateRemarks, 500);

  if (!VALID_BRANDS.has(brand)) {
    res.status(400).json({ error: 'Please select a valid brand: EduSetGo or ESG EdTech.' });
    return;
  }
  if (studentName.length < 2) {
    res.status(400).json({ error: 'Student / Lead full name must be at least 2 characters.' });
    return;
  }

  const phoneNorm = normalizePhone(phone);
  if (phoneNorm.length < 7 || phoneNorm.length > 15) {
    res.status(400).json({ error: 'Please enter a valid mobile number (7–15 digits).' });
    return;
  }

  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }

  if (course.length < 2) {
    res.status(400).json({ error: 'Please specify the course or program of interest.' });
    return;
  }

  if (!VALID_PRIORITIES.has(priority)) {
    res.status(400).json({ error: 'Invalid lead priority.' });
    return;
  }

  // Duplicate check for same phone & brand
  const existing = db
    .prepare(
      'SELECT lead_code, created_at FROM leads WHERE phone_normalized = ? AND brand = ? LIMIT 1'
    )
    .get(phoneNorm, brand) as { lead_code: string; created_at: string } | undefined;

  if (existing) {
    res.status(409).json({
      error: `Duplicate lead detected: ${phone} was already punched for ${brand} (${existing.lead_code}).`,
    });
    return;
  }

  const now = new Date().toISOString();
  const year = now.slice(0, 4);

  const insertTx = db.transaction(() => {
    const maxRow = db.prepare('SELECT COALESCE(MAX(id), 0) AS maxId FROM leads').get() as {
      maxId: number;
    };
    const nextNum = maxRow.maxId + 1;
    const leadCode = `LD-${year}-${String(nextNum).padStart(4, '0')}`;

    const info = db
      .prepare(
        `INSERT INTO leads (
          lead_code, brand, student_name, phone, phone_normalized, email,
          course, qualification, city, source, priority, status,
          candidate_remarks, admin_remarks, punched_by_id, punched_by_login_id, punched_by_name,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'New', ?, '', ?, ?, ?, ?, ?)`
      )
      .run(
        leadCode,
        brand,
        studentName,
        phone,
        phoneNorm,
        email,
        course,
        qualification,
        city,
        source,
        priority,
        candidateRemarks,
        authUser.role === 'candidate' ? authUser.userId : 0,
        authUser.loginId,
        authUser.fullName,
        now,
        now
      );

    return db.prepare('SELECT * FROM leads WHERE id = ?').get(info.lastInsertRowid) as LeadRow;
  });

  const created = insertTx();
  if (authUser.role === 'candidate') {
    void sendNewLeadAlertEmail(created);
  }
  res.status(201).json({ lead: serializeLead(created, authUser) });
});

app.patch('/api/leads/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const authUser = req.authUser!;
  const leadId = Number(req.params.id);
  if (!Number.isInteger(leadId) || leadId <= 0) {
    res.status(400).json({ error: 'Invalid lead ID.' });
    return;
  }

  const existing = db.prepare('SELECT * FROM leads WHERE id = ?').get(leadId) as LeadRow | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Lead not found.' });
    return;
  }

  const now = new Date().toISOString();

  if (authUser.role === 'admin') {
    const nextStatus =
      req.body?.status !== undefined ? cleanText(req.body.status, 40) : existing.status;
    const nextPriority =
      req.body?.priority !== undefined ? cleanText(req.body.priority, 20) : existing.priority;
    const nextBrand =
      req.body?.brand !== undefined ? cleanText(req.body.brand, 30) : existing.brand;
    const nextAdminRemarks =
      req.body?.adminRemarks !== undefined
        ? cleanText(req.body.adminRemarks, 500)
        : existing.admin_remarks;
    const nextCourse =
      req.body?.course !== undefined ? cleanText(req.body.course, 120) : existing.course;
    const nextCity = req.body?.city !== undefined ? cleanText(req.body.city, 80) : existing.city;

    if (!VALID_STATUSES.has(nextStatus)) {
      res.status(400).json({ error: 'Invalid status value.' });
      return;
    }
    if (!VALID_PRIORITIES.has(nextPriority)) {
      res.status(400).json({ error: 'Invalid priority value.' });
      return;
    }
    if (!VALID_BRANDS.has(nextBrand)) {
      res.status(400).json({ error: 'Invalid brand value.' });
      return;
    }

    let nextAssignedToId = existing.assigned_to_id || 0;
    let nextAssignedToLoginId = existing.assigned_to_login_id || '';
    let nextAssignedToName = existing.assigned_to_name || '';
    let nextAssignedAt = existing.assigned_at || '';

    if (req.body?.assignedToId !== undefined) {
      const rawAssign = req.body.assignedToId;
      if (rawAssign === null || rawAssign === '' || Number(rawAssign) === 0) {
        nextAssignedToId = 0;
        nextAssignedToLoginId = '';
        nextAssignedToName = '';
        nextAssignedAt = '';
      } else {
        const targetId = Number(rawAssign);
        if (!Number.isInteger(targetId) || targetId <= 0) {
          res.status(400).json({ error: 'Invalid counsellor selection.' });
          return;
        }
        const target = db
          .prepare('SELECT id, login_id, full_name, is_active FROM candidates WHERE id = ?')
          .get(targetId) as
          | { id: number; login_id: string; full_name: string; is_active: number }
          | undefined;
        if (!target) {
          res.status(404).json({ error: 'Selected counsellor was not found.' });
          return;
        }
        if (target.is_active !== 1) {
          res.status(400).json({ error: 'Cannot assign leads to a deactivated counsellor.' });
          return;
        }
        nextAssignedToId = target.id;
        nextAssignedToLoginId = target.login_id;
        nextAssignedToName = target.full_name;
        nextAssignedAt = existing.assigned_to_id === target.id && existing.assigned_at ? existing.assigned_at : now;
      }
    }

    db.prepare(
      `UPDATE leads
       SET status = ?, priority = ?, brand = ?, admin_remarks = ?, course = ?, city = ?,
           assigned_to_id = ?, assigned_to_login_id = ?, assigned_to_name = ?, assigned_at = ?,
           updated_at = ?
       WHERE id = ?`
    ).run(
      nextStatus,
      nextPriority,
      nextBrand,
      nextAdminRemarks,
      nextCourse,
      nextCity,
      nextAssignedToId,
      nextAssignedToLoginId,
      nextAssignedToName,
      nextAssignedAt,
      now,
      leadId
    );

    const updated = db.prepare('SELECT * FROM leads WHERE id = ?').get(leadId) as LeadRow;
    res.json({ lead: serializeLead(updated, authUser) });
    return;
  }

  // Counsellor permissions: can only update remarks/city/course/priority on own or assigned 'New' leads
  if (existing.punched_by_id !== authUser.userId && existing.assigned_to_id !== authUser.userId) {
    res.status(403).json({ error: 'You can only edit leads you punched or assigned to you.' });
    return;
  }
  if (existing.status !== 'New') {
    res.status(403).json({
      error: 'This lead is already under review by Admin and cannot be edited.',
    });
    return;
  }

  const nextRemarks =
    req.body?.candidateRemarks !== undefined
      ? cleanText(req.body.candidateRemarks, 500)
      : existing.candidate_remarks;
  const nextPriority =
    req.body?.priority !== undefined ? cleanText(req.body.priority, 20) : existing.priority;
  const nextCourse =
    req.body?.course !== undefined ? cleanText(req.body.course, 120) : existing.course;
  const nextCity = req.body?.city !== undefined ? cleanText(req.body.city, 80) : existing.city;

  if (!VALID_PRIORITIES.has(nextPriority)) {
    res.status(400).json({ error: 'Invalid priority value.' });
    return;
  }

  db.prepare(
    'UPDATE leads SET candidate_remarks = ?, priority = ?, course = ?, city = ?, updated_at = ? WHERE id = ?'
  ).run(nextRemarks, nextPriority, nextCourse, nextCity, now, leadId);

  const updated = db.prepare('SELECT * FROM leads WHERE id = ?').get(leadId) as LeadRow;
  res.json({ lead: serializeLead(updated, authUser) });
});

app.post(
  '/api/leads/bulk-status',
  requireAuth,
  requireAdmin,
  (req: AuthedRequest, res: Response) => {
    const idsRaw = Array.isArray(req.body?.ids) ? req.body.ids : [];
    const status = cleanText(req.body?.status, 40);

    if (!VALID_STATUSES.has(status)) {
      res.status(400).json({ error: 'Invalid target status.' });
      return;
    }

    const ids = idsRaw
      .map((item: unknown) => Number(item))
      .filter((n: number) => Number.isInteger(n) && n > 0)
      .slice(0, 500);

    if (ids.length === 0) {
      res.status(400).json({ error: 'Select at least one lead.' });
      return;
    }

    const now = new Date().toISOString();
    const placeholders = ids.map(() => '?').join(', ');
    db.prepare(`UPDATE leads SET status = ?, updated_at = ? WHERE id IN (${placeholders})`).run(
      status,
      now,
      ...ids
    );

    res.json({ updatedCount: ids.length });
  }
);

app.post(
  '/api/leads/bulk-assign',
  requireAuth,
  requireAdmin,
  (req: AuthedRequest, res: Response) => {
    const idsRaw = Array.isArray(req.body?.ids) ? req.body.ids : [];
    const ids = idsRaw
      .map((item: unknown) => Number(item))
      .filter((n: number) => Number.isInteger(n) && n > 0)
      .slice(0, 500);

    if (ids.length === 0) {
      res.status(400).json({ error: 'Select at least one lead to assign.' });
      return;
    }

    const rawAssign = req.body?.assignedToId;
    let assignedToId = 0;
    let assignedToLoginId = '';
    let assignedToName = '';
    const now = new Date().toISOString();
    let assignedAt = '';

    if (rawAssign !== null && rawAssign !== undefined && rawAssign !== '' && Number(rawAssign) !== 0) {
      const targetId = Number(rawAssign);
      if (!Number.isInteger(targetId) || targetId <= 0) {
        res.status(400).json({ error: 'Invalid counsellor selection.' });
        return;
      }
      const target = db
        .prepare('SELECT id, login_id, full_name, is_active FROM candidates WHERE id = ?')
        .get(targetId) as
        | { id: number; login_id: string; full_name: string; is_active: number }
        | undefined;
      if (!target) {
        res.status(404).json({ error: 'Selected counsellor was not found.' });
        return;
      }
      if (target.is_active !== 1) {
        res.status(400).json({ error: 'Cannot assign leads to a deactivated counsellor.' });
        return;
      }
      assignedToId = target.id;
      assignedToLoginId = target.login_id;
      assignedToName = target.full_name;
      assignedAt = now;
    }

    const placeholders = ids.map(() => '?').join(', ');
    const info = db
      .prepare(
        `UPDATE leads
         SET assigned_to_id = ?, assigned_to_login_id = ?, assigned_to_name = ?, assigned_at = ?, updated_at = ?
         WHERE id IN (${placeholders})`
      )
      .run(assignedToId, assignedToLoginId, assignedToName, assignedAt, now, ...ids);

    res.json({
      updatedCount: info.changes,
      assignedToId,
      assignedToLoginId,
      assignedToName,
    });
  }
);

app.delete('/api/leads/:id', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
  const leadId = Number(req.params.id);
  if (!Number.isInteger(leadId) || leadId <= 0) {
    res.status(400).json({ error: 'Invalid lead ID.' });
    return;
  }
  const info = db.prepare('DELETE FROM leads WHERE id = ?').run(leadId);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Lead not found.' });
    return;
  }
  res.json({ deleted: true });
});

// --- Excel (.xlsx / .csv) Export Endpoint (Admin Only) ---
app.get('/api/leads/export', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
  const authUser = req.authUser!;
  const rows = queryFilteredLeads(req.query, authUser);
  const format = req.query.format === 'csv' ? 'csv' : 'xlsx';

  const toSheetRow = (row: LeadRow) => ({
    'Lead ID': row.lead_code,
    'Date Punched': row.created_at.slice(0, 10),
    'Time (UTC)': row.created_at.slice(11, 19),
    Brand: row.brand,
    'Student / Lead Name': safeExcelCell(row.student_name),
    'Mobile Number': safeExcelCell(row.phone),
    Email: safeExcelCell(row.email),
    'Course / Program': safeExcelCell(row.course),
    Qualification: safeExcelCell(row.qualification),
    'City / State': safeExcelCell(row.city),
    'Lead Source': safeExcelCell(row.source),
    Priority: row.priority,
    Status: row.status,
    'Candidate Login ID': safeExcelCell(row.punched_by_login_id),
    'Candidate Name': safeExcelCell(row.punched_by_name),
    'Assigned Counsellor ID': safeExcelCell(row.assigned_to_login_id || 'Unassigned'),
    'Assigned Counsellor Name': safeExcelCell(row.assigned_to_name || 'Unassigned'),
    'Candidate Remarks': safeExcelCell(row.candidate_remarks),
    'Admin Remarks': safeExcelCell(row.admin_remarks),
    'Last Updated': row.updated_at.slice(0, 19).replace('T', ' '),
  });

  const allSheetRows = rows.map(toSheetRow);
  const todayStamp = new Date().toISOString().slice(0, 10);

  if (format === 'csv') {
    const ws = XLSX.utils.json_to_sheet(allSheetRows);
    const csv = XLSX.utils.sheet_to_csv(ws);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="EduSetGo_ESG_EdTech_Leads_${todayStamp}.csv"`
    );
    res.send(csv);
    return;
  }

  const wb = XLSX.utils.book_new();
  const buildStyledSheet = (data: ReturnType<typeof toSheetRow>[]) => {
    const sheet = XLSX.utils.json_to_sheet(
      data.length > 0
        ? data
        : [
            {
              'Lead ID': 'No leads match current filter',
            },
          ]
    );
    sheet['!cols'] = [
      { wch: 15 },
      { wch: 14 },
      { wch: 12 },
      { wch: 14 },
      { wch: 24 },
      { wch: 18 },
      { wch: 26 },
      { wch: 28 },
      { wch: 22 },
      { wch: 18 },
      { wch: 18 },
      { wch: 10 },
      { wch: 22 },
      { wch: 18 },
      { wch: 22 },
      { wch: 22 },
      { wch: 24 },
      { wch: 32 },
      { wch: 32 },
      { wch: 20 },
    ];
    return sheet;
  };

  XLSX.utils.book_append_sheet(wb, buildStyledSheet(allSheetRows), 'All Leads');

  const edusetgoRows = rows.filter((r) => r.brand === 'EduSetGo').map(toSheetRow);
  XLSX.utils.book_append_sheet(wb, buildStyledSheet(edusetgoRows), 'EduSetGo');

  const esgEdtechRows = rows.filter((r) => r.brand === 'ESG EdTech').map(toSheetRow);
  XLSX.utils.book_append_sheet(wb, buildStyledSheet(esgEdtechRows), 'ESG EdTech');

  // Candidate summary tab
  const summaryMap = new Map<
    string,
    {
      loginId: string;
      name: string;
      total: number;
      edusetgo: number;
      esgEdtech: number;
      enrolled: number;
    }
  >();

  for (const r of rows) {
    const key = r.punched_by_login_id;
    const entry = summaryMap.get(key) || {
      loginId: r.punched_by_login_id,
      name: r.punched_by_name,
      total: 0,
      edusetgo: 0,
      esgEdtech: 0,
      enrolled: 0,
    };
    entry.total += 1;
    if (r.brand === 'EduSetGo') entry.edusetgo += 1;
    if (r.brand === 'ESG EdTech') entry.esgEdtech += 1;
    if (r.status === 'Enrolled') entry.enrolled += 1;
    summaryMap.set(key, entry);
  }

  const summaryRows = Array.from(summaryMap.values()).map((item) => ({
    'Candidate Login ID': safeExcelCell(item.loginId),
    'Candidate Name': safeExcelCell(item.name),
    'Total Leads': item.total,
    'EduSetGo Leads': item.edusetgo,
    'ESG EdTech Leads': item.esgEdtech,
    'Enrolled Conversions': item.enrolled,
  }));

  const summarySheet = XLSX.utils.json_to_sheet(
    summaryRows.length > 0 ? summaryRows : [{ 'Candidate Login ID': 'No data' }]
  );
  summarySheet['!cols'] = [
    { wch: 20 },
    { wch: 24 },
    { wch: 14 },
    { wch: 16 },
    { wch: 18 },
    { wch: 20 },
  ];
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Candidate Summary');

  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="EduSetGo_ESG_EdTech_Leads_${todayStamp}.xlsx"`
  );
  res.send(buffer);
});

// --- Admin Candidate Management Endpoints ---
app.get('/api/candidates', requireAuth, requireAdmin, (_req: AuthedRequest, res: Response) => {
  const rows = db
    .prepare(
      `SELECT
        c.id,
        c.login_id AS loginId,
        c.full_name AS fullName,
        c.department,
        c.phone,
        c.is_active AS isActive,
        c.created_at AS createdAt,
        COUNT(l.id) AS totalLeads,
        COALESCE(SUM(CASE WHEN l.brand = 'EduSetGo' THEN 1 ELSE 0 END), 0) AS edusetgoLeads,
        COALESCE(SUM(CASE WHEN l.brand = 'ESG EdTech' THEN 1 ELSE 0 END), 0) AS esgEdtechLeads,
        COALESCE(SUM(CASE WHEN l.status = 'Enrolled' THEN 1 ELSE 0 END), 0) AS enrolledLeads,
        (SELECT COUNT(*) FROM leads la WHERE la.assigned_to_id = c.id) AS assignedLeads,
        MAX(l.created_at) AS lastLeadAt
      FROM candidates c
      LEFT JOIN leads l ON l.punched_by_id = c.id
      GROUP BY c.id
      ORDER BY c.id DESC`
    )
    .all() as Array<Omit<CandidateSummary, 'isActive'> & { isActive: number }>;

  const candidates: CandidateSummary[] = rows.map((r) => ({
    ...r,
    isActive: r.isActive === 1,
  }));

  res.json({ candidates });
});

app.post('/api/candidates', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
  const loginId = cleanText(req.body?.loginId, 32).toUpperCase();
  const fullName = cleanText(req.body?.fullName, 80);
  const department = cleanText(req.body?.department, 80) || 'Outreach & Counseling';
  const phone = cleanText(req.body?.phone, 24);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!/^[A-Z0-9_-]{3,32}$/.test(loginId)) {
    res.status(400).json({
      error: 'Login ID must be 3–32 characters using letters, numbers, hyphens, or underscores.',
    });
    return;
  }
  if (loginId === 'ADMIN') {
    res.status(400).json({ error: 'Login ID "ADMIN" is reserved.' });
    return;
  }
  if (fullName.length < 2) {
    res.status(400).json({ error: 'Candidate full name must be at least 2 characters.' });
    return;
  }
  if (password.length < 6 || password.length > 128) {
    res.status(400).json({ error: 'Password must be 6–128 characters.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM candidates WHERE login_id = ?').get(loginId);
  if (existing) {
    res.status(409).json({ error: `Login ID "${loginId}" already exists.` });
    return;
  }

  const passwordHash = hashPassword(password);
  const now = new Date().toISOString();

  const info = db
    .prepare(
      `INSERT INTO candidates (login_id, full_name, department, phone, password_hash, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, 1, ?)`
    )
    .run(loginId, fullName, department, phone, passwordHash, now);

  res.status(201).json({
    candidate: {
      id: Number(info.lastInsertRowid),
      loginId,
      fullName,
      department,
      phone,
      isActive: true,
      createdAt: now,
      totalLeads: 0,
      edusetgoLeads: 0,
      esgEdtechLeads: 0,
      enrolledLeads: 0,
      assignedLeads: 0,
      lastLeadAt: null,
    },
  });
});

app.patch('/api/candidates/:id', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
  const candidateId = Number(req.params.id);
  if (!Number.isInteger(candidateId) || candidateId <= 0) {
    res.status(400).json({ error: 'Invalid candidate ID.' });
    return;
  }

  const existing = db
    .prepare('SELECT id, full_name, department, phone, is_active FROM candidates WHERE id = ?')
    .get(candidateId) as
    | { id: number; full_name: string; department: string; phone: string; is_active: number }
    | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Candidate not found.' });
    return;
  }

  const fullName =
    req.body?.fullName !== undefined ? cleanText(req.body.fullName, 80) : existing.full_name;
  const department =
    req.body?.department !== undefined ? cleanText(req.body.department, 80) : existing.department;
  const phone = req.body?.phone !== undefined ? cleanText(req.body.phone, 24) : existing.phone;
  const isActive =
    typeof req.body?.isActive === 'boolean' ? (req.body.isActive ? 1 : 0) : existing.is_active;
  const newPassword = typeof req.body?.password === 'string' ? req.body.password : '';

  if (fullName.length < 2) {
    res.status(400).json({ error: 'Candidate full name must be at least 2 characters.' });
    return;
  }

  if (newPassword.length > 0) {
    if (newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be 6–128 characters.' });
      return;
    }
    const passwordHash = hashPassword(newPassword);
    db.prepare(
      'UPDATE candidates SET full_name = ?, department = ?, phone = ?, is_active = ?, password_hash = ? WHERE id = ?'
    ).run(fullName, department, phone, isActive, passwordHash, candidateId);
  } else {
    db.prepare(
      'UPDATE candidates SET full_name = ?, department = ?, phone = ?, is_active = ? WHERE id = ?'
    ).run(fullName, department, phone, isActive, candidateId);
  }

  if (fullName !== existing.full_name) {
    db.prepare('UPDATE leads SET assigned_to_name = ? WHERE assigned_to_id = ?').run(
      fullName,
      candidateId
    );
  }

  res.json({ updated: true });
});

app.delete(
  '/api/candidates/:id',
  requireAuth,
  requireAdmin,
  (req: AuthedRequest, res: Response) => {
    const candidateId = Number(req.params.id);
    if (!Number.isInteger(candidateId) || candidateId <= 0) {
      res.status(400).json({ error: 'Invalid candidate ID.' });
      return;
    }

    const leadCountRow = db
      .prepare('SELECT COUNT(*) AS cnt FROM leads WHERE punched_by_id = ?')
      .get(candidateId) as { cnt: number };

    if (leadCountRow.cnt > 0) {
      res.status(409).json({
        error: `This candidate has ${leadCountRow.cnt} punched leads. Deactivate the account instead of deleting to preserve lead records.`,
      });
      return;
    }

    const deleteTx = db.transaction(() => {
      db.prepare(
        `UPDATE leads
         SET assigned_to_id = 0, assigned_to_login_id = '', assigned_to_name = '', assigned_at = ''
         WHERE assigned_to_id = ?`
      ).run(candidateId);
      return db.prepare('DELETE FROM candidates WHERE id = ?').run(candidateId);
    });

    const info = deleteTx();
    if (info.changes === 0) {
      res.status(404).json({ error: 'Candidate not found.' });
      return;
    }
    res.json({ deleted: true });
  }
);

// --- Admin Email Notification Logs & Test Alert ---
app.get('/api/notifications', requireAuth, requireAdmin, (_req: AuthedRequest, res: Response) => {
  const cfg = getEmailAlertConfig();
  const logs = db
    .prepare(
      `SELECT
        id,
        lead_id AS leadId,
        lead_code AS leadCode,
        brand,
        student_name AS studentName,
        recipient_email AS recipientEmail,
        subject,
        status,
        detail,
        punched_by_login_id AS punchedByLoginId,
        created_at AS createdAt
      FROM notification_logs
      ORDER BY id DESC
      LIMIT 100`
    )
    .all() as NotificationLog[];

  res.json({
    recipientEmail: cfg.recipientEmail,
    smtpHost: cfg.smtpHost,
    smtpPort: cfg.smtpPort,
    smtpConfigured: cfg.smtpConfigured,
    logs,
  });
});

app.post(
  '/api/notifications/test',
  requireAuth,
  requireAdmin,
  async (_req: AuthedRequest, res: Response) => {
    const now = new Date().toISOString();
    const syntheticLead: LeadRow = {
      id: 0,
      lead_code: 'TEST-ALERT',
      brand: 'EduSetGo',
      student_name: 'Test Lead Alert Verification',
      phone: '+91 9876543210',
      phone_normalized: '919876543210',
      email: 'student.test@example.com',
      course: 'Career Counselling & Roadmap',
      qualification: 'Undergraduate (UG)',
      city: 'Bengaluru',
      source: 'Direct Referral',
      priority: 'Hot',
      status: 'New',
      candidate_remarks: 'Automated email delivery test triggered from Admin Console.',
      admin_remarks: '',
      punched_by_id: 0,
      punched_by_login_id: 'ADMIN',
      punched_by_name: 'Platform Admin',
      assigned_to_id: 0,
      assigned_to_login_id: '',
      assigned_to_name: '',
      assigned_at: '',
      created_at: now,
      updated_at: now,
    };

    const log = await sendNewLeadAlertEmail(syntheticLead);
    res.json({ log });
  }
);

// --- Vite Middleware / Static Serving ---
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EduSetGo & ESG EdTech Lead Hub listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
