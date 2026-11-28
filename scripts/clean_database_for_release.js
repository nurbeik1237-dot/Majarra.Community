/**
 * Majarra Center - Comprehensive Database Purge & Release Preparation
 * Cleans all dummy/test records from active majarra.db and storage/seeds/majarra_initial_seed.db
 * Preserves all real configurations, official community members, official forms, and owner accounts.
 */

const sqlite3 = require('sqlite3').verbose();
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

const ACTIVE_DB_PATH = '/Users/macbook/.gemini/antigravity/scratch/majarra-release-data/majarra.db';
const SEED_DB_PATH = '/Users/macbook/.gemini/antigravity/scratch/majarra-center-booking/storage/seeds/majarra_initial_seed.db';
const ROOT_DB_PATH = '/Users/macbook/.gemini/antigravity/scratch/majarra-center-booking/majarra.db';

const OFFICIAL_ATTENDANCE_COUNTS = {
  'MEM-001': 0, 'MEM-002': 0, 'MEM-003': 0, 'MEM-004': 0, 'MEM-005': 0,
  'MEM-006': 0, 'MEM-007': 0, 'MEM-008': 0, 'MEM-009': 0, 'MEM-010': 0,
  'MEM-011': 0, 'MEM-012': 0, 'MEM-013': 0, 'MEM-014': 0, 'MEM-015': 0,
  'MEM-016': 0, 'MEM-017': 0, 'MEM-018': 0, 'MEM-019': 0, 'MEM-020': 0,
  'MEM-021': 0, 'MEM-022': 1, 'MEM-023': 3, 'MEM-024': 0, 'MEM-025': 1,
  'MEM-026': 4, 'MEM-027': 1, 'MEM-028': 2, 'MEM-029': 10, 'MEM-030': 2,
  'MEM-031': 0, 'MEM-032': 2, 'MEM-033': 0, 'MEM-034': 1, 'MEM-035': 3,
  'MEM-036': 0, 'MEM-037': 0, 'MEM-038': 9, 'MEM-039': 9, 'MEM-040': 4,
  'MEM-041': 2, 'MEM-042': 0, 'MEM-043': 0, 'MEM-044': 0, 'MEM-045': 0,
  'MEM-046': 0, 'MEM-047': 0, 'MEM-048': 0, 'MEM-049': 0, 'MEM-050': 0,
  'MEM-051': 0, 'MEM-052': 0, 'MEM-053': 1, 'MEM-054': 0, 'MEM-055': 0,
  'MEM-056': 0, 'MEM-057': 0, 'MEM-058': 0, 'MEM-059': 0, 'MEM-060': 0,
  'MEM-061': 0, 'MEM-062': 0, 'MEM-063': 0, 'MEM-064': 0, 'MEM-065': 0,
  'MEM-066': 0, 'MEM-067': 0, 'MEM-068': 0, 'MEM-069': 0
};

function runSql(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve({ changes: this.changes, lastID: this.lastID });
    });
  });
}

