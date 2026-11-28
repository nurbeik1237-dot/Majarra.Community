/* ==========================================================================
   MAJARRA COMMUNITY CENTER - AUTHENTICATION & RBAC MIDDLEWARE v2.0
   - Strict JWT Bearer Token Verification (No bypass shortcuts)
   - Role-Based Access Control: superadmin > archiver > viewer
   - Hardcoded Owner (System Creator) immunity for nur.beik1237@gmail.com
   ========================================================================== */

const jwt = require('jsonwebtoken');

function getJwtSecret() {
  const secret = (process.env.JWT_SECRET || '').trim();
  const isWeak = !secret || secret.length < 32 || 
    secret === 'majarra-secure-secret-key-production-jwt-2026-development-fallback' ||
    secret === 'majarra_super_secret_jwt_key_2026' ||
    secret.includes('fallback') || secret.includes('default');

  if (process.env.NODE_ENV === 'production' && isWeak) {
    console.error('❌ [CONFIG ERROR] In production, JWT_SECRET must be configured with a strong secret of at least 32 characters and cannot use default/fallback strings.');
    process.exit(1);
  }
  return secret || 'majarra-secure-secret-key-production-jwt-2026-development-fallback';
}

const JWT_SECRET = getJwtSecret();

// Hardcoded owner email — immune from deletion/deactivation
const OWNER_EMAIL = 'nur.beik1237@gmail.com';
const OWNER_EMAILS = ['nur.beik1237@gmail.com', 'nour@majarra.center'];

// Role hierarchy weights
const ROLE_WEIGHTS = {
  owner: 100,
  superadmin: 100,
  admin: 90,
  archiver: 50,
  viewer: 10
};

function getRoleWeight(role) {
  return ROLE_WEIGHTS[role] || 0;
}

const { dbGet } = require('../config/database');

const CANONICAL_MODULES = [
  'dashboard',
  'bookings',
  'calendar',
  'events',
  'monthly_activities',
  'archive',
  'reviews',
  'bio',
  'halls',
  'settings',
  'team',
  'pc'
];

function normalizePermissions(raw) {
  let perms = {};
  if (typeof raw === 'string') {
    try { perms = JSON.parse(raw); } catch (e) { perms = {}; }
  } else if (raw && typeof raw === 'object') {
    perms = { ...raw };
  }

  // Canonical mapping with legacy fallbacks
  const normalized = {
    dashboard: perms.dashboard || 'view',
    bookings: perms.bookings || perms.bookings_calendar || 'none',
    calendar: perms.calendar || perms.bookings_calendar || 'none',
    events: perms.events || perms.events_forms || 'none',
    monthly_activities: perms.monthly_activities || 
      (perms.events_forms === 'edit' || perms.bookings_calendar === 'edit' ? 'edit' :
       (perms.events_forms === 'view' || perms.bookings_calendar === 'view' ? 'view' : 'none')),
    archive: perms.archive || perms.digital_archive || 'none',
    reviews: perms.reviews || perms.feedbacks || 'none',
    bio: perms.bio || perms.bio_links || 'none',
    halls: perms.halls || perms.halls_pricing || 'none',
    settings: perms.settings || perms.settings_backup || 'none',
    team: perms.team || perms.team_members || 'none'
  };

  // Keep legacy keys populated for backward compatibility
  normalized.bookings_calendar = (normalized.bookings === 'edit' || normalized.calendar === 'edit') ? 'edit' : ((normalized.bookings === 'view' || normalized.calendar === 'view') ? 'view' : 'none');
  normalized.events_forms = normalized.events;
  normalized.digital_archive = normalized.archive;
  normalized.feedbacks = normalized.reviews;
  normalized.bio_links = normalized.bio;
  normalized.halls_pricing = normalized.halls;
  normalized.settings_backup = normalized.settings;
  normalized.team_members = normalized.team;

  return normalized;
}

