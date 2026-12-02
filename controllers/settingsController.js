/* ==========================================================================
   MAJARRA COMMUNITY CENTER - SUPER ADMIN SETTINGS CONTROLLER (FULL CONTROL)
   ========================================================================== */

const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { dbGet, dbRun, dbAll } = require('../config/database');
const { writeAuditLog } = require('./authController');
const { isOwnerEmail } = require('../middleware/authMiddleware');
const backupService = require('../services/backupService');
const { BACKUPS_DIR } = require('../config/storage');
const settingsService = require('../services/settingsService');

// Helper to safely parse JSON settings from db
const getJsonSetting = async (key, fallback) => {
  const row = await dbGet(`SELECT value FROM settings WHERE key = ?`, [key]);
  if (row && row.value) {
    try { return JSON.parse(row.value); } catch (e) {}
  }
  return fallback;
};

// GET /api/admin/settings/unified - Master unified settings for modern Settings Center
exports.getUnifiedSettings = async (req, res, next) => {
  try {
    const all = await settingsService.getAllSettings();
    res.json({
      success: true,
      settings: all,
      version: settingsService.getVersion()
    });
  } catch (err) {
    next(err);
  }
};

// PUT /api/admin/settings/unified - Bulk atomic update for Settings Center
exports.updateUnifiedSettings = async (req, res, next) => {
  try {
    const payload = req.body || {};
    const actorEmail = req.user?.email || 'admin';
    const updatedGroups = [];
    for (const [key, val] of Object.entries(payload)) {
      if (key in settingsService.SETTINGS_DEFAULTS) {
        await settingsService.updateSettingGroup(key, val, actorEmail);
        updatedGroups.push(key);
      }
    }
    await writeAuditLog({
      actorEmail,
      actorRole: req.user ? req.user.role : 'superadmin',
      action: 'SETTINGS_UNIFIED_UPDATED',
      details: { updatedGroups },
      ip: req.ip
    });
    const all = await settingsService.getAllSettings();
    res.json({
      success: true,
      message: 'تم حفظ ومزامنة كافة الإعدادات بنجاح في عموم الموقع',
      settings: all,
      version: settingsService.getVersion()
    });
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ success: false, message: err.message });
    }
    next(err);
  }
};

// PUT /api/admin/settings/group/:groupKey - Update specific settings group
exports.updateSettingGroupApi = async (req, res, next) => {
  try {
    const { groupKey } = req.params;
    const data = req.body || {};
    if (!groupKey || !(groupKey in settingsService.SETTINGS_DEFAULTS)) {
      return res.status(400).json({ success: false, message: 'مجموعة الإعدادات غير معروفة' });
    }
    const actorEmail = req.user?.email || 'admin';
    const updated = await settingsService.updateSettingGroup(groupKey, data, actorEmail);
    await writeAuditLog({
      actorEmail,
      actorRole: req.user ? req.user.role : 'superadmin',
      action: 'SETTINGS_GROUP_UPDATED',
      details: { groupKey },
      ip: req.ip
    });
    res.json({
      success: true,
      message: `تم تحديث إعدادات (${groupKey}) بنجاح ومزامنتها لحظياً`,
      group: updated,
      version: settingsService.getVersion()
    });
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ success: false, message: err.message });
    }
    next(err);
  }
};

// POST /api/admin/settings/rollback - Roll back a setting group to a specific version
exports.rollbackSettingApi = async (req, res, next) => {
  try {
    const { key, version } = req.body || {};
    if (!key || version === undefined || version === null) {
      return res.status(400).json({
        success: false,
        message: 'مفتاح القسم ورقم الإصدار مطلوبان لإجراء التراجع'
      });
    }

    const actorEmail = req.user ? req.user.email : 'admin';
    const result = await settingsService.rollbackSetting(key, Number(version), actorEmail);

    await writeAuditLog({
      actorEmail,
      actorRole: req.user ? req.user.role : 'superadmin',
      action: 'SETTINGS_ROLLBACK',
      details: { key, targetVersion: version, currentVersion: result.currentVersion },
      ip: req.ip
    });

    res.json(result);
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ success: false, message: err.message });
    }
    next(err);
  }
};

