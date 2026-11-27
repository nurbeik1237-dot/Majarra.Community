/**
 * Comprehensive End-to-End Verification Suite for Majarra Settings Center v3
 */
const http = require('http');
const path = require('path');
const puppeteer = require('puppeteer');
const settingsService = require('../services/settingsService');

const BASE_URL = 'http://localhost:3000';
const ARTIFACTS_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots';
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

function fetchJson(url, options = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const reqOptions = {
      hostname: u.hostname,
      port: u.port,
      path: u.pathname + u.search,
      method: options.method || 'GET',
      headers: options.headers || {}
    };

    const req = http.request(reqOptions, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, headers: res.headers, body: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, headers: res.headers, raw: data });
        }
      });
    });

    req.on('error', reject);
    if (options.body) {
      req.write(typeof options.body === 'string' ? options.body : JSON.stringify(options.body));
    }
    req.end();
  });
}

async function testSSEStream() {
  return new Promise((resolve) => {
    const req = http.get(`${BASE_URL}/api/public/settings-stream`, (res) => {
      let receivedInit = false;
      res.on('data', chunk => {
        const str = chunk.toString();
        if (str.includes('event: init') || str.includes('version')) {
          receivedInit = true;
          req.destroy();
          resolve(true);
        }
      });
      setTimeout(() => {
        req.destroy();
        resolve(receivedInit);
      }, 3000);
    });
    req.on('error', () => resolve(false));
  });
}

