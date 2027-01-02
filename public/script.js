/* ==========================================================================
   PEC Cyber Security & Block Chain Domain — Interactive Scripts
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  initMobileNav();
  initHeroCanvas();
  initHeroOrbitAnimation();
  initTrackTabs();
  initFaqAccordion();
  initRegistrationPage();
  initSecretAdminShortcut();
});

/* 1. Mobile Navigation Toggle */
function initMobileNav() {
  const toggleBtn = document.getElementById('mobile-toggle');
  const navLinks = document.getElementById('nav-links');
  if (!toggleBtn || !navLinks) return;

  toggleBtn.addEventListener('click', () => {
    navLinks.classList.toggle('mobile-open');
  });

  navLinks.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => {
      navLinks.classList.remove('mobile-open');
    });
  });
}

/* 2. Animated Blockchain & Cyber Node Canvas */
function initHeroCanvas() {
  const canvas = document.getElementById('hero-canvas');
  if (!canvas) return;

  const ctx = canvas.getContext('2d');
  let width, height, nodes;
  const mouse = { x: null, y: null };

  function resize() {
    width = canvas.width = canvas.offsetWidth;
    height = canvas.height = canvas.offsetHeight;
    const count = Math.min(48, Math.max(20, Math.floor((width * height) / 22000)));
    nodes = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.45,
      vy: (Math.random() - 0.5) * 0.45,
      r: Math.random() * 2 + 1.4,
      isEmerald: Math.random() > 0.65,
    }));
  }

  window.addEventListener('resize', resize);
  canvas.parentElement.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;
  });
  canvas.parentElement.addEventListener('mouseleave', () => {
    mouse.x = null;
    mouse.y = null;
  });

  resize();

  function draw() {
    ctx.clearRect(0, 0, width, height);

    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      a.x += a.vx;
      a.y += a.vy;

      if (a.x < 0 || a.x > width) a.vx *= -1;
      if (a.y < 0 || a.y > height) a.vy *= -1;

      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 145) {
          const alpha = (1 - dist / 145) * 0.28;
          ctx.strokeStyle = `rgba(0, 229, 255, ${alpha})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }

      if (mouse.x !== null) {
        const md = Math.hypot(a.x - mouse.x, a.y - mouse.y);
        if (md < 170) {
          ctx.strokeStyle = `rgba(16, 185, 129, ${(1 - md / 170) * 0.45})`;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(mouse.x, mouse.y);
          ctx.stroke();
        }
      }

      ctx.fillStyle = a.isEmerald ? 'rgba(16, 185, 129, 0.85)' : 'rgba(0, 229, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2);
      ctx.fill();
    }

    requestAnimationFrame(draw);
  }

  draw();
}

/* 3. Interactive Track Tabs */
function initTrackTabs() {
  const tabBtns = document.querySelectorAll('.tab-btn');
  const tabPanels = document.querySelectorAll('.tab-panel');
  if (!tabBtns.length) return;

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-tab');
      tabBtns.forEach((b) => b.classList.remove('active'));
      tabPanels.forEach((p) => p.classList.remove('active'));

      btn.classList.add('active');
      const targetPanel = document.getElementById(targetId);
      if (targetPanel) targetPanel.classList.add('active');
    });
  });
}

/* 4. FAQ Accordion */
function initFaqAccordion() {
  const faqItems = document.querySelectorAll('.faq-item');
  if (!faqItems.length) return;

  faqItems.forEach((item) => {
    const btn = item.querySelector('.faq-question');
    btn.addEventListener('click', () => {
      const isOpen = item.classList.contains('open');
      faqItems.forEach((i) => i.classList.remove('open'));
      if (!isOpen) item.classList.add('open');
    });
  });
}

/* 5. Registration Page Logic (API + MongoDB) */
function initRegistrationPage() {
  const form = document.getElementById('domain-reg-form');
  if (!form) return;

  const nameInput = document.getElementById('name');
  const regNoInput = document.getElementById('registerNumber');
  const deptSelect = document.getElementById('department');
  const phoneInput = document.getElementById('phoneNumber');
  const mailInput = document.getElementById('mailId');

  const errorBanner = document.getElementById('form-error-banner');
  const submitBtn = document.getElementById('submit-btn');
  const modal = document.getElementById('success-modal');
  const modalPassId = document.getElementById('modal-pass-id');
  const modalStudentName = document.getElementById('modal-student-name');
  const closeModalBtn = document.getElementById('close-modal-btn');

  // Email OTP Verification state
  const sendOtpBtn = document.getElementById('send-reg-otp-btn');
  const otpBox = document.getElementById('reg-otp-box');
  const otpMsg = document.getElementById('reg-otp-msg');
  const otpCodeInput = document.getElementById('reg-otp-code');
  const confirmOtpBtn = document.getElementById('confirm-reg-otp-btn');
  const verifiedBadge = document.getElementById('mail-verified-badge');

  let challengeToken = '';
  let verifiedEmailToken = '';

  if (mailInput) {
    mailInput.addEventListener('input', () => {
      verifiedEmailToken = '';
      challengeToken = '';
      if (verifiedBadge) verifiedBadge.style.display = 'none';
      if (sendOtpBtn) {
        sendOtpBtn.disabled = false;
        sendOtpBtn.textContent = 'Verify';
      }
    });
  }

  if (sendOtpBtn) {
    sendOtpBtn.addEventListener('click', async () => {
      errorBanner.className = 'alert-banner';
      const mail = mailInput.value.trim();
      if (!mail || !mail.includes('@')) {
        errorBanner.textContent = 'Please enter a valid Mail ID first.';
        errorBanner.className = 'alert-banner error';
        return;
      }
      sendOtpBtn.disabled = true;
      sendOtpBtn.textContent = 'Sending...';
      try {
        const res = await fetch('/api/otp/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mailId: mail, purpose: 'register' }),
        });
        const data = await res.json();
        if (!res.ok) {
          errorBanner.textContent = data.error || 'Could not send verification code.';
          errorBanner.className = 'alert-banner error';
          sendOtpBtn.disabled = false;
          sendOtpBtn.textContent = 'Verify';
          return;
        }
        challengeToken = data.challengeToken;
        otpBox.style.display = 'block';
        otpMsg.textContent = `Enter the 6-digit code sent to ${mail}:`;
        otpCodeInput.focus();
        sendOtpBtn.disabled = false;
        sendOtpBtn.textContent = 'Resend';
      } catch {
        errorBanner.textContent = 'Network error sending verification code.';
        errorBanner.className = 'alert-banner error';
        sendOtpBtn.disabled = false;
        sendOtpBtn.textContent = 'Verify';
      }
    });
  }

  if (confirmOtpBtn) {
    confirmOtpBtn.addEventListener('click', async () => {
      errorBanner.className = 'alert-banner';
      const mail = mailInput.value.trim();
      const code = otpCodeInput.value.trim();
      if (!code || code.length < 6) {
        errorBanner.textContent = 'Please enter the 6-digit verification code.';
        errorBanner.className = 'alert-banner error';
        return;
      }
      confirmOtpBtn.disabled = true;
      confirmOtpBtn.textContent = 'Checking...';
      try {
        const res = await fetch('/api/otp/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mailId: mail, code, challengeToken }),
        });
        const data = await res.json();
        if (!res.ok) {
          errorBanner.textContent = data.error || 'Invalid code.';
          errorBanner.className = 'alert-banner error';
          return;
        }
        verifiedEmailToken = data.verifiedEmailToken;
        otpBox.style.display = 'none';
        verifiedBadge.style.display = 'inline';
        sendOtpBtn.textContent = '✓ Verified';
        sendOtpBtn.disabled = true;
        mailInput.readOnly = true;
      } catch {
        errorBanner.textContent = 'Network error verifying code.';
        errorBanner.className = 'alert-banner error';
      } finally {
        confirmOtpBtn.disabled = false;
        confirmOtpBtn.textContent = 'Confirm Code';
      }
    });
  }

  function getSelectedYear() {
    const checked = form.querySelector('input[name="year"]:checked');
    return checked ? checked.value : '';
  }

  if (closeModalBtn && modal) {
    closeModalBtn.addEventListener('click', () => {
      modal.classList.remove('open');
    });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorBanner.className = 'alert-banner';
    errorBanner.textContent = '';

    if (!verifiedEmailToken) {
      errorBanner.textContent = 'Please click Verify next to Mail ID and enter the verification code first.';
      errorBanner.className = 'alert-banner error';
      return;
    }

    const payload = {
      name: nameInput.value.trim(),
      year: getSelectedYear(),
      department: deptSelect.value,
      registerNumber: regNoInput.value.trim().toUpperCase(),
      phoneNumber: phoneInput.value.trim(),
      mailId: mailInput.value.trim(),
      verifiedEmailToken,
    };

    submitBtn.disabled = true;
    submitBtn.textContent = 'Submitting...';

    try {
      const res = await fetch('/api/registrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok) {
        errorBanner.textContent = data.error || 'Registration failed. Please check your details.';
        errorBanner.className = 'alert-banner error';
        return;
      }

      if (modal && modalPassId && modalStudentName) {
        modalPassId.textContent = data.student.passId;
        modalStudentName.textContent = data.student.name;
        modal.classList.add('open');
      }

      form.reset();
      verifiedEmailToken = '';
      challengeToken = '';
      if (verifiedBadge) verifiedBadge.style.display = 'none';
      if (mailInput) mailInput.readOnly = false;
      if (sendOtpBtn) {
        sendOtpBtn.disabled = false;
        sendOtpBtn.textContent = 'Verify';
      }
    } catch {
      errorBanner.textContent = 'Network error: Could not reach the registration server.';
      errorBanner.className = 'alert-banner error';
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML =
        'Submit <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><polyline points="20 6 9 17 4 12"/></svg>';
    }
  });
}

/* 6. Secret Admin Vault (Opens ONLY on Ctrl + Shift + Alt + A) */
function initSecretAdminShortcut() {
  let overlay = null;
  let allStudents = [];
  let allHackathons = [];
  let adminCsrfToken = '';

  function getCookie(name) {
    const match = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
    return match ? decodeURIComponent(match[1]) : '';
  }

  function getCsrf() {
    return adminCsrfToken || getCookie('pec_csrf');
  }

  function createCell(text, styles = {}, className = '') {
    const td = document.createElement('td');
    if (className) td.className = className;
    Object.assign(td.style, styles);
    td.textContent = text == null || text === '' ? '—' : String(text);
    return td;
  }

  function renderMessageRow(tbody, colSpan, text, color = '') {
    tbody.textContent = '';
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = colSpan;
    td.style.textAlign = 'center';
    td.style.padding = '24px';
    if (color) td.style.color = color;
    td.textContent = text;
    tr.appendChild(td);
    tbody.appendChild(tr);
  }

  function buildOverlay() {
    if (overlay) return overlay;
    overlay = document.createElement('div');
    overlay.className = 'admin-vault-overlay';
    overlay.id = 'admin-vault-overlay';
    overlay.innerHTML = `
      <div class="admin-vault-container">
        <button type="button" class="admin-vault-close" id="vault-close-btn" title="Close">✕</button>

        <div id="vault-login-view" class="admin-lock-box">
          <div style="width:62px;height:62px;margin:0 auto 16px;border-radius:18px;background:rgba(0,229,255,0.14);border:1px solid rgba(0,229,255,0.35);display:grid;place-items:center;color:var(--cyan);">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
              <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
            </svg>
          </div>
          <span class="pill pill--cyan" style="margin-bottom:10px;">RESTRICTED ADMIN VAULT</span>
          <h2 style="font-size:1.6rem;margin-bottom:6px;">Admin Authentication</h2>
          <p style="color:var(--text-secondary);font-size:0.9rem;margin-bottom:20px;">
            Enter coordinator credentials to access MongoDB registrations.
          </p>
          <div id="vault-login-err" style="display:none;padding:10px 14px;border-radius:8px;background:rgba(239,68,68,0.15);border:1px solid rgba(239,68,68,0.45);color:#fca5a5;font-size:0.86rem;margin-bottom:14px;text-align:left;"></div>
          <form id="vault-login-form" style="text-align:left;">
            <div class="form-group">
              <label for="vault-user">Username</label>
              <input type="text" id="vault-user" class="form-control" placeholder="Admin username" required autocomplete="username" />
            </div>
            <div class="form-group">
              <label for="vault-pass">Password</label>
              <input type="password" id="vault-pass" class="form-control" placeholder="Admin password" required autocomplete="current-password" />
            </div>
            <button type="submit" id="vault-login-btn" class="btn btn--primary btn--lg" style="width:100%;">Unlock Admin Portal</button>
          </form>
        </div>

        <div id="vault-dashboard-view" style="display:none;">
          <div class="admin-toolbar">
            <div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
                <span class="pill pill--emerald">AUTHENTICATED</span>
                <span class="pill pill--cyan" id="vault-db-badge">MONGODB</span>
                <span class="pill pill--amber">TOTAL: <strong id="vault-total">0</strong></span>
              </div>
              <h2 style="font-size:1.5rem;">Registered Students Database</h2>
            </div>
            <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
              <input type="text" id="vault-search" class="admin-search" placeholder="Search name, reg no, dept..." />
              <button type="button" id="vault-refresh-btn" class="btn btn--secondary btn--sm">↻ Refresh</button>
              <button type="button" id="vault-export-btn" class="btn btn--amber btn--sm">Export CSV</button>
              <button type="button" id="vault-logout-btn" class="btn btn--secondary btn--sm">🔒 Lock</button>
            </div>
          </div>

          <div style="display:flex;gap:10px;margin-bottom:18px;flex-wrap:wrap;">
            <button type="button" class="tab-btn active" id="vault-btn-students">👥 Registered Students</button>
            <button type="button" class="tab-btn" id="vault-btn-hackathons">🏆 Hackathon Submissions</button>
          </div>

          <div id="vault-panel-students" class="admin-table-card">
            <table class="admin-table">
              <thead>
                <tr>
                  <th>Pass ID</th>
                  <th>Name</th>
                  <th>Year</th>
                  <th>Department</th>
                  <th>Register Number</th>
                  <th>Phone Number</th>
                  <th>Mail ID</th>
                  <th>Registered At</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody id="vault-tbody">
                <tr><td colspan="9" style="text-align:center;padding:24px;">Loading...</td></tr>
              </tbody>
            </table>
          </div>

          <div id="vault-panel-hackathons" class="admin-table-card" style="display:none;">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:16px;">
              <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                <label for="vault-hack-month" style="font-size:0.85rem;color:var(--text-secondary);font-weight:600;">Filter by Month:</label>
                <select id="vault-hack-month" class="admin-search" style="min-width:170px;">
                  <option value="all">All Months</option>
                  <option value="0">January</option>
                  <option value="1">February</option>
                  <option value="2">March</option>
                  <option value="3">April</option>
                  <option value="4">May</option>
                  <option value="5">June</option>
                  <option value="6">July</option>
                  <option value="7">August</option>
                  <option value="8">September</option>
                  <option value="9">October</option>
                  <option value="10">November</option>
                  <option value="11">December</option>
                </select>
                <span class="pill pill--cyan">SHOWN: <strong id="vault-hack-count">0</strong></span>
              </div>
              <span style="font-size:0.78rem;color:var(--text-muted);">Records older than 4 months are auto-deleted from MongoDB.</span>
            </div>
            <table class="admin-table">
              <thead>
                <tr>
                  <th>Member ID</th>
                  <th>Student Name</th>
                  <th>Register No</th>
                  <th>Hackathon Name</th>
                  <th>Venue</th>
                  <th>Event Date</th>
                  <th>Submitted At</th>
                  <th>Certificate</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody id="vault-hack-tbody">
                <tr><td colspan="9" style="text-align:center;padding:24px;">Loading hackathon submissions...</td></tr>
              </tbody>
            </table>
          </div>

          <!-- Certificate Preview Popup Modal -->
          <div id="cert-preview-modal" style="display:none;position:fixed;inset:0;z-index:10000;background:rgba(3,7,18,0.88);padding:24px;overflow:auto;">
            <div style="max-width:860px;margin:20px auto;background:#0b1120;border:1px solid var(--border-cyan);border-radius:16px;padding:22px;">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;gap:12px;">
                <h3 id="cert-modal-title" style="font-size:1.15rem;">Certificate Preview</h3>
                <div style="display:flex;gap:10px;">
                  <a id="cert-modal-download" href="#" download class="btn btn--amber btn--sm">Download</a>
                  <button type="button" id="cert-modal-close" class="btn btn--secondary btn--sm">Close ✕</button>
                </div>
              </div>
              <div id="cert-modal-body" style="background:#050811;border-radius:10px;padding:12px;text-align:center;min-height:420px;"></div>
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    const loginView = document.getElementById('vault-login-view');
    const dashView = document.getElementById('vault-dashboard-view');
    const loginErr = document.getElementById('vault-login-err');
    const loginForm = document.getElementById('vault-login-form');
    const searchInput = document.getElementById('vault-search');

    function getToken() {
      return sessionStorage.getItem(TOKEN_KEY) || '';
    }

    function showLocked() {
      adminCsrfToken = '';
      loginView.style.display = 'block';
      dashView.style.display = 'none';
    }

    function renderRows(list) {
      document.getElementById('vault-total').textContent = list.length;
      const tbody = document.getElementById('vault-tbody');
      if (!list.length) {
        renderMessageRow(tbody, 9, 'No registrations found.');
        return;
      }
      tbody.textContent = '';
      list.forEach((s) => {
        const rid = s._id || s.passId;
        const dt = s.createdAt ? new Date(s.createdAt).toLocaleString() : '—';
        const tr = document.createElement('tr');
        tr.appendChild(createCell(s.passId, { color: 'var(--cyan)', fontWeight: '600' }, 'mono'));
        tr.appendChild(createCell(s.name, { color: 'var(--text-primary)', fontWeight: '600' }));
        tr.appendChild(createCell(s.year));
        tr.appendChild(createCell(s.department));
        tr.appendChild(createCell(s.registerNumber, {}, 'mono'));
        tr.appendChild(createCell(s.phoneNumber));
        tr.appendChild(createCell(s.mailId));
        tr.appendChild(createCell(dt, { fontSize: '0.78rem' }));

        const actionTd = document.createElement('td');
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn--danger';
        delBtn.textContent = 'Delete';
        delBtn.addEventListener('click', async () => {
          if (!confirm(`Delete "${s.name}" from MongoDB? This cannot be undone.`)) return;
          const res = await fetch(`/api/registrations/${encodeURIComponent(rid)}`, {
            method: 'DELETE',
            credentials: 'same-origin',
            headers: { 'X-CSRF-Token': getCsrf() },
          });
          if (res.status === 401) return showLocked();
          if (res.ok) fetchRecords();
          else alert('Failed to delete record.');
        });
        actionTd.appendChild(delBtn);
        tr.appendChild(actionTd);
        tbody.appendChild(tr);
      });
    }

    async function fetchRecords() {
      try {
        const res = await fetch('/api/registrations', { credentials: 'same-origin' });
        if (res.status === 401) return showLocked();
        const data = await res.json();
        allStudents = data.students || [];
        document.getElementById('vault-db-badge').textContent =
          data.storage === 'mongodb' ? 'MONGODB CONNECTED' : 'LOCAL FALLBACK';
        const q = (searchInput.value || '').trim().toLowerCase();
        renderRows(
          q
            ? allStudents.filter((s) =>
                [s.passId, s.name, s.year, s.department, s.registerNumber, s.phoneNumber, s.mailId]
                  .join(' ')
                  .toLowerCase()
                  .includes(q)
              )
            : allStudents
        );
      } catch {
        renderMessageRow(document.getElementById('vault-tbody'), 9, 'Failed to load records.', '#fca5a5');
      }
    }

    function renderHackathonRows(list) {
      const countEl = document.getElementById('vault-hack-count');
      if (countEl) countEl.textContent = list.length;
      const tbody = document.getElementById('vault-hack-tbody');
      if (!list.length) {
        renderMessageRow(tbody, 9, 'No hackathon submissions found for this filter.');
        return;
      }
      tbody.textContent = '';
      list.forEach((h) => {
        const submittedDt = h.createdAt ? new Date(h.createdAt).toLocaleString() : '—';
        const tr = document.createElement('tr');
        tr.appendChild(createCell(h.memberId, { color: 'var(--cyan)', fontWeight: '600' }, 'mono'));
        tr.appendChild(createCell(h.studentName, { color: 'var(--text-primary)', fontWeight: '600' }));
        tr.appendChild(createCell(h.registerNumber, {}, 'mono'));
        tr.appendChild(createCell(h.hackathonName, { color: 'var(--text-primary)' }));
        tr.appendChild(createCell(h.hackathonVenue));
        tr.appendChild(createCell(h.hackathonDate));
        tr.appendChild(createCell(submittedDt, { fontSize: '0.78rem' }));

        const certTd = document.createElement('td');
        const viewBtn = document.createElement('button');
        viewBtn.type = 'button';
        viewBtn.className = 'btn btn--secondary btn--sm';
        viewBtn.textContent = 'View Certificate';
        viewBtn.addEventListener('click', () => {
          const modal = document.getElementById('cert-preview-modal');
          const body = document.getElementById('cert-modal-body');
          const dl = document.getElementById('cert-modal-download');
          const certUrl = `/api/admin/hackathons/${encodeURIComponent(h._id)}/certificate`;
          document.getElementById('cert-modal-title').textContent = `${h.studentName} — ${h.hackathonName}`;
          dl.href = `${certUrl}?download=1`;
          dl.download = h.certificateName || 'certificate';

          body.textContent = '';
          if ((h.certificateType || '').includes('pdf')) {
            const iframe = document.createElement('iframe');
            iframe.src = certUrl;
            iframe.title = 'Certificate PDF Preview';
            iframe.style.width = '100%';
            iframe.style.height = '560px';
            iframe.style.border = 'none';
            iframe.style.borderRadius = '8px';
            body.appendChild(iframe);
          } else {
            const img = document.createElement('img');
            img.src = certUrl;
            img.alt = 'Student Hackathon Certificate';
            img.style.maxWidth = '100%';
            img.style.maxHeight = '560px';
            img.style.margin = '0 auto';
            img.style.borderRadius = '8px';
            body.appendChild(img);
          }
          modal.style.display = 'block';
        });
        certTd.appendChild(viewBtn);
        tr.appendChild(certTd);

        const delTd = document.createElement('td');
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn--danger';
        delBtn.textContent = 'Delete';
        delBtn.addEventListener('click', async () => {
          if (!confirm(`Delete hackathon submission "${h.hackathonName}" from MongoDB?`)) return;
          const res = await fetch(`/api/admin/hackathons/${encodeURIComponent(h._id)}`, {
            method: 'DELETE',
            credentials: 'same-origin',
            headers: { 'X-CSRF-Token': getCsrf() },
          });
          if (res.status === 401) return showLocked();
          if (res.ok) fetchHackathons();
          else alert('Failed to delete hackathon submission.');
        });
        delTd.appendChild(delBtn);
        tr.appendChild(delTd);
        tbody.appendChild(tr);
      });
    }

    function applyHackathonFilter() {
      const monthVal = document.getElementById('vault-hack-month')?.value || 'all';
      const q = (searchInput.value || '').trim().toLowerCase();
      const filtered = allHackathons.filter((h) => {
        if (monthVal !== 'all') {
          if (!h.createdAt) return false;
          const m = new Date(h.createdAt).getMonth();
          if (m !== Number(monthVal)) return false;
        }
        if (q) {
          const hay = [h.memberId, h.studentName, h.registerNumber, h.hackathonName, h.hackathonVenue, h.hackathonDate]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
      renderHackathonRows(filtered);
    }

    async function fetchHackathons() {
      try {
        const res = await fetch('/api/admin/hackathons', { credentials: 'same-origin' });
        if (res.status === 401) return showLocked();
        const data = await res.json();
        allHackathons = data.hackathons || [];
        applyHackathonFilter();
      } catch {
        renderMessageRow(
          document.getElementById('vault-hack-tbody'),
          9,
          'Failed to load hackathon submissions.',
          '#fca5a5'
        );
      }
    }

    document.getElementById('vault-hack-month').addEventListener('change', applyHackathonFilter);

    document.getElementById('cert-modal-close').addEventListener('click', () => {
      document.getElementById('cert-preview-modal').style.display = 'none';
    });

    document.getElementById('vault-btn-students').addEventListener('click', () => {
      document.getElementById('vault-btn-students').classList.add('active');
      document.getElementById('vault-btn-hackathons').classList.remove('active');
      document.getElementById('vault-panel-students').style.display = 'block';
      document.getElementById('vault-panel-hackathons').style.display = 'none';
    });

    document.getElementById('vault-btn-hackathons').addEventListener('click', () => {
      document.getElementById('vault-btn-hackathons').classList.add('active');
      document.getElementById('vault-btn-students').classList.remove('active');
      document.getElementById('vault-panel-hackathons').style.display = 'block';
      document.getElementById('vault-panel-students').style.display = 'none';
      fetchHackathons();
    });

    function showDashboard() {
      loginView.style.display = 'none';
      dashView.style.display = 'block';
      fetchRecords();
      fetchHackathons();
    }

    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      loginErr.style.display = 'none';
      const username = document.getElementById('vault-user').value.trim();
      const password = document.getElementById('vault-pass').value;
      const btn = document.getElementById('vault-login-btn');
      btn.disabled = true;
      btn.textContent = 'Verifying...';
      try {
        const res = await fetch('/api/admin/login', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password }),
        });
        const data = await res.json();
        if (!res.ok) {
          loginErr.textContent = data.error || 'Invalid credentials.';
          loginErr.style.display = 'block';
          return;
        }
        adminCsrfToken = data.csrfToken || '';
        loginForm.reset();
        showDashboard();
      } catch {
        loginErr.textContent = 'Network error.';
        loginErr.style.display = 'block';
      } finally {
        btn.disabled = false;
        btn.textContent = 'Unlock Admin Portal';
      }
    });

    document.getElementById('vault-close-btn').addEventListener('click', () => {
      overlay.classList.remove('open');
    });
    document.getElementById('vault-logout-btn').addEventListener('click', async () => {
      try {
        await fetch('/api/admin/logout', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'X-CSRF-Token': getCsrf() },
        });
      } catch {}
      showLocked();
    });
    document.getElementById('vault-refresh-btn').addEventListener('click', () => {
      fetchRecords();
      fetchHackathons();
    });
    searchInput.addEventListener('input', () => {
      const q = (searchInput.value || '').trim().toLowerCase();
      renderRows(
        q
          ? allStudents.filter((s) =>
              [s.passId, s.name, s.year, s.department, s.registerNumber, s.phoneNumber, s.mailId]
                .join(' ')
                .toLowerCase()
                .includes(q)
            )
          : allStudents
      );
      applyHackathonFilter();
    });
    document.getElementById('vault-export-btn').addEventListener('click', async () => {
      try {
        const res = await fetch('/api/registrations/export', {
          method: 'GET',
          credentials: 'same-origin',
        });
        if (res.status === 401) return showLocked();
        if (!res.ok) {
          alert('Failed to export CSV.');
          return;
        }
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'pec-cybersecurity-blockchain-students.csv';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      } catch {
        alert('Network error while exporting CSV.');
      }
    });

    (async () => {
      try {
        const res = await fetch('/api/admin/session', { credentials: 'same-origin' });
        if (res.ok) {
          const data = await res.json();
          if (data.authenticated) {
            adminCsrfToken = data.csrfToken || '';
            showDashboard();
            return;
          }
        }
      } catch {}
      showLocked();
    })();

    return overlay;
  }

  function openVault() {
    const v = buildOverlay();
    v.classList.add('open');
    const userInput = document.getElementById('vault-user');
    if (userInput && document.getElementById('vault-login-view').style.display !== 'none') {
      userInput.focus();
    }
  }

  window.addEventListener('keydown', (e) => {
    const isKeyA = e.code === 'KeyA' || (e.key && e.key.toLowerCase() === 'a');
    if (e.shiftKey && e.altKey && isKeyA) {
      e.preventDefault();
      e.stopPropagation();
      openVault();
    } else if (e.key === 'Escape' && overlay && overlay.classList.contains('open')) {
      overlay.classList.remove('open');
    }
  }, true);

  // Backup secret trigger: 5 quick clicks on the top-left shield icon
  const brandIcon = document.querySelector('.brand__icon');
  if (brandIcon) {
    let clickCount = 0;
    let clickTimer = null;
    brandIcon.addEventListener('click', (e) => {
      clickCount++;
      clearTimeout(clickTimer);
      if (clickCount >= 5) {
        e.preventDefault();
        clickCount = 0;
        openVault();
      } else {
        clickTimer = setTimeout(() => {
          clickCount = 0;
        }, 1200);
      }
    });
  }
}

