require('dotenv').config();
const dns = require('dns');
try {
  if (!process.env.VERCEL) {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
  }
} catch {}

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const express = require('express');
const mongoose = require('mongoose');

const Student = require('./models/Student');
const Hackathon = require('./models/Hackathon');
const Session = require('./models/Session');
const OtpChallenge = require('./models/OtpChallenge');
const { logSecurityEvent, pseudonymize } = require('./utils/logger');
const {
  validateRegistrationInput,
  validateHackathonInput,
} = require('./utils/validation');

let sendConfirmationEmail = async () => ({ sent: false, reason: 'Mailer unavailable' });
let sendOtpEmail = async () => ({ sent: false, reason: 'Mailer unavailable' });
try {
  ({ sendConfirmationEmail, sendOtpEmail } = require('./utils/mailer'));
} catch (err) {
  logSecurityEvent({
    eventType: 'MAILER_LOAD',
    outcome: 'WARN',
    severity: 'WARN',
    detail: err.message,
  });
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

const PORT = process.env.PORT || 8123;
const IS_PROD = Boolean(process.env.VERCEL || process.env.NODE_ENV === 'production');
const MONGODB_URI =
  process.env.MONGODB_URI || (!IS_PROD ? 'mongodb://127.0.0.1:27017/pec_cyber_blockchain' : '');

// Ephemeral per-process secret only in non-production if env is unset; never hardcoded.
const EPHEMERAL_DEV_SECRET = !IS_PROD ? crypto.randomBytes(32).toString('hex') : '';
const SESSION_SECRET = process.env.SESSION_SECRET || process.env.ADMIN_SECRET || EPHEMERAL_DEV_SECRET;

const ADMIN_SESSION_COOKIE = 'pec_admin_session';
const MEMBER_SESSION_COOKIE = 'pec_member_session';
const CSRF_COOKIE = 'pec_csrf';

const FALLBACK_DIR = path.join(__dirname, 'data');
const FALLBACK_FILE = path.join(FALLBACK_DIR, 'registrations.json');
const devMemorySessions = new Map();
const devMemoryOtps = new Map();
const rateLimitStore = new Map();

let dbConnected = false;

// ============================================================================
// Security Headers, CORS & Body Parsing
// ============================================================================

function getCspHeader() {
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob:",
    "connect-src 'self'",
    "frame-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), payment=(), usb=()'
  );
  res.setHeader('Content-Security-Policy', getCspHeader());
  if (req.secure || req.headers['x-forwarded-proto'] === 'https' || process.env.VERCEL) {
    res.setHeader(
      'Strict-Transport-Security',
      'max-age=63072000; includeSubDomains; preload'
    );
  }
  next();
});

// Strict Same-Origin / Allowlisted CORS
const ALLOWED_ORIGINS = new Set(
  [
    process.env.ALLOWED_ORIGIN,
    'https://pec-cybersecurity-blockchain.vercel.app',
    !IS_PROD ? `http://localhost:${PORT}` : null,
    !IS_PROD ? `http://127.0.0.1:${PORT}` : null,
  ].filter(Boolean)
);

app.use('/api', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');

  const origin = req.headers.origin;
  if (origin) {
    if (!ALLOWED_ORIGINS.has(origin)) {
      logSecurityEvent({
        eventType: 'CORS_REJECTED',
        outcome: 'DENIED',
        severity: 'WARN',
        req,
        status: 403,
      });
      return res.status(403).json({ error: 'Origin not allowed.' });
    }
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type,X-CSRF-Token');
  }

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  return next();
});

app.use(express.json({ limit: '5mb' }));
app.use(
  express.static(path.join(__dirname, 'public'), {
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('.html')) {
        res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      } else if (
        filePath.includes(`${path.sep}assets${path.sep}`) ||
        filePath.endsWith('.min.css') ||
        filePath.endsWith('.min.js')
      ) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    },
  })
);

// ============================================================================
// Helpers: Cookies, Rate Limiting, DB Connection, Password Verification
// ============================================================================

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const cookies = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  }
  return cookies;
}

function isHttpsRequest(req) {
  return Boolean(
    req.secure || req.headers['x-forwarded-proto'] === 'https' || process.env.VERCEL
  );
}

function setSessionCookies(req, res, cookieName, rawToken, csrfToken, maxAgeSeconds) {
  const secure = isHttpsRequest(req);
  const sameSite = cookieName === ADMIN_SESSION_COOKIE ? 'Strict' : 'Lax';
  const baseFlags = `Path=/; Max-Age=${maxAgeSeconds}; SameSite=${sameSite}${secure ? '; Secure' : ''}`;
  res.append('Set-Cookie', `${cookieName}=${encodeURIComponent(rawToken)}; HttpOnly; ${baseFlags}`);
  res.append('Set-Cookie', `${CSRF_COOKIE}=${encodeURIComponent(csrfToken)}; ${baseFlags}`);
}

