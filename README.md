# PEC Cybersecurity & Blockchain Hackathon Domain

Official web application, student registration portal, member hackathon portal, and coordinator admin vault for the **Cyber Security & Block Chain Hackathon Domain** at **Prathyusha Engineering College (An Autonomous Institution)**.

- **Live Production URL**: https://pec-cybersecurity-blockchain.vercel.app/
- **Tagline**: *Learn. Build. Defend.*

---

## Features

### 1. Domain Landing Page (`/`)
- Interactive node-network hero visual, domain overview, and 3 core pillars (*Protect What Matters*, *Build Trusted Futures*, *Turn Ideas Into Impact*).
- Switchable **Tracks & Tech Stack** tabs (*Cybersecurity & Ethical Hacking*, *Blockchain & Web3 Engineering*, *Combined Hackathon Projects*).
- Student benefits & **10 Internal Marks** spotlight, 4-step roadmap, official college poster, FAQ accordion, and domain leadership contacts.

### 2. Student Registration (`/register.html`)
- Collects **Name**, **Year**, **Department**, **College Register Number**, **Phone Number**, and **Mail ID**.
- **Brevo 6-Digit Email OTP Verification** before registration submission (atomic single-use challenge with cooldown and attempt caps).
- Saves validated records to **MongoDB Atlas** and sends an automated confirmation email via **Brevo** with:
  - A **Unique Member ID** (`PEC-CB-26-XXXX`)
  - An attached personalized **Official Member Confirmation Letter (PDF)** generated dynamically with `pdf-lib`.

### 3. Member Portal (`/portal.html`)
- Members sign in using their **Unique Member ID**, registered **Mail ID**, and a **6-digit Brevo login OTP**.
- Allows members to submit **Hackathon Name**, **Hackathon Venue**, **Hackathon Date**, and upload their **Certificate** (PDF/PNG/JPG up to 3 MB, verified by server-side MIME + magic-byte inspection).
- Members can view and download their own submitted hackathon records.

### 4. Hidden Admin Vault (`Shift + Alt + A` / `Ctrl + Shift + Alt + A` or 5× Shield Icon Click)
- Server-authenticated coordinator dashboard protected by `HttpOnly` cookies, CSRF tokens, `scrypt` password hashing, and rate limiting.
- Two tabs: **Registered Students** (search, CSV export via Blob download, MongoDB delete) and **Hackathon Submissions** (inline certificate preview modal and MongoDB delete).

---

## Tech Stack
- **Frontend**: HTML5, CSS3 (`styles.min.css`), Vanilla JavaScript (`script.min.js`, `portal.min.js`), WebP responsive `<picture>` assets.
- **Backend**: Node.js, Express (`server.js`), `pdf-lib` (dynamic PDF letter generation), Brevo REST API (transactional emails & OTPs).
- **Database**: MongoDB Atlas + Mongoose (`Student`, `Hackathon`, `Session`, `OtpChallenge` models).
- **Hosting & CI**: Vercel (`bom1` region, Serverless Functions + Edge CDN) and GitHub Actions (`.github/workflows/security-ci.yml`).

---

## Local Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Configure environment variables**:
   Copy `.env.example` to `.env` and fill in your values:
   - `MONGODB_URI`
   - `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH` (generate with `node scripts/hash-password.js "<password>"`), `SESSION_SECRET`
   - `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME`
3. **Run locally**:
   ```bash
   npm start
   ```
   Open `http://localhost:8123`.

---

## Testing & Asset Build
- **Run security & integration tests**:
  ```bash
  node --test tests/security.test.js
  ```
- **Rebuild minified CSS/JS assets**:
  ```bash
  node scripts/minify-assets.js
  ```

---

## Documentation
- [SECURITY_AUDIT_REPORT.md](./SECURITY_AUDIT_REPORT.md) — Security hardening findings, remediations, and scoring rubric.
- [SOC_READINESS_REPORT.md](./SOC_READINESS_REPORT.md) — SOC 2 readiness control matrix and incident response runbook.
- [PERFORMANCE_OPTIMIZATION_REPORT.md](./PERFORMANCE_OPTIMIZATION_REPORT.md) — Baseline/after payload & caching measurements.
