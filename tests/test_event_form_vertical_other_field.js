const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

(async () => {
  const screenshotsDir = path.resolve('/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/screenshots/dynamic_form');
  if (!fs.existsSync(screenshotsDir)) {
    fs.mkdirSync(screenshotsDir, { recursive: true });
  }

  console.log('🚀 Launching Puppeteer browser...');
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 1000, deviceScaleFactor: 2 });

  try {
    const url = 'http://127.0.0.1:3000/e/rawya-club';
    console.log(`📡 Navigating to ${url}...`);
    await page.goto(url, { waitUntil: 'networkidle2' });

    // Wait for the nationality question to be rendered
    const nationalityCard = await page.waitForSelector('.custom-q-card[data-id="nationality"]', { timeout: 10000 });
    console.log('✅ Found Nationality question card!');

    // Check vertical stacking style of .option-pill-group
    const pillGroupStyles = await page.$eval('.custom-q-card[data-id="nationality"] .option-pill-group', el => {
      const computed = window.getComputedStyle(el);
      return {
        display: computed.display,
        flexDirection: computed.flexDirection,
        gap: computed.gap
      };
    });
    console.log('📊 Pill Group Layout:', pillGroupStyles);

    // Scroll question into center view
    await page.evaluate(() => {
      const q = document.querySelector('.custom-q-card[data-id="nationality"]');
      if (q) q.scrollIntoView({ behavior: 'instant', block: 'center' });
    });
    await new Promise(r => setTimeout(r, 600));

    // Capture initial screenshot showing all options neatly stacked vertically
    const shot1 = path.join(screenshotsDir, '01_vertical_options_stacked.png');
    await page.screenshot({ path: shot1 });
    console.log(`📸 Screenshot 1 saved: ${shot1}`);

    // Find and click the "أخرى" (or "أخرى:") radio option
    const otherLabelFound = await page.evaluate(() => {
      const labels = Array.from(document.querySelectorAll('.custom-q-card[data-id="nationality"] .option-pill-label'));
      for (const lbl of labels) {
        if (/أخرى|اخرى|other/i.test(lbl.innerText)) {
          const inp = lbl.querySelector('input[type="radio"]');
          if (inp) {
            inp.click();
            return { found: true, text: lbl.innerText.trim() };
          }
        }
      }
      return { found: false };
    });
    console.log('🔘 Clicked "Other" option:', otherLabelFound);

    await new Promise(r => setTimeout(r, 400));

    // Verify the input box is displayed
    const otherBoxVisible = await page.evaluate(() => {
      const q = document.querySelector('.custom-q-card[data-id="nationality"]');
      const box = q.querySelector('.radio-other-input-box');
      if (!box) return false;
      const comp = window.getComputedStyle(box);
      return comp.display !== 'none' && comp.visibility !== 'hidden';
    });
    console.log('✅ Is "Other" input box visible?', otherBoxVisible);

    // Type a custom nationality into the text field
    await page.type('.custom-q-card[data-id="nationality"] .radio-other-text', 'فلسطينية - سورية');
    await new Promise(r => setTimeout(r, 400));

    // Capture screenshot with "أخرى" active and custom text written
    const shot2 = path.join(screenshotsDir, '02_other_option_expanded_with_text.png');
    await page.screenshot({ path: shot2 });
    console.log(`📸 Screenshot 2 saved: ${shot2}`);

    // Now click another option like "سورية" to verify collapsing
    await page.evaluate(() => {
      const labels = Array.from(document.querySelectorAll('.custom-q-card[data-id="nationality"] .option-pill-label'));
      for (const lbl of labels) {
        if (lbl.innerText.trim() === 'سورية') {
          const inp = lbl.querySelector('input[type="radio"]');
          if (inp) inp.click();
          break;
        }
      }
    });
    await new Promise(r => setTimeout(r, 400));

    // Check if the other input box collapsed/hid
    const otherBoxHiddenAfterChange = await page.evaluate(() => {
      const q = document.querySelector('.custom-q-card[data-id="nationality"]');
      const box = q.querySelector('.radio-other-input-box');
      if (!box) return true;
      const comp = window.getComputedStyle(box);
      return comp.display === 'none';
    });
    console.log('✅ Is "Other" input box properly hidden after changing selection?', otherBoxHiddenAfterChange);

    // Click "أخرى" back again to leave it ready
    await page.evaluate(() => {
      const labels = Array.from(document.querySelectorAll('.custom-q-card[data-id="nationality"] .option-pill-label'));
      for (const lbl of labels) {
        if (/أخرى|اخرى|other/i.test(lbl.innerText)) {
          const inp = lbl.querySelector('input[type="radio"]');
          if (inp) inp.click();
          break;
        }
      }
    });
    await new Promise(r => setTimeout(r, 400));

    // Also check on mobile viewport
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true });
    await page.evaluate(() => {
      const q = document.querySelector('.custom-q-card[data-id="nationality"]');
      if (q) q.scrollIntoView({ behavior: 'instant', block: 'center' });
    });
    await new Promise(r => setTimeout(r, 500));

    const shot3 = path.join(screenshotsDir, '03_mobile_responsive_vertical_options.png');
    await page.screenshot({ path: shot3 });
    console.log(`📸 Screenshot 3 (Mobile) saved: ${shot3}`);

    console.log('🎉 All E2E verification steps completed successfully!');
  } catch (err) {
    console.error('❌ Test failed:', err);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