function clearSessionCookies(req, res, cookieName) {
  const secure = isHttpsRequest(req);
  const sameSite = cookieName === ADMIN_SESSION_COOKIE ? 'Strict' : 'Lax';
  const baseFlags = `Path=/; Max-Age=0; SameSite=${sameSite}${secure ? '; Secure' : ''}`;
  res.append('Set-Cookie', `${cookieName}=; HttpOnly; ${baseFlags}`);
  res.append('Set-Cookie', `${CSRF_COOKIE}=; ${baseFlags}`);
}

function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function createRateLimiter({ windowMs, max, keyPrefix, message }) {
  return (req, res, next) => {
    const ip = getClientIp(req);
    const key = `${keyPrefix}:${pseudonymize(ip)}`;
    const now = Date.now();
    let timestamps = rateLimitStore.get(key) || [];
    timestamps = timestamps.filter((t) => now - t < windowMs);
    if (timestamps.length >= max) {
      logSecurityEvent({
        eventType: 'RATE_LIMIT_TRIGGERED',
        outcome: 'THROTTLED',
        severity: 'WARN',
        req,
        actor: ip,
        status: 429,
        detail: keyPrefix,
      });
      return res.status(429).json({ error: message || 'Too many requests. Please try again later.' });
    }
    timestamps.push(now);
    rateLimitStore.set(key, timestamps);
    return next();
  };
}

const adminLoginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  keyPrefix: 'admin_login',
  message: 'Too many admin login attempts. Please wait 15 minutes.',
});

const memberLoginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyPrefix: 'member_login',
  message: 'Too many login attempts. Please try again in 15 minutes.',
});

const otpSendLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 6,
  keyPrefix: 'otp_send',
  message: 'Too many verification code requests. Please wait before requesting another.',
});

const registrationLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyPrefix: 'registration',
  message: 'Too many registration requests from this network. Please wait.',
});

function readFallback() {
  if (IS_PROD) return [];
  try {
    if (!fs.existsSync(FALLBACK_FILE)) return [];
    return JSON.parse(fs.readFileSync(FALLBACK_FILE, 'utf8') || '[]');
  } catch {
    return [];
  }
}

function writeFallback(records) {
  if (IS_PROD) return;
  if (!fs.existsSync(FALLBACK_DIR)) {
    fs.mkdirSync(FALLBACK_DIR, { recursive: true });
  }
  fs.writeFileSync(FALLBACK_FILE, JSON.stringify(records, null, 2), 'utf8');
}

let connectPromise = null;

async function connectDatabase() {
  if (mongoose.connection.readyState === 1) {
    dbConnected = true;
    return;
  }
  if (!MONGODB_URI) {
    dbConnected = false;
    return;
  }
  if (!connectPromise) {
    connectPromise = mongoose
      .connect(MONGODB_URI, {
        serverSelectionTimeoutMS: 4000,
        socketTimeoutMS: 20000,
        maxPoolSize: 10,
        minPoolSize: 1,
        autoIndex: !IS_PROD,
      })
      .then(() => {
        dbConnected = true;
      })
      .catch((err) => {
        dbConnected = false;
        logSecurityEvent({
          eventType: 'DB_CONNECT',
          outcome: 'FAILURE',
          severity: 'ERROR',
          detail: err.message,
        });
      })
      .finally(() => {
        connectPromise = null;
      });
  }
  await connectPromise;
}

app.use('/api', async (req, res, next) => {
  await connectDatabase();
  next();
});

// ============================================================================
// Server-Side Session & CSRF Management
// ============================================================================

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

async function createServerSession({ role, subject, memberData = null, ttlMs }) {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const csrfToken = crypto.randomBytes(24).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + ttlMs);

  if (dbConnected) {
    await Session.create({
      tokenHash,
      role,
      subject,
      memberData,
      csrfToken,
      expiresAt,
    });
  } else if (!IS_PROD) {
    devMemorySessions.set(tokenHash, {
      tokenHash,
      role,
      subject,
      memberData,
      csrfToken,
      expiresAt,
    });
  } else {
    throw new Error('Database unavailable for session creation.');
  }

  return { rawToken, csrfToken };
}

async function revokeServerSession(rawToken) {
  if (!rawToken) return;
  const tokenHash = hashToken(rawToken);
  if (dbConnected) {
    await Session.deleteOne({ tokenHash }).catch(() => {});
  }
  devMemorySessions.delete(tokenHash);
}

async function lookupServerSession(rawToken, expectedRole) {
  if (!rawToken) return null;
  const tokenHash = hashToken(rawToken);
  let session = null;
  if (dbConnected) {
    session = await Session.findOne({
      tokenHash,
      role: expectedRole,
      expiresAt: { $gt: new Date() },
    }).lean();
  } else if (!IS_PROD) {
    const s = devMemorySessions.get(tokenHash);
    if (s && s.role === expectedRole && s.expiresAt > new Date()) {
      session = s;
    }
  }
  return session;
}

