/* ==========================================================================
   MAJARRA COMMUNITY CENTER - CENTRAL SETTINGS SERVICE (SINGLE SOURCE OF TRUTH)
   - Enterprise Settings Store with full schema defaults
   - Zero hardcoding: all consumers read from this unified store
   - In-memory cache with atomic cache invalidation & version tracking
   - Real-time Sync Engine: Event-driven notification on updates
   - Atomic Sequential Booking ID Generator (zero collision)
   - Full backward compatibility for legacy keys & bio_profile synchronization
   ========================================================================== */

const { EventEmitter } = require('events');
const { dbGet, dbAll, dbRun, dbTransaction } = require('../config/database');
const { validateSettingsGroup } = require('./settingsValidation');

const settingsEmitter = new EventEmitter();
settingsEmitter.setMaxListeners(200);

let cachedSettings = null;
let settingsVersion = 1;

// ── 1. SCHEMA DEFINITION WITH OFFICIAL PRODUCTION DEFAULTS ──
const SETTINGS_DEFAULTS = {
  // General Site Identity
  site_config: {
    siteName: 'مركز مجرّة المجتمعي',
    siteSubtitle: 'Majarra Community Center',
    tagline: 'بوابة حجز القاعات والفعاليات والمساحات الإبداعية',
    logoUrl: 'assets/majarra_official_icon.png',
    receiptLogoUrl: 'assets/majarra_receipt_logo.png',
    addressText: 'غازي عنتاب - تركيا، غازي مختار باشا، مقابل محطة الترام، مبنى عثمانلي إش مركزي',
    addressUrl: 'https://www.google.com/maps/place/Majarra+Community+-+%D9%85%D8%B1%D9%83%D8%B2+%D9%85%D8%AC%D8%B1%D9%91%D8%A9%E2%80%AD/@37.0678503,37.3742895,17z/data=!3m1!4b1!4m6!3m5!1s0x1531e142eed4ad23:0x15a7470cf46658c6!8m2!3d37.0678503!4d37.3742895!16s%2Fg%2F11nbvg75kp',
    announcementBanner: 'أهلاً بكم في مركز مجرة المجتمعي — بوابة حجز القاعات والفعاليات الإبداعية',
    announcementEnabled: true
  },

  // Contact & Social Channels
  contact_config: {
    adminPhone: '+90 501 647 72 28',
    whatsappNumber: '+90 501 647 72 28',
    adminEmail: 'majarracommunity@gmail.com',
    instagramUrl: 'https://www.instagram.com/majarracommunity/',
    facebookUrl: '',
    telegramUrl: '',
    customWhatsappMessage: 'مرحباً، أود التنسيق والاستفسار عن خدمات وحجوزات مركز مجرّة.'
  },

  // Operating Hours & Real-time Status
  operating_hours: {
    openTime: '11:00',
    closeTime: '19:00',
    workingDays: [0, 1, 2, 3, 4, 5, 6], // 0=Sunday, 1=Monday... 6=Saturday
    workingHoursTextAr: 'يومياً من الساعة 11:00 صباحاً حتى 07:00 مساءً',
    workingHoursTextTr: 'Her gün 11:00 - 19:00',
    workingHoursTextEn: 'Daily 11:00 AM - 07:00 PM',
    statusMode: 'auto' // 'auto' | 'open' | 'closed'
  },

  // Booking Policy & Calendar Rules
  booking_policy: {
    maxAdvanceBookingDays: 10, // 0 for unlimited advance booking
    minNoticeHours: 24,
    bookingIdPrefix: 'MJR',
    termsAndConditions: '1. يرجى التزام المواعيد المحددة لبدء وانتهاء الحجز بدقة.\n2. الحفاظ على سلامة القاعة والتجهيزات الصوتية والضوئية.\n3. يرجى إبلاغ إدارة المركز بأي تعديل في مواعيد الحجز قبل 24 ساعة على الأقل.',
    cancellationPolicy: 'يمكن إلغاء أو تعديل الحجز مجاناً قبل 24 ساعة من موعد الفعالية.'
  },

  // Finance, KDV & Receipt Tariff
  finance_config: {
    kdvRate: 20,
    taxEnabled: true,
    taxMode: 'exclusive', // 'exclusive' (+ KDV) or 'inclusive' (tax included in display)
    currency: 'TL',
    currencySymbol: '₺',
    receiptFooterNote: 'شكراً لاختياركم مركز مجرّة المجتمعي. يتمنى لكم فريق العمل فعالية ناجحة وملهمة!',
    receiptSignatoryTitle: 'توقيع وختم مركز مجرة',
    receiptClientSignatoryTitle: 'توقيع المسؤول المفوض',
    fallbackInstitutionBase: 2500,
    fallbackInstitutionTax: 500,
    fallbackInstitutionTotal: 3000
  },

  // Halls Configuration
  halls_config: {
    ofoq: {
      name: 'قاعة أفــُـق',
      cap: 25,
      hourlyRate: 2500,
      desc: 'مساحة مريحة ومجهزة بالكامل مناسبة للورش التدريبية والجلسات التفاعلية والأنشطة الشبابية.',
      image: 'assets/workshop.jpg',
      status: 'active',
      gear: ['بروجكتر وشاشة عرض', 'نظام صوتي متكامل', 'وايفاي عالي السرعة', 'طاولات وكراسي قابلة للتشكيل', 'تكييف وتدفئة مركزية']
    },
    diwan: {
      name: 'قاعة ديـــوان',
      cap: 30,
      hourlyRate: 3000,
      desc: 'قاعة واسعة وأنيقة مخصصة للندوات، المحاضرات، والأنشطة الثقافية والمجتمعية الكبرى.',
      image: 'assets/grand.jpg',
      status: 'active',
      gear: ['منصة إلقاء وميكروفونات لاسلكية', 'شاشة بروجكتر عملاقة', 'نظام صوتي احترافي', 'مقاعد مريحة للمحاضرات', 'وايفاي سريع']
    },
    sadeem: {
      name: 'قاعة ســديم',
      cap: 18,
      hourlyRate: 2000,
      desc: 'قاعة اجتماعات مغلقة وهادئة مخصصة لاجتماعات فرق العمل والجلسات الاستشارية وتصوير المحتوى.',
      image: 'assets/meeting.jpg',
      status: 'active',
      gear: ['شاشة عرض تفاعلية', 'طاولة اجتماعات فاخرة', 'إضاءة واستوديو تصوير محتوى', 'عزل صوتي ممتاز', 'وايفاي سريع']
    },
    center: {
      name: 'حجز المركز كلياً',
      cap: 75,
      hourlyRate: 6500,
      desc: 'حجز شامل لكافة قاعات ومرافق مركز مجرّة للمؤتمرات والفعاليات الكبرى.',
      image: 'assets/full_center.jpg',
      status: 'active',
      gear: ['كافة قاعات المركز', 'كافة التجهيزات الصوتية والضوئية', 'فريق دعم فني ولوجستي مخصص']
    }
  },

  // Pricing Matrix (Default Structure)
  pricing_matrix: {
    sadeem: {
      name: 'قاعة ســـديم (سعة 18 شخصاً)',
      institution: { weekday: { single: 2000, double: 3500 }, weekend: { single: 2500, double: 4500 } },
      volunteer: { weekday: { single: 0, double: 0 }, weekend: { single: 0, double: 0 } }
    },
    ofoq: {
      name: 'قاعة أفــُـق (سعة 25 شخصاً)',
      institution: { weekday: { single: 2500, double: 4500 }, weekend: { single: 3000, double: 5500 } },
      volunteer: { weekday: { single: 0, double: 0 }, weekend: { single: 0, double: 0 } }
    },
    diwan: {
      name: 'قاعة ديـــوان (سعة 30 شخصاً)',
      institution: { weekday: { single: 3000, double: 5500 }, weekend: { single: 3500, double: 6500 } },
      volunteer: { weekday: { single: 0, double: 0 }, weekend: { single: 0, double: 0 } }
    },
    center: {
      name: 'حجز المركز كلياً (سعة 75 شخصاً)',
      institution: { weekday: { single: 6500, double: 12000 }, weekend: { single: 7500, double: 14000 } },
      volunteer: { weekday: { single: 0, double: 0 }, weekend: { single: 0, double: 0 } }
    }
  },

  // PC Workstations Configuration
  pc_workstations_config: {
    stations: [
      { id: 'PC-01', name: 'محطة العمل 01', isMaintenance: false },
      { id: 'PC-02', name: 'محطة العمل 02', isMaintenance: false, maintenanceReason: '' },
      { id: 'PC-03', name: 'محطة العمل 03', isMaintenance: false, maintenanceReason: '' }
    ],
    workingHours: { start: '11:00', end: '19:00' },
    allowedDays: [0, 1, 2, 3, 4, 5, 6],
    maxDurationHours: 3,
    hourlyRate: 0,
    termsNote: 'محطات العمل وأجهزة الكمبيوتر مخصصة لرواد المركز لأغراض الدراسة والبحث والعمل الإبداعي.'
  },

  // Packages Configuration
  packages_config: {
    kafo: {
      title: 'باقة كَفـُو',
      subtitle: 'المخصصة للأنشطة غير الربحية وتستهدف المساهمات الاجتماعية والشبابية.',
      priceText: 'مجانية 100%'
    },
    namat: {
      title: 'باقة نَمـَط',
      subtitle: 'المخصصة للمؤسسات والشركات والفعاليات التجارية والتدريبية.',
      priceText: 'حسب تسعيرة القاعة المعتمدة'
    }
  },

  // External Push & Notifications
  notifications_config: {
    ntfyTopic: '',
    telegramBotToken: '',
    telegramChatId: '',
    emailAlertsEnabled: true,
    notificationEmail: 'majarracommunity@gmail.com'
  },

  // Forms Configuration
  forms_config: {
    shareIdea: {
      active: true,
      notificationEmail: 'majarracommunity@gmail.com',
      title: 'شارك فكرتــك مع مركز مــجرة المجتمعي',
      subtitle: 'هل لديك مهارة، أو فكرة لورشة، تدريب، محاضرة، نادي، جلسة حوارية، فعالية أو مبادرة يمكن أن تضيف قيمة لمجتمع مجرة؟'
    }
  },

  // Recurring Bookings Coordination
  recurring_coordination: {
    title: 'للتنسيق المباشر للجلسات المتعددة مع إدارة ومشرفي المركز:',
    noticeText: 'إذا كانت فعاليتك تتضمن جلسات متعددة أو دورية (مثل برنامج تدريبي، نادي قراءة، أو ورشات عمل متتابعة)، يرجى التواصل المباشر مع فريق التنسيق لتأكيد المواعيد وساعات الحجز.',
    customPhone: '',
    customWhatsapp: '',
    useDefaultPhone: true,
    whatsappText: 'مرحباً، أود التنسيق لحجز جلسات متعددة أو دورية في مركز مجرة.'
  },

  // Custom Dynamic Booking Fields
  booking_fields: []
};

