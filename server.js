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
const cors = require('cors');
const mongoose = require('mongoose');
const Student = require('./models/Student');
const Hackathon = require('./models/Hackathon');
let sendConfirmationEmail = async () => ({ sent: false, reason: 'Mailer unavailable' });
let sendOtpEmail = async () => ({ sent: false, reason: 'Mailer unavailable' });
try {
  ({ sendConfirmationEmail, sendOtpEmail } = require('./utils/mailer'));
} catch (err) {
  console.warn('⚠️  Mailer load warning:', err.message);
}

const app = express();
const PORT = process.env.PORT || 8123;
const MONGODB_URI =
  process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/pec_cyber_blockchain';

const FALLBACK_DIR = path.join(__dirname, 'data');
const FALLBACK_FILE = path.join(FALLBACK_DIR, 'registrations.json');

let dbConnected = false;

app.use(cors());
app.use(express.json({ limit: '6mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Helper for local JSON fallback when MongoDB daemon/Atlas is not yet reachable
function readFallback() {
  try {
    if (!fs.existsSync(FALLBACK_FILE)) return [];
    return JSON.parse(fs.readFileSync(FALLBACK_FILE, 'utf8') || '[]');
  } catch {
    return [];
  }
}

function writeFallback(records) {
  if (!fs.existsSync(FALLBACK_DIR)) {
    fs.mkdirSync(FALLBACK_DIR, { recursive: true });
  }
  fs.writeFileSync(FALLBACK_FILE, JSON.stringify(records, null, 2), 'utf8');
}

async function connectDatabase() {
  if (mongoose.connection.readyState === 1) {
    dbConnected = true;
    return;
  }
  if (!process.env.MONGODB_URI && process.env.VERCEL) {
    dbConnected = false;
    return;
  }
  try {
    await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 4000 });
    dbConnected = true;
    console.log(`✅ Connected to MongoDB`);
  } catch (err) {
    dbConnected = false;
    console.warn(
      `⚠️  MongoDB not reachable (${err.message}). Using local JSON fallback at data/registrations.json until MONGODB_URI is configured.`
    );
  }
}

// Ensure DB connection is attempted before handling API requests (for Vercel serverless)
app.use('/api', async (req, res, next) => {
  await connectDatabase();
  next();
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    database: dbConnected ? 'mongodb' : 'local-json-fallback',
    dbConnected,
  });
});

// ============================================================================
// Email OTP Verification (Stateless HMAC-SHA256 + Brevo)
// ============================================================================