function timingSafeEqualStr(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyCsrfForRequest(req, session) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return true;
  const headerToken = req.headers['x-csrf-token'];
  const cookies = parseCookies(req);
  const cookieToken = cookies[CSRF_COOKIE];
  if (!headerToken || !cookieToken || !session?.csrfToken) return false;
  return (
    timingSafeEqualStr(headerToken, session.csrfToken) &&
    timingSafeEqualStr(cookieToken, session.csrfToken)
  );
}

async function requireAdmin(req, res, next) {
  const cookies = parseCookies(req);
  const rawToken = cookies[ADMIN_SESSION_COOKIE];
  const session = await lookupServerSession(rawToken, 'admin');
  if (!session) {
    logSecurityEvent({
      eventType: 'ADMIN_AUTHZ',
      outcome: 'DENIED',
      severity: 'WARN',
      req,
      status: 401,
      detail: 'Missing or invalid admin session cookie',
    });
    return res.status(401).json({ error: 'Unauthorized. Valid admin session required.' });
  }
  if (!verifyCsrfForRequest(req, session)) {
    logSecurityEvent({
      eventType: 'CSRF_VALIDATION',
      outcome: 'DENIED',
      severity: 'WARN',
      req,
      actor: session.subject,
      status: 403,
    });
    return res.status(403).json({ error: 'Invalid CSRF token.' });
  }
  req.admin = { username: session.subject, csrfToken: session.csrfToken };
  return next();
}

async function requireMember(req, res, next) {
  const cookies = parseCookies(req);
  const rawToken = cookies[MEMBER_SESSION_COOKIE];
  const session = await lookupServerSession(rawToken, 'member');
  if (!session || !session.memberData) {
    logSecurityEvent({
      eventType: 'MEMBER_AUTHZ',
      outcome: 'DENIED',
      severity: 'WARN',
      req,
      status: 401,
      detail: 'Missing or invalid member session cookie',
    });
    return res.status(401).json({ error: 'Unauthorized. Please log in to the Member Portal.' });
  }
  if (!verifyCsrfForRequest(req, session)) {
    logSecurityEvent({
      eventType: 'CSRF_VALIDATION',
      outcome: 'DENIED',
      severity: 'WARN',
      req,
      actor: session.subject,
      status: 403,
    });
    return res.status(403).json({ error: 'Invalid CSRF token.' });
  }
  req.member = session.memberData;
  req.memberCsrf = session.csrfToken;
  return next();
}

function verifyAdminCredentials(username, password) {
  const expectedUser = process.env.ADMIN_USERNAME;
  const passwordHash = process.env.ADMIN_PASSWORD_HASH;
  const plainPassword = process.env.ADMIN_PASSWORD;

  if (!expectedUser || (!passwordHash && !plainPassword)) {
    return { configured: false, ok: false };
  }

  const userMatch = timingSafeEqualStr(String(username || '').trim(), expectedUser);
  let passMatch = false;

  if (passwordHash && passwordHash.startsWith('scrypt$')) {
    const [, salt, expectedHex] = passwordHash.split('$');
    if (salt && expectedHex) {
      const derivedHex = crypto.scryptSync(String(password || ''), salt, 64).toString('hex');
      passMatch = timingSafeEqualStr(derivedHex, expectedHex);
    }
  } else if (plainPassword) {
    passMatch = timingSafeEqualStr(String(password || ''), plainPassword);
  }

  return { configured: true, ok: userMatch && passMatch };
}

// ============================================================================
// Health Check
// ============================================================================

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    database: dbConnected ? 'mongodb' : IS_PROD ? 'unavailable' : 'local-json-fallback',
    dbConnected,
  });
});

// ============================================================================
// Cryptographic OTP Send & Atomic Verification
// ============================================================================

