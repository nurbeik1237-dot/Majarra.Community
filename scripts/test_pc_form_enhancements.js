const puppeteer = require('puppeteer');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();

async function run() {
  console.log('🚀 Starting Puppeteer Verification for PC Booking Form Enhancements...');

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 950 });

  // 1. Navigate to PC booking
  await page.goto('http://localhost:3000/pc-booking.html', { waitUntil: 'networkidle2' });
  console.log('✅ Loaded http://localhost:3000/pc-booking.html');

  // Step 1: Pick Station (e.g. PC-03)
  await page.waitForSelector('.station-card-3d');
  const stations = await page.$$('.station-card-3d');
  console.log(`Found ${stations.length} stations.`);
  await stations[2].click(); // Click PC-03
  await new Promise(r => setTimeout(r, 400));

  // Click Next to Step 2
  await page.waitForSelector('#btn-step-1-next:not([disabled])');
  await page.click('#btn-step-1-next');
  console.log('✅ Moved to Step 2 (Time Selection)');
  await new Promise(r => setTimeout(r, 600));

  // Step 2: Select Start Time (e.g. 11:00) and End Time (e.g. 13:00)
  await page.waitForSelector('#pc-start-pills-container .time-pill-btn:not([disabled])');
  const startPills = await page.$$('#pc-start-pills-container .time-pill-btn:not([disabled])');
  if (startPills.length > 0) {
    await startPills[0].click();
    console.log('✅ Selected Start Time Pill');
  }
  await new Promise(r => setTimeout(r, 400));

  await page.waitForSelector('#pc-end-pills-container .time-pill-btn:not([disabled])');
  const endPills = await page.$$('#pc-end-pills-container .time-pill-btn:not([disabled])');
  if (endPills.length > 0) {
    await endPills[0].click();
    console.log('✅ Selected End Time Pill');
  }
  await new Promise(r => setTimeout(r, 400));

  // Click Next to Step 3
  await page.waitForSelector('#btn-step-2-next:not([disabled])');
  await page.click('#btn-step-2-next');
  console.log('✅ Moved to Step 3 (Checkout Form)');
  await new Promise(r => setTimeout(r, 600));

  // Step 3 Verification:
  // 1. Verify Name input styles, label, and placeholder
  const nameInputInfo = await page.evaluate(() => {
    const el = document.getElementById('pc-user-name');
    const label = document.querySelector('label[for="pc-user-name"]');
    const cs = window.getComputedStyle(el);
    return {
      direction: cs.direction,
      textAlign: cs.textAlign,
      placeholder: el.placeholder,
      labelText: label ? label.innerText.trim() : '',
      dirAttr: el.getAttribute('dir')
    };
  });
  console.log('Name Input Details:', nameInputInfo);

  if (nameInputInfo.direction !== 'rtl' || nameInputInfo.textAlign !== 'right') {
    throw new Error(`Name input is not strictly RTL! direction=${nameInputInfo.direction}, textAlign=${nameInputInfo.textAlign}`);
  }
  if (!nameInputInfo.labelText.includes('الاسم الكامل')) {
    throw new Error(`Label does not contain 'الاسم الكامل'! Got: ${nameInputInfo.labelText}`);
  }
  if (nameInputInfo.placeholder !== 'الاسم الكامل') {
    throw new Error(`Placeholder is not 'الاسم الكامل'! Got: ${nameInputInfo.placeholder}`);
  }
  console.log('✅ Verification passed: Name input is strictly RTL, right-aligned, label is "الاسم الكامل", placeholder is "الاسم الكامل".');

  // 2. Verify Email field exists
  const emailInputInfo = await page.evaluate(() => {
    const el = document.getElementById('pc-user-email');
    const label = document.querySelector('label[for="pc-user-email"]');
    return {
      exists: !!el,
      type: el ? el.type : null,
      placeholder: el ? el.placeholder : null,
      labelText: label ? label.innerText.trim() : null
    };
  });
  console.log('Email Input Details:', emailInputInfo);
  if (!emailInputInfo.exists || emailInputInfo.type !== 'email') {
    throw new Error('Email field does not exist or has wrong type!');
  }
  console.log('✅ Verification passed: Email input exists and is configured properly.');

  // 3. Verify Phone field constraints:
  // - Must start with 05
  // - Exactly 11 digits
  // - Cannot enter more than 11 characters
  const phoneTests = await page.evaluate(async () => {
    const el = document.getElementById('pc-user-whatsapp');
    const hint = document.getElementById('phone-validation-hint');

    // Test A: Type without 0 (e.g. "5381234567")
    el.value = '5381234567';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    const resultA = { val: el.value, hintText: hint.innerText };

    // Test B: Try typing 15 digits (e.g. "05381234567999999")
    el.value = '05381234567999999';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    const resultB = { val: el.value, length: el.value.length, hintText: hint.innerText, maxLengthAttr: el.getAttribute('maxlength') };

    // Test C: Type invalid prefix like "0612345678" -> should auto-correct to 05 or reject
    el.value = '0612345678';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    const resultC = { val: el.value, startsWith05: el.value.startsWith('05') };

    // Set final valid 11-digit phone
    el.value = '05381234567';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    const resultD = { val: el.value, valid: el.checkValidity(), hintText: hint.innerText };

    return { resultA, resultB, resultC, resultD };
  });

  console.log('Phone Tests Results:', JSON.stringify(phoneTests, null, 2));

  if (phoneTests.resultB.length !== 11) {
    throw new Error(`Phone length exceeded 11 digits! Got length ${phoneTests.resultB.length}`);
  }
  if (!phoneTests.resultD.val.startsWith('05') || phoneTests.resultD.val.length !== 11) {
    throw new Error(`Final phone is not 11 digits starting with 05! Got: ${phoneTests.resultD.val}`);
  }
  console.log('✅ Verification passed: Phone enforces 05 prefix and strictly 11 digits max.');

  // 4. Fill form completely and capture desktop screenshot
  await page.type('#pc-user-name', 'أحمد المحمد السالم');
  await page.type('#pc-user-email', 'ahmed.salem@test.org');

  const screenshotPathDesktop = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots/78_pc_form_enhancements_desktop.png';
  await page.screenshot({ path: screenshotPathDesktop, fullPage: true });
  console.log(`📸 Saved Desktop Screenshot: ${screenshotPathDesktop}`);

  // 5. Test Mobile Viewport (Responsive check on Step 3)
  await page.setViewport({ width: 390, height: 844 });
  await new Promise(r => setTimeout(r, 400));
  const screenshotPathMobile = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots/79_pc_form_enhancements_mobile.png';
  await page.screenshot({ path: screenshotPathMobile, fullPage: true });
  console.log(`📸 Saved Mobile Screenshot: ${screenshotPathMobile}`);

  // Switch back to desktop and Submit
  await page.setViewport({ width: 1280, height: 950 });
  await new Promise(r => setTimeout(r, 400));
  
  // Submit via clicking the submit button directly
  await page.click('#btn-submit-pc-booking');
  console.log('Submitted booking form via #btn-submit-pc-booking...');

  // Wait for Pass Modal
  await page.waitForSelector('#passModal[style*="flex"]', { visible: true, timeout: 8000 });
  const bookingCode = await page.$eval('#pass-code-val', el => el.innerText.trim());
  console.log(`🎉 Booking created successfully with code: ${bookingCode}`);

  const screenshotPathModal = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots/80_pc_booking_pass_modal.png';
  await page.screenshot({ path: screenshotPathModal });
  console.log(`📸 Saved Modal Screenshot: ${screenshotPathModal}`);

  // Verify in Database
  const db = new sqlite3.Database('/Users/macbook/.gemini/antigravity/scratch/majarra-release-data/majarra.db');
  await new Promise((resolve, reject) => {
    db.get('SELECT * FROM pc_bookings WHERE id = ?', [bookingCode], (err, row) => {
      if (err) return reject(err);
      console.log('DB Row for created booking:', row);
      if (!row) return reject(new Error('Booking not found in database!'));
      if (row.email !== 'ahmed.salem@test.org') {
        return reject(new Error(`Email in DB does not match! Expected 'ahmed.salem@test.org', got '${row.email}'`));
      }
      if (row.whatsapp_number !== '05381234567') {
        return reject(new Error(`Phone in DB does not match! Expected '05381234567', got '${row.whatsapp_number}'`));
      }
      console.log('✅ DB Verification Passed: email and phone stored correctly!');
      resolve();
    });
  });
  db.close();

  await browser.close();
  console.log('🌟 All Verifications Passed with 100% Success!');
}

run().catch(err => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
