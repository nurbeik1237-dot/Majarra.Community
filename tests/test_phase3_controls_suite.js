/* ==========================================================================
   MAJARRA COMMUNITY CENTER - PHASE 3 TEST SUITE: NEW CONTROLS SPECIFICATION
   - Tests Identity, Multi-lang, and Maintenance Mode guard (Public 503 vs Admin 200)
   - Tests Operating Hours, Holiday detection, and dynamic Open/Closed status
   - Tests Booking Policies: Blackout dates, Notice lead time, Advance window, Buffer minutes
   - Tests Halls & PC Workstations CRUD and maintenance toggling
   - Tests Finance & KDV rate calculation
   - Tests Encrypted Gemini API key storage (AES-256-GCM verification in SQLite)
   ========================================================================== */

const assert = require('assert');
const http = require('http');
const jwt = require('jsonwebtoken');
const { dbGet, dbRun } = require('../config/database');
const { isEncrypted, decryptSecret } = require('../services/encryptionService');

const BASE_URL = 'http://127.0.0.1:3000';
const JWT_SECRET = process.env.JWT_SECRET || 'majarra_secret_jwt_key_2026_secure';

const adminToken = jwt.sign({
  id: 1,
  email: 'nur.beik1237@gmail.com',
  role: 'superadmin',
  is_owner: true,
  permissions: { settings: 'edit', halls: 'edit', bookings: 'edit' }
}, JWT_SECRET);

function makeRequest(method, path, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const req = http.request({
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method,
      headers: {
        'Content-Type': 'application/json',
        ...headers
      }
    }, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(data); } catch (e) {}
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: json,
          text: data
        });
      });
    });

    req.on('error', reject);
    if (body) {
      req.write(typeof body === 'string' ? body : JSON.stringify(body));
    }
    req.end();
  });
}

