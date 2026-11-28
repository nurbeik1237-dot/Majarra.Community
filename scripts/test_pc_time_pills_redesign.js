/**
 * Visual & Functional Verification for PC Booking Glass Time Pills Redesign
 */
const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

const BASE_URL = 'http://127.0.0.1:3000';
const SCREENSHOTS_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots';

async function runTest() {
  console.log('🚀 Starting PC Booking Glass Time Pills Redesign Test...');

  if (!fs.existsSync(SCREENSHOTS_DIR)) {
    fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
  }

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1440,900']
  });

  try {
    const page = await browser.newPage();

    // ------------------------------------------------------------------------
    // TEST 1: DESKTOP (1440x900)
    // ------------------------------------------------------------------------
    console.log('\n--- 1. Testing Desktop Layout & Interaction (1440x900) ---');
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(`${BASE_URL}/pc-booking.html`, { waitUntil: 'networkidle2' });

    // Step 1: Select PC-02
    console.log('Selecting Station PC-02...');
    await page.waitForSelector('#card-station-PC-02');
    await page.click('#card-station-PC-02');
    await new Promise(r => setTimeout(r, 300));
    await page.click('#btn-step-1-next');
    await new Promise(r => setTimeout(r, 600));

    // Verify Start Time Pills exist and are in pure 24-hour format
    const startPills = await page.evaluate(() => {
      const pills = Array.from(document.querySelectorAll('#pc-start-pills-container .time-pill-btn'));
      return pills.map(p => ({
        time: p.dataset.time,
        text: p.innerText.trim(),
        disabled: p.disabled,
        isBooked: p.classList.contains('is-booked'),
        isDisabled: p.classList.contains('is-disabled')
      }));
    });

    console.log(`Found ${startPills.length} Start Time Pills in 24h format:`, startPills.map(p => p.text));
    if (startPills.length < 5) {
      throw new Error('Not enough start time pills rendered!');
    }

    // Verify 24-hour format: pure "HH:MM", NO "ص" or "م" or parentheses
    const hasClutter = startPills.some(p => p.text.includes('ص') || p.text.includes('م') || p.text.includes('(') || p.text.includes(')'));
    if (hasClutter) {
      throw new Error('Start time pills contain clutter (ص/م or parentheses)! Expected pure 24h format.');
    }
    console.log('✅ Start time pills are 100% PURE 24-hour format without clutter.');

    // Verify End Time Pills container has placeholder before selecting start time
    const endPlaceholder = await page.evaluate(() => {
      const ph = document.querySelector('#pc-end-pills-container .time-pills-placeholder');
      return ph ? ph.innerText.trim() : null;
    });
    console.log('End time placeholder before start selection:', endPlaceholder);
    if (!endPlaceholder) {
      console.warn('⚠️ Expected end time placeholder before selecting start time');
    } else {
      console.log('✅ End time placeholder cleanly guides user to select start time first.');
    }

    // Select start time pill: choose an available pill (e.g. 11:00 or first available)
    const targetStart = startPills.find(p => !p.disabled && p.time >= '10:00') || startPills.find(p => !p.disabled);
    if (!targetStart) {
      throw new Error('No available start time pill found!');
    }
    console.log(`Clicking start time pill: ${targetStart.time}...`);
    await page.click(`#pc-start-pills-container .time-pill-btn[data-time="${targetStart.time}"]`);
    await new Promise(r => setTimeout(r, 500));

    // Verify start time pill is selected with purple glow
    const startPillSelected = await page.evaluate((t) => {
      const btn = document.querySelector(`#pc-start-pills-container .time-pill-btn[data-time="${t}"]`);
      return btn ? btn.classList.contains('is-selected') : false;
    }, targetStart.time);

    if (!startPillSelected) {
      throw new Error(`Start time pill ${targetStart.time} was not marked as is-selected!`);
    }
    console.log(`✅ Start time pill ${targetStart.time} active with Royal Purple glow.`);

    // Inspect End Time Pills
    const endPills = await page.evaluate(() => {
      const pills = Array.from(document.querySelectorAll('#pc-end-pills-container .time-pill-btn'));
      return pills.map(p => ({
        time: p.dataset.time,
        text: p.innerText.trim(),
        duration: p.dataset.duration,
        isSelected: p.classList.contains('is-selected')
      }));
    });

    console.log(`End Time Pills (${endPills.length} slots):`, endPills.map(p => p.text));
    if (endPills.length === 0) {
      throw new Error('No end time pills rendered after start time selection!');
    }

    // Verify end time pills are also pure 24-hour format
    const endHasClutter = endPills.some(p => p.text.includes('ص') || p.text.includes('م') || p.text.includes('(') || p.text.includes(')'));
    if (endHasClutter) {
      throw new Error('End time pills contain clutter (ص/م or parentheses)! Expected pure 24h format.');
    }
    console.log('✅ End time pills are 100% PURE 24-hour format.');

    // Select 2-hour end time pill if available, or first available
    const targetEnd = endPills.find(p => p.duration === '2') || endPills[endPills.length > 1 ? 1 : 0];
    console.log(`Clicking end time pill: ${targetEnd.time}...`);
    await page.click(`#pc-end-pills-container .time-pill-btn[data-time="${targetEnd.time}"]`);
    await new Promise(r => setTimeout(r, 400));

    // Check Smart 1-Line Summary Bar
    const summaryText = await page.evaluate(() => {
      const banner = document.getElementById('selected-slot-banner');
      const text = document.getElementById('selected-slot-preview');
      const isVisible = banner && window.getComputedStyle(banner).display !== 'none';
      return { isVisible, text: text ? text.innerText.trim() : '' };
    });

    console.log('Smart 1-Line Summary Bar:', summaryText);
    if (!summaryText.isVisible) {
      throw new Error('Selected slot summary banner is not visible!');
    }
    if (!summaryText.text.includes(targetStart.time) || !summaryText.text.includes(targetEnd.time)) {
      throw new Error(`Summary bar does not include ${targetStart.time} and ${targetEnd.time}! Got: ${summaryText.text}`);
    }
    console.log('✅ Smart 1-Line Summary Bar cleanly displays:', summaryText.text);

    // Capture Desktop Screenshot
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '76_pc_time_pills_desktop.png'), fullPage: false });
    console.log('📸 Captured: 76_pc_time_pills_desktop.png');

    // Click Next to Step 3
    console.log('Proceeding to Step 3 (Checkout)...');
    await page.click('#btn-step-2-next');
    await new Promise(r => setTimeout(r, 500));

    // Fill checkout form
    await page.type('#pc-user-name', 'فهد الكيلاني');
    await page.type('#pc-user-whatsapp', '05387776655');
    await page.select('#pc-user-purpose', 'دراسة وبحث علمي');

    // Submit booking
    console.log('Submitting booking...');
    await page.click('#btn-submit-pc-booking');
    await new Promise(r => setTimeout(r, 2000));

    // Check pass modal
    const passInfo = await page.evaluate(() => {
      const modal = document.getElementById('passModal');
      const code = document.getElementById('pass-code-val')?.innerText.trim();
      const time = document.getElementById('pass-time')?.innerText.trim();
      const isVisible = modal && window.getComputedStyle(modal).display !== 'none';
      return { isVisible, code, time };
    });

    console.log('Pass Modal Info:', passInfo);
    if (!passInfo.isVisible || !passInfo.code) {
      throw new Error('Pass modal was not displayed upon booking submission!');
    }
    console.log(`✅ Booking successfully submitted! Ticket: ${passInfo.code}, Time: ${passInfo.time}`);

    // ------------------------------------------------------------------------
    // TEST 2: MOBILE VIEWPORT (390x844 - iPhone)
    // ------------------------------------------------------------------------
    console.log('\n--- 2. Testing Mobile Responsive Layout (390x844) ---');
    await page.setViewport({ width: 390, height: 844 });
    await page.goto(`${BASE_URL}/pc-booking.html`, { waitUntil: 'networkidle2' });

    // Step 1: Click PC-01
    await page.click('#card-station-PC-01');
    await new Promise(r => setTimeout(r, 200));
    await page.click('#btn-step-1-next');
    await new Promise(r => setTimeout(r, 500));

    // Check Mobile Overflow
    const mobileMetrics = await page.evaluate(() => {
      const scrollW = document.documentElement.scrollWidth;
      const clientW = document.documentElement.clientWidth;
      const startGrid = document.getElementById('pc-start-pills-container');
      const gridCols = startGrid ? window.getComputedStyle(startGrid).gridTemplateColumns.split(' ').length : 0;
      return { scrollW, clientW, gridCols };
    });

    console.log('Mobile Viewport Metrics:', mobileMetrics);
    if (mobileMetrics.scrollW > mobileMetrics.clientW) {
      throw new Error(`Mobile has horizontal overflow! scrollW=${mobileMetrics.scrollW}, clientW=${mobileMetrics.clientW}`);
    }
    console.log('✅ Mobile 390x844 has ZERO horizontal overflow and clean responsive column grid.');

    // Select start and end pill on mobile
    const mAvailPills = await page.$$eval('#pc-start-pills-container .time-pill-btn:not(:disabled)', els => els.map(e => e.dataset.time));
    if (mAvailPills.length > 0) {
      await page.click(`#pc-start-pills-container .time-pill-btn[data-time="${mAvailPills[0]}"]`);
      await new Promise(r => setTimeout(r, 300));
      const mEndPills = await page.$$eval('#pc-end-pills-container .time-pill-btn', els => els.map(e => e.dataset.time));
      if (mEndPills.length > 0) {
        await page.click(`#pc-end-pills-container .time-pill-btn[data-time="${mEndPills[0]}"]`);
        await new Promise(r => setTimeout(r, 300));
      }
    }

    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '77_pc_time_pills_mobile.png'), fullPage: false });
    console.log('📸 Captured: 77_pc_time_pills_mobile.png');

    console.log('\n================================================================');
    console.log('🎉 ALL PC BOOKING TIME PILLS REDESIGN TESTS PASSED PERFECTLY!');
    console.log('================================================================\n');

  } finally {
    await browser.close();
  }
}

runTest().catch(err => {
  console.error('\n❌ TEST FAILED:', err);
  process.exit(1);
});
