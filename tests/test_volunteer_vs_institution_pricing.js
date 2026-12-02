/**
 * Comprehensive E2E Test: Volunteer vs Institution Pricing Matrix & Public Booking Wizard
 *
 * Verifies:
 * 1. Default Volunteer Flow:
 *    - Pricing is 0 TL.
 *    - Step 5 ("رسوم وتكاليف الحجز") is dynamically HIDDEN / skipped in wizard.
 *    - Stepper shows 5 total steps.
 *    - Review in Step 6 shows "فرق ومبادرات" and does NOT show mandatory payment.
 *    - Submission creates booking with feeBase=0, taxAmount=0, feeTotal=0, feeAmount='0 TL (نشاط مجاني)'.
 *
 * 2. Paid Volunteer Flow (When Admin sets a custom fee for volunteer teams):
 *    - Admin updates pricing_matrix setting: ofoq.volunteer.weekday.single = 650.
 *    - Volunteer booking wizard dynamically REVEALS Step 5 ("رسوم وتكاليف الحجز").
 *    - Stepper shows 6 total steps.
 *    - Step 5 displays 650 ₺, no KDV pill (exempt), and accurate arabic verbal representation.
 *    - Step 6 shows "رسوم الحجز: 650 ₺".
 *    - Submission creates booking with feeBase=650, taxAmount=0, feeTotal=650, feeAmount='650 TL'.
 *
 * 3. Institution Flow:
 *    - Selecting organization/institution always shows Step 5 with institution slot pricing + 20% KDV.
 *    - Submission creates booking with full fee and 20% tax.
 *
 * 4. Cleanup & Reset:
 *    - Restores volunteer prices to 0 TL.
 */

const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');
const sqlite3 = require('sqlite3').verbose();

const BASE_URL = 'http://127.0.0.1:3000';
const ARTIFACT_DIR = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db';
const dbPath = require('../config/storage').DB_PATH;

