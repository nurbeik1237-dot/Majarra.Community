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

  console.log('Navigating to http://127.0.0.1:3000/pc-booking.html...');
  await page.goto('http://127.0.0.1:3000/pc-booking.html', { waitUntil: 'networkidle2' });

  // Wait for dynamic ribbon to render
  await page.waitForSelector('.unified-spec-ribbon');
  await new Promise(r => setTimeout(r, 1000));

  const ribbonData = await page.evaluate(() => {
    const ribbon = document.querySelector('.unified-spec-ribbon');
    if (!ribbon) return null;
    const title = ribbon.querySelector('.spec-ribbon-title')?.innerText?.trim();
    const pills = Array.from(ribbon.querySelectorAll('.spec-tech-pill')).map(p => p.innerText.trim());
    const rect = ribbon.getBoundingClientRect();
    return {
      title,
      pills,
      pillsCount: pills.length,
      width: rect.width,
      height: rect.height
    };
  });

  console.log('Ribbon data on desktop:', JSON.stringify(ribbonData, null, 2));

  // Screenshot Desktop Ribbon
  const ribbonElement = await page.$('.unified-spec-ribbon');
  const artifactDir = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db';
  const ribbonCropPath = path.join(artifactDir, 'pc_hardware_ribbon_crop.png');
  await ribbonElement.screenshot({ path: ribbonCropPath });
  console.log('Saved ribbon crop screenshot to:', ribbonCropPath);

  // Full section screenshot
  const sectionElement = await page.$('#step-panel-1');
  const sectionScreenshotPath = path.join(artifactDir, 'pc_booking_step1_hardware.png');
  await sectionElement.screenshot({ path: sectionScreenshotPath });
  console.log('Saved section screenshot to:', sectionScreenshotPath);

  // Mobile test
  await page.setViewport({ width: 375, height: 812 });
  await page.reload({ waitUntil: 'networkidle2' });
  await page.waitForSelector('.unified-spec-ribbon');
  await new Promise(r => setTimeout(r, 1000));

  const mobileRibbon = await page.$('.unified-spec-ribbon');
  const mobileCropPath = path.join(artifactDir, 'pc_hardware_ribbon_mobile.png');
  await mobileRibbon.screenshot({ path: mobileCropPath });
  console.log('Saved mobile ribbon screenshot to:', mobileCropPath);

  await browser.close();

  if (ribbonData && ribbonData.pillsCount === 3) {
    console.log('✅ TEST PASSED: Spec ribbon contains exactly 3 sleek pills (CPU, RAM, Storage).');
    process.exit(0);
  } else {
    console.error('❌ TEST FAILED: Spec ribbon count is not 3! Got:', ribbonData?.pillsCount);
    process.exit(1);
  }
})();
