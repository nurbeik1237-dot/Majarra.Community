const puppeteer = require('puppeteer');
const path = require('path');

const delay = ms => new Promise(res => setTimeout(res, ms));

function assert(condition, message, details = '') {
  if (!condition) {
    throw new Error(`Assertion failed: ${message} ${details ? '-> ' + details : ''}`);
  }
  console.log(`✅ ${message}`);
}

async function run() {
  console.log('🚀 Starting Attendees Capacity Validation Test Suite...');

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  // ─────────────────────────────────────────────────────────────
  // TEST 1: Load book.html?hall=diwan (Capacity: 30)
  // ─────────────────────────────────────────────────────────────
  console.log('\n--- TEST 1: Navigate to Step 3 for Diwan Hall (Cap: 30) ---');
  await page.goto('http://localhost:3000/book.html?hall=diwan', { waitUntil: 'domcontentloaded' });
  await delay(1000);

  // Complete Step 1
  await page.click('#entityChoiceVolunteer');
  await page.click('#sessionChoiceSingle');
  await page.click('#wizardStep1 .btn-next-step');
  await delay(400);

  // Complete Step 2
  await page.type('#organizerName', 'محمد نور');
  await page.type('#whatsappNumber', '05551234567');
  await page.type('#email', 'nur@example.com');
  await page.type('#executorName', 'فريق مجرة');
  await page.click('#wizardStep2 .btn-next-step');
  await delay(400);

  // Verify we are on Step 3
  const step3Active = await page.$eval('#wizardStep3', el => el.classList.contains('active'));
  assert(step3Active, 'Arrived at Step 3 successfully');

  // Verify capacity hint shows Diwan (30)
  const hintCapText = await page.$eval('#hint-hall-capacity', el => el.textContent.trim());
  assert(hintCapText.includes('30'), 'Capacity hint correctly displays 30 for Diwan', hintCapText);

  // ─────────────────────────────────────────────────────────────
  // TEST 2: Type 55 attendees (exceeding 30) -> Check Live Error
  // ─────────────────────────────────────────────────────────────
  console.log('\n--- TEST 2: Enter 55 attendees and verify immediate validation ---');
  await page.select('#eventType', 'ورشة عمل');
  await page.type('#attendeesCount', '55');
  await page.type('#eventTitle', 'ورشة تدريبية في صناعة المحتوى البصري');
  await page.type('#eventDescription', 'تدريب عملي متقدم على تقنيات التصوير والمونتاج الاحترافي');
  await delay(300);

  // Check inline error is visible
  const inlineErrorDisplay = await page.$eval('#attendees-capacity-error', el => window.getComputedStyle(el).display);
  const inlineErrorText = await page.$eval('#attendees-error-text', el => el.textContent.trim());
  assert(inlineErrorDisplay !== 'none', 'Inline error is visible when entering 55', `Display: ${inlineErrorDisplay}`);
  assert(inlineErrorText.includes('30') && inlineErrorText.includes('55'), 'Inline error mentions 55 attendees and 30 max capacity', inlineErrorText);

  // ─────────────────────────────────────────────────────────────
  // TEST 3: Click "التالي" with 55 attendees -> MUST BLOCK Step 3
  // ─────────────────────────────────────────────────────────────
  console.log('\n--- TEST 3: Click "التالي" with 55 attendees -> MUST NOT leave Step 3 ---');
  await page.click('#wizardStep3 .btn-next-step');
  await delay(500);

  // Step 3 must STILL be active, and Step 4 must NOT be active
  const isStillStep3 = await page.$eval('#wizardStep3', el => el.classList.contains('active'));
  const isStep4Active = await page.$eval('#wizardStep4', el => el.classList.contains('active'));
  assert(isStillStep3 && !isStep4Active, 'Form correctly blocked advancing from Step 3 when attendees exceed capacity');

  // Check alert box
  const alertDisplay = await page.$eval('#standalone-alert-box', el => window.getComputedStyle(el).display);
  const alertText = await page.$eval('#standalone-alert-box', el => el.textContent.trim());
  assert(alertDisplay !== 'none', 'Alert banner displayed on blocked attempt', alertText);

  const shotBlockPath = path.resolve('/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/step3_capacity_blocked_55.png');
  await page.screenshot({ path: shotBlockPath, fullPage: false });
  console.log('📸 Blocked step 3 screenshot saved to:', shotBlockPath);

  // ─────────────────────────────────────────────────────────────
  // TEST 4: Fix attendees count to 28 (valid) -> Check proceeding
  // ─────────────────────────────────────────────────────────────
  console.log('\n--- TEST 4: Correct attendees to 28 and click "التالي" ---');
  // Clear and type 28
  await page.evaluate(() => {
    const input = document.getElementById('attendeesCount');
    input.value = '';
  });
  await page.type('#attendeesCount', '28');
  await delay(300);

  // Check inline error is hidden
  const inlineErrorDisplayFixed = await page.$eval('#attendees-capacity-error', el => window.getComputedStyle(el).display);
  assert(inlineErrorDisplayFixed === 'none', 'Inline error is hidden after correcting attendees to 28');

  // Click "التالي"
  await page.click('#wizardStep3 .btn-next-step');
  await delay(500);

  // Step 4 must now be active!
  const isStep4NowActive = await page.$eval('#wizardStep4', el => el.classList.contains('active'));
  assert(isStep4NowActive, 'Successfully advanced to Step 4 after correcting attendees count');

  const shotSuccessPath = path.resolve('/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/step4_advanced_after_fix.png');
  await page.screenshot({ path: shotSuccessPath, fullPage: false });
  console.log('📸 Step 4 advanced screenshot saved to:', shotSuccessPath);

  // ─────────────────────────────────────────────────────────────
  // TEST 5: Mobile Viewport (390x844) Check
  // ─────────────────────────────────────────────────────────────
  console.log('\n--- TEST 5: Mobile Viewport Check for Step 3 Capacity UI ---');
  await page.setViewport({ width: 390, height: 844, isMobile: true });
  // Go back to step 3
  await page.evaluate(() => {
    prevBookingStep(4);
  });
  await delay(600);

  const shotMobilePath = path.resolve('/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/step3_capacity_mobile.png');
  await page.screenshot({ path: shotMobilePath, fullPage: false });
  console.log('📸 Step 3 mobile screenshot saved to:', shotMobilePath);

  await browser.close();
  console.log('\n🎉 ALL ATTENDEES CAPACITY VALIDATION TESTS PASSED PERFECTLY!');
}

run().catch(err => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