/* 7. Circular 3D Blockchain Orbit Animation Around Hero Globe */
function initHeroOrbitAnimation() {
  const canvas = document.getElementById('hero-orbit-canvas');
  if (!canvas) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return;
  }

  const ctx = canvas.getContext('2d');
  let w = 0;
  let h = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  function resize() {
    w = canvas.offsetWidth;
    h = canvas.offsetHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
  }

  window.addEventListener('resize', resize);
  resize();

  const orbits = [
    { rx: 0.39, ry: 0.145, tilt: -0.26, speed: 0.00055, count: 6, color: '#00e5ff' },
    { rx: 0.35, ry: 0.135, tilt: 0.34, speed: -0.00042, count: 5, color: '#10b981' },
  ];

  function drawIsoCube(x, y, size, alpha, glowColor) {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 14;

    const s = size;
    const hY = s * 0.52;
    const hX = s * 0.86;

    // Top face
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.lineTo(hX, -hY);
    ctx.lineTo(0, 0);
    ctx.lineTo(-hX, -hY);
    ctx.closePath();
    ctx.fillStyle = 'rgba(0, 229, 255, 0.32)';
    ctx.fill();
    ctx.strokeStyle = glowColor;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Left face
    ctx.beginPath();
    ctx.moveTo(-hX, -hY);
    ctx.lineTo(0, 0);
    ctx.lineTo(0, s);
    ctx.lineTo(-hX, hY);
    ctx.closePath();
    ctx.fillStyle = 'rgba(14, 165, 233, 0.24)';
    ctx.fill();
    ctx.stroke();

    // Right face
    ctx.beginPath();
    ctx.moveTo(hX, -hY);
    ctx.lineTo(0, 0);
    ctx.lineTo(0, s);
    ctx.lineTo(hX, hY);
    ctx.closePath();
    ctx.fillStyle = 'rgba(16, 185, 129, 0.26)';
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  function render(time) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const cx = w * 0.55;
    const cy = h * 0.5;

    for (const orb of orbits) {
      const rx = w * orb.rx;
      const ry = h * orb.ry;
      const cosT = Math.cos(orb.tilt);
      const sinT = Math.sin(orb.tilt);

      // Draw orbital chain ring
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(orb.tilt);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.strokeStyle = orb.color === '#00e5ff' ? 'rgba(0, 229, 255, 0.28)' : 'rgba(16, 185, 129, 0.24)';
      ctx.lineWidth = 1.3;
      ctx.setLineDash([6, 6]);
      ctx.lineDashOffset = -(time * orb.speed * 40);
      ctx.stroke();
      ctx.restore();

      // Compute orbiting cube positions
      const pts = [];
      for (let i = 0; i < orb.count; i++) {
        const angle = time * orb.speed + (i * Math.PI * 2) / orb.count;
        const lx = Math.cos(angle) * rx;
        const ly = Math.sin(angle) * ry;
        const gx = cx + lx * cosT - ly * sinT;
        const gy = cy + lx * sinT + ly * cosT;
        const depth = Math.sin(angle); // -1 (back) to +1 (front)
        pts.push({ x: gx, y: gy, depth });
      }

      // Draw connecting chain links between adjacent cubes
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        const avgDepth = (a.depth + b.depth) * 0.5;
        ctx.save();
        ctx.strokeStyle =
          orb.color === '#00e5ff'
            ? `rgba(0, 229, 255, ${0.14 + (avgDepth + 1) * 0.16})`
            : `rgba(16, 185, 129, ${0.12 + (avgDepth + 1) * 0.15})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.restore();
      }

      // Draw isometric blockchain cubes sorted back-to-front
      pts.sort((a, b) => a.depth - b.depth);
      for (const p of pts) {
        const scale = 7.5 + (p.depth + 1) * 3.2;
        const alpha = 0.35 + (p.depth + 1) * 0.32;
        drawIsoCube(p.x, p.y, scale, Math.min(0.98, alpha), orb.color);
      }
    }

    requestAnimationFrame(render);
  }

  requestAnimationFrame(render);
}
