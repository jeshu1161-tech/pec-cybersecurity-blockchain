/* ==========================================================================
   PEC Cyber Security & Block Chain — Member Portal (HttpOnly Session + CSRF)
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  const loginView = document.getElementById('member-login-view');
  const dashView = document.getElementById('member-dashboard-view');
  const logoutBtn = document.getElementById('member-logout-btn');
  const loginErr = document.getElementById('member-login-err');
  const hackMsgBox = document.getElementById('hack-msg-box');
  const portalSendOtpBtn = document.getElementById('portal-send-otp-btn');
  const portalOtpGroup = document.getElementById('portal-otp-group');

  let memberCsrfToken = '';
  let portalChallengeToken = '';

  function getCookie(name) {
    const match = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
    return match ? decodeURIComponent(match[1]) : '';
  }

  function getCsrf() {
    return memberCsrfToken || getCookie('pec_csrf');
  }

  function showMemberLogin() {
    memberCsrfToken = '';
    loginView.style.display = 'block';
    dashView.style.display = 'none';
    logoutBtn.style.display = 'none';
  }

  function showMemberDashboard(member) {
    document.getElementById('dash-member-id').textContent = member.memberId || '';
    document.getElementById('dash-member-name').textContent = member.name || 'Member';
    document.getElementById('dash-member-meta').textContent =
      `${member.registerNumber || ''} • ${member.department || ''} (${member.year || ''}) • ${member.mailId || ''}`;
    loginView.style.display = 'none';
    dashView.style.display = 'block';
    logoutBtn.style.display = 'inline-flex';
    loadMyHackathons();
  }

  async function checkSessionOnLoad() {
    try {
      const res = await fetch('/api/member/session', { credentials: 'same-origin' });
      if (!res.ok) return showMemberLogin();
      const data = await res.json();
      if (data.authenticated && data.member) {
        memberCsrfToken = data.csrfToken || '';
        showMemberDashboard(data.member);
      } else {
        showMemberLogin();
      }
    } catch {
      showMemberLogin();
    }
  }

  async function loadMyHackathons() {
    const tbody = document.getElementById('my-hacks-tbody');
    tbody.textContent = '';
    try {
      const res = await fetch('/api/member/hackathons', { credentials: 'same-origin' });
      if (res.status === 401) return showMemberLogin();
      const data = await res.json();
      const list = data.hackathons || [];
      if (!list.length) {
        const tr = document.createElement('tr');
        const td = document.createElement('td');
        td.colSpan = 4;
        td.style.textAlign = 'center';
        td.style.padding = '20px';
        td.textContent = 'No hackathons submitted yet.';
        tr.appendChild(td);
        tbody.appendChild(tr);
        return;
      }

      list.forEach((h) => {
        const tr = document.createElement('tr');

        const tdName = document.createElement('td');
        tdName.style.color = 'var(--text-primary)';
        tdName.style.fontWeight = '600';
        tdName.textContent = h.hackathonName || '';
        tr.appendChild(tdName);

        const tdVenue = document.createElement('td');
        tdVenue.textContent = h.hackathonVenue || '';
        tr.appendChild(tdVenue);

        const tdDate = document.createElement('td');
        tdDate.textContent = h.hackathonDate || '';
        tr.appendChild(tdDate);

        const tdCert = document.createElement('td');
        const dlLink = document.createElement('a');
        dlLink.href = `/api/member/hackathons/${encodeURIComponent(h._id)}/certificate?download=1`;
        dlLink.className = 'btn btn--secondary btn--sm';
        dlLink.textContent = 'Download';
        tdCert.appendChild(dlLink);
        tr.appendChild(tdCert);

        tbody.appendChild(tr);
      });
    } catch {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 4;
      td.style.textAlign = 'center';
      td.style.padding = '20px';
      td.style.color = '#fca5a5';
      td.textContent = 'Failed to load submissions.';
      tr.appendChild(td);
      tbody.appendChild(tr);
    }
  }

  portalSendOtpBtn.addEventListener('click', async () => {
    loginErr.className = 'alert-box';
    const memberId = document.getElementById('memberId').value.trim();
    const mailId = document.getElementById('memberMailId').value.trim();
    if (!memberId || !mailId) {
      loginErr.textContent = 'Enter both your Unique Member ID and Mail ID first.';
      loginErr.className = 'alert-box error';
      return;
    }
    portalSendOtpBtn.disabled = true;
    portalSendOtpBtn.textContent = 'Sending...';
    try {
      const res = await fetch('/api/otp/send', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memberId, mailId, purpose: 'portal' }),
      });
      const data = await res.json();
      if (!res.ok) {
        loginErr.textContent = data.error || 'Could not send verification code.';
        loginErr.className = 'alert-box error';
        portalSendOtpBtn.disabled = false;
        portalSendOtpBtn.textContent = 'Verify';
        return;
      }
      portalChallengeToken = data.challengeToken;
      portalOtpGroup.style.display = 'flex';
      document.getElementById('portalOtpCode').required = true;
      document.getElementById('portalOtpCode').focus();
      loginErr.textContent = `If your Member ID and Mail ID match, a code was sent to ${mailId}.`;
      loginErr.className = 'alert-box success';
      portalSendOtpBtn.disabled = false;
      portalSendOtpBtn.textContent = 'Resend';
    } catch {
      loginErr.textContent = 'Network error sending verification code.';
      loginErr.className = 'alert-box error';
      portalSendOtpBtn.disabled = false;
      portalSendOtpBtn.textContent = 'Verify';
    }
  });

  document.getElementById('member-login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    loginErr.className = 'alert-box';
    const memberId = document.getElementById('memberId').value.trim();
    const mailId = document.getElementById('memberMailId').value.trim();
    const code = document.getElementById('portalOtpCode').value.trim();

    if (!portalChallengeToken || !code) {
      loginErr.textContent = 'Please click Verify next to Mail ID and enter the 6-digit code first.';
      loginErr.className = 'alert-box error';
      return;
    }

    const btn = document.getElementById('member-login-btn');
    btn.disabled = true;
    btn.textContent = 'Verifying & Signing in...';

    try {
      const res = await fetch('/api/member/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memberId, mailId, code, challengeToken: portalChallengeToken }),
      });
      const data = await res.json();
      if (!res.ok) {
        loginErr.textContent = data.error || 'Invalid credentials.';
        loginErr.className = 'alert-box error';
        return;
      }
      memberCsrfToken = data.csrfToken || '';
      e.target.reset();
      portalChallengeToken = '';
      portalOtpGroup.style.display = 'none';
      showMemberDashboard(data.member);
    } catch {
      loginErr.textContent = 'Network error. Please try again.';
      loginErr.className = 'alert-box error';
    } finally {
      btn.disabled = false;
      btn.textContent = 'Sign In to Member Portal';
    }
  });

  document.getElementById('hackathon-submit-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    hackMsgBox.className = 'alert-box';
    const fileInput = document.getElementById('certificateFile');
    const file = fileInput.files[0];
    if (!file) return;

    if (file.size > 3 * 1024 * 1024) {
      hackMsgBox.textContent = 'Certificate file must be under 3 MB.';
      hackMsgBox.className = 'alert-box error';
      return;
    }

    const btn = document.getElementById('hack-submit-btn');
    btn.disabled = true;
    btn.textContent = 'Uploading...';

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await fetch('/api/member/hackathons', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': getCsrf(),
          },
          body: JSON.stringify({
            hackathonName: document.getElementById('hackathonName').value.trim(),
            hackathonVenue: document.getElementById('hackathonVenue').value.trim(),
            hackathonDate: document.getElementById('hackathonDate').value,
            certificateName: file.name,
            certificateType: file.type || 'application/pdf',
            certificateData: reader.result,
          }),
        });
        if (res.status === 401) return showMemberLogin();
        const data = await res.json();
        if (!res.ok) {
          hackMsgBox.textContent = data.error || 'Submission failed.';
          hackMsgBox.className = 'alert-box error';
          return;
        }
        hackMsgBox.textContent = 'Hackathon details and certificate submitted successfully!';
        hackMsgBox.className = 'alert-box success';
        e.target.reset();
        loadMyHackathons();
      } catch {
        hackMsgBox.textContent = 'Network error while uploading.';
        hackMsgBox.className = 'alert-box error';
      } finally {
        btn.disabled = false;
        btn.textContent = 'Submit Hackathon & Certificate';
      }
    };
    reader.readAsDataURL(file);
  });

  logoutBtn.addEventListener('click', async () => {
    try {
      await fetch('/api/member/logout', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'X-CSRF-Token': getCsrf() },
      });
    } catch {}
    showMemberLogin();
  });

  document.getElementById('refresh-my-hacks').addEventListener('click', loadMyHackathons);
  checkSessionOnLoad();
});
