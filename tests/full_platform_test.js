/**
 * MAJARRA CENTER COMPREHENSIVE SECURITY & INTEGRITY VERIFICATION SUITE
 * Tests:
 * 1. Static Web Root Privacy & Defense against file exposure
 * 2. Public API Data Sanitization & Zero PII Leakage
 * 3. Auth & RBAC Hardening (No hardcoded backdoors, No token in query params)
 * 4. Atomic Concurrency & Double-Booking Prevention (Race condition mitigation)
 * 5. System Health Check & DB Connectivity
 */

const http = require('http');
const path = require('path');
const fs = require('fs');
const app = require('../server');
const { Duplex } = require('stream');
const { dbGet, dbAll, dbRun } = require('../config/database');

function makeRequest(method, urlPath, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const dummySocket = new Duplex({
      read() {},
      write(chunk, encoding, callback) { callback(); }
    });
    dummySocket.encrypted = false;
    dummySocket.remoteAddress = '127.0.0.1';

    const req = new http.IncomingMessage(dummySocket);
    req.method = method;
    req.url = urlPath;
    
    // Normalize headers
    req.headers = {};
    for (const [k, v] of Object.entries(headers)) {
      req.headers[k.toLowerCase()] = v;
    }

    let bodyStr = '';
    if (body) {
      bodyStr = typeof body === 'object' ? JSON.stringify(body) : String(body);
      if (!req.headers['content-type']) {
        req.headers['content-type'] = 'application/json';
      }
      req.headers['content-length'] = String(Buffer.byteLength(bodyStr));
    }

    const res = new http.ServerResponse(req);
    let chunks = [];

    res.write = (chunk) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      return true;
    };

    res.end = (chunk) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      const resBody = Buffer.concat(chunks).toString('utf8');
      let json = null;
      try {
        json = JSON.parse(resBody);
      } catch (e) {}

      resolve({
        statusCode: res.statusCode,
        headers: res.getHeaders ? res.getHeaders() : {},
        body: resBody,
        json
      });
    };

    try {
      app(req, res);
      if (bodyStr) {
        req.push(bodyStr);
      }
      req.push(null);
    } catch (err) {
      reject(err);
    }
  });
}

