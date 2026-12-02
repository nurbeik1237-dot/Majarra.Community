const puppeteer = require('puppeteer');
const assert = require('assert');

const delay = ms => new Promise(r => setTimeout(r, ms));

async function run() {
  console.log('🚀 Running User Flow Test: Full Center Booking with 40 attendees...');
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  // 1. Navigate to booking page
  await page.goto('http://127.0.0.1:3000/book.html', { waitUntil: 'domcontentloaded' });
  await delay(800);

  // 2. Step 1: Volunteer entity & single session
  console.log('--- Step 1: Category & Session Pace ---');
  await page.click('#entityChoiceVolunteer');
  await page.click('#sessionChoiceSingle');
  await page.click('#wizardStep1 .btn-next-step');
  await delay(400);

  // 3. Step 2: Organizer Info
  console.log('--- Step 2: Organizer Info ---');
  await page.type('#organizerName', 'محمد نور غشيم');
  await page.type('#whatsappNumber', '05234567865');
  await page.type('#email', 'nur@majarra.org');
  await page.type('#executorName', 'شوسب');
  await page.click('#wizardStep2 .btn-next-step');
  await delay(400);

  // 4. Step 3: Event details & Select 'المركز كلياً' & 40 attendees
  console.log('--- Step 3: Event & Hall (المركز كلياً + 40 attendees) ---');
  await page.select('#eventType', 'ورشة عمل');
  await page.type('#eventTitle', 'روب');
  await page.type('#eventDescription', 'فعالية تدريبية شبابية شاملة لكافة قاعات المركز');

  // Click Full Center hall option
  const fullHallCard = await page.$('.hall-card-option[data-hall="full"]');
  if (fullHallCard) {
    await fullHallCard.click();
  } else {
    await page.evaluate(() => switchHallDirect('full'));
  }
  await delay(300);

  // Enter 40 attendees
  await page.type('#attendeesCount', '40');
  await delay(300);

  // Verify no error is displayed
  const inlineErrorDisplay = await page.$eval('#attendees-capacity-error', el => window.getComputedStyle(el).display);
  assert.strictEqual(inlineErrorDisplay, 'none', 'Inline error must NOT be displayed for 40 attendees in Center Entirely');
  console.log('✅ Step 3: 40 attendees accepted without any warning for المركز كلياً');

  await page.click('#wizardStep3 .btn-next-step');
  await delay(500);

  // 5. Step 4: Pick Date & Time Slot
  console.log('--- Step 4: Pick Date & Time Slot ---');
  const targetDate = new Date(Date.now() + 3 * 86400000).toISOString().split('T')[0];
  await page.evaluate((d) => {
    if (typeof selectLuxuryDate === 'function') {
      selectLuxuryDate(d);
    }
    const startEl = document.getElementById('startTime');
    const endEl = document.getElementById('endTime');
    if (startEl) startEl.value = '11:00';
    if (endEl) endEl.value = '14:00';
    if (typeof calculateExactFees === 'function') calculateExactFees();
    if (typeof checkSlotAvailabilityLive === 'function') checkSlotAvailabilityLive();
  }, targetDate);
  await delay(500);

  await page.click('#wizardStep4 .btn-next-step');
  await delay(500);

  // 6. Step 6: Review & Terms
  console.log('--- Step 6: Terms Checklist ---');
  const step6Visible = await page.$eval('#wizardStep6', el => window.getComputedStyle(el).display !== 'none');
  assert.strictEqual(step6Visible, true, 'Wizard Step 6 must be active and visible');

  // Verify summary shows 'المركز كلياً'
  const revHall = await page.$eval('#revHall', el => el.innerText.trim());
  console.log('Summary Hall:', revHall);
  assert.ok(revHall.includes('المركز'), 'Summary review must show المركز كلياً');

  // Check all terms
  await page.click('#btnSelectAllTerms');
  await delay(400);

  // Verify NO error banner exists before submitting
  const alertBoxDisplay = await page.$eval('#standalone-alert-box', el => window.getComputedStyle(el).display);
  assert.strictEqual(alertBoxDisplay, 'none', 'Alert box must be hidden before submission');

  // Capture screenshot of Step 6 in clean, working state
  await page.screenshot({ path: '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/step6_full_center_40_clean.png' });
  console.log('📸 Saved clean Step 6 screenshot');

  // Submit booking
  console.log('--- Submitting Booking ---');
  await page.click('#finalSubmitBtn');
  await delay(2500);

  // Check submission result
  const successResult = await page.evaluate(() => {
    const wrapper = document.querySelector('.success-screen-wrapper');
    const title = document.querySelector('.success-title');
    const trackingCode = document.getElementById('trackingCodeText');
    const alertBox = document.getElementById('standalone-alert-box') || document.getElementById('step6-alert-box');
    const alertText = (alertBox && window.getComputedStyle(alertBox).display !== 'none') ? alertBox.innerText : null;
    return {
      wrapperExists: !!wrapper,
      titleText: title ? title.innerText.trim() : null,
      bookingId: trackingCode ? trackingCode.innerText.trim() : null,
      alertText
    };
  });

  console.log('Submission result:', successResult);

  assert.strictEqual(successResult.alertText, null, `Should have no error alert, but got: ${successResult.alertText}`);
  assert.strictEqual(successResult.wrapperExists, true, 'Success screen must be displayed');
  assert.ok(successResult.bookingId, 'Booking ID must be generated');

  await page.screenshot({ path: '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/step6_submission_success.png' });
  console.log('📸 Saved submission success screenshot');

  await browser.close();
  console.log('\n🎉 TEST COMPLETED WITH 100% SUCCESS! The bug is completely eradicated!');
}

run().catch(err => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
