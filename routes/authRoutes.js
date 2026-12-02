/* ==========================================================================
   MAJARRA COMMUNITY CENTER - AUTH & RBAC ROUTES v3.0
   - Exclusive Email/Password Login
   - Self-Service Password Reset Flow
   - Personal Password Change
   - RBAC User Management (Super Admin & Owner)
   - Security Audit Log (System Creator / Owner Only)
   ========================================================================== */

const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { authLimiter, passwordResetLimiter } = require('../middleware/rateLimiter');
const { authenticateToken, requireSuperAdmin, isOwnerEmail } = require('../middleware/authMiddleware');

// ── Exclusive Email & Password Login
router.post('/login', authLimiter, authController.emailLogin);
router.post('/staff-login', authLimiter, authController.staffLogin);
router.post('/login-pin', authLimiter, authController.staffLogin);
router.post('/super-login', authLimiter, authController.superLogin);
router.post('/verify-pin', authLimiter, authController.superLogin);

// ── Self-Service Password Reset Flow
router.post('/forgot-password', passwordResetLimiter, authController.forgotPassword);
router.get('/verify-reset-token', authController.verifyResetToken);
router.post('/reset-password', passwordResetLimiter, authController.resetPassword);

// ── Personal Account Updates (Any authenticated user)
router.put('/change-password', authenticateToken, authController.changeOwnPassword);
router.put('/profile', authenticateToken, authController.updateOwnProfile);

// ── Session Verification
router.get('/me', authenticateToken, authController.getMe);
router.get('/assignees', authenticateToken, authController.listAssignees);

// ── User Management (Owner or accounts explicitly granted team_members permission)
const requireOwnerOnly = (req, res, next) => {
  if (req.user && isOwnerEmail(req.user.email)) {
    return next();
  }
  return res.status(403).json({
    success: false,
    message: 'هذا الإجراء مخصص حصرياً للمدير العام الرئيسي.'
  });
};

const requireTeamAccess = (minLevel = 'view') => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'غير مصرح' });
    }
    if (isOwnerEmail(req.user.email)) {
      return next();
    }
    const perms = req.user.permissions || {};
    const teamPerm = perms.team || perms.team_members || 'none';
    if (teamPerm === 'none') {
      return res.status(403).json({
        success: false,
        message: 'عذراً، قسم إدارة فريق العمل محجوب عن حسابك.'
      });
    }
    if (minLevel === 'edit' && teamPerm !== 'edit') {
      return res.status(403).json({
        success: false,
        message: 'عذراً، يمتلك حسابك صلاحية القراءة فقط لفريق العمل.'
      });
    }
    return next();
  };
};

router.get('/users', authenticateToken, requireTeamAccess('view'), authController.listUsers);
router.get('/users/:id/revealed-password', authenticateToken, requireOwnerOnly, authController.getRevealedUserPassword);
router.post('/users', authenticateToken, requireTeamAccess('edit'), authController.createAdminUser);
router.put('/users/:id', authenticateToken, requireTeamAccess('edit'), authController.updateAdminUser);
router.delete('/users/:id', authenticateToken, requireTeamAccess('edit'), authController.deleteAdminUser);

// ── Security Audit Log (Strictly System Creator: nur.beik1237@gmail.com)
router.get('/audit-log', authenticateToken, (req, res, next) => {
  if (req.user && isOwnerEmail(req.user.email)) {
    return next();
  }
  return res.status(403).json({
    success: false,
    message: 'سجل الحركات الأمني مخصص حصرياً لمنشئ النظام (System Creator)'
  });
}, authController.getAuditLog);

router.delete('/audit-log', authenticateToken, (req, res, next) => {
  if (req.user && isOwnerEmail(req.user.email)) {
    return next();
  }
  return res.status(403).json({
    success: false,
    message: 'سجل الحركات الأمني مخصص حصرياً لمنشئ النظام (System Creator)'
  });
}, authController.clearAuditLog);

router.delete('/audit-log/:id', authenticateToken, (req, res, next) => {
  if (req.user && isOwnerEmail(req.user.email)) {
    return next();
  }
  return res.status(403).json({
    success: false,
    message: 'سجل الحركات الأمني مخصص حصرياً لمنشئ النظام (System Creator)'
  });
}, authController.deleteAuditLogItem);

module.exports = router;