function signPayload(obj) {
  const payload = Buffer.from(JSON.stringify(obj)).toString('base64url');
  const sig = crypto.createHmac('sha256', ADMIN_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function hashOtpCode(mailId, code) {
  return crypto
    .createHmac('sha256', ADMIN_SECRET)
    .update(`${String(mailId).trim().toLowerCase()}:${String(code).trim()}`)
    .digest('hex');
}

// Send 6-digit OTP to Mail ID via Brevo
app.post('/api/otp/send', async (req, res) => {
  try {
    const mailId = String(req.body?.mailId || '').trim().toLowerCase();
    const purpose = req.body?.purpose === 'portal' ? 'portal' : 'register';
    const memberId = String(req.body?.memberId || '').trim().toUpperCase();

    if (!mailId || !mailId.includes('@')) {
      return res.status(400).json({ error: 'Please enter a valid Mail ID first.' });
    }

    if (purpose === 'portal') {
      if (!memberId) {
        return res.status(400).json({ error: 'Please enter your Unique Member ID first.' });
      }
      const student = dbConnected
        ? await Student.findOne({ passId: memberId, mailId }).lean()
        : readFallback().find(
            (s) => String(s.passId).toUpperCase() === memberId && String(s.mailId).toLowerCase() === mailId
          );
      if (!student) {
        return res.status(401).json({
          error: 'Invalid Member ID or Mail ID. Please check your confirmation email.',
        });
      }
    }

    const code = String(Math.floor(100000 + Math.random() * 900000));
    const result = await sendOtpEmail(mailId, code, purpose);
    if (!result.sent) {
      return res.status(502).json({ error: result.reason || 'Failed to send verification email.' });
    }

    const challengeToken = signPayload({
      type: 'otp-challenge',
      purpose,
      mailId,
      codeHash: hashOtpCode(mailId, code),
      exp: Date.now() + 10 * 60 * 1000,
    });

    return res.json({
      message: `Verification code sent to ${mailId}.`,
      challengeToken,
    });
  } catch (err) {
    console.error('OTP send error:', err);
    return res.status(500).json({ error: 'Failed to send verification code.' });
  }
});

// Verify 6-digit OTP for Registration
app.post('/api/otp/verify', (req, res) => {
  const mailId = String(req.body?.mailId || '').trim().toLowerCase();
  const code = String(req.body?.code || '').trim();
  const challengeToken = req.body?.challengeToken;

  const decoded = verifyAdminToken(challengeToken);
  if (!decoded || decoded.type !== 'otp-challenge' || decoded.mailId !== mailId) {
    return res.status(400).json({ error: 'Invalid or expired verification session. Please click Verify again.' });
  }

  if (decoded.codeHash !== hashOtpCode(mailId, code)) {
    return res.status(400).json({ error: 'Incorrect verification code. Please check your email and try again.' });
  }

  const verifiedEmailToken = signPayload({
    type: 'verified-email',
    mailId,
    exp: Date.now() + 30 * 60 * 1000,
  });

  return res.json({
    message: 'Mail ID verified successfully!',
    verifiedEmailToken,
  });
});

// Register a student
app.post('/api/registrations', async (req, res) => {
  try {
    const { name, year, department, registerNumber, phoneNumber, mailId, verifiedEmailToken } = req.body;

    if (!name || !year || !department || !registerNumber || !phoneNumber || !mailId) {
      return res.status(400).json({
        error: 'All 6 fields (name, year, department, registerNumber, phoneNumber, mailId) are required.',
      });
    }

    const cleanMail = String(mailId).trim().toLowerCase();
    const verified = verifyAdminToken(verifiedEmailToken);
    if (!verified || verified.type !== 'verified-email' || verified.mailId !== cleanMail) {
      return res.status(400).json({
        error: 'Please verify your Mail ID with the verification code before submitting.',
      });
    }

    const cleanRegNo = String(registerNumber).trim().toUpperCase();
    const passId = `PEC-CB-26-${Math.floor(1000 + Math.random() * 9000)}`;

    if (dbConnected) {
      const existing = await Student.findOne({ registerNumber: cleanRegNo });
      if (existing) {
        return res.status(409).json({
          error: `Register Number ${cleanRegNo} is already registered (Pass ID: ${existing.passId}).`,
        });
      }

      const student = await Student.create({
        passId,
        name: String(name).trim(),
        year: String(year).trim(),
        department: String(department).trim(),
        registerNumber: cleanRegNo,
        phoneNumber: String(phoneNumber).trim(),
        mailId: String(mailId).trim().toLowerCase(),
      });

      const emailResult = await sendConfirmationEmail(student).catch((e) => ({
        sent: false,
        reason: e.message,
      }));

      return res.status(201).json({
        message: 'Student registered in MongoDB successfully.',
        storage: 'mongodb',
        emailSent: emailResult.sent,
        student,
      });
    }

    // Fallback storage
    const records = readFallback();
    const existing = records.find((r) => r.registerNumber === cleanRegNo);
    if (existing) {
      return res.status(409).json({
        error: `Register Number ${cleanRegNo} is already registered (Pass ID: ${existing.passId}).`,
      });
    }

    const student = {
      passId,
      name: String(name).trim(),
      year: String(year).trim(),
      department: String(department).trim(),
      registerNumber: cleanRegNo,
      phoneNumber: String(phoneNumber).trim(),
      mailId: String(mailId).trim().toLowerCase(),
      createdAt: new Date().toISOString(),
    };
    records.unshift(student);
    writeFallback(records);

    const emailResult = await sendConfirmationEmail(student).catch((e) => ({
      sent: false,
      reason: e.message,
    }));

    return res.status(201).json({
      message: 'Student registered (local JSON fallback — connect MongoDB URI in .env for MongoDB storage).',
      storage: 'local-json-fallback',
      emailSent: emailResult.sent,
      student,
    });
  } catch (err) {
    console.error('Registration error:', err);
    return res.status(500).json({ error: 'Failed to save registration.' });
  }
});

const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'pec_admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'CyberPEC@2026';
const ADMIN_SECRET = process.env.ADMIN_SECRET || 'pec-cb-2026-hmac-secret-key-9f4a';

function signAdminToken(username) {
  const payload = Buffer.from(
    JSON.stringify({ user: username, exp: Date.now() + 12 * 60 * 60 * 1000 })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', ADMIN_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  const expectedSig = crypto
    .createHmac('sha256', ADMIN_SECRET)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.exp || Date.now() > data.exp) return null;
    return data;
  } catch {
    return null;
  }
}

function requireAdmin(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const queryToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';
  const decoded = verifyAdminToken(bearerToken || queryToken);
  if (!decoded) {
    return res.status(401).json({ error: 'Unauthorized. Valid admin credentials required.' });
  }
  req.admin = decoded;
  return next();
}

// Admin Login
app.post('/api/admin/login', (req, res) => {
  const { username, password } = req.body || {};
  if (
    String(username || '').trim() === ADMIN_USERNAME &&
    String(password || '') === ADMIN_PASSWORD
  ) {
    const token = signAdminToken(ADMIN_USERNAME);
    return res.json({ message: 'Login successful', token, username: ADMIN_USERNAME });
  }
  return res.status(401).json({ error: 'Invalid admin username or password.' });
});

// Get all registered students (Admin Protected)
app.get('/api/registrations', requireAdmin, async (req, res) => {
  try {
    if (dbConnected) {
      const students = await Student.find().sort({ createdAt: -1 }).lean();
      return res.json({ storage: 'mongodb', count: students.length, students });
    }
    const students = readFallback();
    return res.json({ storage: 'local-json-fallback', count: students.length, students });
  } catch (err) {
    console.error('Fetch registrations error:', err);
    return res.status(500).json({ error: 'Failed to fetch registrations.' });
  }
});

// Delete a student registration by ID or Pass ID (Admin Protected)
app.delete('/api/registrations/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    if (dbConnected) {
      const deleted = await Student.findByIdAndDelete(id);
      if (!deleted) {
        return res.status(404).json({ error: 'Registration record not found.' });
      }
      return res.json({
        message: 'Student registration deleted from MongoDB.',
        deletedId: id,
      });
    }

    const records = readFallback();
    const filtered = records.filter((r) => r.passId !== id && r._id !== id);
    if (filtered.length === records.length) {
      return res.status(404).json({ error: 'Registration record not found.' });
    }
    writeFallback(filtered);
    return res.json({ message: 'Student registration deleted.', deletedId: id });
  } catch (err) {
    console.error('Delete registration error:', err);
    return res.status(500).json({ error: 'Failed to delete registration.' });
  }
});

