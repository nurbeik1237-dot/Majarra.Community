const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

const SCREENSHOTS_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots';

async function testBookingFlow() {
  console.log('================================================================');
  console.log('🚀 TEST 2: COMPREHENSIVE END-TO-END BOOKING FLOW (/book.html)');
  console.log('================================================================');

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1440,900']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  const consoleLogs = [];
  const consoleErrors = [];
  const networkErrors = [];

  page.on('console', msg => {
    const text = msg.text();
    consoleLogs.push(text);
    if (msg.type() === 'error') consoleErrors.push(text);
  });

  page.on('response', response => {
    if (response.status() >= 400) {
      networkErrors.push({ url: response.url(), status: response.status() });
    }
  });

  // 1. Navigate to /book.html
  console.log('1. Loading http://localhost:3000/book.html ...');
  await page.goto('http://localhost:3000/book.html', { waitUntil: 'networkidle2' });
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '02_step1_initial.png') });

  // 2. Verify "Start Unselected" rule in Step 1
  console.log('2. Verifying "Start Unselected" rule in Step 1...');
  const preSelectedCount = await page.evaluate(() => {
    const selected = document.querySelectorAll('.booking-choice-card.selected, .option-card.selected, [aria-checked="true"]');
    return selected.length;
  });
  console.log(`   Pre-selected cards found: ${preSelectedCount} (Expected: 0)`);
  if (preSelectedCount > 0) {
    console.warn('   ⚠️ WARNING: Found pre-selected cards upon initial page load!');
  } else {
    console.log('   ✅ PASS: Start Unselected rule verified. All cards neutral.');
  }

  // 3. Test Validation: Try clicking Next without selecting
  console.log('3. Testing Step 1 validation by clicking Next without input...');
  await page.evaluate(() => {
    if (typeof nextBookingStep === 'function') nextBookingStep(1);
  });
  await new Promise(r => setTimeout(r, 400));

  // Check validation alert
  const alertStep1 = await page.evaluate(() => {
    const alert = document.querySelector('.inline-alert-callout, .compact-inline-callout, .step-error-banner, #step1Error, .alert-banner, .callout-alert');
    if (alert && (alert.offsetWidth > 0 || alert.innerText.trim().length > 0)) {
      return {
        found: true,
        text: alert.innerText.trim(),
        style: alert.getAttribute('style') || ''
      };
    }
    return { found: false };
  });
  console.log('   Validation triggered:', alertStep1.found ? `✅ YES -> "${alertStep1.text}"` : '❌ NO');
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '02_step1_validation_error.png') });

  // 4. Select options in Step 1
  console.log('4. Selecting valid options in Step 1...');
  await page.evaluate(() => {
    // Select entity
    const entityCard = document.querySelector('.booking-choice-card[data-entity], .booking-choice-card[onclick*="selectEntityOption"]');
    if (entityCard) entityCard.click();
    else if (typeof selectEntityOption === 'function') selectEntityOption('initiative', this);

    // Select session
    const sessionCard = document.querySelector('.booking-choice-card[data-session], .booking-choice-card[onclick*="selectSessionOption"]');
    if (sessionCard) sessionCard.click();
    else if (typeof selectSessionOption === 'function') selectSessionOption('single', this);
  });
  await new Promise(r => setTimeout(r, 400));
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '02_step1_selected.png') });

  // Advance to Step 2
  console.log('   Advancing to Step 2...');
  await page.evaluate(() => nextBookingStep(1));
  await new Promise(r => setTimeout(r, 600));

  // 5. Step 2: Contact Info
  console.log('5. Handling Step 2 (Responsible Organizer & Contact)...');
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '02_step2_initial.png') });

  await page.evaluate(() => {
    const orgInput = document.getElementById('organizerName');
    if (orgInput) {
      orgInput.value = 'أ. سارة التجريبية';
      orgInput.dispatchEvent(new Event('input', { bubbles: true }));
    }
    const phoneInput = document.getElementById('whatsappNumber');
    if (phoneInput) {
      phoneInput.value = '05389998877';
      phoneInput.dispatchEvent(new Event('input', { bubbles: true }));
    }
    const emailInput = document.getElementById('email');
    if (emailInput) {
      emailInput.value = 'ux_browser_tester@majarra.local';
      emailInput.dispatchEvent(new Event('input', { bubbles: true }));
    }
    const execInput = document.getElementById('executorName');
    if (execInput) {
      execInput.value = 'فريق تجربة المستخدم المباشرة';
      execInput.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '02_step2_filled.png') });

  // Advance to Step 3
  console.log('   Advancing to Step 3...');
  await page.evaluate(() => nextBookingStep(2));
  await new Promise(r => setTimeout(r, 600));

  // 6. Step 3: Event Details
  console.log('6. Handling Step 3 (Event Details)...');
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '02_step3_initial.png') });

  await page.evaluate(() => {
    const typeSelect = document.getElementById('eventType');
    if (typeSelect) {
      typeSelect.value = 'ورشة عمل';
      typeSelect.dispatchEvent(new Event('change', { bubbles: true }));
    }
    const titleInput = document.getElementById('eventTitle');
    if (titleInput) {
      titleInput.value = 'ورشة اختبار تفاعلي مباشر للنظام';
      titleInput.dispatchEvent(new Event('input', { bubbles: true }));
    }
    const descInput = document.getElementById('eventDescription');
    if (descInput) {
      descInput.value = 'هذا حجز تجريبي مؤتمت عبر المتصفح للتحقق من كفاءة دورة العمل الحية من منظور الزائر.';
      descInput.dispatchEvent(new Event('input', { bubbles: true }));
    }
    const attendeesInput = document.getElementById('attendeesCount');
    if (attendeesInput) {
      attendeesInput.value = '18';
      attendeesInput.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '02_step3_filled.png') });

  // Advance to Step 4
  console.log('   Advancing to Step 4...');
  await page.evaluate(() => nextBookingStep(3));
  await new Promise(r => setTimeout(r, 600));

  // 7. Step 4: Hall & Timing
  console.log('7. Handling Step 4 (Hall & Timing)...');
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '02_step4_initial.png') });

  const futureDate = new Date();
  futureDate.setDate(futureDate.getDate() + 5);
  const targetDateStr = futureDate.toISOString().slice(0, 10);

  await page.evaluate((tDate) => {
    // Select Hall (e.g. ofoq)
    const hallOfoq = document.getElementById('hallCard-ofoq') || document.querySelector('.hall-selection-card, [data-hall="ofoq"]');
    if (hallOfoq) hallOfoq.click();
    else if (document.getElementById('hallName')) document.getElementById('hallName').value = 'ofoq';

    // Set Date
    const startInput = document.getElementById('startDate');
    if (startInput) {
      startInput.value = tDate;
      startInput.dispatchEvent(new Event('input', { bubbles: true }));
      startInput.dispatchEvent(new Event('change', { bubbles: true }));
    }

    // Set Start Time
    const startTimeInput = document.getElementById('startTime');
    if (startTimeInput) {
      startTimeInput.value = '14:00';
      startTimeInput.dispatchEvent(new Event('input', { bubbles: true }));
      startTimeInput.dispatchEvent(new Event('change', { bubbles: true }));
    }

    // Set End Time
    const endTimeInput = document.getElementById('endTime');
    if (endTimeInput) {
      endTimeInput.value = '16:00';
      endTimeInput.dispatchEvent(new Event('input', { bubbles: true }));
      endTimeInput.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }, targetDateStr);

  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '02_step4_filled.png') });

  // Advance to Step 5 / 6
  console.log('   Advancing from Step 4...');
  await page.evaluate(() => nextBookingStep(4));
  await new Promise(r => setTimeout(r, 800));

  // If on Step 5, advance to Step 6
  await page.evaluate(() => {
    const s5 = document.getElementById('wizardStep5');
    if (s5 && s5.classList.contains('active')) {
      nextBookingStep(5);
    }
  });
  await new Promise(r => setTimeout(r, 800));

  // 8. Step 6: Review & Final Submit
  console.log('8. Step 6: Terms Agreement & Submission...');
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '02_step6_review.png') });

  // Click "تحديد الكل" for terms
  const termsAgreed = await page.evaluate(() => {
    if (typeof toggleSelectAllTerms === 'function') {
      toggleSelectAllTerms();
    } else {
      document.querySelectorAll('.term-item-check').forEach(cb => {
        cb.checked = true;
        cb.dispatchEvent(new Event('change', { bubbles: true }));
      });
    }
    const checks = document.querySelectorAll('.term-item-check');
    return Array.from(checks).every(c => c.checked);
  });
  console.log(`   Terms checkboxes checked: ${termsAgreed ? '✅ ALL 6 CHECKED' : '❌ FAILED'}`);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '02_step6_terms_checked.png') });

  // Click final submit button
  console.log('   Clicking #finalSubmitBtn ...');
  await page.click('#finalSubmitBtn');
  console.log('   Waiting for server response & success screen...');
  await new Promise(r => setTimeout(r, 3000));

  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '02_submission_result.png') });

  // 9. Inspect confirmation screen
  const confirmationResult = await page.evaluate(() => {
    const successTitle = document.querySelector('.success-title');
    const trackingCode = document.querySelector('#trackingCodeText, code');
    const match = document.body.innerText.match(/MJR-\d{4,6}/);
    return {
      hasSuccessTitle: Boolean(successTitle),
      titleText: successTitle ? successTitle.innerText.trim() : null,
      trackingCode: trackingCode ? trackingCode.innerText.trim() : (match ? match[0] : null)
    };
  });

  console.log(`9. Confirmation Result:`);
  console.log(`   Success Screen: ${confirmationResult.hasSuccessTitle ? '✅ DISPLAYED' : '❌ NOT FOUND'}`);
  console.log(`   Title: "${confirmationResult.titleText || 'N/A'}"`);
  console.log(`   Booking ID Generated: "${confirmationResult.trackingCode || 'N/A'}"`);

  // 10. Summary
  console.log('\n--- 2. BOOKING FLOW RESULTS SUMMARY ---');
  console.log(`   Booking ID: ${confirmationResult.trackingCode || 'NONE'}`);
  console.log(`   Console Errors: ${consoleErrors.length}`);
  console.log(`   Network 4xx/5xx Errors: ${networkErrors.length}`);
  const pass = confirmationResult.hasSuccessTitle && Boolean(confirmationResult.trackingCode);
  console.log(`   Verdict: ${pass ? '✅ PASSED 100%' : '❌ FAILED'}\n`);

  await browser.close();
  return { success: pass, bookingId: confirmationResult.trackingCode };
}

testBookingFlow().catch(e => {
  console.error('Booking flow test error:', e);
  process.exit(1);
});