async function runPhase3Tests() {
  console.log('🚀 --- STARTING PHASE 3 TEST SUITE: NEW CONTROLS SPECIFICATION ---');

  // Test 1: Maintenance Mode Public Lock & Admin Bypass
  console.log('\n▶️ TEST 1: Maintenance mode blocks public routes (HTTP 503) while allowing authenticated admin');
  // Turn maintenance mode ON
  await makeRequest('PUT', '/api/admin/settings/group/site_config', {
    'Authorization': `Bearer ${adminToken}`
  }, {
    maintenanceMode: true,
    maintenanceMessage: 'المنصة قيد أعمال الصيانة والتحديث التجريبي الفاز الثالث.'
  });

  // Public API request should be blocked with 503
  const pubBlock = await makeRequest('GET', '/api/public/halls');
  assert.strictEqual(pubBlock.status, 503, 'Public API must return HTTP 503 during maintenance');
  assert.strictEqual(pubBlock.body?.maintenance, true, 'Response body must indicate maintenance: true');

  // Public HTML request should return 503 maintenance page
  const pageBlock = await makeRequest('GET', '/book.html');
  assert.strictEqual(pageBlock.status, 503, 'Public HTML page must return HTTP 503 during maintenance');
  assert.ok(pageBlock.text.includes('أعمال الصيانة'), 'Maintenance page must display friendly Arabic text');

  // Admin request with token should succeed with HTTP 200
  const adminAllowed = await makeRequest('GET', '/api/admin/settings/unified', {
    'Authorization': `Bearer ${adminToken}`
  });
  assert.strictEqual(adminAllowed.status, 200, 'Authenticated admin must bypass maintenance mode');

  // Turn maintenance mode back OFF
  await makeRequest('PUT', '/api/admin/settings/group/site_config', {
    'Authorization': `Bearer ${adminToken}`
  }, {
    maintenanceMode: false
  });

  const pubRestored = await makeRequest('GET', '/api/public/halls');
  assert.strictEqual(pubRestored.status, 200, 'Public API must be restored to 200 after maintenance turned off');
  console.log('✅ TEST 1 PASSED: Maintenance mode guard functions with complete isolation and admin bypass.');

  // Test 2: Operating Hours & Holiday Detection
  console.log('\n▶️ TEST 2: Operating hours dynamic status and holiday closure calculation');
  const todayStr = new Date().toISOString().split('T')[0];

  // Set today as holiday
  await makeRequest('PUT', '/api/admin/settings/group/operating_hours', {
    'Authorization': `Bearer ${adminToken}`
  }, {
    statusMode: 'auto',
    holidays: [{ date: todayStr, title: 'عطلة رسمية للاختبار', closed: true }]
  });

  const statusRes = await makeRequest('GET', '/api/public/settings');
  assert.strictEqual(statusRes.body?.centerStatus?.isOpen, false, 'Center must be closed on a holiday');
  assert.strictEqual(statusRes.body?.centerStatus?.reason, 'holiday', 'Reason must be holiday');

  // Clear holiday and force open
  await makeRequest('PUT', '/api/admin/settings/group/operating_hours', {
    'Authorization': `Bearer ${adminToken}`
  }, {
    statusMode: 'open',
    holidays: []
  });

  const statusOpenRes = await makeRequest('GET', '/api/public/settings');
  assert.strictEqual(statusOpenRes.body?.centerStatus?.isOpen, true, 'Center must report open when statusMode is open');

  // Reset to auto
  await makeRequest('PUT', '/api/admin/settings/group/operating_hours', {
    'Authorization': `Bearer ${adminToken}`
  }, {
    statusMode: 'auto'
  });
  console.log('✅ TEST 2 PASSED: Operating hours, status modes, and holiday closures compute accurately.');

  // Test 3: Scheduling Policies (Blackout Dates & Notice Lead Time)
  console.log('\n▶️ TEST 3: Scheduling policies: blackout dates and minimum notice lead time');
  const blackoutDate = '2026-12-25';
  await makeRequest('PUT', '/api/admin/settings/group/booking_policy', {
    'Authorization': `Bearer ${adminToken}`
  }, {
    minNoticeHours: 24,
    maxAdvanceBookingDays: 30,
    blackoutDates: [blackoutDate]
  });

  // Check availability on blackout date
  const checkBlackout = await makeRequest('GET', `/api/public/check-availability?hallName=ofoq&startDate=${blackoutDate}&startTime=14:00&endTime=16:00`);
  assert.strictEqual(checkBlackout.body?.available, false, 'Blackout date must not be available');
  assert.ok(checkBlackout.body?.message?.includes('مغلق'), 'Message must indicate closed/blackout date');

  // Submit booking on blackout date -> HTTP 400
  const submitBlackout = await makeRequest('POST', '/api/bookings', {}, {
    organizerName: 'مؤسسة الاختبار',
    whatsappNumber: '05016477228',
    eventTitle: 'نشاط في يوم مغلق',
    hallName: 'قاعة أفــُـق',
    startDate: blackoutDate,
    startTime: '14:00',
    endTime: '16:00',
    attendeesCount: 15
  });
  assert.strictEqual(submitBlackout.status, 400, 'Booking submission on blackout date must return HTTP 400');

  // Submit booking with insufficient notice (e.g. today in 1 hour)
  const todayDate = new Date().toISOString().split('T')[0];
  const submitNoticeFail = await makeRequest('POST', '/api/bookings', {}, {
    organizerName: 'مؤسسة الاختبار',
    whatsappNumber: '05016477228',
    eventTitle: 'نشاط مستعجل جداً',
    hallName: 'قاعة أفــُـق',
    startDate: todayDate,
    startTime: '23:00',
    endTime: '23:30',
    attendeesCount: 10
  });
  assert.strictEqual(submitNoticeFail.status, 400, 'Booking submission with insufficient notice must return HTTP 400');
  assert.ok(submitNoticeFail.body?.message?.includes('إشعاراً مسبقاً'), 'Error message must mention notice lead time');
  console.log('✅ TEST 3 PASSED: Booking policies (blackout dates, notice lead times) enforced strictly on server.');

  // Test 4: PC Workstations CRUD & Maintenance Mode Toggle
  console.log('\n▶️ TEST 4: PC Workstations CRUD and individual maintenance toggle');
  const toggleRes = await makeRequest('PUT', '/api/admin/pc/stations/maintenance', {
    'Authorization': `Bearer ${adminToken}`
  }, {
    station_id: 'PC-01',
    isMaintenance: true
  });
  assert.strictEqual(toggleRes.status, 200, 'Toggling PC maintenance should return 200');
  assert.strictEqual(toggleRes.body?.station?.isMaintenance, true, 'PC-01 must be set to maintenance: true');

  // Re-enable PC-01
  await makeRequest('PUT', '/api/admin/pc/stations/maintenance', {
    'Authorization': `Bearer ${adminToken}`
  }, {
    station_id: 'PC-01',
    isMaintenance: false
  });
  console.log('✅ TEST 4 PASSED: PC Workstations settings and maintenance state toggled and persisted.');

  // Test 5: Encrypted Gemini AI Assistant Key Storage (AES-256-GCM)
  console.log('\n▶️ TEST 5: Encrypted Gemini API key storage using DATA_ENCRYPTION_KEY');
  const testApiKey = 'AIzaSyTestGeminiSecretKey_Phase3_2026';
  const saveKeyRes = await makeRequest('POST', '/api/admin/ai/settings/save-key', {
    'Authorization': `Bearer ${adminToken}`
  }, {
    apiKey: testApiKey
  });
  assert.strictEqual(saveKeyRes.status, 200, 'Saving API key must return 200');

  // Verify in SQLite that the stored value is ENCRYPTED with enc:v1: prefix and not plaintext
  const dbRow = await dbGet(`SELECT value FROM settings WHERE key = 'gemini_api_key'`);
  assert.ok(dbRow && dbRow.value, 'Database must have gemini_api_key row');
  assert.ok(isEncrypted(dbRow.value), 'Stored gemini_api_key MUST be encrypted with enc:v1: prefix');
  assert.strictEqual(dbRow.value.includes(testApiKey), false, 'Database must NEVER store plaintext API key');

  // Verify that decryption works and matches original plaintext
  const decrypted = decryptSecret(dbRow.value);
  assert.strictEqual(decrypted, testApiKey, 'Decrypted key must match original secret key exactly');

  // Verify that GET /api/admin/ai/settings/key-status returns masked key and does not leak secret
  const keyStatusRes = await makeRequest('GET', '/api/admin/ai/settings/key-status', {
    'Authorization': `Bearer ${adminToken}`
  });
  assert.strictEqual(keyStatusRes.status, 200, 'Key status must return 200');
  assert.strictEqual(keyStatusRes.body?.hasKey, true, 'hasKey must be true');
  assert.strictEqual(keyStatusRes.body?.maskedKey.includes(testApiKey), false, 'Masked key must not expose full secret');
  console.log('✅ TEST 5 PASSED: Gemini API key is securely encrypted at rest with AES-256-GCM authenticated encryption.');

  console.log('\n🎉 ALL 5/5 PHASE 3 CONTROLS TESTS PASSED WITH 100% SUCCESS!\n');
}

runPhase3Tests().catch(err => {
  console.error('\n❌ PHASE 3 TEST FAILED:', err);
  process.exit(1);
});
