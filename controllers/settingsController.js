/* ==========================================================================
   MAJARRA COMMUNITY CENTER - SUPER ADMIN SETTINGS CONTROLLER
   ========================================================================== */

const bcrypt = require('bcryptjs');
const { dbGet, dbRun } = require('../config/database');

// GET /api/admin/settings - Fetch system settings (Halls config, phone, email, & instagram)
exports.getSettings = async (req, res, next) => {
  try {
    const hallsRow = await dbGet(`SELECT value FROM settings WHERE key = 'halls_config'`);
    const phoneRow = await dbGet(`SELECT value FROM settings WHERE key = 'admin_phone'`);
    const emailRow = await dbGet(`SELECT value FROM settings WHERE key = 'admin_email'`);
    const instaRow = await dbGet(`SELECT value FROM settings WHERE key = 'admin_instagram'`);

    let hallsConfig = {};
    if (hallsRow && hallsRow.value) {
      try { hallsConfig = JSON.parse(hallsRow.value); } catch (e) {}
    }

    res.json({
      success: true,
      settings: {
        halls: hallsConfig,
        adminPhone: phoneRow ? phoneRow.value : '+90 538 506 29 89',
        adminEmail: emailRow ? emailRow.value : 'nur.beik1237@gmail.com',
        adminInstagram: instaRow ? instaRow.value : 'https://www.instagram.com/majarracommunity/'
      }
    });
  } catch (err) {
    next(err);
  }
};

// PUT /api/admin/settings/halls - Update hall capacities, names, descriptions
exports.updateHallsConfig = async (req, res, next) => {
  try {
    const { halls } = req.body;

    if (!halls || typeof halls !== 'object') {
      return res.status(400).json({
        success: false,
        message: 'بيانات القاعات غير صالحة'
      });
    }

    await dbRun(`INSERT OR REPLACE INTO settings (key, value) VALUES ('halls_config', ?)`, [JSON.stringify(halls)]);

    res.json({
      success: true,
      message: 'تم حفظ وتحديث كافة إعدادات وسعات القاعات في قاعدة البيانات بنجاح'
    });
  } catch (err) {
    next(err);
  }
};

// PUT /api/admin/settings/pins - Update Staff & Super Admin PIN Passwords
exports.updatePins = async (req, res, next) => {
  try {
    const { staffPin, masterPin } = req.body;

    if (staffPin) {
      if (staffPin.length < 4) {
        return res.status(400).json({ success: false, message: 'رمز الموظفين يجب أن لا يقل عن 4 أرقام' });
      }
      const hash = bcrypt.hashSync(staffPin, 10);
      await dbRun(`INSERT OR REPLACE INTO settings (key, value) VALUES ('staff_pin', ?)`, [hash]);
    }

    if (masterPin) {
      if (masterPin.length < 4) {
        return res.status(400).json({ success: false, message: 'رمز المدير العام يجب أن لا يقل عن 4 أرقام' });
      }
      const hash = bcrypt.hashSync(masterPin, 10);
      await dbRun(`INSERT OR REPLACE INTO settings (key, value) VALUES ('master_pin', ?)`, [hash]);
    }

    res.json({
      success: true,
      message: 'تم حفظ وتشفير الرموز السرية الجديدة في قاعدة البيانات بنجاح'
    });
  } catch (err) {
    next(err);
  }
};

// PUT /api/admin/settings/phone - Update Official WhatsApp Contact Phone
exports.updatePhone = async (req, res, next) => {
  try {
    const { adminPhone } = req.body;

    if (!adminPhone) {
      return res.status(400).json({ success: false, message: 'رقم الهاتف مطلوب' });
    }

    await dbRun(`INSERT OR REPLACE INTO settings (key, value) VALUES ('admin_phone', ?)`, [adminPhone]);

    res.json({
      success: true,
      message: 'تم حفظ وتحديث رقم الواتساب المعتمد بنجاح'
    });
  } catch (err) {
    next(err);
  }
};

// PUT /api/admin/settings/email - Update Official Center Email
exports.updateEmail = async (req, res, next) => {
  try {
    const { adminEmail } = req.body;

    if (!adminEmail || !adminEmail.includes('@')) {
      return res.status(400).json({ success: false, message: 'بريد إلكتروني غير صالح' });
    }

    await dbRun(`INSERT OR REPLACE INTO settings (key, value) VALUES ('admin_email', ?)`, [adminEmail]);

    res.json({
      success: true,
      message: 'تم حفظ وتحديث البريد الإلكتروني المعتمد للمركز بنجاح'
    });
  } catch (err) {
    next(err);
  }
};

// PUT /api/admin/settings/instagram - Update Official Instagram Profile Link
exports.updateInstagram = async (req, res, next) => {
  try {
    const { adminInstagram } = req.body;

    if (!adminInstagram) {
      return res.status(400).json({ success: false, message: 'رابط الإنستغرام مطلوب' });
    }

    await dbRun(`INSERT OR REPLACE INTO settings (key, value) VALUES ('admin_instagram', ?)`, [adminInstagram]);

    res.json({
      success: true,
      message: 'تم حفظ وتحديث رابط إنستغرام المعتمد بنجاح'
    });
  } catch (err) {
    next(err);
  }
};