// GET /api/admin/settings/history/:groupKey - Get version history for a setting group
exports.getSettingHistoryApi = async (req, res, next) => {
  try {
    const { groupKey } = req.params;
    if (!groupKey) {
      return res.status(400).json({ success: false, message: 'مفتاح القسم مطلوب' });
    }
    const history = await settingsService.getSettingHistory(groupKey);
    res.json({
      success: true,
      groupKey,
      history
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/admin/settings - Fetch site settings scoped by module permission
exports.getSettings = async (req, res, next) => {
  try {
    const hallsConfig = await getJsonSetting('halls_config', {
      ofoq: {
        name: 'قاعة أفــُـق',
        cap: 25,
        desc: 'مساحة مريحة ومجهزة بالكامل مناسبة للورش التدريبية والجلسات التفاعلية والأنشطة الشبابية.',
        img: 'assets/workshop.jpg',
        hourlyRate: 2500,
        status: 'active',
        gear: ['بروجكتر وشاشة', 'نظام صوتي', 'وايفاي سريع', 'طاولات وكراسي', 'تكييف وتدفئة']
      },
      diwan: {
        name: 'قاعة ديـــوان',
        cap: 30,
        desc: 'قاعة واسعة وأنيقة مخصصة للندوات، المحاضرات، والأنشطة الثقافية والمجتمعية الكبرى.',
        img: 'assets/grand.jpg',
        hourlyRate: 3000,
        status: 'active',
        gear: ['منصة إلقاء', 'شاشة بروجكتر عملاقة', 'نظام صوتي احترافي', 'ميكروفونات لاسلكية', 'وايفاي سريع']
      },
      sadeem: {
        name: 'قاعة ســديم',
        cap: 18,
        desc: 'قاعة اجتماعات مغلقة وهادئة مخصصة لاجتماعات فرق العمل والجلسات الاستشارية وتصوير المحتوى.',
        img: 'assets/meeting.jpg',
        hourlyRate: 2000,
        status: 'active',
        gear: ['شاشة عرض تفاعلية', 'طاولة اجتماعات كبرى', 'إضاءة تصوير محتوى', 'عزل صوت ممتاز', 'وايفاي سريع']
      }
    });

    const packagesConfig = await getJsonSetting('packages_config', {
      kafo: {
        title: 'باقة كَفـُو',
        subtitle: 'المخصصة للأنشطة غير الربحية وتستهدف المساهمات الاجتماعية والشبابية.',
        priceText: 'مجانية 100%',
        badge: 'الأكثر اختياراً للجمعيات والأنشطة المجتمعية',
        features: [
          'استخدام القاعة المحددة بالكامل طوال فترة الفعالية',
          'استخدام كراسي وطاولات وشاشة البروجكتر مع النظام الصوتي',
          'دعم فني من فريق المركز لإعداد وتجهيز القاعة',
          'إتاحة شبكة الإنترنت السريعة (Wi-Fi) لجميع الحضور'
        ]
      },
      alaEyni: {
        title: 'باقة على عيني',
        subtitle: 'الباقة الشاملة لقاعة وتجهيزات ومشروبات وسناك ساخن لضيوفكم.',
        priceText: 'تتفاوت بحسب القاعة (من 225 TL إلى 350 TL للأنشطة غير الربحية)',
        badge: 'شاملة الضيافة الكاملة والبوفيه',
        ofoqPrice: '225 TL',
        diwanPrice: '350 TL',
        sadeemPrice: '225 TL',
        features: [
          'جميع مميزات وتجهيزات باقة كَفـُو بالكامل',
          'بوفيه مفتوح للمشروبات الساخنة (شاي، قهوة، أعشاب) طول فترة الفعالية',
          'ضيافة خفيفة وسناك ساخن وتجهيز البوفيه الخاص بالقاعة',
          'مساعد وفريق ضيافة مخصص لخدمة الضيوف والحضور'
        ]
      }
    });

    const perms = (req.user && req.user.permissions) || {};
    const canViewSystemSettings = isOwnerEmail(req.user?.email) ||
      perms['settings_backup'] === 'view' ||
      perms['settings_backup'] === 'edit';

    if (!canViewSystemSettings) {
      // User only has halls_pricing permission — return only halls & pricing data
      return res.json({
        success: true,
        settings: {
          halls: hallsConfig,
          packages: packagesConfig,
          pricingMatrix: await getJsonSetting('pricing_matrix', null),
          bookingFields: await getJsonSetting('booking_fields', null)
        }
      });
    }

    const siteConfig = await getJsonSetting('site_config', {
      siteName: 'مركز مجرّة المجتمعي',
      tagline: 'بوابة حجز القاعات والفعاليات والمساحات الإبداعية',
      logoUrl: 'assets/majarra_official_icon.png',
      receiptLogoUrl: 'assets/majarra_receipt_logo.png',
      announcementBanner: 'أهلاً بكم في مركز مجرة المجتمعي — بوابة حجز القاعات والفعاليات الإبداعية',
      announcementEnabled: true,
      workingHours: 'يومياً من الساعة 11:00 صباحاً حتى 07:00 مساءً',
      addressUrl: 'https://www.google.com/maps/place/Majarra+Community+-+%D9%85%D8%B1%D9%83%D8%B2+%D9%85%D8%AC%D8%B1%D9%91%D8%A9%E2%80%AD/@37.0678503,37.3742895,17z/data=!3m1!4b1!4m6!3m5!1s0x1531e142eed4ad23:0x15a7470cf46658c6!8m2!3d37.0678503!4d37.3742895!16s%2Fg%2F11nbvg75kp'
    });

    const policiesConfig = await getJsonSetting('policies_config', {
      bookingTerms: '1. يرجى التزام المواعيد المحددة لبدء وانتهاء الحجز.\n2. الحفاظ على سلامة القاعة والتجهيزات الصوتية والضوئية.\n3. يرجى إبلاغ إدارة المركز بأي تغيير في مواعيد الحجز قبل 24 ساعة على الأقل.',
      cancellationPolicy: 'يمكن إلغاء أو تعديل الحجز مجاناً قبل 24 ساعة من موعد الفعالية.',
      receiptFooterNote: 'شكراً لاختياركم مركز مجرّة المجتمعي. يتمنى لكم فريق العمل فعالية ناجحة وملهمة!'
    });

    const formsConfig = await getJsonSetting('forms_config', {
      shareIdea: {
        active: true,
        notificationEmail: 'majarracommunity@gmail.com',
        title: 'شارك فكرتــك مع مركز مــجرة المجتمعي',
        subtitle: 'هل لديك مهارة، أو فكرة لورشة، تدريب، محاضرة، نادي، جلسة حوارية، فعالية أو مبادرة يمكن أن تضيف قيمة لمجتمع مجرة؟'
      },
      workshopGen: {
        active: true,
        title: 'ورشة العمل والتدريب التفاعلي',
        maxSeats: 30
      }
    });

    const opHoursConfig = await getJsonSetting('operating_hours', {
      openTime: '11:00',
      closeTime: '19:00',
      workingHoursTextAr: 'يومياً من الساعة 11:00 صباحاً حتى 07:00 مساءً',
      statusMode: 'auto'
    });

    const phoneRow = await dbGet(`SELECT value FROM settings WHERE key = 'admin_phone'`);
    const emailRow = await dbGet(`SELECT value FROM settings WHERE key = 'admin_email'`);
    const instaRow = await dbGet(`SELECT value FROM settings WHERE key = 'admin_instagram'`);
    const fbRow = await dbGet(`SELECT value FROM settings WHERE key = 'admin_facebook'`);

    res.json({
      success: true,
      settings: {
        halls: hallsConfig,
        packages: packagesConfig,
        pricingMatrix: await getJsonSetting('pricing_matrix', null),
        bookingFields: await getJsonSetting('booking_fields', null),
        recurringCoordination: await getJsonSetting('recurring_coordination', {
          title: 'للتنسيق المباشر للجلسات المتعددة مع إدارة ومشرفي المركز:',
          noticeText: 'إذا كانت فعاليتك تتضمن جلسات متعددة أو دورية (مثل برنامج تدريبي، نادي قراءة، أو ورشات عمل متتابعة)، يرجى التواصل المباشر مع فريق التنسيق لتأكيد المواعيد وساعات الحجز.',
          customPhone: '',
          customWhatsapp: '',
          useDefaultPhone: false,
          whatsappText: 'مرحباً، أود التنسيق لحجز جلسات متعددة/دورية في مركز مجرة.'
        }),
        site: {
          ...siteConfig,
          openTime: opHoursConfig.openTime || '11:00',
          closeTime: opHoursConfig.closeTime || '19:00',
          workingHours: opHoursConfig.workingHoursTextAr || siteConfig.workingHours || 'يومياً من الساعة 11:00 صباحاً حتى 07:00 مساءً',
          statusMode: opHoursConfig.statusMode || 'auto'
        },
        operatingHours: opHoursConfig,
        policies: policiesConfig,
        forms: formsConfig,
        adminPhone: phoneRow ? phoneRow.value : '+90 501 647 72 28',
        adminEmail: emailRow ? emailRow.value : 'majarracommunity@gmail.com',
        adminInstagram: instaRow ? instaRow.value : 'https://www.instagram.com/majarracommunity/',
        adminFacebook: fbRow ? fbRow.value : ''
      }
    });
  } catch (err) {
    next(err);
  }
};

// PUT /api/admin/settings/pricing-matrix - Update official pricing matrix
exports.updatePricingMatrix = async (req, res, next) => {
  try {
    const { matrix } = req.body;
    if (!matrix || typeof matrix !== 'object') {
      return res.status(400).json({ success: false, message: 'بيانات جدول الأسعار غير صالحة' });
    }
    const actorEmail = req.user ? req.user.email : 'admin';
    await settingsService.updateSettingGroup('pricing_matrix', matrix, actorEmail);
    await writeAuditLog({
      actorEmail,
      actorRole: req.user ? req.user.role : 'superadmin',
      action: 'SETTINGS_UPDATED',
      details: { section: 'تحديث جدول أسعار القاعات المعتمد' },
      ip: req.ip
    });
    res.json({ success: true, message: 'تم حفظ وتحديث جدول الأسعار بنجاح', version: settingsService.getVersion() });
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ success: false, message: err.message });
    }
    next(err);
  }
};

// GET /api/admin/settings/halls - Fetch halls and pricing configuration
exports.getHallsConfig = async (req, res, next) => {
  try {
    const hallsConfig = await getJsonSetting('halls_config', {
      ofoq: { name: 'قاعة أفــُـق', cap: 25, status: 'active' },
      diwan: { name: 'قاعة ديـــوان', cap: 30, status: 'active' },
      sadeem: { name: 'قاعة ســديم', cap: 18, status: 'active' }
    });
    const packagesConfig = await getJsonSetting('packages_config', {});
    const pricingMatrix = await getJsonSetting('pricing_matrix', null);
    const bookingFields = await getJsonSetting('booking_fields', null);
    res.json({
      success: true,
      halls: hallsConfig,
      packages: packagesConfig,
      pricingMatrix,
      bookingFields
    });
  } catch (err) {
    next(err);
  }
};

// PUT /api/admin/settings/halls - Update hall capacities, names, descriptions, images, gear
exports.updateHallsConfig = async (req, res, next) => {
  try {
    const { halls } = req.body;
    if (!halls || typeof halls !== 'object') {
      return res.status(400).json({ success: false, message: 'بيانات القاعات غير صالحة' });
    }
    const actorEmail = req.user ? req.user.email : 'admin';
    await settingsService.updateSettingGroup('halls_config', halls, actorEmail);
    await writeAuditLog({
      actorEmail,
      actorRole: req.user ? req.user.role : 'superadmin',
      action: 'SETTINGS_UPDATED',
      details: { section: 'إعدادات القاعات والسعات والأسعار' },
      ip: req.ip
    });
    res.json({ success: true, message: 'تم حفظ وتحديث كافة إعدادات وصور وسعات القاعات بنجاح', version: settingsService.getVersion() });
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ success: false, message: err.message });
    }
    next(err);
  }
};

