/* ==========================================================================
   MAJARRA COMMUNITY CENTER - PROFESSIONAL DATABASE MODULE (SQLite3 Async)
   - Async Promises Wrappers (dbQuery, dbGet, dbRun)
   - Automatic Table Schema Initialization & Indexes
   - Bookings, Admin Users, Settings, & Attachments Support
   - Pre-populated Demo Seeders & Superadmin User (admin@majarra.org)
   ========================================================================== */

const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const bcrypt = require('bcryptjs');

const dbPath = path.join(__dirname, '..', 'majarra.db');

const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('❌ Error connecting to SQLite database:', err.message);
  } else {
    console.log('✅ Connected to Majarra SQLite Database successfully.');
  }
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

    // Create Indexes for Super Fast Calendar & Filter Performance
    await dbRun(`CREATE INDEX IF NOT EXISTS idx_bookings_date ON bookings(startDate)`);
    await dbRun(`CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings(status)`);
    await dbRun(`CREATE INDEX IF NOT EXISTS idx_bookings_hall ON bookings(hallName)`);

    // 2. Admin Users Table
    await dbRun(`
      CREATE TABLE IF NOT EXISTS admin_users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        role TEXT DEFAULT 'admin',
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Auto-seed Default Superadmin User
    const defaultEmail = 'nur.beik1237@gmail.com';
    const userRow = await dbGet(`SELECT id FROM admin_users WHERE email = ? OR email = 'admin@majarra.org'`, [defaultEmail]);
    if (!userRow) {
      const hashedPassword = bcrypt.hashSync('Admin@2026', 10);
      await dbRun(
        `INSERT INTO admin_users (name, email, password, role) VALUES (?, ?, ?, ?)`,
        ['مدير النظام', defaultEmail, hashedPassword, 'superadmin']
      );
      console.log('👑 Default superadmin user created (nur.beik1237@gmail.com / Admin@2026)');
    } else {
      await dbRun(`UPDATE admin_users SET email = ? WHERE id = ? OR email = 'admin@majarra.org'`, [defaultEmail, userRow.id]);
      console.log('👑 Updated superadmin user email to nur.beik1237@gmail.com');
    }

    // 3. Settings Table
    await dbRun(`
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      )
    `);

    // Seed Default Passwords and Phone if Not Exists
    const staffPinHash = bcrypt.hashSync('1234', 10);
    const masterPinHash = bcrypt.hashSync('8888', 10);

    await dbRun(`INSERT OR IGNORE INTO settings (key, value) VALUES ('staff_pin', ?)`, [staffPinHash]);
    await dbRun(`INSERT OR IGNORE INTO settings (key, value) VALUES ('master_pin', ?)`, [masterPinHash]);
    await dbRun(`INSERT OR IGNORE INTO settings (key, value) VALUES ('admin_phone', '+90 538 506 29 89')`);

    // Seed Hall Configs in Database
    const defaultHalls = {
      ofoq: { name: 'قاعة أفــُـق', cap: 20, desc: 'مساحة مريحة ومجهزة بالكامل مناسبة للورش التدريبية والجلسات التفاعلية والأنشطة الشبابية.' },
      diwan: { name: 'قاعة ديـــوان', cap: 30, desc: 'قاعة واسعة وأنيقة مخصصة للندوات، المحاضرات، والأنشطة الثقافية والمجتمعية الكبرى.' },
      sadeem: { name: 'قاعة ســديم', cap: 18, desc: 'قاعة اجتماعات مغلقة وهادئة مخصصة لاجتماعات فرق العمل والجلسات الاستشارية وتصوير المحتوى.' }
    };
    await dbRun(`INSERT OR IGNORE INTO settings (key, value) VALUES ('halls_config', ?)`, [JSON.stringify(defaultHalls)]);

    // Check if bookings table is empty, if so populate initial demo seeders
    const countRow = await dbGet(`SELECT COUNT(*) as count FROM bookings`);
    if (countRow && countRow.count === 0) {
      await seedDemoBookings();
    }
  } catch (err) {
    console.error('❌ Error initializing database schemas:', err.message);
  }
}

async function seedDemoBookings() {
  const seedList = [
    {
      id: 'MJR-1001',
      organizerName: 'مجد العلي',
      whatsappNumber: '+905385062989',
      email: 'majd@example.com',
      entityType: 'منظمة غير ربحية',
      executorName: 'مبادرة مسار الإبداعية',
      eventType: 'ورشة عمل',
      hallName: 'قاعة أفــُـق (سعة القاعة 20)',
      eventTitle: 'تدريب صناعة المحتوى البصري والذكاء الاصطناعي',
      eventDescription: 'ورشة عمل تفاعلية تهدف لتمكين الشباب في إنتاج المحتوى المرئي وصناعة الأفكار.',
      attendeesCount: 18,
      startDate: '2026-09-02',
      endDate: '2026-09-02',
      startTime: '09:00',
      endTime: '13:00',
      equipment: JSON.stringify(['بروجكتر', 'لوح كتابة', 'وصلات كهرباء', 'كراسي']),
      extraEquipmentNeeds: 'ميكروفون محمول',
      isSponsored: 'نعم',
      isPaidEvent: 'لا',
      packageType: 'كفو',
      additionalService: 'بوفيه اكسترا | مشروبات ساخنة + باردة',
      feeAmount: '0 TL (نشاط مجاني)',
      status: 'accepted'
    },
    {
      id: 'MJR-1002',
      organizerName: 'سارة عبد الله',
      whatsappNumber: '+905389998877',
      email: 'sara@example.com',
      entityType: 'فريق تطوعي',
      executorName: 'فريق ملهم التطوعي',
      eventType: 'تدريب',
      hallName: 'قاعة ديـــوان (سعة القاعة 30)',
      eventTitle: 'ملتقى الابتكار وريادة الأعمال الشبابية 2026',
      eventDescription: 'دورة تدريبية مكثفة حول إدارة المشاريع الناشئة وتسويق الابتكارات المجتمعية.',
      attendeesCount: 28,
      startDate: '2026-09-02',
      endDate: '2026-09-02',
      startTime: '14:00',
      endTime: '18:00',
      equipment: JSON.stringify(['بروجكتر', 'نظام صوتي', 'طاولات', 'كراسي']),
      extraEquipmentNeeds: 'شاشة عرض إضافية',
      isSponsored: 'نعم',
      isPaidEvent: 'لا',
      packageType: 'على عيني',
      additionalService: 'بوفيه أوبها | بوفيه إكسترا + سناكس',
      feeAmount: '0 TL (نشاط مجاني)',
      status: 'accepted'
    },
    {
      id: 'MJR-1003',
      organizerName: 'أحمد الخطيب',
      whatsappNumber: '+905011122334',
      email: 'ahmed@example.com',
      entityType: 'فرد مستقل',
      executorName: 'استوديو صناع المحتوى',
      eventType: 'اجتماع',
      hallName: 'قاعة ســديم (سعة القاعة 16-18)',
      eventTitle: 'اجتماع وتصوير حلقة بودكاست مجرة',
      eventDescription: 'جلسة حوارية وتصوير بودكاست تناقش التجارب الشبابية الناجحة في الاغتراب.',
      attendeesCount: 12,
      startDate: '2026-09-02',
      endDate: '2026-09-02',
      startTime: '18:30',
      endTime: '21:00',
      equipment: JSON.stringify(['شاشة تفاعلية', 'عزل صوتي', 'قرطاسية']),
      extraEquipmentNeeds: 'حوامل إضاءة',
      isSponsored: 'لا',
      isPaidEvent: 'لا',
      packageType: 'كفو',
      additionalService: 'بدون خدمات إضافية',
      feeAmount: '0 TL (نشاط مجاني)',
      status: 'accepted'
    }
  ];

  for (const b of seedList) {
    await dbRun(`
      INSERT INTO bookings (
        id, organizerName, whatsappNumber, email, entityType, executorName,
        eventType, hallName, eventTitle, eventDescription, attendeesCount,
        startDate, endDate, startTime, endTime, equipment, extraEquipmentNeeds,
        isSponsored, isPaidEvent, packageType, additionalService, feeAmount, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      b.id, b.organizerName, b.whatsappNumber, b.email, b.entityType, b.executorName,
      b.eventType, b.hallName, b.eventTitle, b.eventDescription, b.attendeesCount,
      b.startDate, b.endDate, b.startTime, b.endTime, b.equipment, b.extraEquipmentNeeds,
      b.isSponsored, b.isPaidEvent, b.packageType, b.additionalService, b.feeAmount, b.status
    ]);
  }
  console.log('🌱 Seeded initial demo bookings into SQLite database.');
}

initDatabase();

module.exports = {
  db,
  dbRun,
  dbGet,
  dbAll
};
