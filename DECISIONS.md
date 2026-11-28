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

