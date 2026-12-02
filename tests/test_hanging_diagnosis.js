const puppeteer = require('puppeteer');

(async () => {
  console.log('🧪 Starting Hanging Diagnosis Test...');
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1440,900']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  const networkStalls = [];
  const activeRequests = new Map();

  page.on('request', req => {
    activeRequests.set(req, { url: req.url(), start: Date.now() });
  });

  page.on('requestfinished', req => {
    const meta = activeRequests.get(req);
    if (meta) {
      const dur = Date.now() - meta.start;
      if (dur > 2000) {
        networkStalls.push({ url: meta.url, duration: dur });
      }
      activeRequests.delete(req);
    }
  });

  page.on('requestfailed', req => {
    const meta = activeRequests.get(req);
    console.error(`❌ Request Failed: ${req.url()} (${req.failure()?.errorText})`);
    if (meta) activeRequests.delete(req);
  });

  page.on('console', msg => {
    if (msg.type() === 'error') {
      console.error(`⚠️ Console Error: ${msg.text()}`);
    }
  });

  page.on('pageerror', err => {
    console.error(`🔴 Page Error: ${err.message}`);
  });

  try {
    // 1. Login to admin
    console.log('\n--- 1. Testing Admin Login & Dashboard Navigation ---');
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
      document.cookie = `token=${tok}; path=/;`;
      document.cookie = `majarra_admin_token=${tok}; path=/;`;
    }, loginData.token, loginData.user || { role: 'superadmin', is_owner: true });

    await page.goto('http://127.0.0.1:3000/admin.html', { waitUntil: 'networkidle2' });
    console.log('✅ Admin page loaded');

    // Click "الحجوزات" (#subTabRequests)
    console.log('▶️ Clicking "الحجوزات" (#subTabRequests)...');
    await page.click('#subTabRequests');
    await new Promise(r => setTimeout(r, 600));
    const requestsVisible = await page.evaluate(() => {
      const v = document.getElementById('admin-requests-view');
      return v && v.style.display !== 'none';
    });
    console.log('Bookings requests view visible:', requestsVisible);

    // Click on a row in Bookings Table
    console.log('▶️ Clicking on a booking row (e.g. Ofoq or first row)...');
    const rowClicked = await page.evaluate(() => {
      const rows = document.querySelectorAll('#bookingsTableBody tr');
      if (rows.length > 0) {
        rows[0].click();
        return true;
      }
      return false;
    });
    console.log('Booking row clicked:', rowClicked);
    await new Promise(r => setTimeout(r, 600));

    // Check if details modal is visible
    const modalVisible = await page.evaluate(() => {
      const m = document.getElementById('booking-details-modal');
      return m && m.style.display !== 'none';
    });
    console.log('Booking details modal visible:', modalVisible);

    // Close details modal
    await page.evaluate(() => {
      if (typeof closeBookingDetailsModal === 'function') closeBookingDetailsModal();
    });
    await new Promise(r => setTimeout(r, 400));

    // Click "البيسيات" (#subTabPc)
    console.log('▶️ Clicking "البيسيات" (#subTabPc)...');
    await page.click('#subTabPc');
    await new Promise(r => setTimeout(r, 800));
    const pcVisible = await page.evaluate(() => {
      const v = document.getElementById('admin-pc-view');
      return v && v.style.display !== 'none';
    });
    console.log('PC view visible:', pcVisible);

    // 2. Testing Public Index -> Ofoq click
    console.log('\n--- 2. Testing Index.html -> Ofoq Click ---');
    await page.goto('http://127.0.0.1:3000/index.html', { waitUntil: 'networkidle2' });
    console.log('✅ Index page loaded');

    // Find and click Ofoq Hall button
    console.log('▶️ Clicking Ofoq hall card button in index.html...');
    const btnClicked = await page.evaluate(() => {
      const btn = document.querySelector('.hall-card-ofoq .btn-hall-booking') ||
                  document.querySelector('.hall-card-ofoq button');
      if (btn) {
        btn.click();
        return true;
      }
      return false;
    });
    console.log('Ofoq button clicked in index:', btnClicked);
    await page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 5000 }).catch(e => console.log('Navigation wait:', e.message));
    console.log('Current URL after ofoq click:', page.url());

    // 3. Testing Public PC Booking page
    console.log('\n--- 3. Testing pc-booking.html ---');
    await page.goto('http://127.0.0.1:3000/pc-booking.html', { waitUntil: 'networkidle2' });
    console.log('✅ pc-booking.html loaded, current URL:', page.url());

    // 4. Check active/stalled requests
    console.log('\n--- 4. Active & Stalled Requests Report ---');
    console.log('Long requests (> 2s):', networkStalls);
    const stillActive = [];
    for (const [req, meta] of activeRequests.entries()) {
      stillActive.push({ url: meta.url, runningForMs: Date.now() - meta.start });
    }
    console.log('Still active requests at end:', stillActive);

  } catch (err) {
    console.error('Test execution error:', err);
  } finally {
    await browser.close();
  }
})();
