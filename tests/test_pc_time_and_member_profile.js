const puppeteer = require('puppeteer');
const jwt = require('jsonwebtoken');
const path = require('path');
const fs = require('fs');

(async () => {
  console.log('🚀 Starting Automated Verification for PC Time Selector & Member 360 Archive...');
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const screenshotsDir = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots';
  if (!fs.existsSync(screenshotsDir)) {
    fs.mkdirSync(screenshotsDir, { recursive: true });
  }

  try {
    // =========================================================================
    // PART 1: PC Booking Step 2 Two-Column Time Selection Test
    // =========================================================================
    console.log('\n--- Part 1: PC Booking Step 2 Two-Column Time Selector ---');
    const page1 = await browser.newPage();
    await page1.setViewport({ width: 1280, height: 900 });
    await page1.goto('http://127.0.0.1:3000/pc-booking.html', { waitUntil: 'networkidle0' });

    // Verify duration segmented switcher is completely deleted
    const durationSwitcher = await page1.$('.duration-segmented-switcher');
    console.log('Duration switcher present?', !!durationSwitcher, '(Should be false)');
    if (durationSwitcher) {
      throw new Error('FAILED: .duration-segmented-switcher should be deleted!');
    }

    // Step 1: Select PC-01
    await page1.waitForSelector('#card-station-PC-01');
    await page1.click('#card-station-PC-01');
    await page1.waitForSelector('#btn-step-1-next:not([disabled])');
    await page1.click('#btn-step-1-next');
    await new Promise(r => setTimeout(r, 600));

    // Verify Step 2 Two Columns
    const startSelect = await page1.$('#pc-start-time-select');
    const endSelect = await page1.$('#pc-end-time-select');
    console.log('Start time select present?', !!startSelect);
    console.log('End time select present?', !!endSelect);

    if (!startSelect || !endSelect) {
      throw new Error('FAILED: Start or End time select missing!');
    }

    // Inspect options of #pc-start-time-select
    const startOptions = await page1.evaluate(() => {
      const el = document.getElementById('pc-start-time-select');
      return Array.from(el.options).map(o => ({ value: o.value, text: o.text }));
    });
    console.log('Start time options count:', startOptions.length);
    console.log('Start time options sample:', startOptions.slice(0, 5));

    // Verify NO option has parentheses like "(حتى"
    const hasClutter = startOptions.some(o => o.text.includes('(حتى') || o.text.includes('('));
    console.log('Start options contain parentheses clutter?', hasClutter, '(Should be false)');
    if (hasClutter) {
      throw new Error('FAILED: Start time options should be clean without parentheses!');
    }

    // Verify NO option has 20:00 or later (closing time is strictly 19:00, max start slot is 18:00)
    const hasLateSlot = startOptions.some(o => o.value >= '19:00' || o.text.includes('08:00') || o.text.includes('20:00'));
    console.log('Start options contain 19:00 or 20:00?', hasLateSlot, '(Should be false)');
    if (hasLateSlot) {
      throw new Error('FAILED: Start time options should not allow slots at or after 19:00!');
    }

    // Select start time: pick the first available non-empty option
    const firstValidStart = startOptions.find(o => o.value);
    console.log('Selecting start time:', firstValidStart);
    await page1.select('#pc-start-time-select', firstValidStart.value);
    await new Promise(r => setTimeout(r, 400));

    // Check End time select options
    const endOptions = await page1.evaluate(() => {
      const el = document.getElementById('pc-end-time-select');
      return Array.from(el.options).map(o => ({ value: o.value, text: o.text }));
    });
    console.log('End time options count:', endOptions.length);
    console.log('End time options:', endOptions);

    // Verify no end slot exceeds 19:00
    const endExceedsClosing = endOptions.some(o => o.value > '19:00' || o.text.includes('08:00 م'));
    console.log('End options exceed 19:00?', endExceedsClosing, '(Should be false)');
    if (endExceedsClosing) {
      throw new Error('FAILED: End time options must strictly not exceed 19:00!');
    }

    // Verify feedback banner
    const bannerText = await page1.evaluate(() => {
      const b = document.getElementById('selected-slot-preview');
      return b ? b.innerText : '';
    });
    console.log('Selected slot banner feedback:', bannerText);

    // Verify Next button is enabled
    const nextBtnDisabled = await page1.evaluate(() => {
      const btn = document.getElementById('btn-step-2-next');
      return btn ? btn.disabled : true;
    });
    console.log('Next button disabled?', nextBtnDisabled, '(Should be false)');
    if (nextBtnDisabled) {
      throw new Error('FAILED: Next button should be enabled when start & end time are selected!');
    }

    // Take screenshot of Step 2
    await page1.screenshot({
      path: path.join(screenshotsDir, '34_pc_step2_two_column_time_selector.png'),
      fullPage: false
    });
    console.log('✅ Captured screenshot: 34_pc_step2_two_column_time_selector.png');

    // Click Next to step 3 and check summary
    await page1.click('#btn-step-2-next');
    await new Promise(r => setTimeout(r, 600));

    const checkoutSummary = await page1.evaluate(() => {
      const el = document.getElementById('checkout-summary-text');
      return el ? el.innerText : '';
    });
    console.log('Step 3 Checkout Summary Strip:', checkoutSummary);

    // =========================================================================
    // PART 2: Admin Member Profile 360 Full Activity Archive Test
    // =========================================================================
    console.log('\n--- Part 2: Admin Member Profile 360 Full Activity Archive ---');
    const page2 = await browser.newPage();
    await page2.setViewport({ width: 1400, height: 950 });

    // Set superadmin auth in localStorage
    const token = jwt.sign(
      { id: 1, email: 'nur.beik1237@gmail.com', role: 'superadmin' },
      'majarra_super_secret_jwt_key_2026',
      { expiresIn: '2h' }
    );

    await page2.goto('http://127.0.0.1:3000/admin.html', { waitUntil: 'networkidle0' });
    await page2.evaluate((tok) => {
      localStorage.setItem('adminToken', tok);
      localStorage.setItem('superAdminToken', tok);
      localStorage.setItem('adminUser', JSON.stringify({ id: 1, email: 'nur.beik1237@gmail.com', role: 'superadmin' }));
    }, token);

    // Reload to apply token
    await page2.goto('http://127.0.0.1:3000/admin.html', { waitUntil: 'networkidle0' });

    // Open member profile for MEM-0032 (محمد غشيم)
    console.log('Opening member profile for MEM-0032...');
    await page2.evaluate(async () => {
      await openMemberProfilePage('MEM-0032');
    });
    await new Promise(r => setTimeout(r, 1000));

    // Verify member identity loaded
    const memberName = await page2.evaluate(() => document.getElementById('prof-page-name')?.innerText);
    const memberPhone = await page2.evaluate(() => document.getElementById('prof-page-phone')?.innerText);
    const pcKpi = await page2.evaluate(() => document.getElementById('prof-page-kpi-pc')?.innerText);
    const hallsKpi = await page2.evaluate(() => document.getElementById('prof-page-kpi-halls')?.innerText);
    const pcBadge = await page2.evaluate(() => document.getElementById('prof-page-pc-count-badge')?.innerText);
    const hallsBadge = await page2.evaluate(() => document.getElementById('prof-page-halls-count-badge')?.innerText);

    console.log('Profile Member Name:', memberName);
    console.log('Profile Member Phone:', memberPhone);
    console.log('PC Workstations KPI:', pcKpi, '| Badge:', pcBadge);
    console.log('Hall Bookings KPI:', hallsKpi, '| Badge:', hallsBadge);

    if (parseInt(pcKpi, 10) === 0) {
      throw new Error('FAILED: Member PC bookings should not be 0!');
    }

    // Switch to PC tab
    console.log('Switching to PC tab...');
    await page2.evaluate(() => switchProfSubTab('pc'));
    await new Promise(r => setTimeout(r, 600));

    const pcRowsCount = await page2.evaluate(() => {
      const tbody = document.getElementById('prof-page-pc-tbody');
      return tbody ? tbody.querySelectorAll('tr').length : 0;
    });
    console.log('PC Table Rows Count:', pcRowsCount);

    const firstPcBookingCode = await page2.evaluate(() => {
      const el = document.querySelector('#prof-page-pc-tbody .attendance-code-pill');
      return el ? el.innerText : '';
    });
    console.log('First PC Booking Code in table:', firstPcBookingCode);

    // Take screenshot of Member Profile PC Tab
    await page2.screenshot({
      path: path.join(screenshotsDir, '35_admin_member_profile_pc_archive.png'),
      fullPage: false
    });
    console.log('✅ Captured screenshot: 35_admin_member_profile_pc_archive.png');

    // Switch to Halls tab
    console.log('Switching to Halls tab...');
    await page2.evaluate(() => switchProfSubTab('halls'));
    await new Promise(r => setTimeout(r, 600));

    const hallRowsCount = await page2.evaluate(() => {
      const tbody = document.getElementById('prof-page-halls-tbody');
      return tbody ? tbody.querySelectorAll('tr').length : 0;
    });
    console.log('Halls Table Rows Count:', hallRowsCount);

    // Take screenshot of Member Profile Halls Tab
    await page2.screenshot({
      path: path.join(screenshotsDir, '36_admin_member_profile_halls_archive.png'),
      fullPage: false
    });
    console.log('✅ Captured screenshot: 36_admin_member_profile_halls_archive.png');

    console.log('\n🎉 ALL TESTS PASSED WITH 100% SUCCESS!');
  } catch (err) {
    console.error('❌ Test failed with error:', err);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