function signPayload(obj) {
  if (!SESSION_SECRET) throw new Error('SESSION_SECRET not configured');
  const payload = Buffer.from(JSON.stringify(obj)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySignedPayload(token) {
  if (!SESSION_SECRET || !token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  if (!timingSafeEqualStr(sig, expectedSig)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.exp || Date.now() > data.exp) return null;
    return data;
  } catch {
    return null;
  }
}

function hashOtpCode(mailId, code) {
  return crypto
    .createHmac('sha256', SESSION_SECRET || 'dev-otp')
    .update(`${String(mailId).trim().toLowerCase()}:${String(code).trim()}`)
    .digest('hex');
}

app.post('/api/otp/send', otpSendLimiter, async (req, res) => {
  try {
    if (!SESSION_SECRET) {
      return res.status(503).json({ error: 'Server authentication is not configured.' });
    }
    const mailId = String(req.body?.mailId || '').trim().toLowerCase();
    const purpose = req.body?.purpose === 'portal' ? 'portal' : 'register';
    const memberId = String(req.body?.memberId || '').trim().toUpperCase();

    if (!mailId || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mailId)) {
      return res.status(400).json({ error: 'Please enter a valid Mail ID first.' });
    }

    // Cooldown check (30s per email + purpose)
    if (dbConnected) {
      const recent = await OtpChallenge.findOne({
        mailId,
        purpose,
        createdAt: { $gt: new Date(Date.now() - 30 * 1000) },
      }).lean();
      if (recent) {
        return res.status(429).json({
          error: 'Please wait 30 seconds before requesting another verification code.',
        });
      }
    }

    let shouldSend = true;
    if (purpose === 'portal') {
      if (!memberId) {
        return res.status(400).json({ error: 'Please enter your Unique Member ID first.' });
      }
      const student = dbConnected
        ? await Student.findOne({ passId: memberId, mailId }).lean()
        : readFallback().find(
            (s) =>
              String(s.passId).toUpperCase() === memberId &&
              String(s.mailId).toLowerCase() === mailId
          );
      if (!student) {
        shouldSend = false;
      }
    }

    // Always generate a challengeId and return a generic response for portal to prevent enumeration
    const code = String(crypto.randomInt(100000, 1000000));
    const codeHash = hashOtpCode(mailId, code);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    let challengeId = null;

    if (shouldSend) {
      if (dbConnected) {
        const doc = await OtpChallenge.create({
          mailId,
          purpose,
          memberId: purpose === 'portal' ? memberId : '',
          codeHash,
          ipHash: pseudonymize(getClientIp(req)),
          expiresAt,
        });
        challengeId = String(doc._id);
      } else if (!IS_PROD) {
        challengeId = crypto.randomUUID();
        devMemoryOtps.set(challengeId, {
          _id: challengeId,
          mailId,
          purpose,
          memberId: purpose === 'portal' ? memberId : '',
          codeHash,
          attempts: 0,
          consumed: false,
          expiresAt,
        });
      } else {
        return res.status(503).json({ error: 'Database unavailable.' });
      }

      const result = await sendOtpEmail(mailId, code, purpose);
      if (!result.sent) {
        logSecurityEvent({
          eventType: 'OTP_SEND',
          outcome: 'FAILURE',
          severity: 'ERROR',
          req,
          actor: mailId,
          status: 502,
          detail: result.reason,
        });
        return res.status(502).json({ error: 'Failed to send verification email.' });
      }
    } else {
      challengeId = crypto.randomBytes(12).toString('hex');
    }

    logSecurityEvent({
      eventType: 'OTP_SEND',
      outcome: shouldSend ? 'SUCCESS' : 'SUPPRESSED_UNKNOWN_MEMBER',
      severity: 'INFO',
      req,
      actor: mailId,
      status: 200,
      detail: purpose,
    });

    const challengeToken = signPayload({
      type: 'otp-ref',
      purpose,
      mailId,
      memberId: purpose === 'portal' ? memberId : '',
      challengeId,
      exp: expiresAt.getTime(),
    });

    return res.json({
      message: 'If the details are valid, a verification code has been sent to your Mail ID.',
      challengeToken,
    });
  } catch (err) {
    logSecurityEvent({
      eventType: 'OTP_SEND',
      outcome: 'ERROR',
      severity: 'ERROR',
      req,
      status: 500,
      detail: err.message,
    });
    return res.status(500).json({ error: 'Failed to send verification code.' });
  }
});

async function consumeOtpChallenge({ challengeToken, mailId, code, purpose, memberId = '' }) {
  const decoded = verifySignedPayload(challengeToken);
  if (
    !decoded ||
    decoded.type !== 'otp-ref' ||
    decoded.purpose !== purpose ||
    decoded.mailId !== mailId ||
    (purpose === 'portal' && decoded.memberId !== memberId)
  ) {
    return { ok: false, error: 'Invalid or expired verification session.' };
  }

  const expectedHash = hashOtpCode(mailId, code);

  if (dbConnected) {
    if (!mongoose.isValidObjectId(decoded.challengeId)) {
      return { ok: false, error: 'Invalid verification code or details.' };
    }

    // Atomic single-use consumption when codeHash matches and attempts < 5
    const consumedDoc = await OtpChallenge.findOneAndUpdate(
      {
        _id: decoded.challengeId,
        mailId,
        purpose,
        consumed: false,
        attempts: { $lt: 5 },
        expiresAt: { $gt: new Date() },
        codeHash: expectedHash,
      },
      { $set: { consumed: true }, $inc: { attempts: 1 } },
      { new: true }
    );

    if (consumedDoc) {
      return { ok: true };
    }

    // Increment failed attempt counter if challenge still active
    await OtpChallenge.updateOne(
      {
        _id: decoded.challengeId,
        consumed: false,
        attempts: { $lt: 5 },
        expiresAt: { $gt: new Date() },
      },
      { $inc: { attempts: 1 } }
    );
    return { ok: false, error: 'Invalid or expired verification code.' };
  }

  if (!IS_PROD) {
    const rec = devMemoryOtps.get(decoded.challengeId);
    if (!rec || rec.consumed || rec.attempts >= 5 || rec.expiresAt <= new Date()) {
      return { ok: false, error: 'Invalid or expired verification code.' };
    }
    rec.attempts += 1;
    if (!timingSafeEqualStr(rec.codeHash, expectedHash)) {
      return { ok: false, error: 'Invalid or expired verification code.' };
    }
    rec.consumed = true;
    return { ok: true };
  }

  return { ok: false, error: 'Database unavailable.' };
}

app.post('/api/otp/verify', async (req, res) => {
  try {
    const mailId = String(req.body?.mailId || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();
    const challengeToken = req.body?.challengeToken;

    if (!/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: 'Please enter a valid 6-digit code.' });
    }

    const result = await consumeOtpChallenge({
      challengeToken,
      mailId,
      code,
      purpose: 'register',
    });

    if (!result.ok) {
      logSecurityEvent({
        eventType: 'OTP_VERIFY',
        outcome: 'FAILURE',
        severity: 'WARN',
        req,
        actor: mailId,
        status: 400,
      });
      return res.status(400).json({ error: result.error });
    }

    const verifiedEmailToken = signPayload({
      type: 'verified-email',
      mailId,
      jti: crypto.randomUUID(),
      exp: Date.now() + 30 * 60 * 1000,
    });

    logSecurityEvent({
      eventType: 'OTP_VERIFY',
      outcome: 'SUCCESS',
      severity: 'INFO',
      req,
      actor: mailId,
      status: 200,
    });

    return res.json({
      message: 'Mail ID verified successfully!',
      verifiedEmailToken,
    });
  } catch (err) {
    return res.status(500).json({ error: 'Verification failed.' });
  }
});