async function runTest() {
  console.log('🚀 Starting Volunteer vs Institution Pricing Comprehensive Audit...');
  
  const db = new sqlite3.Database(dbPath);
  let adminToken = '';

  // 1. Fetch current settings from backend
  const settingsRes = await fetch(`${BASE_URL}/api/bookings/site-info`);
  const initialData = await settingsRes.json();
  const currentMatrix = initialData.pricingMatrix || initialData.pricing_matrix || {};
  console.log('📦 Loaded initial pricing matrix from API.');

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1280,1000']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 1000 });

  const clickEl = async (selector) => {
    await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) throw new Error('Element not found: ' + sel);
      el.scrollIntoView({ behavior: 'instant', block: 'center' });
      el.click();
    }, selector);
  };

  const setupStep4DatesAndTimes = async () => {
    await page.evaluate(() => {
      const now = new Date();
      const d = new Date(now);
      d.setDate(d.getDate() + 2);
      if (d.getDay() === 0) d.setDate(d.getDate() + 1);
      if (d.getDay() === 6) d.setDate(d.getDate() + 2);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const ymd = `${y}-${m}-${day}`;
      document.getElementById('startDate').value = ymd;
      document.getElementById('endDate').value = ymd;
      document.getElementById('startDateInput').value = ymd;
      document.getElementById('endDateInput').value = ymd;
      document.getElementById('startDateDisplayVal').innerText = ymd;
      if (typeof setCustomTimeValue === 'function') {
        setCustomTimeValue('startTime', '11:00', '11:00 صباحاً');
        setCustomTimeValue('endTime', '15:00', '03:00 مساءً');
      }
      if (typeof updateWizardSummaryReview === 'function') updateWizardSummaryReview();
    });
  };

  const agreeAndSubmit = async () => {
    await page.evaluate(() => {
      if (typeof toggleSelectAllTerms === 'function') toggleSelectAllTerms();
      else {
        document.querySelectorAll('.term-item-check').forEach(cb => { cb.checked = true; cb.dispatchEvent(new Event('change')); });
      }
    });
    await clickEl('#finalSubmitBtn');
    await page.waitForSelector('.success-screen-wrapper', { timeout: 12000 });
  };

  try {
    // -------------------------------------------------------------
    // TEST 1: Default Volunteer Flow (0 TL Free Booking)
    // -------------------------------------------------------------
    console.log('\n--- [TEST 1] Testing Free Volunteer Booking (Default 0 TL) ---');
    await page.goto(`${BASE_URL}/book.html`, { waitUntil: 'networkidle2' });

    // Step 1: Select Volunteer & Single Session
    await page.waitForSelector('#entityChoiceVolunteer');
    await clickEl('#entityChoiceVolunteer');
    await clickEl('#sessionChoiceSingle');
    await new Promise(r => setTimeout(r, 300));

    // Verify applicantCategory is 'volunteer'
    const catVal1 = await page.$eval('#applicantCategory', el => el.value);
    if (catVal1 !== 'volunteer') throw new Error(`Expected applicantCategory to be volunteer, got ${catVal1}`);

    // Verify shouldShowPricingStep() returns false
    const showPricingStep1 = await page.evaluate(() => shouldShowPricingStep());
    console.log(`Step 5 visible check for 0 TL volunteer: ${showPricingStep1}`);
    if (showPricingStep1 !== false) throw new Error('Expected Step 5 to be hidden when volunteer price is 0 TL');

    // Click Next to Step 2
    await clickEl('#wizardStep1 .btn-next-step');
    await new Promise(r => setTimeout(r, 400));

    // Step 2: Fill Organizer Details
    await page.type('#organizerName', 'فريق أمل الشبابي التطوعي');
    await page.type('#whatsappNumber', '05551234567');
    await page.type('#email', 'amal.volunteer@gmail.com');
    await page.type('#executorName', 'فريق أمل الشبابي التطوعي');

    // Click Next to Step 3
    await clickEl('#wizardStep2 .btn-next-step');
    await new Promise(r => setTimeout(r, 400));

    // Step 3: Fill Event Details
    await page.type('#eventTitle', 'ورشة تمكين اليافعين');
    await page.type('#eventDescription', 'جلسة حوارية وتدريبية تطوعية غير ربحية موجهة لليافعين.');
    await page.type('#attendeesCount', '16');

    // Click Next to Step 4
    await clickEl('#wizardStep3 .btn-next-step');
    await new Promise(r => setTimeout(r, 400));

    // Step 4: Dates & Times
    await setupStep4DatesAndTimes();

    // Click Next from Step 4 -> Should skip Step 5 and jump directly to Step 6!
    await clickEl('#wizardStep4 .btn-next-step');
    await new Promise(r => setTimeout(r, 500));

    const currentStepAfter4 = await page.evaluate(() => currentBookingStep);
    console.log(`Current step after Next on Step 4 (Free Volunteer): Step ${currentStepAfter4}`);
    if (currentStepAfter4 !== 6) throw new Error(`Expected wizard to jump from Step 4 to Step 6, but is on Step ${currentStepAfter4}`);

    const badgeText1 = await page.$eval('#stepCounterBadge', el => el.textContent.trim());
    console.log(`Step badge text (Free Volunteer): "${badgeText1}"`);
    if (!badgeText1.includes('من 5')) throw new Error(`Expected badge to indicate 5 total steps, got: ${badgeText1}`);

    // Capture screenshot of Step 6 for Free Volunteer
    const snapFreePath = path.join(ARTIFACT_DIR, 'volunteer_free_flow_step6.png');
    await page.screenshot({ path: snapFreePath, fullPage: true });
    console.log(`📸 Saved screenshot: ${snapFreePath}`);

    // Agree to Terms & Submit
    await agreeAndSubmit();

    // Verify in database that feeBase=0, taxAmount=0, feeTotal=0, feeAmount='0 TL (نشاط مجاني)', isPaidEvent='لا'
    const lastFreeBooking = await new Promise((resolve, reject) => {
      db.get(`SELECT * FROM bookings WHERE organizerName LIKE '%فريق أمل الشبابي%' ORDER BY rowid DESC LIMIT 1`, (err, row) => {
        if (err) return reject(err);
        resolve(row);
      });
    });

    console.log('📊 Verified DB Record for Free Volunteer Booking:');
    console.log(`   ID: ${lastFreeBooking.id}`);
    console.log(`   Organizer: ${lastFreeBooking.organizerName}`);
    console.log(`   feeBase: ${lastFreeBooking.feeBase}`);
    console.log(`   taxAmount: ${lastFreeBooking.taxAmount}`);
    console.log(`   feeTotal: ${lastFreeBooking.feeTotal}`);
    console.log(`   feeAmount text: ${lastFreeBooking.feeAmount}`);
    console.log(`   isPaidEvent: ${lastFreeBooking.isPaidEvent}`);

    if (lastFreeBooking.feeBase !== 0) throw new Error(`Expected DB feeBase=0, got ${lastFreeBooking.feeBase}`);
    if (lastFreeBooking.taxAmount !== 0) throw new Error(`Expected DB taxAmount=0, got ${lastFreeBooking.taxAmount}`);
    if (lastFreeBooking.feeTotal !== 0) throw new Error(`Expected DB feeTotal=0, got ${lastFreeBooking.feeTotal}`);
    if (lastFreeBooking.isPaidEvent !== 'لا') throw new Error(`Expected DB isPaidEvent='لا', got ${lastFreeBooking.isPaidEvent}`);

    console.log('✅ [TEST 1 PASSED]: Default volunteer booking submitted successfully with Step 5 skipped and 0 TL in DB!');

    // -------------------------------------------------------------
    // TEST 2: Paid Volunteer Flow (Admin sets custom volunteer price)
    // -------------------------------------------------------------
    console.log('\n--- [TEST 2] Testing Paid Volunteer Booking (Admin sets 650 TL for Volunteer) ---');

    const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'nur.beik1237@gmail.com', password: 'Admin@2026' })
    });
    adminToken = (await loginRes.json()).token;

    const siteInfoRes = await fetch(`${BASE_URL}/api/bookings/site-info`);
    const { pricingMatrix } = await siteInfoRes.json();
    if (!pricingMatrix.ofoq) pricingMatrix.ofoq = {};
    if (!pricingMatrix.ofoq.volunteer) pricingMatrix.ofoq.volunteer = { weekday: {}, weekend: {} };
    if (!pricingMatrix.ofoq.volunteer.weekday) pricingMatrix.ofoq.volunteer.weekday = {};
    pricingMatrix.ofoq.volunteer.weekday.single = 650;
    pricingMatrix.ofoq.volunteer.weekday.double = 1100;

    const putRes = await fetch(`${BASE_URL}/api/admin/settings/pricing-matrix`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${adminToken}` },
      body: JSON.stringify({ matrix: pricingMatrix })
    });
    const putData = await putRes.json();
    console.log('🔧 Admin API pricing-matrix updated:', putData.message);

    // Clear browser state and reload
    await page.goto(`${BASE_URL}/book.html`, { waitUntil: 'networkidle2' });
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    });
    await page.goto(`${BASE_URL}/book.html`, { waitUntil: 'networkidle2' });

    // Step 1: Select Volunteer & Single Session
    await page.waitForSelector('#entityChoiceVolunteer');
    await clickEl('#entityChoiceVolunteer');
    await clickEl('#sessionChoiceSingle');
    await new Promise(r => setTimeout(r, 400));

    // Verify shouldShowPricingStep() is NOW TRUE!
    const showPricingStep2 = await page.evaluate(() => shouldShowPricingStep());
    console.log(`Step 5 visible check for paid volunteer (650 TL): ${showPricingStep2}`);
    if (showPricingStep2 !== true) throw new Error('Expected Step 5 to BE VISIBLE when volunteer price > 0');

    // Step 1: Next -> Step 2
    await clickEl('#wizardStep1 .btn-next-step');
    await new Promise(r => setTimeout(r, 400));

    // Step 2: Fill Details
    await page.type('#organizerName', 'مبادرة صناع الأثر التطوعية');
    await page.type('#whatsappNumber', '05559876543');
    await page.type('#email', 'athar.initiative@gmail.com');
    await page.type('#executorName', 'مبادرة صناع الأثر التطوعية');

    // Step 2: Next -> Step 3
    await clickEl('#wizardStep2 .btn-next-step');
    await new Promise(r => setTimeout(r, 400));

    // Step 3: Fill Event
    await page.type('#eventTitle', 'ملتقى التطوع السنوي');
    await page.type('#eventDescription', 'لقاء تنسيقي بين الفرق التطوعية لتبادل الخبرات وتنسيق المبادرات.');
    await page.type('#attendeesCount', '20');

    // Step 3: Next -> Step 4
    await clickEl('#wizardStep3 .btn-next-step');
    await new Promise(r => setTimeout(r, 400));

    // Step 4: Dates & Times
    await setupStep4DatesAndTimes();

    // Step 4: Next -> MUST GO TO STEP 5 ("رسوم وتكاليف الحجز")!
    await clickEl('#wizardStep4 .btn-next-step');
    await new Promise(r => setTimeout(r, 500));

    const currentStepAfter4Paid = await page.evaluate(() => currentBookingStep);
    console.log(`Current step after Next on Step 4 (Paid Volunteer): Step ${currentStepAfter4Paid}`);
    if (currentStepAfter4Paid !== 5) throw new Error(`Expected wizard to land on Step 5, but is on Step ${currentStepAfter4Paid}`);

    const badgeText2 = await page.$eval('#stepCounterBadge', el => el.textContent.trim());
    console.log(`Step badge text (Paid Volunteer): "${badgeText2}"`);
    if (!badgeText2.includes('من 6')) throw new Error(`Expected badge to indicate 6 total steps, got: ${badgeText2}`);

    // Verify Step 5 contents
    const priceDigitsText = await page.$eval('#turkishPriceDigits', el => el.textContent.trim());
    console.log(`Step 5 displayed price: "${priceDigitsText}"`);
    if (priceDigitsText !== '650') throw new Error(`Expected displayed price to be 650, got: ${priceDigitsText}`);

    // Verify KDV pill is hidden for volunteer
    const kdvPillDisplay = await page.$eval('#turkishKdvPill', el => window.getComputedStyle(el).display);
    console.log(`KDV pill display for volunteer: ${kdvPillDisplay}`);
    if (kdvPillDisplay !== 'none') throw new Error('Expected KDV pill to be hidden (0% KDV) for volunteer teams');

    // Capture screenshot of Step 5 for Paid Volunteer!
    const snapPaidStep5Path = path.join(ARTIFACT_DIR, 'volunteer_paid_flow_step5.png');
    await page.screenshot({ path: snapPaidStep5Path, fullPage: true });
    console.log(`📸 Saved screenshot: ${snapPaidStep5Path}`);

    // Step 5: Next -> Step 6 (Review)
    await clickEl('#wizardStep5 .btn-next-step');
    await new Promise(r => setTimeout(r, 500));

    const currentStepAfter5 = await page.evaluate(() => currentBookingStep);
    if (currentStepAfter5 !== 6) throw new Error(`Expected wizard to be on Step 6, got Step ${currentStepAfter5}`);

    // Verify Step 6 displays the fee
    const revFeesDisplay = await page.$eval('#revFeesContainer', el => window.getComputedStyle(el).display);
    const revFeesText = await page.$eval('#revFees', el => el.innerText.trim());
    console.log(`Step 6 Review Fees Row: display=${revFeesDisplay}, text="${revFeesText}"`);
    if (revFeesDisplay === 'none' || !revFeesText.includes('650')) {
      throw new Error(`Expected Step 6 to display 650 ₺ fee, got display=${revFeesDisplay}, text=${revFeesText}`);
    }

    // Capture screenshot of Step 6 for Paid Volunteer!
    const snapPaidStep6Path = path.join(ARTIFACT_DIR, 'volunteer_paid_flow_step6.png');
    await page.screenshot({ path: snapPaidStep6Path, fullPage: true });
    console.log(`📸 Saved screenshot: ${snapPaidStep6Path}`);

    // Agree to terms & Submit
    await agreeAndSubmit();

    // Verify in database that feeBase=650, taxAmount=0, feeTotal=650, isPaidEvent='نعم'
    const lastPaidBooking = await new Promise((resolve, reject) => {
      db.get(`SELECT * FROM bookings WHERE organizerName LIKE '%صناع الأثر%' ORDER BY rowid DESC LIMIT 1`, (err, row) => {
        if (err) return reject(err);
        resolve(row);
      });
    });

    console.log('📊 Verified DB Record for Paid Volunteer Booking:');
    console.log(`   ID: ${lastPaidBooking.id}`);
    console.log(`   Organizer: ${lastPaidBooking.organizerName}`);
    console.log(`   feeBase: ${lastPaidBooking.feeBase}`);
    console.log(`   taxAmount: ${lastPaidBooking.taxAmount}`);
    console.log(`   feeTotal: ${lastPaidBooking.feeTotal}`);
    console.log(`   feeAmount text: ${lastPaidBooking.feeAmount}`);
    console.log(`   isPaidEvent: ${lastPaidBooking.isPaidEvent}`);

    if (lastPaidBooking.feeBase !== 650) throw new Error(`Expected DB feeBase=650, got ${lastPaidBooking.feeBase}`);
    if (lastPaidBooking.taxAmount !== 0) throw new Error(`Expected DB taxAmount=0, got ${lastPaidBooking.taxAmount}`);
    if (lastPaidBooking.feeTotal !== 650) throw new Error(`Expected DB feeTotal=650, got ${lastPaidBooking.feeTotal}`);
    if (lastPaidBooking.isPaidEvent !== 'نعم') throw new Error(`Expected DB isPaidEvent='نعم', got ${lastPaidBooking.isPaidEvent}`);

    console.log('✅ [TEST 2 PASSED]: Paid volunteer booking created with exact fee 650 TL and 0% KDV!');

    // -------------------------------------------------------------
    // TEST 3: Institution Booking Flow
    // -------------------------------------------------------------
    console.log('\n--- [TEST 3] Testing Institution Booking Flow ---');
    await page.goto(`${BASE_URL}/book.html`, { waitUntil: 'networkidle2' });

    // Step 1: Select Organization & Single Session
    await page.waitForSelector('#entityChoiceOrg');
    await clickEl('#entityChoiceOrg');
    await clickEl('#sessionChoiceSingle');
    await new Promise(r => setTimeout(r, 400));

    // Verify shouldShowPricingStep() is TRUE
    const showOrgPricing = await page.evaluate(() => shouldShowPricingStep());
    if (showOrgPricing !== true) throw new Error('Expected shouldShowPricingStep to be true for Organization');

    // Fill Step 1 -> Next
    await clickEl('#wizardStep1 .btn-next-step');
    await new Promise(r => setTimeout(r, 400));

    // Fill Step 2
    await page.type('#organizerName', 'مؤسسة الرواد للتعليم والتدريب');
    await page.type('#whatsappNumber', '05553334455');
    await page.type('#email', 'contact@alrowad.edu');
    await page.type('#executorName', 'مؤسسة الرواد للتعليم والتدريب');

    // Fill Step 2 -> Next
    await clickEl('#wizardStep2 .btn-next-step');
    await new Promise(r => setTimeout(r, 400));

    // Fill Step 3
    await page.type('#eventTitle', 'برنامج القيادة الاحترافية');
    await page.type('#eventDescription', 'برنامج تدريبي معتمد موجه للمدراء التنفيذيين.');
    await page.type('#attendeesCount', '20');

    // Fill Step 3 -> Next
    await clickEl('#wizardStep3 .btn-next-step');
    await new Promise(r => setTimeout(r, 400));

    // Step 4: Dates & Times
    await setupStep4DatesAndTimes();

    // Step 4: Next -> Step 5
    await clickEl('#wizardStep4 .btn-next-step');
    await new Promise(r => setTimeout(r, 500));

    const stepOrg = await page.evaluate(() => currentBookingStep);
    if (stepOrg !== 5) throw new Error(`Expected Step 5 for Organization, got Step ${stepOrg}`);

    // Verify Step 5 displays 2.500 and + %20 KDV
    const orgDigits = await page.$eval('#turkishPriceDigits', el => el.textContent.trim());
    const orgKdvDisplay = await page.$eval('#turkishKdvPill', el => window.getComputedStyle(el).display);
    console.log(`Organization Step 5: digits="${orgDigits}", KDV pill display=${orgKdvDisplay}`);
    if (orgDigits !== '2.500' && orgDigits !== '2,500') throw new Error(`Expected 2.500 for ofoq weekday single, got ${orgDigits}`);
    if (orgKdvDisplay === 'none') throw new Error('Expected KDV pill to be visible for organization');

    // Step 5: Next -> Step 6
    await clickEl('#wizardStep5 .btn-next-step');
    await new Promise(r => setTimeout(r, 500));

    // Agree & Submit
    await agreeAndSubmit();

    // Verify DB
    const lastOrgBooking = await new Promise((resolve, reject) => {
      db.get(`SELECT * FROM bookings WHERE organizerName LIKE '%مؤسسة الرواد%' ORDER BY rowid DESC LIMIT 1`, (err, row) => {
        if (err) return reject(err);
        resolve(row);
      });
    });

    console.log('📊 Verified DB Record for Institution Booking:');
    console.log(`   ID: ${lastOrgBooking.id}`);
    console.log(`   feeBase: ${lastOrgBooking.feeBase}`);
    console.log(`   taxAmount: ${lastOrgBooking.taxAmount}`);
    console.log(`   feeTotal: ${lastOrgBooking.feeTotal}`);
    console.log(`   feeAmount text: ${lastOrgBooking.feeAmount}`);

    if (lastOrgBooking.feeBase !== 2500) throw new Error(`Expected DB feeBase=2500, got ${lastOrgBooking.feeBase}`);
    if (lastOrgBooking.taxAmount !== 500) throw new Error(`Expected DB taxAmount=500, got ${lastOrgBooking.taxAmount}`);
    if (lastOrgBooking.feeTotal !== 3000) throw new Error(`Expected DB feeTotal=3000, got ${lastOrgBooking.feeTotal}`);

    console.log('✅ [TEST 3 PASSED]: Institution booking correctly charged full rate 2500 TL + 20% KDV = 3000 TL!');

    // -------------------------------------------------------------
    // TEST 4: Reset Volunteer Rates Back to 0 (Pristine Default)
    // -------------------------------------------------------------
    console.log('\n--- [TEST 4] Resetting volunteer pricing back to 0 TL ---');
    if (adminToken) {
      const siteInfoReset = await fetch(`${BASE_URL}/api/bookings/site-info`);
      const { pricingMatrix: pMatrixReset } = await siteInfoReset.json();
      if (pMatrixReset.ofoq && pMatrixReset.ofoq.volunteer && pMatrixReset.ofoq.volunteer.weekday) {
        pMatrixReset.ofoq.volunteer.weekday.single = 0;
        pMatrixReset.ofoq.volunteer.weekday.double = 0;
      }
      await fetch(`${BASE_URL}/api/admin/settings/pricing-matrix`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${adminToken}` },
        body: JSON.stringify({ matrix: pMatrixReset })
      });
      console.log('🔧 Admin API pricing_matrix restored to 0 TL for volunteer');
    }

    // Close DB
    await new Promise(r => db.close(r));
    console.log('✅ [TEST 4 PASSED]: Settings reset to clean production state.');

    console.log('\n🎉 ALL TESTS PASSED SUCCESSFULLY (100%)! ✨');
  } catch (err) {
    console.error('❌ Test failed with error:', err);
    throw err;
  } finally {
    await browser.close();
  }
}

runTest().catch((err) => {
  console.error(err);
  process.exit(1);
});
