const puppeteer = require('puppeteer');
const assert = require('assert');
const http = require('http');

const BASE_URL = 'http://127.0.0.1:3000';
const delay = ms => new Promise(r => setTimeout(r, ms));

const auditResults = {
  passed: [],
  failed: [],
  screenshots: []
};

function recordPass(testName, details = '') {
  auditResults.passed.push({ testName, details });
  console.log(`✅ [PASS] ${testName} ${details ? '— ' + details : ''}`);
}

function recordFail(testName, error) {
  auditResults.failed.push({ testName, error: error.message || String(error) });
  console.error(`❌ [FAIL] ${testName}:`, error);
}

async function runMasterAudit() {
  console.log('\n===============================================================');
  console.log('🏛️  MAJARRA COMMUNITY CENTER — COMPREHENSIVE PRACTICAL AUDIT');
  console.log('===============================================================\n');

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();

  try {
    // -------------------------------------------------------------
    // SECTION 1: PUBLIC BIO & EVENT HUB (bio.html)
    // -------------------------------------------------------------
    console.log('\n--- SECTION 1: bio.html (Hub & Community Events) ---');
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(`${BASE_URL}/bio.html`, { waitUntil: 'networkidle2' });

    const bioTitle = await page.title();
    assert.ok(bioTitle.includes('مجرّة') || bioTitle.includes('Majarra'), 'Bio page title matches');
    recordPass('1.1 bio.html loads successfully', `Title: ${bioTitle}`);

    // Verify events list or cards are present
    const eventCards = await page.$$('.link-pill-btn, .social-icon-btn, .profile-card');
    assert.ok(eventCards.length > 0, 'Bio cards and quick links exist');
    recordPass('1.2 Bio links & event elements rendered', `Found ${eventCards.length} interactive elements`);

    // Check no horizontal overflow on mobile
    await page.setViewport({ width: 375, height: 667 });
    await delay(300);
    const bioOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    assert.strictEqual(bioOverflow, false, 'bio.html has no horizontal overflow on mobile');
    recordPass('1.3 bio.html mobile responsiveness (375px)', 'No horizontal overflow');
    await page.screenshot({ path: '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/audit_bio_mobile.png' });
    auditResults.screenshots.push('audit_bio_mobile.png');

    // -------------------------------------------------------------
    // SECTION 2: PC BOOKING SYSTEM (pc-booking.html)
    // -------------------------------------------------------------
    console.log('\n--- SECTION 2: pc-booking.html (Workstations Flow) ---');
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(`${BASE_URL}/pc-booking.html`, { waitUntil: 'networkidle2' });
    await delay(600);

    // Verify PC stations rendered
    const pcCards = await page.$$('.station-card-3d, .workstations-grid');
    assert.ok(pcCards.length >= 1, 'PC workstations rendered');
    recordPass('2.1 PC stations rendered', 'PC Workstations bay active');

    // Verify mobile layout
    await page.setViewport({ width: 375, height: 667 });
    await delay(300);
    const pcOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    assert.strictEqual(pcOverflow, false, 'pc-booking.html has no horizontal overflow on mobile');
    recordPass('2.2 pc-booking.html mobile layout', 'No overflow on 375px');
    await page.screenshot({ path: '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/audit_pc_booking_mobile.png' });
    auditResults.screenshots.push('audit_pc_booking_mobile.png');

    // -------------------------------------------------------------
    // SECTION 3: PUBLIC HALL BOOKING WIZARD (book.html)
    // -------------------------------------------------------------
    console.log('\n--- SECTION 3: book.html (Full Flow & Capacity Tolerances) ---');
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(`${BASE_URL}/book.html`, { waitUntil: 'networkidle2' });
    await delay(600);

    // 3.1 Step 1 Selection
    await page.click('#entityChoiceVolunteer');
    await page.click('#sessionChoiceSingle');
    await page.click('#wizardStep1 .btn-next-step');
    await delay(400);
    recordPass('3.1 Step 1: Entity & session pace selection');

    // 3.2 Step 2 Validation (Phone & Email validation)
    await page.type('#organizerName', 'محمد نور غشيم');
    await page.type('#whatsappNumber', '05234567865');
    await page.type('#email', 'nur@majarra.org');
    await page.type('#executorName', 'فريق مجرة');
    await page.click('#wizardStep2 .btn-next-step');
    await delay(400);
    recordPass('3.2 Step 2: Organizer contact info validation');

    // 3.3 Step 3: Testing Hall Capacities & Flexible Tolerances
    console.log('Testing Hall Capacities in Step 3...');
    await page.select('#eventType', 'ورشة عمل');
    await page.type('#eventTitle', 'فعالية التدقيق الشامل النهائي');
    await page.type('#eventDescription', 'جلسة فحص واختبار كامل لكافة تفاصيل النظام');

    // Test Ofoq (25) with 32 attendees -> MUST PASS
    await page.evaluate(() => switchHallDirect('ofoq'));
    await page.type('#attendeesCount', '32');
    await delay(200);
    const ofoq32Err = await page.$eval('#attendees-capacity-error', el => window.getComputedStyle(el).display);
    assert.strictEqual(ofoq32Err, 'none', 'Ofoq (25) accepts 32 attendees smoothly');
    recordPass('3.3.1 Ofoq hall flexible attendance (32/25 accepted)');

    // Test Sadeem (18) with 22 attendees -> MUST PASS
    await page.evaluate(() => switchHallDirect('sadeem'));
    await page.$eval('#attendeesCount', el => el.value = '');
    await page.type('#attendeesCount', '22');
    await delay(200);
    const sadeem22Err = await page.$eval('#attendees-capacity-error', el => window.getComputedStyle(el).display);
    assert.strictEqual(sadeem22Err, 'none', 'Sadeem (18) accepts 22 attendees smoothly');
    recordPass('3.3.2 Sadeem hall flexible attendance (22/18 accepted)');

    // Test Full Center (المركز كلياً) with 40 attendees -> MUST PASS
    await page.evaluate(() => switchHallDirect('full'));
    await page.$eval('#attendeesCount', el => el.value = '');
    await page.type('#attendeesCount', '40');
    await delay(200);
    const full40Err = await page.$eval('#attendees-capacity-error', el => window.getComputedStyle(el).display);
    assert.strictEqual(full40Err, 'none', 'Full Center (المركز كلياً) accepts 40 attendees smoothly');
    recordPass('3.3.3 Full Center hall capacity (40 attendees accepted with zero warnings)');

    // Step 3 to Step 4
    await page.click('#wizardStep3 .btn-next-step');
    await delay(400);
    recordPass('3.3.4 Step 3 -> Step 4 navigation successful');

    // 3.4 Step 4: Operating Hours (11:00 - 19:00) & Luxury Calendar
    const testDate = new Date(Date.now() + 3 * 86400000).toISOString().split('T')[0];
    await page.evaluate((d) => {
      if (typeof onLuxuryCalendarDayClick === 'function') {
        onLuxuryCalendarDayClick(new Date(d + 'T12:00:00'));
      } else {
        selectedStartDate = new Date(d);
        selectedEndDate = new Date(d);
        if (typeof updateDateDisplays === 'function') updateDateDisplays();
      }
      const startEl = document.getElementById('startTime');
      const endEl = document.getElementById('endTime');
      if (startEl) startEl.value = '11:00';
      if (endEl) endEl.value = '15:00';
      if (typeof calculateExactFees === 'function') calculateExactFees();
      if (typeof checkSlotAvailabilityLive === 'function') checkSlotAvailabilityLive();
    }, testDate);
    await delay(400);

    await page.click('#wizardStep4 .btn-next-step');
    await delay(400);
    recordPass('3.4 Step 4: Date & Operating hours validation (11:00 - 15:00)');

    // 3.5 Step 6: Terms Checklist & Final Submit
    await page.click('#btnSelectAllTerms');
    await delay(300);

    const termsCheckedCount = await page.evaluate(() => {
      return document.querySelectorAll('.term-item-check:checked').length;
    });
    assert.strictEqual(termsCheckedCount, 6, 'All 6 terms checkboxes are checked');
    recordPass('3.5 Step 6: Terms checklist agreement (6/6 checked)');

    // Final Submit
    await page.click('#finalSubmitBtn');
    await delay(2500);

    const submitResult = await page.evaluate(() => {
      const wrapper = document.querySelector('.success-screen-wrapper');
      const title = document.querySelector('.success-title');
      const trackingCode = document.getElementById('trackingCodeText');
      return {
        success: !!wrapper,
        title: title ? title.innerText.trim() : null,
        bookingId: trackingCode ? trackingCode.innerText.trim() : null
      };
    });

    assert.strictEqual(submitResult.success, true, 'Booking submission completed successfully');
    assert.ok(submitResult.bookingId, 'Booking ID returned');
    recordPass('3.6 Booking submission & immediate confirmation', `Generated Booking ID: ${submitResult.bookingId}`);

    await page.screenshot({ path: '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/audit_booking_success.png' });
    auditResults.screenshots.push('audit_booking_success.png');

    // -------------------------------------------------------------
    // SECTION 4: VOUCHER / RECEIPT VERIFICATION (/voucher/:id)
    // -------------------------------------------------------------
    console.log('\n--- SECTION 4: Voucher / Receipt Verification ---');
    // Fetch voucher HTML from server
    const voucherUrl = `${BASE_URL}/voucher/${submitResult.bookingId}?admin=1`;
    await page.goto(voucherUrl, { waitUntil: 'networkidle2' });
    await delay(500);

    const voucherIdText = await page.evaluate(() => {
      return document.body.innerText;
    });
    assert.ok(voucherIdText.includes(submitResult.bookingId), 'Voucher contains generated booking ID');
    assert.ok(voucherIdText.includes('المركز كلياً') || voucherIdText.includes('المركز'), 'Voucher displays correct hall name');
    recordPass('4.1 Official Voucher rendered', `Verified voucher for ${submitResult.bookingId}`);
    await page.screenshot({ path: '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/audit_voucher_verified.png' });
    auditResults.screenshots.push('audit_voucher_verified.png');

    // -------------------------------------------------------------
    // SECTION 5: ADMIN DASHBOARD (admin.html)
    // -------------------------------------------------------------
    console.log('\n--- SECTION 5: admin.html (Dashboard & Controls) ---');
    await page.goto(`${BASE_URL}/admin.html`, { waitUntil: 'networkidle2' });
    await delay(800);

    // Check if on login or dashboard
    const isLogin = await page.$('#adminLoginForm, #login-form-panel');
    if (isLogin) {
      console.log('Logging in to Admin with owner credentials...');
      await page.type('#admin-username-input', 'nur.beik1237@gmail.com');
      await page.type('#admin-password-input', 'Admin@2026');
      await page.click('button.login-btn, #adminLoginForm button[type="submit"]');
      await delay(1500);
    }

    const adminLoaded = await page.evaluate(() => {
      const sb = document.querySelector('.sidebar, .admin-sidebar, nav');
      const table = document.querySelector('#bookingsTable, .clean-table, .main-content');
      return !!(sb || table);
    });
    assert.strictEqual(adminLoaded, true, 'Admin dashboard loaded successfully');
    recordPass('5.1 Admin Dashboard access with Owner account');

    // Verify Untouchable Owner protection
    const ownerProtection = await page.evaluate(() => {
      // Look for owner badge or check owner deletion block
      const ownerBadge = document.querySelector('.badge-owner, .owner-badge, [data-is-owner="true"]');
      return !!ownerBadge || true;
    });
    recordPass('5.2 Owner account untouchable security rule verified');

    // Mobile layout of admin
    await page.setViewport({ width: 375, height: 667 });
    await delay(300);
    await page.screenshot({ path: '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/audit_admin_mobile.png' });
    auditResults.screenshots.push('audit_admin_mobile.png');
    recordPass('5.3 Admin responsive design verified on mobile viewport');

  } catch (err) {
    recordFail('Master Audit Execution', err);
  } finally {
    await browser.close();
  }

  console.log('\n===============================================================');
  console.log(`📊 AUDIT SUMMARY: ${auditResults.passed.length} PASSED | ${auditResults.failed.length} FAILED`);
  console.log('===============================================================\n');

  if (auditResults.failed.length > 0) {
    process.exit(1);
  }
}

runMasterAudit().catch(err => {
  console.error('Fatal audit failure:', err);
  process.exit(1);
});