// Export CSV from database (Admin Protected)
app.get('/api/registrations/export', requireAdmin, async (req, res) => {
  try {
    const students = dbConnected
      ? await Student.find().sort({ createdAt: -1 }).lean()
      : readFallback();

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

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="pec-cybersecurity-blockchain-students.csv"'
    );
    return res.send(csv);
  } catch (err) {
    console.error('Export error:', err);
    return res.status(500).json({ error: 'Failed to export CSV.' });
  }
});

if (require.main === module) {
  connectDatabase().then(() => {
    app.listen(PORT, () => {
      console.log(`🚀 PEC Cyber Security & Block Chain server running at http://localhost:${PORT}`);
    });
  });
}

// ============================================================================
// Member Portal Authentication & Hackathon Submission APIs
// ============================================================================

function signMemberToken(student) {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'member',
      memberId: student.passId,
      name: student.name,
      registerNumber: student.registerNumber,
      mailId: student.mailId,
      exp: Date.now() + 24 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', ADMIN_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function requireMember(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const decoded = verifyAdminToken(token);
  if (!decoded || decoded.role !== 'member') {
    return res.status(401).json({ error: 'Unauthorized. Please log in with your Member ID and Mail ID.' });
  }
  req.member = decoded;
  return next();
}

// Member Login (Unique Member ID + Mail ID + Email OTP)
app.post('/api/member/login', async (req, res) => {
  try {
    const memberId = String(req.body?.memberId || '').trim().toUpperCase();
    const mailId = String(req.body?.mailId || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();
    const challengeToken = req.body?.challengeToken;

    if (!memberId || !mailId) {
      return res.status(400).json({ error: 'Member ID and Mail ID are required.' });
    }

    const decoded = verifyAdminToken(challengeToken);
    if (!decoded || decoded.type !== 'otp-challenge' || decoded.purpose !== 'portal' || decoded.mailId !== mailId) {
      return res.status(400).json({ error: 'Please click Verify Mail to receive a login code first.' });
    }

    if (decoded.codeHash !== hashOtpCode(mailId, code)) {
      return res.status(401).json({ error: 'Incorrect verification code. Please check your email.' });
    }

    let student = null;
    if (dbConnected) {
      student = await Student.findOne({ passId: memberId, mailId }).lean();
    } else {
      student = readFallback().find(
        (s) => String(s.passId).toUpperCase() === memberId && String(s.mailId).toLowerCase() === mailId
      );
    }

    if (!student) {
      return res.status(401).json({ error: 'Invalid Member ID or Mail ID. Please check your confirmation email.' });
    }

    const token = signMemberToken(student);
    return res.json({
      message: 'Member login successful.',
      token,
      member: {
        memberId: student.passId,
        name: student.name,
        registerNumber: student.registerNumber,
        department: student.department,
        year: student.year,
        mailId: student.mailId,
      },
    });
  } catch (err) {
    console.error('Member login error:', err);
    return res.status(500).json({ error: 'Login failed.' });
  }
});

// Submit Hackathon Details & Certificate (Member Protected)
app.post('/api/member/hackathons', requireMember, async (req, res) => {
  try {
    const {
      hackathonName,
      hackathonVenue,
      hackathonDate,
      certificateName,
      certificateType,
      certificateData,
    } = req.body || {};

    if (!hackathonName || !hackathonVenue || !hackathonDate || !certificateData) {
      return res.status(400).json({
        error: 'Hackathon Name, Venue, Date, and Certificate file are all required.',
      });
    }

    if (String(certificateData).length > 4.5 * 1024 * 1024) {
      return res.status(413).json({
        error: 'Certificate file is too large. Please upload a file under 3 MB.',
      });
    }

    if (dbConnected) {
      const entry = await Hackathon.create({
        memberId: req.member.memberId,
        studentName: req.member.name,
        registerNumber: req.member.registerNumber,
        mailId: req.member.mailId,
        hackathonName: String(hackathonName).trim(),
        hackathonVenue: String(hackathonVenue).trim(),
        hackathonDate: String(hackathonDate).trim(),
        certificateName: String(certificateName || 'certificate').trim(),
        certificateType: String(certificateType || 'application/pdf').trim(),
        certificateData: String(certificateData),
      });
      return res.status(201).json({ message: 'Hackathon details saved to MongoDB.', hackathon: entry });
    }

    return res.status(503).json({ error: 'MongoDB is not connected.' });
  } catch (err) {
    console.error('Hackathon submit error:', err);
    return res.status(500).json({ error: 'Failed to save hackathon details.' });
  }
});

// Get Logged-in Member's Hackathon Submissions
app.get('/api/member/hackathons', requireMember, async (req, res) => {
  try {
    if (!dbConnected) return res.json({ hackathons: [] });
    const hackathons = await Hackathon.find({ memberId: req.member.memberId })
      .sort({ createdAt: -1 })
      .lean();
    return res.json({ hackathons });
  } catch (err) {
    console.error('Member hackathons fetch error:', err);
    return res.status(500).json({ error: 'Failed to load hackathon submissions.' });
  }
});

// Admin: Get All Hackathon Submissions
app.get('/api/admin/hackathons', requireAdmin, async (req, res) => {
  try {
    if (!dbConnected) return res.json({ storage: 'offline', count: 0, hackathons: [] });
    const hackathons = await Hackathon.find().sort({ createdAt: -1 }).lean();
    return res.json({ storage: 'mongodb', count: hackathons.length, hackathons });
  } catch (err) {
    console.error('Admin hackathons fetch error:', err);
    return res.status(500).json({ error: 'Failed to fetch hackathon submissions.' });
  }
});

// Admin: Delete a Hackathon Submission from MongoDB
app.delete('/api/admin/hackathons/:id', requireAdmin, async (req, res) => {
  try {
    if (!dbConnected) return res.status(503).json({ error: 'MongoDB not connected.' });
    const deleted = await Hackathon.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Hackathon record not found.' });
    return res.json({ message: 'Hackathon submission deleted from MongoDB.' });
  } catch (err) {
    console.error('Admin hackathon delete error:', err);
    return res.status(500).json({ error: 'Failed to delete hackathon submission.' });
  }
});

module.exports = app;
