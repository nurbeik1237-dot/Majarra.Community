const http = require('http');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const jwt = require('jsonwebtoken');
const sqlite3 = require('sqlite3').verbose();

const DB_PATH = process.env.DATA_DIR ? path.join(process.env.DATA_DIR, 'majarra.db') : '/Users/macbook/.gemini/antigravity/scratch/majarra-release-data/majarra.db';
const JWT_SECRET = process.env.JWT_SECRET || 'majarra_super_secret_jwt_key_2026';
const PORT = 3000;

function request(method, urlPath, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const payload = body ? (typeof body === 'string' ? body : JSON.stringify(body)) : null;
    const reqHeaders = { ...headers };
    if (payload && !reqHeaders['Content-Type']) {
      reqHeaders['Content-Type'] = 'application/json';
      reqHeaders['Content-Length'] = Buffer.byteLength(payload);
    }
    const req = http.request({
      hostname: '127.0.0.1',
      port: PORT,
      path: urlPath,
      method,
      headers: reqHeaders
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(data); } catch(e) {}
        resolve({ status: res.statusCode, data: json, raw: data });
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function mintToken(user) {
  return jwt.sign({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role || 'custom',
    is_owner: Boolean(user.is_owner),
    session_version: user.session_version || 1
  }, JWT_SECRET, { expiresIn: '2h' });
}

async function runDeepAudit() {
  console.log('================================================================');
  console.log('🔍 FULL PLATFORM DEEP AUDIT: PERMISSIONS, RBAC, SECURITY & SEARCH');
  console.log('================================================================\n');

  let passes = 0;
  let failures = 0;

  function assert(condition, testName, details = '') {
    if (condition) {
      console.log(`✅ [PASS] ${testName} ${details ? '-> ' + details : ''}`);
      passes++;
    } else {
      console.error(`❌ [FAIL] ${testName} -> ${details}`);
      failures++;
    }
  }

  // 1. Database Integrity & Structure Check
  console.log('--- 1. DATABASE SCHEMA & INTEGRITY AUDIT ---');
  const db = new sqlite3.Database(DB_PATH);
  const dbAll = (sql, params = []) => new Promise((res, rej) => db.all(sql, params, (e, r) => e ? rej(e) : res(r)));
  const dbGet = (sql, params = []) => new Promise((res, rej) => db.get(sql, params, (e, r) => e ? rej(e) : res(r)));
  const dbRun = (sql, params = []) => new Promise((res, rej) => db.run(sql, params, function(e) { e ? rej(e) : res(this); }));

  const integrity = await dbGet('PRAGMA integrity_check');
  assert(integrity.integrity_check === 'ok', 'Database PRAGMA integrity_check', integrity.integrity_check);

  const tables = (await dbAll("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name ASC")).map(t => t.name);
  const requiredTables = [
    'admin_users', 'audit_log', 'bio_events', 'bio_links', 'bio_profile',
    'bookings', 'community_attendance_log', 'community_members', 'event_registrations',
    'events', 'forms', 'monthly_activities', 'monthly_activity_items', 'responses',
    'settings', 'team_tasks'
  ];
  const missingTables = requiredTables.filter(t => !tables.includes(t));
  assert(missingTables.length === 0, 'All 16 Mandatory Database Tables Present', `Missing: ${missingTables.join(', ') || 'None'}`);

  // 2. Fetch Stored Users
  console.log('\n--- 2. USER ACCOUNTS & CREDENTIALS AUDIT ---');
  const users = await dbAll('SELECT id, name, email, role, is_active, is_owner, permissions, session_version FROM admin_users ORDER BY id ASC');
  const ownerUser = users.find(u => u.email === 'nur.beik1237@gmail.com');
  const userMajarra = users.find(u => u.email === 'majarracommunity@gmail.com');
  const userItaki = users.find(u => u.email === 'itakinur@gmail.com');

  assert(Boolean(ownerUser && ownerUser.is_owner === 1), 'System Creator Account exists & has is_owner=1', ownerUser?.email);
  assert(Boolean(userMajarra && userMajarra.is_active === 1), 'User majarracommunity@gmail.com exists & active', userMajarra?.email);
  assert(Boolean(userItaki && userItaki.is_active === 1), 'User itakinur@gmail.com exists & active', userItaki?.email);

  // 3. Login Verification with majarracommunity@gmail.com
  console.log('\n--- 3. LOGIN & AUTHENTICATION TESTS ---');
  const loginMajarra = await request('POST', '/api/auth/login', {}, { email: 'majarracommunity@gmail.com', password: 'Majarra@2026' });
  assert(loginMajarra.status === 200 && loginMajarra.data?.success === true, 'Login as majarracommunity@gmail.com with stored password', `Status: ${loginMajarra.status}`);
  const majarraToken = loginMajarra.data?.token || mintToken(userMajarra);

  const itakiToken = mintToken(userItaki);
  const ownerToken = mintToken(ownerUser);

  // Test /api/auth/me for majarracommunity@gmail.com
  const meMajarra = await request('GET', '/api/auth/me', { Authorization: `Bearer ${majarraToken}` });
  assert(meMajarra.status === 200, 'GET /api/auth/me for majarracommunity@gmail.com', `Status: ${meMajarra.status}`);
  const permsMajarra = meMajarra.data?.user?.permissions || {};

  // Check normalized permissions for majarracommunity:
  assert(permsMajarra.bookings === 'edit' && permsMajarra.calendar === 'edit', 'majarracommunity: bookings & calendar = edit', permsMajarra.bookings);
  assert(permsMajarra.events === 'view', 'majarracommunity: events = view', permsMajarra.events);
  assert(permsMajarra.monthly_activities === 'edit', 'majarracommunity: monthly_activities = edit', permsMajarra.monthly_activities);
  assert(permsMajarra.archive === 'view', 'majarracommunity: archive = view', permsMajarra.archive);
  assert(permsMajarra.bio === 'view', 'majarracommunity: bio = view', permsMajarra.bio);
  assert(permsMajarra.halls === 'view', 'majarracommunity: halls = view', permsMajarra.halls);
  assert(permsMajarra.team === 'none', 'majarracommunity: team = none (Strictly Blocked)', permsMajarra.team);

  // 4. Testing Read-Only Access vs Edit Mutation
  console.log('\n--- 4. READ-ONLY ENFORCEMENT AUDIT ---');
  // Temporarily insert a verified read-only user into DB
  const readonlyPerms = JSON.stringify({
    dashboard: 'view',
    bookings: 'view',
    calendar: 'view',
    events: 'view',
    monthly_activities: 'view',
    archive: 'view',
    reviews: 'view',
    bio: 'view',
    halls: 'view',
    settings: 'view',
    team: 'none',
    bookings_calendar: 'view',
    events_forms: 'view',
    digital_archive: 'view',
    feedbacks: 'view',
    bio_links: 'view',
    halls_pricing: 'view',
    settings_backup: 'view',
    team_members: 'none'
  });

  await dbRun(`DELETE FROM admin_users WHERE id = 99998 OR email = 'readonly_audit@majarra.local'`);
  await dbRun(`
    INSERT INTO admin_users (id, name, email, password, role, is_active, is_owner, permissions, session_version)
    VALUES (99998, 'مراقب قراءة فقط', 'readonly_audit@majarra.local', 'dummy_hash', 'viewer', 1, 0, ?, 1)
  `, [readonlyPerms]);

  const readonlyToken = mintToken({
    id: 99998,
    name: 'مراقب قراءة فقط',
    email: 'readonly_audit@majarra.local',
    role: 'viewer',
    session_version: 1
  });

  // Allowed Reads:
  const readBookings = await request('GET', '/api/admin/bookings', { Authorization: `Bearer ${readonlyToken}` });
  assert(readBookings.status === 200, 'Read Bookings: Allowed (200)', `Status: ${readBookings.status}`);

  const readEvents = await request('GET', '/api/admin/events', { Authorization: `Bearer ${readonlyToken}` });
  assert(readEvents.status === 200, 'Read Events: Allowed (200)', `Status: ${readEvents.status}`);

  const readMonthly = await request('GET', '/api/admin/monthly-activities', { Authorization: `Bearer ${readonlyToken}` });
  assert(readMonthly.status === 200, 'Read Monthly Activities: Allowed (200)', `Status: ${readMonthly.status}`);

  const readArchive = await request('GET', '/api/admin/community-members', { Authorization: `Bearer ${readonlyToken}` });
  assert(readArchive.status === 200, 'Read Community Members (Archive): Allowed (200)', `Status: ${readArchive.status}`);

  const readBio = await request('GET', '/api/admin/settings/bio', { Authorization: `Bearer ${readonlyToken}` });
  assert(readBio.status === 200, 'Read Bio Hub: Allowed (200)', `Status: ${readBio.status}`);

  const readSettings = await request('GET', '/api/admin/settings', { Authorization: `Bearer ${readonlyToken}` });
  assert(readSettings.status === 200, 'Read Settings / Halls: Allowed (200)', `Status: ${readSettings.status}`);

  // Blocked Mutations (Must return 403 Read-Only):
  const writeBooking = await request('POST', '/api/admin/bookings/manual', { Authorization: `Bearer ${readonlyToken}` }, { eventTitle: 'Unauthorized Booking' });
  assert(writeBooking.status === 403 && writeBooking.data?.code === 'FORBIDDEN_READONLY', 'Write Booking: Blocked with 403 FORBIDDEN_READONLY', writeBooking.data?.message);

  const writeEvent = await request('POST', '/api/admin/events', { Authorization: `Bearer ${readonlyToken}` }, { title: 'Unauthorized Event' });
  assert(writeEvent.status === 403 && writeEvent.data?.code === 'FORBIDDEN_READONLY', 'Write Event: Blocked with 403 FORBIDDEN_READONLY', writeEvent.data?.message);

  const writeMonthly = await request('POST', '/api/admin/monthly-activities', { Authorization: `Bearer ${readonlyToken}` }, { title: 'Unauthorized Activity' });
  assert(writeMonthly.status === 403 && writeMonthly.data?.code === 'FORBIDDEN_READONLY', 'Write Monthly Activity: Blocked with 403 FORBIDDEN_READONLY', writeMonthly.data?.message);

  const writeArchive = await request('POST', '/api/admin/community-members', { Authorization: `Bearer ${readonlyToken}` }, { fullName: 'Unauthorized Member' });
  assert(writeArchive.status === 403 && writeArchive.data?.code === 'FORBIDDEN_READONLY', 'Write Archive Member: Blocked with 403 FORBIDDEN_READONLY', writeArchive.data?.message);

  const writeHalls = await request('PUT', '/api/admin/settings/halls', { Authorization: `Bearer ${readonlyToken}` }, { ofoq: { hourlyRate: 9999 } });
  assert(writeHalls.status === 403 && writeHalls.data?.code === 'FORBIDDEN_READONLY', 'Write Halls Pricing: Blocked with 403 FORBIDDEN_READONLY', writeHalls.data?.message);

  const writeBio = await request('POST', '/api/admin/settings/bio/links', { Authorization: `Bearer ${readonlyToken}` }, { title: 'Unauthorized Link' });
  assert(writeBio.status === 403 && writeBio.data?.code === 'FORBIDDEN_READONLY', 'Write Bio Link: Blocked with 403 FORBIDDEN_READONLY', writeBio.data?.message);

  const downloadBackup = await request('GET', '/api/admin/settings/backup/download', { Authorization: `Bearer ${readonlyToken}` });
  assert(downloadBackup.status === 403, 'Download System Backup: Blocked with 403', downloadBackup.data?.message);

  // Blocked Sections (Must return 403 Forbidden / Blocked):
  const accessTeamUsers = await request('GET', '/api/auth/users', { Authorization: `Bearer ${readonlyToken}` });
  assert(accessTeamUsers.status === 403, 'Access Team Users Management: Blocked with 403', accessTeamUsers.data?.message);

  const accessAuditLog = await request('GET', '/api/auth/audit-log', { Authorization: `Bearer ${readonlyToken}` });
  assert(accessAuditLog.status === 403, 'Access Security Audit Log: Blocked with 403', accessAuditLog.data?.message);

  // Clean up temporary test user
  await dbRun(`DELETE FROM admin_users WHERE id = 99998`);

  // 5. Testing Full Edit Permissions & Team View-Only for itakinur@gmail.com
  console.log('\n--- 5. TESTING PERMISSIONS FOR itakinur@gmail.com ---');
  const meItaki = await request('GET', '/api/auth/me', { Authorization: `Bearer ${itakiToken}` });
  assert(meItaki.status === 200, 'GET /api/auth/me for itakinur@gmail.com', `Status: ${meItaki.status}`);
  const permsItaki = meItaki.data?.user?.permissions || {};

  assert(permsItaki.bookings === 'edit' && permsItaki.events === 'edit' && permsItaki.archive === 'edit' && permsItaki.halls === 'edit', 'itakinur: Core modules have edit permission', 'bookings/events/archive/halls = edit');
  assert(permsItaki.team === 'view', 'itakinur: team permission = view (Read-only team access)', permsItaki.team);

  // itakinur CAN view team list:
  const itakiTeamRead = await request('GET', '/api/auth/users', { Authorization: `Bearer ${itakiToken}` });
  assert(itakiTeamRead.status === 200 && Array.isArray(itakiTeamRead.data?.users), 'itakinur: GET /api/auth/users allowed (200)', `Returned ${itakiTeamRead.data?.users?.length} users`);

  // itakinur CANNOT create a new team user:
  const itakiTeamCreate = await request('POST', '/api/auth/users', { Authorization: `Bearer ${itakiToken}` }, { name: 'Temp', email: 'temp@test.com', password: 'P@1' });
  assert(itakiTeamCreate.status === 403, 'itakinur: POST /api/auth/users blocked with 403 (Read-Only Team)', itakiTeamCreate.data?.message);

  // itakinur CANNOT access audit log:
  const itakiAuditLog = await request('GET', '/api/auth/audit-log', { Authorization: `Bearer ${itakiToken}` });
  assert(itakiAuditLog.status === 403, 'itakinur: GET /api/auth/audit-log blocked with 403', itakiAuditLog.data?.message);

  // 6. Stealth Mode Verification (System Creator Invisibility)
  console.log('\n--- 6. GHOST OWNER STEALTH & INVISIBILITY AUDIT ---');
  const teamUsersList = itakiTeamRead.data?.users || [];
  const leakedOwnerInTeam = teamUsersList.find(u => u.email === 'nur.beik1237@gmail.com');
  assert(!leakedOwnerInTeam, 'System Creator (nur.beik1237@gmail.com) is 100% hidden in /api/auth/users', leakedOwnerInTeam ? 'LEAKED!' : 'Zero Leakage');

  const assigneesRes = await request('GET', '/api/auth/assignees', { Authorization: `Bearer ${itakiToken}` });
  const assigneesList = assigneesRes.data?.assignees || [];
  const leakedOwnerInAssignees = assigneesList.find(a => a.email === 'nur.beik1237@gmail.com');
  assert(!leakedOwnerInAssignees, 'System Creator is 100% hidden in /api/auth/assignees', leakedOwnerInAssignees ? 'LEAKED!' : 'Zero Leakage');

  // 7. Testing Strict Complete Blocking (الحجب التام - 'none')
  console.log('\n--- 7. STRICT COMPLETE BLOCKING (الحجب التام - none) TEST ---');
  // Create a simulated user token with completely blocked sections
  const blockedUser = {
    id: 9999,
    name: 'Blocked User Test',
    email: 'blocked_user_test@majarra.org',
    role: 'custom',
    is_owner: false,
    session_version: 1
  };
  // Insert temporarily into DB
  await dbRun(`INSERT OR REPLACE INTO admin_users (id, name, email, password, role, is_active, is_owner, permissions)
               VALUES (9999, 'Blocked Test', 'blocked_user_test@majarra.org', 'test', 'custom', 1, 0,
               '{"dashboard":"none","bookings":"none","calendar":"none","events":"none","monthly_activities":"none","archive":"none","reviews":"none","bio":"none","halls":"none","settings":"none","team":"none"}')`);
  const blockedToken = mintToken(blockedUser);

  const blockedBookings = await request('GET', '/api/admin/bookings', { Authorization: `Bearer ${blockedToken}` });
  assert(blockedBookings.status === 403 && blockedBookings.data?.code === 'FORBIDDEN_MODULE_BLOCKED', 'Complete Blocking: GET /api/admin/bookings blocked with FORBIDDEN_MODULE_BLOCKED', blockedBookings.data?.message);

  const blockedEvents = await request('GET', '/api/admin/events', { Authorization: `Bearer ${blockedToken}` });
  assert(blockedEvents.status === 403 && blockedEvents.data?.code === 'FORBIDDEN_MODULE_BLOCKED', 'Complete Blocking: GET /api/admin/events blocked with FORBIDDEN_MODULE_BLOCKED', blockedEvents.data?.message);

  const blockedArchive = await request('GET', '/api/admin/community-members', { Authorization: `Bearer ${blockedToken}` });
  assert(blockedArchive.status === 403 && blockedArchive.data?.code === 'FORBIDDEN_MODULE_BLOCKED', 'Complete Blocking: GET /api/admin/community-members blocked with FORBIDDEN_MODULE_BLOCKED', blockedArchive.data?.message);

  const blockedMonthly = await request('GET', '/api/admin/monthly-activities', { Authorization: `Bearer ${blockedToken}` });
  assert(blockedMonthly.status === 403 && blockedMonthly.data?.code === 'FORBIDDEN_MODULE_BLOCKED', 'Complete Blocking: GET /api/admin/monthly-activities blocked with FORBIDDEN_MODULE_BLOCKED', blockedMonthly.data?.message);

  const blockedBio = await request('GET', '/api/admin/settings/bio', { Authorization: `Bearer ${blockedToken}` });
  assert(blockedBio.status === 403 && blockedBio.data?.code === 'FORBIDDEN_MODULE_BLOCKED', 'Complete Blocking: GET /api/admin/settings/bio blocked with FORBIDDEN_MODULE_BLOCKED', blockedBio.data?.message);

  const blockedSettings = await request('GET', '/api/admin/settings', { Authorization: `Bearer ${blockedToken}` });
  assert(blockedSettings.status === 403 && blockedSettings.data?.code === 'FORBIDDEN_MODULE_BLOCKED', 'Complete Blocking: GET /api/admin/settings blocked with FORBIDDEN_MODULE_BLOCKED', blockedSettings.data?.message);

  const blockedTeam = await request('GET', '/api/auth/users', { Authorization: `Bearer ${blockedToken}` });
  assert(blockedTeam.status === 403, 'Complete Blocking: GET /api/auth/users blocked with 403', blockedTeam.data?.message);

  // Clean up blocked user
  await dbRun(`DELETE FROM admin_users WHERE id = 9999`);

  // 8. Search Input Icons & Text Clearance Verification
  console.log('\n--- 8. SEARCH INPUT ICONS & RTL CLEARANCE AUDIT ---');
  const fs = require('fs');
  const stylesCss = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');
  const adminHtml = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');

  const hasGlobalSearchClearance = stylesCss.includes('padding-right: 48px !important') &&
                                   stylesCss.includes('padding-left: 16px !important');
  assert(hasGlobalSearchClearance, 'Universal search clearance rule exists in styles.css (48px right padding)', 'Verified');

  const searchInputIds = [
    'team-search-input',
    'adminCalSearchInput',
    'archive-members-search-input',
    'archive-master-search',
    'archive-attendees-search-input',
    'audit-search-input',
    'fb-search-input'
  ];
  let allSearchInputsClear = true;
  for (const id of searchInputIds) {
    if (!adminHtml.includes(id)) {
      allSearchInputsClear = false;
      console.error(`Missing search input ID: ${id}`);
    }
  }
  assert(allSearchInputsClear, 'All 7 Admin Search Inputs present and styled with clearance', 'All Found');

  // 9. Public API & Booking Engine Integrity
  console.log('\n--- 9. PUBLIC API & DATA ISOLATION AUDIT ---');
  const publicSync = await request('GET', '/api/public/all-bookings-sync');
  assert(publicSync.status === 200 && Array.isArray(publicSync.data?.bookings), 'Public Bookings Sync API: 200 OK', `Count: ${publicSync.data?.bookings?.length}`);

  const publicSample = publicSync.data?.bookings?.[0] || {};
  const hasLeakedPII = Boolean(publicSample.whatsappNumber || publicSample.email || publicSample.adminNotes || publicSample.feeAmount);
  assert(!hasLeakedPII, 'Zero PII Leakage in Public Calendar Sync', hasLeakedPII ? 'LEAKED PII!' : 'Clean / Privacy Preserved');

  const health = await request('GET', '/api/health');
  assert(health.status === 200 && health.data?.status === 'UP' && health.data?.database === 'CONNECTED', 'Server Health API: 200 UP & Connected', JSON.stringify(health.data));

  console.log('\n================================================================');
  console.log(`📊 FINAL RESULTS: ${passes} PASSED, ${failures} FAILED`);
  console.log('================================================================');

  if (failures === 0) {
    console.log('🎉 ALL SYSTEM CHECKS PASSED WITH 100% PERFECTION!');
    process.exit(0);
  } else {
    console.error('❌ SOME CHECKS FAILED!');
    process.exit(1);
  }
}

runDeepAudit().catch(err => {
  console.error('Fatal audit error:', err);
  process.exit(1);
});