// ── 2. DATABASE INITIALIZATION & SEQUENCES SETUP ──
async function initSettingsStore() {
  try {
    // 1. Create settings table if not exists with versioning columns
    await dbRun(`
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT,
        updated_by TEXT,
        version INTEGER DEFAULT 1
      )
    `);

    // Column migrations if table existed previously without versioning
    try { await dbRun(`ALTER TABLE settings ADD COLUMN updated_at TEXT`); } catch(e){}
    try { await dbRun(`ALTER TABLE settings ADD COLUMN updated_by TEXT`); } catch(e){}
    try { await dbRun(`ALTER TABLE settings ADD COLUMN version INTEGER DEFAULT 1`); } catch(e){}

    // 2. Create settings history table (auditing & rollback support)
    await dbRun(`
      CREATE TABLE IF NOT EXISTS settings_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        setting_key TEXT NOT NULL,
        old_value TEXT,
        new_value TEXT NOT NULL,
        changed_by TEXT,
        version INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        changed_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);
    try { await dbRun(`ALTER TABLE settings_history ADD COLUMN created_at DATETIME DEFAULT CURRENT_TIMESTAMP`); } catch(e){}
    try { await dbRun(`ALTER TABLE settings_history ADD COLUMN changed_at DATETIME DEFAULT CURRENT_TIMESTAMP`); } catch(e){}
    await dbRun(`CREATE INDEX IF NOT EXISTS idx_settings_hist_key ON settings_history(setting_key)`);
    await dbRun(`CREATE INDEX IF NOT EXISTS idx_settings_hist_ver ON settings_history(version)`);

    // 3. Create atomic booking sequences table (guarantees zero ID collision)
    await dbRun(`
      CREATE TABLE IF NOT EXISTS booking_sequences (
        prefix TEXT NOT NULL,
        year INTEGER NOT NULL,
        last_seq INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (prefix, year)
      )
    `);

    // 4. Ensure canonical keys exist additively (idempotent seeding)
    for (const [key, defaultVal] of Object.entries(SETTINGS_DEFAULTS)) {
      const existing = await dbGet(`SELECT value, version FROM settings WHERE key = ?`, [key]);
      if (!existing) {
        await dbRun(
          `INSERT INTO settings (key, value, updated_at, updated_by, version) VALUES (?, ?, CURRENT_TIMESTAMP, 'system_init', 1)`,
          [key, JSON.stringify(defaultVal)]
        );
      }
    }

    // 5. Initialize global integer version
    const maxVerRow = await dbGet(`SELECT MAX(version) as maxVer FROM settings`);
    const maxHistRow = await dbGet(`SELECT MAX(version) as maxHistVer FROM settings_history`);
    const topVer = Math.max(Number(maxVerRow?.maxVer || 1), Number(maxHistRow?.maxHistVer || 1), 1);
    settingsVersion = topVer;

    // 6. Pre-warm in-memory cache on startup
    await getAllSettings();
  } catch (err) {
    console.error('❌ Failed to initialize settings store:', err);
  }
}

// ── 3. CACHE & IN-MEMORY STORE MANAGEMENT ──
function invalidateCache(increment = false) {
  cachedSettings = null;
  if (increment) {
    settingsVersion += 1;
  }
  settingsEmitter.emit('updated', { version: settingsVersion });
}

async function getAllSettings() {
  if (cachedSettings) {
    return cachedSettings;
  }

  try {
    const rows = await dbAll(`SELECT key, value FROM settings`);
    const map = {};

    (rows || []).forEach(r => {
      try {
        map[r.key] = JSON.parse(r.value);
      } catch (e) {
        map[r.key] = r.value;
      }
    });

    // Merge DB records over schema defaults deeply
    const merged = {};
    for (const key of Object.keys(SETTINGS_DEFAULTS)) {
      const def = SETTINGS_DEFAULTS[key];
      const val = map[key];

      if (val === undefined || val === null) {
        merged[key] = JSON.parse(JSON.stringify(def));
      } else if (typeof def === 'object' && !Array.isArray(def) && typeof val === 'object' && !Array.isArray(val)) {
        merged[key] = { ...def, ...val };
      } else {
        merged[key] = val;
      }
    }

    // Include legacy & custom keys if present
    for (const key of Object.keys(map)) {
      if (!(key in merged)) {
        merged[key] = map[key];
      }
    }

    // Synthesize contact_config from legacy individual keys if needed
    if (map.admin_phone && (!map.contact_config || !map.contact_config.adminPhone)) {
      merged.contact_config.adminPhone = map.admin_phone;
      merged.contact_config.whatsappNumber = map.admin_phone;
    }
    if (map.admin_email && (!map.contact_config || !map.contact_config.adminEmail)) {
      merged.contact_config.adminEmail = map.admin_email;
    }
    if (map.admin_instagram && (!map.contact_config || !map.contact_config.instagramUrl)) {
      merged.contact_config.instagramUrl = map.admin_instagram;
    }

    // Keep legacy aliases synced on root for backward compatibility
    merged.adminPhone = merged.contact_config.adminPhone;
    merged.adminEmail = merged.contact_config.adminEmail;
    merged.adminInstagram = merged.contact_config.instagramUrl;
    merged.adminFacebook = merged.contact_config.facebookUrl || '';

    // Enforce master operating hours synchronization across PC workstations and site
    if (merged.operating_hours && merged.pc_workstations_config) {
      if (!merged.pc_workstations_config.workingHours) merged.pc_workstations_config.workingHours = {};
      if (merged.operating_hours.openTime) merged.pc_workstations_config.workingHours.start = merged.operating_hours.openTime;
      if (merged.operating_hours.closeTime) merged.pc_workstations_config.workingHours.end = merged.operating_hours.closeTime;
    }

    // Cache in memory
    cachedSettings = merged;
    return cachedSettings;
  } catch (err) {
    console.error('Error reading all settings from SQLite:', err);
    return SETTINGS_DEFAULTS;
  }
}

async function getSettingGroup(groupKey) {
  const all = await getAllSettings();
  return all[groupKey] || SETTINGS_DEFAULTS[groupKey] || null;
}

// ── 4. ATOMIC UPDATE WITH MULTI-CONSUMER PROPAGATION & HISTORY TRACKING ──
async function updateSettingGroup(groupKey, partialData, actorEmail = 'admin') {
  const current = await getSettingGroup(groupKey);
  const updated = (typeof current === 'object' && !Array.isArray(current))
    ? { ...current, ...partialData }
    : partialData;

  // 1. Zod Schema Validation
  const validation = validateSettingsGroup(groupKey, updated);
  if (!validation.success) {
    const valErr = new Error(`بيانات الإعدادات غير صالحة: ${validation.error}`);
    valErr.statusCode = 400;
    throw valErr;
  }
  const cleanData = validation.data;
  const jsonStr = JSON.stringify(cleanData);

  let newVer = 1;

  await dbTransaction(async ({ dbGet: txGet, dbRun: txRun }) => {
    // 2. Fetch current record
    const existing = await txGet(`SELECT value, version FROM settings WHERE key = ?`, [groupKey]);
    const oldVal = existing ? existing.value : JSON.stringify(SETTINGS_DEFAULTS[groupKey] || {});
    const currentVer = existing && existing.version ? Number(existing.version) : 0;
    newVer = currentVer + 1;

    // 3. Record history audit entry
    await txRun(`
      INSERT INTO settings_history (setting_key, old_value, new_value, changed_by, version)
      VALUES (?, ?, ?, ?, ?)
    `, [groupKey, oldVal, jsonStr, actorEmail, newVer]);

    // 4. Trim history to last 50 per key
    await txRun(`
      DELETE FROM settings_history 
      WHERE setting_key = ? 
        AND id NOT IN (
          SELECT id FROM settings_history 
          WHERE setting_key = ? 
          ORDER BY id DESC 
          LIMIT 50
        )
    `, [groupKey, groupKey]);

    // 5. Save updated settings row
    await txRun(`
      INSERT INTO settings (key, value, updated_at, updated_by, version)
      VALUES (?, ?, CURRENT_TIMESTAMP, ?, ?)
      ON CONFLICT(key) DO UPDATE SET
        value = excluded.value,
        updated_at = CURRENT_TIMESTAMP,
        updated_by = excluded.updated_by,
        version = excluded.version
    `, [groupKey, jsonStr, actorEmail, newVer]);

    // 6. Synchronize legacy individual keys & bio_profile table if contact or site updated
    if (groupKey === 'contact_config') {
      if (cleanData.adminPhone) {
        await txRun(`INSERT OR REPLACE INTO settings (key, value) VALUES ('admin_phone', ?)`, [cleanData.adminPhone]);
        const cleanWa = cleanData.adminPhone.replace(/[^\d]/g, '');
        try {
          await txRun(`UPDATE bio_profile SET whatsappUrl = ?`, [`https://wa.me/${cleanWa}`]);
        } catch (e) {}
      }
      if (cleanData.adminEmail) {
        await txRun(`INSERT OR REPLACE INTO settings (key, value) VALUES ('admin_email', ?)`, [cleanData.adminEmail]);
        try {
          await txRun(`UPDATE bio_profile SET emailUrl = ?`, [`mailto:${cleanData.adminEmail}`]);
        } catch (e) {}
      }
      if (cleanData.instagramUrl) {
        await txRun(`INSERT OR REPLACE INTO settings (key, value) VALUES ('admin_instagram', ?)`, [cleanData.instagramUrl]);
        try {
          await txRun(`UPDATE bio_profile SET instagramUrl = ?`, [cleanData.instagramUrl]);
        } catch (e) {}
      }
      if (cleanData.facebookUrl !== undefined) {
        await txRun(`INSERT OR REPLACE INTO settings (key, value) VALUES ('admin_facebook', ?)`, [cleanData.facebookUrl]);
      }
    }

    if (groupKey === 'site_config') {
      if (cleanData.siteName) {
        try { await txRun(`UPDATE bio_profile SET title = ?`, [cleanData.siteName]); } catch (e) {}
      }
      if (cleanData.siteSubtitle) {
        try { await txRun(`UPDATE bio_profile SET subtitle = ?`, [cleanData.siteSubtitle]); } catch (e) {}
      }
      if (cleanData.addressText) {
        try { await txRun(`UPDATE bio_profile SET locationDesc = ?`, [cleanData.addressText]); } catch (e) {}
      }
    }

    if (groupKey === 'operating_hours') {
      if (cleanData.statusMode) {
        await txRun(`INSERT OR REPLACE INTO settings (key, value) VALUES ('center_status_mode', ?)`, [cleanData.statusMode]);
      }
      if (cleanData.openTime || cleanData.closeTime) {
        try {
          const pcRow = await txGet(`SELECT value FROM settings WHERE key = 'pc_workstations_config'`);
          let pcVal = {};
          if (pcRow && pcRow.value) {
            try { pcVal = JSON.parse(pcRow.value); } catch (e) {}
          }
          if (!pcVal.workingHours) pcVal.workingHours = {};
          if (cleanData.openTime) pcVal.workingHours.start = cleanData.openTime;
          if (cleanData.closeTime) pcVal.workingHours.end = cleanData.closeTime;
          await txRun(`INSERT OR REPLACE INTO settings (key, value) VALUES ('pc_workstations_config', ?)`, [JSON.stringify(pcVal)]);
        } catch (e) {
          console.warn('Failed to auto-sync pc_workstations_config on operating_hours update:', e.message);
        }
      }
    }
  });

  settingsVersion = Math.max(settingsVersion + 1, newVer);
  invalidateCache();
  await getAllSettings();
  settingsEmitter.emit('updated', { key: groupKey, version: settingsVersion, updated_by: actorEmail });
  return cleanData;
}

