import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import multer from 'multer';

import {
  canStudentReviseProposal,
  canSupervisorReviewProposal,
  canUserViewProposal,
  isValidEmail,
  isValidProposalStatus,
  MAX_UPLOAD_BYTES,
  validateProposalUpload,
  type ProposalStatus,
} from './src/lib/proposalLogic.ts';
import {
  createNotification,
  db,
  deleteDbSession,
  getAssignedSupervisorForStudent,
  getSessionSigningSecret,
  getUnreadCount,
  hasAnyAdmin,
  hashPassword,
  loadDbSession,
  pruneExpiredDbSessions,
  recordStatusHistory,
  runTransaction,
  saveDbSession,
  verifyPassword,
  type DbUser,
} from './src/server/db.ts';
import { renderDashboardShell, type FlashMessage } from './src/server/templates.ts';
import { renderLandingPage, renderLoginPage, renderSetupPage } from './src/server/publicPages.ts';
import {
  renderAdminAssignSupervisor,
  renderAdminDashboard,
  renderAdminProposalDetails,
  renderAdminProposals,
  renderAdminReports,
  renderAdminStudents,
  renderAdminSupervisors,
  renderAdminUsers,
  renderProfileSettings,
} from './src/server/adminPages.ts';
import {
  renderNotificationsPage,
  renderStudentDashboard,
  renderStudentMyProposals,
  renderStudentProposalDetails,
  renderStudentRevisionPage,
  renderStudentSubmitProposal,
} from './src/server/studentPages.ts';
import {
  renderSupervisorAssignedStudents,
  renderSupervisorDashboard,
  renderSupervisorHistory,
  renderSupervisorProposals,
  renderSupervisorReviewProposal,
} from './src/server/supervisorPages.ts';

interface SessionState {
  id: string;
  userId: number | null;
  csrfToken: string;
  flash: FlashMessage | null;
  createdAt: number;
  expiresAt: number;
  hadCookie: boolean;
  usingTokenFallback: boolean;
}

const SESSION_COOKIE_NAME = 'nilest_sid';
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const SESSION_SIGNING_SECRET = getSessionSigningSecret();
const UPLOADS_ROOT = path.resolve(process.cwd(), 'nilest-proposal-system', 'uploads', 'proposals');
if (!fs.existsSync(UPLOADS_ROOT)) {
  fs.mkdirSync(UPLOADS_ROOT, { recursive: true });
}
pruneExpiredDbSessions();

function signCsrfToken(nonce: string, ts: number): string {
  const payload = `${nonce}.${ts}`;
  const sig = crypto.createHmac('sha256', SESSION_SIGNING_SECRET).update(`csrf:${payload}`).digest('hex');
  return `${payload}.${sig}`;
}

function createSignedCsrfToken(): string {
  return signCsrfToken(crypto.randomBytes(24).toString('hex'), Date.now());
}

function verifyStatelessCsrfToken(token: string, maxAgeMs = 2 * 60 * 60 * 1000): boolean {
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [nonce, tsStr, sig] = parts;
  if (!nonce || !tsStr || !sig) return false;
  const ts = Number(tsStr);
  if (!Number.isFinite(ts) || ts <= 0) return false;
  const age = Date.now() - ts;
  if (age < -60_000 || age > maxAgeMs) return false;
  const expected = signCsrfToken(nonce, ts);
  const a = Buffer.from(expected);
  const b = Buffer.from(token);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function signSessionToken(sid: string): string {
  const sig = crypto.createHmac('sha256', SESSION_SIGNING_SECRET).update(`sid:${sid}`).digest('hex');
  return `${sid}.${sig}`;
}

function verifySessionToken(token: unknown): string | null {
  if (typeof token !== 'string' || !token) return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const sid = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!/^[a-f0-9]{32,128}$/i.test(sid) || !/^[a-f0-9]{64}$/i.test(sig)) return null;
  const expected = signSessionToken(sid);
  const a = Buffer.from(expected);
  const b = Buffer.from(token);
  if (a.length !== b.length) return null;
  return crypto.timingSafeEqual(a, b) ? sid : null;
}

function normalizeHost(host: string): string {
  return host.trim().toLowerCase().replace(/:(80|443)$/, '');
}

function isLoopbackHost(host: string): boolean {
  const name = host.split(':')[0]?.toLowerCase() ?? '';
  return name === 'localhost' || name === '127.0.0.1' || name === '0.0.0.0';
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure || req.protocol === 'https') return true;
  const fwd = String(req.headers['x-forwarded-proto'] ?? '').toLowerCase();
  if (fwd.split(',').map((s) => s.trim()).includes('https')) return true;
  const origin = String(req.headers.origin ?? '').toLowerCase();
  if (origin.startsWith('https://')) return true;
  const referer = String(req.headers.referer ?? '').toLowerCase();
  if (referer.startsWith('https://')) return true;
  const host = normalizeHost(String(req.headers['x-forwarded-host'] ?? req.headers.host ?? ''));
  const appUrl = String(process.env.APP_URL ?? '').toLowerCase();
  if (appUrl.startsWith('https://') && !isLoopbackHost(host)) return true;
  return false;
}

