const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');

// Ensure isolated test environment with non-production local store if DB not mocked
process.env.NODE_ENV = 'test';
delete process.env.VERCEL;
process.env.MONGODB_URI = '';
process.env.ADMIN_USERNAME = 'test_admin';
const testPass = 'TestAdmin!2026';
const salt = crypto.randomBytes(16).toString('hex');
const derived = crypto.scryptSync(testPass, salt, 64).toString('hex');
process.env.ADMIN_PASSWORD_HASH = `scrypt$${salt}$${derived}`;
process.env.SESSION_SECRET = crypto.randomBytes(32).toString('hex');
delete process.env.BREVO_API_KEY;

const app = require('../server');

let server;
let baseUrl;

function extractCookies(setCookieHeaders = []) {
  const map = {};
  for (const raw of setCookieHeaders) {
    const first = raw.split(';')[0];
    const idx = first.indexOf('=');
    if (idx > 0) {
      map[first.slice(0, idx).trim()] = first.slice(idx + 1).trim();
    }
  }
  return map;
}

async function req(path, opts = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: opts.method || 'GET',
    headers: {
      ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
      ...(opts.headers || {}),
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return {
    status: res.status,
    headers: res.headers,
    text,
    json,
    setCookies: res.headers.getSetCookie ? res.headers.getSetCookie() : [],
  };
}

test.before(async () => {
  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('1. Security headers present and X-Powered-By suppressed', async () => {
  const home = await req('/');
  assert.equal(home.status, 200);
  assert.equal(home.headers.get('x-powered-by'), null);
  assert.equal(home.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(home.headers.get('x-frame-options'), 'DENY');
  assert.equal(home.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  assert.ok(home.headers.get('content-security-policy')?.includes("script-src 'self'"));
  assert.ok(home.headers.get('permissions-policy')?.includes('camera=()'));

  const health = await req('/api/health');
  assert.equal(health.status, 200);
  assert.ok(health.headers.get('cache-control')?.includes('no-store'));
});

test('2. Unauthenticated requests denied across protected routes and methods', async () => {
  const checks = [
    ['GET', '/api/registrations'],
    ['HEAD', '/api/registrations'],
    ['DELETE', '/api/registrations/123'],
    ['GET', '/api/registrations/export'],
    ['GET', '/api/admin/hackathons'],
    ['GET', '/api/member/hackathons'],
    ['POST', '/api/member/hackathons'],
  ];
  for (const [method, path] of checks) {
    const r = await req(path, { method });
    assert.equal(r.status, 401, `${method} ${path} should return 401`);
  }
});

test('3. Registration rejects unverified email and NoSQL operator injection', async () => {
  const inj = await req('/api/registrations', {
    method: 'POST',
    body: {
      name: { $ne: '' },
      year: '3rd Year',
      department: 'CSE',
      registerNumber: '111523104001',
      phoneNumber: '9876543210',
      mailId: 'dummy@example.com',
    },
  });
  assert.equal(inj.status, 400);

  const unverified = await req('/api/registrations', {
    method: 'POST',
    body: {
      name: 'Synthetic Student',
      year: '3rd Year',
      department: 'CSE',
      registerNumber: '111523104001',
      phoneNumber: '9876543210',
      mailId: 'dummy@example.com',
    },
  });
  assert.equal(unverified.status, 400);
});

test('4. Admin login, CSRF enforcement, no-store CSV export, and server-side logout revocation', async () => {
  const badLogin = await req('/api/admin/login', {
    method: 'POST',
    body: { username: 'test_admin', password: 'WrongPassword' },
  });
  assert.equal(badLogin.status, 401);

  const login = await req('/api/admin/login', {
    method: 'POST',
    body: { username: 'test_admin', password: testPass },
  });
  assert.equal(login.status, 200);
  const cookies = extractCookies(login.setCookies);
  assert.ok(cookies.pec_admin_session);
  assert.ok(cookies.pec_csrf);
  const cookieHeader = `pec_admin_session=${cookies.pec_admin_session}; pec_csrf=${cookies.pec_csrf}`;

  // Export without ?token= using cookie
  const exp = await req('/api/registrations/export', {
    headers: { Cookie: cookieHeader },
  });
  assert.equal(exp.status, 200);
  assert.ok(exp.headers.get('cache-control')?.includes('no-store'));
  assert.ok(exp.headers.get('content-disposition')?.includes('attachment'));

  // Logout without CSRF must fail 403
  const badLogout = await req('/api/admin/logout', {
    method: 'POST',
    headers: { Cookie: cookieHeader },
  });
  assert.equal(badLogout.status, 403);

  // Logout with CSRF revokes session on server
  const goodLogout = await req('/api/admin/logout', {
    method: 'POST',
    headers: { Cookie: cookieHeader, 'X-CSRF-Token': login.json.csrfToken },
  });
  assert.equal(goodLogout.status, 200);

  // Reusing old cookie after server logout must return 401
  const afterLogout = await req('/api/registrations', {
    headers: { Cookie: cookieHeader },
  });
  assert.equal(afterLogout.status, 401);
});

test('5. Certificate magic-byte validation rejects disguised executable', () => {
  const { validateCertificateUpload } = require('../utils/validation');
  const fakeExeBase64 = Buffer.from('MZ\x90\x00ThisIsAnExePayload').toString('base64');
  const bad = validateCertificateUpload({
    certificateName: 'evil.pdf',
    certificateType: 'application/pdf',
    certificateData: `data:application/pdf;base64,${fakeExeBase64}`,
  });
  assert.equal(bad.valid, false);

  const validPdfBase64 = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF').toString('base64');
  const good = validateCertificateUpload({
    certificateName: 'valid_cert.pdf',
    certificateType: 'application/pdf',
    certificateData: `data:application/pdf;base64,${validPdfBase64}`,
  });
  assert.equal(good.valid, true);
  assert.equal(good.mimeType, 'application/pdf');
});
