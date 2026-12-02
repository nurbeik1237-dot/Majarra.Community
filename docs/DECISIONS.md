# ARCHITECTURAL & PRODUCT DECISIONS LOG

This document permanently records all architectural, technical, and domain decisions made during the execution of the Enterprise Settings & Security Overhaul v4.

---

## 1. Domain & Business Rules (Pre-Decided)
- **Tax Mode:** KDV is added on top of the base price (e.g. 1,500 + 20% = 300 -> Total: 1,800 TL). Each new booking stores its own financial snapshot (`feeBase`, `taxRate`, `taxAmount`, `feeTotal`, `taxMode`). Existing bookings keep their original fee fields and totals without retroactive recalculation.
- **Booking IDs:** Formal sequential format with configurable prefix (default: `MJR-YYYY-####`), starting at `max(existing_number) + 1`. Existing IDs remain valid. Enforced via unique constraint and atomic sequence generator.
- **Hall Canonical Identifiers:** Canonical IDs are `ofoq`, `diwan`, `sadeem`, `center` (or `full`). Logic strictly uses stable ASCII IDs rather than localized Arabic names.
- **Allowed Booking Lifecycle Statuses:** `pending`, `accepted`, `rejected`, `cancelled`.
- **Receipt Access & Confidentiality:** Receipts are generated only for `accepted` bookings. Public voucher access requires an unguessable access token (`receipt_token`). Authenticated administrators can access any booking voucher.
- **Owner Audit Logging:** All system actions performed by the Owner are logged identically in `audit_logs` and labeled with `actorRole: 'owner'`.
- **Horizontal Tab Navigation:** Retained as a responsive horizontal tab bar with 9 standardized sections, fitting smoothly above 1200px and utilizing scroll-snap with arrows below 1200px.
- **Multi-lingual Center Name:** Stored systematically in Arabic, Turkish, and English.
- **Fallback Strategy:** If a setting key is absent in the database, the typed schema default is used, and a warning is logged.
- **Excel Export Reliability:** Stylized Excel exports must be generated reliably via Python `openpyxl`. If unavailable, a clear error is shown rather than silently serving an unformatted file.
- **Confidential Settings Isolation:** API keys, PIN hashes, notification emails, and owner details are strictly excluded from all public API endpoints (`/api/public/*`).

---

## 2. Technical Implementations (Phase 0 & 1)
- **Serving Architecture:** The application serves static files directly from root `/`, deprecating the duplicate `public/` directory to prevent code drift. All routes and static middleware point directly to canonical root files.
- **Secrets Management:** In production, missing or weak `JWT_SECRET` (<32 chars or default strings) immediately halts startup to prevent forging admin sessions.
- **Password Enforcement:** Added column `must_change_password INTEGER DEFAULT 0` to `admin_users`. If flagged or using initial defaults, user is routed to forced password change before any other API call is authorized.

---

## 3. Propagation & Security Architecture (Phase 2 & 3)
- **Settings Propagation Engine:** SSE endpoint (`/api/public/settings-stream`) broadcasts atomic events (`{ type: 'settings_updated', groupKey, version }`) upon any verified settings mutation. Clients maintain sync with exponential backoff (1s - 30s) and fallback polling on tab focus or intervals using `ETag: W/"<version>"` (HTTP 304).
- **Maintenance Mode Guard:** Enforced centrally in `server.js` before public routing. When active, public APIs return HTTP 503 (`{ success: false, maintenance: true }`) and public HTML routes render a dedicated Arabic RTL maintenance message. Authenticated administrative tokens (`superadmin`, `admin`, `is_owner`, `archiver`) bypass maintenance seamlessly.
- **Booking Rules Server Enforcement:** `booking_policies` (blackout dates, minimum notice hours, maximum advance booking days, buffer minutes) are strictly validated in `publicController.js` before slot reservation or conflict calculation.
- **PC Workstations Harmonization:** PC workstation hardware configuration, hourly rates, and maintenance toggles are bound directly to `settingsService.updateSettingGroup('pc_workstations_config', ...)` ensuring version increment, audit logging, and real-time SSE propagation.
- **Cryptographic Key Protection:** Gemini AI assistant API keys and sensitive credentials are encrypted at rest using AES-256-GCM authenticated encryption via `DATA_ENCRYPTION_KEY`. Plaintext keys are never leaked to client responses or public endpoints.

---

## 4. UI/UX & Design Architecture (Phase 4)
- **Canonical Navigation Standards:** 9 horizontal executive tabs with `scroll-snap-type: inline proximity;`, `scroll-padding-inline: 12px;`, and CSS gradient edge fade hints. Supports keyboard navigation via arrow keys (`ArrowLeft` / `ArrowRight` RTL aware) and programmatic `scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' })`.
- **Design Tokens (Stripe/Linear Grade):** Built on deep navy (`#0b1424`, `#15243b`, `#173557`), brand mauve (`#8a6fb2`), and subtle transparent overlays without harsh neon glow or distracting neomorphic box-shadows.
- **Responsive Layout & Sticky Previews:** Form inputs capped at max-width 720px for optimal readability and ergonomics, with sticky live simulation columns (`position: sticky; top: 88px;`) on viewports >= 1280px for instant visual feedback on receipts and footers.
- **Typographic RTL Hygiene:** Strictly isolate numbers, telephone strings (`+90...`), currency tokens, email addresses, and version badges using `<bdi dir="ltr">` and `unicode-bidi: isolate` to avoid bidirectional text rendering distortions in Arabic.
- **Live Sync Status Indicator:** Header status pill (`#settings-sync-status-pill`) wired directly to `settings-client-sync.js` showing real-time integer `v{version}` with CSS pulse animation upon SSE updates.

---

## 5. Verification & Proof Matrix Architecture (Phase 5)
- **Static Guard Scanner (`scripts/static_guard_check.js`):** AST/Regex code guard verifying that no controllers, views, or services hardcode raw emails, phone numbers, or center names, ensuring 100% dynamic binding to `settingsService`.
- **3x Reboot Idempotency Verification (`tests/test_idempotent_restart_suite.js`):** Reboots and re-initializes settings store 3 consecutive times against the production database to prove zero schema drift, zero row duplication, and zero JSON corruption.
- **Automated Multi-Viewport & Overflow Suite (`tests/test_phase5_e2e_verification_and_overflow.js`):** Uses Puppeteer to audit live admin and client views across 6 standardized viewports (320px mobile-s, 375px mobile-m, 768px tablet, 1024px laptop, 1440px desktop, 1920px fhd). Measures `document.documentElement.scrollWidth` against `window.innerWidth` to guarantee exactly 0px horizontal overflow, and captures full-resolution PNG artifacts for visual verification.
- **Synchronous Master Test Pipeline:** All phase suites (`Phase 0` through `Phase 5`) run deterministically in sequence, producing unambiguous exit codes and passing every single integrity and security assertion before deployment.


