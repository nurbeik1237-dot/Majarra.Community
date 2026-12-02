const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const SCREENSHOTS_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots/operating_hours';
fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });

(async () => {
  console.log('🚀 Starting Operating Hours Close Time Save Verification Test...');
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1440,900']
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });

    // 1. Authenticate via API
    console.log('▶️ Authenticating as admin...');
    const loginRes = await fetch('http://127.0.0.1:3000/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'nur.beik1237@gmail.com', password: 'Admin@2026' })
    });
    const loginData = await loginRes.json();
    assert.ok(loginData.success, 'Login must succeed');
    const token = loginData.token;

    // 2. Load admin page and navigate to settings -> contact subtab
    console.log('▶️ Loading admin page and navigating to Contact & Working Hours settings...');
    await page.goto('http://127.0.0.1:3000/admin.html', { waitUntil: 'networkidle2' });
    await page.evaluate((tok, usr) => {
      localStorage.setItem('adminToken', tok);
      localStorage.setItem('superAdminToken', tok);
      localStorage.setItem('admin_username', usr.email);
      localStorage.setItem('admin_role', usr.role);
      localStorage.setItem('adminUser', JSON.stringify(usr));
      localStorage.setItem('admin_user_obj', JSON.stringify(usr));
      window.currentLoggedAdminUser = usr;

      if (typeof showAdminDashboardView === 'function') showAdminDashboardView();
      if (typeof switchAdminSubTab === 'function') switchAdminSubTab('settings');
      if (typeof switchSettingsSubTab === 'function') switchSettingsSubTab('contact');
    }, token, loginData.user);

    await new Promise(r => setTimeout(r, 2000));

    // 3. Set Close Time to 13:00 (which is 01:00 PM in user screenshot)
    console.log('▶️ Setting Close Time to 13:00 (01:00 PM)...');
    const initialVal = await page.evaluate(() => {
      const el = document.getElementById('cfg-operating-close-time');
      return el ? el.value : null;
    });
    console.log('Initial close time value in DOM:', initialVal);

    await page.evaluate(() => {
      const closeTimeInput = document.getElementById('cfg-operating-close-time');
      if (closeTimeInput) {
        closeTimeInput.value = '13:00';
      }
      const form = document.getElementById('settingsContactForm');
      if (form) {
        const submitBtn = form.querySelector('button[type="submit"]');
        if (submitBtn) submitBtn.click();
      }
    });

    await new Promise(r => setTimeout(r, 2000));

    // 4. Verify value immediately after saving
    const postSaveVal = await page.evaluate(() => {
      const el = document.getElementById('cfg-operating-close-time');
      return el ? el.value : null;
    });
    console.log('Post-save close time value in DOM:', postSaveVal);
    assert.strictEqual(postSaveVal, '13:00', 'Close time must remain 13:00 and NOT revert to 19:00');

    // Scroll to the button and capture screenshot
    await page.evaluate(() => {
      const btn = document.querySelector('#settingsContactForm .btn-clean-save');
      if (btn) btn.scrollIntoView({ behavior: 'instant', block: 'center' });
    });
    await new Promise(r => setTimeout(r, 500));

    await page.screenshot({
      path: path.join(SCREENSHOTS_DIR, '01_operating_hours_saved_1300.png'),
      fullPage: false
    });
    console.log('📸 Captured 01_operating_hours_saved_1300.png');

    // 5. Verify backend public settings API returns 13:00
    console.log('▶️ Verifying public API settings persistence...');
    const publicSettingsRes = await fetch('http://127.0.0.1:3000/api/public/settings');
    const publicSettings = await publicSettingsRes.json();
    console.log('Public Settings Operating Hours:', publicSettings.operatingHours);
    assert.strictEqual(publicSettings.operatingHours.closeTime, '13:00', 'Public API operatingHours.closeTime must be 13:00');

    // 6. Reload admin page from scratch and verify DOM still displays 13:00
    console.log('▶️ Reloading page from server to verify full persistence...');
    await page.reload({ waitUntil: 'networkidle2' });
    await page.evaluate((tok, usr) => {
      localStorage.setItem('adminToken', tok);
      localStorage.setItem('superAdminToken', tok);
      localStorage.setItem('admin_username', usr.email);
      localStorage.setItem('admin_role', usr.role);
      window.currentLoggedAdminUser = usr;

      if (typeof showAdminDashboardView === 'function') showAdminDashboardView();
      if (typeof switchAdminSubTab === 'function') switchAdminSubTab('settings');
      if (typeof switchSettingsSubTab === 'function') switchSettingsSubTab('contact');
    }, token, loginData.user);

    await new Promise(r => setTimeout(r, 2500));

    const reloadedVal = await page.evaluate(() => {
      const el = document.getElementById('cfg-operating-close-time');
      return el ? el.value : null;
    });
    console.log('Reloaded close time value in DOM:', reloadedVal);
    assert.strictEqual(reloadedVal, '13:00', 'Close time must still be 13:00 after full page reload');

    await page.evaluate(() => {
      const el = document.getElementById('cfg-operating-close-time');
      if (el) el.scrollIntoView({ behavior: 'instant', block: 'center' });
    });
    await new Promise(r => setTimeout(r, 500));

    await page.screenshot({
      path: path.join(SCREENSHOTS_DIR, '02_operating_hours_persisted_after_reload.png'),
      fullPage: false
    });
    console.log('📸 Captured 02_operating_hours_persisted_after_reload.png');

    console.log('✅ ALL OPERATING HOURS TESTS PASSED SUCCESSFULLY!');
  } catch (err) {
    console.error('❌ Test failed:', err);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
