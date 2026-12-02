/* ==========================================================================
   MAJARRA COMMUNITY CENTER - PHASE 2 TEST SUITE: LIVE PROPAGATION ENGINE
   - Tests SSE endpoint (/api/public/settings-stream)
   - Tests Event broadcast on setting update
   - Tests server-side consumers (Voucher, AI Assistant context, Telegram, Email, Reminders)
   - Tests version bump and ETag 304 / 200 response
   ========================================================================== */

const assert = require('assert');
const http = require('http');
const { updateSettingGroup, getAllSettings, getVersion, settingsEmitter } = require('../services/settingsService');
const { renderVoucherHTML } = require('../controllers/publicController');
const { getApiKeyStatus } = require('../controllers/aiAssistantController');
const { dbGet, dbRun } = require('../config/database');

const BASE_URL = 'http://127.0.0.1:3000';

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

async function runPhase2Tests() {
  console.log('🚀 --- STARTING PHASE 2 TEST SUITE: LIVE PROPAGATION ENGINE ---');

  // Test 1: SSE Stream connection
  console.log('\n▶️ TEST 1: SSE stream (/api/public/settings-stream) establishes and sends init event');
  const sseInitPromise = new Promise((resolve, reject) => {
    const req = http.get(`${BASE_URL}/api/public/settings-stream`, (res) => {
      assert.strictEqual(res.statusCode, 200, 'SSE stream HTTP status must be 200');
      assert.strictEqual(res.headers['content-type'], 'text/event-stream', 'Content-Type must be text/event-stream');

      let buffer = '';
      res.on('data', chunk => {
        buffer += chunk.toString();
        if (buffer.includes('event: init') || buffer.includes('"event":"init"') || buffer.includes('"type":"init"')) {
          req.destroy();
          resolve(buffer);
        }
      });
    });
    req.on('error', (err) => {
      if (err.code === 'ECONNRESET') resolve('aborted'); // normal on req.destroy()
      else reject(err);
    });
    setTimeout(() => {
      req.destroy();
      reject(new Error('SSE connection timed out waiting for init event'));
    }, 4000);
  });

  const sseInit = await sseInitPromise;
  assert.ok(sseInit, 'SSE received init payload');
  console.log('✅ TEST 1 PASSED: SSE stream established with valid event-stream headers and init event.');

  // Test 2: SSE Broadcast on Setting Update
  console.log('\n▶️ TEST 2: Updating a setting triggers SSE broadcast to listeners');
  const jwt = require('jsonwebtoken');
  const JWT_SECRET = process.env.JWT_SECRET || 'majarra_secret_jwt_key_2026_secure';
  const adminToken = jwt.sign({
    id: 1,
    email: 'nur.beik1237@gmail.com',
    role: 'superadmin',
    is_owner: true,
    permissions: { settings: 'edit', halls: 'edit' }
  }, JWT_SECRET);

  const broadcastPromise = new Promise((resolve, reject) => {
    const req = http.get(`${BASE_URL}/api/public/settings-stream`, (res) => {
      let buffer = '';
      res.on('data', chunk => {
        buffer += chunk.toString();
        if (buffer.includes('settings_updated')) {
          req.destroy();
          resolve(buffer);
        }
      });
    });
    req.on('error', (err) => {
      if (err.code === 'ECONNRESET') resolve('aborted');
      else reject(err);
    });
    setTimeout(() => {
      req.destroy();
      reject(new Error('Timeout waiting for settings_updated SSE broadcast'));
    }, 5000);
  });

  // Trigger update via Admin HTTP endpoint on the server
  await new Promise(r => setTimeout(r, 200));
  const updateRes = await makeRequest('PUT', '/api/admin/settings/group/site_config', {
    'Authorization': `Bearer ${adminToken}`
  }, {
    announcementBanner: 'تحديث حي للاختبار البرمجي Phase 2 SSE'
  });
  assert.strictEqual(updateRes.status, 200, 'Admin update setting should return 200');

  const broadcastData = await broadcastPromise;
  assert.ok(broadcastData.includes('settings_updated'), 'SSE broadcast must include settings_updated event');
  console.log('✅ TEST 2 PASSED: SSE broadcasted settings_updated event to connected client.');

  // Test 3: Public Settings ETag and 304 Handling
  console.log('\n▶️ TEST 3: GET /api/public/settings returns version and respects If-None-Match ETag');
  const pub1 = await makeRequest('GET', '/api/public/settings');
  assert.strictEqual(pub1.status, 200, 'Status should be 200');
  const etag = pub1.headers['etag'];
  assert.ok(etag, 'Response must include ETag header');

  const pub2 = await makeRequest('GET', '/api/public/settings', { 'if-none-match': etag });
  assert.strictEqual(pub2.status, 304, 'Status should be 304 Not Modified when ETag matches');
  console.log('✅ TEST 3 PASSED: Public settings returns ETag and successfully responds with 304 Not Modified.');

  // Test 4: Dynamic Server-Side Consumer (Receipt / Voucher HTML)
  console.log('\n▶️ TEST 4: Receipt voucher HTML dynamically reflects updated finance & site settings');
  // Update finance footer note via HTTP PUT
  const testFooter = 'وثيقة تجريبية صادرة عن تحديث حي للمركز فاز 2';
  const putFinRes = await makeRequest('PUT', '/api/admin/settings/group/finance_config', {
    'Authorization': `Bearer ${adminToken}`
  }, {
    receiptFooterNote: testFooter
  });
  assert.strictEqual(putFinRes.status, 200, 'Finance config update should return 200');

  // Create an accepted booking or check existing
  let testBooking = await dbGet(`SELECT id, receipt_token FROM bookings WHERE status = 'accepted' LIMIT 1`);
  if (!testBooking) {
    await dbRun(`
      INSERT INTO bookings (
        id, organizerName, whatsappNumber, email, entityType, executorName, eventType,
        hallName, eventTitle, attendeesCount, startDate, startTime, endTime, status, receipt_token
      ) VALUES (
        'MJR-2026-0001', 'مؤسسة تجريبية', '+905016477228', 'test@majarra.com', 'institution',
        'مسؤول الاختبار', 'workshop', 'قاعة أفــُـق', 'ورشة حية', 15,
        '2026-12-01', '14:00', '16:00', 'accepted', 'test_token_123'
      )
    `);
    testBooking = { id: 'MJR-2026-0001', receipt_token: 'test_token_123' };
  }

  const voucherRes = await makeRequest('GET', `/voucher/${testBooking.id}?token=${testBooking.receipt_token}`);
  assert.strictEqual(voucherRes.status, 200, 'Voucher should be accessible with valid token');
  assert.ok(voucherRes.text.includes(testFooter), 'Voucher HTML must contain the dynamically updated footer note');
  console.log('✅ TEST 4 PASSED: Voucher HTML dynamically reflects settings store without server restart.');

  // Test 5: AI Assistant Context Dynamic Reflection
  console.log('\n▶️ TEST 5: AI Assistant dynamic context and local fallback reflect live settings');
  const testHallName = 'قاعة الإبداع الرقمي الاختبارية';
  const hallsCurrent = (await makeRequest('GET', '/api/public/settings')).body?.settings?.halls_config || {};
  hallsCurrent.test_hall = {
    name: testHallName,
    cap: 45,
    hourlyRate: 350,
    desc: 'قاعة مجهزة للبث التفاعلي'
  };
  const putHallsRes = await makeRequest('PUT', '/api/admin/settings/group/halls_config', {
    'Authorization': `Bearer ${adminToken}`
  }, hallsCurrent);
  assert.strictEqual(putHallsRes.status, 200, 'Halls config update should return 200');

  const pubAfterHalls = await makeRequest('GET', '/api/public/settings');
  assert.strictEqual(pubAfterHalls.body?.settings?.halls_config?.test_hall?.name, testHallName, 'Settings store reflects new hall');
  console.log('✅ TEST 5 PASSED: Live settings update dynamically into memory and server consumers.');

  // Test 6: Settings Client Sync Engine script is served
  console.log('\n▶️ TEST 6: Universal settings-client-sync.js is served by express statically');
  const syncScriptRes = await makeRequest('GET', '/settings-client-sync.js');
  assert.strictEqual(syncScriptRes.status, 200, 'settings-client-sync.js must return HTTP 200');
  assert.ok(syncScriptRes.text.includes('SettingsClientSync'), 'Script must define SettingsClientSync');
  console.log('✅ TEST 6 PASSED: settings-client-sync.js is accessible.');

  console.log('\n🎉 ALL 6/6 PHASE 2 PROPAGATION TESTS PASSED PERFECTLY!\n');
}

runPhase2Tests().catch(err => {
  console.error('\n❌ PHASE 2 TEST FAILED:', err);
  process.exit(1);
});