// ============================================================================
// Student Registration (Server-Validated + Email Ownership Verified)
// ============================================================================

app.post('/api/registrations', registrationLimiter, async (req, res) => {
  try {
    if (IS_PROD && !dbConnected) {
      return res.status(503).json({ error: 'Registration database is temporarily unavailable.' });
    }

    const validation = validateRegistrationInput(req.body);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.error });
    }

    const { name, year, department, registerNumber, phoneNumber, mailId } = validation.data;
    const verified = verifySignedPayload(req.body?.verifiedEmailToken);
    if (!verified || verified.type !== 'verified-email' || verified.mailId !== mailId) {
      return res.status(400).json({
        error: 'Please verify your Mail ID with the verification code before submitting.',
      });
    }

    const passId = `PEC-CB-26-${crypto.randomInt(1000, 10000)}`;

    if (dbConnected) {
      const existing = await Student.findOne({ registerNumber }).lean();
      if (existing) {
        return res.status(409).json({
          error: 'This College Register Number is already registered.',
        });
      }

      const student = await Student.create({
        passId,
        name,
        year,
        department,
        registerNumber,
        phoneNumber,
        mailId,
      });

      const emailResult = await sendConfirmationEmail(student).catch((e) => ({
        sent: false,
        reason: e.message,
      }));

      logSecurityEvent({
        eventType: 'STUDENT_REGISTER',
        outcome: 'SUCCESS',
        severity: 'INFO',
        req,
        actor: registerNumber,
        status: 201,
      });

      return res.status(201).json({
        message: 'Student registered successfully.',
        emailSent: emailResult.sent,
        student: {
          passId: student.passId,
          name: student.name,
          registerNumber: student.registerNumber,
        },
      });
    }

    // Local non-production fallback only
    const records = readFallback();
    if (records.some((r) => r.registerNumber === registerNumber)) {
      return res.status(409).json({
        error: 'This College Register Number is already registered.',
      });
    }

    const student = {
      passId,
      name,
      year,
      department,
      registerNumber,
      phoneNumber,
      mailId,
      createdAt: new Date().toISOString(),
    };
    records.unshift(student);
    writeFallback(records);

    const emailResult = await sendConfirmationEmail(student).catch((e) => ({
      sent: false,
      reason: e.message,
    }));

    return res.status(201).json({
      message: 'Student registered (local dev store).',
      emailSent: emailResult.sent,
      student: {
        passId: student.passId,
        name: student.name,
        registerNumber: student.registerNumber,
      },
    });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({ error: 'This College Register Number is already registered.' });
    }
    logSecurityEvent({
      eventType: 'STUDENT_REGISTER',
      outcome: 'ERROR',
      severity: 'ERROR',
      req,
      status: 500,
      detail: err.message,
    });
    return res.status(500).json({ error: 'Failed to save registration.' });
  }
});

// ============================================================================
// Admin Authentication, Session Management, Export & Delete (RBAC: admin)
// ============================================================================

