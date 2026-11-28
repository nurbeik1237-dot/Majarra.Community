/* ==========================================================================
   MAJARRA COMMUNITY CENTER - PROFESSIONAL DATABASE MODULE (SQLite3 Async)
   - Async Promises Wrappers (dbQuery, dbGet, dbRun)
   - Automatic Table Schema Initialization & Indexes
   - Bookings, Admin Users, Settings, & Attachments Support
   - Pre-populated Demo Seeders & Superadmin User (admin@majarra.org)
   ========================================================================== */

const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const { AsyncLocalStorage } = require('async_hooks');
const { DB_PATH } = require('./storage');

const dbPath = DB_PATH;

// Open strictly in READWRITE mode (never OPEN_CREATE empty database if file is missing)
const db = new sqlite3.Database(dbPath, sqlite3.OPEN_READWRITE, (err) => {
  if (err) {
    console.error('❌ [CRITICAL] Error connecting to SQLite database:', err.message);
    process.exit(1);
  } else {
    console.log(`✅ Connected to Majarra Persistent SQLite Database at: ${dbPath}`);
  }
});

// Configure SQLite reliability & concurrency pragmas immediately
db.serialize(() => {
  db.run('PRAGMA busy_timeout = 10000;');
  db.run('PRAGMA journal_mode = WAL;');
  db.run('PRAGMA synchronous = NORMAL;');
  db.run('PRAGMA foreign_keys = ON;');
});

// Promisified Helpers for Clean async/await Architecture
const dbRun = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve({ id: this.lastID, changes: this.changes });
    });
  });
};

const dbGet = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
};

const dbAll = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
};

// Atomic Transaction Wrapper for multi-step operations (re-entrant via AsyncLocalStorage)
const txStorage = new AsyncLocalStorage();
let transactionLock = Promise.resolve();

const dbTransaction = (fn) => {
  const currentStore = txStorage.getStore();
  if (currentStore) {
    // Already executing inside an active transaction context
    return fn(currentStore);
  }

  const runTx = async () => {
    await dbRun('BEGIN IMMEDIATE TRANSACTION');
    try {
      const txContext = { dbRun, dbGet, dbAll };
      const result = await txStorage.run(txContext, () => fn(txContext));
      await dbRun('COMMIT');
      return result;
    } catch (err) {
      try { await dbRun('ROLLBACK'); } catch (rbErr) {}
      throw err;
    }
  };
  const next = transactionLock.then(runTx, runTx);
  transactionLock = next.catch(() => {});
  return next;
};

