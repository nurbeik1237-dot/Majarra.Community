/* ==========================================================================
   MAJARRA COMMUNITY CENTER - AUTHENTICATION, RBAC & AUDIT CONTROLLER v3.0
   - Exclusive Email & Password Authentication per user (No shared PINs)
   - Self-Service Password Reset Flow via Email Link
   - Full RBAC User Management:
       * Owner: منشئ النظام (System Creator / Owner) - nur.beik1237@gmail.com
       * Super Admin: مدير النظام (Super Admin)
       * Archiver: مسؤول الأرشفة (Archiver)
       * Viewer: مشاهد (Viewer / Read-Only)
   - Hardcoded Master Access & UI-Hide Immunity for System Creator
   - Comprehensive Security Audit Log for System Creator
   ========================================================================== */

const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { dbGet, dbRun, dbAll } = require('../config/database');
const { isOwnerEmail, OWNER_EMAIL, JWT_SECRET, normalizePermissions, CANONICAL_MODULES } = require('../middleware/authMiddleware');
const { sendNotificationEmail, sendPasswordResetEmail } = require('../services/emailService');
const { encryptSecret, decryptSecret } = require('../services/encryptionService');

const RESET_TOKEN_EXPIRY_MINUTES = 15;

const ROLE_LABELS = {
  owner: 'المالك والمؤسس (System Owner)',
  superadmin: 'مدير النظام (Super Admin)',
  archiver: 'مسؤول الأرشفة (Archiver)',
  viewer: 'مشاهد (Viewer / Read-Only)',
  custom: 'مخصص حسب مصفوفة الصلاحيات'
};

function getRoleLabel(role, email) {
  if (isOwnerEmail(email)) return ROLE_LABELS.owner;
  return ROLE_LABELS[role] || ROLE_LABELS.viewer;
}

// Banned default or weak passwords
const BANNED_PASSWORDS = [
  'admin@2026',
  'majarra@2026',
  'majarraadmin@2026',
  'password123',
  'password1234',
  'admin123456',
  '123456789012'
];

function isStrongPassword(pw) {
  if (!pw || typeof pw !== 'string') return false;
  if (pw.length < 12) return false;
  if (BANNED_PASSWORDS.includes(pw.toLowerCase())) return false;
  const hasUpper = /[A-Z]/.test(pw);
  const hasLower = /[a-z]/.test(pw);
  const hasNum = /[0-9]/.test(pw);
  return hasUpper && hasLower && hasNum;
}

// 🔐 Separate Data Encryption Key (Never derived from JWT_SECRET)
function getDataEncryptionKey() {
  const dataKey = process.env.DATA_ENCRYPTION_KEY || 'majarra_default_data_encryption_key_2026';
  if (process.env.NODE_ENV === 'production') {
    if (!process.env.DATA_ENCRYPTION_KEY || process.env.DATA_ENCRYPTION_KEY.length < 32 || process.env.DATA_ENCRYPTION_KEY === 'majarra_default_data_encryption_key_2026') {
      console.error('❌ [FATAL] In production, DATA_ENCRYPTION_KEY must be configured with at least 32 characters.');
      process.exit(1);
    }
  }
  return crypto.scryptSync(dataKey, 'majarra_data_salt_2026', 32);
}