// PUT /api/admin/settings/packages - Update Package prices, badges, and features
exports.updatePackagesConfig = async (req, res, next) => {
  try {
    const { packages } = req.body;
    if (!packages || typeof packages !== 'object') {
      return res.status(400).json({ success: false, message: 'بيانات الباقات غير صالحة' });
    }
    const actorEmail = req.user ? req.user.email : 'admin';
    await settingsService.updateSettingGroup('packages_config', packages, actorEmail);
    await writeAuditLog({
      actorEmail,
      actorRole: req.user ? req.user.role : 'superadmin',
      action: 'SETTINGS_UPDATED',
      details: { section: 'إعدادات الباقات والأسعار' },
      ip: req.ip
    });
    res.json({ success: true, message: 'تم حفظ وتحديث إعدادات وأسعار ومميزات الباقات بنجاح', version: settingsService.getVersion() });
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ success: false, message: err.message });
    }
    next(err);
  }
};

// PUT /api/admin/settings/site-info - Update site name, tagline, logo, announcement
exports.updateSiteConfig = async (req, res, next) => {
  try {
    const site = req.body?.site || req.body;
    if (!site || typeof site !== 'object') {
      return res.status(400).json({ success: false, message: 'بيانات هوية الموقع غير صالحة' });
    }
    const actorEmail = req.user ? req.user.email : 'admin';
    await settingsService.updateSettingGroup('site_config', site, actorEmail);
    if (site.operatingHours || site.workingHours || site.openTime || site.closeTime || site.statusMode) {
      const opUpdates = {};
      if (site.openTime) opUpdates.openTime = site.openTime;
      if (site.closeTime) opUpdates.closeTime = site.closeTime;
      if (site.workingHours || site.workingHoursTextAr) opUpdates.workingHoursTextAr = site.workingHours || site.workingHoursTextAr;
      if (site.statusMode) opUpdates.statusMode = site.statusMode;
      if (Object.keys(opUpdates).length > 0) {
        await settingsService.updateSettingGroup('operating_hours', opUpdates, actorEmail);
      }
    }

    await writeAuditLog({
      actorEmail,
      actorRole: req.user ? req.user.role : 'superadmin',
      action: 'SETTINGS_UPDATED',
      details: { section: 'هوية الموقع وساعات العمل والتشغيل' },
      ip: req.ip
    });
    res.json({ success: true, message: 'تم حفظ وتحديث هوية وساعات عمل المركز بنجاح', version: settingsService.getVersion() });
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ success: false, message: err.message });
    }
    next(err);
  }
};