// Initialize Database Schemas and Seeders
async function initDatabase() {
  try {
    // 1. Bookings Table
    await dbRun(`
      CREATE TABLE IF NOT EXISTS bookings (
        id TEXT PRIMARY KEY,
        organizerName TEXT NOT NULL,
        whatsappNumber TEXT NOT NULL,
        email TEXT NOT NULL,
        entityType TEXT NOT NULL,
        executorName TEXT NOT NULL,
        eventType TEXT NOT NULL,
        hallName TEXT NOT NULL,
        eventTitle TEXT NOT NULL,
        eventDescription TEXT,
        attendeesCount INTEGER NOT NULL,
        startDate TEXT NOT NULL,
        endDate TEXT,
        startTime TEXT NOT NULL,
        endTime TEXT NOT NULL,
        instagramLink TEXT,
        facebookLink TEXT,
        linkedinLink TEXT,
        equipment TEXT,
        extraEquipmentNeeds TEXT,
        isSponsored TEXT DEFAULT 'لا',
        isPaidEvent TEXT DEFAULT 'لا',
        packageType TEXT DEFAULT 'كفو',
        additionalService TEXT DEFAULT 'بدون خدمات إضافية',
        feeAmount TEXT DEFAULT '0 TL (نشاط مجاني)',
        attachmentUrl TEXT,
        status TEXT DEFAULT 'pending',
        adminNotes TEXT,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Migration safety for missing columns in existing DB files
    try { await dbRun(`ALTER TABLE bookings ADD COLUMN instagramLink TEXT`); } catch(e){}
    try { await dbRun(`ALTER TABLE bookings ADD COLUMN facebookLink TEXT`); } catch(e){}
    try { await dbRun(`ALTER TABLE bookings ADD COLUMN linkedinLink TEXT`); } catch(e){}
    try { await dbRun(`ALTER TABLE bookings ADD COLUMN equipment TEXT`); } catch(e){}
    try { await dbRun(`ALTER TABLE bookings ADD COLUMN extraEquipmentNeeds TEXT`); } catch(e){}
    try { await dbRun(`ALTER TABLE bookings ADD COLUMN isSponsored TEXT DEFAULT 'لا'`); } catch(e){}
    try { await dbRun(`ALTER TABLE bookings ADD COLUMN isPaidEvent TEXT DEFAULT 'لا'`); } catch(e){}
    try { await dbRun(`ALTER TABLE bookings ADD COLUMN packageType TEXT DEFAULT 'كفو'`); } catch(e){}
    try { await dbRun(`ALTER TABLE bookings ADD COLUMN additionalService TEXT DEFAULT 'بدون خدمات إضافية'`); } catch(e){}
    try { await dbRun(`ALTER TABLE bookings ADD COLUMN feeAmount TEXT DEFAULT '0 TL (نشاط مجاني)'`); } catch(e){}
    try { await dbRun(`ALTER TABLE bookings ADD COLUMN attachmentUrl TEXT`); } catch(e){}
    try { await dbRun(`ALTER TABLE bookings ADD COLUMN adminNotes TEXT`); } catch(e){}
    try { await dbRun(`ALTER TABLE bookings ADD COLUMN sessionType TEXT DEFAULT 'single'`); } catch(e){}
    try { await dbRun(`ALTER TABLE bookings ADD COLUMN customFields TEXT`); } catch(e){}
    try { await dbRun(`ALTER TABLE bookings ADD COLUMN coordinatorContacted INTEGER DEFAULT 0`); } catch(e){}
    try { await dbRun(`ALTER TABLE bookings ADD COLUMN receipt_token TEXT`); } catch(e){}
    try { await dbRun(`ALTER TABLE bookings ADD COLUMN feeBase REAL DEFAULT 0`); } catch(e){}
    try { await dbRun(`ALTER TABLE bookings ADD COLUMN taxRate REAL DEFAULT 20`); } catch(e){}
    try { await dbRun(`ALTER TABLE bookings ADD COLUMN taxAmount REAL DEFAULT 0`); } catch(e){}
    try { await dbRun(`ALTER TABLE bookings ADD COLUMN feeTotal REAL DEFAULT 0`); } catch(e){}
    try { await dbRun(`ALTER TABLE bookings ADD COLUMN taxMode TEXT DEFAULT 'additive'`); } catch(e){}

    // Backfill empty receipt tokens for existing bookings
    try {
      await dbRun(`
        UPDATE bookings 
        SET receipt_token = lower(hex(randomblob(16))) 
        WHERE receipt_token IS NULL OR receipt_token = ''
      `);
    } catch(e){}

    // Create Indexes for Super Fast Calendar & Filter Performance
    await dbRun(`CREATE INDEX IF NOT EXISTS idx_bookings_date ON bookings(startDate)`);
    await dbRun(`CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings(status)`);
    await dbRun(`CREATE INDEX IF NOT EXISTS idx_bookings_hall ON bookings(hallName)`);
    await dbRun(`CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_receipt_token ON bookings(receipt_token)`);

    // 2. Admin Users Table (Extended with RBAC & Owner Immunity fields)
    await dbRun(`
      CREATE TABLE IF NOT EXISTS admin_users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        role TEXT DEFAULT 'viewer',
        is_active INTEGER DEFAULT 1,
        is_owner INTEGER DEFAULT 0,
        ui_hidden INTEGER DEFAULT 0,
        last_login DATETIME,
        reset_token TEXT,
        reset_token_expiry TEXT,
        must_change_password INTEGER DEFAULT 0,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Migration safety for existing DBs
    try { await dbRun(`ALTER TABLE admin_users ADD COLUMN is_active INTEGER DEFAULT 1`); } catch(e){}
    try { await dbRun(`ALTER TABLE admin_users ADD COLUMN is_owner INTEGER DEFAULT 0`); } catch(e){}
    try { await dbRun(`ALTER TABLE admin_users ADD COLUMN ui_hidden INTEGER DEFAULT 0`); } catch(e){}
    try { await dbRun(`ALTER TABLE admin_users ADD COLUMN last_login DATETIME`); } catch(e){}
    try { await dbRun(`ALTER TABLE admin_users ADD COLUMN permissions TEXT DEFAULT NULL`); } catch(e){}
    try { await dbRun(`ALTER TABLE admin_users ADD COLUMN expires_at TEXT DEFAULT NULL`); } catch(e){}
    try { await dbRun(`ALTER TABLE admin_users ADD COLUMN session_version INTEGER DEFAULT 1`); } catch(e){}
    try { await dbRun(`ALTER TABLE admin_users ADD COLUMN must_change_password INTEGER DEFAULT 0`); } catch(e){}
    // Security Migration: Zero plain_password storage - purge reversible passwords
    try { await dbRun(`UPDATE admin_users SET plain_password = NULL WHERE plain_password IS NOT NULL`); } catch(e){}

    // Audit Log Table
    await dbRun(`
      CREATE TABLE IF NOT EXISTS audit_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        actor_email TEXT NOT NULL,
        actor_role TEXT DEFAULT 'unknown',
        action TEXT NOT NULL,
        target_email TEXT,
        details TEXT,
        ip_address TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await dbRun(`CREATE INDEX IF NOT EXISTS idx_audit_log_actor ON audit_log(actor_email)`);
    await dbRun(`CREATE INDEX IF NOT EXISTS idx_audit_log_action ON audit_log(action)`);
    await dbRun(`CREATE INDEX IF NOT EXISTS idx_audit_log_created ON audit_log(created_at)`);

    // Ensure System Owners (nur.beik1237@gmail.com & nour@majarra.center) — HARDCODED IMMUNITY
    const OWNER_EMAILS_INIT = ['nur.beik1237@gmail.com', 'nour@majarra.center'];
    for (const oEmail of OWNER_EMAILS_INIT) {
      const ownerRow = await dbGet(`SELECT id, role, is_owner, password FROM admin_users WHERE LOWER(email) = ?`, [oEmail]);
      if (!ownerRow && process.env.OWNER_INITIAL_PASSWORD) {
        const hashedPassword = bcrypt.hashSync(process.env.OWNER_INITIAL_PASSWORD, 10);
        await dbRun(
          `INSERT INTO admin_users (name, email, password, role, is_active, is_owner, ui_hidden) VALUES (?, ?, ?, 'superadmin', 1, 1, 0)`,
          ['محمد نور غشيم (Nur Beik)', oEmail, hashedPassword]
        );
        console.log(`👑 System Owner initialized: ${oEmail}`);
      } else if (ownerRow) {
        // Ensure owner always has superadmin role and is_owner=1 regardless of any manual DB change
        await dbRun(`UPDATE admin_users SET role = 'superadmin', is_active = 1, is_owner = 1 WHERE LOWER(email) = ?`, [oEmail]);
      }
    }

    // 3. Settings Table
    await dbRun(`
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_by TEXT DEFAULT 'system',
        version INTEGER DEFAULT 1
      )
    `);

    try { await dbRun(`ALTER TABLE settings ADD COLUMN updated_at DATETIME DEFAULT CURRENT_TIMESTAMP`); } catch(e){}
    try { await dbRun(`ALTER TABLE settings ADD COLUMN updated_by TEXT DEFAULT 'system'`); } catch(e){}
    try { await dbRun(`ALTER TABLE settings ADD COLUMN version INTEGER DEFAULT 1`); } catch(e){}

    // Settings History Table (audit & rollback of settings changes)
    await dbRun(`
      CREATE TABLE IF NOT EXISTS settings_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        setting_key TEXT NOT NULL,
        old_value TEXT,
        new_value TEXT NOT NULL,
        version INTEGER NOT NULL,
        changed_by TEXT NOT NULL,
        changed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);
    try { await dbRun(`ALTER TABLE settings_history ADD COLUMN created_at DATETIME DEFAULT CURRENT_TIMESTAMP`); } catch(e){}
    try { await dbRun(`ALTER TABLE settings_history ADD COLUMN changed_at DATETIME DEFAULT CURRENT_TIMESTAMP`); } catch(e){}
    await dbRun(`CREATE INDEX IF NOT EXISTS idx_settings_history_key ON settings_history(setting_key)`);
    await dbRun(`CREATE INDEX IF NOT EXISTS idx_settings_history_ver ON settings_history(version)`);

    // Booking Sequences Table for Sequential MJR-YYYY-#### IDs
    await dbRun(`
      CREATE TABLE IF NOT EXISTS booking_sequences (
        prefix TEXT NOT NULL,
        year INTEGER NOT NULL,
        last_seq INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (prefix, year)
      )
    `);

    // Seed Default Phone if Not Exists
    if (process.env.INITIAL_STAFF_PIN && process.env.INITIAL_STAFF_PIN.length >= 6 && process.env.INITIAL_STAFF_PIN !== '1234') {
      const staffPinHash = bcrypt.hashSync(process.env.INITIAL_STAFF_PIN, 10);
      await dbRun(`INSERT OR IGNORE INTO settings (key, value) VALUES ('staff_pin', ?)`, [staffPinHash]);
      await dbRun(`INSERT OR IGNORE INTO settings (key, value) VALUES ('master_pin', ?)`, [staffPinHash]);
    }
    await dbRun(`INSERT OR IGNORE INTO settings (key, value) VALUES ('admin_phone', '+90 501 647 72 28')`);

    // Bio Hub Profile & Links Tables
    await dbRun(`
      CREATE TABLE IF NOT EXISTS bio_profile (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT DEFAULT 'مركز مجرّة المجتمعي',
        subtitle TEXT DEFAULT 'Majarra Community Center',
        bioDesc TEXT DEFAULT 'مساحتك الملهِمة في غازي عنتاب لإقامة ورش العمل، المبادرات الشبابية، الاجتماعات، والفعاليات الثقافية والتعليمية 🚀',
        locationTitle TEXT DEFAULT 'موقع مركز مجرة المجتمعي',
        locationDesc TEXT DEFAULT 'غازي عنتاب - تركيا، غازي مختار باشا، مقابل محطة الترام، مبنى عثمانلي إش مركزي',
        videoTitle TEXT DEFAULT 'From Idea to Reality | رحلة تحضير مركز مجرّة',
        videoUrl TEXT DEFAULT 'https://www.youtube.com/embed/t0th_3N5yIw',
        instagramUrl TEXT DEFAULT 'https://www.instagram.com/majarracommunity/',
        whatsappUrl TEXT DEFAULT 'https://wa.me/905016477228',
        emailUrl TEXT DEFAULT 'mailto:majarracommunity@gmail.com'
      )
    `);

    try { await dbRun(`ALTER TABLE bio_profile ADD COLUMN instagramUrl TEXT DEFAULT 'https://www.instagram.com/majarracommunity/'`); } catch(e){}
    try { await dbRun(`ALTER TABLE bio_profile ADD COLUMN whatsappUrl TEXT DEFAULT 'https://wa.me/905016477228'`); } catch(e){}
    try { await dbRun(`ALTER TABLE bio_profile ADD COLUMN emailUrl TEXT DEFAULT 'mailto:majarracommunity@gmail.com'`); } catch(e){}

    const bioProfileCount = await dbGet(`SELECT COUNT(*) as count FROM bio_profile`);
    if (!bioProfileCount || bioProfileCount.count === 0) {
      await dbRun(`INSERT INTO bio_profile (title, subtitle, locationTitle, locationDesc, videoTitle, videoUrl, instagramUrl, whatsappUrl, emailUrl) VALUES ('مركز مجرّة المجتمعي', 'Majarra Community Center', 'موقع مركز مجرة المجتمعي', 'غازي عنتاب - تركيا، غازي مختار باشا، مقابل محطة الترام، مبنى عثمانلي إش مركزي', 'From Idea to Reality | رحلة تحضير مركز مجرّة', 'https://www.youtube.com/embed/t0th_3N5yIw', 'https://www.instagram.com/majarracommunity/', 'https://wa.me/905016477228', 'mailto:majarracommunity@gmail.com')`);
    }

    await dbRun(`
      CREATE TABLE IF NOT EXISTS bio_links (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        url TEXT NOT NULL,
        icon TEXT DEFAULT 'fa-link',
        linkType TEXT DEFAULT 'link',
        sortOrder INTEGER DEFAULT 0,
        isActive INTEGER DEFAULT 1
      )
    `);

    const bioLinksCount = await dbGet(`SELECT COUNT(*) as count FROM bio_links`);
    if (!bioLinksCount || bioLinksCount.count === 0) {
      await dbRun(`INSERT INTO bio_links (title, url, icon, linkType, sortOrder) VALUES ('الموقع على الخريطة', 'https://www.google.com/maps/place/Majarra+Community+-+%D9%85%D8%B1%D9%83%D8%B2+%D9%85%D8%AC%D8%B1%D9%91%D8%A9%E2%80%AD/@37.0678503,37.3742895,17z/data=!3m1!4b1!4m6!3m5!1s0x1531e142eed4ad23:0x15a7470cf46658c6!8m2!3d37.0678503!4d37.3742895!16s%2Fg%2F11nbvg75kp', 'fa-map-location-dot', 'link', 1)`);
      await dbRun(`INSERT INTO bio_links (title, url, icon, linkType, sortOrder) VALUES ('استمارة الانتساب الى مجتمع مجرة', '#form-membership', 'fa-user-plus', 'link', 2)`);
      await dbRun(`INSERT INTO bio_links (title, url, icon, linkType, sortOrder) VALUES ('شارك فكرتك مع مركز مجرة', '#form-idea', 'fa-lightbulb', 'link', 3)`);
      await dbRun(`INSERT INTO bio_links (title, url, icon, linkType, sortOrder) VALUES ('استمارة التسجيل في نادي روئية', '#form-ruya', 'fa-graduation-cap', 'link', 4)`);
      await dbRun(`INSERT INTO bio_links (title, url, icon, linkType, sortOrder) VALUES ('استمارة حجز القاعات في مركز مجرة 🏛️', '/book.html', 'fa-calendar-check', 'link', 5)`);
    }

    await dbRun(`
      CREATE TABLE IF NOT EXISTS bio_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        eventType TEXT DEFAULT '🎓 ورشة عمل تخصصية',
        eventDate TEXT NOT NULL,
        eventTime TEXT NOT NULL,
        hallName TEXT DEFAULT 'قاعة أفــُـق',
        registrationUrl TEXT DEFAULT '#',
        sortOrder INTEGER DEFAULT 0,
        isActive INTEGER DEFAULT 1
      )
    `);

    const bioEventsCount = await dbGet(`SELECT COUNT(*) as count FROM bio_events`);
    if (!bioEventsCount || bioEventsCount.count === 0) {
      await dbRun(`INSERT INTO bio_events (title, eventType, eventDate, eventTime, hallName, registrationUrl, sortOrder) VALUES ('ورشة مهارات العرض والإلقاء والتحدث الجماهيري', '🎓 ورشة عمل تخصصية', 'الخميس 10 سبتمبر', '10:00 ص - 01:00 ظ', 'قاعة أفــُـق', 'https://forms.google.com/example1', 1)`);
      await dbRun(`INSERT INTO bio_events (title, eventType, eventDate, eventTime, hallName, registrationUrl, sortOrder) VALUES ('ملتقى ريادة الأعمال والشركات الناشئة الشبابية', '💼 ملتقى مجتمعي', 'السبت 12 سبتمبر', '04:00 م - 07:00 م', 'قاعة ديـــوان', 'https://forms.google.com/example2', 2)`);
    }

    // 4. Dynamic Event Registration Engine Tables (Dynamic Form Builder)
    await dbRun(`
      CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        slug TEXT UNIQUE NOT NULL,
        title TEXT NOT NULL,
        description TEXT,
        banner_url TEXT,
        max_capacity INTEGER DEFAULT 0,
        is_active INTEGER DEFAULT 1,
        custom_fields TEXT,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await dbRun(`
      CREATE TABLE IF NOT EXISTS event_registrations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        phone TEXT NOT NULL,
        email TEXT,
        answers_json TEXT,
        status TEXT DEFAULT 'pending',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
      )
    `);

    try {
      await dbRun(`ALTER TABLE events ADD COLUMN banner_url TEXT`);
    } catch(e) {}
    try {
      await dbRun(`ALTER TABLE events ADD COLUMN custom_fields TEXT`);
    } catch(e) {}
    try {
      await dbRun(`ALTER TABLE events ADD COLUMN max_capacity INTEGER DEFAULT 0`);
    } catch(e) {}
    try {
      await dbRun(`ALTER TABLE events ADD COLUMN is_active INTEGER DEFAULT 1`);
    } catch(e) {}
    try {
      await dbRun(`ALTER TABLE events ADD COLUMN registration_deadline TEXT`);
    } catch(e) {}
    try {
      await dbRun(`ALTER TABLE bio_events ADD COLUMN registration_deadline TEXT`);
    } catch(e) {}
    try {
      await dbRun(`ALTER TABLE forms ADD COLUMN deadline TEXT`);
    } catch(e) {}

    try {
      await dbRun(`ALTER TABLE bookings ADD COLUMN reminder_sent INTEGER DEFAULT 0`);
    } catch(e) {}

    try {
      await dbRun(`ALTER TABLE event_registrations ADD COLUMN status TEXT DEFAULT 'pending'`);
    } catch(e) {}
    try {
      await dbRun(`ALTER TABLE event_registrations ADD COLUMN event_id INTEGER`);
    } catch(e) {}
    try {
      await dbRun(`ALTER TABLE event_registrations ADD COLUMN name TEXT`);
    } catch(e) {}
    try {
      await dbRun(`ALTER TABLE event_registrations ADD COLUMN fullName TEXT`);
    } catch(e) {}
    try {
      await dbRun(`ALTER TABLE event_registrations ADD COLUMN answers_json TEXT`);
    } catch(e) {}
    try {
      await dbRun(`ALTER TABLE event_registrations ADD COLUMN customAnswers TEXT`);
    } catch(e) {}
    try {
      await dbRun(`ALTER TABLE event_registrations ADD COLUMN event_title TEXT`);
    } catch(e) {}
    try {
      await dbRun(`ALTER TABLE event_registrations ADD COLUMN eventId TEXT`);
    } catch(e) {}
    try {
      await dbRun(`ALTER TABLE event_registrations ADD COLUMN created_at DATETIME DEFAULT CURRENT_TIMESTAMP`);
    } catch(e) {}
    try {
      await dbRun(`ALTER TABLE event_registrations ADD COLUMN attended INTEGER DEFAULT 0`);
    } catch(e) {}
    try {
      await dbRun(`ALTER TABLE event_registrations ADD COLUMN attended_at DATETIME`);
    } catch(e) {}
    try {
      await dbRun(`ALTER TABLE event_registrations ADD COLUMN checkin_code TEXT`);
    } catch(e) {}
    try {
      await dbRun(`ALTER TABLE event_registrations ADD COLUMN checkin_method TEXT`);
    } catch(e) {}
    try {
      await dbRun(`ALTER TABLE event_registrations ADD COLUMN notes TEXT DEFAULT ''`);
    } catch(e) {}
    try {
      await dbRun(`ALTER TABLE event_registrations ADD COLUMN attendance_status TEXT DEFAULT 'pending'`);
    } catch(e) {}

    await dbRun(`CREATE INDEX IF NOT EXISTS idx_events_slug ON events(slug)`);
    try {
      await dbRun(`CREATE INDEX IF NOT EXISTS idx_event_reg_event_id ON event_registrations(event_id)`);
    } catch(e) {}

    // Seed Demo Events if empty
    const eventsCount = await dbGet(`SELECT COUNT(*) as count FROM events`);
    if (!eventsCount || eventsCount.count === 0) {
      await dbRun(`
        INSERT INTO events (slug, title, description, banner_url, max_capacity, is_active, custom_fields)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `, [
        'rawya-club',
        'نادي قراءة وصناعة الأفكار - نادي راوية 📚',
        'جلسة نقاشية وتفاعلية أسبوعية تهدف لإثراء الفكر وصقل مهارات التحليل والنقد الأدبي والمجتمعي في مركز مجرّة.',
        'assets/workshop.jpg',
        25,
        1,
        JSON.stringify([
          { id: 'q1', label: 'ما هو كتابك المفضل الذي ترغب بمناقشته؟', type: 'text', required: false, placeholder: 'اكتب اسم الكتاب...' },
          { id: 'q2', label: 'هل حضرت جلسات نادٍ سابقة؟', type: 'select', options: ['نعم، أحضر باستمرار', 'أول مرة أصحبكم'], required: true }
        ])
      ]);

      await dbRun(`
        INSERT INTO events (slug, title, description, banner_url, max_capacity, is_active, custom_fields)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `, [
        'creative-workshop',
        'ورشة التفكير الإبداعي وإنتاج المحتوى الرقمي 🎨',
        'ورشة عمل مكثفة مخصصة للشباب والمبدعين لتطوير الأفكار وصناعة المحتوى المرئي والبصري المؤثر.',
        'assets/grand.jpg',
        18,
        1,
        JSON.stringify([
          { id: 'q1', label: 'ما هي اهتماماتك الرئيسية في مجال المحتوى؟', type: 'text', required: true, placeholder: 'التصميم، الكتابة، المونتاج...' }
        ])
      ]);
      console.log('🌱 Seeded initial dynamic events into SQLite database.');
    }

    // 5. Forms Table (User Code Compatibility)
    await dbRun(`
      CREATE TABLE IF NOT EXISTS forms (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        slug TEXT UNIQUE NOT NULL,
        title TEXT NOT NULL,
        description TEXT,
        badge_text TEXT DEFAULT 'فعالية مجتمعية',
        questions_json TEXT NOT NULL,
        max_responses INTEGER DEFAULT 0,
        is_active INTEGER DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // 6. Responses Table (User Code Compatibility)
    await dbRun(`
      CREATE TABLE IF NOT EXISTS responses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        form_id INTEGER NOT NULL,
        answers_json TEXT NOT NULL,
        submitted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (form_id) REFERENCES forms(id) ON DELETE CASCADE
      )
    `);

    // Auto seed Ruya Club form if missing
    try {
      const seedRuyaClub = require('../services/seed_ruya_club');
      await seedRuyaClub();
    } catch(e) {
      console.error('Error auto-seeding Ruya club form:', e.message);
    }

    // Seed default forms if missing
    const communityForm = await dbGet(`SELECT id FROM forms WHERE slug = 'majarra-community'`);
    if (!communityForm) {
      const communityTitle = 'استمارة الانتساب إلى مجتمع مجرّة';
      const communityDesc = `مرحباً بكم في استمارة الانتساب إلى مجتمع مجرّة.

يأتي إطلاق مجتمع مجرّة انطلاقاً من إيمان مركز مجرّة بأن دوره لا يقتصر على تقديم الأنشطة أو إتاحة المساحات، بل يشمل بناء مجتمع شبابي يشعر أفراده بالانتماء إلى المركز، ويساهمون في تطويره وصناعة أثر مجتمعي إيجابي من خلال المشاركة والتعاون والعمل المشترك.

يمثل مجتمع مجرّة الإطار المجتمعي الذي يجمع الشباب المنتسبين إلى المركز، ويمنحهم مساحة لاقتراح الأفكار، وإطلاق المبادرات، والمشاركة في تطوير البرامج والأنشطة، والانضمام إلى فرق العمل واللقاءات المجتمعية.

ويشكّل الأعضاء الفاعلون في مجتمع مجرّة الهيئة العامة للمجتمع، التي تساهم في تحديد احتياجات المجتمع وتوجهاته، وتنتخب خمسة أعضاء من اللجنة التشغيلية وفق الشروط والآلية المعتمدة. كما يحق للأعضاء المستوفين لشروط الترشح التقدم لعضوية المقاعد المنتخبة في اللجنة التشغيلية.

لا تُعد الهيئة العامة أو مجتمع مجرّة جهة مسؤولة عن الإدارة اليومية للمركز، إذ تتولى اللجنة التشغيلية مسؤولية التخطيط والتنفيذ والإشراف على التشغيل، واتخاذ القرارات التنظيمية وفق الإطار العام لإدارة المركز. ويقوم دور المجتمع على المشاركة، ونقل الاحتياجات، واقتراح الأفكار، ومساءلة اللجنة ضمن الآليات المعتمدة، وتعزيز الملكية المجتمعية للمركز.

ويؤمن مجتمع مجرّة بأن المركز مساحة مجتمعية مشتركة، وأن اللجنة التشغيلية موجودة لخدمة المجتمع وتطوير المركز، بما يحافظ على استقلاليته وقيمه واستدامته.

📌 من يمكنه الانتساب؟
يحق لأي شاب أو شابة ضمن الفئة العمرية المعتمدة التقدم بطلب الانتساب إلى مجتمع مجرّة، شريطة:
• الإيمان برؤية المركز وقيمه والالتزام بها.
• تعبئة استمارة الانتساب بشكل كامل وصحيح.
• حضور الجلسة التعريفية قبل تفعيل العضوية.
• الالتزام بمدونة السلوك وسياسات السلامة والحماية الخاصة بالمركز.
• احترام جميع أعضاء المجتمع وعدم ممارسة أي شكل من أشكال التمييز أو الإساءة أو التحرش.
• الالتزام بالمشاركة الإيجابية وعدم استخدام المجتمع أو المركز لأغراض سياسية، حزبية، دعائية أو تمييزية.
• المحافظة على ممتلكات المركز ومساحاته واستخدامها بمسؤولية.
• الإقامة في غازي عنتاب.
* لا يشترط وجود خبرة تطوعية سابقة أو الانتماء إلى أي جهة، وإنما تكفي الرغبة الجادة في المشاركة والمساهمة والالتزام بقيم مجتمع مجرّة.

👥 مشاركة الفرق الشبابية والتطوعية:
يمكن للفرق الشبابية والتطوعية غير الربحية التقدم بطلب للتسجيل كفرق مشاركة في مركز مجرّة، شريطة:
• أن يكون الفريق تطوعياً أو شبابياً وغير ربحي.
• توافق أهدافه وأنشطته مع رؤية المركز وقيمه.
• التزامه بسياسات الاستخدام والحجز والسلامة والحماية ومدونة السلوك.
• عدم استخدام اسم المركز أو تمثيله دون موافقة مسبقة.
• احترام استقلالية بقية الفرق والأعضاء.
• عدم احتكار المساحات أو القرارات أو الادعاء بتمثيل مجتمع مجرّة بشكل منفرد.
• تعيين نقطة تواصل واضحة مع اللجنة التشغيلية.
• التعاون مع بقية الفرق والأعضاء في الأنشطة والمبادرات المشتركة.
* تُسجَّل عضوية الأفراد في مجتمع مجرّة بصفتهم الفردية، حتى في حال انتمائهم إلى فريق تطوعي. ويمكن للفرق ترشيح أحد أعضائها للمقاعد المنتخبة في اللجنة التشغيلية، على أن يكون المرشح عضواً فاعلاً في مجتمع مجرّة ومستوفياً لشروط الترشح.

🚀 كيف يمكن للأعضاء المشاركة؟
يستطيع كل عضو اختيار مستوى مشاركته بما يتناسب مع اهتماماته وقدراته، من خلال:
• اقتراح الأفكار والبرامج.
• إطلاق المبادرات الشبابية.
• المساهمة في تصميم الأنشطة وتنفيذها.
• الانضمام إلى فرق العمل.
• المشاركة في اللقاءات المجتمعية.
• نقل احتياجات المجتمع ومقترحاته إلى اللجنة التشغيلية.
• استقبال الأعضاء الجدد وتعزيز روح الانتماء.
• المشاركة في انتخاب الأعضاء الخمسة المنتخبين في اللجنة التشغيلية.
• الترشح للمقاعد المنتخبة عند استيفاء الشروط المعتمدة.

نشكركم على اهتمامكم بالانضمام إلى مجتمع مجرّة، ونتطلع إلى بناء مجتمع شبابي يقوم على المشاركة والانتماء والمسؤولية والعمل المشترك وصناعة الأثر.

تنويه أخير: إن تعبئة هذه الاستمارة تعني التقدم بطلب انتساب، وسيتم مراجعة الطلب واستكمال إجراءات العضوية وفق الآلية المعتمدة.`;

      const communityQuestions = [
        { label: "عنوان البريد الالكتروني", type: "text", required: true, options: [] },
        { label: "الاسم والكنية (بالعربي)", type: "text", required: true, options: [] },
        { label: "الاسم والكنية (بالإنجليزية)", type: "text", required: true, options: [] },
        { label: "رقم الهاتف", type: "text", required: true, options: [] },
        { label: "تاريخ الميلاد", type: "date", required: true, options: [] },
        { label: "الجنسية", type: "radio", required: true, options: ["سورية", "تركية", "سورية - تركية", "مصرية", "عراقية", "فلسطينية", "اردنية", "يمنية", "أخرى:"] },
        { label: "الجنس", type: "radio", required: true, options: ["ذكر", "انثى"] },
        { label: "مكان الاقامة", type: "radio", required: true, options: ["غازي عنتاب", "أخرى:"] },
        { label: "المهنة أو التخصص الدراسي", type: "text", required: true, options: [] },
        { label: "أتقدم للانضمام إلى مجتمع مجرة بصفتي", type: "radio", required: true, options: ["فرد مستقل", "عضو في فريق تطوعي"] },
        { label: "إذا كنت عضواً أو ممثلاً عن فريق تطوعي، فما اسم الفريق الذي تنتمي إليه؟", type: "text", required: false, options: [] },
        { label: "إذا كنت ممثلاً عن فريق، يرجى كتابة نبذة مختصرة عن الفريق", type: "textarea", required: false, options: [] },
        { label: "كيف تعرفت على مجتمع مجرة؟", type: "radio", required: true, options: ["أحد الأصدقاء.", "وسائل التواصل الاجتماعي.", "شاركت سابقًا في أنشطة المركز.", "من خلال فريق تطوعي.", "أخرى:"] },
        { label: "ما الذي دفعك للانضمام إلى مجتمع مجرة؟", type: "textarea", required: true, options: [] },
        { label: "في أي المجالات ترغب بالمشاركة داخل مجتمع مجرة؟ (يمكن اختيار أكثر من خيار)", type: "checkbox", required: true, options: ["الترشح الى اللجنة التشغيلية للمركز.", "تصميم البرامج والأنشطة.", "المبادرات الشبابية.", "فرق العمل.", "تطوير المركز.", "المشاركة في صناعة القرار المجتمعي.", "بناء المجتمع واستقبال الأعضاء الجدد.", "أخرى:"] },
        { label: "إذا اخترت \"فرق العمل\"، فما المجالات التي تود المشاركة فيها؟", type: "checkbox", required: false, options: ["فريق الأنشطة والبرامج", "فريق التواصل المجتمعي و الإعلام", "فريق المتابعة والتقييم", "فريق التحريك المجتمعي وضمان الاستدامة", "فريق الدعم الميداني والتطوير"] },
        { label: "هل لديك فكرة لمبادرة مجتمعية ترغب بتقديمها مستقبلاً؟", type: "radio", required: true, options: ["نعم", "ليس حالياً"] },
        { label: "إذا كانت الإجابة نعم يرجى كتابة نبذة مختصرة عن الفكرة.", type: "textarea", required: false, options: [] },
        { label: "الإقرار والالتزام: أقر بأنني اطلعت على وصف مجتمع مجرة، وآلية الانتساب، وشروط العضوية، وأفهمها وأوافق عليها.", type: "radio", required: true, options: ["موافق"] },
        { label: "أقر بأنني مستوفٍ لشروط الانتساب إلى مجتمع مجرة.", type: "radio", required: true, options: ["موافق"] },
        { label: "أقر بأن تفعيل العضوية يتم بعد حضور جلسة التعارف.", type: "radio", required: true, options: ["موافق"] },
        { label: "أتعهد بالمشاركة الإيجابية واحترام جميع أعضاء المجتمع.", type: "radio", required: true, options: ["موافق"] },
        { label: "هل لديك أي ملاحظات أو معلومات إضافية تود مشاركتها؟", type: "textarea", required: false, options: [] }
      ];

      const badge = 'مجتمع مجرّة • غازي عنتاب';
      const qJson = JSON.stringify(communityQuestions);

      await dbRun(`
        INSERT OR REPLACE INTO forms (slug, title, description, badge_text, questions_json, max_responses, is_active)
        VALUES ('majarra-community', ?, ?, ?, ?, 0, 1)
      `, [communityTitle, communityDesc, badge, qJson]);
      console.log('🌱 Seeded official Majarra Community Membership form into SQLite database.');
    }

    const ideaForm = await dbGet(`SELECT id FROM forms WHERE slug = 'share-your-idea'`);
    if (!ideaForm) {
      const ideaTitle = 'شارك فكرتــك مع مركز مــجرة المجتمعي';
      const ideaDesc = `هل لديك مهارة، أو فكرة لورشة، تدريب، محاضرة، نادي، جلسة حوارية، فعالية أو مبادرة يمكن أن تضيف قيمة لمجتمع مجرة؟

يسعدنا استقبال أفكارك ومقترحاتك. سيقوم فريق مجرة بمراجعة جميع الطلبات، وفي حال كانت الفكرة مناسبة لبرامجنا وااحتياجاتنا، سنتواصل معك لاستكمال التنسيق.`;

      const ideaQuestions = [
        { label: "عنوان البريد الالكتروني", type: "text", required: true, options: [] },
        { label: "الاسم والكنية (بالعربي)", type: "text", required: true, options: [] },
        { label: "Full Name (English)", type: "text", required: true, options: [] },
        { label: "رقم الهاتف", type: "text", required: true, options: [] },
        { label: "تاريخ الميلاد", type: "date", required: true, options: [] },
        { label: "الجنسية", type: "radio", required: true, options: ["سورية", "تركية", "سورية - تركية", "مصرية", "عراقية", "فلسطينية", "اردنية", "يمنية", "أخرى:"] },
        { label: "الجنس", type: "radio", required: true, options: ["ذكر", "انثى"] },
        { label: "مكان الاقامة", type: "radio", required: true, options: ["غازي عنتاب", "مرسين", "حلب", "دمشق", "أخرى:"] },
        { label: "ما الذي ترغب بتقديمه؟", type: "checkbox", required: true, options: ["ورشة", "تدريب", "محاضرة", "جلسة حوارية", "نادي", "فعالية", "مبادرة", "أخرى:"] },
        { label: "ضمن أي مجال تندرج فكرتك؟", type: "checkbox", required: true, options: ["التطوير الشخصي", "الصحة النفسية", "التقنية", "ريادة الأعمال", "الثقافة والأدب", "الفنون", "اللغات", "القيادة والعمل التطوعي", "الأنشطة المجتمعية", "أخرى:"] },
        { label: "عنوان الفكرة", type: "text", required: true, options: [] },
        { label: "صف فكرتك باختصار.", type: "textarea", required: true, options: [] },
        { label: "ما الهدف من هذه الفكرة؟ وما الأثر الذي تتوقع أن تحققه؟", type: "textarea", required: true, options: [] },
        { label: "من هي الفئة المستهدفة؟", type: "checkbox", required: true, options: ["الشباب", "الأطفال", "النساء", "اليافعون / المراهقون", "طلاب الجامعات", "المتطوعون", "العاملون في المجتمع المدني", "أفراد المجتمع", "المدربون / الميسرون", "رواد الأعمال", "الأشخاص ذوو الإعاقة", "اللاجئون / المهاجرون", "أخرى:"] },
        { label: "الفئة العمرية المستهدفة", type: "checkbox", required: true, options: ["اصغر من 12", "12–17", "18–24", "25–35", "36–50", "50+", "ليس هناك عمر محدد"] },
        { label: "ما المدة المتوقعة لتنفيذ النشاط؟", type: "text", required: true, options: [] },
        { label: "هل سبق أن قدمت هذا النشاط أو نشاطًا مشابهًا؟ إذا نعم، اذكر أين ومتى.", type: "textarea", required: true, options: [] },
        { label: "حدثنا عن خبرتك أو مؤهلاتك المرتبطة بهذا المجال.", type: "textarea", required: true, options: [] },
        { label: "هل لديك ملفات أو عروض أو مواد تدعم فكرتك؟ (يمكنك تحميل ملف واحد متوافق. الحد الأقصى لحجم الملف: 10 MB)", type: "file", required: false, options: [] },
        { label: "هل أنت مستعد لتنفيذ هذه الفكرة في حال تم اعتمادها؟", type: "radio", required: true, options: ["نعم", "لا"] },
        { label: "ما نوع الدعم الذي تحتاجه من مجرة؟", type: "checkbox", required: true, options: ["دعم إعلامي (يشمل التغطية، التصميم، وصناعة المحتوى)", "توفير مساحة لتنفيذ النشاط", "دعم لوجستي", "توفير معدات وتجهيزات", "دعم في التنظيم والتنسيق", "استشارات وتطوير الفكرة", "أخرى:"] },
        { label: "هل لديك وقت أو فترة مفضلة لتنفيذ النشاط؟", type: "checkbox", required: true, options: ["أيام الأسبوع", "عطلة نهاية الأسبوع", "الفترة الصباحية", "الفترة الظهيرة", "الفترة المسائية", "لا يوجد وقت محدد", "أخرى:"] },
        { label: "كيف سمعت عن مجرة؟", type: "radio", required: true, options: ["انستغرام", "مجموعات واتس آب آخرى", "فيسبوك", "تويتر", "لينكدان", "من صديق", "أخرى:"] },
        { label: "هل لديك أي ملاحظات أو معلومات إضافية تود مشاركتها؟", type: "textarea", required: false, options: [] }
      ];

      const badge = 'استمارة الأفكار والمبادرات • مركز مجرّة';
      const qJson = JSON.stringify(ideaQuestions);

      await dbRun(`
        INSERT OR REPLACE INTO forms (slug, title, description, badge_text, questions_json, max_responses, is_active)
        VALUES ('share-your-idea', ?, ?, ?, ?, 0, 1)
      `, [ideaTitle, ideaDesc, badge, qJson]);
      console.log('💡 Seeded "Share Your Idea" form into SQLite database.');
    }


    // Seed Hall Configs in Database ONLY if not already present (preserve custom modifications across restarts)
    const defaultHalls = {
      ofoq: { name: 'قاعة أفــُـق', cap: 25, hourlyRate: 2500, status: 'active', desc: 'مساحة مريحة ومجهزة بالكامل مناسبة للورش التدريبية والجلسات التفاعلية والأنشطة الشبابية.', image: 'assets/workshop.jpg' },
      diwan: { name: 'قاعة ديـــوان', cap: 30, hourlyRate: 3000, status: 'active', desc: 'قاعة واسعة وأنيقة مخصصة للندوات، المحاضرات، والأنشطة الثقافية والمجتمعية الكبرى.', image: 'assets/grand.jpg' },
      sadeem: { name: 'قاعة ســديم', cap: 18, hourlyRate: 2000, status: 'active', desc: 'قاعة اجتماعات مغلقة وهادئة مخصصة لاجتماعات فرق العمل والجلسات الاستشارية وتصوير المحتوى.', image: 'assets/meeting.jpg' },
      center: { name: 'حجز المركز كلياً', cap: 75, hourlyRate: 6500, status: 'active', desc: 'حجز شامل لكافة قاعات ومرافق مركز مجرّة للمؤتمرات والفعاليات الكبرى.', image: 'assets/full_center.jpg' }
    };
    await dbRun(`INSERT OR IGNORE INTO settings (key, value) VALUES ('halls_config', ?)`, [JSON.stringify(defaultHalls)]);

    // 8. Monthly Activities & Prep Checklist Tables
    await dbRun(`
      CREATE TABLE IF NOT EXISTS monthly_activities (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        month_key TEXT NOT NULL,
        title TEXT NOT NULL,
        responsible_name TEXT DEFAULT '',
        tentative_date TEXT DEFAULT '',
        suggested_hall TEXT DEFAULT '',
        notes TEXT DEFAULT '',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await dbRun(`CREATE INDEX IF NOT EXISTS idx_monthly_activities_month ON monthly_activities(month_key)`);

    await dbRun(`
      CREATE TABLE IF NOT EXISTS monthly_activity_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        activity_id INTEGER NOT NULL,
        item_text TEXT NOT NULL,
        assignee_name TEXT DEFAULT '',
        is_completed INTEGER DEFAULT 0,
        sort_order INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (activity_id) REFERENCES monthly_activities(id) ON DELETE CASCADE
      )
    `);
    try { await dbRun(`ALTER TABLE monthly_activity_items ADD COLUMN assignee_name TEXT DEFAULT ''`); } catch (e) {}
    await dbRun(`CREATE INDEX IF NOT EXISTS idx_monthly_activity_items_act ON monthly_activity_items(activity_id)`);

    // Seed sample monthly activities if empty so the team has immediate interactive examples
    const actCountRow = await dbGet(`SELECT COUNT(*) as cnt FROM monthly_activities`);
    if (!actCountRow || actCountRow.cnt === 0) {
      const act1 = await dbRun(
        `INSERT INTO monthly_activities (month_key, title, responsible_name, tentative_date, suggested_hall, notes)
         VALUES ('2026-11', 'ملتقى صناعة المحتوى والبودكاست الشبابي', 'فريق مجرّة', 'الأسبوع الرابع - نوفمبر', 'قاعة ديوان', 'استضافة صناع محتوى محليين مع جلسة نقاش تفاعلية وتجربة تسجيل حي.')`
      );
      if (act1 && act1.id) {
        const items1 = [
          ['تجهيز معدات الصوت والمايكروفونات (4 مايكات)', 1],
          ['تصميم ونشر بوستر الإعلان على إنستغرام', 1],
          ['تنسيق الضيافة والاستراحة (قهوة وشاي ومخبوزات)', 1],
          ['ترتيب مقاعد قاعة ديوان بنظام المسرح الدائري', 1],
          ['تأكيد حضور المصور الفوتوغرافي لتغطية الملتقى', 0],
          ['طباعة بطاقات الأسماء للمتحدثين والضيوف', 0]
        ];
        for (let i = 0; i < items1.length; i++) {
          await dbRun(
            `INSERT INTO monthly_activity_items (activity_id, item_text, is_completed, sort_order) VALUES (?, ?, ?, ?)`,
            [act1.id, items1[i][0], items1[i][1], i + 1]
          );
        }
      }

      const act2 = await dbRun(
        `INSERT INTO monthly_activities (month_key, title, responsible_name, tentative_date, suggested_hall, notes)
         VALUES ('2026-11', 'أمسية ثقافية: القراءة النقدية والفكر المعاصر', 'majarra community', 'السبت 28 نوفمبر', 'قاعة أُفُق', 'فعالية مفتوحة لأعضاء نادي رؤية ومجتمع مجرّة.')`
      );
      if (act2 && act2.id) {
        const items2 = [
          ['تجهيز العرض البصري وشاشة البروجيكتور', 1],
          ['إرسال دعوات الحضور لأعضاء مجتمع مجرّة عبر واتساب', 1],
          ['تجهيز الإضاءة الدافئة وديكور الطاولة الرئيسية', 0],
          ['توزيع استمارات التقييم السريع بعد الأمسية', 0]
        ];
        for (let i = 0; i < items2.length; i++) {
          await dbRun(
            `INSERT INTO monthly_activity_items (activity_id, item_text, is_completed, sort_order) VALUES (?, ?, ?, ?)`,
            [act2.id, items2[i][0], items2[i][1], i + 1]
          );
        }
      }
    }

    // 9. Team Tasks & Coordination Hub Table (Notion-Style Team Board) & Center Live Status Mode
    await dbRun(`INSERT OR IGNORE INTO settings (key, value) VALUES ('center_status_mode', 'auto')`);

    await dbRun(`
      CREATE TABLE IF NOT EXISTS team_tasks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        task_text TEXT NOT NULL,
        assignee_name TEXT DEFAULT 'الجميع',
        assignee_email TEXT DEFAULT 'all',
        creator_name TEXT DEFAULT 'المدير العام',
        creator_email TEXT DEFAULT '',
        is_completed INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        completed_at DATETIME DEFAULT NULL
      )
    `);
    await dbRun(`CREATE INDEX IF NOT EXISTS idx_team_tasks_completed ON team_tasks(is_completed)`);

    const tasksCountRow = await dbGet(`SELECT COUNT(*) as cnt FROM team_tasks`);
    if (!tasksCountRow || tasksCountRow.cnt === 0) {
      await dbRun(
        `INSERT INTO team_tasks (task_text, assignee_name, assignee_email, creator_name, creator_email, is_completed)
         VALUES (?, ?, ?, ?, ?, ?)`,
        ['مراجعة طلبات الحجز المعلقة للأسبوع القادم وتأكيد مواعيد القاعات', 'الجميع', 'all', 'المدير العام', 'nur.beik1237@gmail.com', 0]
      );
      await dbRun(
        `INSERT INTO team_tasks (task_text, assignee_name, assignee_email, creator_name, creator_email, is_completed)
         VALUES (?, ?, ?, ?, ?, ?)`,
        ['تفقد جاهزية نظام الصوت والبروجيكتور في قاعة ديوان قبل فعالية الغد', 'الجميع', 'all', 'المدير العام', 'nur.beik1237@gmail.com', 0]
      );
      await dbRun(
        `INSERT INTO team_tasks (task_text, assignee_name, assignee_email, creator_name, creator_email, is_completed, completed_at)
         VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
        ['تحديث روابط التسجيل الأسبوعية في صفحة البايو العامة', 'المدير العام', 'nur.beik1237@gmail.com', 'المدير العام', 'nur.beik1237@gmail.com', 1]
      );
    }

    // 10. PC Workstations (محطات العمل والـ PC الثلاث) Table & Settings
    await dbRun(`
      CREATE TABLE IF NOT EXISTS pc_bookings (
        id TEXT PRIMARY KEY,
        station_id TEXT NOT NULL,
        user_name TEXT NOT NULL,
        whatsapp_number TEXT NOT NULL,
        booking_date TEXT NOT NULL,
        start_time TEXT NOT NULL,
        end_time TEXT NOT NULL,
        duration_hours INTEGER NOT NULL DEFAULT 1,
        purpose TEXT DEFAULT '',
        purpose_details TEXT DEFAULT '',
        is_community_member TEXT DEFAULT 'لا',
        email TEXT DEFAULT '',
        custom_fields TEXT DEFAULT '[]',
        status TEXT DEFAULT 'pending',
        rejection_reason TEXT,
        admin_notes TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await dbRun(`CREATE INDEX IF NOT EXISTS idx_pc_bookings_date ON pc_bookings(booking_date)`);
    await dbRun(`CREATE INDEX IF NOT EXISTS idx_pc_bookings_status ON pc_bookings(status)`);
    await dbRun(`CREATE INDEX IF NOT EXISTS idx_pc_bookings_station ON pc_bookings(station_id)`);

    // Migration safety for missing columns in existing DB
    try { await dbRun(`ALTER TABLE pc_bookings ADD COLUMN purpose_details TEXT DEFAULT ''`); } catch(e){}
    try { await dbRun(`ALTER TABLE pc_bookings ADD COLUMN is_community_member TEXT DEFAULT 'لا'`); } catch(e){}
    try { await dbRun(`ALTER TABLE pc_bookings ADD COLUMN email TEXT DEFAULT ''`); } catch(e){}

    // Sequential ID Migration for PC Bookings (MJR-PC-0001, MJR-PC-0002, ...)
    try {
      const pcRows = await dbAll(`SELECT rowid, id FROM pc_bookings ORDER BY created_at ASC, rowid ASC`);
      if (Array.isArray(pcRows) && pcRows.length > 0) {
        const needsRenumber = pcRows.some((r, idx) => r.id !== `MJR-PC-${String(idx + 1).padStart(4, '0')}`);
        if (needsRenumber) {
          for (const r of pcRows) {
            await dbRun(`UPDATE pc_bookings SET id = ? WHERE rowid = ?`, [`TEMP-${r.rowid}`, r.rowid]);
          }
          let seq = 1;
          for (const r of pcRows) {
            const finalId = `MJR-PC-${String(seq).padStart(4, '0')}`;
            await dbRun(`UPDATE pc_bookings SET id = ? WHERE rowid = ?`, [finalId, r.rowid]);
            seq++;
          }
          console.log(`✓ Renumbered ${pcRows.length} PC bookings to unified sequential format (MJR-PC-0001 ...)`);
        }
      }
    } catch(e) {
      console.warn('PC bookings sequential ID migration notice:', e.message);
    }

    const defaultPcConfig = JSON.stringify({
      stations: [
        { id: 'PC-01', name: 'محطة العمل 01', isMaintenance: false },
        { id: 'PC-02', name: 'محطة العمل 02', isMaintenance: false },
        { id: 'PC-03', name: 'محطة العمل 03', isMaintenance: false }
      ],
      workingHours: { start: '10:00', end: '19:00' },
      allowedDays: [1, 2, 3, 4, 5],
      sharedSpecs: 'المعالج: Intel Core i7 14th Gen\nكرت الشاشة: NVIDIA GeForce RTX 4070 12GB\nالذاكرة العشوائية: 32GB DDR5 5600MHz High-Speed\nسعة التخزين: 1TB NVMe M.2 SSD فائقة السرعة\nالشاشة: 27 بوصة IPS QHD 165Hz احترافية للتصميم والمونتاج\nالاتصال: خط ألياف ضوئية فائق السرعة مخصص للأبحاث والأعمال',
      maxDurationHours: 3,
      questions: []
    });
    await dbRun(`INSERT OR IGNORE INTO settings (key, value) VALUES ('pc_workstations_config', ?)`, [defaultPcConfig]);

    // 11. AI Executive Assistant (مساعد مجرّة الذكي) Tables
    await dbRun(`
      CREATE TABLE IF NOT EXISTS ai_conversations (
        id TEXT PRIMARY KEY,
        admin_user_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(admin_user_id) REFERENCES admin_users(id) ON DELETE CASCADE
      )
    `);
    await dbRun(`CREATE INDEX IF NOT EXISTS idx_ai_conv_user ON ai_conversations(admin_user_id)`);
    await dbRun(`CREATE INDEX IF NOT EXISTS idx_ai_conv_updated ON ai_conversations(updated_at)`);

    await dbRun(`
      CREATE TABLE IF NOT EXISTS ai_messages (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        action_payload TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(conversation_id) REFERENCES ai_conversations(id) ON DELETE CASCADE
      )
    `);
    await dbRun(`CREATE INDEX IF NOT EXISTS idx_ai_msg_conv ON ai_messages(conversation_id)`);
  } catch (err) {
    console.error('❌ Error initializing database schemas:', err.message);
  }
}

initDatabase();

module.exports = {
  db,
  dbPath,
  dbRun,
  dbGet,
  dbAll,
  dbTransaction
};