// ── 5. SETTINGS ROLLBACK & AUDIT TRAIL ──
async function rollbackSetting(groupKey, targetVersion, actorEmail = 'admin') {
  if (!groupKey || !targetVersion) {
    const err = new Error('مفتاح القسم ورقم الإصدار كلاهما مطلوبان لإجراء التراجع');
    err.statusCode = 400;
    throw err;
  }

  const histRow = await dbGet(`
    SELECT new_value, version 
    FROM settings_history 
    WHERE setting_key = ? AND version = ?
    ORDER BY id DESC LIMIT 1
  `, [groupKey, Number(targetVersion)]);

  if (!histRow) {
    const notFoundErr = new Error(`الإصدار المطلوب (${targetVersion}) غير متوفر في سجل التغييرات لقسم (${groupKey})`);
    notFoundErr.statusCode = 404;
    throw notFoundErr;
  }

  let parsed;
  try {
    parsed = JSON.parse(histRow.new_value);
  } catch (e) {
    parsed = histRow.new_value;
  }

  const restored = await updateSettingGroup(groupKey, parsed, `rollback_to_v${targetVersion}_by_${actorEmail}`);
  return {
    success: true,
    message: `تم التراجع بنجاح لقسم (${groupKey}) إلى الإصدار (${targetVersion}) ومزامنته فوراً`,
    groupKey,
    targetVersion,
    restored,
    currentVersion: settingsVersion
  };
}

