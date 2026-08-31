/* ==========================================================================
   MAJARRA COMMUNITY CENTER - AUTHENTICATION CONTROLLER
   ========================================================================== */

const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { dbGet } = require('../config/database');

const JWT_SECRET = process.env.JWT_SECRET || 'majarra_super_secret_jwt_key_2026';

// POST /api/auth/staff-login - Staff Authentication
exports.staffLogin = async (req, res, next) => {
  try {
    const { pin } = req.body;

    if (!pin) {
      return res.status(400).json({
        success: false,
        message: 'يرجى إدخال الرمز السري'
      });
    }

    const row = await dbGet(`SELECT value FROM settings WHERE key = 'staff_pin'`);
    const masterRow = await dbGet(`SELECT value FROM settings WHERE key = 'master_pin'`);

    let isValid = false;
    let isMaster = false;

    if (row && bcrypt.compareSync(pin, row.value)) {
      isValid = true;
    } else if (masterRow && bcrypt.compareSync(pin, masterRow.value)) {
      isValid = true;
      isMaster = true;
    }

    if (isValid) {
      const role = isMaster ? 'superadmin' : 'staff';
      const token = jwt.sign(
        { role, authenticatedAt: new Date().toISOString() },
        JWT_SECRET,
        { expiresIn: '12h' }
      );

      return res.json({
        success: true,
        message: 'تم تسجيل الدخول بنجاح',
        token,
        role
      });
    }

    res.status(401).json({
      success: false,
      message: 'الرمز السري الخاص بالموظفين غير صحيح'
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/super-login - Super Admin Master Authentication
exports.superLogin = async (req, res, next) => {
  try {
    const { pin } = req.body;

    if (!pin) {
      return res.status(400).json({
        success: false,
        message: 'يرجى إدخال رمز المدير العام'
      });
    }

    const masterRow = await dbGet(`SELECT value FROM settings WHERE key = 'master_pin'`);

    if (masterRow && bcrypt.compareSync(pin, masterRow.value)) {
      const token = jwt.sign(
        { role: 'superadmin', masterAccess: true, authenticatedAt: new Date().toISOString() },
        JWT_SECRET,
        { expiresIn: '6h' }
      );

      return res.json({
        success: true,
        message: 'تم فتح صلاحية المدير العام بنجاح',
        token,
        role: 'superadmin'
      });
    }

    res.status(401).json({
      success: false,
      message: 'رمز المدير العام الماستر غير صحيح'
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/auth/me - Verify current JWT session & role
exports.getMe = async (req, res, next) => {
  try {
    res.json({
      success: true,
      user: req.user
    });
  } catch (err) {
    next(err);
  }
};
