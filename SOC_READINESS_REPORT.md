# SOC 2 Readiness & Incident Response Report — PEC Cybersecurity & Blockchain Domain

> **Disclaimer**: This document is an engineering readiness assessment and control matrix. It is **not** a SOC 2 attestation or certification. Formal SOC 2 Type I/II attestation requires an independent CPA firm and organizational evidence over time.

---

## 1. Trust Services Criteria Control Matrix

| Domain | Control | Status | Evidence / Notes |
|---|---|---|---|
| **Security** | Authentication & Session Management | **Verified (Code)** | `HttpOnly` `SameSite` `Secure` cookies, MongoDB TTL `Session` store, rotation on login, CSRF tokens, server-side logout revocation (`server.js`, `models/Session.js`). |
| **Security** | Role-Based Access Control (RBAC) | **Verified (Code)** | `requireAdmin` and `requireMember` middleware; ownership check (`memberId`) on `/api/member/hackathons/:id/certificate`. |
| **Security** | Credential & Secret Protection | **Partial** | Hardcoded admin credentials removed; `scrypt` hashing (`ADMIN_PASSWORD_HASH`) & `SESSION_SECRET` implemented. **Pending**: Rotate credentials in Vercel & use least-privilege MongoDB Atlas user. |
| **Security** | Network & Browser Defenses | **Verified (Code)** | HSTS, strict `CSP` (`script-src 'self'`), `nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`, same-origin CORS, sliding-window rate limiters. |
| **Security** | Structured Security Logging | **Verified (Code)** | `utils/logger.js` outputs redacted JSON logs (`timestamp`, `eventType`, `outcome`, `correlationId`, `actor` hash, `route`, `status`, `severity`). |
| **Security** | Log Retention & Alerting | **Not Assessed** | Vercel log retention & automated alerting depend on Vercel plan and coordinator configuration. |
| **Availability** | Database Persistence & Fail-Safe | **Partial** | Production fails closed (`503`) if MongoDB is unreachable; local JSON fallback disabled in production. **Pending**: Documented Atlas backup & restore drill. |
| **Processing Integrity** | Input & File Validation | **Verified (Code)** | Schema allowlists (`utils/validation.js`), magic-byte signature verification for PDF/PNG/JPEG, 3 MB limit, atomic `OtpChallenge` consumption. |
| **Confidentiality** | Private Certificate Access | **Verified (Code)** | Certificates excluded from list endpoints (`-certificateData`) and served only via authenticated, ownership-checked binary routes with `Cache-Control: no-store`. |
| **Privacy** | Privacy Notice & Minimization | **Verified (Code)** | `public/privacy.html` published and linked in footers; logs pseudonymize actors and never record PII, OTPs, passwords, or tokens. |

---

## 2. Monitoring, Alerting & Incident Response Runbook

| Signal | Threshold / Trigger | Owner | Containment & Recovery Action |
|---|---|---|---|
| **Repeated Failed Admin/Member Logins or OTPs** | >5 failures in 15 min per IP/actor (`RATE_LIMIT_TRIGGERED`, `ADMIN_LOGIN FAILURE`) | Faculty Domain Leader / Student Champion | Inspect Vercel logs by `correlationId`, verify legitimate user impact, block abusive IP in Vercel WAF if sustained. |
| **Unusual Admin Export / Bulk Deletion** | Unexpected `ADMIN_EXPORT_CSV` or `ADMIN_DELETE_*` outside review hours | Faculty Domain Leader | Confirm with authorized coordinator; if unauthorized, delete all documents in MongoDB `sessions` collection (`db.sessions.deleteMany({})`) and rotate `ADMIN_PASSWORD_HASH` + `SESSION_SECRET`. |
| **Suspicious File Upload Rejections** | Repeated `CERTIFICATE_UPLOAD REJECTED` (`400`) | Student Champion | Inspect actor hash & MIME/magic-byte reason; suspend offending `Student` record if malicious probing continues. |
| **Database Failure / 5xx Spike** | `DB_CONNECT FAILURE` or `503`/`500` spike | DevSecOps / Student Champion | Check MongoDB Atlas cluster health & Network Access; restore from Atlas snapshot if data corruption occurs; redeploy last known good Vercel build if regression. |

### Evidence Preservation & Retention
- **Logs**: Retain structured Vercel runtime logs per plan policy (recommended minimum 30–90 days via log drain if available). Restrict log access to authorized domain coordinators only.
- **Post-Incident Review**: Document root cause, timeline, affected records, and preventive fixes within 72 hours of any confirmed security incident.
