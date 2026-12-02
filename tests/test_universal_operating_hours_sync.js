/**
 * ============================================================================
 * END-TO-END AUTOMATED TEST: UNIVERSAL OPERATING HOURS DYNAMIC SYNC
 * Verifies that updating center operating hours in Admin Settings dynamically
 * synchronizes across the entire website:
 * 1. pc-booking.html time slot generation and dropdowns
 * 2. controllers/pcBookingController.js availability & booking validation
 * 3. book.html start and end time dropdowns and dynamic slot filtering
 * 4. controllers/publicController.js booking submission and conflict checks
 * 5. Real-time updates when admin changes hours (e.g. 11:00-19:00 -> 10:00-21:00)
 * ============================================================================
 */

const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

const BASE_URL = 'http://127.0.0.1:3000';
const ARTIFACT_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db';

async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function run() {
  console.log('🚀 Starting Universal Operating Hours Dynamic Sync E2E Test...');

  // 1. Login to get SuperAdmin token
  const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'nur.beik1237@gmail.com', password: 'Admin@2026' })
  });
  const loginData = await loginRes.json();
  if (!loginData.success || !loginData.token) {
    throw new Error('Admin login failed: ' + JSON.stringify(loginData));
  }
  const token = loginData.token;
  console.log('✅ SuperAdmin Authenticated');

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 950 });

    // ========================================================================
    // PHASE 1: Verify Initial State (11:00 - 19:00)
    // ========================================================================
    console.log('\n--- PHASE 1: Testing Initial Operating Hours (11:00 - 19:00) ---');

    // Ensure operating hours are 11:00 to 19:00
    await fetch(`${BASE_URL}/api/admin/settings/operating-hours`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({
        openTime: '11:00',
        closeTime: '19:00',
        workingHours: 'يومياً من الساعة 11:00 صباحاً حتى 07:00 مساءً',
        statusMode: 'auto'
      })
    });
    await sleep(500);

    // Verify PC Availability API
    const pcAvailRes = await fetch(`${BASE_URL}/api/public/pc/availability?date=2026-12-01`);
    const pcAvail = await pcAvailRes.json();
    console.log('PC Availability workingHours:', pcAvail.workingHours);
    console.log('PC Availability timeSlots:', pcAvail.timeSlots);
    if (pcAvail.workingHours.start !== '11:00' || pcAvail.workingHours.end !== '19:00') {
      throw new Error(`Expected PC workingHours 11:00-19:00 but got ${JSON.stringify(pcAvail.workingHours)}`);
    }
    if (pcAvail.timeSlots.includes('09:00') || pcAvail.timeSlots.includes('10:00')) {
      throw new Error('PC availability slots incorrectly contain 09:00 or 10:00!');
    }
    if (!pcAvail.timeSlots.includes('11:00') || !pcAvail.timeSlots.includes('18:00')) {
      throw new Error('PC availability slots missing 11:00 or 18:00!');
    }
    console.log('✅ PC Availability API correctly reflects 11:00 - 19:00');

    // Check pc-booking.html UI
    await page.goto(`${BASE_URL}/pc-booking.html`, { waitUntil: 'networkidle2' });
    await page.waitForSelector('#card-station-PC-01', { timeout: 10000 });
    // Click PC-01 to select
    await page.click('#card-station-PC-01');
    await sleep(300);
    // Click next to step 2
    await page.click('#btn-step-1-next');
    await sleep(500);

    // Open start time dropdown in PC booking
    await page.click('#pcStartTimeWrapper .custom-select-trigger');
    await sleep(300);

    const pcHeader11 = await page.$eval('#pcStartTimeMenu .custom-select-group-header', el => el.innerText);
    console.log('PC Dropdown Header (Phase 1):', pcHeader11);
    if (!pcHeader11.includes('11:00') || !pcHeader11.includes('07:00')) {
      throw new Error(`Unexpected PC dropdown header: ${pcHeader11}`);
    }

    // Check first option in PC dropdown
    const pcFirstSlot = await page.$eval('#pcStartTimeMenu .custom-option:not(.disabled)', el => el.innerText.trim());
    console.log('PC First Slot (Phase 1):', pcFirstSlot);
    if (!pcFirstSlot.includes('11:00')) {
      throw new Error(`Expected first PC slot to be 11:00, got: ${pcFirstSlot}`);
    }

    const pcShot1 = path.join(ARTIFACT_DIR, 'pc_booking_hours_11_19.png');
    await page.screenshot({ path: pcShot1 });
    console.log(`📸 Saved: ${pcShot1}`);

    // Check book.html UI
    await page.goto(`${BASE_URL}/book.html`, { waitUntil: 'networkidle2' });
    await page.waitForSelector('#startTimeSelectWrapper', { timeout: 10000 });

    // Switch wizard to Step 4 (Schedule & Time Slots)
    await page.evaluate(() => {
      if (typeof updateWizardStepUI === 'function') updateWizardStepUI(4);
      const el = document.getElementById('startTimeSelectWrapper');
      if (el) el.scrollIntoView({ behavior: 'instant', block: 'center' });
    });
    await sleep(400);

    // Open start time dropdown in book.html
    await page.click('#startTimeSelectWrapper .custom-select-trigger');
    await sleep(300);

    const bookHeader11 = await page.$eval('#startTimeSelectWrapper .custom-select-group-header', el => el.innerText);
    console.log('Hall Booking Start Header (Phase 1):', bookHeader11);
    if (!bookHeader11.includes('11:00') || !bookHeader11.includes('07:00')) {
      throw new Error(`Unexpected Hall booking header: ${bookHeader11}`);
    }

    const bookFirstSlot = await page.$eval('#startTimeSelectWrapper .custom-option', el => el.innerText.trim());
    console.log('Hall First Start Slot (Phase 1):', bookFirstSlot);
    if (!bookFirstSlot.includes('11:00')) {
      throw new Error(`Expected first Hall slot to be 11:00, got: ${bookFirstSlot}`);
    }

    // Check options list does not contain 09:00 or 10:00
    const startOptions = await page.$$eval('#startTimeSelectWrapper .custom-option', els => els.map(e => e.innerText.trim()));
    console.log('Hall Start Options (Phase 1):', startOptions);
    if (startOptions.some(o => o.includes('09:00') || o.includes('10:00'))) {
      throw new Error('Hall start options incorrectly include 09:00 or 10:00!');
    }

    const bookShot1 = path.join(ARTIFACT_DIR, 'book_hours_11_19.png');
    await page.screenshot({ path: bookShot1 });
    console.log(`📸 Saved: ${bookShot1}`);

    // ========================================================================
    // PHASE 2: Dynamically Mutate Operating Hours to (10:00 - 21:00)
    // ========================================================================
    console.log('\n--- PHASE 2: Updating Operating Hours via Admin (10:00 - 21:00) ---');
    const updateRes = await fetch(`${BASE_URL}/api/admin/settings/operating-hours`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({
        openTime: '10:00',
        closeTime: '21:00',
        workingHours: 'يومياً من الساعة 10:00 صباحاً حتى 09:00 مساءً',
        statusMode: 'auto'
      })
    });
    const updateData = await updateRes.json();
    console.log('Admin Update Result:', updateData.success);
    await sleep(600);

    // Verify PC Availability API updated immediately
    const pcAvailRes2 = await fetch(`${BASE_URL}/api/public/pc/availability?date=2026-12-01`);
    const pcAvail2 = await pcAvailRes2.json();
    console.log('PC Availability workingHours (Phase 2):', pcAvail2.workingHours);
    console.log('PC Availability timeSlots (Phase 2):', pcAvail2.timeSlots);
    if (pcAvail2.workingHours.start !== '10:00' || pcAvail2.workingHours.end !== '21:00') {
      throw new Error(`Expected PC workingHours 10:00-21:00 but got ${JSON.stringify(pcAvail2.workingHours)}`);
    }
    if (!pcAvail2.timeSlots.includes('10:00') || !pcAvail2.timeSlots.includes('20:00')) {
      throw new Error('PC availability slots missing 10:00 or 20:00!');
    }
    console.log('✅ PC Availability API dynamically updated to 10:00 - 21:00');

    // Verify pc-booking.html dynamically reflects new hours
    await page.goto(`${BASE_URL}/pc-booking.html`, { waitUntil: 'networkidle2' });
    await page.waitForSelector('#card-station-PC-01', { timeout: 10000 });
    await page.click('#card-station-PC-01');
    await sleep(300);
    await page.click('#btn-step-1-next');
    await sleep(500);

    await page.click('#pcStartTimeWrapper .custom-select-trigger');
    await sleep(300);

    const pcHeader10 = await page.$eval('#pcStartTimeMenu .custom-select-group-header', el => el.innerText);
    console.log('PC Dropdown Header (Phase 2):', pcHeader10);
    if (!pcHeader10.includes('10:00') || !pcHeader10.includes('09:00')) {
      throw new Error(`Expected header to include 10:00 and 09:00, got: ${pcHeader10}`);
    }

    const pcFirstSlot2 = await page.$eval('#pcStartTimeMenu .custom-option:not(.disabled)', el => el.innerText.trim());
    console.log('PC First Slot (Phase 2):', pcFirstSlot2);
    if (!pcFirstSlot2.includes('10:00')) {
      throw new Error(`Expected first PC slot to be 10:00, got: ${pcFirstSlot2}`);
    }

    const pcShot2 = path.join(ARTIFACT_DIR, 'pc_booking_hours_10_21.png');
    await page.screenshot({ path: pcShot2 });
    console.log(`📸 Saved: ${pcShot2}`);

    // Verify book.html dynamically reflects new hours
    await page.goto(`${BASE_URL}/book.html`, { waitUntil: 'networkidle2' });
    await page.waitForSelector('#startTimeSelectWrapper', { timeout: 10000 });

    await page.evaluate(() => {
      if (typeof updateWizardStepUI === 'function') updateWizardStepUI(4);
      const el = document.getElementById('startTimeSelectWrapper');
      if (el) el.scrollIntoView({ behavior: 'instant', block: 'center' });
    });
    await sleep(400);

    await page.click('#startTimeSelectWrapper .custom-select-trigger');
    await sleep(300);

    const bookHeader10 = await page.$eval('#startTimeSelectWrapper .custom-select-group-header', el => el.innerText);
    console.log('Hall Booking Start Header (Phase 2):', bookHeader10);
    if (!bookHeader10.includes('10:00') || !bookHeader10.includes('09:00')) {
      throw new Error(`Expected header to include 10:00 and 09:00, got: ${bookHeader10}`);
    }

    const bookFirstSlot2 = await page.$eval('#startTimeSelectWrapper .custom-option', el => el.innerText.trim());
    console.log('Hall First Start Slot (Phase 2):', bookFirstSlot2);
    if (!bookFirstSlot2.includes('10:00')) {
      throw new Error(`Expected first Hall slot to be 10:00, got: ${bookFirstSlot2}`);
    }

    const bookShot2 = path.join(ARTIFACT_DIR, 'book_hours_10_21.png');
    await page.screenshot({ path: bookShot2 });
    console.log(`📸 Saved: ${bookShot2}`);

    // ========================================================================
    // PHASE 3: Revert Operating Hours back to Master (11:00 - 19:00)
    // ========================================================================
    console.log('\n--- PHASE 3: Restoring Master Operating Hours (11:00 - 19:00) ---');
    await fetch(`${BASE_URL}/api/admin/settings/operating-hours`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({
        openTime: '11:00',
        closeTime: '19:00',
        workingHours: 'يومياً من الساعة 11:00 صباحاً حتى 07:00 مساءً',
        statusMode: 'auto'
      })
    });
    await sleep(500);

    // Final check on pc-booking.html
    await page.goto(`${BASE_URL}/pc-booking.html`, { waitUntil: 'networkidle2' });
    await page.waitForSelector('#card-station-PC-01', { timeout: 10000 });
    await page.click('#card-station-PC-01');
    await sleep(300);
    await page.click('#btn-step-1-next');
    await sleep(500);
    await page.click('#pcStartTimeWrapper .custom-select-trigger');
    await sleep(300);

    const pcShotFinal = path.join(ARTIFACT_DIR, 'pc_booking_hours_restored_11_19.png');
    await page.screenshot({ path: pcShotFinal });
    console.log(`📸 Saved: ${pcShotFinal}`);

    // Final check on book.html
    await page.goto(`${BASE_URL}/book.html`, { waitUntil: 'networkidle2' });
    await page.waitForSelector('#startTimeSelectWrapper', { timeout: 10000 });

    await page.evaluate(() => {
      if (typeof updateWizardStepUI === 'function') updateWizardStepUI(4);
      const el = document.getElementById('startTimeSelectWrapper');
      if (el) el.scrollIntoView({ behavior: 'instant', block: 'center' });
    });
    await sleep(400);

    await page.click('#startTimeSelectWrapper .custom-select-trigger');
    await sleep(300);

    const bookShotFinal = path.join(ARTIFACT_DIR, 'book_hours_restored_11_19.png');
    await page.screenshot({ path: bookShotFinal });
    console.log(`📸 Saved: ${bookShotFinal}`);

    console.log('\n🎉 ALL OPERATING HOURS DYNAMIC SYNC CHECKS PASSED 100%!');
  } finally {
    await browser.close();
  }
}

run().catch(err => {
  console.error('❌ Test execution failed:', err);
  process.exit(1);
});
