const assert = require('assert');
const http = require('http');
const path = require('path');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { dbGet, dbRun, dbAll } = require('../config/database');
const { JWT_SECRET } = require('../middleware/authMiddleware');

const PORT = 3000;
const BASE_URL = `http://127.0.0.1:${PORT}`;

function makeRequest(method, urlPath, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlPath, BASE_URL);
    const reqOptions = {
      method,
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      headers: { ...headers }
    };

    let postData = null;
    if (body) {
      if (typeof body === 'object') {
        postData = JSON.stringify(body);
        reqOptions.headers['Content-Type'] = 'application/json';
      } else {
        postData = body;
      }
      reqOptions.headers['Content-Length'] = Buffer.byteLength(postData);
    }

    const req = http.request(reqOptions, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(data); } catch (e) {}
        resolve({
          status: res.statusCode,
          headers: res.headers,
          data,
          json
        });
      });
    });

    req.on('error', reject);
    if (postData) req.write(postData);
    req.end();
  });
}

async function runSecuritySuite() {
  console.log('🚀 Running Phase 0 Security Verification Test Suite...\n');

  let passed = 0;
  let total = 0;

  async function test(name, fn) {
    total++;
    try {
      await fn();
      console.log(`✅ [PASS] ${name}`);
      passed++;
    } catch (err) {
      console.error(`❌ [FAIL] ${name}:`, err.message);
      throw err;
    }
  }

  // Ensure test admin user exists with must_change_password
  const testEmail = 'sec_audit_user@majarra.center';
  const weakDefaultPw = 'Admin@2026';
  const hashedWeak = bcrypt.hashSync(weakDefaultPw, 10);
  await dbRun(`DELETE FROM admin_users WHERE email = ?`, [testEmail]);
  await dbRun(`
    INSERT INTO admin_users (name, email, password, role, is_active, is_owner, must_change_password)
    VALUES (?, ?, ?, 'admin', 1, 0, 1)
  `, ['Audit Admin', testEmail, hashedWeak]);

  // 1. Default credential login returns must_change_password: true
  await test('1. Login with default credentials returns must_change_password flag', async () => {
    const res = await makeRequest('POST', '/api/auth/login', {}, {
      email: testEmail,
      password: weakDefaultPw
    });
    assert.strictEqual(res.status, 200, `Expected 200 OK, got ${res.status}`);
    assert.strictEqual(res.json.success, true);
    assert.strictEqual(res.json.must_change_password, true, 'must_change_password should be true');
    assert.ok(res.json.token, 'Token should be returned');
  });

  // 2. Protected routes block users who must change password
  let forcedToken = null;
  await test('2. Protected route blocks user with MUST_CHANGE_PASSWORD', async () => {
    const loginRes = await makeRequest('POST', '/api/auth/login', {}, {
      email: testEmail,
      password: weakDefaultPw
    });
    forcedToken = loginRes.json.token;

    const blockRes = await makeRequest('GET', '/api/admin/bookings', {
      'Authorization': `Bearer ${forcedToken}`
    });
    assert.strictEqual(blockRes.status, 403, `Expected 403 Forbidden, got ${blockRes.status}`);
    assert.strictEqual(blockRes.json.code, 'MUST_CHANGE_PASSWORD');
  });

  // 3. Password change rejects weak password
  await test('3. Password change rejects passwords shorter than 12 chars or default', async () => {
    const weakRes = await makeRequest('PUT', '/api/auth/change-password', {
      'Authorization': `Bearer ${forcedToken}`
    }, {
      currentPassword: weakDefaultPw,
      newPassword: 'short'
    });
    assert.strictEqual(weakRes.status, 400);

    const defaultRes = await makeRequest('PUT', '/api/auth/change-password', {
      'Authorization': `Bearer ${forcedToken}`
    }, {
      currentPassword: weakDefaultPw,
      newPassword: 'Majarra@2026'
    });
    assert.strictEqual(defaultRes.status, 400);
  });

  // 4. Password change with strong password succeeds and unblocks user
  const strongNewPw = 'MajarraSecure#2026!Str0ng';
  await test('4. Strong password change succeeds and clears must_change_password flag', async () => {
    const changeRes = await makeRequest('PUT', '/api/auth/change-password', {
      'Authorization': `Bearer ${forcedToken}`
    }, {
      currentPassword: weakDefaultPw,
      newPassword: strongNewPw
    });
    assert.strictEqual(changeRes.status, 200);
    assert.strictEqual(changeRes.json.success, true);

    const userRow = await dbGet(`SELECT must_change_password FROM admin_users WHERE email = ?`, [testEmail]);
    assert.strictEqual(Number(userRow.must_change_password), 0, 'must_change_password in DB should be 0');

    // Re-login with new password
    const reLogin = await makeRequest('POST', '/api/auth/login', {}, {
      email: testEmail,
      password: strongNewPw
    });
    assert.strictEqual(reLogin.status, 200);
    assert.strictEqual(reLogin.json.must_change_password, false);
  });

  // 5. Release package download is strictly blocked
  await test('5. Release package .zip download is strictly blocked (HTTP 403)', async () => {
    const zipRes = await makeRequest('GET', '/majarra-release-ready-code.zip');
    assert.strictEqual(zipRes.status, 403, `Expected 403, got ${zipRes.status}`);

    const dbRes = await makeRequest('GET', '/majarra.db');
    assert.strictEqual(dbRes.status, 403, `Expected 403, got ${dbRes.status}`);

    const envRes = await makeRequest('GET', '/.env');
    assert.strictEqual(envRes.status, 403, `Expected 403, got ${envRes.status}`);
  });

  // 6. Unknown event slug returns 404
  await test('6. Unknown event slug registration returns HTTP 404', async () => {
    const fakeSlugRes = await makeRequest('GET', '/e/non-existent-random-event-slug-999');
    assert.strictEqual(fakeSlugRes.status, 404, `Expected 404, got ${fakeSlugRes.status}`);

    const postFakeRes = await makeRequest('POST', '/api/events/non-existent-random-event-slug-999/register', {}, {
      name: 'Test',
      phone: '05011111111'
    });
    assert.strictEqual(postFakeRes.status, 404, `Expected 404, got ${postFakeRes.status}`);
  });

  // 7. Neutral forgot-password response
  await test('7. Forgot-password returns neutral response for existent and non-existent emails', async () => {
    const existRes = await makeRequest('POST', '/api/auth/forgot-password', {}, {
      email: testEmail
    });
    assert.strictEqual(existRes.status, 200);
    assert.strictEqual(existRes.json.success, true);
    assert.ok(existRes.json.message.includes('إذا كان البريد'));

    const nonExistRes = await makeRequest('POST', '/api/auth/forgot-password', {}, {
      email: 'totally_non_existent_email_404@nowhere.com'
    });
    assert.strictEqual(nonExistRes.status, 200);
    assert.strictEqual(nonExistRes.json.success, true);
    assert.strictEqual(nonExistRes.json.message, existRes.json.message, 'Message must be identical to prevent enumeration');
  });

  // 8. Receipt voucher security
  await test('8. Receipt voucher access requires accepted status and valid receipt_token', async () => {
    const testBookingId = 'SEC-TEST-VOUCHER-01';
    await dbRun(`DELETE FROM bookings WHERE id = ?`, [testBookingId]);
    await dbRun(`
      INSERT INTO bookings (id, organizerName, whatsappNumber, email, entityType, executorName, eventType, hallName, eventTitle, startDate, startTime, endTime, attendeesCount, feeAmount, status, receipt_token)
      VALUES (?, 'Test Org', '05012345678', 'test@majarra.org', 'شركة', 'Test Executor', 'ورشة', 'ofoq', 'Test Event', '2026-12-10', '10:00', '12:00', 10, '700 TL', 'pending', 'secret_token_12345')
    `, [testBookingId]);

    // Pending booking voucher access without admin should be rejected
    const pendingRes = await makeRequest('GET', `/voucher/${testBookingId}?token=secret_token_12345`);
    assert.strictEqual(pendingRes.status, 403, 'Pending booking voucher should return 403');

    // Update to accepted
    await dbRun(`UPDATE bookings SET status = 'accepted' WHERE id = ?`, [testBookingId]);

    // Accepted without token should return 403
    const noTokenRes = await makeRequest('GET', `/voucher/${testBookingId}`);
    assert.strictEqual(noTokenRes.status, 403, 'Missing token should return 403');

    // Accepted with wrong token should return 403
    const wrongTokenRes = await makeRequest('GET', `/voucher/${testBookingId}?token=wrong_token`);
    assert.strictEqual(wrongTokenRes.status, 403, 'Wrong token should return 403');

    // Accepted with correct token should return 200 OK
    const validRes = await makeRequest('GET', `/voucher/${testBookingId}?token=secret_token_12345`);
    assert.strictEqual(validRes.status, 200, `Expected 200 OK, got ${validRes.status}`);

    await dbRun(`DELETE FROM bookings WHERE id = ?`, [testBookingId]);
  });

  // 9. Public settings API strips private notification email
  await test('9. Public settings API strips internal notification emails and sensitive keys', async () => {
    const pubSettingsRes = await makeRequest('GET', '/api/public/settings');
    assert.strictEqual(pubSettingsRes.status, 200);
    assert.strictEqual(pubSettingsRes.json.success, true);

    const forms = pubSettingsRes.json.forms || {};
    if (forms.shareIdea) {
      assert.strictEqual(forms.shareIdea.notificationEmail, undefined, 'notificationEmail must NOT be present in public API');
    }
  });

  // 10. Server-side capacity enforcement
  await test('10. Booking submission rejects attendee count exceeding hall capacity', async () => {
    const validDate = new Date(Date.now() + 2 * 86400000).toISOString().split('T')[0];
    const overCapacityRes = await makeRequest('POST', '/api/public/bookings', {}, {
      organizerName: 'Capacity Tester',
      whatsappNumber: '05011112233',
      hallName: 'ofoq',
      eventTitle: 'Big Workshop',
      startDate: validDate,
      startTime: '14:00',
      endTime: '16:00',
      attendeesCount: 9999
    });
    assert.strictEqual(overCapacityRes.status, 400);
    assert.ok(overCapacityRes.json.message.includes('يتجاوز السعة القصوى'));
  });

  // 11. Server-side price calculation
  await test('11. Booking submission calculates price and tax on server, ignoring client input', async () => {
    const validDate = new Date(Date.now() + 2 * 86400000).toISOString().split('T')[0];
    const submitRes = await makeRequest('POST', '/api/public/bookings', {}, {
      organizerName: 'Pricing Tester',
      whatsappNumber: '05011112233',
      applicantCategory: 'institution',
      entityType: 'مؤسسة / منظمة',
      hallName: 'ofoq',
      eventTitle: 'Pricing Test Event',
      startDate: validDate,
      startTime: '11:00',
      endTime: '13:00',
      attendeesCount: 15,
      isPaidEvent: 'نعم',
      feeAmount: 'FAKE_CLIENT_PRICE_10_TL'
    });
    assert.strictEqual(submitRes.status, 201);
    assert.ok(submitRes.json.bookingId);
    assert.ok(submitRes.json.receiptToken);

    const row = await dbGet(`SELECT * FROM bookings WHERE id = ?`, [submitRes.json.bookingId]);
    assert.notStrictEqual(row.feeAmount, 'FAKE_CLIENT_PRICE_10_TL', 'Server must ignore client feeAmount');
    assert.ok(Number(row.feeTotal) > 0, 'feeTotal must be calculated');
    assert.ok(Number(row.feeBase) > 0, 'feeBase must be calculated');
    assert.strictEqual(row.taxMode, 'additive');

    await dbRun(`DELETE FROM bookings WHERE id = ?`, [submitRes.json.bookingId]);
  });

  // 12. Conflict check on all approval paths
  await test('12. Booking status approval and details update enforce collision conflict checks', async () => {
    const b1Id = 'SEC-TEST-COLLISION-01';
    const b2Id = 'SEC-TEST-COLLISION-02';
    await dbRun(`DELETE FROM bookings WHERE id IN (?, ?)`, [b1Id, b2Id]);

    // Insert B1 as accepted
    await dbRun(`
      INSERT INTO bookings (id, organizerName, whatsappNumber, email, entityType, executorName, eventType, hallName, eventTitle, startDate, startTime, endTime, attendeesCount, feeAmount, status)
      VALUES (?, 'Accepted Org', '05011112233', 'test1@majarra.org', 'مبادرة', 'Exec 1', 'فعالية', 'ofoq', 'Active Meeting', '2026-12-20', '10:00', '12:00', 10, '700 TL', 'accepted')
    `, [b1Id]);

    // Insert B2 as pending with overlapping slot
    await dbRun(`
      INSERT INTO bookings (id, organizerName, whatsappNumber, email, entityType, executorName, eventType, hallName, eventTitle, startDate, startTime, endTime, attendeesCount, feeAmount, status)
      VALUES (?, 'Pending Org', '05011112233', 'test2@majarra.org', 'مبادرة', 'Exec 2', 'فعالية', 'ofoq', 'Collision Meeting', '2026-12-20', '11:00', '13:00', 10, '700 TL', 'pending')
    `, [b2Id]);

    // Admin token
    const adminToken = jwt.sign({
      id: 1,
      email: 'nur.beik1237@gmail.com',
      role: 'superadmin',
      is_owner: true,
      permissions: { bookings: 'edit' }
    }, JWT_SECRET);

    // Attempt to accept B2 via status update
    const statusApproveRes = await makeRequest('PUT', `/api/admin/bookings/${b2Id}/status`, {
      'Authorization': `Bearer ${adminToken}`
    }, {
      status: 'accepted'
    });
    assert.strictEqual(statusApproveRes.status, 409, 'Conflict should return 409 on status change to accepted');

    // Attempt to accept B2 via details update
    const detailsApproveRes = await makeRequest('PUT', `/api/admin/bookings/${b2Id}`, {
      'Authorization': `Bearer ${adminToken}`
    }, {
      status: 'accepted'
    });
    assert.strictEqual(detailsApproveRes.status, 409, 'Conflict should return 409 on details update to accepted');

    await dbRun(`DELETE FROM bookings WHERE id IN (?, ?)`, [b1Id, b2Id]);
  });

  // Clean test user
  await dbRun(`DELETE FROM admin_users WHERE email = ?`, [testEmail]);

  console.log(`\n🎉 ALL ${passed}/${total} PHASE 0 SECURITY AUDIT TESTS PASSED WITH 100% SUCCESS!\n`);
}

runSecuritySuite().catch(err => {
  console.error('\n❌ Security test suite failed:', err);
  process.exit(1);
});
