/* ==========================================================================
   MAJARRA COMMUNITY CENTER - AUTHENTICATION MIDDLEWARE
   - JWT Bearer Token Verification
   - Role Based Access Control (Staff vs Super Admin)
   ========================================================================== */

const jwt = require('jsonwebtoken');
const JWT_SECRET = process.env.JWT_SECRET || 'majarra_super_secret_jwt_key_2026';

function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({
      success: false,
      code: 'UNAUTHORIZED',
      message: 'مطلوب تسجيل الدخول والتوكـن للوصول لهذه اللوحة'
    });
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({
        success: false,
        code: 'TOKEN_EXPIRED',
        message: 'جلسة الدخول منتهية الصلاحية أو غير صالحة. يرجى إعادة تسجيل الدخول.'
      });
    }
    req.user = user;
    next();
  });
}

function requireSuperAdmin(req, res, next) {
  if (req.user && (req.user.role === 'superadmin' || req.user.role === 'master')) {
    next();
  } else {
    res.status(403).json({
      success: false,
      code: 'FORBIDDEN',
      message: 'صلاحية المدير العام مطلوبة لتعديل وتغيير الإعدادات الأساسية'
    });
  }
}

module.exports = {
  authenticateToken,
  requireSuperAdmin
};