/* ------------------------------------------------------------------
   authenticateToken — Verify JWT, attach req.user with granular perms
   NO silent fallbacks — invalid/missing token returns 401
------------------------------------------------------------------ */
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  let token = authHeader && authHeader.split(' ')[1];

  if (!token && req.cookies && req.cookies.token) {
    token = req.cookies.token;
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      code: 'NO_TOKEN',
      message: 'يرجى تسجيل الدخول أولاً'
    });
  }

  jwt.verify(token, JWT_SECRET, async (err, decoded) => {
    if (err) {
      return res.status(401).json({
        success: false,
        code: 'INVALID_TOKEN',
        message: 'انتهت جلسة الدخول. يرجى تسجيل الدخول مجدداً'
      });
    }

    // Enforce forced password change on default credentials
    if (decoded.must_change_password && !req.path.endsWith('/change-password') && !req.path.endsWith('/logout')) {
      return res.status(403).json({
        success: false,
        code: 'MUST_CHANGE_PASSWORD',
        message: 'يجب تغيير كلمة المرور الافتراضية قبل المتابعة.'
      });
    }

    // Hardcoded Absolute Master Access for System Creator (nur.beik1237@gmail.com)
    if (isOwnerEmail(decoded.email)) {
      decoded.is_owner = true;
      decoded.role = 'superadmin';
      decoded.masterAccess = true;
      decoded.permissions = {
        dashboard: 'edit',
        bookings: 'edit',
        calendar: 'edit',
        events: 'edit',
        monthly_activities: 'edit',
        archive: 'edit',
        reviews: 'edit',
        bio: 'edit',
        halls: 'edit',
        settings: 'edit',
        team: 'edit',
        // Legacy keys compatibility
        bookings_calendar: 'edit',
        events_forms: 'edit',
        digital_archive: 'edit',
        feedbacks: 'edit',
        bio_links: 'edit',
        halls_pricing: 'edit',
        settings_backup: 'edit',
        team_members: 'edit',
        audit: 'edit'
      };
      req.user = decoded;
      req.admin = decoded;
      return next();
    }

    // Real-time DB verification for standard users (Instant Suspend & Temporary Expiry)
    try {
      const dbUser = await dbGet(
        `SELECT id, is_active, expires_at, session_version, permissions, role, must_change_password FROM admin_users WHERE id = ?`,
        [decoded.id]
      );
      if (!dbUser || Number(dbUser.is_active) === 0) {
        return res.status(403).json({
          success: false,
          code: 'ACCOUNT_SUSPENDED',
          message: 'تم تجميد هذا الحساب من قبل إدارة النظام، وتم إنهاء الجلسة فوراً.'
        });
      }

      if (dbUser.must_change_password === 1 && !req.path.endsWith('/change-password') && !req.path.endsWith('/logout')) {
        return res.status(403).json({
          success: false,
          code: 'MUST_CHANGE_PASSWORD',
          message: 'يجب تغيير كلمة المرور الافتراضية قبل المتابعة.'
        });
      }

      if (dbUser.expires_at) {
        const expDate = new Date(dbUser.expires_at);
        if (!isNaN(expDate.getTime()) && new Date() > expDate) {
          return res.status(403).json({
            success: false,
            code: 'ACCOUNT_EXPIRED',
            message: 'انتهت فترة صلاحية الوصول المحددة لهذا الحساب المؤقت.'
          });
        }
      }

      if (decoded.session_version && dbUser.session_version && decoded.session_version !== dbUser.session_version) {
        return res.status(401).json({
          success: false,
          code: 'SESSION_REVOKED',
          message: 'تم إنهاء الجلسة النشطة لتحديث الصلاحيات أو تجميد الحساب.'
        });
      }

      decoded.permissions = normalizePermissions(dbUser.permissions);
      decoded.role = dbUser.role || decoded.role;
    } catch (e) {
      console.error('[AuthMiddleware] Database check error:', e.message);
      return res.status(500).json({
        success: false,
        code: 'AUTH_VERIFICATION_ERROR',
        message: 'فشل التحقق من صلاحيات الحساب بسبب خطأ في قاعدة البيانات.'
      });
    }

    req.user = decoded;
    req.admin = decoded;
    next();
  });
}

/* ------------------------------------------------------------------
   requireRole — Requires minimum role level (Owner bypasses all)
------------------------------------------------------------------ */
function requireRole(minRole) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, code: 'NO_AUTH', message: 'غير مصرح' });
    }

    // Owner email always passes unconditionally (Hardcoded Absolute Authority)
    if (isOwnerEmail(req.user.email)) {
      return next();
    }

    const userWeight = getRoleWeight(req.user.role);
    const requiredWeight = getRoleWeight(minRole);

    if (userWeight < requiredWeight) {
      return res.status(403).json({
        success: false,
        code: 'FORBIDDEN',
        message: `صلاحية "${minRole}" مطلوبة لهذا الإجراء`
      });
    }
    next();
  };
}

