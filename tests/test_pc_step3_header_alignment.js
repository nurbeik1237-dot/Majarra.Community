const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

(async () => {
  console.log('🚀 Starting Step 3 Header Alignment & Visual Verification Test...');

  const screenshotsDir = path.join(__dirname, '..', 'screenshots');
  if (!fs.existsSync(screenshotsDir)) {
    fs.mkdirSync(screenshotsDir, { recursive: true });
  }

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  try {
    // 1. Desktop Verification (1440 x 900)
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 950 });

    console.log('🌐 Navigating to http://127.0.0.1:3000/pc-booking.html (Desktop)...');
    await page.goto('http://127.0.0.1:3000/pc-booking.html', { waitUntil: 'networkidle2' });

    // Step 1: Select Station PC-01
    await page.waitForSelector('#card-station-PC-01', { timeout: 5000 });
    await page.click('#card-station-PC-01');
    console.log('✅ Selected PC-01');

    await page.waitForSelector('#btn-step-1-next:not([disabled])', { timeout: 5000 });
    await page.click('#btn-step-1-next');
    console.log('✅ Advanced to Step 2');

    // Step 2: Ensure valid active day is selected
    await page.waitForSelector('.day-chip.is-selected', { timeout: 5000 });
    console.log('✅ Default valid day is active');

    // Click Start Time Trigger
    await page.waitForSelector('#pcStartTimeWrapper .custom-select-trigger', { timeout: 5000 });
    await page.click('#pcStartTimeWrapper .custom-select-trigger');
    await page.waitForSelector('#pcStartTimeMenu .custom-option:not(.disabled)', { timeout: 5000 });
    const startOptions = await page.$$('#pcStartTimeMenu .custom-option:not(.disabled)');
    if (startOptions.length > 0) {
      await startOptions[0].click();
      console.log('✅ Selected start time option');
    }

    // Click End Time Trigger
    await page.waitForSelector('#pcEndTimeWrapper .custom-select-trigger', { timeout: 5000 });
    await page.click('#pcEndTimeWrapper .custom-select-trigger');
    await page.waitForSelector('#pcEndTimeMenu .custom-option:not(.disabled)', { timeout: 5000 });
    const endOptions = await page.$$('#pcEndTimeMenu .custom-option:not(.disabled)');
    if (endOptions.length > 0) {
      await endOptions[0].click();
      console.log('✅ Selected end time option');
    }

    await page.waitForSelector('#btn-step-2-next:not([disabled])', { timeout: 5000 });
    await page.click('#btn-step-2-next');
    console.log('✅ Advanced to Step 3');

    // Wait for Step 3 to be active
    await page.waitForSelector('#step-panel-3.is-active', { timeout: 5000 });
    await new Promise(r => setTimeout(r, 600));

    // Measure alignment between header and checkout form box
    const alignment = await page.evaluate(() => {
      const header = document.querySelector('#step-panel-3 .studio-section-header');
      const formBox = document.querySelector('#step-panel-3 .checkout-form-box');
      const container = document.querySelector('#step-panel-3 .checkout-container-centered');

      if (!header || !formBox || !container) {
        return { error: 'Elements not found' };
      }

      const hRect = header.getBoundingClientRect();
      const fRect = formBox.getBoundingClientRect();
      const cRect = container.getBoundingClientRect();

      const hCenterX = hRect.left + hRect.width / 2;
      const fCenterX = fRect.left + fRect.width / 2;

      return {
        header: { left: hRect.left, right: hRect.right, width: hRect.width, centerX: hCenterX },
        formBox: { left: fRect.left, right: fRect.right, width: fRect.width, centerX: fCenterX },
        container: { left: cRect.left, right: cRect.right, width: cRect.width },
        centerDiff: Math.abs(hCenterX - fCenterX)
      };
    });

    console.log('📊 Alignment Metrics (Desktop):', JSON.stringify(alignment, null, 2));

    if (alignment.centerDiff > 3) {
      throw new Error(`Alignment failed! Center difference is ${alignment.centerDiff}px`);
    } else {
      console.log(`🎯 PERFECT AXIS: Header centerX matches FormBox centerX with delta of ${alignment.centerDiff.toFixed(2)}px!`);
    }

    const desktopScreenshotPath = path.join(screenshotsDir, 'pc_step3_centered_desktop.png');
    await page.screenshot({ path: desktopScreenshotPath, fullPage: false });
    console.log(`📸 Desktop screenshot saved: ${desktopScreenshotPath}`);

    // Also copy to artifacts dir
    const artifactPathDesktop = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/pc_step3_centered_desktop.png';
    fs.copyFileSync(desktopScreenshotPath, artifactPathDesktop);

    // 2. Mobile Verification (390 x 844)
    console.log('📱 Verifying Mobile View (390 x 844)...');
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await new Promise(r => setTimeout(r, 400));

    const mobileScreenshotPath = path.join(screenshotsDir, 'pc_step3_centered_mobile.png');
    await page.screenshot({ path: mobileScreenshotPath, fullPage: false });
    console.log(`📸 Mobile screenshot saved: ${mobileScreenshotPath}`);

    const artifactPathMobile = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/pc_step3_centered_mobile.png';
    fs.copyFileSync(mobileScreenshotPath, artifactPathMobile);

    console.log('🎉 Step 3 Header Alignment Test PASSED 100%!');
  } catch (err) {
    console.error('❌ Test failed with error:', err);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
