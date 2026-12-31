# Performance Optimization Report — PEC Cybersecurity & Blockchain Domain

- **Branch**: `perf-optimization` (isolated from `main`; awaiting review before production deployment)
- **Target**: `https://pec-cybersecurity-blockchain.vercel.app/`
- **Preservation Guarantee**: Zero changes to visual design, layout, colors, fonts, animations, content, branding, security controls, or student data.

---

## 1. Baseline vs. Optimized Payload & Caching Measurements

### Baseline Measurements (Measured Against `https://pec-cybersecurity-blockchain.vercel.app/` Before Changes)
| Resource | Status | Size (Bytes) | Transfer Time | Baseline `Cache-Control` |
|---|---|---|---|---|
| `/` | 200 | 27,898 B | 954.8 ms | `public, max-age=0, must-revalidate` |
| `/register.html` | 200 | 18,395 B | 258.7 ms | `public, max-age=0, must-revalidate` |
| `/portal.html` | 200 | 11,715 B | 194.0 ms | `public, max-age=0, must-revalidate` |
| `/styles.css` | 200 | 28,328 B | 215.3 ms | `public, max-age=0, must-revalidate` |
| `/script.js` | 200 | 31,959 B | 228.6 ms | `public, max-age=0, must-revalidate` |
| `/portal.js` | 200 | 10,229 B | 185.3 ms | `public, max-age=0, must-revalidate` |
| `/assets/hero-cyber-blockchain.jpg` | 200 | 106,453 B | 306.2 ms | `public, max-age=0, must-revalidate` |
| `/assets/cyber-track.jpg` | 200 | 109,415 B | 291.6 ms | `public, max-age=0, must-revalidate` |
| `/assets/blockchain-track.jpg` | 200 | 131,972 B | 580.9 ms | `public, max-age=0, must-revalidate` |
| `/assets/poster.jpg` | 200 | 363,939 B | 357.9 ms | `public, max-age=0, must-revalidate` |
| `/assets/pec-logo.jpg` | 200 | 214,728 B | 280.5 ms | `public, max-age=0, must-revalidate` |
| `/assets/domain-logo.png` | 200 | 48,571 B | 239.3 ms | `public, max-age=0, must-revalidate` |
| `/api/health` | 200 | 55 B | 499.5 ms | `no-store, no-cache, must-revalidate, private` |

*(Note: Earlier external audit recorded ~2.76 MB of initial unoptimized JPEGs before our initial compression pass.)*

### After-Optimization Measurements (Local Build on `perf-optimization` Branch)
| Asset | Before (Branch Start) | After (Optimized) | Savings | New `Cache-Control` |
|---|---|---|---|---|
| `styles.css` → `styles.min.css?v=2` | 29,820 B | **22,198 B** | **-25.6%** | `public, max-age=31536000, immutable` |
| `script.js` → `script.min.js?v=2` | 32,784 B | **25,757 B** | **-21.4%** | `public, max-age=31536000, immutable` |
| `portal.js` → `portal.min.js?v=2` | 10,500 B | **8,514 B** | **-18.9%** | `public, max-age=31536000, immutable` |
| `hero-cyber-blockchain.jpg` → `.webp` | 106,453 B | **72,978 B** | **-31.4%** | `public, max-age=31536000, immutable` |
| `cyber-track.jpg` → `.webp` | 109,415 B | **61,586 B** | **-43.7%** | `public, max-age=31536000, immutable` |
| `blockchain-track.jpg` → `.webp` | 131,972 B | **80,274 B** | **-39.2%** | `public, max-age=31536000, immutable` |
| `poster.jpg` → `.webp` (800×1200) | 363,939 B | **176,856 B** | **-51.4%** | `public, max-age=31536000, immutable` |
| `pec-logo.jpg` → `.webp` (160×158) | 214,728 B | **8,928 B** | **-95.8%** | `public, max-age=31536000, immutable` |
| `domain-logo.png` → `.webp` (128×128) | 48,571 B | **6,912 B** | **-85.8%** | `public, max-age=31536000, immutable` |
| **Total Image Assets** | **975,078 B** | **407,534 B** | **-58.2%** *(~85%+ vs original 2.76 MB)* | `immutable` (1 year) |

---

## 2. Bottlenecks Resolved
1. **Uncompressed / Oversized Images & Missing Dimensions**:
   - Converted all 6 images to WebP via Pillow (`public/assets/*.webp`) and wrapped them in `<picture>` elements with JPEG/PNG fallbacks.
   - Resized `pec-logo.webp` (`160x158`, `8.9 KB`) and `domain-logo.webp` (`128x128`, `6.9 KB`) to match their 30–44px UI display sizes at 3× retina density while preserving `pec-logo.jpg` for `pdf-lib` letter generation.
   - Added explicit `width` and `height` attributes + `decoding="async"` on every image, `fetchpriority="high"` + `<link rel="preload" as="image">` on the hero WebP, and `loading="lazy"` on all below-fold images.
2. **Render-Blocking Scripts & Unminified CSS/JS**:
   - Built [scripts/minify-assets.js](file:///C:/Users/jeshu/.gemini/antigravity/scratch/pec-cybersecurity-blockchain/scripts/minify-assets.js) producing `styles.min.css`, `script.min.js`, and `portal.min.js` (syntax-checked via `node --check`).
   - Added `defer` to all `<script>` tags and `<link rel="dns-prefetch">` for Google Fonts.
3. **Missing Long-Term Static Asset Caching**:
   - Configured `Cache-Control: public, max-age=31536000, immutable` for `/assets/*` and `*.min.(css|js)` in both `vercel.json` and `server.js` using versioned query parameters (`?v=2`), while preserving `max-age=0, must-revalidate` on HTML and `no-store` on all `/api/*` responses.
4. **Database Cold-Start & Query Indexing**:
   - Added `connectPromise` deduplication, connection pooling (`maxPoolSize: 10, minPoolSize: 1`), and `autoIndex: !IS_PROD` in `server.js`.
   - Added indexes on `Student` (`{ createdAt: -1 }`), `Hackathon` (`{ memberId: 1, createdAt: -1 }`, `{ createdAt: -1 }`), and `OtpChallenge` (`{ mailId: 1, purpose: 1, createdAt: -1 }`).
   - Pinned Vercel region to `bom1` (Mumbai) in `vercel.json` to minimize latency for PEC users.

---

## 3. Regression Testing & Remaining Limitations
- **Regression Tests**: `node --test tests/security.test.js` executed on `perf-optimization` branch (**5/5 passed** — security headers, 401 RBAC, NoSQL injection & unverified email rejection, admin login + CSRF + `no-store` CSV export + logout revocation, and certificate magic-byte validation).
- **Lighthouse / Core Web Vitals**: Not fabricated; formal Lighthouse mobile & desktop scores should be captured against the Vercel Preview URL for `perf-optimization` (using `npx lighthouse` or Chrome DevTools) before merging to `main`.
- **Remaining Limitations**:
  - External Google Fonts (`fonts.googleapis.com`) remain a third-party network hop (mitigated with `preconnect`, `dns-prefetch`, and `display=swap`).
  - Serverless cold starts on Vercel Hobby tier can still add ~300–600 ms on the first uncached API request after idle periods.