// PUT /api/admin/settings/operating-hours - Update operating hours specifically
exports.updateOperatingHours = async (req, res, next) => {
  try {
    const { openTime, closeTime, statusMode, workingHours, workingHoursTextAr } = req.body || {};
    const actorEmail = req.user ? req.user.email : 'admin';
    const opUpdates = {};
    if (openTime) opUpdates.openTime = openTime;
    if (closeTime) opUpdates.closeTime = closeTime;
    if (statusMode) opUpdates.statusMode = statusMode;
    if (workingHours || workingHoursTextAr) opUpdates.workingHoursTextAr = workingHours || workingHoursTextAr;

    if (Object.keys(opUpdates).length > 0) {
      await settingsService.updateSettingGroup('operating_hours', opUpdates, actorEmail);
    }
    await writeAuditLog({
      actorEmail,
      actorRole: req.user ? req.user.role : 'superadmin',
      action: 'SETTINGS_UPDATED',
      details: { section: 'تحديث ساعات ومواعيد تشغيل المركز' },
      ip: req.ip
    });
    res.json({ success: true, message: 'تم حفظ وتحديث مواعيد وساعات عمل المركز بنجاح', version: settingsService.getVersion() });
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ success: false, message: err.message });
    }
    next(err);
  }
};

// PUT /api/admin/settings/policies - Update terms, policies, receipt notes
exports.updatePoliciesConfig = async (req, res, next) => {
  try {
    const policies = req.body?.policies || req.body;
    if (!policies || typeof policies !== 'object') {
      return res.status(400).json({ success: false, message: 'بيانات السياسات غير صالحة' });
    }
    const actorEmail = req.user ? req.user.email : 'admin';

    // Sync to settingsService booking_policy and finance_config
    const bpUpdates = {};
    if (policies.bookingTerms || policies.termsAndConditions) bpUpdates.termsAndConditions = policies.bookingTerms || policies.termsAndConditions;
    if (policies.cancellationPolicy) bpUpdates.cancellationPolicy = policies.cancellationPolicy;
    if (policies.maxAdvanceBookingDays !== undefined) bpUpdates.maxAdvanceBookingDays = Number(policies.maxAdvanceBookingDays);
    if (policies.minNoticeHours !== undefined) bpUpdates.minNoticeHours = Number(policies.minNoticeHours);
    if (policies.bufferMinutes !== undefined) bpUpdates.bufferMinutes = Number(policies.bufferMinutes);
    if (policies.blackoutDates !== undefined) {
      bpUpdates.blackoutDates = Array.isArray(policies.blackoutDates) ? policies.blackoutDates : String(policies.blackoutDates).split(',').map(s => s.trim()).filter(Boolean);
    }
    if (policies.bookingIdPrefix) bpUpdates.bookingIdPrefix = policies.bookingIdPrefix;
    if (Object.keys(bpUpdates).length > 0) {
      await settingsService.updateSettingGroup('booking_policy', bpUpdates, actorEmail);
    }

    const finUpdates = {};
    if (policies.receiptFooterNote !== undefined) finUpdates.receiptFooterNote = policies.receiptFooterNote;
    if (policies.kdvRate !== undefined) finUpdates.kdvRate = Number(policies.kdvRate);
    if (policies.taxEnabled !== undefined) finUpdates.taxEnabled = Boolean(policies.taxEnabled);
    if (policies.taxMode !== undefined) finUpdates.taxMode = policies.taxMode;
    if (policies.currency !== undefined) finUpdates.currency = policies.currency;
    if (policies.currencySymbol !== undefined) finUpdates.currencySymbol = policies.currencySymbol;
    if (policies.volunteerDiscountPercent !== undefined) finUpdates.volunteerDiscountPercent = Number(policies.volunteerDiscountPercent);
    if (policies.receiptSignatoryTitle !== undefined) finUpdates.receiptSignatoryTitle = policies.receiptSignatoryTitle;
    if (policies.receiptClientSignatoryTitle !== undefined) finUpdates.receiptClientSignatoryTitle = policies.receiptClientSignatoryTitle;
    if (Object.keys(finUpdates).length > 0) {
      await settingsService.updateSettingGroup('finance_config', finUpdates, actorEmail);
    }

    await writeAuditLog({
      actorEmail,
      actorRole: req.user ? req.user.role : 'superadmin',
      action: 'SETTINGS_UPDATED',
      details: { section: 'الشروط وسياسة الإلغاء وسندات الحجز' },
      ip: req.ip
    });
    res.json({ success: true, message: 'تم حفظ وتحديث شروط الاستخدام وسياسة الإلغاء وسندات الحجز بنجاح', version: settingsService.getVersion() });
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ success: false, message: err.message });
    }
    next(err);
  }
};

