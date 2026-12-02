const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const BASE_URL = 'http://127.0.0.1:3000';
const SHOT_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots/code_pill_refinement';
if (!fs.existsSync(SHOT_DIR)) fs.mkdirSync(SHOT_DIR, { recursive: true });

(async () => {
  console.log('🧪 Starting Short Booking Code (MJR-XXXX) Verification...');

  // 1. Test getNextBookingId via API
  console.log('\n--- 1. Testing API Booking ID Format ---');
  const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'nur.beik1237@gmail.com', password: 'Admin@2026' })
  });
  const loginData = await loginRes.json();
  const token = loginData.token;

  // Fetch all bookings
  const bookingsRes = await fetch(`${BASE_URL}/api/admin/bookings`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  const bookingsData = await bookingsRes.json();
  console.log('Existing bookings in API:');
  bookingsData.data.forEach(b => console.log(`  - [${b.id}] ${b.eventTitle}`));

  // Verify none have 2026 in ID
  const invalidCodes = bookingsData.data.filter(b => b.id.includes('2026-'));
  assert.strictEqual(invalidCodes.length, 0, 'No booking IDs should contain 2026-');

  // Verify format matches MJR-\d{4}
  bookingsData.data.forEach(b => {
    assert.match(b.id, /^MJR-\d{4}$/, `Booking ID ${b.id} must match format MJR-XXXX`);
  });
  console.log('✅ All existing bookings correctly match format MJR-XXXX!');

  // 2. Test Voucher Access for both short and legacy format
  console.log('\n--- 2. Testing Voucher Lookup ---');
  const shortVoucherRes = await fetch(`${BASE_URL}/voucher/MJR-0007?admin=1`);
  assert.strictEqual(shortVoucherRes.status, 200, 'Voucher for MJR-0007 must return 200');
  console.log('✅ /voucher/MJR-0007 returned 200 OK');

  const legacyVoucherRes = await fetch(`${BASE_URL}/voucher/MJR-2026-0007?admin=1`);
  assert.strictEqual(legacyVoucherRes.status, 200, 'Legacy URL /voucher/MJR-2026-0007 must return 200 via fallback');
  console.log('✅ /voucher/MJR-2026-0007 returned 200 OK (Backward Compatible)');

  // 3. UI Puppeteer Verification & Screenshot
  console.log('\n--- 3. Testing UI Rendering & Capturing Proof ---');
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });

  await page.goto(`${BASE_URL}/admin.html`, { waitUntil: 'domcontentloaded' });
  await page.evaluate((tok, u) => {
    localStorage.setItem('adminToken', tok);
    localStorage.setItem('superAdminToken', tok);
    localStorage.setItem('admin_authenticated', 'true');
    localStorage.setItem('admin_user_obj', JSON.stringify(u));
    localStorage.setItem('adminEmail', u.email);
    localStorage.setItem('admin_username', u.email);
    localStorage.setItem('adminIsOwner', 'true');
    localStorage.setItem('adminRole', 'superadmin');
    document.cookie = 'token=' + tok + '; path=/;';
    document.cookie = 'majarra_admin_token=' + tok + '; path=/;';
  }, token, loginData.user);

  await page.goto(`${BASE_URL}/admin.html`, { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 1200));

  await page.evaluate(() => switchAdminSubTab('requests'));
  await new Promise(r => setTimeout(r, 600));

  // Find the MJR-0007 code pill
  const pillSelector = '.unified-code-pill';
  await page.waitForSelector(pillSelector);

  const pillsText = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('.unified-code-pill .code-text')).map(el => el.innerText.trim());
  });
  console.log('Rendered pills in requests table:', pillsText);
  assert.ok(pillsText.includes('MJR-0007'), 'Table must render MJR-0007');

  // Measure dimensions of the pill
  const pillDimensions = await page.evaluate(() => {
    const el = document.querySelector('.unified-code-pill');
    const rect = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    return {
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      fontSize: style.fontSize,
      padding: style.padding,
      text: el.innerText.trim()
    };
  });
  console.log('Pill dimensions & styling:', pillDimensions);

  // Take full table screenshot
  await page.screenshot({ path: path.join(SHOT_DIR, 'requests_table_short_codes.png') });

  // Take close-up crop of the MJR-0007 code pill
  const firstPill = await page.$('.unified-code-pill');
  if (firstPill) {
    await firstPill.screenshot({ path: path.join(SHOT_DIR, 'mjr_0007_code_pill_crop.png') });
  }

  await browser.close();
  console.log('\n🎉 ALL TESTS PASSED! Verification screenshots saved in:', SHOT_DIR);
})();