async function getSettingHistory(groupKey) {
  const rows = await dbAll(`
    SELECT id, setting_key, changed_by, version,
           changed_at as created_at,
           substr(new_value, 1, 100) as summary
    FROM settings_history
    WHERE setting_key = ?
    ORDER BY version DESC, id DESC
    LIMIT 50
  `, [groupKey]);
  return rows || [];
}

// ── 5. PUBLIC CLIENT SANITIZED PAYLOAD ──
async function getPublicSettingsPayload() {
  const all = await getAllSettings();

  // Strip sensitive pins, internal emails & private keys
  const safeForms = JSON.parse(JSON.stringify(all.forms_config || {}));
  if (safeForms.shareIdea) {
    delete safeForms.shareIdea.notificationEmail;
  }

  const safe = {
    success: true,
    version: settingsVersion,
    site: all.site_config,
    contact: all.contact_config,
    operatingHours: all.operating_hours,
    bookingPolicy: all.booking_policy,
    finance: all.finance_config,
    halls: all.halls_config,
    pricingMatrix: all.pricing_matrix,
    pcConfig: all.pc_workstations_config,
    packages: all.packages_config,
    forms: safeForms,
    recurringCoordination: all.recurring_coordination,
    bookingFields: all.booking_fields,
    settings: {
      site_config: all.site_config,
      contact_config: all.contact_config,
      operating_hours: all.operating_hours,
      booking_policy: all.booking_policy,
      finance_config: all.finance_config,
      halls_config: all.halls_config,
      pricing_matrix: all.pricing_matrix,
      pc_workstations_config: all.pc_workstations_config,
      packages_config: all.packages_config,
      forms_config: safeForms,
      recurring_coordination: all.recurring_coordination,
      booking_fields: all.booking_fields
    },
    // Backward-compatible flat aliases:
    siteName: all.site_config.siteName,
    siteSubtitle: all.site_config.siteSubtitle,
    tagline: all.site_config.tagline,
    addressText: all.site_config.addressText,
    addressUrl: all.site_config.addressUrl,
    announcementBanner: all.site_config.announcementBanner,
    announcementEnabled: all.site_config.announcementEnabled,
    adminPhone: all.contact_config.adminPhone,
    adminEmail: all.contact_config.adminEmail,
    adminInstagram: all.contact_config.instagramUrl,
    adminFacebook: all.contact_config.facebookUrl || '',
    statusMode: all.operating_hours.statusMode,
    workingHoursAr: all.operating_hours.workingHoursTextAr,
    workingHoursTr: all.operating_hours.workingHoursTextTr,
    workingHoursEn: all.operating_hours.workingHoursTextEn,
    centerStatus: calculateCenterStatus(all.operating_hours),
    financeConfig: all.finance_config,
    pcWorkstations: all.pc_workstations_config
  };

  return safe;
}

