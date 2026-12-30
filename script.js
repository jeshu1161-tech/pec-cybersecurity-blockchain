/* ==========================================================================
   PEC Cyber Security & Block Chain Domain — Interactive Scripts
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  initMobileNav();
  initHeroCanvas();
  initTrackTabs();
  initFaqAccordion();
  initRegistrationPage();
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

  function getSelectedYear() {
    const checked = form.querySelector('input[name="year"]:checked');
    return checked ? checked.value : '';
  }

  async function loadDirectory() {
    const tbody = document.getElementById('directory-tbody');
    const countEl = document.getElementById('reg-count-display');
    try {
      const res = await fetch('/api/registrations');
      const data = await res.json();
      const students = data.students || [];

      if (countEl) countEl.textContent = students.length;

      if (!tbody) return;
      if (!students.length) {
        tbody.innerHTML =
          '<tr><td colspan="7" style="text-align:center; padding:24px;">No students registered yet. Be the first to join!</td></tr>';
        return;
      }

      tbody.innerHTML = students
        .map(
          (s) => `
          <tr>
            <td class="mono" style="color: var(--cyan); font-weight:600;">${escapeHtml(s.passId)}</td>
            <td style="color: var(--text-primary); font-weight:600;">${escapeHtml(s.name)}</td>
            <td>${escapeHtml(s.year)}</td>
            <td>${escapeHtml(s.department)}</td>
            <td class="mono">${escapeHtml(s.registerNumber)}</td>
            <td>${escapeHtml(s.phoneNumber)}</td>
            <td>${escapeHtml(s.mailId)}</td>
          </tr>
        `
        )
        .join('');
    } catch {
      if (tbody) {
        tbody.innerHTML =
          '<tr><td colspan="7" style="text-align:center; padding:24px; color:#fca5a5;">Unable to load directory from server.</td></tr>';
      }
    }
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  loadDirectory();

  const refreshBtn = document.getElementById('refresh-directory-btn');
  if (refreshBtn) refreshBtn.addEventListener('click', loadDirectory);

  if (closeModalBtn && modal) {
    closeModalBtn.addEventListener('click', () => {
      modal.classList.remove('open');
    });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorBanner.className = 'alert-banner';
    errorBanner.textContent = '';

    const payload = {
      name: nameInput.value.trim(),
      year: getSelectedYear(),
      department: deptSelect.value,
      registerNumber: regNoInput.value.trim().toUpperCase(),
      phoneNumber: phoneInput.value.trim(),
      mailId: mailInput.value.trim(),
    };

    submitBtn.disabled = true;
    submitBtn.textContent = 'Saving to Database...';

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
      loadDirectory();
    } catch {
      errorBanner.textContent = 'Network error: Could not reach the registration server.';
      errorBanner.className = 'alert-banner error';
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML =
        'Submit &amp; Save to Database <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><polyline points="20 6 9 17 4 12"/></svg>';
    }
  });
}
