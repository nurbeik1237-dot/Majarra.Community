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
  console.log('🚀 Starting Attendees Alignment & Flexibility Test Suite...');

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  // ─────────────────────────────────────────────────────────────
  // STEP 1: Load book.html?hall=ofoq (Nominal Capacity: 25)
  // ─────────────────────────────────────────────────────────────
  console.log('\n--- STEP 1: Load book.html?hall=ofoq and Navigate to Step 3 ---');
  await page.goto('http://localhost:3000/book.html?hall=ofoq', { waitUntil: 'domcontentloaded' });
  await delay(1000);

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

  // Verify on Step 3
  const step3Active = await page.$eval('#wizardStep3', el => el.classList.contains('active'));
  assert(step3Active, 'Arrived at Step 3 successfully');

  // Verify hint element does NOT exist
  const hintEl = await page.$('#attendees-capacity-hint');
  assert(hintEl === null, 'Capacity hint text (السعة القصوى) is completely removed');

  // ─────────────────────────────────────────────────────────────
  // STEP 2: Verify Exact Horizontal Alignment Between Select & Input
  // ─────────────────────────────────────────────────────────────
  console.log('\n--- STEP 2: Measure Alignment Between EventType and AttendeesCount ---');
  const alignment = await page.evaluate(() => {
    const select = document.getElementById('eventType');
    const input = document.getElementById('attendeesCount');
    const labelSelect = document.getElementById('label-eventType');
    const labelInput = document.getElementById('label-attendeesCount');

    const sRect = select.getBoundingClientRect();
    const iRect = input.getBoundingClientRect();
    const lsRect = labelSelect.getBoundingClientRect();
    const liRect = labelInput.getBoundingClientRect();

    return {
      selectTop: sRect.top,
      inputTop: iRect.top,
      selectHeight: sRect.height,
      inputHeight: iRect.height,
      labelSelectTop: lsRect.top,
      labelInputTop: liRect.top,
      diffTop: Math.abs(sRect.top - iRect.top),
      diffHeight: Math.abs(sRect.height - iRect.height),
      diffLabelTop: Math.abs(lsRect.top - liRect.top)
    };
  });

  console.log('Alignment metrics:', alignment);
  assert(alignment.diffTop <= 1, `Inputs top positions are strictly equal (diff: ${alignment.diffTop}px)`);
  assert(alignment.diffHeight <= 1, `Inputs heights are strictly equal (diff: ${alignment.diffHeight}px)`);
  assert(alignment.diffLabelTop <= 1, `Labels top positions are strictly equal (diff: ${alignment.diffLabelTop}px)`);

  // ─────────────────────────────────────────────────────────────
  // STEP 3: Enter 30 and 32 (Flexible Attendance for 25 capacity)
  // ─────────────────────────────────────────────────────────────
  console.log('\n--- STEP 3: Enter 32 for Ofoq (Nominal 25) -> Must be ACCEPTED ---');
  await page.select('#eventType', 'ورشة عمل');
  await page.type('#attendeesCount', '32');
  await page.type('#eventTitle', 'ورشة صناعة الأفلام والمونتاج الرقمي');
  await page.type('#eventDescription', 'جلسة تدريبية وتطبيقية لرواد الأعمال وصناع المحتوى');
  await delay(300);

  // Check inline error is hidden
  const inlineErrorDisplay = await page.$eval('#attendees-capacity-error', el => window.getComputedStyle(el).display);
  assert(inlineErrorDisplay === 'none', 'No error when entering 32 for a 25-capacity hall');

  // Screenshot of aligned step 3 with 32 entered
  const shotAlignedPath = path.resolve('/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/step3_aligned_with_32.png');
  await page.screenshot({ path: shotAlignedPath, fullPage: false });
  console.log('📸 Step 3 aligned screenshot saved to:', shotAlignedPath);

  // Click "التالي" with 32 -> MUST SUCCEED to Step 4!
  await page.click('#wizardStep3 .btn-next-step');
  await delay(500);

  const step4Active = await page.$eval('#wizardStep4', el => el.classList.contains('active'));
  assert(step4Active, 'Successfully advanced to Step 4 with 32 attendees!');

  // ─────────────────────────────────────────────────────────────
  // STEP 4: Return to Step 3 and enter 55 (Excessively large) -> MUST BLOCK
  // ─────────────────────────────────────────────────────────────
  console.log('\n--- STEP 4: Return to Step 3, enter 55 (excessive) -> MUST BLOCK ---');
  await page.evaluate(() => prevBookingStep(4));
  await delay(400);

  await page.evaluate(() => {
    const input = document.getElementById('attendeesCount');
    input.value = '';
  });
  await page.type('#attendeesCount', '55');
  await delay(300);

  // Inline error should now show
  const errorAfter55 = await page.$eval('#attendees-capacity-error', el => window.getComputedStyle(el).display);
  assert(errorAfter55 !== 'none', 'Inline error displayed for 55 attendees');

  // Click "التالي" -> MUST BLOCK
  await page.click('#wizardStep3 .btn-next-step');
  await delay(500);

  const stillStep3 = await page.$eval('#wizardStep3', el => el.classList.contains('active'));
  const isStep4StillInactive = !(await page.$eval('#wizardStep4', el => el.classList.contains('active')));
  assert(stillStep3 && isStep4StillInactive, 'Successfully blocked advancing when attendees count is excessively large (55)');

  const shotBlocked55Path = path.resolve('/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/step3_blocked_excessive_55.png');
  await page.screenshot({ path: shotBlocked55Path, fullPage: false });
  console.log('📸 Excessive 55 blocked screenshot saved to:', shotBlocked55Path);

  await browser.close();
  console.log('\n🎉 ALL ALIGNMENT AND FLEXIBILITY TESTS PASSED PERFECTLY!');
}

run().catch(err => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