// ── 6. ATOMIC SEQUENTIAL BOOKING ID GENERATOR (ZERO COLLISION) ──
async function getNextBookingId(customPrefix) {
  const all = await getAllSettings();
  const prefix = (customPrefix || (all.booking_policy && all.booking_policy.bookingIdPrefix) || 'MJR').trim().toUpperCase();

  return await dbTransaction(async ({ dbGet: txGet, dbRun: txRun }) => {
    // 1. Ensure sequence record exists for this prefix (year 0 represents non-year-scoped sequences)
    await txRun(`
      INSERT INTO booking_sequences (prefix, year, last_seq)
      VALUES (?, 0, 0)
      ON CONFLICT(prefix, year) DO NOTHING
    `, [prefix]);

    // 2. Fetch last seq (highest sequence across any existing year or year 0)
    const row = await txGet(`SELECT MAX(last_seq) as max_seq FROM booking_sequences WHERE prefix = ?`, [prefix]);
    let nextVal = (row && row.max_seq ? row.max_seq : 0) + 1;

    // 3. Guarantee uniqueness against any existing records in bookings table
    // Generates sleek, compact format: MJR-0001, MJR-0002...
    let candidateId = `${prefix}-${String(nextVal).padStart(4, '0')}`;
    let exists = await txGet(`SELECT id FROM bookings WHERE id = ? OR id = ?`, [candidateId, `${prefix}-2026-${String(nextVal).padStart(4, '0')}`]);
    while (exists) {
      nextVal++;
      candidateId = `${prefix}-${String(nextVal).padStart(4, '0')}`;
      exists = await txGet(`SELECT id FROM bookings WHERE id = ? OR id = ?`, [candidateId, `${prefix}-2026-${String(nextVal).padStart(4, '0')}`]);
    }

    // 4. Update sequence counter atomically
    await txRun(`
      INSERT INTO booking_sequences (prefix, year, last_seq)
      VALUES (?, 0, ?)
      ON CONFLICT(prefix, year) DO UPDATE SET last_seq = excluded.last_seq
    `, [prefix, nextVal]);

    return candidateId;
  });
}