function verifySameOriginIfPresent(req: Request): boolean {
  const allowedHosts = new Set<string>();
  const addHostHeader = (raw: string | string[] | undefined) => {
    if (!raw) return;
    const str = Array.isArray(raw) ? raw.join(',') : raw;
    for (const part of str.split(',')) {
      const h = normalizeHost(part);
      if (h) allowedHosts.add(h);
    }
  };
  addHostHeader(req.headers['x-forwarded-host']);
  addHostHeader(req.headers.host);
  if (req.hostname) allowedHosts.add(normalizeHost(req.hostname));
  if (process.env.APP_URL) {
    try {
      allowedHosts.add(normalizeHost(new URL(process.env.APP_URL).host));
    } catch {
      // ignore invalid APP_URL
    }
  }
  if (allowedHosts.size === 0) return true;

  const checkUrlHost = (rawUrl: string): boolean => {
    try {
      const parsed = new URL(rawUrl);
      const uHost = normalizeHost(parsed.host);
      if (allowedHosts.has(uHost)) return true;
      // Behind reverse proxies that rewrite Host to 127.0.0.1/localhost without X-Forwarded-Host
      const rawHost = normalizeHost(String(req.headers.host ?? ''));
      if (isLoopbackHost(rawHost) && parsed.protocol === 'https:') {
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin.trim() !== '' && origin.trim().toLowerCase() !== 'null') {
    return checkUrlHost(origin);
  }
  const referer = req.headers.referer;
  if (typeof referer === 'string' && referer.trim() !== '') {
    return checkUrlHost(referer);
  }
  return true;
}

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function setSessionCookie(req: Request, res: Response, sid: string): void {
  const isHttps = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(sid)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function persistSession(session: SessionState): void {
  saveDbSession({
    sid: session.id,
    user_id: session.userId,
    csrf_token: session.csrfToken,
    flash_json: session.flash ? JSON.stringify(session.flash) : null,
    created_at: session.createdAt,
    expires_at: session.expiresAt,
  });
}

function getFallbackSidFromRequest(req: Request): string | null {
  const candidates: unknown[] = [
    req.query?._nst,
    req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>)._nst : undefined,
    req.headers['x-nilest-session'],
  ];
  for (const candidate of candidates) {
    const sid = verifySessionToken(candidate);
    if (sid) return sid;
  }
  return null;
}

function getOrCreateSession(req: Request, res: Response): SessionState {
  const cached = (req as Request & { __nilestSession?: SessionState }).__nilestSession;
  if (cached) return cached;

  const cookies = parseCookies(req.headers.cookie);
  const cookieSid = cookies[SESSION_COOKIE_NAME];
  if (cookieSid) {
    const row = loadDbSession(cookieSid);
    if (row) {
      let flash: FlashMessage | null = null;
      if (row.flash_json) {
        try {
          flash = JSON.parse(row.flash_json) as FlashMessage;
        } catch {
          flash = null;
        }
      }
      const session: SessionState = {
        id: row.sid,
        userId: row.user_id,
        csrfToken: row.csrf_token,
        flash,
        createdAt: row.created_at,
        expiresAt: Date.now() + SESSION_TTL_MS,
        hadCookie: true,
        usingTokenFallback: false,
      };
      persistSession(session);
      (req as Request & { __nilestSession?: SessionState }).__nilestSession = session;
      return session;
    }
  }

  const fallbackSid = getFallbackSidFromRequest(req);
  if (fallbackSid) {
    const row = loadDbSession(fallbackSid);
    if (row) {
      let flash: FlashMessage | null = null;
      if (row.flash_json) {
        try {
          flash = JSON.parse(row.flash_json) as FlashMessage;
        } catch {
          flash = null;
        }
      }
      const session: SessionState = {
        id: row.sid,
        userId: row.user_id,
        csrfToken: row.csrf_token,
        flash,
        createdAt: row.created_at,
        expiresAt: Date.now() + SESSION_TTL_MS,
        hadCookie: false,
        usingTokenFallback: true,
      };
      persistSession(session);
      setSessionCookie(req, res, row.sid);
      res.locals.nstToken = signSessionToken(row.sid);
      (req as Request & { __nilestSession?: SessionState }).__nilestSession = session;
      return session;
    }
  }

  const now = Date.now();
  const newSid = crypto.randomBytes(32).toString('hex');
  const session: SessionState = {
    id: newSid,
    userId: null,
    csrfToken: createSignedCsrfToken(),
    flash: null,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
    hadCookie: false,
    usingTokenFallback: false,
  };
  persistSession(session);
  setSessionCookie(req, res, newSid);
  (req as Request & { __nilestSession?: SessionState }).__nilestSession = session;
  return session;
}

function rotateSession(req: Request, res: Response, userId: number | null, useTokenFallback = false): SessionState {
  const oldCookies = parseCookies(req.headers.cookie);
  const oldSid = oldCookies[SESSION_COOKIE_NAME] || getFallbackSidFromRequest(req);
  if (oldSid) deleteDbSession(oldSid);

  const now = Date.now();
  const newSid = crypto.randomBytes(32).toString('hex');
  const session: SessionState = {
    id: newSid,
    userId,
    csrfToken: createSignedCsrfToken(),
    flash: null,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
    hadCookie: !useTokenFallback,
    usingTokenFallback: useTokenFallback,
  };
  persistSession(session);
  setSessionCookie(req, res, newSid);
  if (useTokenFallback) {
    res.locals.nstToken = signSessionToken(newSid);
  }
  (req as Request & { __nilestSession?: SessionState }).__nilestSession = session;
  return session;
}

function setFlash(session: SessionState, type: FlashMessage['type'], message: string): void {
  session.flash = { type, message };
  persistSession(session);
}

function popFlash(session: SessionState): FlashMessage | null {
  const f = session.flash;
  if (f) {
    session.flash = null;
    persistSession(session);
  }
  return f;
}

function getCurrentUser(session: SessionState): DbUser | null {
  if (!session.userId) return null;
  const user = db.prepare('SELECT * FROM users WHERE user_id = ? LIMIT 1').get(session.userId) as DbUser | undefined;
  if (!user || user.account_status !== 'active') {
    session.userId = null;
    persistSession(session);
    return null;
  }
  return user;
}

function roleHome(role: DbUser['role']): string {
  if (role === 'admin') return '/admin/dashboard.php';
  if (role === 'supervisor') return '/supervisor/dashboard.php';
  return '/student/dashboard.php';
}

function verifyCsrf(session: SessionState, token: unknown, req?: Request, allowStatelessPublic = false): boolean {
  if (req && !verifySameOriginIfPresent(req)) return false;
  if (typeof token !== 'string' || !token) return false;
  const a = Buffer.from(session.csrfToken);
  const b = Buffer.from(token);
  if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
    return true;
  }
  if (allowStatelessPublic && !session.hadCookie) {
    return verifyStatelessCsrfToken(token);
  }
  return false;
}

function requireAuth(
  req: Request,
  res: Response,
  allowedRoles?: Array<DbUser['role']>,
): { session: SessionState; user: DbUser } | null {
  const session = getOrCreateSession(req, res);
  const user = getCurrentUser(session);
  if (!user) {
    setFlash(session, 'warning', 'Please log in to access the portal.');
    res.redirect('/login.php');
    return null;
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    setFlash(session, 'error', 'You do not have permission to perform this action.');
    res.redirect(roleHome(user.role));
    return null;
  }
  return { session, user };
}

function queryToRecord(q: Request['query']): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(q)) {
    if (typeof v === 'string') out[k] = v;
  }
  return out;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES + 1024 },
});

function saveValidatedProposalFile(file: Express.Multer.File | undefined): { ok: true; relativePath: string; diskPath: string } | { ok: false; error: string } {
  if (!file) {
    return { ok: false, error: 'Please select a proposal document to upload.' };
  }
  const check = validateProposalUpload({
    originalName: file.originalname,
    mimeType: file.mimetype,
    sizeBytes: file.size,
    headerBytes: new Uint8Array(file.buffer.subarray(0, 8)),
  });
  if (!check.valid || !check.extension) {
    return { ok: false, error: check.error ?? 'Invalid file format. Please upload PDF, DOC, or DOCX.' };
  }
  const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
  const storedName = `prop_${stamp}_${crypto.randomBytes(8).toString('hex')}.${check.extension}`;
  const diskPath = path.resolve(UPLOADS_ROOT, storedName);
  if (!diskPath.startsWith(UPLOADS_ROOT + path.sep)) {
    return { ok: false, error: 'Invalid upload destination.' };
  }
  fs.writeFileSync(diskPath, file.buffer);
  return { ok: true, relativePath: `uploads/proposals/${storedName}`, diskPath };
}

const app = express();
app.set('trust proxy', true);
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

