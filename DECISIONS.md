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
