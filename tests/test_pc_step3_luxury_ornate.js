const puppeteer = require('puppeteer');
const path = require('path');

(async () => {
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 950 });

  const artifactDir = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db';

  page.on('console', msg => console.log('PAGE LOG:', msg.text()));
  page.on('response', async res => {
    if (res.url().includes('/api/public/pc/book')) {
      console.log('BOOK API STATUS:', res.status());
      console.log('BOOK API BODY:', await res.text());
    }
  });

  console.log('1. Loading pc-booking.html...');
  await page.goto('http://127.0.0.1:3000/pc-booking.html', { waitUntil: 'networkidle2' });
  await new Promise(r => setTimeout(r, 600));

  // 1. Select PC-02
  console.log('2. Selecting PC-02 and moving to Step 2...');
  await page.click('#card-station-PC-02');
  await new Promise(r => setTimeout(r, 300));
  await page.click('#btn-step-1-next');
  await new Promise(r => setTimeout(r, 600));

  // 2. Move to Step 3
  console.log('3. Proceeding to Step 3 (Luxury Ornate Form)...');
  await page.click('#btn-step-2-next');
  await new Promise(r => setTimeout(r, 600));

  // 3. Verify Step 3 Elements and Content
  const step3Audit = await page.evaluate(() => {
    const isStep3Active = document.getElementById('step-panel-3').classList.contains('is-active');
    const headerTitle = document.querySelector('#step-panel-3 .studio-section-header h2')?.innerText?.trim();
    const headerDesc = document.querySelector('#step-panel-3 .studio-section-header p')?.innerText?.trim();

    // Check label badges
    const badgesCount = document.querySelectorAll('.luxury-label-badge').length;

    // Check phone hint
    const phoneHintText = document.getElementById('phone-validation-hint')?.innerText?.trim();

    // Check purpose options
    const purposeSelect = document.getElementById('pc-user-purpose');
    const options = Array.from(purposeSelect?.options || []).map(o => o.text.trim());

    // Check membership cards
    const memberCards = Array.from(document.querySelectorAll('.membership-luxury-card')).map(c => c.innerText.trim());

    // Check notice strip
    const noticeText = document.querySelector('.luxury-instant-notice')?.innerText?.trim();

    // Check old bulky box absence
    const hasOldNotice = document.body.innerText.includes('ضمان التنظيم: يخضع هذا الطلب لمراجعة الإدارة لضمان أفضل تنظيم للمحطات');

    return {
      isStep3Active,
      headerTitle,
      headerDesc,
      badgesCount,
      phoneHintText,
      options,
      memberCards,
      noticeText,
      hasOldNotice
    };
  });

  console.log('Step 3 Audit Data:', step3Audit);

  if (!step3Audit.isStep3Active) throw new Error('FAIL: Step 3 panel is not active!');
  if (step3Audit.badgesCount < 4) throw new Error(`FAIL: Expected luxury label badges, found only ${step3Audit.badgesCount}`);
  if (step3Audit.phoneHintText !== '') throw new Error(`FAIL: Phone hint should be empty initially, got: "${step3Audit.phoneHintText}"`);
  if (step3Audit.hasOldNotice) throw new Error('FAIL: Old bureaucratic notice box is still present!');

  for (const opt of step3Audit.options) {
    if (opt.includes('(') || opt.includes(')')) {
      throw new Error(`FAIL: Option still contains parentheses clutter: "${opt}"`);
    }
  }
  console.log('✓ All purpose options clean and free of software/parentheses clutter!');

  // 4. Capture Desktop Screenshot of Ornate Step 3
  const step3DesktopScreenshot = path.join(artifactDir, 'pc_step3_ornate_desktop.png');
  await page.screenshot({ path: step3DesktopScreenshot, fullPage: false });
  console.log(`✓ Desktop Screenshot saved: ${step3DesktopScreenshot}`);

  // 5. Test Interactive Behavior (Fill form)
  console.log('5. Filling form fields to verify smooth interaction...');
  await page.type('#pc-user-name', 'محمد نور');
  await page.type('#pc-user-whatsapp', '05012345678');
  await page.type('#pc-user-email', 'nur@example.com');

  // Toggle membership card
  // Toggle membership card (click the luxury label)
  await page.click('.membership-luxury-card:first-child');
  await new Promise(r => setTimeout(r, 200));

  // Change purpose
  await page.select('#pc-user-purpose', 'مونتاج وفيديو');
  await page.type('#pc-purpose-details', 'مشروع فيلم وثائقي جديد');

  // 6. Capture Mobile Screenshot (375px)
  console.log('6. Testing Mobile View (375px)...');
  await page.setViewport({ width: 375, height: 812 });
  await new Promise(r => setTimeout(r, 300));
  const step3MobileScreenshot = path.join(artifactDir, 'pc_step3_ornate_mobile.png');
  await page.screenshot({ path: step3MobileScreenshot, fullPage: false });
  console.log(`✓ Mobile Screenshot saved: ${step3MobileScreenshot}`);

  // 7. Submit Booking
  console.log('7. Submitting booking form...');
  await page.setViewport({ width: 1280, height: 950 });
  await page.evaluate(() => document.getElementById('btn-submit-pc-booking').click());
  await new Promise(r => setTimeout(r, 1800));

  // Verify Pass Modal opened
  const passModalData = await page.evaluate(() => {
    const modal = document.getElementById('passModal');
    const isVisible = modal && window.getComputedStyle(modal).display !== 'none';
    const code = document.getElementById('pass-code-val')?.innerText?.trim();
    const name = document.getElementById('pass-user-name')?.innerText?.trim();
    const station = document.getElementById('pass-station-name')?.innerText?.trim();
    return { isVisible, code, name, station };
  });

  console.log('Pass Modal Data:', passModalData);
  if (!passModalData.isVisible) throw new Error('FAIL: Pass modal did not open upon successful booking!');
  if (!passModalData.code || !passModalData.code.startsWith('MJR-')) throw new Error(`FAIL: Invalid booking pass code: "${passModalData.code}"`);
  console.log('✓ Pass modal opened successfully with valid booking code:', passModalData.code);

  const passModalScreenshot = path.join(artifactDir, 'pc_pass_modal_success.png');
  await page.screenshot({ path: passModalScreenshot, fullPage: false });
  console.log(`✓ Pass Modal Screenshot saved: ${passModalScreenshot}`);

  await browser.close();
  console.log('\n===========================================');
  console.log('🎉 ALL STEP 3 LUXURY & ORNATE REFINEMENT TESTS PASSED 100%!');
  console.log('===========================================');
})();