// ── 7. REAL-TIME CENTER OPEN STATUS CALCULATOR ──
function calculateCenterStatus(operatingHours) {
  const cfg = operatingHours || SETTINGS_DEFAULTS.operating_hours;
  const mode = cfg.statusMode || 'auto';

  if (mode === 'open') return { isOpen: true, mode: 'open' };
  if (mode === 'closed') return { isOpen: false, mode: 'closed' };

  // Istanbul Time (UTC+3)
  const now = new Date();
  const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
  const istDate = new Date(utc + (3600000 * 3));

  // Holiday Check
  const todayStr = istDate.toISOString().split('T')[0];
  if (Array.isArray(cfg.holidays)) {
    const holiday = cfg.holidays.find(h => h.date === todayStr && h.closed !== false);
    if (holiday) {
      return {
        isOpen: false,
        mode: 'auto',
        reason: 'holiday',
        holidayTitle: holiday.title || 'عطلة رسمية',
        currentTime: `${String(istDate.getHours()).padStart(2, '0')}:${String(istDate.getMinutes()).padStart(2, '0')}`,
        openTime: cfg.openTime,
        closeTime: cfg.closeTime
      };
    }
  }

  const dayOfWeek = istDate.getDay(); // 0 = Sunday
  const allowedDays = Array.isArray(cfg.workingDays) ? cfg.workingDays : [0, 1, 2, 3, 4, 5, 6];
  if (!allowedDays.includes(dayOfWeek)) {
    return { isOpen: false, mode: 'auto', reason: 'day_off' };
  }

  const [openH, openM] = (cfg.openTime || '11:00').split(':').map(Number);
  const [closeH, closeM] = (cfg.closeTime || '19:00').split(':').map(Number);

  const curMinutes = istDate.getHours() * 60 + istDate.getMinutes();
  const openMinutes = openH * 60 + openM;
  const closeMinutes = closeH * 60 + closeM;

  const isOpen = (curMinutes >= openMinutes && curMinutes < closeMinutes);
  return {
    isOpen,
    mode: 'auto',
    currentTime: `${String(istDate.getHours()).padStart(2, '0')}:${String(istDate.getMinutes()).padStart(2, '0')}`,
    openTime: cfg.openTime,
    closeTime: cfg.closeTime
  };
}

function getAllSettingsSync() {
  return cachedSettings || SETTINGS_DEFAULTS;
}

function getSettingGroupSync(groupKey) {
  const all = getAllSettingsSync();
  return all[groupKey] || SETTINGS_DEFAULTS[groupKey] || null;
}

module.exports = {
  SETTINGS_DEFAULTS,
  initSettingsStore,
  getAllSettings,
  getAllSettingsSync,
  getSettingGroup,
  getSettingGroupSync,
  updateSettingGroup,
  rollbackSetting,
  getSettingHistory,
  getPublicSettingsPayload,
  getNextBookingId,
  calculateCenterStatus,
  invalidateCache,
  settingsEmitter,
  getVersion: () => settingsVersion
};