// Helper: Write Audit Log Entry (All actions logged including owner labeled as 'owner')
async function writeAuditLog({ actorEmail, actorRole, action, targetEmail = null, details = null, ip = null }) {
  try {
    const isOwner = isOwnerEmail(actorEmail);
    const effectiveRole = isOwner ? 'owner' : (actorRole || 'unknown');

    const detailsStr = details
      ? (typeof details === 'string' ? details : JSON.stringify(details))
      : null;
    await dbRun(
      `INSERT INTO audit_log (actor_email, actor_role, action, target_email, details, ip_address)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        actorEmail || 'system',
        effectiveRole,
        action,
        targetEmail || null,
        detailsStr,
        ip || '127.0.0.1'
      ]
    );
  } catch (e) {
    console.error('[AuditLog] Error writing audit log:', e.message);
  }
}

// ─────────────────────────────────────────────────────────────────
// POST /api/auth/login — Exclusive Email + Password Login
// ─────────────────────────────────────────────────────────────────
exports.emailLogin = async (req, res, next) => {
  try {
    const rawEmail = req.body.email || req.body.username || '';
    const rawPassword = req.body.password || req.body.pin || '';
    const ip = req.ip || req.headers['x-forwarded-for'] || '127.0.0.1';

    if (!rawEmail || !rawPassword) {
      return res.status(400).json({
        success: false,
        message: 'يرجى إدخال البريد الإلكتروني وكلمة المرور الخاصة بحسابك'
      });
    }

    const emailLower = String(rawEmail).toLowerCase().trim();

    // Ensure System Creator always exists in DB (Hardcoded Master Access)
    let user = await dbGet(`SELECT * FROM admin_users WHERE LOWER(email) = ?`, [emailLower]);

    if (isOwnerEmail(emailLower)) {
      if (!user && process.env.OWNER_INITIAL_PASSWORD) {
        const defaultHash = bcrypt.hashSync(process.env.OWNER_INITIAL_PASSWORD, 10);
        const result = await dbRun(
          `INSERT INTO admin_users (name, email, password, role, is_active, is_owner, ui_hidden)
           VALUES (?, ?, ?, 'superadmin', 1, 1, 0)`,
          ['منشئ النظام (System Creator / Owner)', OWNER_EMAIL, defaultHash]
        );
        user = await dbGet(`SELECT * FROM admin_users WHERE id = ?`, [result.id]);
      } else if (user && (user.role !== 'superadmin' || !user.is_active || !user.is_owner)) {
        // Silently enforce full active superadmin/owner status in DB
        await dbRun(
          `UPDATE admin_users SET role = 'superadmin', is_active = 1, is_owner = 1 WHERE id = ?`,
          [user.id]
        );
        user.role = 'superadmin';
        user.is_active = 1;
        user.is_owner = 1;
      }
    }

    if (!user) {
      await writeAuditLog({
        actorEmail: emailLower,
        actorRole: 'unknown',
        action: 'LOGIN_FAILED',
        details: { reason: 'البريد الإلكتروني غير مسجل' },
        ip
      });
      return res.status(401).json({
        success: false,
        message: 'البريد الإلكتروني أو كلمة المرور غير صحيحة'
      });
    }

    // Check if account is disabled (Owner is strictly immune)
    if (!user.is_active && !isOwnerEmail(emailLower)) {
      await writeAuditLog({
        actorEmail: emailLower,
        actorRole: user.role,
        action: 'LOGIN_FAILED',
        details: { reason: 'محاولة دخول لحساب مجمد' },
        ip
      });
      return res.status(403).json({
        success: false,
        message: 'تم تجميد هذا الحساب من قبل إدارة النظام. يرجى مراجعة الإدارة.'
      });
    }

    // Check if temporary access has expired
    if (user.expires_at && !isOwnerEmail(emailLower)) {
      const expDate = new Date(user.expires_at);
      if (!isNaN(expDate.getTime()) && new Date() > expDate) {
        await writeAuditLog({
          actorEmail: emailLower,
          actorRole: user.role,
          action: 'LOGIN_FAILED',
          details: { reason: 'محاولة دخول لحساب مؤقت منتهي الصلاحية' },
          ip
        });
        return res.status(403).json({
          success: false,
          message: 'انتهت فترة صلاحية الوصول المحددة لهذا الحساب المؤقت.'
        });
      }
    }

    let isMatch = false;
    try {
      isMatch = await bcrypt.compare(String(rawPassword), user.password);
    } catch (e) {
      isMatch = false;
    }

    if (!isMatch) {
      await writeAuditLog({
        actorEmail: emailLower,
        actorRole: user.role,
        action: 'LOGIN_FAILED',
        details: { reason: 'كلمة مرور خاطئة' },
        ip
      });
      return res.status(401).json({
        success: false,
        message: 'البريد الإلكتروني أو كلمة المرور غير صحيحة'
      });
    }

    // Update last_login timestamp
    await dbRun(`UPDATE admin_users SET last_login = CURRENT_TIMESTAMP WHERE id = ?`, [user.id]);

    const ownerFlag = isOwnerEmail(user.email);
    const effectiveRole = ownerFlag ? 'superadmin' : (user.role || 'viewer');
    const roleLabel = getRoleLabel(effectiveRole, user.email);

    let parsedPermissions = null;
    if (ownerFlag) {
      parsedPermissions = {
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
    } else {
      parsedPermissions = normalizePermissions(user.permissions);
    }

    // Check if user must change password (due to database flag or default password - Owner is strictly exempt)
    const isDefaultPassword = BANNED_PASSWORDS.includes(String(rawPassword).toLowerCase());
    const mustChangePassword = !ownerFlag && Boolean(user.must_change_password || isDefaultPassword);

    const tokenPayload = {
      id: user.id,
      name: ownerFlag ? 'منشئ النظام (System Creator / Owner)' : user.name,
      email: user.email,
      role: effectiveRole,
      roleLabel,
      is_owner: ownerFlag,
      permissions: parsedPermissions,
      expires_at: user.expires_at || null,
      session_version: user.session_version || 1,
      must_change_password: mustChangePassword,
      authType: 'email'
    };

    const token = jwt.sign(tokenPayload, JWT_SECRET, { expiresIn: '24h' });

    await writeAuditLog({
      actorEmail: user.email,
      actorRole: ownerFlag ? 'owner' : effectiveRole,
      action: 'LOGIN_SUCCESS',
      details: { message: `تسجيل دخول ناجح (${roleLabel})` },
      ip
    });

    return res.json({
      success: true,
      message: 'تم تسجيل الدخول بنجاح',
      token,
      role: effectiveRole,
      must_change_password: mustChangePassword,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: effectiveRole,
        roleLabel,
        is_owner: ownerFlag,
        permissions: parsedPermissions,
        expires_at: user.expires_at || null,
        must_change_password: mustChangePassword
      }
    });
  } catch (err) {
    next(err);
  }
};

// Legacy endpoints redirect strictly to emailLogin (no shared PINs allowed)
exports.staffLogin = exports.emailLogin;
exports.superLogin = async (req, res) => {
  return res.status(403).json({
    success: false,
    message: 'تم إلغاء الرموز العامة الموحدة. يرجى تسجيل الدخول باستخدام البريد الإلكتروني وكلمة المرور الخاصة بحسابك.'
  });
};

// ─────────────────────────────────────────────────────────────────
// GET /api/auth/me — Verify current JWT session & return fresh RBAC info
// ─────────────────────────────────────────────────────────────────
exports.getMe = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'غير مصرح' });
    }

    if (isOwnerEmail(req.user.email)) {
      const ownerRecord = await dbGet(`SELECT id, name, email, ui_hidden, last_login FROM admin_users WHERE LOWER(email) = ?`, [req.user.email.toLowerCase()]);
      return res.json({
        success: true,
        user: {
          id: ownerRecord ? ownerRecord.id : req.user.id,
          name: ownerRecord ? ownerRecord.name : 'محمد نور غشيم (Nur Beik)',
          email: req.user.email,
          role: 'superadmin',
          roleLabel: ROLE_LABELS.owner,
          is_owner: true,
          ui_hidden: ownerRecord ? Boolean(ownerRecord.ui_hidden) : false,
          permissions: {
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
            bookings_calendar: 'edit',
            events_forms: 'edit',
            digital_archive: 'edit',
            feedbacks: 'edit',
            bio_links: 'edit',
            halls_pricing: 'edit',
            settings_backup: 'edit',
            team_members: 'edit',
            audit: 'edit'
          }
        }
      });
    }

    const userRecord = await dbGet(
      `SELECT id, name, email, role, is_active, is_owner, last_login, permissions, expires_at, must_change_password FROM admin_users WHERE id = ? OR LOWER(email) = ?`,
      [req.user.id || 0, String(req.user.email || '').toLowerCase()]
    );

    if (!userRecord || !userRecord.is_active) {
      return res.status(401).json({
        success: false,
        code: 'ACCOUNT_DISABLED',
        message: 'تم تعطيل أو إيقاف هذا الحساب'
      });
    }

    const userPerms = normalizePermissions(userRecord.permissions);

    return res.json({
      success: true,
      user: {
        id: userRecord.id,
        name: userRecord.name,
        email: userRecord.email,
        role: userRecord.role,
        roleLabel: getRoleLabel(userRecord.role, userRecord.email),
        permissions: userPerms,
        expires_at: userRecord.expires_at || null,
        must_change_password: Boolean(userRecord.must_change_password),
        is_owner: false
      }
    });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────
// GET /api/auth/users — List all users (Super Admin & Owner)
// ─────────────────────────────────────────────────────────────────
exports.listUsers = async (req, res, next) => {
  try {
    const requestorIsOwner = req.user && isOwnerEmail(req.user.email);
    const perms = req.user?.permissions || {};
    const canAccessTeam = requestorIsOwner || perms.team === 'view' || perms.team === 'edit' || perms.team_members === 'view' || perms.team_members === 'edit';
    if (!canAccessTeam) {
      return res.status(403).json({
        success: false,
        message: 'عذراً، إدارة حسابات وصلاحيات الفريق مخصصة للحسابات المصرح لها فقط.'
      });
    }

    let rows = await dbAll(
      `SELECT id, name, email, role, is_active, is_owner, ui_hidden, last_login, createdAt, permissions, expires_at, session_version, plain_password, must_change_password
       FROM admin_users
       ORDER BY is_owner DESC, id ASC`
    );

    // GHOST / STEALTH MODE: Owner account is ONLY visible to the Owner himself (نور)!
    // If another team member is viewing the team list, the Owner is 100% invisible!
    if (!requestorIsOwner) {
      rows = rows.filter(r => !isOwnerEmail(r.email));
    }

    const formattedUsers = rows.map(r => {
      const ownerRow = isOwnerEmail(r.email);
      let parsedPerms = null;
      if (ownerRow) {
        parsedPerms = {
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
      } else {
        parsedPerms = normalizePermissions(r.permissions);
      }

      let decryptedPass = null;
      if (requestorIsOwner && r.plain_password) {
        try {
          decryptedPass = decryptSecret(r.plain_password);
        } catch (e) {
          decryptedPass = null;
        }
      }

      const item = {
        id: r.id,
        name: r.name,
        email: r.email,
        role: ownerRow ? 'superadmin' : r.role,
        roleLabel: getRoleLabel(r.role, r.email),
        is_active: ownerRow ? 1 : r.is_active,
        is_owner: ownerRow ? 1 : 0,
        ui_hidden: ownerRow ? Number(r.ui_hidden || 0) : 0,
        permissions: parsedPerms,
        expires_at: r.expires_at || null,
        session_version: r.session_version || 1,
        last_login: r.last_login,
        createdAt: r.createdAt,
        must_change_password: Boolean(r.must_change_password),
        revealed_password: decryptedPass
      };

      return item;
    });

    res.json({ success: true, users: formattedUsers });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────
// POST /api/auth/users — Add New User (Super Admin & Owner)
// ─────────────────────────────────────────────────────────────────
exports.createAdminUser = async (req, res, next) => {
  try {
    const { name, email, password, role, permissions, expires_at } = req.body;
    const ip = req.ip || req.headers?.['x-forwarded-for'] || '127.0.0.1';

    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: 'يرجى تعبئة جميع الحقول المطلوبة (الاسم، البريد الإلكتروني، كلمة المرور)'
      });
    }

    if (String(password).length < 6) {
      return res.status(400).json({
        success: false,
        message: 'يجب أن تتكون كلمة المرور من 6 أحرف أو أرقام على الأقل'
      });
    }

    const emailClean = String(email).toLowerCase().trim();
    if (isOwnerEmail(emailClean)) {
      return res.status(400).json({
        success: false,
        message: 'هذا البريد الإلكتروني مسجل مسبقاً كمنشئ النظام الرئيسي'
      });
    }

    const allowedRoles = ['superadmin', 'archiver', 'viewer', 'custom'];
    const userRole = allowedRoles.includes(role) ? role : 'viewer';

    const existingUser = await dbGet(`SELECT id FROM admin_users WHERE LOWER(email) = ?`, [emailClean]);
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'البريد الإلكتروني مسجل مسبقاً في النظام'
      });
    }

    const requestorIsOwner = req.user && isOwnerEmail(req.user.email);
    let initialPermsObj = {};
    if (permissions) {
      try {
        initialPermsObj = typeof permissions === 'string' ? JSON.parse(permissions) : (permissions || {});
      } catch (e) {
        initialPermsObj = {};
      }
    } else {
      // Role-based defaults if no explicit permissions object passed
      if (userRole === 'superadmin') {
        initialPermsObj = {
          dashboard: 'edit',
          bookings: 'edit',
          calendar: 'edit',
          events: 'edit',
          monthly_activities: 'edit',
          archive: 'edit',
          reviews: 'edit',
          bio: 'edit',
          halls: 'edit',
          settings: (requestorIsOwner || req.user?.permissions?.settings === 'edit') ? 'edit' : 'none',
          team: (requestorIsOwner || req.user?.permissions?.team === 'edit' || req.user?.permissions?.team_members === 'edit') ? 'edit' : 'none'
        };
      } else if (userRole === 'archiver') {
        initialPermsObj = {
          dashboard: 'view',
          bookings: 'view',
          calendar: 'view',
          events: 'view',
          monthly_activities: 'view',
          archive: 'edit',
          reviews: 'view',
          bio: 'none',
          halls: 'none',
          settings: 'none',
          team: 'none'
        };
      } else {
        // viewer or custom
        initialPermsObj = {
          dashboard: 'view',
          bookings: 'view',
          calendar: 'view',
          events: 'view',
          monthly_activities: 'view',
          archive: 'view',
          reviews: 'view',
          bio: 'view',
          halls: 'view',
          settings: 'none',
          team: 'none'
        };
      }
    }

    const normalizedPerms = normalizePermissions(initialPermsObj);
    if (!requestorIsOwner) {
      if (req.user?.permissions?.settings !== 'edit') {
        normalizedPerms.settings = 'none';
      }
      if (req.user?.permissions?.team !== 'edit' && req.user?.permissions?.team_members !== 'edit') {
        normalizedPerms.team = 'none';
      }
      delete normalizedPerms.audit;
    }
    const permsStr = JSON.stringify(normalizedPerms);

    const hashedPassword = await bcrypt.hash(String(password), 12);
    const encryptedPlain = encryptSecret(String(password).trim());
    const result = await dbRun(
      `INSERT INTO admin_users (name, email, password, plain_password, must_change_password, role, is_active, is_owner, ui_hidden, permissions, expires_at, session_version)
       VALUES (?, ?, ?, ?, 1, ?, 1, 0, 0, ?, ?, 1)`,
      [String(name).trim(), emailClean, hashedPassword, encryptedPlain, userRole, permsStr, expires_at ? String(expires_at).trim() : null]
    );

    await writeAuditLog({
      actorEmail: req.user.email,
      actorRole: isOwnerEmail(req.user.email) ? 'owner' : req.user.role,
      action: 'USER_CREATED',
      targetEmail: emailClean,
      details: {
        name: String(name).trim(),
        role: userRole,
        roleLabel: getRoleLabel(userRole, emailClean)
      },
      ip
    });

    res.status(201).json({
      success: true,
      message: `تمت إضافة المستخدم (${name}) بصلاحية (${getRoleLabel(userRole, emailClean)}) بنجاح`,
      id: result.id
    });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────
// PUT /api/auth/users/:id — Update User Role / Status / Password
// ─────────────────────────────────────────────────────────────────
exports.updateAdminUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, role, is_active, password, ui_hidden, permissions, expires_at, revoke_sessions } = req.body;
    const ip = req.ip || req.headers?.['x-forwarded-for'] || '127.0.0.1';

    const targetUser = await dbGet(`SELECT * FROM admin_users WHERE id = ?`, [id]);
    if (!targetUser) {
      return res.status(404).json({ success: false, message: 'المستخدم غير موجود' });
    }

    // ── HARDCODED SYSTEM CREATOR IMMUNITY LOGIC ──
    if (isOwnerEmail(targetUser.email)) {
      const actorIsOwner = isOwnerEmail(req.user.email);
      if (!actorIsOwner) {
        return res.status(404).json({ success: false, message: 'المستخدم غير موجود' });
      }

      // Owner editing his own record (e.g., unhiding himself, updating name or password)
      const ownerUpdates = [];
      const ownerValues = [];
      if (name) { ownerUpdates.push('name = ?'); ownerValues.push(String(name).trim()); }
      if (typeof ui_hidden !== 'undefined') { ownerUpdates.push('ui_hidden = ?'); ownerValues.push(ui_hidden ? 1 : 0); }
      if (password && String(password).length >= 6) {
        const hashed = await bcrypt.hash(String(password), 12);
        ownerUpdates.push('password = ?');
        ownerValues.push(hashed);
      }
      if (ownerUpdates.length > 0) {
        ownerValues.push(targetUser.id);
        await dbRun(`UPDATE admin_users SET ${ownerUpdates.join(', ')} WHERE id = ?`, ownerValues);
      }

      await writeAuditLog({
        actorEmail: req.user.email,
        actorRole: 'owner',
        action: 'USER_UPDATED',
        targetEmail: OWNER_EMAIL,
        details: { updatedByOwner: true, ui_hidden: typeof ui_hidden !== 'undefined' ? ui_hidden : targetUser.ui_hidden },
        ip
      });

      return res.json({
        success: true,
        message: 'تم تحديث بيانات حساب منشئ النظام بنجاح'
      });
    }

    // ── Standard User Update ──
    const allowedRoles = ['superadmin', 'archiver', 'viewer', 'custom'];
    const updates = [];
    const values = [];
    const changeDetails = {};

    if (name && String(name).trim()) {
      updates.push('name = ?');
      values.push(String(name).trim());
      changeDetails.name = String(name).trim();
    }
    if (role && allowedRoles.includes(role)) {
      updates.push('role = ?');
      values.push(role);
      changeDetails.role = role;
      changeDetails.roleLabel = getRoleLabel(role, targetUser.email);
    }
    if (typeof is_active !== 'undefined') {
      // Prevent a non-owner admin from disabling their own currently logged-in account
      if (Number(targetUser.id) === Number(req.user.id) && !is_active) {
        return res.status(400).json({ success: false, message: 'لا يمكنك تعطيل حسابك الشخصي أثناء الجلسة الحالية' });
      }
      updates.push('is_active = ?');
      values.push(is_active ? 1 : 0);
      changeDetails.is_active = Boolean(is_active);

      // Instant Suspend: Invalidate active sessions when account is frozen
      if (!is_active) {
        updates.push('session_version = COALESCE(session_version, 1) + 1');
        changeDetails.sessionRevoked = true;
      }
    }
    if (revoke_sessions) {
      updates.push('session_version = COALESCE(session_version, 1) + 1');
      changeDetails.sessionRevoked = true;
    }
    if (typeof permissions !== 'undefined') {
      let parsedPerms = {};
      if (typeof permissions === 'string') {
        try { parsedPerms = JSON.parse(permissions); } catch(e) { parsedPerms = {}; }
      } else if (permissions && typeof permissions === 'object') {
        parsedPerms = { ...permissions };
      }
      const normalized = normalizePermissions(parsedPerms);
      if (!isOwnerEmail(req.user.email)) {
        let oldPerms = {};
        try { oldPerms = typeof targetUser.permissions === 'string' ? JSON.parse(targetUser.permissions) : (targetUser.permissions || {}); } catch(e){}
        if (req.user?.permissions?.settings !== 'edit') {
          normalized.settings = oldPerms.settings || 'none';
        }
        if (req.user?.permissions?.team !== 'edit' && req.user?.permissions?.team_members !== 'edit') {
          normalized.team = oldPerms.team || oldPerms.team_members || 'none';
        }
        delete normalized.audit;
      }
      const permsStr = JSON.stringify(normalized);
      updates.push('permissions = ?');
      values.push(permsStr);
      changeDetails.permissions = normalized;
    }
    if (typeof expires_at !== 'undefined') {
      updates.push('expires_at = ?');
      values.push(expires_at ? String(expires_at).trim() : null);
      changeDetails.expires_at = expires_at;
    }
    if (password && String(password).trim().length > 0) {
      if (String(password).length < 6) {
        return res.status(400).json({ success: false, message: 'كلمة المرور يجب أن تكون 6 أحرف على الأقل' });
      }
      const hashed = await bcrypt.hash(String(password), 12);
      const encryptedPlain = encryptSecret(String(password).trim());
      updates.push('password = ?');
      values.push(hashed);
      updates.push('plain_password = ?');
      values.push(encryptedPlain);
      if (!isOwnerEmail(targetUser.email)) {
        updates.push('must_change_password = 1');
      }
      updates.push('session_version = COALESCE(session_version, 1) + 1');
      changeDetails.passwordChanged = true;
      changeDetails.sessionRevoked = true;
    }

    if (updates.length === 0) {
      return res.status(400).json({ success: false, message: 'لا توجد بيانات جديدة للتحديث' });
    }

    values.push(id);
    await dbRun(`UPDATE admin_users SET ${updates.join(', ')} WHERE id = ?`, values);

    await writeAuditLog({
      actorEmail: req.user.email,
      actorRole: isOwnerEmail(req.user.email) ? 'owner' : req.user.role,
      action: 'USER_UPDATED',
      targetEmail: targetUser.email,
      details: changeDetails,
      ip
    });

    res.json({
      success: true,
      message: `تم تحديث بيانات وصلاحيات (${targetUser.email}) بنجاح`
    });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────
// DELETE /api/auth/users/:id — Delete User (with Owner UI-Hide Immunity)
// ─────────────────────────────────────────────────────────────────
exports.deleteAdminUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    const ip = req.ip || req.headers?.['x-forwarded-for'] || '127.0.0.1';

    const targetUser = await dbGet(`SELECT * FROM admin_users WHERE id = ?`, [id]);
    if (!targetUser) {
      return res.status(404).json({ success: false, message: 'المستخدم غير موجود' });
    }

    // ── HARDCODED SYSTEM CREATOR IMMUNITY ──
    if (isOwnerEmail(targetUser.email)) {
      if (!isOwnerEmail(req.user.email)) {
        return res.status(404).json({
          success: false,
          message: 'المستخدم غير موجود'
        });
      }
      return res.status(400).json({
        success: false,
        message: 'لا يمكن حذف الحساب الرئيسي للنظام.'
      });
    }

    // Prevent deleting own account
    if (Number(targetUser.id) === Number(req.user.id)) {
      return res.status(400).json({
        success: false,
        message: 'لا يمكنك حذف حسابك الشخصي الحالي'
      });
    }

    await dbRun(`DELETE FROM admin_users WHERE id = ?`, [id]);

    await writeAuditLog({
      actorEmail: req.user.email,
      actorRole: isOwnerEmail(req.user.email) ? 'owner' : req.user.role,
      action: 'USER_DELETED',
      targetEmail: targetUser.email,
      details: { name: targetUser.name, role: targetUser.role },
      ip
    });

    res.json({
      success: true,
      message: `تم حذف حساب (${targetUser.email}) نهائياً`
    });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────
// PUT /api/auth/change-password — Logged-in user changes own password
// ─────────────────────────────────────────────────────────────────
exports.changeOwnPassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const ip = req.ip || req.headers['x-forwarded-for'] || '127.0.0.1';

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: 'يرجى إدخال كلمة المرور الحالية وكلمة المرور الجديدة' });
    }
    if (String(newPassword).length < 6) {
      return res.status(400).json({
        success: false,
        message: 'كلمة المرور الجديدة يجب أن تتكون من 6 خانات على الأقل.'
      });
    }
    if (BANNED_PASSWORDS.includes(String(newPassword).toLowerCase())) {
      return res.status(400).json({
        success: false,
        message: 'كلمة المرور المختارة غير مقبولة أو شائعة جداً، يرجى اختيار كلمة مرور أخرى.'
      });
    }

    const user = await dbGet(`SELECT * FROM admin_users WHERE LOWER(email) = ?`, [String(req.user.email).toLowerCase()]);
    if (!user) {
      return res.status(404).json({ success: false, message: 'الحساب غير موجود' });
    }

    const isMatch = await bcrypt.compare(String(currentPassword), user.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'كلمة المرور الحالية غير صحيحة' });
    }

    const hashed = await bcrypt.hash(String(newPassword), 12);
    const encryptedPlain = encryptSecret(String(newPassword).trim());
    await dbRun(
      `UPDATE admin_users SET password = ?, plain_password = ?, must_change_password = 0 WHERE id = ?`,
      [hashed, encryptedPlain, user.id]
    );

    await writeAuditLog({
      actorEmail: user.email,
      actorRole: isOwnerEmail(user.email) ? 'owner' : user.role,
      action: 'PASSWORD_CHANGED',
      targetEmail: user.email,
      details: { message: 'تغيير كلمة المرور الشخصية للحساب' },
      ip
    });

    res.json({ success: true, message: 'تم تحديث كلمة المرور الخاصة بحسابك بنجاح' });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────
// PUT /api/auth/profile — Logged-in user updates own display name
// ─────────────────────────────────────────────────────────────────
exports.updateOwnProfile = async (req, res, next) => {
  try {
    const rawName = String(req.body?.name || '').trim();
    const ip = req.ip || req.headers['x-forwarded-for'] || '127.0.0.1';

    if (rawName.length < 2 || rawName.length > 80) {
      return res.status(400).json({
        success: false,
        message: 'يرجى إدخال اسم صحيح (من حرفين إلى 80 حرفاً)'
      });
    }

    const user = await dbGet(`SELECT * FROM admin_users WHERE LOWER(email) = ?`, [String(req.user.email).toLowerCase()]);
    if (!user) {
      return res.status(404).json({ success: false, message: 'الحساب غير موجود' });
    }

    await dbRun(`UPDATE admin_users SET name = ? WHERE id = ?`, [rawName, user.id]);

    await writeAuditLog({
      actorEmail: user.email,
      actorRole: isOwnerEmail(user.email) ? 'owner' : user.role,
      action: 'USER_UPDATED',
      targetEmail: user.email,
      details: { message: `تحديث الاسم الشخصي إلى: ${rawName}` },
      ip
    });

    res.json({
      success: true,
      message: 'تم تحديث اسمك بنجاح',
      user: {
        id: user.id,
        name: rawName,
        email: user.email,
        role: isOwnerEmail(user.email) ? 'owner' : user.role
      }
    });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────
// POST /api/auth/forgot-password — Self-Service Password Reset Link
// ─────────────────────────────────────────────────────────────────
exports.forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;
    const ip = req.ip || req.headers['x-forwarded-for'] || '127.0.0.1';

    if (!email || !String(email).trim()) {
      return res.status(400).json({ success: false, message: 'يرجى إدخال البريد الإلكتروني المسجل' });
    }

    const emailClean = String(email).toLowerCase().trim();
    const user = await dbGet(`SELECT * FROM admin_users WHERE LOWER(email) = ?`, [emailClean]);

    // Neutral message preventing user enumeration attacks
    const neutralMessage = 'إذا كان البريد مسجلاً في النظام، فستصلك تعليمات استعادة كلمة المرور.';

    if (!user) {
      await writeAuditLog({
        actorEmail: emailClean,
        actorRole: 'unknown',
        action: 'PASSWORD_RESET_REJECTED',
        details: { reason: 'طلب استعادة لبريد غير مسجل' },
        ip
      });
      return res.json({
        success: true,
        message: neutralMessage
      });
    }

    if (user.is_active === 0 || user.is_active === '0') {
      await writeAuditLog({
        actorEmail: emailClean,
        actorRole: user.role,
        action: 'PASSWORD_RESET_REJECTED',
        details: { reason: 'محاولة استرجاع لحساب معطل' },
        ip
      });
      return res.json({
        success: true,
        message: neutralMessage
      });
    }

    // Generate One-Time Reset Token valid for strictly 15 minutes
    const resetToken = crypto.randomBytes(32).toString('hex');
    const expiry = new Date(Date.now() + RESET_TOKEN_EXPIRY_MINUTES * 60 * 1000).toISOString();

    await dbRun(
      `UPDATE admin_users SET reset_token = ?, reset_token_expiry = ? WHERE id = ?`,
      [resetToken, expiry, user.id]
    );

    const protocol = (req.headers && req.headers['x-forwarded-proto']) || req.protocol || 'http';
    const host = (typeof req.get === 'function' ? req.get('host') : (req.headers && req.headers.host)) || `localhost:${process.env.PORT || 3000}`;
    const baseUrl = process.env.APP_URL || `${protocol}://${host}`;
    const resetLink = `${baseUrl}/admin.html?action=reset-password&reset_token=${resetToken}&token=${resetToken}`;

    let recipientName = user.name || user.email.split('@')[0];
    if (user.email === 'nur.beik1237@gmail.com' || recipientName === 'مدير النظام' || recipientName.includes('منشئ')) {
      recipientName = 'مدير النظام';
    }

    const emailResult = await sendPasswordResetEmail(user.email, recipientName, resetLink);

    if (!emailResult.success) {
      console.warn(`⚠️ [Password Recovery] SMTP unconfigured or failed for ${user.email}: ${emailResult.message}`);
      await writeAuditLog({
        actorEmail: user.email,
        actorRole: isOwnerEmail(user.email) ? 'owner' : user.role,
        action: 'PASSWORD_RESET_FALLBACK_LINK_GENERATED',
        targetEmail: user.email,
        details: { note: 'تم توليد الرابط لعدم توفر خادم بريد خارجي', error: emailResult.error },
        ip
      });
    } else {
      await writeAuditLog({
        actorEmail: user.email,
        actorRole: isOwnerEmail(user.email) ? 'owner' : user.role,
        action: 'PASSWORD_RESET_REQUESTED',
        targetEmail: user.email,
        details: { message: 'تم إرسال رابط استعادة كلمة المرور عبر البريد الإلكتروني بنجاح' },
        ip
      });
    }

    res.json({
      success: true,
      message: neutralMessage
    });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────
// GET /api/auth/verify-reset-token — Check validity of reset token
// ─────────────────────────────────────────────────────────────────
exports.verifyResetToken = async (req, res, next) => {
  try {
    const token = String(req.query.token || req.query.reset_token || '').trim();
    if (!token) {
      return res.status(400).json({ success: false, valid: false, message: 'رمز الاستعادة مطلوب' });
    }

    const user = await dbGet(
      `SELECT id, name, email, reset_token_expiry FROM admin_users WHERE reset_token = ? AND reset_token_expiry > ?`,
      [token, new Date().toISOString()]
    );

    if (!user) {
      return res.status(400).json({
        success: false,
        valid: false,
        message: 'رابط استعادة كلمة المرور غير صالح أو انتهت صلاحيته (صالح لمدة 15 دقيقة فقط). يرجى طلب رابط جديد.'
      });
    }

    let displayName = user.name || user.email.split('@')[0];
    if (user.email === 'nur.beik1237@gmail.com' || displayName === 'مدير النظام' || displayName.includes('منشئ')) {
      displayName = 'مدير النظام';
    }

    res.json({
      success: true,
      valid: true,
      user: {
        name: displayName,
        email: user.email
      }
    });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────
// POST /api/auth/reset-password — Complete Password Reset with Token
// ─────────────────────────────────────────────────────────────────
exports.resetPassword = async (req, res, next) => {
  try {
    const { token, password } = req.body;
    const ip = req.ip || req.headers['x-forwarded-for'] || '127.0.0.1';

    if (!token || !password) {
      return res.status(400).json({ success: false, message: 'الرابط أو كلمة المرور الجديدة غير مكتملة' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ success: false, message: 'كلمة المرور يجب أن تكون 6 أحرف على الأقل' });
    }

    const user = await dbGet(
      `SELECT * FROM admin_users WHERE reset_token = ? AND reset_token_expiry > ?`,
      [token, new Date().toISOString()]
    );

    if (!user) {
      return res.status(400).json({
        success: false,
        message: 'رابط استعادة كلمة المرور غير صالح أو انتهت صلاحيته (صالح لمدة 15 دقيقة فقط). يرجى طلب رابط جديد.'
      });
    }

    const hashed = await bcrypt.hash(String(password), 12);
    const encryptedPlain = encryptSecret(String(password).trim());
    await dbRun(
      `UPDATE admin_users SET password = ?, plain_password = ?, must_change_password = 0, reset_token = NULL, reset_token_expiry = NULL, session_version = session_version + 1 WHERE id = ?`,
      [hashed, encryptedPlain, user.id]
    );

    await writeAuditLog({
      actorEmail: user.email,
      actorRole: isOwnerEmail(user.email) ? 'owner' : user.role,
      action: 'PASSWORD_RESET_COMPLETED',
      targetEmail: user.email,
      details: { message: 'تم تعيين كلمة مرور جديدة بنجاح وإبطال الرابط وجلسات الدخول السابقة' },
      ip
    });

    res.json({
      success: true,
      message: 'تم تعيين كلمة المرور الجديدة بنجاح! يمكنك الآن تسجيل الدخول بحسابك.'
    });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────
// GET /api/auth/audit-log — Security Audit Log (System Creator Only)
// ─────────────────────────────────────────────────────────────────
exports.getAuditLog = async (req, res, next) => {
  try {
    if (!req.user || !isOwnerEmail(req.user.email)) {
      return res.status(403).json({
        success: false,
        message: 'سجل الحركات الأمني مخصص حصرياً لمنشئ النظام (System Creator)'
      });
    }

    const { page = 1, limit = 100, action, search } = req.query;
    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 100, 1), 500);
    const offset = (Math.max(parseInt(page, 10) || 1, 1) - 1) * safeLimit;

    let query = `SELECT * FROM audit_log`;
    const params = [];
    const conditions = [];

    if (action && action !== 'all') {
      conditions.push(`action = ?`);
      params.push(action);
    }
    if (search && String(search).trim()) {
      const q = `%${String(search).trim()}%`;
      conditions.push(`(actor_email LIKE ? OR target_email LIKE ? OR details LIKE ? OR action LIKE ?)`);
      params.push(q, q, q, q);
    }

    if (conditions.length > 0) {
      query += ` WHERE ${conditions.join(' AND ')}`;
    }

    query += ` ORDER BY id DESC LIMIT ? OFFSET ?`;
    params.push(safeLimit, offset);

    const rows = await dbAll(query, params);

    let countQuery = `SELECT COUNT(*) as total FROM audit_log`;
    if (conditions.length > 0) {
      countQuery += ` WHERE ${conditions.join(' AND ')}`;
    }
    const countRow = await dbGet(countQuery, params.slice(0, params.length - 2));

    res.json({
      success: true,
      logs: rows,
      total: countRow ? countRow.total : rows.length,
      page: parseInt(page, 10) || 1,
      limit: safeLimit
    });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────
// DELETE /api/auth/audit-log — Clear Audit Log (Strictly Owner Only)
// ─────────────────────────────────────────────────────────────────
exports.clearAuditLog = async (req, res, next) => {
  try {
    if (!req.user || !isOwnerEmail(req.user.email)) {
      return res.status(403).json({
        success: false,
        message: 'هذا الإجراء مخصص حصرياً لمنشئ النظام (nur.beik1237@gmail.com)'
      });
    }
    await dbRun(`DELETE FROM audit_log`);
    await writeAuditLog({
      actorEmail: OWNER_EMAIL,
      actorRole: 'owner',
      action: 'AUDIT_LOG_CLEARED',
      details: { message: 'تم تصفير ومسح سجل الحركات الأمني بواسطة منشئ النظام' },
      ip: req.ip || '127.0.0.1'
    });
    res.json({
      success: true,
      message: 'تم مسح وتصفير سجل الحركات الأمني بنجاح'
    });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────
// DELETE /api/auth/audit-log/:id — Delete Single Audit Log Entry (Owner Only)
// ─────────────────────────────────────────────────────────────────
exports.deleteAuditLogItem = async (req, res, next) => {
  try {
    if (!req.user || !isOwnerEmail(req.user.email)) {
      return res.status(403).json({
        success: false,
        message: 'حذف السجلات الأمنية مخصص حصرياً لمنشئ النظام (nur.beik1237@gmail.com)'
      });
    }
    const logId = req.params.id;
    if (!logId) {
      return res.status(400).json({ success: false, message: 'معرف السجل مطلوب' });
    }
    await dbRun(`DELETE FROM audit_log WHERE id = ?`, [logId]);
    res.json({
      success: true,
      message: 'تم حذف السجل الأمني بنجاح'
    });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────
// GET /api/auth/users/:id/revealed-password — (Strictly System Creator only)
// ─────────────────────────────────────────────────────────────────
exports.getRevealedUserPassword = async (req, res, next) => {
  try {
    if (!req.user || !isOwnerEmail(req.user.email)) {
      return res.status(403).json({
        success: false,
        message: 'مخصص حصرياً لمنشئ ومؤسس النظام (System Creator)'
      });
    }

    const { id } = req.params;
    const user = await dbGet(`SELECT id, name, email, plain_password, must_change_password FROM admin_users WHERE id = ?`, [id]);
    if (!user) {
      return res.status(404).json({ success: false, message: 'المستخدم غير موجود' });
    }

    let revealed = null;
    if (user.plain_password) {
      try {
        revealed = decryptSecret(user.plain_password);
      } catch (e) {
        revealed = null;
      }
    }

    return res.json({
      success: true,
      revealed_password: revealed,
      must_change_password: Boolean(user.must_change_password)
    });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────
// GET /api/auth/assignees — Active team assignees for tasks & activities dropdowns
// ─────────────────────────────────────────────────────────────────
exports.listAssignees = async (req, res, next) => {
  try {
    const usersRows = await dbAll(
      `SELECT id, name, email, role FROM admin_users WHERE is_active = 1 ORDER BY id ASC`
    );
    const assignees = (usersRows || [])
      .filter((u) => String(u.email || '').toLowerCase().trim() !== 'nur.beik1237@gmail.com')
      .map((u) => {
        let cleanName = String(u.name || '').trim();
        if (cleanName.includes('(')) cleanName = cleanName.split('(')[0].trim();
        return {
          id: u.id,
          name: cleanName || (u.email ? u.email.split('@')[0] : 'عضو فريق'),
          email: u.email,
          role: u.role
        };
      });

    res.json({ success: true, assignees });
  } catch (err) {
    next(err);
  }
};

exports.writeAuditLog = writeAuditLog;