/* ------------------------------------------------------------------
   requireModulePermission — Granular matrix access control
   Levels: 'view' (read-only allowed), 'edit' (write/delete required)
   Supports canonical 10 modules + legacy key fallbacks + arrays of modules
------------------------------------------------------------------ */
function requireModulePermission(moduleKeyOrKeys, requiredLevel = 'edit') {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, code: 'NO_AUTH', message: 'يرجى تسجيل الدخول أولاً' });
    }
    // Hardcoded absolute master access for System Creator (nur.beik1237@gmail.com)
    if (isOwnerEmail(req.user.email)) {
      return next();
    }

    const perms = normalizePermissions(req.user.permissions);
    const rawKeys = Array.isArray(moduleKeyOrKeys) ? moduleKeyOrKeys : [moduleKeyOrKeys];

    // Map any legacy module aliases to canonical names
    const resolvedKeys = [];
    rawKeys.forEach(k => {
      if (k === 'bookings_calendar') {
        resolvedKeys.push('bookings', 'calendar');
      } else if (k === 'events_forms') {
        resolvedKeys.push('events');
      } else if (k === 'digital_archive') {
        resolvedKeys.push('archive');
      } else if (k === 'feedbacks') {
        resolvedKeys.push('reviews');
      } else if (k === 'bio_links') {
        resolvedKeys.push('bio');
      } else if (k === 'halls_pricing') {
        resolvedKeys.push('halls');
      } else if (k === 'settings_backup') {
        resolvedKeys.push('settings');
      } else if (k === 'team_members') {
        resolvedKeys.push('team');
      } else {
        resolvedKeys.push(k);
      }
    });

    const levels = resolvedKeys.map(k => perms[k] || 'none');
    const hasEdit = levels.some(lvl => lvl === 'edit');
    const hasView = levels.some(lvl => lvl === 'view' || lvl === 'edit');

    if (requiredLevel === 'view') {
      if (hasView) {
        return next();
      }
      return res.status(403).json({
        success: false,
        code: 'FORBIDDEN_MODULE_BLOCKED',
        message: `عذراً، الوصول إلى قسم (${resolvedKeys.join('/')}) محجوب تماماً عن هذا الحساب حسب مصفوفة الصلاحيات المخصصة لك.`
      });
    }

    if (requiredLevel === 'edit') {
      if (hasEdit) {
        return next();
      }
      if (hasView) {
        return res.status(403).json({
          success: false,
          code: 'FORBIDDEN_READONLY',
          message: `عذراً، يمتلك حسابك صلاحية القراءة فقط لهذا القسم (${resolvedKeys.join('/')})، ولا يمكنك إجراء أي تعديل أو حذف.`
        });
      }
      return res.status(403).json({
        success: false,
        code: 'FORBIDDEN_MODULE_BLOCKED',
        message: `عذراً، الوصول إلى قسم (${resolvedKeys.join('/')}) محجوب تماماً عن هذا الحساب حسب مصفوفة الصلاحيات المخصصة لك.`
      });
    }

    return res.status(403).json({
      success: false,
      code: 'FORBIDDEN',
      message: `عذراً، حسابك لا يمتلك صلاحية كافية لتنفيذ هذا الإجراء في قسم (${resolvedKeys.join('/')}).`
    });
  };
}

/* ------------------------------------------------------------------
   requireSuperAdmin — Full admin access (Owner & settings edit only)
------------------------------------------------------------------ */
function requireSuperAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ success: false, code: 'NO_AUTH', message: 'غير مصرح' });
  }
  if (isOwnerEmail(req.user.email)) {
    return next();
  }
  // Check if user has explicit edit permission on settings or settings_backup
  if (req.user.permissions && typeof req.user.permissions === 'object') {
    if (req.user.permissions.settings === 'edit' || req.user.permissions.settings_backup === 'edit') {
      return next();
    }
  }
  return res.status(403).json({
    success: false,
    code: 'FORBIDDEN',
    message: 'هذا الإجراء مخصص لمدير النظام أو الحسابات الممنوحة صلاحية إدارة الإعدادات فقط.'
  });
}

/* ------------------------------------------------------------------
   requireArchiver — Owner, superadmin, OR archiver
------------------------------------------------------------------ */
function requireArchiver(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ success: false, code: 'NO_AUTH', message: 'غير مصرح' });
  }
  if (isOwnerEmail(req.user.email)) return next();
  const allowed = ['superadmin', 'admin', 'archiver'];
  if (allowed.includes(req.user.role)) return next();
  return res.status(403).json({
    success: false,
    code: 'FORBIDDEN',
    message: 'هذا القسم مخصص للمدير ومسؤول الأرشفة فقط'
  });
}

/* ------------------------------------------------------------------
   requireAnyAuth — Any authenticated user (viewer+)
------------------------------------------------------------------ */
function requireAnyAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ success: false, code: 'NO_AUTH', message: 'يرجى تسجيل الدخول' });
  }
  next();
}

/* ------------------------------------------------------------------
   isOwnerEmail — Helper to check owner immunity
------------------------------------------------------------------ */
function isOwnerEmail(email) {
  if (!email) return false;
  const normalized = String(email).toLowerCase().trim();
  return OWNER_EMAILS.some((e) => e.toLowerCase().trim() === normalized);
}

module.exports = {
  authenticateToken,
  verifyToken: authenticateToken,
  verifySuperAdmin: requireSuperAdmin,
  requireSuperAdmin,
  requireArchiver,
  requireAnyAuth,
  requireRole,
  requireModulePermission,
  isOwnerEmail,
  normalizePermissions,
  CANONICAL_MODULES,
  OWNER_EMAIL,
  OWNER_EMAILS,
  JWT_SECRET,
  getJwtSecret
};

