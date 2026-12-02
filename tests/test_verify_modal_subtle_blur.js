const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const SCREENSHOTS_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots/modal_backdrop';
fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });

(async () => {
  console.log('🚀 Starting Modal Subtle Isolation & Blur Verification Test...');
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

    // 2. Open Admin Page
    console.log('▶️ Loading admin page...');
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
      if (typeof switchAdminSubTab === 'function') switchAdminSubTab('requests');
    }, token, loginData.user);

    await new Promise(r => setTimeout(r, 2000));

    // 3. Open Booking Details Modal
    console.log('▶️ Opening booking details modal...');
    const modalOpened = await page.evaluate(() => {
      const modal = document.getElementById('booking-details-modal');
      if (modal) {
        modal.style.display = 'flex';
        return true;
      }
      return false;
    });

    assert.ok(modalOpened, 'Modal must exist in DOM');
    await new Promise(r => setTimeout(r, 600));

    // 4. Verify Computed Styles of Backdrop
    console.log('▶️ Inspecting backdrop computed styles...');
    const backdropStyles = await page.evaluate(() => {
      const modal = document.getElementById('booking-details-modal');
      const cs = window.getComputedStyle(modal);
      return {
        bg: cs.backgroundColor,
        filter: cs.backdropFilter || cs.webkitBackdropFilter || 'none',
        display: cs.display,
        zIndex: cs.zIndex
      };
    });

    console.log('Computed Backdrop Styles:', backdropStyles);
    assert.notStrictEqual(backdropStyles.bg, 'rgba(0, 0, 0, 0)', 'Backdrop background must not be fully transparent');
    assert.ok(backdropStyles.filter.includes('blur(5px)') || backdropStyles.filter.includes('blur'), 'Backdrop filter must have blur');

    // 5. Capture screenshot of booking modal with subtle isolation & blur
    const shotPath1 = path.join(SCREENSHOTS_DIR, '01_booking_modal_subtle_isolation.png');
    await page.screenshot({ path: shotPath1, fullPage: false });
    console.log('📸 Saved screenshot:', shotPath1);

    // 6. Test PC Action Modal
    console.log('▶️ Testing PC Action Modal...');
    await page.evaluate(() => {
      const m1 = document.getElementById('booking-details-modal');
      if (m1) m1.style.display = 'none';
      const m2 = document.getElementById('pcActionModal');
      if (m2) m2.style.display = 'flex';
    });
    await new Promise(r => setTimeout(r, 600));

    const pcStyles = await page.evaluate(() => {
      const modal = document.getElementById('pcActionModal');
      const cs = window.getComputedStyle(modal);
      return {
        bg: cs.backgroundColor,
        filter: cs.backdropFilter || cs.webkitBackdropFilter || 'none'
      };
    });
    console.log('PC Modal Backdrop Styles:', pcStyles);
    assert.notStrictEqual(pcStyles.bg, 'rgba(0, 0, 0, 0)', 'PC Backdrop background must not be fully transparent');

    const shotPath2 = path.join(SCREENSHOTS_DIR, '02_pc_modal_subtle_isolation.png');
    await page.screenshot({ path: shotPath2, fullPage: false });
    console.log('📸 Saved screenshot:', shotPath2);

    console.log('✅ All subtle isolation & blur tests PASSED cleanly!');
  } catch (err) {
    console.error('❌ Test failed:', err);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
