const puppeteer = require('puppeteer');

(async () => {
  console.log('🚀 Investigating user interactions in admin.html...');
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1440,900']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  page.on('console', msg => {
    console.log(`[CONSOLE ${msg.type()}]:`, msg.text());
  });

  page.on('pageerror', err => {
    console.error(`[PAGE ERROR]:`, err.message, err.stack);
  });

  page.on('request', req => {
    if (req.url().includes('/api/')) {
      console.log(`[REQ] ${req.method()} ${req.url()}`);
    }
  });

  page.on('response', res => {
    if (res.url().includes('/api/')) {
      console.log(`[RES ${res.status()}] ${res.url()}`);
    }
  });

  await page.goto('http://127.0.0.1:3000/admin.html', { waitUntil: 'networkidle2' });

  // 1. Log in via form
  console.log('\n--- Logging in through UI form ---');
  await page.type('#admin-username-input', 'nur.beik1237@gmail.com');
  await page.type('#admin-password-input', 'Admin@2026');
  await page.click('button[type="submit"].login-btn');

  await new Promise(r => setTimeout(r, 2000));

  // Check current view
  const currentView = await page.evaluate(() => {
    const visibleView = Array.from(document.querySelectorAll('[id$="-view"]')).find(el => el.style.display !== 'none');
    return visibleView ? visibleView.id : 'NONE';
  });
  console.log('\nCurrent visible view after login:', currentView);

  // 2. Click on "الحجوزات" (subTabRequests)
  console.log('\n--- 2. Clicking on "الحجوزات" (subTabRequests) ---');
  await page.click('#subTabRequests');
  await new Promise(r => setTimeout(r, 2000));

  const afterRequestsClick = await page.evaluate(() => {
    const v = document.getElementById('admin-requests-view');
    const tableRows = document.querySelectorAll('#bookingsTableBody tr');
    const isVisible = v && v.style.display !== 'none';
    const hasLoader = document.querySelector('.spinner, .fa-spinner, .loading-state, #requestsLoading');
    return { isVisible, rowCount: tableRows.length, hasLoader: !!hasLoader };
  });
  console.log('Requests View State:', afterRequestsClick);

  // 3. Click on "البيسيات" (subTabPc)
  console.log('\n--- 3. Clicking on "البيسيات" (subTabPc) ---');
  await page.click('#subTabPc');
  await new Promise(r => setTimeout(r, 2000));

  const afterPcClick = await page.evaluate(() => {
    const v = document.getElementById('admin-pc-view');
    const isVisible = v && v.style.display !== 'none';
    const pcCards = document.querySelectorAll('.pc-status-card, .pc-device-card, [id^="pc-card-"]');
    const hasLoader = document.querySelector('.spinner, .fa-spinner, .loading-state');
    return { isVisible, pcCardsCount: pcCards.length, hasLoader: !!hasLoader };
  });
  console.log('PC View State:', afterPcClick);

  // 4. Click on "التقويم" and then "قاعة أفق"
  console.log('\n--- 4. Clicking on "التقويم" (subTabCalendar) ---');
  await page.click('#subTabCalendar');
  await new Promise(r => setTimeout(r, 2000));

  console.log('\n--- 5. Clicking on "قاعة أفق" in Calendar (#calFilterHallOfoq) ---');
  await page.click('#calFilterHallOfoq');
  await new Promise(r => setTimeout(r, 2000));

  const afterCalendarClick = await page.evaluate(() => {
    const v = document.getElementById('admin-calendar-view');
    const isVisible = v && v.style.display !== 'none';
    const events = document.querySelectorAll('.cal-event, .calendar-event-card');
    return { isVisible, eventCount: events.length };
  });
  console.log('Calendar View State:', afterCalendarClick);

  await browser.close();
})();
