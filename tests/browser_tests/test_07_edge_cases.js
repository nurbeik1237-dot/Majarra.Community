const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

const SCREENSHOTS_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots';
if (!fs.existsSync(SCREENSHOTS_DIR)) {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
}

function takeScreenshot(page, filename) {
  return page.screenshot({
    path: path.join(SCREENSHOTS_DIR, filename),
    fullPage: false
  });
}

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function runEdgeCasesJourney() {
  console.log('🚀 Starting Journey 8: Edge Cases, Conflict Detection & Public Tracking');
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  const consoleErrors = [];
  page.on('console', msg => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });

  try {
    // ══════════════════════════════════════════════════
    // PART 1: PUBLIC BOOKING TRACKING (index.html)
    // ══════════════════════════════════════════════════
    console.log('1️⃣ Navigating to http://localhost:3000/index.html ...');
    await page.goto('http://localhost:3000/index.html', { waitUntil: 'networkidle2' });
    await delay(1000);

    // Open Tracking Modal
    console.log('   Opening Tracking Modal (#track-booking-btn)...');
    await page.click('#track-booking-btn');
    await delay(600);
    await takeScreenshot(page, '08_edge_01_track_modal_open.png');

    // Test Non-Existent Booking Tracking
    console.log('   Testing tracking for non-existent booking ID: MJR-00000...');
    await page.type('#trackBookingIdInput', 'MJR-00000');
    await page.keyboard.press('Enter');
    await delay(800);
    await takeScreenshot(page, '08_edge_02_track_not_found.png');

    const notFoundText = await page.$eval('#track-result-box', el => el.innerText);
    console.log(`   Non-existent tracking response preview: "${notFoundText.trim().replace(/\s+/g, ' ')}"`);

    // Test Tracking Existing Booking MJR-5251
    console.log('   Testing tracking for newly created & accepted booking: MJR-5251...');
    await page.$eval('#trackBookingIdInput', el => el.value = '');
    await page.type('#trackBookingIdInput', 'MJR-5251');
    await page.keyboard.press('Enter');
    await delay(1000);
    await takeScreenshot(page, '08_edge_03_track_mjr5251_success.png');

    const trackingResult = await page.$eval('#track-result-box', el => el.innerText);
    const trackingPassed = trackingResult.includes('MJR-5251') ||
                           trackingResult.includes('ورشة تدريبية حول الذكاء الاصطناعي') ||
                           trackingResult.includes('مقبول') ||
                           trackingResult.includes('أفــُـق');
    console.log(`   Tracking MJR-5251 successful: ${trackingPassed ? '✅ YES' : '❌ NO'}`);
    console.log(`   Result preview: ${trackingResult.trim().replace(/\s+/g, ' ').slice(0, 150)}...`);

    // Close tracking modal
    await page.keyboard.press('Escape');
    await delay(500);

    // ══════════════════════════════════════════════════
    // PART 2: REAL-TIME CONFLICT COLLISION IN BOOKING (book.html)
    // ══════════════════════════════════════════════════
    console.log('\n2️⃣ Navigating to http://localhost:3000/book.html to test slot collision...');
    await page.goto('http://localhost:3000/book.html', { waitUntil: 'networkidle2' });
    await delay(1000);

    // Step 1: Select entity & session
    await page.click('#entityChoiceOrg');
    await page.click('#sessionChoiceSingle');
    await page.evaluate(() => nextBookingStep(1));
    await delay(600);

    // Step 2: Fill organizer info
    await page.evaluate(() => {
      const orgInput = document.getElementById('organizerName');
      if (orgInput) {
        orgInput.value = 'سارة المحمود';
        orgInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const phoneInput = document.getElementById('whatsappNumber');
      if (phoneInput) {
        phoneInput.value = '05389998877';
        phoneInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const emailInput = document.getElementById('email');
      if (emailInput) {
        emailInput.value = 'sara.test@majarra.org';
        emailInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const execInput = document.getElementById('executorName');
      if (execInput) {
        execInput.value = 'فريق المبادرات المجتمعية';
        execInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
    await delay(500);
    await page.evaluate(() => nextBookingStep(2));
    await delay(600);

    // Step 3: Event info
    await page.evaluate(() => {
      const typeSelect = document.getElementById('eventType');
      if (typeSelect) {
        typeSelect.value = 'جلسة حوارية';
        typeSelect.dispatchEvent(new Event('change', { bubbles: true }));
      }
      const titleInput = document.getElementById('eventTitle');
      if (titleInput) {
        titleInput.value = 'جلسة حوارية متزامنة مع الورشة';
        titleInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const descInput = document.getElementById('eventDescription');
      if (descInput) {
        descInput.value = 'تجربة فحص تضارب المواعيد والقاعات';
        descInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const attendeesInput = document.getElementById('attendeesCount');
      if (attendeesInput) {
        attendeesInput.value = '15';
        attendeesInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
    await delay(500);
    await page.evaluate(() => nextBookingStep(3));
    await delay(800);

    // Step 4: Try picking the EXACT CONFLICTING SLOT
    // Date: 2026-11-25 | Time: 11:00 - 13:00 | Hall: Ofoq (already booked by MJR-5251)
    console.log('   Selecting conflicting slot: 2026-11-25, 11:00-13:00, Hall: قاعة أفــُـق...');
    await page.evaluate(async () => {
      const dateInput = document.getElementById('startDate');
      if (dateInput) {
        dateInput.value = '2026-11-25';
        dateInput.dispatchEvent(new Event('input', { bubbles: true }));
        dateInput.dispatchEvent(new Event('change', { bubbles: true }));
      }
      const dateDisplay = document.getElementById('startDateDisplayVal');
      if (dateDisplay) dateDisplay.innerText = '2026-11-25';

      const startInput = document.getElementById('startTime');
      if (startInput) {
        startInput.value = '11:00';
        startInput.dispatchEvent(new Event('input', { bubbles: true }));
        startInput.dispatchEvent(new Event('change', { bubbles: true }));
      }
      const endInput = document.getElementById('endTime');
      if (endInput) {
        endInput.value = '13:00';
        endInput.dispatchEvent(new Event('input', { bubbles: true }));
        endInput.dispatchEvent(new Event('change', { bubbles: true }));
      }

      if (typeof checkSlotAvailabilityLive === 'function') {
        await checkSlotAvailabilityLive();
      }
    });

    await delay(1500);
    await takeScreenshot(page, '08_edge_04_conflict_detected.png');

    // Inspect conflict banner or status box
    const conflictResult = await page.evaluate(() => {
      const alertEl = document.getElementById('slot-conflict-alert');
      const alertVisible = alertEl && window.getComputedStyle(alertEl).display !== 'none';
      const alertText = alertEl ? alertEl.innerText : '';
      const bodyText = document.body.innerText;
      return {
        alertVisible,
        alertText,
        hasConflictWarning: bodyText.includes('محجوزة') || bodyText.includes('تعارض') || bodyText.includes('تغيير التوقيت')
      };
    });

    console.log(`   Conflict collision detection active: ${conflictResult.hasConflictWarning || conflictResult.alertVisible ? '✅ YES' : '❌ NO'}`);
    if (conflictResult.alertText) {
      console.log(`   Conflict message displayed: "${conflictResult.alertText.replace(/\s+/g, ' ')}"`);
    }

    // Now test changing time to an available non-conflicting time (14:00 - 16:00)
    console.log('   Changing time to an available non-conflicting slot: 14:00 - 16:00...');
    await page.evaluate(async () => {
      const startInput = document.getElementById('startTime');
      if (startInput) {
        startInput.value = '14:00';
        startInput.dispatchEvent(new Event('input', { bubbles: true }));
        startInput.dispatchEvent(new Event('change', { bubbles: true }));
      }
      const endInput = document.getElementById('endTime');
      if (endInput) {
        endInput.value = '16:00';
        endInput.dispatchEvent(new Event('input', { bubbles: true }));
        endInput.dispatchEvent(new Event('change', { bubbles: true }));
      }
      if (typeof checkSlotAvailabilityLive === 'function') {
        await checkSlotAvailabilityLive();
      }
    });

    await delay(1200);
    await takeScreenshot(page, '08_edge_05_conflict_cleared.png');
    const clearedResult = await page.evaluate(() => {
      const alertEl = document.getElementById('slot-conflict-alert');
      const alertText = alertEl ? alertEl.innerText : '';
      return {
        alertText,
        isAvailable: alertText.includes('متاح') || !alertText.includes('تعارض')
      };
    });
    console.log(`   Conflict resolved and slot became available: ${clearedResult.isAvailable ? '✅ YES' : '❌ NO'}`);
    if (clearedResult.alertText) {
      console.log(`   Available message displayed: "${clearedResult.alertText.replace(/\s+/g, ' ')}"`);
    }

    console.log(`\n🎉 Journey 8 Completed Successfully! Total console errors: ${consoleErrors.length}`);
    if (consoleErrors.length > 0) {
      console.log('Errors:', consoleErrors);
    }
  } catch (error) {
    console.error('❌ Journey 8 Error:', error);
    await takeScreenshot(page, '08_edge_error.png');
    throw error;
  } finally {
    await browser.close();
  }
}

runEdgeCasesJourney();