function getSql(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

function allSql(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

async function cleanSingleDatabase(targetPath, dbLabel) {
  console.log(`\n======================================================`);
  console.log(`🧹 Cleaning Database [${dbLabel}]: ${targetPath}`);
  console.log(`======================================================`);

  if (!fs.existsSync(targetPath)) {
    console.error(`❌ File not found: ${targetPath}`);
    return null;
  }

  // Backup original file
  const backupPath = `${targetPath}.bak_pre_cleanup_${Date.now()}`;
  fs.copyFileSync(targetPath, backupPath);
  console.log(`💾 Safety backup created at: ${backupPath}`);

  const db = new sqlite3.Database(targetPath);

  try {
    await runSql(db, `PRAGMA busy_timeout = 10000;`);
    await runSql(db, `PRAGMA foreign_keys = OFF;`); // temporarily off for structural cleanup
    try { await runSql(db, `PRAGMA wal_checkpoint(TRUNCATE);`); } catch (e) {}

    const report = { label: dbLabel, before: {}, after: {}, deleted: {} };

    // List of tables to inspect
    const tableRows = await allSql(db, `SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';`);
    const tables = tableRows.map(r => r.name);

    for (const t of tables) {
      const cnt = (await getSql(db, `SELECT COUNT(*) as c FROM ${t}`)).c;
      report.before[t] = cnt;
    }

    // 1. Ensure pc_bookings table exists
    await runSql(db, `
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
        custom_fields TEXT DEFAULT '[]',
        status TEXT DEFAULT 'pending',
        rejection_reason TEXT,
        admin_notes TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        purpose_details TEXT DEFAULT '',
        is_community_member TEXT DEFAULT 'لا',
        email TEXT DEFAULT ''
      )
    `);

    // 2. Ensure ai_conversations and ai_messages tables exist
    await runSql(db, `
      CREATE TABLE IF NOT EXISTS ai_conversations (
        id TEXT PRIMARY KEY,
        title TEXT DEFAULT 'محادثة جديدة',
        user_id INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await runSql(db, `
      CREATE TABLE IF NOT EXISTS ai_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        conversation_id TEXT NOT NULL,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        model TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (conversation_id) REFERENCES ai_conversations(id) ON DELETE CASCADE
      )
    `);

    // 3. Purge bookings (All 100% test dummy bookings)
    const bookingsBefore = report.before['bookings'] || 0;
    await runSql(db, `DELETE FROM bookings;`);
    report.deleted['bookings'] = bookingsBefore;

    // 4. Purge pc_bookings (All 100% test dummy pc bookings)
    const pcBefore = report.before['pc_bookings'] || 0;
    await runSql(db, `DELETE FROM pc_bookings;`);
    report.deleted['pc_bookings'] = pcBefore;

    // 5. Purge event_registrations (All 100% test registrations)
    const regBefore = report.before['event_registrations'] || 0;
    await runSql(db, `DELETE FROM event_registrations;`);
    report.deleted['event_registrations'] = regBefore;

    // 6. Purge audit_log (All 100% test logs)
    const auditBefore = report.before['audit_log'] || 0;
    await runSql(db, `DELETE FROM audit_log;`);
    report.deleted['audit_log'] = auditBefore;

    // 7. Purge ai_conversations and ai_messages
    const aiConvBefore = report.before['ai_conversations'] || 0;
    const aiMsgBefore = report.before['ai_messages'] || 0;
    await runSql(db, `DELETE FROM ai_messages;`);
    await runSql(db, `DELETE FROM ai_conversations;`);
    report.deleted['ai_conversations'] = aiConvBefore;
    report.deleted['ai_messages'] = aiMsgBefore;

    // 8. Clean community_members (Delete dummy members with id > 69 or non-standard member_id)
    const deletedTestMembers = await allSql(db, `
      SELECT id, member_id, full_name, phone 
      FROM community_members 
      WHERE id > 69 OR member_id IN ('MEM-0132', 'MEM-0137', 'TEST-HTTP-01', 'TEST-HTTP-02');
    `);
    await runSql(db, `
      DELETE FROM community_members 
      WHERE id > 69 OR member_id IN ('MEM-0132', 'MEM-0137', 'TEST-HTTP-01', 'TEST-HTTP-02');
    `);
    report.deleted['community_members_dummy'] = deletedTestMembers.map(m => `${m.member_id} - ${m.full_name}`);

    // Restore official attendance count for the 69 official members
    for (const [memId, count] of Object.entries(OFFICIAL_ATTENDANCE_COUNTS)) {
      await runSql(db, `UPDATE community_members SET attendance_count = ? WHERE member_id = ?`, [count, memId]);
    }

    // 9. Clean community_attendance_log (Delete test entries with id >= 44 or test event names)
    const deletedAttendance = await allSql(db, `
      SELECT id, member_name, attendance_date, event_title, notes 
      FROM community_attendance_log 
      WHERE id >= 44 OR event_title IN ('يسرب', 'صناعة محتوى مرئي', 'لقاء صناع الأفلام') OR notes LIKE '%تجريبية%';
    `);
    await runSql(db, `
      DELETE FROM community_attendance_log 
      WHERE id >= 44 OR event_title IN ('يسرب', 'صناعة محتوى مرئي', 'لقاء صناع الأفلام') OR notes LIKE '%تجريبية%';
    `);
    report.deleted['community_attendance_log_dummy'] = deletedAttendance.map(a => `ID ${a.id}: ${a.member_name} (${a.event_title || 'بدون عنوان'})`);

    // 10. Clean events (Delete test events)
    const deletedEvents = await allSql(db, `
      SELECT id, slug, title 
      FROM events 
      WHERE slug IN ('form-502', 'form-87', 'form-194', 'لقاء-صناع-الأفلام-456') 
         OR title IN ('يسرب', 'اسمر', 'صناعة محتوى مرئي', 'لقاء صناع الأفلام');
    `);
    await runSql(db, `
      DELETE FROM events 
      WHERE slug IN ('form-502', 'form-87', 'form-194', 'لقاء-صناع-الأفلام-456') 
         OR title IN ('يسرب', 'اسمر', 'صناعة محتوى مرئي', 'لقاء صناع الأفلام');
    `);
    report.deleted['events_dummy'] = deletedEvents.map(e => `${e.slug} - ${e.title}`);

    // 11. Clean forms (Delete test forms)
    const deletedForms = await allSql(db, `
      SELECT id, slug, title 
      FROM forms 
      WHERE slug IN ('form-194', 'form-502', 'لقاء-صناع-الأفلام-456') 
         OR title IN ('صناعة محتوى مرئي', 'لقاء صناع الأفلام');
    `);
    await runSql(db, `
      DELETE FROM forms 
      WHERE slug IN ('form-194', 'form-502', 'لقاء-صناع-الأفلام-456') 
         OR title IN ('صناعة محتوى مرئي', 'لقاء صناع الأفلام');
    `);
    report.deleted['forms_dummy'] = deletedForms.map(f => `${f.slug} - ${f.title}`);

    // 12. Clean monthly_activities & monthly_activity_items
    const deletedActivities = await allSql(db, `
      SELECT id, title 
      FROM monthly_activities 
      WHERE title IN ('كنكة', 'موسيقى', 'Unauthorized Activity') OR title LIKE '%تجريبي%';
    `);
    for (const act of deletedActivities) {
      await runSql(db, `DELETE FROM monthly_activity_items WHERE activity_id = ?`, [act.id]);
      await runSql(db, `DELETE FROM monthly_activities WHERE id = ?`, [act.id]);
    }
    report.deleted['monthly_activities_dummy'] = deletedActivities.map(a => `ID ${a.id}: ${a.title}`);

    // 13. Clean team_tasks
    const deletedTasks = await allSql(db, `
      SELECT id, task_text 
      FROM team_tasks 
      WHERE id = 9 OR task_text LIKE '%شنثت%' OR task_text LIKE '%اختبار%' OR task_text LIKE '%test%';
    `);
    await runSql(db, `
      DELETE FROM team_tasks 
      WHERE id = 9 OR task_text LIKE '%شنثت%' OR task_text LIKE '%اختبار%' OR task_text LIKE '%test%';
    `);
    report.deleted['team_tasks_dummy'] = deletedTasks.map(t => `ID ${t.id}: ${t.task_text}`);

    // 14. Clean bio_events
    const deletedBioEvents = await allSql(db, `
      SELECT id, title, registrationUrl 
      FROM bio_events 
      WHERE id = 5 OR registrationUrl LIKE '%تنشسزيب%' OR title LIKE '%٠١%';
    `);
    await runSql(db, `
      DELETE FROM bio_events 
      WHERE id = 5 OR registrationUrl LIKE '%تنشسزيب%' OR title LIKE '%٠١%';
    `);
    report.deleted['bio_events_dummy'] = deletedBioEvents.map(b => `ID ${b.id}: ${b.title}`);

    // 15. Clean admin_users (Delete test user moderator_test@majarra.org)
    const deletedAdmins = await allSql(db, `
      SELECT id, name, email 
      FROM admin_users 
      WHERE email IN ('moderator_test@majarra.org', 'test@majarra.org') 
         OR name LIKE '%اختبار الصلاحيات%';
    `);
    await runSql(db, `
      DELETE FROM admin_users 
      WHERE email IN ('moderator_test@majarra.org', 'test@majarra.org') 
         OR name LIKE '%اختبار الصلاحيات%';
    `);
    report.deleted['admin_users_dummy'] = deletedAdmins.map(u => `${u.name} (${u.email})`);

    // Ensure Master Owner accounts (nur.beik1237@gmail.com AND nour@majarra.center)
    const owner1 = await getSql(db, `SELECT password FROM admin_users WHERE LOWER(email) = 'nur.beik1237@gmail.com'`);
    const ownerPasswordHash = owner1 ? owner1.password : bcrypt.hashSync('Admin@2026', 10);

    // Update nur.beik1237@gmail.com
    await runSql(db, `
      INSERT INTO admin_users (name, email, password, role, is_active, is_owner, ui_hidden)
      VALUES ('محمد نور غشيم (Nur Beik)', 'nur.beik1237@gmail.com', ?, 'superadmin', 1, 1, 0)
      ON CONFLICT(email) DO UPDATE SET 
        role = 'superadmin',
        is_owner = 1,
        is_active = 1,
        name = 'محمد نور غشيم (Nur Beik)';
    `, [ownerPasswordHash]);

    // Insert or update nour@majarra.center
    await runSql(db, `
      INSERT INTO admin_users (name, email, password, role, is_active, is_owner, ui_hidden)
      VALUES ('محمد نور غشيم (Nur Beik)', 'nour@majarra.center', ?, 'superadmin', 1, 1, 0)
      ON CONFLICT(email) DO UPDATE SET 
        role = 'superadmin',
        is_owner = 1,
        is_active = 1,
        name = 'محمد نور غشيم (Nur Beik)';
    `, [ownerPasswordHash]);

    // 16. Reset sqlite_sequence for purged tables
    await runSql(db, `
      DELETE FROM sqlite_sequence 
      WHERE name IN ('bookings', 'pc_bookings', 'audit_log', 'event_registrations', 'responses', 'ai_conversations', 'ai_messages');
    `);

    // 17. Enable foreign keys and vacuum
    await runSql(db, `PRAGMA foreign_keys = ON;`);
    await runSql(db, `VACUUM;`);
    try { await runSql(db, `PRAGMA wal_checkpoint(TRUNCATE);`); } catch (e) {}

    // Count after cleanup
    const afterTableRows = await allSql(db, `SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';`);
    for (const t of afterTableRows.map(r => r.name)) {
      const cnt = (await getSql(db, `SELECT COUNT(*) as c FROM ${t}`)).c;
      report.after[t] = cnt;
    }

    console.log(`✅ [${dbLabel}] Successfully cleaned and vacuumed.`);
    return report;
  } finally {
    await new Promise((res) => db.close(res));
  }
}

async function main() {
  console.log('🚀 Starting Comprehensive Clean Database Routine for Majarra Community Center...');

  // 1. Clean Active DB
  const activeReport = await cleanSingleDatabase(ACTIVE_DB_PATH, 'ACTIVE DATA_DIR DB');

  // 2. Clean Seed DB
  const seedReport = await cleanSingleDatabase(SEED_DB_PATH, 'SEED REPOSITORY DB');

  // 3. Replicate clean seed database to root project DB
  fs.copyFileSync(SEED_DB_PATH, ROOT_DB_PATH);
  console.log(`\n📋 Synced clean database to project root at: ${ROOT_DB_PATH}`);

  // 4. Output detailed verification report
  console.log('\n======================================================');
  console.log('📊 FINAL VERIFICATION & AUDIT REPORT');
  console.log('======================================================');
  console.log(JSON.stringify({ activeReport, seedReport }, null, 2));

  console.log('\n🎉 Database Purge Complete! All dummy test data successfully eliminated.');
}

main().catch(err => {
  console.error('❌ Fatal error cleaning databases:', err);
  process.exit(1);
});
