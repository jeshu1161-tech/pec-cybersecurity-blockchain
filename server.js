require('dotenv').config();
const dns = require('dns');
try {
  if (!process.env.VERCEL) {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
  }
} catch {}
const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const Student = require('./models/Student');

const app = express();
const PORT = process.env.PORT || 8123;
const MONGODB_URI =
  process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/pec_cyber_blockchain';

const FALLBACK_DIR = path.join(__dirname, 'data');
const FALLBACK_FILE = path.join(FALLBACK_DIR, 'registrations.json');

let dbConnected = false;

app.use(cors());
app.use(express.json());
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

// Register a student
app.post('/api/registrations', async (req, res) => {
  try {
    const { name, year, department, registerNumber, phoneNumber, mailId } = req.body;

    if (!name || !year || !department || !registerNumber || !phoneNumber || !mailId) {
      return res.status(400).json({
        error: 'All 6 fields (name, year, department, registerNumber, phoneNumber, mailId) are required.',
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

      return res.status(201).json({
        message: 'Student registered in MongoDB successfully.',
        storage: 'mongodb',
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

    return res.status(201).json({
      message: 'Student registered (local JSON fallback — connect MongoDB URI in .env for MongoDB storage).',
      storage: 'local-json-fallback',
      student,
    });
  } catch (err) {
    console.error('Registration error:', err);
    return res.status(500).json({ error: 'Failed to save registration.' });
  }
});

// Get all registered students
app.get('/api/registrations', async (req, res) => {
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

// Export CSV from database
app.get('/api/registrations/export', async (req, res) => {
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

module.exports = app;
