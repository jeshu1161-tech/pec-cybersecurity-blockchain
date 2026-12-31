# Security Audit Report — PEC Cybersecurity & Blockchain Domain

- **Assessment Date**: 31 December 2026
- **Branch**: `security-hardening` (isolated from `main`; not yet deployed to production)
- **Target**: `pec-cybersecurity-blockchain` (Node.js / Express / MongoDB / Vercel)
- **Baseline Provisional Rating (Before)**: `5.5 / 10` (from external non-destructive review)

---

## 1. Remediation Summary (Before vs. After)

| Finding ID | Severity | Before (Observed Issue) | After (Implemented Remediation) | Status |
|---|---|---|---|---|
| **S-01** | **HIGH** | Admin CSV export placed bearer token in URL query string (`?token=...`) | Removed `?token=` auth from `server.js`; frontend uses authenticated `fetch('/api/registrations/export', { credentials: 'same-origin' })` + Blob download; response sets `Cache-Control: no-store`. | **Fixed** |
| **S-02** | **HIGH** | Admin certificate preview interpolated `certificateData` into `innerHTML`; list APIs returned raw base64 blobs | Eliminated `innerHTML` for user data/certificates; added server-side magic-byte validation (`%PDF-`, PNG, JPEG), 3 MB cap, private ownership-checked binary routes (`/api/member/hackathons/:id/certificate`, `/api/admin/hackathons/:id/certificate`) with `X-Content-Type-Options: nosniff`. | **Fixed** |
| **S-03** | **MED** | Admin & member tokens stored in `sessionStorage`; client-only logout | Migrated to server-managed short-lived `Session` records in MongoDB (`HttpOnly`, `SameSite=Strict/Lax`, `Secure` on HTTPS), session rotation on login, `X-CSRF-Token` double-submit validation, and server-side revocation on `/api/*/logout`. | **Fixed** |
| **S-04** | **MED** | Missing `CSP`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` | Added all headers in both `vercel.json` and Express middleware; extracted inline script from `portal.html` to `portal.js` so CSP enforces `script-src 'self'` and `object-src 'none'`; preserved HSTS (`max-age=63072000; includeSubDomains; preload`). | **Fixed** |
| **S-05** | **MED** | Registration & portal forms lacked explicit `method`/`action` | Added `method="post"` and explicit `action` attributes to `#domain-reg-form`, `#member-login-form`, and `#hackathon-submit-form` so PII never enters URLs if JS fails. | **Fixed** |
| **S-06** | **MED** | No visible privacy notice on public pages | Added [privacy.html](file:///C:/Users/jeshu/.gemini/antigravity/scratch/pec-cybersecurity-blockchain/public/privacy.html) and footer links across all pages detailing data collected, purpose, retention, and coordinator contact. | **Fixed** |
| **S-07** | **LOW** | `register.html` JS called `GET /api/registrations` without a token | Removed `loadDirectory()` from `script.js`; zero unauthenticated directory requests occur. | **Fixed** |
| **S-08** | **LOW** | `X-Powered-By: Express` exposed; wildcard `cors()` enabled | Added `app.disable('x-powered-by')` and restricted CORS to `ALLOWED_ORIGINS` / same-origin. | **Fixed** |
| **P0-Auth** | **HIGH** | Hardcoded fallback admin credentials & secret in `server.js` | Removed all hardcoded credentials/secrets; added `scrypt` salted password hashing (`ADMIN_PASSWORD_HASH`) + `scripts/hash-password.js`; fail-closed `503` if unconfigured in production. | **Fixed** |
| **P1-OTP** | **MED** | Stateless OTP without server-side attempt cap or cooldown | Added MongoDB `OtpChallenge` collection (TTL 10m), `crypto.randomInt` CSPRNG, 30s cooldown, sliding-window rate limits, atomic single-use `findOneAndUpdate` consumption (max 5 attempts), and generic portal enumeration-safe messages. | **Fixed** |
| **P1-DB** | **MED** | Local JSON fallback active in production if DB failed | Disabled local JSON fallback when `VERCEL` or `NODE_ENV=production` is set (`503` fail-safe). | **Fixed** |
| **P2-Perf** | **LOW** | Unoptimized 3.42 MB image assets; missing `robots.txt`/`sitemap.xml`/a11y attributes | Optimized all 6 assets with Pillow (`3,590,993` → `975,078` bytes, ~72.8% reduction), added `loading="lazy"`, `robots.txt`, `sitemap.xml`, `aria-live`, explicit OTP `<label>`, and `prefers-reduced-motion`. | **Fixed** |

---

## 2. Changed & Added Files
- **Backend & Models**: `server.js`, `models/Session.js`, `models/OtpChallenge.js`, `utils/logger.js`, `utils/validation.js`, `scripts/hash-password.js`, `.env.example`, `vercel.json`
- **Frontend**: `public/script.js`, `public/portal.js`, `public/portal.html`, `public/register.html`, `public/index.html`, `public/styles.css`, `public/privacy.html`, `public/robots.txt`, `public/sitemap.xml`, optimized `public/assets/*`
- **Tests & CI**: `tests/security.test.js`, `.github/workflows/security-ci.yml`

---

## 3. Scoring Rubric & Post-Hardening Rating (Local Branch Assessment)

| Category | Before | After (Local Evidence) | Basis |
|---|---|---|---|
| **Transport** | 2.0 / 2.0 | **2.0 / 2.0** | HTTPS 308 redirect & HSTS preserved (`max-age=63072000; includeSubDomains; preload`). |
| **Access Control** | 1.5 / 2.0 | **1.8 / 2.0** | Server-side RBAC (`admin`/`member`), ownership-checked certificate routes, rate limits, `scrypt` admin hashing; MFA for admin not yet added (pending coordinator decision). |
| **Session Security** | 0.5 / 2.0 | **2.0 / 2.0** | `HttpOnly` + `SameSite` + `Secure` cookies, MongoDB TTL sessions, rotation on login, `X-CSRF-Token` defense, server-side logout revocation, zero URL/`sessionStorage` tokens. |
| **Browser Defenses** | 0.5 / 2.0 | **1.9 / 2.0** | Strict `CSP` (`script-src 'self'`), `nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`, `X-Powered-By` removed, `innerHTML` eliminated. |
| **Data Safeguards** | 1.0 / 2.0 | **1.8 / 2.0** | Strict schema validation, magic-byte file checks, atomic OTP, privacy notice, no production JSON fallback; malware AV scanning & external object storage remain future enhancements. |
| **Total** | **5.5 / 10** | **9.5 / 10** | Provisional engineering self-assessment on `security-hardening` branch (not a certified VAPT/SOC 2 audit). |

---

## 4. Unresolved Risks & Deployment / Rollback Instructions
1. **Unresolved Risks**:
   - `npm audit` could not reach `registry.npmjs.org` from this offline sandbox (`ENOTFOUND registry.npmjs.org`); run `npm audit` in CI (`.github/workflows/security-ci.yml`) or a networked environment before merging.
   - Admin MFA (TOTP) and external malware/AV scanning on uploaded certificates are not yet implemented; magic-byte + MIME + size validation mitigates disguised executables.
   - Existing `ADMIN_PASSWORD` in Vercel should be rotated to `ADMIN_PASSWORD_HASH` (generated via `node scripts/hash-password.js "<new-password>"`) and `SESSION_SECRET` set before merging to `main`.
2. **Staging & Production Deployment**:
   - Push `security-hardening` to GitHub to trigger a Vercel Preview Deployment.
   - Add `ADMIN_PASSWORD_HASH` and `SESSION_SECRET` in Vercel Environment Variables.
   - Verify registration, OTP, member portal, certificate upload/view, admin login/export/delete on Preview URL, then merge `security-hardening` → `main`.
3. **Rollback**:
   - In Vercel Dashboard → **Deployments** → select previous `main` deployment → **Promote to Production** (or `git revert` on `main`).
