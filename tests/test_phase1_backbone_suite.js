const assert = require('assert');
const http = require('http');
const jwt = require('jsonwebtoken');
const { dbGet, dbRun, dbAll } = require('../config/database');
const { JWT_SECRET } = require('../middleware/authMiddleware');
const settingsService = require('../services/settingsService');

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

async function runPhase1Suite() {
  console.log('🚀 Running Phase 1 Settings Backbone Test Suite...\n');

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

  const adminToken = jwt.sign({
    id: 1,
    email: 'nur.beik1237@gmail.com',
    role: 'superadmin',
    is_owner: true,
    permissions: { settings: 'edit', halls: 'edit' }
  }, JWT_SECRET);

  let initialEtag = null;
  let initialVersion = null;

  // 1. GET /api/public/settings headers & version
  await test('1. GET /api/public/settings returns integer version, Cache-Control and ETag headers', async () => {
    const res = await makeRequest('GET', '/api/public/settings');
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.json.success, true);
    assert.ok(typeof res.json.version === 'number', 'version must be a number');
    assert.ok(Number.isInteger(res.json.version), 'version must be an integer');
    
    assert.ok(res.headers['cache-control'], 'Cache-Control header missing');
    assert.ok(res.headers['cache-control'].includes('no-cache'));
    assert.ok(res.headers['etag'], 'ETag header missing');

    initialEtag = res.headers['etag'];
    initialVersion = res.json.version;
  });

  // 2. HTTP 304 on matching If-None-Match
  await test('2. GET /api/public/settings with matching If-None-Match returns HTTP 304 Not Modified', async () => {
    const res304 = await makeRequest('GET', '/api/public/settings', {
      'If-None-Match': initialEtag
    });
    assert.strictEqual(res304.status, 304, `Expected 304 Not Modified, got ${res304.status}`);
  });

  // 3. Schema validation rejects invalid input
  await test('3. Schema validation rejects invalid operating hours format', async () => {
    const invalidRes = await makeRequest('PUT', '/api/admin/settings/group/operating_hours', {
      'Authorization': `Bearer ${adminToken}`
    }, {
      openTime: '99:99_INVALID',
      closeTime: 'NOT_A_TIME'
    });
    assert.strictEqual(invalidRes.status, 400, `Expected 400 Bad Request, got ${invalidRes.status}`);
    assert.ok(invalidRes.json.message.includes('غير صالحة'));
  });

  // 4. Valid update increments version and records in settings_history
  let newUpdatedVersion = null;
  await test('4. Valid settings group update increments integer version and logs history', async () => {
    const testTagline = `بوابة مجرة التجريبية - ${Date.now()}`;
    const updateRes = await makeRequest('PUT', '/api/admin/settings/group/site_config', {
      'Authorization': `Bearer ${adminToken}`
    }, {
      tagline: testTagline
    });
    assert.strictEqual(updateRes.status, 200);
    assert.strictEqual(updateRes.json.success, true);
    assert.ok(updateRes.json.version > initialVersion, 'Version should increment');
    newUpdatedVersion = updateRes.json.version;

    // Verify history table
    const histRow = await dbGet(`
      SELECT * FROM settings_history 
      WHERE setting_key = 'site_config' 
      ORDER BY id DESC LIMIT 1
    `);
    assert.ok(histRow, 'History row must exist in settings_history');
    assert.ok(histRow.new_value.includes(testTagline), 'History must record new_value');
    assert.strictEqual(histRow.changed_by, 'nur.beik1237@gmail.com');
  });

  // 5. History query API
  await test('5. GET /api/admin/settings/history/:groupKey returns change history', async () => {
    const histApiRes = await makeRequest('GET', '/api/admin/settings/history/site_config', {
      'Authorization': `Bearer ${adminToken}`
    });
    assert.strictEqual(histApiRes.status, 200);
    assert.strictEqual(histApiRes.json.success, true);
    assert.ok(Array.isArray(histApiRes.json.history));
    assert.ok(histApiRes.json.history.length > 0);
  });

  // 6. Rollback endpoint
  await test('6. POST /api/admin/settings/rollback restores specified version', async () => {
    // Find previous history entry
    const historyEntries = await dbAll(`
      SELECT version FROM settings_history 
      WHERE setting_key = 'site_config' 
      ORDER BY id DESC
    `);
    assert.ok(historyEntries.length >= 1);
    const targetVer = historyEntries[historyEntries.length - 1].version;

    const rollbackRes = await makeRequest('POST', '/api/admin/settings/rollback', {
      'Authorization': `Bearer ${adminToken}`
    }, {
      key: 'site_config',
      version: targetVer
    });
    assert.strictEqual(rollbackRes.status, 200);
    assert.strictEqual(rollbackRes.json.success, true);
    assert.ok(rollbackRes.json.currentVersion > newUpdatedVersion, 'Rollback increments version');
  });

  // 7. 3x restart idempotency check
  await test('7. Idempotent initialization: 3x re-seeding leaves database state perfectly stable', async () => {
    const initialRows = await dbAll(`SELECT key, version FROM settings ORDER BY key ASC`);
    
    // Call initSettingsStore 3 times
    await settingsService.initSettingsStore();
    await settingsService.initSettingsStore();
    await settingsService.initSettingsStore();

    const afterRows = await dbAll(`SELECT key, version FROM settings ORDER BY key ASC`);
    assert.strictEqual(afterRows.length, initialRows.length, 'Row count must remain identical');
    
    for (let i = 0; i < initialRows.length; i++) {
      assert.strictEqual(afterRows[i].key, initialRows[i].key);
      assert.strictEqual(afterRows[i].version, initialRows[i].version);
    }

    // Teardown: ensure clean production tagline
    await makeRequest('PUT', '/api/admin/settings/group/site_config', {
      'Authorization': `Bearer ${adminToken}`
    }, {
      tagline: 'بوابة حجز القاعات والفعاليات والمساحات الإبداعية',
      announcementBanner: '',
      announcementEnabled: false
    });
  });

  console.log(`\n🎉 ALL ${passed}/${total} PHASE 1 BACKBONE TESTS PASSED WITH 100% SUCCESS!\n`);
}

runPhase1Suite().catch(err => {
  console.error('\n❌ Phase 1 test suite failed:', err);
  process.exit(1);
});
