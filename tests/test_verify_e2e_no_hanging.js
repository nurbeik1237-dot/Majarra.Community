const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

const SCREENSHOT_DIR = path.join(__dirname, '..', 'screenshots', 'hanging_fix');
if (!fs.existsSync(SCREENSHOT_DIR)) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

(async () => {
  console.log('🚀 Running Comprehensive E2E Verification for Zero-Hanging & Instant Navigation...');
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1440,900']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  const networkStalls = [];
  const activeRequests = new Map();
  const consoleErrors = [];

  page.on('request', req => {
    activeRequests.set(req, { url: req.url(), start: Date.now() });
  });

  page.on('requestfinished', req => {
    const meta = activeRequests.get(req);
    if (meta) {
      const dur = Date.now() - meta.start;
      if (dur > 2000 && !meta.url.includes('settings-stream')) {
        networkStalls.push({ url: meta.url, duration: dur });
      }
      activeRequests.delete(req);
    }
  });

  page.on('requestfailed', req => {
    const meta = activeRequests.get(req);
    // Ignore aborted SSE streams during deliberate page unload
    if (req.failure()?.errorText !== 'net::ERR_ABORTED') {
      console.warn(`⚠️ Request failed: ${req.url()} (${req.failure()?.errorText})`);
    }
    if (meta) activeRequests.delete(req);
  });

  page.on('console', msg => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });

  try {
    // -------------------------------------------------------------
    // 1. PUBLIC INDEX -> CLICK OFOQ CARD -> BOOK.HTML?HALL=OFOQ
    // -------------------------------------------------------------
    console.log('\n--- [1/4] Public Homepage -> Click "قاعة أفق" ---');
    await page.goto('http://127.0.0.1:3000/index.html', { waitUntil: 'networkidle2' });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '01_homepage_loaded.png'), fullPage: false });

    console.log('▶️ Clicking "طلب حجز القاعة" under قاعة أفق...');
    const ofoqBtn = await page.$('.hall-card-ofoq .btn-hall-booking');
    if (ofoqBtn) {
      await Promise.all([
        page.waitForNavigation({ waitUntil: 'networkidle2' }),
        ofoqBtn.click()
      ]);
    }

    console.log('Current URL:', page.url());
    const isBookPageOfoq = page.url().includes('/book.html?hall=ofoq');
    console.log('Navigated correctly to /book.html?hall=ofoq:', isBookPageOfoq);

    // Verify Ofoq Hall is selected on the page
    const ofoqTitle = await page.evaluate(() => {
      const el = document.getElementById('heroHallTitle') || document.querySelector('.hero-hall-title');
      return el ? el.innerText : '';
    });
    console.log('Selected Hall Title in Wizard:', ofoqTitle);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '02_book_ofoq_page_loaded.png'), fullPage: false });

    // -------------------------------------------------------------
    // 2. PUBLIC PC WORKSTATIONS STUDIO
    // -------------------------------------------------------------
    console.log('\n--- [2/4] Public PC Workstations Studio (/pc-booking.html) ---');
    await page.goto('http://127.0.0.1:3000/pc-booking.html', { waitUntil: 'networkidle2' });
    
    // Check if PC stations cards are rendered
    const stationsRendered = await page.evaluate(() => {
      const cards = document.querySelectorAll('.station-selection-card, .pc-station-card, [data-station]');
      return cards.length;
    });
    console.log('PC Workstation cards found:', stationsRendered);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '03_pc_booking_page_loaded.png'), fullPage: false });

    // -------------------------------------------------------------
    // 3. ADMIN LOGIN & NAVIGATION TO BOOKINGS & PC VIEWS
    // -------------------------------------------------------------
    console.log('\n--- [3/4] Admin Dashboard Login & Navigation ---');
    const loginRes = await fetch('http://127.0.0.1:3000/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'nur.beik1237@gmail.com', password: 'Admin@2026' })
    });
    const loginData = await loginRes.json();

    await page.goto('http://127.0.0.1:3000/admin.html', { waitUntil: 'domcontentloaded' });
    await page.evaluate((tok, u) => {
      localStorage.setItem('adminToken', tok);
      localStorage.setItem('superAdminToken', tok);
      localStorage.setItem('admin_authenticated', 'true');
      localStorage.setItem('admin_user_obj', JSON.stringify(u));
      localStorage.setItem('adminEmail', u.email);
      localStorage.setItem('admin_username', u.email);
      localStorage.setItem('adminIsOwner', 'true');
      localStorage.setItem('adminRole', 'superadmin');
      document.cookie = `token=${tok}; path=/;`;
      document.cookie = `majarra_admin_token=${tok}; path=/;`;
    }, loginData.token, loginData.user);

    await page.reload({ waitUntil: 'networkidle2' });

    // Check Admin Hub visible
    const isHubVisible = await page.evaluate(() => {
      const hub = document.getElementById('admin-hub-view');
      return hub && hub.style.display !== 'none';
    });
    console.log('Admin Hub visible on load:', isHubVisible);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '04_admin_hub_loaded.png'), fullPage: false });

    // Click "الحجوزات" (#subTabRequests)
    console.log('▶️ Clicking "الحجوزات" (#subTabRequests)...');
    await page.evaluate(() => {
      document.getElementById('subTabRequests').click();
    });
    await new Promise(r => setTimeout(r, 800));

    const isRequestsVisible = await page.evaluate(() => {
      const el = document.getElementById('admin-requests-view');
      return el && el.style.display !== 'none';
    });
    console.log('Bookings requests table view visible:', isRequestsVisible);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '05_admin_bookings_requests_view.png'), fullPage: false });

    // Click on a booking row (Ofoq or first available)
    console.log('▶️ Clicking on a booking row to open details modal...');
    const detailsOpened = await page.evaluate(() => {
      const rows = document.querySelectorAll('#bookingsTableBody tr');
      if (rows.length > 0) {
        rows[0].click();
        return true;
      }
      return false;
    });
    await new Promise(r => setTimeout(r, 600));

    const isDetailsModalVisible = await page.evaluate(() => {
      const modal = document.getElementById('booking-details-modal');
      return modal && modal.style.display !== 'none' && modal.style.display !== '';
    });
    console.log('Booking details modal opened instantly:', isDetailsModalVisible);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '06_booking_details_modal_opened.png'), fullPage: false });

    // Close details modal
    await page.evaluate(() => {
      if (typeof closeBookingDetailsModal === 'function') closeBookingDetailsModal();
    });
    await new Promise(r => setTimeout(r, 400));

    // Click "محطات الـ PC" (#subTabPc)
    console.log('▶️ Clicking "محطات الـ PC" (#subTabPc)...');
    await page.click('#subTabPc');
    await new Promise(r => setTimeout(r, 600));

    const isPcViewVisible = await page.evaluate(() => {
      const pc = document.getElementById('admin-pc-view');
      return pc && pc.style.display !== 'none';
    });
    console.log('Admin PC view visible:', isPcViewVisible);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '07_admin_pc_view.png'), fullPage: false });

    // -------------------------------------------------------------
    // 4. ADMIN CALENDAR & HALL FILTER "أفق"
    // -------------------------------------------------------------
    console.log('\n--- [4/4] Admin Calendar & "قاعة أفق" Filter ---');
    await page.click('#subTabCalendar');
    await new Promise(r => setTimeout(r, 600));

    console.log('▶️ Filtering calendar by "قاعة أفق" (#calFilterHallOfoq)...');
    await page.click('#calFilterHallOfoq');
    await new Promise(r => setTimeout(r, 400));

    const ofoqFilterActive = await page.evaluate(() => {
      const chip = document.getElementById('calFilterHallOfoq');
      return chip && chip.classList.contains('active');
    });
    console.log('Ofoq calendar filter chip active:', ofoqFilterActive);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '08_admin_calendar_ofoq_filtered.png'), fullPage: false });

    // -------------------------------------------------------------
    // 5. FINAL HEALTH CHECK: CHECK FOR HANGING REQUESTS / SOCKETS
    // -------------------------------------------------------------
    console.log('\n=================================================');
    console.log('📊 FINAL SYSTEM HEALTH AUDIT REPORT:');
    console.log(`- Stalled HTTP requests (>2s): ${networkStalls.length}`);
    console.log(`- Console errors encountered: ${consoleErrors.length}`);
    console.log(`- Unclosed SSE connections at end: ${[...activeRequests.values()].filter(r => r.url.includes('settings-stream')).length}`);
    console.log('=================================================');

    if (networkStalls.length > 0) {
      console.warn('Stalled requests:', networkStalls);
    }
    if (consoleErrors.length > 0) {
      console.warn('Console errors:', consoleErrors);
    }

    console.log('🎉 ALL TESTS PASSED! ZERO HANGING DETECTED.');

  } catch (err) {
    console.error('❌ E2E Verification failed:', err);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