// PUT /api/admin/settings/forms - Update dynamic forms & event survey configs
exports.updateFormsConfig = async (req, res, next) => {
  try {
    const forms = req.body?.forms || req.body;
    if (!forms || typeof forms !== 'object') {
      return res.status(400).json({ success: false, message: 'بيانات الاستمارات غير صالحة' });
    }
    await dbRun(`INSERT OR REPLACE INTO settings (key, value) VALUES ('forms_config', ?)`, [JSON.stringify(forms)]);
    await writeAuditLog({
      actorEmail: req.user ? req.user.email : 'admin',
      actorRole: req.user ? req.user.role : 'superadmin',
      action: 'SETTINGS_UPDATED',
      details: { section: 'إعدادات الاستمارات والفعاليات' },
      ip: req.ip
    });
    res.json({ success: true, message: 'تم حفظ وتحديث إعدادات الاستمارات والفعاليات العامة بنجاح' });
  } catch (err) {
    next(err);
  }
};

// GET /api/admin/settings/booking-fields - Get booking form fields configuration
exports.getBookingFields = async (req, res, next) => {
  try {
    const row = await dbGet(`SELECT value FROM settings WHERE key = 'booking_fields'`);
    let fields = null;
    if (row && row.value) {
      try { fields = JSON.parse(row.value); } catch (e) {}
    }
    res.json({ success: true, fields: fields || [] });
  } catch (err) {
    next(err);
  }
};

// PUT /api/admin/settings/booking-fields - Update booking form fields configuration
exports.updateBookingFields = async (req, res, next) => {
  try {
    const rawFields = req.body.fields || req.body.bookingFields;
    if (!rawFields || !Array.isArray(rawFields)) {
      return res.status(400).json({ success: false, message: 'بيانات حقول الحجز غير صالحة' });
    }
    const standardKeys = [
      'organizerName', 'whatsappNumber', 'email', 'executorName',
      'eventType', 'attendeesCount', 'eventTitle', 'eventDescription'
    ];
    const dummyKeys = [
      'q_media_coverage', 'q_media_package', 'q_extra_chairs', 'q_hall_compliance'
    ];
    const fields = rawFields.filter(f => !standardKeys.includes(f.id) && !dummyKeys.includes(f.id) && !f.isSystem);
    await dbRun(`INSERT OR REPLACE INTO settings (key, value) VALUES ('booking_fields', ?)`, [JSON.stringify(fields)]);
    await writeAuditLog({
      actorEmail: req.user ? req.user.email : 'admin',
      actorRole: req.user ? req.user.role : 'superadmin',
      action: 'SETTINGS_UPDATED',
      details: { section: 'إدارة وتخصيص أسئلة وحقول نموذج الحجز' },
      ip: req.ip
    });
    res.json({ success: true, message: 'تم حفظ وتحديث أسئلة وحقول نموذج الحجز بنجاح' });
  } catch (err) {
    next(err);
  }
};

// GET /api/admin/settings/recurring-coordination - Get recurring session coordination config
exports.getRecurringCoordination = async (req, res, next) => {
  try {
    const config = await getJsonSetting('recurring_coordination', {
      title: 'للتنسيق المباشر للجلسات المتعددة مع إدارة ومشرفي المركز:',
      noticeText: 'إذا كانت فعاليتك تتضمن جلسات متعددة أو دورية (مثل برنامج تدريبي، نادي قراءة، أو ورشات عمل متتابعة)، يرجى التواصل المباشر مع فريق التنسيق لتأكيد المواعيد وساعات الحجز.',
      customPhone: '',
      customWhatsapp: '',
      useDefaultPhone: false,
      whatsappText: 'مرحباً، أود التنسيق لحجز جلسات متعددة/دورية في مركز مجرة.'
    });
    res.json({ success: true, recurringCoordination: config });
  } catch (err) {
    next(err);
  }
};

// PUT /api/admin/settings/recurring-coordination - Update recurring session coordination config
exports.updateRecurringCoordination = async (req, res, next) => {
  try {
    const config = req.body.recurringCoordination || req.body;
    if (!config || typeof config !== 'object') {
      return res.status(400).json({ success: false, message: 'بيانات التنسيق الدوري غير صالحة' });
    }
    await dbRun(`INSERT OR REPLACE INTO settings (key, value) VALUES ('recurring_coordination', ?)`, [JSON.stringify(config)]);
    await writeAuditLog({
      actorEmail: req.user ? req.user.email : 'admin',
      actorRole: req.user ? req.user.role : 'superadmin',
      action: 'SETTINGS_UPDATED',
      details: { section: 'تنسيق الجلسات المتعددة والدورية' },
      ip: req.ip
    });
    res.json({ success: true, message: 'تم حفظ وتحديث إعدادات تنسيق الجلسات المتعددة بنجاح' });
  } catch (err) {
    next(err);
  }
};

// PUT /api/admin/settings/pins - Deprecated legacy endpoint
exports.updatePins = async (req, res, next) => {
  return res.status(400).json({
    success: false,
    message: 'تم إلغاء كلمات المرور العامة الموحدة. يرجى إدارة الحسابات وكلمات المرور من قسم إدارة المستخدمين.'
  });
};