app.post('/api/admin/login', adminLoginLimiter, async (req, res) => {
  try {
    if (IS_PROD && !dbConnected) {
      return res.status(503).json({ error: 'Authentication service unavailable.' });
    }
    const { username, password } = req.body || {};
    const check = verifyAdminCredentials(username, password);
    if (!check.configured) {
      logSecurityEvent({
        eventType: 'ADMIN_LOGIN',
        outcome: 'MISCONFIGURED',
        severity: 'CRITICAL',
        req,
        status: 503,
      });
      return res.status(503).json({ error: 'Admin credentials are not configured on server.' });
    }

    if (!check.ok) {
      logSecurityEvent({
        eventType: 'ADMIN_LOGIN',
        outcome: 'FAILURE',
        severity: 'WARN',
        req,
        actor: username,
        status: 401,
      });
      return res.status(401).json({ error: 'Invalid admin username or password.' });
    }

    // Rotate any existing session
    const cookies = parseCookies(req);
    await revokeServerSession(cookies[ADMIN_SESSION_COOKIE]);

    const { rawToken, csrfToken } = await createServerSession({
      role: 'admin',
      subject: String(username).trim(),
      ttlMs: 2 * 60 * 60 * 1000, // 2 hours
    });

    setSessionCookies(req, res, ADMIN_SESSION_COOKIE, rawToken, csrfToken, 2 * 60 * 60);

    logSecurityEvent({
      eventType: 'ADMIN_LOGIN',
      outcome: 'SUCCESS',
      severity: 'INFO',
      req,
      actor: username,
      status: 200,
    });

    return res.json({ message: 'Login successful', csrfToken });
  } catch (err) {
    return res.status(500).json({ error: 'Admin login failed.' });
  }
});

app.get('/api/admin/session', async (req, res) => {
  const cookies = parseCookies(req);
  const session = await lookupServerSession(cookies[ADMIN_SESSION_COOKIE], 'admin');
  if (!session) return res.status(401).json({ authenticated: false });
  return res.json({ authenticated: true, csrfToken: session.csrfToken });
});

app.post('/api/admin/logout', requireAdmin, async (req, res) => {
  const cookies = parseCookies(req);
  await revokeServerSession(cookies[ADMIN_SESSION_COOKIE]);
  clearSessionCookies(req, res, ADMIN_SESSION_COOKIE);
  logSecurityEvent({
    eventType: 'ADMIN_LOGOUT',
    outcome: 'SUCCESS',
    severity: 'INFO',
    req,
    actor: req.admin.username,
    status: 200,
  });
  return res.json({ message: 'Logged out.' });
});

app.get('/api/registrations', requireAdmin, async (req, res) => {
  try {
    if (dbConnected) {
      const students = await Student.find().sort({ createdAt: -1 }).lean();
      return res.json({ storage: 'mongodb', count: students.length, students });
    }
    if (IS_PROD) return res.status(503).json({ error: 'Database unavailable.' });
    const students = readFallback();
    return res.json({ storage: 'local-json-fallback', count: students.length, students });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch registrations.' });
  }
});

app.delete('/api/registrations/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    if (dbConnected) {
      if (!mongoose.isValidObjectId(id)) {
        return res.status(400).json({ error: 'Invalid record identifier.' });
      }
      const deleted = await Student.findByIdAndDelete(id);
      if (!deleted) {
        return res.status(404).json({ error: 'Registration record not found.' });
      }
      logSecurityEvent({
        eventType: 'ADMIN_DELETE_STUDENT',
        outcome: 'SUCCESS',
        severity: 'WARN',
        req,
        actor: req.admin.username,
        status: 200,
        detail: deleted.passId,
      });
      return res.json({ message: 'Student registration deleted from MongoDB.', deletedId: id });
    }
    if (IS_PROD) return res.status(503).json({ error: 'Database unavailable.' });
    const records = readFallback();
    const filtered = records.filter((r) => r.passId !== id && r._id !== id);
    if (filtered.length === records.length) {
      return res.status(404).json({ error: 'Registration record not found.' });
    }
    writeFallback(filtered);
    return res.json({ message: 'Student registration deleted.', deletedId: id });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to delete registration.' });
  }
});

