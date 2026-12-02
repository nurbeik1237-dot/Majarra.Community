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
  console.log('🚀 Starting Step 4 24h Advance Notice Test Suite...');

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  // 1. Load book.html
  console.log('\n--- Test 1: Load book.html and Verify Initial Default Date ---');
  await page.goto('http://127.0.0.1:3000/book.html?hall=ofoq', { waitUntil: 'domcontentloaded' });
  await delay(1200);

  const initialDates = await page.evaluate(() => {
    const sVal = document.getElementById('startDate')?.value;
    const now = new Date();
    const sTime = document.getElementById('startTime')?.value || '11:00';
    const [sH, sM] = sTime.split(':').map(Number);
    const parts = (sVal || '').split('-').map(Number);
    const bDate = new Date(parts[0], parts[1] - 1, parts[2], sH, sM);
    const diffHours = (bDate.getTime() - now.getTime()) / (1000 * 3600);
    return { startDate: sVal, diffHours, minNotice: window.siteBookingPolicy?.minNoticeHours };
  });

  console.log('Initial pre-selected date info:', initialDates);
  assert(initialDates.diffHours >= (initialDates.minNotice || 24), 'Default pre-selected date satisfies 24h minimum notice requirement');

  // Complete Step 1
  await page.click('#entityChoiceVolunteer');
  await page.click('#sessionChoiceSingle');
  await page.click('#wizardStep1 .btn-next-step');
  await delay(400);

  // Complete Step 2
  await page.type('#organizerName', 'محمد نور غشيم');
  await page.type('#whatsappNumber', '05551234567');
  await page.type('#email', 'nur@example.com');
  await page.type('#executorName', 'فريق مجرة الشبابي');
  await page.click('#wizardStep2 .btn-next-step');
  await delay(400);

  // Complete Step 3
  await page.select('#eventType', 'ورشة عمل');
  await page.type('#attendeesCount', '25');
  await page.type('#eventTitle', 'ورشة صناعة الأفلام والمونتاج الرقمي');
  await page.type('#eventDescription', 'جلسة تدريبية وتطبيقية لرواد الأعمال وصناع المحتوى');
  await page.click('#wizardStep3 .btn-next-step');
  await delay(500);

  // Verify on Step 4
  const step4Active = await page.$eval('#wizardStep4', el => el.classList.contains('active'));
  assert(step4Active, 'Arrived at Step 4 successfully');

  // 2. Test Invalid Notice Selection: Set Date to Today
  console.log('\n--- Test 2: Set Date to Today (Under 24h Notice) -> Must Show Inline Warning and BLOCK Next ---');
  await page.evaluate(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const todayYMD = `${y}-${m}-${d}`;
    
    selectedStartDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    selectedEndDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    document.getElementById('startDate').value = todayYMD;
    document.getElementById('startDateInput').value = todayYMD;
    updateDateDisplays();
    updateAdvanceNoticeBanner();
  });
  await delay(300);

  // Verify #advanceNoticeAlert is displayed with red alert text
  const noticeDisplay = await page.$eval('#advanceNoticeAlert', el => {
    return {
      display: window.getComputedStyle(el).display,
      text: el.innerText
    };
  });
  console.log('Step 4 Inline Notice Display:', noticeDisplay);
  assert(noticeDisplay.display !== 'none', 'Inline notice banner is visible in Step 4');
  assert(noticeDisplay.text.includes('24 ساعة'), 'Inline notice banner explicitly mentions 24 hours requirement');

  // Take screenshot of Step 4 with inline warning
  const step4BlockedShot = path.resolve('/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/step4_blocked_24h_notice.png');
  await page.screenshot({ path: step4BlockedShot });
  console.log('📸 Step 4 blocked screenshot saved to:', step4BlockedShot);

  // Click "التالي" in Step 4 -> MUST BLOCK!
  await page.click('#wizardStep4 .btn-next-step');
  await delay(400);

  const stillStep4 = await page.$eval('#wizardStep4', el => el.classList.contains('active'));
  assert(stillStep4, 'Wizard correctly BLOCKED advancing and remained on Step 4');

  const alertBoxText = await page.$eval('#standalone-alert-box', el => el.innerText);
  console.log('Standalone Alert Box text:', alertBoxText);
  assert(alertBoxText.includes('24 ساعة'), 'Standalone alert box warns about 24h notice requirement');

  // 3. Test Calendar Modal: Click disabled today cell -> displays in-modal alert
  console.log('\n--- Test 3: Open Calendar Modal & Click Today -> Must Show calNoticeAlert ---');
  await page.click('#startDateTriggerBox');
  await delay(400);

  const calModalOpen = await page.$eval('#majarraCalendarModalOverlay', el => el.classList.contains('active'));
  assert(calModalOpen, 'Calendar modal opened successfully');

  // Click today's cell (which is disabled)
  await page.click('.cal-day-cell.is-today');
  await delay(300);

  const calAlertInfo = await page.$eval('#calNoticeAlert', el => ({
    display: window.getComputedStyle(el).display,
    text: el.innerText
  }));
  console.log('Calendar Modal Alert:', calAlertInfo);
  assert(calAlertInfo.display !== 'none', 'Calendar in-modal alert banner is visible');
  assert(calAlertInfo.text.includes('24 ساعة'), 'Calendar alert warns about 24h notice requirement');

  // Take screenshot of calendar modal showing notice alert
  const calModalShot = path.resolve('/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/calendar_modal_24h_alert.png');
  await page.screenshot({ path: calModalShot });
  console.log('📸 Calendar modal alert screenshot saved to:', calModalShot);

  // Close calendar modal
  await page.evaluate(() => closeMajarraCalendarModal());
  await delay(300);

  // 4. Test Valid Date: Pick valid date (e.g. 5 days from now)
  console.log('\n--- Test 4: Select Valid Future Date (5 days from now) -> Must Allow Advancing ---');
  await page.evaluate(() => {
    const validDate = new Date();
    validDate.setDate(validDate.getDate() + 5);
    const y = validDate.getFullYear();
    const m = String(validDate.getMonth() + 1).padStart(2, '0');
    const d = String(validDate.getDate()).padStart(2, '0');
    const validYMD = `${y}-${m}-${d}`;
    
    selectedStartDate = new Date(validDate.getFullYear(), validDate.getMonth(), validDate.getDate());
    selectedEndDate = new Date(validDate.getFullYear(), validDate.getMonth(), validDate.getDate());
    document.getElementById('startDate').value = validYMD;
    document.getElementById('startDateInput').value = validYMD;
    updateDateDisplays();
    updateAdvanceNoticeBanner();
  });
  await delay(300);

  // Verify #advanceNoticeAlert is now hidden
  const noticeDisplayAfter = await page.$eval('#advanceNoticeAlert', el => window.getComputedStyle(el).display);
  assert(noticeDisplayAfter === 'none', 'Advance notice warning is cleanly removed for valid date');

  // Click "التالي" in Step 4 -> MUST ADVANCE to Step 6 (since volunteer skips Step 5)
  await page.click('#wizardStep4 .btn-next-step');
  await delay(600);

  const step6Active = await page.$eval('#wizardStep6', el => el.classList.contains('active'));
  assert(step6Active, 'Successfully advanced to Step 6 with valid date meeting 24h notice!');

  // Take screenshot of Step 6 reached
  const step6SuccessShot = path.resolve('/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/step6_reached_valid_date.png');
  await page.screenshot({ path: step6SuccessShot });
  console.log('📸 Step 6 success screenshot saved to:', step6SuccessShot);

  await browser.close();
  console.log('\n🎉 ALL Step 4 24h Advance Notice tests PASSED successfully!\n');
}

run().catch(err => {
  console.error('❌ Test suite failed:', err);
  process.exit(1);
});