// PUT /api/admin/settings/phone - Update Official WhatsApp Phone
exports.updatePhone = async (req, res, next) => {
  try {
    const { adminPhone } = req.body;
    if (!adminPhone) {
      return res.status(400).json({ success: false, message: 'رقم الهاتف مطلوب' });
    }
    await dbRun(`INSERT OR REPLACE INTO settings (key, value) VALUES ('admin_phone', ?)`, [adminPhone]);
    await settingsService.updateSettingGroup('contact_config', { adminPhone, whatsappNumber: adminPhone });
    await writeAuditLog({
      actorEmail: req.user ? req.user.email : 'admin',
      actorRole: req.user ? req.user.role : 'superadmin',
      action: 'SETTINGS_UPDATED',
      details: { section: 'تحديث رقم الواتساب المعتمد', adminPhone },
      ip: req.ip
    });
    res.json({ success: true, message: 'تم حفظ وتحديث رقم الواتساب المعتمد بنجاح', version: settingsService.getVersion() });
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
    await settingsService.updateSettingGroup('contact_config', { adminEmail });
    await writeAuditLog({
      actorEmail: req.user ? req.user.email : 'admin',
      actorRole: req.user ? req.user.role : 'superadmin',
      action: 'SETTINGS_UPDATED',
      details: { section: 'تحديث البريد الإلكتروني للتواصل', adminEmail },
      ip: req.ip
    });
    res.json({ success: true, message: 'تم حفظ وتحديث البريد الإلكتروني المعتمد بنجاح', version: settingsService.getVersion() });
  } catch (err) {
    next(err);
  }
};

// PUT /api/admin/settings/instagram - Update Official Instagram Link
exports.updateInstagram = async (req, res, next) => {
  try {
    const { adminInstagram, adminFacebook } = req.body;
    const contactUpdates = {};
    if (adminInstagram) {
      await dbRun(`INSERT OR REPLACE INTO settings (key, value) VALUES ('admin_instagram', ?)`, [adminInstagram]);
      contactUpdates.instagramUrl = adminInstagram;
    }
    if (adminFacebook !== undefined) {
      await dbRun(`INSERT OR REPLACE INTO settings (key, value) VALUES ('admin_facebook', ?)`, [adminFacebook]);
      contactUpdates.facebookUrl = adminFacebook;
    }
    if (Object.keys(contactUpdates).length > 0) {
      await settingsService.updateSettingGroup('contact_config', contactUpdates);
    }
    await writeAuditLog({
      actorEmail: req.user ? req.user.email : 'admin',
      actorRole: req.user ? req.user.role : 'superadmin',
      action: 'SETTINGS_UPDATED',
      details: { section: 'تحديث روابط التواصل الاجتماعي' },
      ip: req.ip
    });
    res.json({ success: true, message: 'تم حفظ وتحديث حسابات ومواقع التواصل الاجتماعي بنجاح' });
  } catch (err) {
    next(err);
  }
};

// GET /api/admin/settings/bio - Fetch all bio data for admin
exports.getBioAdminData = async (req, res, next) => {
  try {
    let profile = await dbGet(`SELECT * FROM bio_profile LIMIT 1`);
    if (!profile) {
      profile = {
        title: 'مركز مجرّة المجتمعي',
        subtitle: 'Majarra Community Center',
        bioDesc: 'مساحتك الملهِمة في إسطنبول لإقامة ورش العمل، المبادرات الشبابية، الاجتماعات، والفعاليات الثقافية والتعليمية 🚀',
        locationTitle: 'موقع مركز مجرة المجتمعي',
        locationDesc: '__ osmanlı iş مركز __ غازي مختار باشا أمام محطة الترام',
        videoTitle: 'From Idea to Reality | رحلة تحضير مركز مجرّة',
        videoUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
        showVideo: 1
      };
    }
    const links = await dbAll(`SELECT * FROM bio_links ORDER BY is_pinned DESC, sortOrder ASC, id ASC`);
    const events = await dbAll(`SELECT * FROM bio_events ORDER BY sortOrder ASC, id ASC`);

    res.json({
      success: true,
      profile,
      links,
      events
    });
  } catch (err) {
    next(err);
  }
};

// PUT /api/admin/settings/bio/profile - Update Bio Profile
exports.updateBioProfile = async (req, res, next) => {
  try {
    const { title, subtitle, bioDesc, locationTitle, locationDesc, videoTitle, videoUrl, instagramUrl, whatsappUrl, emailUrl, showVideo, avatarUrl } = req.body;
    const existing = await dbGet(`SELECT id FROM bio_profile LIMIT 1`);
    const videoVisible = showVideo !== undefined ? (showVideo ? 1 : 0) : 1;
    const avatar = avatarUrl || 'assets/majarra_official_icon.png';
    if (existing) {
      await dbRun(
        `UPDATE bio_profile SET title=?, subtitle=?, bioDesc=?, locationTitle=?, locationDesc=?, videoTitle=?, videoUrl=?, instagramUrl=?, whatsappUrl=?, emailUrl=?, showVideo=?, avatarUrl=? WHERE id=?`,
        [title, subtitle, bioDesc, locationTitle, locationDesc, videoTitle, videoUrl, instagramUrl, whatsappUrl, emailUrl, videoVisible, avatar, existing.id]
      );
    } else {
      await dbRun(
        `INSERT INTO bio_profile (title, subtitle, bioDesc, locationTitle, locationDesc, videoTitle, videoUrl, instagramUrl, whatsappUrl, emailUrl, showVideo, avatarUrl) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [title, subtitle, bioDesc, locationTitle, locationDesc, videoTitle, videoUrl, instagramUrl, whatsappUrl, emailUrl, videoVisible, avatar]
      );
    }
    res.json({ success: true, message: 'تم تحديث معلومات ملف Bio بنجاح' });
  } catch (err) {
    next(err);
  }
};

// POST /api/admin/settings/bio/links - Add Link
exports.addBioLink = async (req, res, next) => {
  try {
    const { title, subtitle, url, icon, linkType, badge, is_pinned, expiry_date, is_permanent, sortOrder, isActive } = req.body;
    if (!title || !url) {
      return res.status(400).json({ success: false, message: 'العنوان والرابط مطلوبان' });
    }
    const result = await dbRun(
      `INSERT INTO bio_links (title, subtitle, url, icon, linkType, badge, is_pinned, expiry_date, is_permanent, sortOrder, isActive) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        title.trim(),
        subtitle ? subtitle.trim() : '',
        url.trim(),
        icon || 'fa-link',
        linkType || 'link',
        badge ? badge.trim() : '',
        is_pinned ? 1 : 0,
        expiry_date ? String(expiry_date).trim() : null,
        is_permanent ? 1 : 0,
        parseInt(sortOrder) || 0,
        isActive !== undefined ? (isActive ? 1 : 0) : 1
      ]
    );
    res.json({ success: true, message: 'تمت إضافة الرابط بنجاح', id: result.id });
  } catch (err) {
    next(err);
  }
};