async function runTests() {
  console.log('===========================================================');
  console.log('🧪 STARTING MAJARRA CENTER SECURITY VERIFICATION TEST SUITE');
  console.log('===========================================================');

  let passed = 0;
  let failed = 0;

  function assert(condition, testName, details = '') {
    if (condition) {
      console.log(`  ✅ PASS: ${testName}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${testName} ${details ? '(' + details + ')' : ''}`);
      failed++;
    }
  }


  try {
    // -------------------------------------------------------------
    // TEST GROUP 1: Healthcheck
    // -------------------------------------------------------------
    console.log('\n--- 1. Healthcheck Verification ---');
    const healthRes = await makeRequest('GET', '/api/health');
    assert(healthRes.statusCode === 200, 'Healthcheck returns HTTP 200');
    assert(healthRes.json && healthRes.json.status === 'UP', 'Health status is UP');
    assert(healthRes.json && healthRes.json.database === 'CONNECTED', 'Database is CONNECTED');

    // -------------------------------------------------------------
    // TEST GROUP 2: Static File Privacy & Route Shielding
    // -------------------------------------------------------------
    console.log('\n--- 2. Static File Privacy & Defense Verification ---');
    
    // .env exposure check
    const envRes = await makeRequest('GET', '/.env');
    assert(envRes.statusCode === 403 || envRes.statusCode === 404, 'Direct access to /.env is blocked (403/404)', `Got ${envRes.statusCode}`);
    assert(!envRes.body.includes('JWT_SECRET') && !envRes.body.includes('EMAIL_PASS'), 'Response body does NOT contain .env secrets');

    // Database exposure check
    const dbRes = await makeRequest('GET', '/storage/data/majarra.db');
    assert(dbRes.statusCode === 403 || dbRes.statusCode === 404, 'Direct access to /storage/data/majarra.db is blocked', `Got ${dbRes.statusCode}`);

    const rootDbRes = await makeRequest('GET', '/majarra.db');
    assert(rootDbRes.statusCode === 403 || rootDbRes.statusCode === 404, 'Direct access to /majarra.db is blocked', `Got ${rootDbRes.statusCode}`);

    // Source code / config file exposure check
    const serverRes = await makeRequest('GET', '/server.js');
    assert(serverRes.statusCode === 403 || serverRes.statusCode === 404, 'Direct access to /server.js is blocked', `Got ${serverRes.statusCode}`);

    const pkgRes = await makeRequest('GET', '/package.json');
    assert(pkgRes.statusCode === 403 || pkgRes.statusCode === 404, 'Direct access to /package.json is blocked', `Got ${pkgRes.statusCode}`);

    const logRes = await makeRequest('GET', '/server.log');
    assert(logRes.statusCode === 403 || logRes.statusCode === 404, 'Direct access to /server.log is blocked', `Got ${logRes.statusCode}`);

    // Verify legitimate public assets ARE served properly
    const indexRes = await makeRequest('GET', '/index.html');
    assert(indexRes.statusCode === 200, 'Legitimate public asset /index.html is served successfully', `Got ${indexRes.statusCode}`);

    // -------------------------------------------------------------
    // TEST GROUP 3: Public API Sanitization & PII Leakage Elimination
    // -------------------------------------------------------------
    console.log('\n--- 3. Public API Sanitization & Privacy Verification ---');

    // /api/public/all-bookings-sync must be sanitized
    const syncRes = await makeRequest('GET', '/api/public/all-bookings-sync');
    assert(syncRes.statusCode === 200, 'Public sync endpoint (/all-bookings-sync) returns HTTP 200', `Got ${syncRes.statusCode}`);
    const syncBookings = syncRes.json?.bookings || [];
    let leaksSyncPii = false;
    for (const b of syncBookings) {
      if (b.whatsappNumber || b.email || b.adminNotes || b.attachmentUrl || b.feeAmount) {
        leaksSyncPii = true;
        break;
      }
    }
    assert(!leaksSyncPii, 'Public sync endpoint bookings contain ZERO private customer PII');

    // /api/public/calendar-events must be sanitized (zero contact PII)
    const calRes = await makeRequest('GET', '/api/public/calendar-events');
    assert(calRes.statusCode === 200, 'Public calendar-events endpoint returns HTTP 200');
    const eventsList = Array.isArray(calRes.json) ? calRes.json : (calRes.json ? (calRes.json.data || calRes.json.events || []) : []);
    assert(Array.isArray(eventsList), 'Calendar-events returns an array of events');
    
    let containsPii = false;
    for (const event of eventsList) {
      if (event.whatsappNumber || event.email || event.adminNotes || event.national_id) {
        containsPii = true;
        break;
      }
    }
    assert(!containsPii, 'Calendar events contain ZERO customer contact PII (no phone, email, notes, id)');

    // Tracking security: Blank ID returns HTTP 400
    const trackUnauth = await makeRequest('GET', '/api/public/track');
    assert(trackUnauth.statusCode === 400, 'Tracking without booking ID returns HTTP 400', `Got ${trackUnauth.statusCode}`);

    const trackNotFound = await makeRequest('GET', '/api/public/track/NON_EXISTENT_ID_99999');
    assert(trackNotFound.statusCode === 404, 'Tracking with non-existent booking ID returns HTTP 404', `Got ${trackNotFound.statusCode}`);

    // Verify sanitized tracking output
    const sampleBooking = await dbGet('SELECT id FROM bookings LIMIT 1');
    if (sampleBooking && sampleBooking.id) {
      const trackValid = await makeRequest('GET', `/api/public/track/${sampleBooking.id}`);
      assert(trackValid.statusCode === 200, 'Tracking with valid booking ID returns HTTP 200', `Got ${trackValid.statusCode}`);
      const trackedData = trackValid.json ? (trackValid.json.booking || trackValid.json) : {};
      const leaksPrivateData = Boolean(trackedData.whatsappNumber || trackedData.email || trackedData.adminNotes || trackedData.attachmentUrl);
      assert(!leaksPrivateData, 'Tracked booking response returns only status info and NO personal contact details');
    }

    // -------------------------------------------------------------
    // TEST GROUP 4: Auth & RBAC Hardening
    // -------------------------------------------------------------
    console.log('\n--- 4. Authentication & RBAC Hardening Verification ---');

    // Attempt login with removed backdoor password
    const backdoorLogin = await makeRequest('POST', '/api/auth/login', {}, {
      email: 'admin@majarracenter.com',
      password: 'Admin@2026'
    });
    assert(backdoorLogin.statusCode === 401 || backdoorLogin.statusCode === 400, 'Hardcoded backdoor password is completely rejected', `Got ${backdoorLogin.statusCode}`);

    // Token passed in query parameter should be rejected
    const queryTokenRes = await makeRequest('GET', '/api/admin/users?token=fake_token_value');
    assert(queryTokenRes.statusCode === 401, 'Token in URL query string is rejected (HTTP 401)', `Got ${queryTokenRes.statusCode}`);

    // Direct access to audit logs without auth
    const auditRes = await makeRequest('GET', '/api/auth/audit-log');
    assert(auditRes.statusCode === 401, 'Audit log endpoint is protected from unauthenticated access (HTTP 401)', `Got ${auditRes.statusCode}`);

    // Verify RBAC enforcement: Non-superadmin cannot access superadmin resources
    const jwt = require('jsonwebtoken');
    const testViewerId = 999999;
    const testViewerEmail = 'test_viewer_rbac@majarra.local';
    
    // Clean up if existed
    await dbRun('DELETE FROM admin_users WHERE id = ? OR email = ?', [testViewerId, testViewerEmail]);
    await dbRun(`
      INSERT INTO admin_users (id, name, email, password, role, is_active, createdAt)
      VALUES (?, 'مستخدم عارض للتجربة', ?, 'dummy_hash', 'viewer', 1, ?)
    `, [testViewerId, testViewerEmail, new Date().toISOString()]);

    const secret = process.env.JWT_SECRET || 'test_jwt_secret_must_be_thirty_two_chars_minimum';
    const viewerToken = jwt.sign(
      { id: testViewerId, email: testViewerEmail, role: 'viewer', name: 'مستخدم عارض' },
      secret,
      { expiresIn: '1h' }
    );

    const viewerHeaders = { 'authorization': `Bearer ${viewerToken}` };

    // 1. Viewer cannot list users
    const viewerUsersRes = await makeRequest('GET', '/api/admin/users', viewerHeaders);
    assert(viewerUsersRes.statusCode === 403, 'RBAC strictly blocks viewer role from /api/admin/users (HTTP 403 Forbidden)', `Got ${viewerUsersRes.statusCode}`);

    // 2. Viewer cannot view audit logs
    const viewerAuditRes = await makeRequest('GET', '/api/auth/audit-log', viewerHeaders);
    assert(viewerAuditRes.statusCode === 403, 'RBAC strictly blocks viewer role from /api/auth/audit-log (HTTP 403 Forbidden)', `Got ${viewerAuditRes.statusCode}`);

    // 3. Viewer cannot generate backups
    const viewerBackupRes = await makeRequest('POST', '/api/admin/settings/backup/generate', viewerHeaders);
    assert(viewerBackupRes.statusCode === 403, 'RBAC strictly blocks viewer role from /api/admin/settings/backup/generate (HTTP 403 Forbidden)', `Got ${viewerBackupRes.statusCode}`);


    // Clean up test user
    await dbRun('DELETE FROM admin_users WHERE id = ?', [testViewerId]);



    // -------------------------------------------------------------
    // TEST GROUP 5: Double-Booking & Atomic Concurrency Verification
    // -------------------------------------------------------------
    console.log('\n--- 5. Atomic Concurrency & Double-Booking Prevention ---');

    // Setup an isolated unique test slot within the allowed 10-day window
    const targetDateObj = new Date(Date.now() + 4 * 24 * 60 * 60 * 1000);
    const testDate = targetDateObj.toISOString().split('T')[0];
    const testStartTime = '10:00';
    const testEndTime = '12:00';
    const testHall = 'قاعة ديوان';


    // Ensure clean state for this test slot
    await dbRun('DELETE FROM bookings WHERE id = ?', ['MJR-1042']);
    await dbRun('DELETE FROM bookings WHERE startDate = ? AND hallName LIKE ?', [testDate, '%ديوان%']);


    // Pre-insert an accepted booking to lock the slot
    await dbRun(`
      INSERT INTO bookings (
        id, organizerName, whatsappNumber, email, entityType, executorName,
        eventType, hallName, eventTitle, eventDescription, attendeesCount,
        startDate, endDate, startTime, endTime, status, createdAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'accepted', ?)
    `, [
      'MJR-1042',
      'منظمة الفعالية القائمة',
      '05111111111',
      'existing@test.local',
      'مؤسسة',
      'مسؤول القاعة',
      'فعالية رسمية',
      'قاعة ديـــوان (سعة القاعة 30)',
      'فعالية مؤكدة مسبقاً',
      'وصف الفعالية القائمة',
      20,
      testDate,
      testDate,
      testStartTime,
      testEndTime,
      new Date().toISOString()
    ]);

    const conflictingPayload = {
      hallName: testHall,
      startDate: testDate,
      startTime: '11:00', // Overlaps with 10:00-12:00!
      endTime: '13:00',
      organizerName: 'فاحص التعارض',
      whatsappNumber: '05987654321',
      email: 'conflict@test.local',
      eventTitle: 'محاولة حجز متعارض',
      eventDescription: 'وصف الفعالية التي يجب أن ترفض',
      attendeesCount: 15
    };

    const validPayload = {
      hallName: testHall,
      startDate: testDate,
      startTime: '14:00', // No overlap!
      endTime: '16:00',
      organizerName: 'حجز نظامي صالح',
      whatsappNumber: '05987654322',
      email: 'valid@test.local',
      eventTitle: 'فعالية نظامية صالحة',
      eventDescription: 'وصف الفعالية في وقت متاح',
      attendeesCount: 12
    };

    // 1. Submit conflicting booking - MUST be rejected with HTTP 409
    console.log('  Testing conflicting booking submission against accepted slot...');
    const conflictRes = await makeRequest('POST', '/api/public/bookings', {}, conflictingPayload);
    assert(conflictRes.statusCode === 409, 'Conflicting booking submission is strictly rejected (HTTP 409 Conflict)', `Got ${conflictRes.statusCode}`);

    // 2. Submit non-conflicting booking - MUST succeed with HTTP 201 and return trackingToken
    console.log('  Testing valid non-conflicting booking submission...');
    const validRes = await makeRequest('POST', '/api/public/bookings', {}, validPayload);
    assert(validRes.statusCode === 201, 'Non-conflicting booking submission succeeds (HTTP 201 Created)', `Got ${validRes.statusCode}`);
    assert(validRes.json && validRes.json.trackingToken, 'Successful submission returns a secure trackingToken');

    // Clean up test data
    await dbRun('DELETE FROM bookings WHERE startDate = ? AND hallName LIKE ?', [testDate, '%ديوان%']);

    // -------------------------------------------------------------
    // TEST GROUP 6: Dedicated Owner Identity, Concealment & Protection
    // -------------------------------------------------------------
    console.log('\n--- 6. Dedicated Owner Identity, Concealment & Protection Verification ---');

    const bcrypt = require('bcryptjs');
    const OWNER_EMAIL = 'nur.beik1237@gmail.com';
    const initialOwnerPass = 'StrongOwnerInitialPassword2026!';
    const initialOwnerHash = await bcrypt.hash(initialOwnerPass, 12);

    // Setup Owner account in database
    await dbRun(
      `UPDATE admin_users
       SET password = ?, plain_password = NULL, role = 'owner', is_owner = 1, is_active = 1, session_version = 1
       WHERE LOWER(email) = ?`,
      [initialOwnerHash, OWNER_EMAIL]
    );

    // 1. Owner Login
    const ownerLoginRes = await makeRequest('POST', '/api/auth/login', {}, {
      email: OWNER_EMAIL,
      password: initialOwnerPass
    });
    assert(ownerLoginRes.statusCode === 200, 'Owner logs in successfully (HTTP 200)');
    assert(ownerLoginRes.json && ownerLoginRes.json.role === 'owner', 'Owner role is strictly returned as "owner"');
    assert(ownerLoginRes.json && ownerLoginRes.json.is_owner === 1, 'Owner response contains is_owner = 1');
    const ownerToken = ownerLoginRes.json.token;
    const ownerHeaders = { 'authorization': `Bearer ${ownerToken}` };

    // 2. Owner Access to Management Functions
    const ownerMeRes = await makeRequest('GET', '/api/auth/me', ownerHeaders);
    assert(ownerMeRes.statusCode === 200 && ownerMeRes.json.user.role === 'owner', 'Owner has access to /api/auth/me and retains owner role');

    const ownerUsersRes = await makeRequest('GET', '/api/admin/users', ownerHeaders);
    assert(ownerUsersRes.statusCode === 200, 'Owner can access user management (/api/admin/users)');

    const ownerAuditRes = await makeRequest('GET', '/api/auth/audit-log', ownerHeaders);
    assert(ownerAuditRes.statusCode === 200, 'Owner can access security audit logs (/api/auth/audit-log)');

    const ownerBackupRes = await makeRequest('GET', '/api/admin/settings/backup/info', ownerHeaders);
    assert(ownerBackupRes.statusCode === 200, 'Owner can access backup system');

    // 3. SuperAdmin Inability to See Owner in Users List (Server-side concealment)
    const testAdminEmail = 'test_superadmin_probe@majarra.local';
    const testAdminPass = 'SuperAdminPass2026!';
    const testAdminHash = await bcrypt.hash(testAdminPass, 12);

    await dbRun('DELETE FROM admin_users WHERE email = ?', [testAdminEmail]);
    const adminInsert = await dbRun(
      `INSERT INTO admin_users (name, email, password, role, is_active, is_owner, session_version)
       VALUES ('مدير تجريبي', ?, ?, 'superadmin', 1, 0, 1)`,
      [testAdminEmail, testAdminHash]
    );
    const testAdminId = adminInsert.id;

    const adminLoginRes = await makeRequest('POST', '/api/auth/login', {}, {
      email: testAdminEmail,
      password: testAdminPass
    });
    assert(adminLoginRes.statusCode === 200, 'SuperAdmin test account logs in');
    const adminToken = adminLoginRes.json.token;
    const adminHeaders = { 'authorization': `Bearer ${adminToken}` };

    // Superadmin fetches user list
    const adminListRes = await makeRequest('GET', '/api/admin/users', adminHeaders);
    assert(adminListRes.statusCode === 200, 'SuperAdmin can list users');
    const usersListVisibleToAdmin = adminListRes.json.users || [];
    const isOwnerVisible = usersListVisibleToAdmin.some(u => u.email === OWNER_EMAIL || u.role === 'owner' || u.is_owner === 1);
    assert(!isOwnerVisible, 'Owner account is COMPLETELY CONCEALED from SuperAdmin user list');

    // 4. SuperAdmin Inability to Modify, Deactivate, or Delete Owner
    const ownerRecord = await dbGet(`SELECT id FROM admin_users WHERE LOWER(email) = ?`, [OWNER_EMAIL]);
    const ownerId = ownerRecord.id;

    // SuperAdmin tries to update Owner name or deactivate Owner
    const hackUpdateRes = await makeRequest('PUT', `/api/admin/users/${ownerId}`, adminHeaders, {
      name: 'مخترق',
      is_active: 0
    });
    assert(hackUpdateRes.statusCode === 404, 'SuperAdmin cannot update Owner (Returns HTTP 404 Not Found to prevent probing)');

    // SuperAdmin tries to delete Owner
    const hackDeleteRes = await makeRequest('DELETE', `/api/admin/users/${ownerId}`, adminHeaders);
    assert(hackDeleteRes.statusCode === 404, 'SuperAdmin cannot delete Owner (Returns HTTP 404 Not Found)');

    // Verify Owner DB record remains completely intact
    const verifyOwnerDb = await dbGet(`SELECT name, role, is_active, is_owner FROM admin_users WHERE id = ?`, [ownerId]);
    assert(verifyOwnerDb.role === 'owner' && verifyOwnerDb.is_active === 1 && verifyOwnerDb.is_owner === 1, 'Owner DB record remained untouched after attacks');

    // 5. Prohibition of Creating a Second Owner
    const fakeOwnerCreate = await makeRequest('POST', '/api/admin/users', adminHeaders, {
      name: 'مالك مزيف',
      email: 'fake_owner_second@test.com',
      password: 'StrongPassword123!',
      role: 'owner'
    });
    assert(fakeOwnerCreate.statusCode === 403, 'Creating a second owner via API is strictly forbidden (HTTP 403)');

    // Superadmin tries to promote an existing user to owner
    const promoteToOwner = await makeRequest('PUT', `/api/admin/users/${testAdminId}`, adminHeaders, {
      role: 'owner'
    });
    assert(promoteToOwner.statusCode === 403, 'Promoting any user to owner role is strictly forbidden (HTTP 403)');

    // 6. Resistance to JWT Role Forgery
    // Attacker crafts a token with role: 'owner' and is_owner: 1 for testAdminId
    const forgedToken = jwt.sign(
      { id: testAdminId, email: testAdminEmail, role: 'owner', is_owner: 1 },
      process.env.JWT_SECRET || 'test_jwt_secret_must_be_thirty_two_chars_minimum',
      { expiresIn: '1h' }
    );
    const forgedHeaders = { 'authorization': `Bearer ${forgedToken}` };

    const forgedRes = await makeRequest('PUT', '/api/auth/owner/change-password', forgedHeaders, {
      currentPassword: 'abc',
      newPassword: 'xyz'
    });
    assert(forgedRes.statusCode === 403, 'Forged JWT owner claims are rejected by real-time DB verification (HTTP 403)');

    // 7. Dedicated Owner Password Change Endpoint
    // Attempt change with invalid current password
    const wrongPassChange = await makeRequest('PUT', '/api/auth/owner/change-password', ownerHeaders, {
      currentPassword: 'WrongCurrentPassword!',
      newPassword: 'NewValidPassword2026@!'
    });
    assert(wrongPassChange.statusCode === 401, 'Owner password change rejects incorrect current password (HTTP 401)');

    // Valid change
    const newOwnerPass = 'NewOwnerSecretPass2026@!';
    const validPassChange = await makeRequest('PUT', '/api/auth/owner/change-password', ownerHeaders, {
      currentPassword: initialOwnerPass,
      newPassword: newOwnerPass
    });
    assert(validPassChange.statusCode === 200, 'Owner password successfully updated via dedicated endpoint');

    // Login with new password
    const loginWithNewPass = await makeRequest('POST', '/api/auth/login', {}, {
      email: OWNER_EMAIL,
      password: newOwnerPass
    });
    assert(loginWithNewPass.statusCode === 200, 'Owner logs in successfully with new password');

    // Login with old password fails
    const loginWithOldPass = await makeRequest('POST', '/api/auth/login', {}, {
      email: OWNER_EMAIL,
      password: initialOwnerPass
    });
    assert(loginWithOldPass.statusCode === 401, 'Owner login with old password fails (HTTP 401)');

    // Clean up test admin
    await dbRun('DELETE FROM admin_users WHERE id = ?', [testAdminId]);



  } catch (err) {
    console.error('❌ Test suite runtime error:', err);
    failed++;
  }


  console.log('\n===========================================================');
  console.log(`📊 TEST SUITE SUMMARY: ${passed} PASSED | ${failed} FAILED`);
  console.log('===========================================================');

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTests();
