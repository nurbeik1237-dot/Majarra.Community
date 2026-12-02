const puppeteer = require('puppeteer');
const assert = require('assert');
const { dbRun } = require('../config/database');

const BASE_URL = 'http://127.0.0.1:3000';
const delay = ms => new Promise(r => setTimeout(r, ms));

async function runZeroFlashTest() {
  console.log('\n===============================================================');
  console.log('🛡️  TESTING ZERO LOGIN FLASH ON BACK NAVIGATION ACROSS ALL PAGES');
  console.log('===============================================================\n');

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  let createdBookingId = null;

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });

    // 1. Guest visits admin.html -> Login view MUST be visible immediately
    await page.goto(`${BASE_URL}/admin.html`, { waitUntil: 'networkidle2' });
    const guestBootState = await page.evaluate(() => document.documentElement.getAttribute('data-auth-boot'));
    const guestLoginVisible = await page.$eval('#admin-login-view', el => window.getComputedStyle(el).display !== 'none');
    assert.strictEqual(guestBootState, 'guest', 'Guest boot state should be guest');
    assert.strictEqual(guestLoginVisible, true, 'Login view must be visible for unauthenticated guest');
    console.log('✅ [PASS] 1. Unauthenticated guest sees login screen cleanly');

    // 2. Log in as Owner
    await page.type('#admin-username-input', 'nur.beik1237@gmail.com');
    await page.type('#admin-password-input', 'Admin@2026');
    await page.click('button.login-btn');
    await page.waitForSelector('#admin-dashboard-view', { visible: true, timeout: 8000 });
    console.log('✅ [PASS] 2. Owner logged into Admin Dashboard');

    // Install frame-level detector BEFORE any subsequent page load!
    // Checks every animation frame & DOM mutation from microsecond 0 if #admin-login-view is EVER visible.
    await page.evaluateOnNewDocument(() => {
      window.__loginFlashDetected = false;
      window.__loginFlashFrames = 0;

      function checkFlash() {
        const loginEl = document.getElementById('admin-login-view');
        if (loginEl) {
          const disp = window.getComputedStyle(loginEl).display;
          if (disp !== 'none') {
            window.__loginFlashDetected = true;
            window.__loginFlashFrames++;
          }
        }
      }

      const obs = new MutationObserver(checkFlash);
      obs.observe(document.documentElement, { childList: true, subtree: true, attributes: true });

      function loop() {
        checkFlash();
        requestAnimationFrame(loop);
      }
      requestAnimationFrame(loop);
    });

    // 3. Create a quick booking via API so we have a real voucher to test
    const testDate = new Date(Date.now() + 3 * 86400000).toISOString().split('T')[0];
    const bookingRes = await page.evaluate(async (d) => {
      const r = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizerName: 'اختبار الرجوع السلس',
          whatsappNumber: '05551234567',
          email: 'testback@majarra.org',
          applicantCategory: 'volunteer',
          entityType: 'فريق تطوعي',
          executorName: 'فريق مجرة',
          eventType: 'ورشة عمل',
          hallName: 'قاعة أفــُـق',
          eventTitle: 'فحص عدم ظهور شاشة الدخول',
          eventDescription: 'فحص عملي شامل لزر الرجوع',
          attendeesCount: 20,
          startDate: d,
          endDate: d,
          startTime: '12:00',
          endTime: '14:00',
          sessionType: 'single'
        })
      });
      return r.json();
    }, testDate);

    createdBookingId = bookingRes.bookingId;
    assert.ok(createdBookingId, 'Test booking created');
    assert.ok(bookingRes.receiptUrl.includes('from=public'), 'Public receiptUrl includes from=public');
    console.log(`✅ [PASS] 3. Created temporary booking ${createdBookingId} (receiptUrl: ${bookingRes.receiptUrl})`);

    // 4. Navigate to Voucher from Admin context (same tab) and click "الرجوع"
    const adminToken = await page.evaluate(() => localStorage.getItem('adminToken'));
    await page.goto(`${BASE_URL}/voucher/${createdBookingId}?admin=1&from=admin&token=${encodeURIComponent(adminToken)}`, { waitUntil: 'networkidle2' });

    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle2' }),
      page.click('#btnVoucherBack')
    ]);

    const flashAfterVoucher = await page.evaluate(() => ({
      flashed: window.__loginFlashDetected,
      frames: window.__loginFlashFrames,
      bootAttr: document.documentElement.getAttribute('data-auth-boot'),
      dashVisible: window.getComputedStyle(document.getElementById('admin-dashboard-view')).display !== 'none',
      loginVisible: window.getComputedStyle(document.getElementById('admin-login-view')).display !== 'none'
    }));

    assert.strictEqual(flashAfterVoucher.flashed, false, `Login view flashed for ${flashAfterVoucher.frames} frames after Voucher Back!`);
    assert.strictEqual(flashAfterVoucher.dashVisible, true, 'Dashboard must be visible immediately after Voucher Back');
    assert.strictEqual(flashAfterVoucher.loginVisible, false, 'Login view must remain hidden');
    console.log('✅ [PASS] 4. Voucher -> "الرجوع" -> Admin Dashboard: 0 login flash frames detected!');

    // 5. Navigate from Admin -> builder.html -> click "العودة للإدارة"
    await page.goto(`${BASE_URL}/builder.html`, { waitUntil: 'networkidle2' });
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle2' }),
      page.click('.majarra-back-btn')
    ]);

    const flashAfterBuilder = await page.evaluate(() => ({
      flashed: window.__loginFlashDetected,
      frames: window.__loginFlashFrames,
      dashVisible: window.getComputedStyle(document.getElementById('admin-dashboard-view')).display !== 'none'
    }));
    assert.strictEqual(flashAfterBuilder.flashed, false, 'Login view flashed after Builder Back!');
    assert.strictEqual(flashAfterBuilder.dashVisible, true, 'Dashboard visible after Builder Back');
    console.log('✅ [PASS] 5. Builder -> "العودة للإدارة" -> Admin Dashboard: 0 login flash frames detected!');

    // 6. Reload admin.html directly -> 0 login flash frames
    await page.reload({ waitUntil: 'networkidle2' });
    const flashAfterReload = await page.evaluate(() => ({
      flashed: window.__loginFlashDetected,
      dashVisible: window.getComputedStyle(document.getElementById('admin-dashboard-view')).display !== 'none'
    }));
    assert.strictEqual(flashAfterReload.flashed, false, 'Login view flashed on Admin reload!');
    assert.strictEqual(flashAfterReload.dashVisible, true, 'Dashboard visible after reload');
    console.log('✅ [PASS] 6. Admin hard reload: 0 login flash frames detected!');

    // 7. Public Voucher Back (even while adminToken exists in localStorage!) -> must go to bio.html, NOT admin.html
    // First accept booking so public receipt token works or use receiptUrl with admin cookie cleared? Note: admin token in localStorage doesn't set header on GET, wait: public pending voucher requires accepted status unless admin cookie exists. Since Owner logged in, cookie exists so GET /voucher/... renders!
    await page.goto(`${BASE_URL}${bookingRes.receiptUrl}`, { waitUntil: 'networkidle2' });
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle2' }),
      page.click('#btnVoucherBack')
    ]);
    assert.ok(page.url().includes('/bio.html'), `Expected public voucher back to land on /bio.html, got ${page.url()}`);
    console.log('✅ [PASS] 7. Public Voucher -> "الرجوع" lands cleanly on /bio.html (never hijacked to admin.html)');

  } finally {
    if (createdBookingId) {
      await dbRun('DELETE FROM bookings WHERE id = ?', [createdBookingId]);
      console.log(`🧹 Cleaned temporary test booking ${createdBookingId}`);
    }
    await browser.close();
  }

  console.log('\n🎉 ALL 7/7 ZERO-FLASH & SMART BACK NAVIGATION TESTS PASSED!\n');
}

runZeroFlashTest().catch(err => {
  console.error('❌ Zero-Flash Test Failed:', err);
  process.exit(1);
});