app.get('/api/registrations/export', requireAdmin, async (req, res) => {
  try {
    const students = dbConnected
      ? await Student.find().sort({ createdAt: -1 }).lean()
      : !IS_PROD
        ? readFallback()
        : null;

    if (!students) return res.status(503).json({ error: 'Database unavailable.' });

    const headers = [
      'Pass ID',
      'Name',
      'Year',
      'Department',
      'Register Number',
      'Phone Number',
      'Mail ID',
      'Registered At',
    ];
    const rows = students.map((s) =>
      [
        s.passId,
        s.name,
        s.year,
        s.department,
        s.registerNumber,
        s.phoneNumber,
        s.mailId,
        s.createdAt,
      ]
        .map((v) => `"${String(v || '').replace(/"/g, '""')}"`)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');

    logSecurityEvent({
      eventType: 'ADMIN_EXPORT_CSV',
      outcome: 'SUCCESS',
      severity: 'WARN',
      req,
      actor: req.admin.username,
      status: 200,
      detail: `exported=${students.length}`,
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="pec-cybersecurity-blockchain-students.csv"'
    );
    return res.send(csv);
  } catch (err) {
    return res.status(500).json({ error: 'Failed to export CSV.' });
  }
});

// ============================================================================
// Member Portal Auth, Hackathon Uploads & Ownership-Checked Certificate Routes
// ============================================================================

app.post('/api/member/login', memberLoginLimiter, async (req, res) => {
  try {
    if (IS_PROD && !dbConnected) {
      return res.status(503).json({ error: 'Authentication service unavailable.' });
    }
    const memberId = String(req.body?.memberId || '').trim().toUpperCase();
    const mailId = String(req.body?.mailId || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();
    const challengeToken = req.body?.challengeToken;

    if (!memberId || !mailId || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: 'Member ID, Mail ID, and 6-digit code are required.' });
    }

    const otpCheck = await consumeOtpChallenge({
      challengeToken,
      mailId,
      code,
      purpose: 'portal',
      memberId,
    });

    if (!otpCheck.ok) {
      logSecurityEvent({
        eventType: 'MEMBER_LOGIN',
        outcome: 'FAILURE',
        severity: 'WARN',
        req,
        actor: mailId,
        status: 401,
      });
      return res.status(401).json({ error: 'Invalid credentials or verification code.' });
    }

    const student = dbConnected
      ? await Student.findOne({ passId: memberId, mailId }).lean()
      : readFallback().find(
          (s) =>
            String(s.passId).toUpperCase() === memberId &&
            String(s.mailId).toLowerCase() === mailId
        );

    if (!student) {
      return res.status(401).json({ error: 'Invalid credentials or verification code.' });
    }

    const cookies = parseCookies(req);
    await revokeServerSession(cookies[MEMBER_SESSION_COOKIE]);

    const memberPayload = {
      memberId: student.passId,
      name: student.name,
      registerNumber: student.registerNumber,
      department: student.department,
      year: student.year,
      mailId: student.mailId,
    };

    const { rawToken, csrfToken } = await createServerSession({
      role: 'member',
      subject: student.passId,
      memberData: memberPayload,
      ttlMs: 4 * 60 * 60 * 1000, // 4 hours
    });

    setSessionCookies(req, res, MEMBER_SESSION_COOKIE, rawToken, csrfToken, 4 * 60 * 60);

    logSecurityEvent({
      eventType: 'MEMBER_LOGIN',
      outcome: 'SUCCESS',
      severity: 'INFO',
      req,
      actor: student.passId,
      status: 200,
    });

    return res.json({
      message: 'Member login successful.',
      csrfToken,
      member: memberPayload,
    });
  } catch (err) {
    return res.status(500).json({ error: 'Login failed.' });
  }
});

app.get('/api/member/session', async (req, res) => {
  const cookies = parseCookies(req);
  const session = await lookupServerSession(cookies[MEMBER_SESSION_COOKIE], 'member');
  if (!session) return res.status(401).json({ authenticated: false });
  return res.json({
    authenticated: true,
    csrfToken: session.csrfToken,
    member: session.memberData,
  });
});

app.post('/api/member/logout', requireMember, async (req, res) => {
  const cookies = parseCookies(req);
  await revokeServerSession(cookies[MEMBER_SESSION_COOKIE]);
  clearSessionCookies(req, res, MEMBER_SESSION_COOKIE);
  logSecurityEvent({
    eventType: 'MEMBER_LOGOUT',
    outcome: 'SUCCESS',
    severity: 'INFO',
    req,
    actor: req.member.memberId,
    status: 200,
  });
  return res.json({ message: 'Logged out.' });
});

app.post('/api/member/hackathons', requireMember, async (req, res) => {
  try {
    if (!dbConnected) return res.status(503).json({ error: 'Database unavailable.' });

    const validation = validateHackathonInput(req.body);
    if (!validation.valid) {
      logSecurityEvent({
        eventType: 'CERTIFICATE_UPLOAD',
        outcome: 'REJECTED',
        severity: 'WARN',
        req,
        actor: req.member.memberId,
        status: 400,
        detail: validation.error,
      });
      return res.status(400).json({ error: validation.error });
    }

    const {
      hackathonName,
      hackathonVenue,
      hackathonDate,
      certificateName,
      certificateType,
      certificateData,
    } = validation.data;

    const entry = await Hackathon.create({
      memberId: req.member.memberId,
      studentName: req.member.name,
      registerNumber: req.member.registerNumber,
      mailId: req.member.mailId,
      hackathonName,
      hackathonVenue,
      hackathonDate,
      certificateName,
      certificateType,
      certificateData,
    });

    logSecurityEvent({
      eventType: 'CERTIFICATE_UPLOAD',
      outcome: 'SUCCESS',
      severity: 'INFO',
      req,
      actor: req.member.memberId,
      status: 201,
      detail: certificateType,
    });

    return res.status(201).json({
      message: 'Hackathon details saved.',
      hackathon: {
        _id: entry._id,
        hackathonName: entry.hackathonName,
        hackathonVenue: entry.hackathonVenue,
        hackathonDate: entry.hackathonDate,
        certificateName: entry.certificateName,
        certificateType: entry.certificateType,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to save hackathon details.' });
  }
});

async function pruneOldHackathons() {
  if (!dbConnected) return 0;
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - 4);
  const result = await Hackathon.deleteMany({ createdAt: { $lt: cutoff } });
  if (result.deletedCount > 0) {
    logSecurityEvent({
      eventType: 'HACKATHON_AUTOPRUNE',
      outcome: 'SUCCESS',
      severity: 'INFO',
      detail: `deleted=${result.deletedCount} (>4 months old)`,
    });
  }
  return result.deletedCount;
}

app.get('/api/member/hackathons', requireMember, async (req, res) => {
  try {
    if (!dbConnected) return res.json({ hackathons: [] });
    await pruneOldHackathons();
    const hackathons = await Hackathon.find({ memberId: req.member.memberId })
      .select('-certificateData')
      .sort({ createdAt: -1 })
      .lean();
    return res.json({ hackathons });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load hackathon submissions.' });
  }
});

function sendCertificateBinary(res, doc, download = false) {
  const match = String(doc.certificateData || '').match(
    /^data:(application\/pdf|image\/png|image\/jpeg);base64,([A-Za-z0-9+/=]+)$/
  );
  if (!match) {
    return res.status(422).json({ error: 'Stored certificate format is invalid.' });
  }
  const mimeType = match[1];
  const buffer = Buffer.from(match[2], 'base64');
  const safeName = String(doc.certificateName || 'certificate').replace(/[^a-zA-Z0-9._-]/g, '_');
  const disposition = download ? 'attachment' : 'inline';

  res.setHeader('Content-Type', mimeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `${disposition}; filename="${safeName}"`);
  return res.send(buffer);
}

app.get('/api/member/hackathons/:id/certificate', requireMember, async (req, res) => {
  try {
    if (!dbConnected) return res.status(503).json({ error: 'Database unavailable.' });
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid hackathon ID.' });
    }
    const doc = await Hackathon.findOne({
      _id: req.params.id,
      memberId: req.member.memberId,
    }).lean();
    if (!doc) {
      return res.status(404).json({ error: 'Certificate not found.' });
    }
    return sendCertificateBinary(res, doc, req.query.download === '1');
  } catch (err) {
    return res.status(500).json({ error: 'Failed to retrieve certificate.' });
  }
});

app.get('/api/admin/hackathons', requireAdmin, async (req, res) => {
  try {
    if (!dbConnected) return res.status(503).json({ error: 'Database unavailable.' });
    await pruneOldHackathons();
    const hackathons = await Hackathon.find()
      .select('-certificateData')
      .sort({ createdAt: -1 })
      .lean();
    return res.json({ storage: 'mongodb', count: hackathons.length, hackathons });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch hackathon submissions.' });
  }
});

app.get('/api/admin/hackathons/:id/certificate', requireAdmin, async (req, res) => {
  try {
    if (!dbConnected) return res.status(503).json({ error: 'Database unavailable.' });
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid hackathon ID.' });
    }
    const doc = await Hackathon.findById(req.params.id).lean();
    if (!doc) {
      return res.status(404).json({ error: 'Certificate not found.' });
    }
    return sendCertificateBinary(res, doc, req.query.download === '1');
  } catch (err) {
    return res.status(500).json({ error: 'Failed to retrieve certificate.' });
  }
});

app.delete('/api/admin/hackathons/:id', requireAdmin, async (req, res) => {
  try {
    if (!dbConnected) return res.status(503).json({ error: 'Database unavailable.' });
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid hackathon ID.' });
    }
    const deleted = await Hackathon.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Hackathon record not found.' });
    logSecurityEvent({
      eventType: 'ADMIN_DELETE_HACKATHON',
      outcome: 'SUCCESS',
      severity: 'WARN',
      req,
      actor: req.admin.username,
      status: 200,
      detail: deleted.memberId,
    });
    return res.json({ message: 'Hackathon submission deleted from MongoDB.' });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to delete hackathon submission.' });
  }
});

if (require.main === module) {
  connectDatabase().then(() => {
    app.listen(PORT, () => {
      console.log(`🚀 PEC Cyber Security & Block Chain server running at http://localhost:${PORT}`);
    });
  });
}

module.exports = app;
