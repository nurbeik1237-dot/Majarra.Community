const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

(async () => {
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });

  const artifactDir = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db';

  console.log('1. Loading pc-booking.html...');
  await page.goto('http://127.0.0.1:3000/pc-booking.html', { waitUntil: 'networkidle2' });
  await new Promise(r => setTimeout(r, 600));

  // 1. Verify Stepper is completely absent/hidden
  const stepperInfo = await page.evaluate(() => {
    const bar = document.getElementById('pc-steps-bar');
    const indicator = document.querySelector('.pc-steps-indicator');
    const heroTitle = document.querySelector('.studio-hero-title')?.innerText?.trim();
    const heroDesc = document.querySelector('.studio-hero-desc')?.innerText?.trim();
    const sectionTitle = document.querySelector('.studio-section-header h2')?.innerText?.trim();
    const sectionDesc = document.querySelector('.studio-section-header p')?.innerText?.trim();
    const ribbonTitle = document.querySelector('.spec-ribbon-title span')?.innerText?.trim();

    return {
      barExists: !!bar,
      indicatorExists: !!indicator,
      heroTitle,
      heroDesc,
      sectionTitle,
      sectionDesc,
      ribbonTitle
    };
  });

  console.log('Stepper & Header Info:', stepperInfo);

  if (stepperInfo.barExists || stepperInfo.indicatorExists) {
    throw new Error('FAIL: Stepper progress bar is still present in DOM!');
  }
  if (!stepperInfo.heroTitle.includes('استوديو الـ PC')) {
    throw new Error(`FAIL: Hero title is incorrect: "${stepperInfo.heroTitle}"`);
  }
  if (stepperInfo.heroDesc.includes('محطة')) {
    throw new Error(`FAIL: Hero description contains "محطة": "${stepperInfo.heroDesc}"`);
  }
  if (!stepperInfo.sectionTitle.includes('أجهزة الـ PC المتاحة')) {
    throw new Error(`FAIL: Section title is incorrect: "${stepperInfo.sectionTitle}"`);
  }
  console.log('✓ Stepper completely removed & Header cleanly updated to "استوديو الـ PC"');

  // 2. Verify Workstation Cards
  const cardsInfo = await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('.station-card-3d'));
    return cards.map(c => {
      const id = c.id;
      const name = c.querySelector('.workstation-name')?.innerText?.trim();
      const status = c.querySelector('.station-status-corner')?.innerText?.trim();
      const action = c.querySelector('.station-select-action')?.innerText?.trim();
      const specs = Array.from(c.querySelectorAll('.card-spec-item')).map(s => s.innerText.trim());
      const hasSwBadges = !!c.querySelector('.card-software-badges');
      return { id, name, status, action, specs, hasSwBadges };
    });
  });

  console.log('Cards Info:', cardsInfo);

  if (cardsInfo.length === 0) throw new Error('FAIL: No station cards found!');
  for (const c of cardsInfo) {
    if (c.name.includes('محطة')) throw new Error(`FAIL: Card name contains "محطة": "${c.name}"`);
    if (c.hasSwBadges) throw new Error('FAIL: Card still contains software badges!');
    if (c.specs.length !== 3) throw new Error(`FAIL: Card should have exactly 3 specs (المعالج، الرامات، المساحة), got ${c.specs.length}`);
    if (!c.action.includes('اختيار هذا الجهاز')) throw new Error(`FAIL: Action button text incorrect: "${c.action}"`);
  }
  console.log('✓ All station cards clean: names are PC-01/02/03, exactly 3 specs, zero software badge clutter');

  // 3. Take Screenshot of Step 1 (Clean Executive View)
  const step1ScreenshotPath = path.join(artifactDir, 'pc_step1_clean_executive.png');
  await page.screenshot({ path: step1ScreenshotPath, fullPage: false });
  console.log(`✓ Screenshot saved: ${step1ScreenshotPath}`);

  // 4. Select PC-01 and Proceed to Step 2
  console.log('4. Selecting PC-01 and moving to Step 2...');
  await page.click('#card-station-PC-01');
  await new Promise(r => setTimeout(r, 300));

  const afterSelectAction = await page.evaluate(() => {
    return document.querySelector('#card-station-PC-01 .station-select-action')?.innerText?.trim();
  });
  if (!afterSelectAction.includes('تم اختيار الجهاز')) {
    throw new Error(`FAIL: Action text after selection is: "${afterSelectAction}"`);
  }
  console.log('✓ Action button updated to "تم اختيار الجهاز"');

  await page.click('#btn-step-1-next');
  await new Promise(r => setTimeout(r, 500));

  // 5. Verify Step 2 Button and Banner
  const step2Info = await page.evaluate(() => {
    const isStep2 = document.getElementById('step-panel-2').classList.contains('is-active');
    const backBtnText = document.querySelector('#step-panel-2 .btn-nav-prev')?.innerText?.trim();
    const bannerText = document.getElementById('selected-slot-preview')?.innerText?.trim();
    return { isStep2, backBtnText, bannerText };
  });

  console.log('Step 2 Info:', step2Info);
  if (!step2Info.isStep2) throw new Error('FAIL: Step 2 is not active!');
  if (!step2Info.backBtnText.includes('تغيير الجهاز')) {
    throw new Error(`FAIL: Step 2 back button text: "${step2Info.backBtnText}"`);
  }
  console.log('✓ Step 2 back button correctly reads "→ تغيير الجهاز"');

  const step2ScreenshotPath = path.join(artifactDir, 'pc_step2_clean_view.png');
  await page.screenshot({ path: step2ScreenshotPath, fullPage: false });
  console.log(`✓ Screenshot saved: ${step2ScreenshotPath}`);

  // 6. Proceed to Step 3
  console.log('6. Proceeding to Step 3...');
  await page.click('#btn-step-2-next');
  await new Promise(r => setTimeout(r, 500));

  const step3Info = await page.evaluate(() => {
    const isStep3 = document.getElementById('step-panel-3').classList.contains('is-active');
    const purposeLabel = document.querySelector('label[for="pc-user-purpose"] .luxury-label-text, label[for="pc-user-purpose"]')?.innerText?.trim();
    return { isStep3, purposeLabel };
  });

  console.log('Step 3 Info:', step3Info);
  if (!step3Info.isStep3) throw new Error('FAIL: Step 3 is not active!');
  if (!step3Info.purposeLabel.includes('مجال الاستخدام')) {
    throw new Error(`FAIL: Purpose label is: "${step3Info.purposeLabel}"`);
  }
  console.log('✓ Step 3 label correctly reads "مجال الاستخدام"');

  // 7. Test Mobile View (375px)
  console.log('7. Testing Mobile View (375px)...');
  await page.setViewport({ width: 375, height: 812 });
  await page.click('#step-panel-3 .btn-nav-prev'); // Go back to Step 2
  await new Promise(r => setTimeout(r, 400));
  await page.click('#step-panel-2 .btn-nav-prev'); // Go back to Step 1
  await new Promise(r => setTimeout(r, 400));

  const mobileScreenshotPath = path.join(artifactDir, 'pc_step1_mobile_clean.png');
  await page.screenshot({ path: mobileScreenshotPath, fullPage: false });
  console.log(`✓ Mobile Screenshot saved: ${mobileScreenshotPath}`);

  await browser.close();
  console.log('\n===========================================');
  console.log('🎉 ALL PC HEADER & TERMINOLOGY CLEAN TESTS PASSED 100%!');
  console.log('===========================================');
})();