async function run() {
  console.log('══════════════════════════════════════════════════════════════════════');
  console.log('🚀 STARTING SETTINGS CENTER v3 END-TO-END VERIFICATION SUITE');
  console.log('══════════════════════════════════════════════════════════════════════\n');

  let passedTests = 0;
  let totalTests = 0;

  function assert(desc, condition) {
    totalTests++;
    if (condition) {
      console.log(`  ✅ [PASS] ${desc}`);
      passedTests++;
    } else {
      console.error(`  ❌ [FAIL] ${desc}`);
    }
  }

  // ── TEST 1: Public Settings API Sanity & Completeness
  console.log('\n[1/5] Testing GET /api/public/settings...');
  const pubRes = await fetchJson(`${BASE_URL}/api/public/settings`);
  assert('API returns status 200', pubRes.status === 200);
  assert('Response has success: true', pubRes.body && pubRes.body.success === true);
  assert('Site config present with correct center name', pubRes.body.siteName === 'مركز مجرّة المجتمعي');
  assert('Contact config contains official phone (+90 501 647 72 28)', pubRes.body.adminPhone === '+90 501 647 72 28');
  assert('Contact config contains official email (majarracommunity@gmail.com)', pubRes.body.adminEmail === 'majarracommunity@gmail.com');
  assert('Dynamic centerStatus is calculated', pubRes.body.centerStatus && typeof pubRes.body.centerStatus.isOpen === 'boolean');
  assert('Operating hours present', pubRes.body.operatingHours && pubRes.body.operatingHours.openTime === '11:00');
  assert('Booking policy contains maxAdvanceBookingDays', typeof pubRes.body.bookingPolicy.maxAdvanceBookingDays === 'number');
  assert('Finance config contains kdvRate', pubRes.body.financeConfig && pubRes.body.financeConfig.kdvRate === 20);
  assert('Halls config contains official rates (ofoq=2500, diwan=3000, sadeem=2000, full=6500)', 
    pubRes.body.halls && 
    pubRes.body.halls.ofoq.hourlyRate === 2500 &&
    pubRes.body.halls.diwan.hourlyRate === 3000 &&
    pubRes.body.halls.sadeem.hourlyRate === 2000 &&
    pubRes.body.halls.full.hourlyRate === 6500
  );

  // ── TEST 2: Real-time SSE Stream Connectivity
  console.log('\n[2/5] Testing SSE Stream /api/public/settings-stream...');
  const sseConnected = await testSSEStream();
  assert('SSE Stream successfully connects and delivers initial init event', sseConnected);

  // ── TEST 3: Atomic Sequential Booking ID Generation
  console.log('\n[3/5] Testing Atomic Sequential Booking ID Generator...');
  const nextId1 = await settingsService.getNextBookingId();
  const nextId2 = await settingsService.getNextBookingId();
  console.log(`       Generated sequential IDs: ${nextId1} -> ${nextId2}`);
  const currentYear = new Date().getFullYear();
  assert(`Sequential ID matches pattern MJR-${currentYear}-XXXX`, nextId1.startsWith(`MJR-${currentYear}-`));
  assert('IDs increment sequentially without collision', nextId1 !== nextId2);

  // ── TEST 4: Single Source of Truth & Instant Sync
  console.log('\n[4/5] Testing Single Source of Truth Store Invalidation...');
  const loginRes = await fetchJson(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: { email: 'nur.beik1237@gmail.com', password: 'Admin@2026' }
  });
  const token = loginRes.body && loginRes.body.token;
  assert('Admin login successful and token retrieved', !!token);

  const prePub = await fetchJson(`${BASE_URL}/api/public/settings`);
  const preVer = prePub.body.version;

  // Update group finance_config taxMode to 'inclusive' via HTTP PUT
  const updateRes = await fetchJson(`${BASE_URL}/api/admin/settings/group/finance_config`, {
    method: 'PUT',
    headers: { 
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: { taxMode: 'inclusive' }
  });
  assert('PUT /api/admin/settings/group/finance_config succeeds', updateRes.body && updateRes.body.success === true);
  assert('Settings version increments on update', updateRes.body.version > preVer);

  const refreshedPub = await fetchJson(`${BASE_URL}/api/public/settings`);
  assert('Public API reflects updated finance taxMode immediately', refreshedPub.body.financeConfig.taxMode === 'inclusive');

  // Revert back via HTTP PUT
  await fetchJson(`${BASE_URL}/api/admin/settings/group/finance_config`, {
    method: 'PUT',
    headers: { 
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: { taxMode: 'exclusive' }
  });
  const revertedPub = await fetchJson(`${BASE_URL}/api/public/settings`);
  assert('Reverted taxMode reflected immediately in public settings', revertedPub.body.financeConfig.taxMode === 'exclusive');

  // ── TEST 5: Browser E2E Puppeteer Audit
  console.log('\n[5/5] Testing Client UI with Headless Chrome (book.html & admin.html)...');
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });

    const pageErrors = [];
    page.on('pageerror', err => pageErrors.push(err.message));

    // A. Check book.html
    console.log('       Visiting /book.html...');
    await page.goto(`${BASE_URL}/book.html`, { waitUntil: 'networkidle2' });
    await delay(1000);
    const bookTitle = await page.title();
    assert('book.html document title contains center name', bookTitle.includes('مركز مجرّة المجتمعي'));
    const phoneInBook = await page.evaluate(() => {
      const waLink = document.querySelector('#footer-wa-link, a[href*="wa.me"]');
      return waLink ? waLink.href : null;
    });
    assert('book.html footer WhatsApp link uses official phone (5016477228)', phoneInBook && phoneInBook.includes('5016477228'));
    assert('book.html loaded with zero page errors', pageErrors.length === 0);

    // B. Check admin.html Settings Center
    console.log('       Visiting /admin.html and logging in...');
    await page.goto(`${BASE_URL}/admin.html`, { waitUntil: 'networkidle2' });
    await page.type('#admin-username-input', 'nur.beik1237@gmail.com');
    await page.type('#admin-password-input', 'Admin@2026');
    await page.click('#adminLoginForm button[type="submit"]');
    await page.waitForSelector('#admin-dashboard-view', { visible: true, timeout: 8000 });
    await delay(1000);

    // Switch to settings subtab
    await page.evaluate(() => switchAdminSubTab('settings'));
    await delay(1200);

    // Check Operating Hours inputs in Site tab
    const siteInputs = await page.evaluate(() => {
      return {
        siteName: document.getElementById('cfg-site-name')?.value,
        statusMode: document.getElementById('cfg-operating-status-mode')?.value,
        openTime: document.getElementById('cfg-operating-open-time')?.value,
        closeTime: document.getElementById('cfg-operating-close-time')?.value
      };
    });
    assert('admin.html site tab has correct siteName', siteInputs.siteName === 'مركز مجرّة المجتمعي');
    assert('admin.html has operating status mode selector', !!siteInputs.statusMode);
    assert('admin.html has operating open time (11:00)', siteInputs.openTime === '11:00');
    assert('admin.html has operating close time (19:00)', siteInputs.closeTime === '19:00');

    // Screenshot: Site Identity Tab
    await page.screenshot({
      path: path.join(ARTIFACTS_DIR, 'audit_60_settings_site_identity_v3.png'),
      fullPage: false
    });
    console.log('       📸 Captured audit_60_settings_site_identity_v3.png');

    // Switch to Policies & Receipts Tab
    await page.evaluate(() => switchSettingsMasterTab('policies'));
    await delay(1200);

    const policyInputs = await page.evaluate(() => {
      return {
        maxAdvanceDays: document.getElementById('cfg-policy-max-advance-days')?.value,
        minNoticeHours: document.getElementById('cfg-policy-min-notice-hours')?.value,
        bookingPrefix: document.getElementById('cfg-policy-booking-prefix')?.value,
        taxEnabled: document.getElementById('cfg-finance-tax-enabled')?.value,
        kdvRate: document.getElementById('cfg-finance-kdv-rate')?.value,
        taxMode: document.getElementById('cfg-finance-tax-mode')?.value,
        signatoryTitle: document.getElementById('cfg-finance-signatory-title')?.value,
        receiptFooter: document.getElementById('cfg-policy-footer')?.value
      };
    });
    assert('admin.html policies tab has maxAdvanceDays (10)', policyInputs.maxAdvanceDays === '10');
    assert('admin.html policies tab has minNoticeHours (24)', policyInputs.minNoticeHours === '24');
    assert('admin.html policies tab has bookingIdPrefix (MJR)', policyInputs.bookingPrefix === 'MJR');
    assert('admin.html policies tab has kdvRate (20)', policyInputs.kdvRate === '20');
    assert('admin.html policies tab has taxEnabled (true)', policyInputs.taxEnabled === 'true');
    assert('admin.html policies tab has signatory title', !!policyInputs.signatoryTitle);

    // Screenshot: Policies & Finance Tab
    await page.screenshot({
      path: path.join(ARTIFACTS_DIR, 'audit_61_settings_policies_and_finance_v3.png'),
      fullPage: false
    });
    console.log('       📸 Captured audit_61_settings_policies_and_finance_v3.png');

    // Switch to PC Settings Tab
    await page.evaluate(() => switchSettingsMasterTab('pc-settings'));
    await delay(1200);
    await page.screenshot({
      path: path.join(ARTIFACTS_DIR, 'audit_62_settings_pc_workstations_v3.png'),
      fullPage: false
    });
    console.log('       📸 Captured audit_62_settings_pc_workstations_v3.png');

  } finally {
    await browser.close();
  }

  console.log('\n══════════════════════════════════════════════════════════════════════');
  console.log(`🏁 VERIFICATION COMPLETE: ${passedTests}/${totalTests} TESTS PASSED!`);
  console.log('══════════════════════════════════════════════════════════════════════\n');

  if (passedTests === totalTests) {
    process.exit(0);
  } else {
    process.exit(1);
  }
}

run().catch(err => {
  console.error('❌ Verification suite failed with exception:', err);
  process.exit(1);
});