// PUT /api/admin/settings/bio/links/:id - Update Link
exports.updateBioLink = async (req, res, next) => {
  try {
    const { id } = req.params;
    const fields = req.body;
    
    // Dynamic query building to only update fields passed in req.body
    const setClauses = [];
    const values = [];

    if (fields.title !== undefined) {
      setClauses.push('title = ?');
      values.push(fields.title.trim());
    }
    if (fields.subtitle !== undefined) {
      setClauses.push('subtitle = ?');
      values.push(fields.subtitle ? fields.subtitle.trim() : '');
    }
    if (fields.url !== undefined) {
      setClauses.push('url = ?');
      values.push(fields.url.trim());
    }
    if (fields.icon !== undefined) {
      setClauses.push('icon = ?');
      values.push(fields.icon);
    }
    if (fields.linkType !== undefined) {
      setClauses.push('linkType = ?');
      values.push(fields.linkType);
    }
    if (fields.badge !== undefined) {
      setClauses.push('badge = ?');
      values.push(fields.badge ? fields.badge.trim() : '');
    }
    if (fields.is_pinned !== undefined) {
      setClauses.push('is_pinned = ?');
      values.push(fields.is_pinned ? 1 : 0);
    }
    if (fields.expiry_date !== undefined) {
      setClauses.push('expiry_date = ?');
      values.push(fields.expiry_date ? String(fields.expiry_date).trim() : null);
    }
    if (fields.is_permanent !== undefined) {
      setClauses.push('is_permanent = ?');
      values.push(fields.is_permanent ? 1 : 0);
    }
    if (fields.sortOrder !== undefined) {
      setClauses.push('sortOrder = ?');
      values.push(parseInt(fields.sortOrder) || 0);
    }
    if (fields.isActive !== undefined) {
      setClauses.push('isActive = ?');
      values.push(fields.isActive ? 1 : 0);
    }

    if (setClauses.length === 0) {
      return res.json({ success: true, message: 'لا توجد تغييرات للحفظ' });
    }

    values.push(id);
    await dbRun(`UPDATE bio_links SET ${setClauses.join(', ')} WHERE id = ?`, values);
    res.json({ success: true, message: 'تم تحديث الرابط بنجاح' });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/admin/settings/bio/links/:id - Delete Link & Linked Form/Event
exports.deleteBioLink = async (req, res, next) => {
  try {
    const { id } = req.params;
    const numId = parseInt(id, 10);
    const targetId = isNaN(numId) ? id : numId;

    const link = await dbGet(`SELECT * FROM bio_links WHERE id=? OR id=?`, [id, targetId]);
    await dbRun(`DELETE FROM bio_links WHERE id=? OR id=?`, [id, targetId]);

    if (link && link.url && link.url.includes('/e/')) {
      const parts = link.url.split('/e/');
      const slug = parts[parts.length - 1].trim();
      if (slug) {
        const slugNum = parseInt(slug, 10);
        const targetSlug = isNaN(slugNum) ? slug : slugNum;
        await dbRun(`DELETE FROM event_registrations WHERE event_id = ? OR event_id = ?`, [slug, targetSlug]);
        await dbRun(`DELETE FROM events WHERE id = ? OR id = ? OR slug = ?`, [slug, targetSlug, slug]);
        await dbRun(`DELETE FROM responses WHERE form_id = ? OR form_id = ?`, [slug, targetSlug]);
        await dbRun(`DELETE FROM forms WHERE id = ? OR id = ? OR slug = ?`, [slug, targetSlug, slug]);
      }
    }

    res.json({ success: true, message: 'تم حذف الرابط والاستمارة المرتبطة به بنجاح 🗑️' });
  } catch (err) {
    next(err);
  }
};

// POST /api/admin/settings/bio/events - Add Weekly Event
exports.addBioEvent = async (req, res, next) => {
  try {
    const { title, eventType, eventDate, eventTime, hallName, registrationUrl, sortOrder, isActive, registration_deadline } = req.body;
    const finalTitle = title ? String(title).trim() : 'فعالية جديدة';
    const finalType = eventType ? String(eventType).trim() : '🎓 ورشة عمل تخصصية';
    const finalDate = eventDate ? String(eventDate).trim() : 'الآن';
    const finalTime = eventTime ? String(eventTime).trim() : 'طوال اليوم';
    const finalHall = hallName ? String(hallName).trim() : 'قاعة أفــُـق';
    const finalRegUrl = registrationUrl ? String(registrationUrl).trim() : '#';
    const finalSort = parseInt(sortOrder) || 1;
    const finalActive = isActive !== undefined ? (isActive ? 1 : 0) : 1;
    const finalDeadline = registration_deadline ? String(registration_deadline).trim() : null;

    const result = await dbRun(
      `INSERT INTO bio_events (title, eventType, eventDate, eventTime, hallName, registrationUrl, sortOrder, isActive, registration_deadline) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [finalTitle, finalType, finalDate, finalTime, finalHall, finalRegUrl, finalSort, finalActive, finalDeadline]
    );
    res.json({ success: true, message: 'تمت إضافة الفعالية بنجاح', id: result.id });
  } catch (err) {
    next(err);
  }
};

// PUT /api/admin/settings/bio/events/:id - Update Weekly Event
exports.updateBioEvent = async (req, res, next) => {
  try {
    const { id } = req.params;
    const numId = parseInt(id, 10);
    const targetId = isNaN(numId) ? id : numId;

    const { title, eventType, eventDate, eventTime, hallName, registrationUrl, sortOrder, isActive, registration_deadline } = req.body;
    const finalTitle = title ? String(title).trim() : 'فعالية جديدة';
    const finalType = eventType ? String(eventType).trim() : '🎓 ورشة عمل تخصصية';
    const finalDate = eventDate ? String(eventDate).trim() : 'الآن';
    const finalTime = eventTime ? String(eventTime).trim() : 'حسب التنسيق';
    const finalHall = hallName ? String(hallName).trim() : 'قاعة أفــُـق';
    const finalRegUrl = registrationUrl ? String(registrationUrl).trim() : '#';
    const finalSort = parseInt(sortOrder) || 1;
    const finalActive = isActive !== undefined ? (isActive ? 1 : 0) : 1;
    const finalDeadline = registration_deadline !== undefined ? (registration_deadline ? String(registration_deadline).trim() : null) : null;

    await dbRun(
      `UPDATE bio_events SET title=?, eventType=?, eventDate=?, eventTime=?, hallName=?, registrationUrl=?, sortOrder=?, isActive=?, registration_deadline=? WHERE id=? OR id=?`,
      [finalTitle, finalType, finalDate, finalTime, finalHall, finalRegUrl, finalSort, finalActive, finalDeadline, id, targetId]
    );
    res.json({ success: true, message: 'تم تحديث بيانات الفعالية بنجاح' });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/admin/settings/bio/events/:id - Delete Weekly Event
exports.deleteBioEvent = async (req, res, next) => {
  try {
    const { id } = req.params;
    const numId = parseInt(id, 10);
    const targetId = isNaN(numId) ? id : numId;
    await dbRun(`DELETE FROM bio_events WHERE id=? OR id=?`, [id, targetId]);
    res.json({ success: true, message: 'تم حذف الفعالية بنجاح' });
  } catch (err) {
    next(err);
  }
};

// --- VERIFIED PERSISTENT BACKUP & RESTORE ENGINE ---

const bundleProjectZip = async (trigger = 'manual', actorEmail = 'system') => {
  const res = await backupService.createVerifiedBackup(trigger, actorEmail);
  return res.latestZipPath;
};

exports.bundleProjectZip = bundleProjectZip;

// GET /api/admin/settings/backup/info
exports.getBackupInfo = async (req, res, next) => {
  try {
    const zipPath = backupService.LATEST_ZIP_PATH;
    if (!fs.existsSync(zipPath)) {
      await backupService.createVerifiedBackup('auto_startup', req.user?.email || 'system');
    }
    const stats = fs.statSync(zipPath);
    const fileSizeMb = (stats.size / (1024 * 1024)).toFixed(2);
    const backupsList = backupService.listBackups();

    res.json({
      success: true,
      filename: 'majarra-site-latest.zip',
      fileSize: `${fileSizeMb} MB`,
      fileSizeBytes: stats.size,
      lastModified: stats.mtime,
      downloadUrl: '/api/admin/settings/backup/download',
      backups: backupsList
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/admin/settings/backup/generate
exports.generateBackupZip = async (req, res, next) => {
  try {
    const actorEmail = req.user?.email || 'admin';
    const backupRes = await backupService.createVerifiedBackup('manual', actorEmail);
    const stats = fs.statSync(backupRes.latestZipPath);
    const fileSizeMb = (stats.size / (1024 * 1024)).toFixed(2);

    res.json({
      success: true,
      message: 'تم إنشاء وفحص النسخة الاحتياطية المؤمّنة بنجاح!',
      filename: backupRes.fileName,
      fileSize: `${fileSizeMb} MB`,
      lastModified: stats.mtime,
      integrity: backupRes.dbVerification?.integrity || 'ok',
      rowCounts: backupRes.dbVerification?.counts || {},
      externalStorage: backupRes.externalStorage,
      downloadUrl: '/api/admin/settings/backup/download'
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/admin/settings/backup/download
exports.downloadBackupZip = async (req, res, next) => {
  try {
    const requestedFile = req.query.file ? path.basename(String(req.query.file)) : 'majarra-site-latest.zip';
    const targetPath = path.join(BACKUPS_DIR, requestedFile);
    if (!fs.existsSync(targetPath)) {
      await backupService.createVerifiedBackup('manual', req.user?.email || 'admin');
    }
    const finalPath = fs.existsSync(targetPath) ? targetPath : backupService.LATEST_ZIP_PATH;
    res.download(finalPath, path.basename(finalPath), (err) => {
      if (err && !res.headersSent) {
        res.status(500).send('خطأ أثناء تحميل ملف النسخة الاحتياطية');
      }
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/admin/settings/backup/restore
exports.restoreBackup = async (req, res, next) => {
  try {
    const { fileName } = req.body || {};
    const safeName = fileName ? path.basename(String(fileName)) : 'majarra-site-latest.zip';
    const sourcePath = path.join(BACKUPS_DIR, safeName);
    if (!fs.existsSync(sourcePath)) {
      return res.status(404).json({ success: false, message: 'ملف النسخة الاحتياطية المطلوب غير موجود' });
    }
    const summary = await backupService.restoreFromBackup(sourcePath, {
      actorEmail: req.user?.email || 'admin'
    });
    res.json({
      success: true,
      message: 'تمت استعادة قاعدة البيانات والمرفقات وفحص سلامتها بنجاح (مع حفظ نسخة أمان تلقائية قبل الاستعادة)',
      restore: summary
    });
  } catch (err) {
    next(err);
  }
};