function appendQueryToken(targetUrl: string, token: string): string {
  if (!targetUrl.startsWith('/') || targetUrl.startsWith('//') || targetUrl.includes('_nst=')) {
    return targetUrl;
  }
  const hashIdx = targetUrl.indexOf('#');
  const base = hashIdx >= 0 ? targetUrl.slice(0, hashIdx) : targetUrl;
  const hash = hashIdx >= 0 ? targetUrl.slice(hashIdx) : '';
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}_nst=${encodeURIComponent(token)}${hash}`;
}

app.use((_req, res, next) => {
  const origRedirect = res.redirect.bind(res);
  const origSend = res.send.bind(res);

  res.redirect = function (arg1: string | number, arg2?: string): void {
    const token = typeof res.locals.nstToken === 'string' ? res.locals.nstToken : '';
    if (typeof arg1 === 'number' && typeof arg2 === 'string') {
      origRedirect(arg1, token ? appendQueryToken(arg2, token) : arg2);
      return;
    }
    if (typeof arg1 === 'string') {
      origRedirect(token ? appendQueryToken(arg1, token) : arg1);
      return;
    }
    origRedirect(arg1 as never, arg2 as never);
  } as typeof res.redirect;

  res.send = function (body: unknown): Response {
    const token = typeof res.locals.nstToken === 'string' ? res.locals.nstToken : '';
    const clearStorage = Boolean(res.locals.nstClearStorage);
    if ((token || clearStorage) && typeof body === 'string' && body.includes('</body>')) {
      const injected = `<script>(function(){
try{${clearStorage ? "sessionStorage.removeItem('nilest_nst');" : `sessionStorage.setItem('nilest_nst',${JSON.stringify(token)});`}}catch(e){}
var t=${JSON.stringify(clearStorage ? '' : token)};
if(!t)return;
function withToken(u){
  if(!u||u.charAt(0)==='#'||u.indexOf('javascript:')===0||u.indexOf('mailto:')===0)return u;
  try{
    var parsed=new URL(u,window.location.origin);
    if(parsed.origin!==window.location.origin)return u;
    if(!parsed.searchParams.has('_nst'))parsed.searchParams.set('_nst',t);
    return parsed.pathname+parsed.search+parsed.hash;
  }catch(e){return u;}
}
function attachForm(f){
  if(!f)return;
  var act=f.getAttribute('action')||window.location.pathname;
  f.setAttribute('action',withToken(act));
  var inp=f.querySelector('input[name="_nst"]');
  if(!inp){inp=document.createElement('input');inp.type='hidden';inp.name='_nst';f.appendChild(inp);}
  inp.value=t;
}
function patchAll(){
  document.querySelectorAll('a[href]').forEach(function(a){a.setAttribute('href',withToken(a.getAttribute('href')));});
  document.querySelectorAll('form').forEach(attachForm);
}
if(document.readyState==='loading'){document.addEventListener('DOMContentLoaded',patchAll);}else{patchAll();}
document.addEventListener('submit',function(e){if(e.target&&e.target.tagName==='FORM')attachForm(e.target);},true);
if(window.fetch){
  var origFetch=window.fetch;
  window.fetch=function(input,init){
    var opts=init?Object.assign({},init):{};
    var hdrs=new Headers(opts.headers||{});
    hdrs.set('X-Nilest-Session',t);
    opts.headers=hdrs;
    return origFetch.call(window,input,opts);
  };
}
})();</script></body>`;
      return origSend(body.replace('</body>', injected));
    }
    return origSend(body);
  } as typeof res.send;

  next();
});

// Static public assets shared directly with XAMPP PHP codebase
app.use('/assets', express.static(path.resolve(process.cwd(), 'nilest-proposal-system', 'assets')));

// Block direct browsing of uploads directory
app.use('/uploads', (_req, res) => {
  res.status(403).send('Direct access to uploaded documents is forbidden. Use the protected download endpoint.');
});

// Public Landing
app.get(['/', '/index.php'], (req, res) => {
  const session = getOrCreateSession(req, res);
  const user = getCurrentUser(session);
  res.send(
    renderLandingPage({
      user,
      needsSetup: !hasAnyAdmin(),
      flash: popFlash(session),
    }),
  );
});

// Login Page
app.get('/login.php', (req, res) => {
  const session = getOrCreateSession(req, res);
  const user = getCurrentUser(session);
  if (user) {
    res.redirect(roleHome(user.role));
    return;
  }
  res.send(
    renderLoginPage({
      needsSetup: !hasAnyAdmin(),
      csrfToken: session.csrfToken,
      flash: popFlash(session),
    }),
  );
});

// Initial Admin Setup (First-run only; locks permanently once an admin exists)
app.get('/setup.php', (req, res) => {
  const session = getOrCreateSession(req, res);
  if (hasAnyAdmin()) {
    setFlash(session, 'info', 'System administrator is already configured. Please sign in.');
    res.redirect('/login.php');
    return;
  }
  res.send(renderSetupPage({ csrfToken: session.csrfToken, error: null }));
});

app.post('/setup.php', (req, res) => {
  const session = getOrCreateSession(req, res);
  if (hasAnyAdmin()) {
    setFlash(session, 'info', 'System administrator is already configured.');
    res.redirect('/login.php');
    return;
  }
  if (!verifyCsrf(session, req.body.csrf_token, req, true)) {
    res.send(renderSetupPage({ csrfToken: session.csrfToken, error: 'Invalid security token. Please refresh and try again.' }));
    return;
  }
  const fullName = String(req.body.full_name ?? '').trim();
  const email = String(req.body.email ?? '').trim().toLowerCase();
  const department = String(req.body.department ?? 'Academic Registry').trim() || 'Academic Registry';
  const password = String(req.body.password ?? '');
  const confirmPassword = String(req.body.confirm_password ?? '');

  if (!fullName || !email || !password) {
    res.send(renderSetupPage({ csrfToken: session.csrfToken, error: 'All required fields must be filled out.', values: { full_name: fullName, email, department } }));
    return;
  }
  if (!isValidEmail(email)) {
    res.send(renderSetupPage({ csrfToken: session.csrfToken, error: 'Please enter a valid email address.', values: { full_name: fullName, email, department } }));
    return;
  }
  if (password.length < 8) {
    res.send(renderSetupPage({ csrfToken: session.csrfToken, error: 'Administrator password must be at least 8 characters long.', values: { full_name: fullName, email, department } }));
    return;
  }
  if (password !== confirmPassword) {
    res.send(renderSetupPage({ csrfToken: session.csrfToken, error: 'Password and confirmation do not match.', values: { full_name: fullName, email, department } }));
    return;
  }

  try {
    runTransaction(() => {
      if (hasAnyAdmin()) {
        throw new Error('ADMIN_EXISTS');
      }
      db.prepare(
        "INSERT INTO users (full_name, email, password_hash, role, department, registration_number, account_status, created_at) VALUES (?, ?, ?, 'admin', ?, NULL, 'active', datetime('now'))",
      ).run(fullName, email, hashPassword(password), department);
    });
    setFlash(session, 'success', 'Initial administrator account created. You may now sign in.');
    res.redirect('/login.php');
  } catch (err) {
    const msg = err instanceof Error && err.message === 'ADMIN_EXISTS'
      ? 'Administrator already exists.'
      : 'Could not create administrator account. Email may already be in use.';
    res.send(renderSetupPage({ csrfToken: session.csrfToken, error: msg, values: { full_name: fullName, email, department } }));
  }
});

// Logout
app.all('/logout.php', (req, res) => {
  const session = getOrCreateSession(req, res);
  if (req.method === 'POST' && !verifyCsrf(session, req.body.csrf_token, req)) {
    setFlash(session, 'error', 'Invalid security token.');
    res.redirect('/index.php');
    return;
  }
  const useFallback = !session.hadCookie || session.usingTokenFallback;
  const fresh = rotateSession(req, res, null, useFallback);
  if (useFallback) {
    res.locals.nstClearStorage = true;
  }
  setFlash(fresh, 'success', 'You have been securely logged out.');
  res.redirect('/login.php');
});

// Authenticate
app.post('/actions/authenticate.php', (req, res) => {
  const session = getOrCreateSession(req, res);
  const useFallback = !session.hadCookie || session.usingTokenFallback;
  if (useFallback) {
    res.locals.nstToken = signSessionToken(session.id);
  }

  if (!verifyCsrf(session, req.body.csrf_token, req, true)) {
    setFlash(session, 'error', 'Security verification failed. Please try logging in again.');
    res.redirect('/login.php');
    return;
  }

  const identifier = String(req.body.email ?? '').trim().toLowerCase();
  const password = String(req.body.password ?? '');
  if (!identifier || !password) {
    setFlash(session, 'error', 'Please provide both username/email and password.');
    res.redirect('/login.php');
    return;
  }

  const user = db
    .prepare('SELECT * FROM users WHERE LOWER(email) = ? OR LOWER(username) = ? LIMIT 1')
    .get(identifier, identifier) as DbUser | undefined;
  if (!user || !verifyPassword(password, user.password_hash)) {
    setFlash(session, 'error', 'Invalid username/email or password.');
    res.redirect('/login.php');
    return;
  }
  if (user.account_status !== 'active') {
    setFlash(session, 'warning', 'Your account has been deactivated. Contact the system administrator.');
    res.redirect('/login.php');
    return;
  }

  const fresh = rotateSession(req, res, user.user_id, useFallback);
  setFlash(fresh, 'success', `Welcome back, ${user.full_name}.`);
  res.redirect(roleHome(user.role));
});

// Protected Document Download
app.get('/download.php', (req, res) => {
  const auth = requireAuth(req, res);
  if (!auth) return;

  const proposalId = Number(req.query.proposal_id ?? 0);
  const versionId = Number(req.query.version_id ?? 0);

  if (proposalId <= 0 && versionId <= 0) {
    res.status(400).send('Invalid document request.');
    return;
  }

  const record = versionId > 0
    ? (db
        .prepare(
          `SELECT pv.document_path, pv.version_number, p.proposal_id, p.student_id, p.supervisor_id, p.title
           FROM proposal_versions pv INNER JOIN proposals p ON p.proposal_id = pv.proposal_id
           WHERE pv.version_id = ? LIMIT 1`,
        )
        .get(versionId) as {
        document_path: string;
        version_number: number;
        proposal_id: number;
        student_id: number;
        supervisor_id: number | null;
        title: string;
      } | undefined)
    : (db
        .prepare('SELECT proposal_id, student_id, supervisor_id, title, document_path, 0 AS version_number FROM proposals WHERE proposal_id = ? LIMIT 1')
        .get(proposalId) as {
        document_path: string;
        version_number: number;
        proposal_id: number;
        student_id: number;
        supervisor_id: number | null;
        title: string;
      } | undefined);

  if (!record) {
    res.status(404).send('Requested proposal document was not found.');
    return;
  }

  if (!canUserViewProposal({ user_id: auth.user.user_id, role: auth.user.role }, record)) {
    res.status(403).send('You do not have permission to download this document.');
    return;
  }

  const requestedPath = path.resolve(process.cwd(), 'nilest-proposal-system', record.document_path.replace(/^\/+/, ''));
  if (!requestedPath.startsWith(UPLOADS_ROOT + path.sep) || !fs.existsSync(requestedPath)) {
    res.status(404).send('Document file could not be located on disk.');
    return;
  }

  const ext = path.extname(requestedPath).toLowerCase().replace('.', '');
  const slug = record.title.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'proposal';
  const vSuffix = record.version_number > 0 ? `_v${record.version_number}` : '';
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.download(requestedPath, `${slug}${vSuffix}.${ext}`);
});

// ======================== ADMIN ROUTES ========================
app.get('/admin/dashboard.php', (req, res) => {
  const auth = requireAuth(req, res, ['admin']);
  if (!auth) return;
  res.send(
    renderDashboardShell({
      user: auth.user,
      pageTitle: 'Administrator Dashboard',
      breadcrumb: 'Administration / Overview',
      activeNav: 'dashboard',
      unreadCount: getUnreadCount(auth.user.user_id),
      csrfToken: auth.session.csrfToken,
      flash: popFlash(auth.session),
      content: renderAdminDashboard(auth.user, auth.session.csrfToken),
    }),
  );
});

app.get('/admin/students.php', (req, res) => {
  const auth = requireAuth(req, res, ['admin']);
  if (!auth) return;
  res.send(
    renderDashboardShell({
      user: auth.user,
      pageTitle: 'Manage Students',
      breadcrumb: 'Administration / Students',
      activeNav: 'students',
      unreadCount: getUnreadCount(auth.user.user_id),
      csrfToken: auth.session.csrfToken,
      flash: popFlash(auth.session),
      content: renderAdminStudents(queryToRecord(req.query), auth.session.csrfToken),
    }),
  );
});

app.get('/admin/supervisors.php', (req, res) => {
  const auth = requireAuth(req, res, ['admin']);
  if (!auth) return;
  res.send(
    renderDashboardShell({
      user: auth.user,
      pageTitle: 'Manage Supervisors',
      breadcrumb: 'Administration / Supervisors',
      activeNav: 'supervisors',
      unreadCount: getUnreadCount(auth.user.user_id),
      csrfToken: auth.session.csrfToken,
      flash: popFlash(auth.session),
      content: renderAdminSupervisors(queryToRecord(req.query), auth.session.csrfToken),
    }),
  );
});

app.get('/admin/users.php', (req, res) => {
  const auth = requireAuth(req, res, ['admin']);
  if (!auth) return;
  res.send(
    renderDashboardShell({
      user: auth.user,
      pageTitle: 'User Accounts',
      breadcrumb: 'Administration / Users',
      activeNav: 'users',
      unreadCount: getUnreadCount(auth.user.user_id),
      csrfToken: auth.session.csrfToken,
      flash: popFlash(auth.session),
      content: renderAdminUsers(auth.user, queryToRecord(req.query), auth.session.csrfToken),
    }),
  );
});

app.get('/admin/assign-supervisor.php', (req, res) => {
  const auth = requireAuth(req, res, ['admin']);
  if (!auth) return;
  res.send(
    renderDashboardShell({
      user: auth.user,
      pageTitle: 'Assign Supervisor',
      breadcrumb: 'Administration / Assign Supervisor',
      activeNav: 'assign',
      unreadCount: getUnreadCount(auth.user.user_id),
      csrfToken: auth.session.csrfToken,
      flash: popFlash(auth.session),
      content: renderAdminAssignSupervisor(auth.session.csrfToken),
    }),
  );
});

app.get('/admin/proposals.php', (req, res) => {
  const auth = requireAuth(req, res, ['admin']);
  if (!auth) return;
  res.send(
    renderDashboardShell({
      user: auth.user,
      pageTitle: 'All Project Proposals',
      breadcrumb: 'Administration / Proposals',
      activeNav: 'proposals',
      unreadCount: getUnreadCount(auth.user.user_id),
      csrfToken: auth.session.csrfToken,
      flash: popFlash(auth.session),
      content: renderAdminProposals(queryToRecord(req.query)),
    }),
  );
});

app.get('/admin/proposal-details.php', (req, res) => {
  const auth = requireAuth(req, res, ['admin']);
  if (!auth) return;
  const id = Number(req.query.id ?? 0);
  const html = id > 0 ? renderAdminProposalDetails(id) : null;
  if (!html) {
    setFlash(auth.session, 'error', 'Invalid or missing proposal record.');
    res.redirect('/admin/proposals.php');
    return;
  }
  res.send(
    renderDashboardShell({
      user: auth.user,
      pageTitle: 'Proposal Details',
      breadcrumb: 'Administration / Proposals / Details',
      activeNav: 'proposals',
      unreadCount: getUnreadCount(auth.user.user_id),
      csrfToken: auth.session.csrfToken,
      flash: popFlash(auth.session),
      content: html,
    }),
  );
});

app.get('/admin/reports.php', (req, res) => {
  const auth = requireAuth(req, res, ['admin']);
  if (!auth) return;
  res.send(
    renderDashboardShell({
      user: auth.user,
      pageTitle: 'Proposal Management Reports',
      breadcrumb: 'Administration / Reports',
      activeNav: 'reports',
      unreadCount: getUnreadCount(auth.user.user_id),
      csrfToken: auth.session.csrfToken,
      flash: popFlash(auth.session),
      content: renderAdminReports(queryToRecord(req.query)),
    }),
  );
});

app.get('/admin/settings.php', (req, res) => {
  const auth = requireAuth(req, res, ['admin']);
  if (!auth) return;
  res.send(
    renderDashboardShell({
      user: auth.user,
      pageTitle: 'Administrator Settings',
      breadcrumb: 'Administration / Settings',
      activeNav: 'settings',
      unreadCount: getUnreadCount(auth.user.user_id),
      csrfToken: auth.session.csrfToken,
      flash: popFlash(auth.session),
      content: renderProfileSettings(auth.user, auth.session.csrfToken, false),
    }),
  );
});

// ======================== STUDENT ROUTES ========================
app.get('/student/dashboard.php', (req, res) => {
  const auth = requireAuth(req, res, ['student']);
  if (!auth) return;
  res.send(
    renderDashboardShell({
      user: auth.user,
      pageTitle: 'Student Dashboard',
      breadcrumb: 'Student Portal / Dashboard',
      activeNav: 'dashboard',
      unreadCount: getUnreadCount(auth.user.user_id),
      csrfToken: auth.session.csrfToken,
      flash: popFlash(auth.session),
      content: renderStudentDashboard(auth.user, auth.session.csrfToken),
    }),
  );
});

app.get('/student/submit-proposal.php', (req, res) => {
  const auth = requireAuth(req, res, ['student']);
  if (!auth) return;
  res.send(
    renderDashboardShell({
      user: auth.user,
      pageTitle: 'Submit New Proposal',
      breadcrumb: 'Student Portal / Submit Proposal',
      activeNav: 'submit',
      unreadCount: getUnreadCount(auth.user.user_id),
      csrfToken: auth.session.csrfToken,
      flash: popFlash(auth.session),
      content: renderStudentSubmitProposal(auth.user, auth.session.csrfToken),
    }),
  );
});

app.get('/student/my-proposals.php', (req, res) => {
  const auth = requireAuth(req, res, ['student']);
  if (!auth) return;
  res.send(
    renderDashboardShell({
      user: auth.user,
      pageTitle: 'My Proposals',
      breadcrumb: 'Student Portal / My Proposals',
      activeNav: 'proposals',
      unreadCount: getUnreadCount(auth.user.user_id),
      csrfToken: auth.session.csrfToken,
      flash: popFlash(auth.session),
      content: renderStudentMyProposals(auth.user, queryToRecord(req.query)),
    }),
  );
});

app.get('/student/proposal-details.php', (req, res) => {
  const auth = requireAuth(req, res, ['student']);
  if (!auth) return;
  const id = Number(req.query.id ?? 0);
  const html = id > 0 ? renderStudentProposalDetails(auth.user, id) : null;
  if (!html) {
    setFlash(auth.session, 'error', 'Proposal not found or you do not have access.');
    res.redirect('/student/my-proposals.php');
    return;
  }
  res.send(
    renderDashboardShell({
      user: auth.user,
      pageTitle: 'Proposal Details',
      breadcrumb: 'Student Portal / My Proposals / Details',
      activeNav: 'proposals',
      unreadCount: getUnreadCount(auth.user.user_id),
      csrfToken: auth.session.csrfToken,
      flash: popFlash(auth.session),
      content: html,
    }),
  );
});

app.get('/student/revision.php', (req, res) => {
  const auth = requireAuth(req, res, ['student']);
  if (!auth) return;
  const id = Number(req.query.id ?? 0);
  const out = renderStudentRevisionPage(auth.user, id, auth.session.csrfToken);
  if (out.redirect || !out.html) {
    setFlash(auth.session, 'warning', 'This proposal is not currently open for revision uploads.');
    res.redirect(out.redirect ?? '/student/my-proposals.php');
    return;
  }
  res.send(
    renderDashboardShell({
      user: auth.user,
      pageTitle: 'Upload Proposal Revision',
      breadcrumb: 'Student Portal / Upload Revision',
      activeNav: 'proposals',
      unreadCount: getUnreadCount(auth.user.user_id),
      csrfToken: auth.session.csrfToken,
      flash: popFlash(auth.session),
      content: out.html,
    }),
  );
});

app.get('/student/notifications.php', (req, res) => {
  const auth = requireAuth(req, res, ['student']);
  if (!auth) return;
  res.send(
    renderDashboardShell({
      user: auth.user,
      pageTitle: 'Notifications',
      breadcrumb: 'Student Portal / Notifications',
      activeNav: 'notifications',
      unreadCount: getUnreadCount(auth.user.user_id),
      csrfToken: auth.session.csrfToken,
      flash: popFlash(auth.session),
      content: renderNotificationsPage(auth.user, auth.session.csrfToken, '/student/proposal-details.php?id='),
    }),
  );
});

app.get('/student/profile.php', (req, res) => {
  const auth = requireAuth(req, res, ['student']);
  if (!auth) return;
  res.send(
    renderDashboardShell({
      user: auth.user,
      pageTitle: 'My Profile',
      breadcrumb: 'Student Portal / Settings',
      activeNav: 'settings',
      unreadCount: getUnreadCount(auth.user.user_id),
      csrfToken: auth.session.csrfToken,
      flash: popFlash(auth.session),
      content: renderProfileSettings(auth.user, auth.session.csrfToken, true),
    }),
  );
});

// ======================== SUPERVISOR ROUTES ========================
app.get('/supervisor/dashboard.php', (req, res) => {
  const auth = requireAuth(req, res, ['supervisor']);
  if (!auth) return;
  res.send(
    renderDashboardShell({
      user: auth.user,
      pageTitle: 'Supervisor Dashboard',
      breadcrumb: 'Supervisor Workspace / Overview',
      activeNav: 'dashboard',
      unreadCount: getUnreadCount(auth.user.user_id),
      csrfToken: auth.session.csrfToken,
      flash: popFlash(auth.session),
      content: renderSupervisorDashboard(auth.user, auth.session.csrfToken),
    }),
  );
});

app.get('/supervisor/assigned-students.php', (req, res) => {
  const auth = requireAuth(req, res, ['supervisor']);
  if (!auth) return;
  res.send(
    renderDashboardShell({
      user: auth.user,
      pageTitle: 'Assigned Students',
      breadcrumb: 'Supervisor Workspace / Students',
      activeNav: 'students',
      unreadCount: getUnreadCount(auth.user.user_id),
      csrfToken: auth.session.csrfToken,
      flash: popFlash(auth.session),
      content: renderSupervisorAssignedStudents(auth.user),
    }),
  );
});

app.get('/supervisor/proposals.php', (req, res) => {
  const auth = requireAuth(req, res, ['supervisor']);
  if (!auth) return;
  res.send(
    renderDashboardShell({
      user: auth.user,
      pageTitle: 'Assigned Proposals',
      breadcrumb: 'Supervisor Workspace / Proposals',
      activeNav: 'proposals',
      unreadCount: getUnreadCount(auth.user.user_id),
      csrfToken: auth.session.csrfToken,
      flash: popFlash(auth.session),
      content: renderSupervisorProposals(auth.user, queryToRecord(req.query)),
    }),
  );
});

app.get('/supervisor/review-proposal.php', (req, res) => {
  const auth = requireAuth(req, res, ['supervisor']);
  if (!auth) return;
  const id = Number(req.query.id ?? 0);
  const html = id > 0 ? renderSupervisorReviewProposal(auth.user, id, auth.session.csrfToken) : null;
  if (!html) {
    setFlash(auth.session, 'error', 'Proposal not found or you do not have permission to review it.');
    res.redirect('/supervisor/proposals.php');
    return;
  }
  res.send(
    renderDashboardShell({
      user: auth.user,
      pageTitle: 'Review Proposal',
      breadcrumb: 'Supervisor Workspace / Proposals / Review',
      activeNav: 'proposals',
      unreadCount: getUnreadCount(auth.user.user_id),
      csrfToken: auth.session.csrfToken,
      flash: popFlash(auth.session),
      content: html,
    }),
  );
});

app.get('/supervisor/proposal-history.php', (req, res) => {
  const auth = requireAuth(req, res, ['supervisor']);
  if (!auth) return;
  res.send(
    renderDashboardShell({
      user: auth.user,
      pageTitle: 'Proposal Review History',
      breadcrumb: 'Supervisor Workspace / Review History',
      activeNav: 'history',
      unreadCount: getUnreadCount(auth.user.user_id),
      csrfToken: auth.session.csrfToken,
      flash: popFlash(auth.session),
      content: renderSupervisorHistory(auth.user),
    }),
  );
});

app.get('/supervisor/notifications.php', (req, res) => {
  const auth = requireAuth(req, res, ['supervisor']);
  if (!auth) return;
  res.send(
    renderDashboardShell({
      user: auth.user,
      pageTitle: 'Notifications',
      breadcrumb: 'Supervisor Workspace / Notifications',
      activeNav: 'notifications',
      unreadCount: getUnreadCount(auth.user.user_id),
      csrfToken: auth.session.csrfToken,
      flash: popFlash(auth.session),
      content: renderNotificationsPage(auth.user, auth.session.csrfToken, '/supervisor/review-proposal.php?id='),
    }),
  );
});

app.get('/supervisor/profile.php', (req, res) => {
  const auth = requireAuth(req, res, ['supervisor']);
  if (!auth) return;
  res.send(
    renderDashboardShell({
      user: auth.user,
      pageTitle: 'Supervisor Profile',
      breadcrumb: 'Supervisor Workspace / Settings',
      activeNav: 'settings',
      unreadCount: getUnreadCount(auth.user.user_id),
      csrfToken: auth.session.csrfToken,
      flash: popFlash(auth.session),
      content: renderProfileSettings(auth.user, auth.session.csrfToken, false),
    }),
  );
});

// ======================== ACTION HANDLERS ========================
app.post('/actions/register-user.php', (req, res) => {
  const auth = requireAuth(req, res, ['admin']);
  if (!auth) return;

  const rawRedirect = String(req.body.redirect_to ?? '/admin/users.php').replace(/^\.\./, '');
  const allowedRedirects = ['/admin/students.php', '/admin/supervisors.php', '/admin/users.php'];
  const redirectTo = allowedRedirects.includes(rawRedirect) ? rawRedirect : '/admin/users.php';

  if (!verifyCsrf(auth.session, req.body.csrf_token, req)) {
    setFlash(auth.session, 'error', 'Invalid security token.');
    res.redirect(redirectTo);
    return;
  }

  const mode = String(req.body.mode ?? 'create');
  if (mode === 'create') {
    const role = String(req.body.role ?? 'student');
    if (role !== 'student' && role !== 'supervisor') {
      setFlash(auth.session, 'error', 'Invalid user role specified.');
      res.redirect(redirectTo);
      return;
    }
    const fullName = String(req.body.full_name ?? '').trim();
    const email = String(req.body.email ?? '').trim().toLowerCase();
    const department = String(req.body.department ?? '').trim();
    const regNumber = String(req.body.registration_number ?? '').trim();
    const password = String(req.body.password ?? '');

    if (!fullName || !email || !department || !password) {
      setFlash(auth.session, 'error', 'Please complete all required registration fields.');
      res.redirect(redirectTo);
      return;
    }
    if (!isValidEmail(email)) {
      setFlash(auth.session, 'error', 'Please enter a valid institutional email address.');
      res.redirect(redirectTo);
      return;
    }
    if (password.length < 6) {
      setFlash(auth.session, 'error', 'Initial password must be at least 6 characters.');
      res.redirect(redirectTo);
      return;
    }
    if (role === 'student' && !regNumber) {
      setFlash(auth.session, 'error', 'Student registration number is required.');
      res.redirect(redirectTo);
      return;
    }

    const dupEmail = db.prepare('SELECT user_id FROM users WHERE email = ? LIMIT 1').get(email);
    if (dupEmail) {
      setFlash(auth.session, 'error', 'An account with this email address already exists.');
      res.redirect(redirectTo);
      return;
    }
    if (role === 'student') {
      const dupReg = db.prepare('SELECT user_id FROM users WHERE registration_number = ? LIMIT 1').get(regNumber);
      if (dupReg) {
        setFlash(auth.session, 'error', 'This registration number is already assigned to another student.');
        res.redirect(redirectTo);
        return;
      }
    }

    const info = db
      .prepare(
        "INSERT INTO users (full_name, email, password_hash, role, department, registration_number, account_status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'active', datetime('now'))",
      )
      .run(fullName, email, hashPassword(password), role, department, role === 'student' ? regNumber : null);
    createNotification(Number(info.lastInsertRowid), null, 'Your NILEST Proposal Portal account has been created by the administrator.');
    setFlash(auth.session, 'success', `${role === 'student' ? 'Student' : 'Supervisor'} account created successfully.`);
    res.redirect(redirectTo);
    return;
  }

  if (mode === 'update') {
    const userId = Number(req.body.user_id ?? 0);
    const fullName = String(req.body.full_name ?? '').trim();
    const email = String(req.body.email ?? '').trim().toLowerCase();
    const department = String(req.body.department ?? '').trim();
    const regNumber = String(req.body.registration_number ?? '').trim();
    const accountStatus = String(req.body.account_status ?? 'active');

    if (userId <= 0 || !fullName || !email || !department || !['active', 'inactive'].includes(accountStatus)) {
      setFlash(auth.session, 'error', 'Invalid user update data provided.');
      res.redirect(redirectTo);
      return;
    }
    if (!isValidEmail(email)) {
      setFlash(auth.session, 'error', 'Invalid email address format.');
      res.redirect(redirectTo);
      return;
    }
    const target = db.prepare('SELECT user_id, role FROM users WHERE user_id = ? LIMIT 1').get(userId) as { user_id: number; role: string } | undefined;
    if (!target) {
      setFlash(auth.session, 'error', 'User account not found.');
      res.redirect(redirectTo);
      return;
    }
    if (userId === auth.user.user_id && accountStatus !== 'active') {
      setFlash(auth.session, 'error', 'You cannot deactivate your own administrator account.');
      res.redirect(redirectTo);
      return;
    }
    const dup = db.prepare('SELECT user_id FROM users WHERE email = ? AND user_id != ? LIMIT 1').get(email, userId);
    if (dup) {
      setFlash(auth.session, 'error', 'Another user already uses that email address.');
      res.redirect(redirectTo);
      return;
    }
    const regVal = target.role === 'student' && regNumber !== '' ? regNumber : null;
    db.prepare('UPDATE users SET full_name = ?, email = ?, department = ?, registration_number = ?, account_status = ? WHERE user_id = ?').run(
      fullName,
      email,
      department,
      regVal,
      accountStatus,
      userId,
    );
    setFlash(auth.session, 'success', 'User account updated successfully.');
    res.redirect(redirectTo);
    return;
  }

  if (mode === 'toggle_status') {
    const userId = Number(req.body.user_id ?? 0);
    if (userId === auth.user.user_id) {
      setFlash(auth.session, 'error', 'You cannot deactivate your own administrator account.');
      res.redirect(redirectTo);
      return;
    }
    const row = db.prepare('SELECT account_status FROM users WHERE user_id = ? LIMIT 1').get(userId) as { account_status: string } | undefined;
    if (!row) {
      setFlash(auth.session, 'error', 'User account not found.');
      res.redirect(redirectTo);
      return;
    }
    const nextStatus = row.account_status === 'active' ? 'inactive' : 'active';
    db.prepare('UPDATE users SET account_status = ? WHERE user_id = ?').run(nextStatus, userId);
    setFlash(auth.session, 'success', `Account status updated to ${nextStatus}.`);
    res.redirect(redirectTo);
    return;
  }

  res.redirect(redirectTo);
});

app.post('/actions/assign-supervisor.php', (req, res) => {
  const auth = requireAuth(req, res, ['admin']);
  if (!auth) return;

  if (!verifyCsrf(auth.session, req.body.csrf_token, req)) {
    setFlash(auth.session, 'error', 'Invalid security token.');
    res.redirect('/admin/assign-supervisor.php');
    return;
  }

  const studentId = Number(req.body.student_id ?? 0);
  const supervisorId = Number(req.body.supervisor_id ?? 0);
  if (studentId <= 0 || supervisorId <= 0) {
    setFlash(auth.session, 'error', 'Please select both a student and a supervisor.');
    res.redirect('/admin/assign-supervisor.php');
    return;
  }

  const student = db.prepare("SELECT user_id, full_name FROM users WHERE user_id = ? AND role = 'student' LIMIT 1").get(studentId) as { user_id: number; full_name: string } | undefined;
  const supervisor = db.prepare("SELECT user_id, full_name FROM users WHERE user_id = ? AND role = 'supervisor' AND account_status = 'active' LIMIT 1").get(supervisorId) as { user_id: number; full_name: string } | undefined;

  if (!student || !supervisor) {
    setFlash(auth.session, 'error', 'Selected student or active supervisor could not be verified.');
    res.redirect('/admin/assign-supervisor.php');
    return;
  }

  runTransaction(() => {
    db.prepare(
      `INSERT INTO supervisor_assignments (student_id, supervisor_id, assigned_by, assigned_at)
       VALUES (?, ?, ?, datetime('now'))
       ON CONFLICT(student_id) DO UPDATE SET supervisor_id = excluded.supervisor_id, assigned_by = excluded.assigned_by, assigned_at = datetime('now')`,
    ).run(studentId, supervisorId, auth.user.user_id);

    db.prepare(
      "UPDATE proposals SET supervisor_id = ? WHERE student_id = ? AND status IN ('Draft', 'Pending Review', 'Under Review', 'Revision Required', 'Resubmitted')",
    ).run(supervisorId, studentId);

    createNotification(studentId, null, `Supervisor assigned: ${supervisor.full_name} has been assigned as your project supervisor.`);
    createNotification(supervisorId, null, `New student assignment: ${student.full_name} has been assigned to you for project supervision.`);
  });

  setFlash(auth.session, 'success', 'Supervisor assigned successfully.');
  res.redirect('/admin/assign-supervisor.php');
});

app.post('/actions/submit-proposal.php', upload.single('document'), (req, res) => {
  const auth = requireAuth(req, res, ['student']);
  if (!auth) return;

  if (!verifyCsrf(auth.session, req.body.csrf_token, req)) {
    setFlash(auth.session, 'error', 'Invalid security token.');
    res.redirect('/student/submit-proposal.php');
    return;
  }

  const title = String(req.body.title ?? '').trim();
  const abstract = String(req.body.abstract ?? '').trim();
  const department = String(req.body.department ?? auth.user.department).trim();
  const submitMode = String(req.body.submit_mode ?? 'submit');
  const status: ProposalStatus = submitMode === 'draft' ? 'Draft' : 'Pending Review';

  if (!title || !abstract || !department) {
    setFlash(auth.session, 'error', 'Project title, abstract, and department are required.');
    res.redirect('/student/submit-proposal.php');
    return;
  }

  const saved = saveValidatedProposalFile(req.file);
  if (!saved.ok) {
    setFlash(auth.session, 'error', saved.error);
    res.redirect('/student/submit-proposal.php');
    return;
  }

  const assignedSup = getAssignedSupervisorForStudent(auth.user.user_id);
  const supervisorId = assignedSup ? assignedSup.user_id : null;

  try {
    runTransaction(() => {
      const submittedAt = status === 'Pending Review' ? new Date().toISOString().slice(0, 19).replace('T', ' ') : null;
      const info = db
        .prepare(
          "INSERT INTO proposals (student_id, supervisor_id, title, abstract, department, document_path, status, submitted_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))",
        )
        .run(auth.user.user_id, supervisorId, title, abstract, department, saved.relativePath, status, submittedAt);

      const proposalId = Number(info.lastInsertRowid);
      db.prepare(
        "INSERT INTO proposal_versions (proposal_id, version_number, document_path, uploaded_by, uploaded_at) VALUES (?, 1, ?, ?, datetime('now'))",
      ).run(proposalId, saved.relativePath, auth.user.user_id);

      recordStatusHistory(
        proposalId,
        null,
        status,
        auth.user.user_id,
        status === 'Draft' ? 'Saved initial draft.' : 'Initial proposal submission.',
      );

      if (status === 'Pending Review') {
        createNotification(auth.user.user_id, proposalId, `Proposal submitted successfully: "${title}" is now Pending Review.`);
        if (supervisorId !== null) {
          createNotification(supervisorId, proposalId, `New proposal received from ${auth.user.full_name}: "${title}".`);
        }
      }
    });

    setFlash(auth.session, 'success', status === 'Draft' ? 'Proposal saved as draft.' : 'Proposal submitted successfully.');
    res.redirect('/student/my-proposals.php');
  } catch {
    if (fs.existsSync(saved.diskPath)) fs.unlinkSync(saved.diskPath);
    setFlash(auth.session, 'error', 'Unable to submit proposal right now. Please try again.');
    res.redirect('/student/submit-proposal.php');
  }
});

app.post('/actions/review-proposal.php', (req, res) => {
  const auth = requireAuth(req, res, ['supervisor']);
  if (!auth) return;

  const proposalId = Number(req.body.proposal_id ?? 0);
  const redirectUrl = `/supervisor/review-proposal.php?id=${proposalId}`;

  if (!verifyCsrf(auth.session, req.body.csrf_token, req)) {
    setFlash(auth.session, 'error', 'Invalid security token.');
    res.redirect(redirectUrl);
    return;
  }

  const decision = String(req.body.decision ?? '') as 'under_review' | 'approve' | 'request_correction' | 'reject';
  const comments = String(req.body.comments ?? '').trim();

  if (!['under_review', 'approve', 'request_correction', 'reject'].includes(decision) || proposalId <= 0) {
    setFlash(auth.session, 'error', 'Invalid review action.');
    res.redirect('/supervisor/proposals.php');
    return;
  }

  if ((decision === 'request_correction' || decision === 'reject') && !comments) {
    setFlash(auth.session, 'error', 'Please provide review comments explaining the required corrections or rejection reason.');
    res.redirect(redirectUrl);
    return;
  }

  const proposal = db.prepare('SELECT proposal_id, student_id, supervisor_id, title, status FROM proposals WHERE proposal_id = ? LIMIT 1').get(proposalId) as {
    proposal_id: number;
    student_id: number;
    supervisor_id: number | null;
    title: string;
    status: ProposalStatus;
  } | undefined;

  if (!proposal) {
    setFlash(auth.session, 'error', 'Proposal not found.');
    res.redirect('/supervisor/proposals.php');
    return;
  }

  const check = canSupervisorReviewProposal({ user_id: auth.user.user_id, role: 'supervisor' }, proposal, decision);
  if (!check.allowed || !check.targetStatus) {
    setFlash(auth.session, 'warning', check.reason ?? 'You do not have permission to review this proposal.');
    res.redirect(proposal.supervisor_id === auth.user.user_id ? redirectUrl : '/supervisor/proposals.php');
    return;
  }

  const newStatus = check.targetStatus;
  const commentText = comments || 'Proposal marked as Under Review.';

  runTransaction(() => {
    db.prepare("UPDATE proposals SET status = ?, updated_at = datetime('now') WHERE proposal_id = ?").run(newStatus, proposalId);
    db.prepare("INSERT INTO reviews (proposal_id, supervisor_id, comments, decision, reviewed_at) VALUES (?, ?, ?, ?, datetime('now'))").run(
      proposalId,
      auth.user.user_id,
      commentText,
      newStatus,
    );
    recordStatusHistory(proposalId, proposal.status, newStatus, auth.user.user_id, commentText);

    const msg =
      newStatus === 'Approved'
        ? `Your proposal "${proposal.title}" has been approved.`
        : newStatus === 'Revision Required'
          ? `Corrections have been requested by your supervisor for "${proposal.title}".`
          : newStatus === 'Rejected'
            ? `Your proposal "${proposal.title}" was rejected. Check review remarks for details.`
            : `Your proposal "${proposal.title}" is now Under Review.`;
    createNotification(proposal.student_id, proposalId, msg);
  });

  setFlash(auth.session, 'success', `Review decision saved: Proposal status updated to ${newStatus}.`);
  res.redirect(redirectUrl);
});

app.post('/actions/upload-revision.php', upload.single('document'), (req, res) => {
  const auth = requireAuth(req, res, ['student']);
  if (!auth) return;

  const proposalId = Number(req.body.proposal_id ?? 0);
  const redirectUrl = `/student/revision.php?id=${proposalId}`;

  if (!verifyCsrf(auth.session, req.body.csrf_token, req)) {
    setFlash(auth.session, 'error', 'Invalid security token.');
    res.redirect(redirectUrl);
    return;
  }

  const proposal = db.prepare('SELECT proposal_id, student_id, supervisor_id, title, abstract, status FROM proposals WHERE proposal_id = ? LIMIT 1').get(proposalId) as {
    proposal_id: number;
    student_id: number;
    supervisor_id: number | null;
    title: string;
    abstract: string;
    status: ProposalStatus;
  } | undefined;

  if (!proposal || proposal.student_id !== auth.user.user_id) {
    setFlash(auth.session, 'error', 'You do not have permission to revise this proposal.');
    res.redirect('/student/my-proposals.php');
    return;
  }

  if (proposal.status !== 'Draft') {
    const revCheck = canStudentReviseProposal({ user_id: auth.user.user_id, role: 'student' }, proposal);
    if (!revCheck.allowed) {
      setFlash(auth.session, 'error', revCheck.reason ?? 'Revision not permitted.');
      res.redirect(`/student/proposal-details.php?id=${proposalId}`);
      return;
    }
  }

  const saved = saveValidatedProposalFile(req.file);
  if (!saved.ok) {
    setFlash(auth.session, 'error', saved.error);
    res.redirect(redirectUrl);
    return;
  }

  const newTitle = String(req.body.title ?? proposal.title).trim() || proposal.title;
  const newAbstract = String(req.body.abstract ?? proposal.abstract).trim() || proposal.abstract;
  const notes = String(req.body.revision_notes ?? '').trim();
  const nextStatus: ProposalStatus = proposal.status === 'Draft' ? 'Pending Review' : 'Resubmitted';

  try {
    const nextVersion = runTransaction(() => {
      const maxRow = db.prepare('SELECT COALESCE(MAX(version_number), 0) AS m FROM proposal_versions WHERE proposal_id = ?').get(proposalId) as { m: number };
      const ver = maxRow.m + 1;

      db.prepare("INSERT INTO proposal_versions (proposal_id, version_number, document_path, uploaded_by, uploaded_at) VALUES (?, ?, ?, ?, datetime('now'))").run(
        proposalId,
        ver,
        saved.relativePath,
        auth.user.user_id,
      );

      db.prepare(
        "UPDATE proposals SET title = ?, abstract = ?, document_path = ?, status = ?, submitted_at = COALESCE(submitted_at, datetime('now')), updated_at = datetime('now') WHERE proposal_id = ?",
      ).run(newTitle, newAbstract, saved.relativePath, nextStatus, proposalId);

      const remarks = notes ? `Version ${ver} uploaded: ${notes}` : `Version ${ver} uploaded.`;
      recordStatusHistory(proposalId, proposal.status, nextStatus, auth.user.user_id, remarks);

      createNotification(auth.user.user_id, proposalId, `Version ${ver} uploaded for "${newTitle}".`);
      if (proposal.supervisor_id) {
        createNotification(
          proposal.supervisor_id,
          proposalId,
          `${auth.user.full_name} uploaded revised proposal (Version ${ver}) for "${newTitle}".`,
        );
      }
      return ver;
    });

    setFlash(auth.session, 'success', `Revised proposal (Version ${nextVersion}) uploaded successfully.`);
    res.redirect(`/student/proposal-details.php?id=${proposalId}`);
  } catch {
    if (fs.existsSync(saved.diskPath)) fs.unlinkSync(saved.diskPath);
    setFlash(auth.session, 'error', 'Failed to upload revised proposal.');
    res.redirect(redirectUrl);
  }
});

app.post('/actions/update-profile.php', (req, res) => {
  const auth = requireAuth(req, res);
  if (!auth) return;

  const redirectUrl = auth.user.role === 'admin' ? '/admin/settings.php' : auth.user.role === 'supervisor' ? '/supervisor/profile.php' : '/student/profile.php';
  if (!verifyCsrf(auth.session, req.body.csrf_token, req)) {
    setFlash(auth.session, 'error', 'Invalid security token.');
    res.redirect(redirectUrl);
    return;
  }

  const actionType = String(req.body.action_type ?? 'profile');
  if (actionType === 'profile') {
    const fullName = String(req.body.full_name ?? '').trim();
    const department = String(req.body.department ?? '').trim();
    if (!fullName || !department) {
      setFlash(auth.session, 'error', 'Full name and department cannot be empty.');
      res.redirect(redirectUrl);
      return;
    }
    db.prepare('UPDATE users SET full_name = ?, department = ? WHERE user_id = ?').run(fullName, department, auth.user.user_id);
    setFlash(auth.session, 'success', 'Profile information updated successfully.');
    res.redirect(redirectUrl);
    return;
  }

  if (actionType === 'password') {
    const cur = String(req.body.current_password ?? '');
    const next = String(req.body.new_password ?? '');
    const confirm = String(req.body.confirm_password ?? '');
    if (!cur || !next || !confirm) {
      setFlash(auth.session, 'error', 'All password fields are required.');
      res.redirect(redirectUrl);
      return;
    }
    if (next.length < 6) {
      setFlash(auth.session, 'error', 'New password must be at least 6 characters.');
      res.redirect(redirectUrl);
      return;
    }
    if (next !== confirm) {
      setFlash(auth.session, 'error', 'New password and confirmation do not match.');
      res.redirect(redirectUrl);
      return;
    }
    if (!verifyPassword(cur, auth.user.password_hash)) {
      setFlash(auth.session, 'error', 'Current password is incorrect.');
      res.redirect(redirectUrl);
      return;
    }
    db.prepare('UPDATE users SET password_hash = ? WHERE user_id = ?').run(hashPassword(next), auth.user.user_id);
    setFlash(auth.session, 'success', 'Password changed successfully.');
    res.redirect(redirectUrl);
    return;
  }

  res.redirect(redirectUrl);
});

app.post('/actions/mark-notification-read.php', upload.none(), (req, res) => {
  const session = getOrCreateSession(req, res);
  const user = getCurrentUser(session);
  const isAjax = String(req.headers['x-requested-with'] ?? '').toLowerCase() === 'xmlhttprequest';

  if (!user) {
    if (isAjax) {
      res.status(401).json({ ok: false, message: 'Unauthorized' });
    } else {
      res.redirect('/login.php');
    }
    return;
  }

  if (!verifyCsrf(session, req.body.csrf_token, req)) {
    if (isAjax) {
      res.status(403).json({ ok: false, message: 'Invalid security token' });
    } else {
      setFlash(session, 'error', 'Invalid security token.');
      res.redirect(roleHome(user.role));
    }
    return;
  }

  if (req.body.mark_all) {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(user.user_id);
  } else {
    const nid = Number(req.body.notification_id ?? 0);
    if (nid > 0) {
      db.prepare('UPDATE notifications SET is_read = 1 WHERE notification_id = ? AND user_id = ?').run(nid, user.user_id);
    }
  }

  const unread = getUnreadCount(user.user_id);
  if (isAjax) {
    res.json({ ok: true, unread_count: unread });
    return;
  }
  setFlash(session, 'success', 'Notifications updated.');
  res.redirect(roleHome(user.role));
});

// Error handler for multer file size limits
app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
  if (err && typeof err === 'object' && 'code' in err && (err as { code: string }).code === 'LIMIT_FILE_SIZE') {
    const session = getOrCreateSession(req, res);
    setFlash(session, 'error', 'File size exceeds the 10MB maximum upload limit.');
    res.redirect(req.headers.referer || '/student/submit-proposal.php');
    return;
  }
  next(err);
});

const PORT = Number(process.env.PORT) || 3000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`NILEST Proposal Portal running at http://localhost:${PORT}`);
});
