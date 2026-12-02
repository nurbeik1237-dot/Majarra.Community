const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

(async () => {
  console.log('🚀 Starting Simplified PC Pass Modal Verification Test...');

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 1000 });

    console.log('🌐 Loading http://127.0.0.1:3000/pc-booking.html ...');
    await page.goto('http://127.0.0.1:3000/pc-booking.html', { waitUntil: 'networkidle2' });

    // Step 1: Select Station PC-03
    await page.waitForSelector('#card-station-PC-03', { timeout: 5000 });
    await page.click('#card-station-PC-03');
    await page.waitForSelector('#btn-step-1-next:not([disabled])');
    await page.click('#btn-step-1-next');

    // Step 2: Time Selection
    await page.waitForSelector('.day-chip.is-selected', { timeout: 5000 });
    await page.waitForSelector('#pcStartTimeWrapper .custom-select-trigger', { timeout: 5000 });
    await page.click('#pcStartTimeWrapper .custom-select-trigger');
    await page.waitForSelector('#pcStartTimeMenu .custom-option:not(.disabled)', { timeout: 5000 });
    const startOptions = await page.$$('#pcStartTimeMenu .custom-option:not(.disabled)');
    if (startOptions.length > 0) await startOptions[0].click();

    await page.waitForSelector('#pcEndTimeWrapper .custom-select-trigger', { timeout: 5000 });
    await page.click('#pcEndTimeWrapper .custom-select-trigger');
    await page.waitForSelector('#pcEndTimeMenu .custom-option:not(.disabled)', { timeout: 5000 });
    const endOptions = await page.$$('#pcEndTimeMenu .custom-option:not(.disabled)');
    if (endOptions.length > 0) await endOptions[0].click();

    await page.waitForSelector('#btn-step-2-next:not([disabled])', { timeout: 5000 });
    await page.click('#btn-step-2-next');

    // Step 3: Enter Details
    await page.waitForSelector('#step-panel-3.is-active', { timeout: 5000 });
    await page.type('#pc-user-name', 'نور بيك');
    await page.type('#pc-user-whatsapp', '05343657858');
    await page.type('#pc-user-email', 'h.cakir@doorbeyondwar.org');

    console.log('Submitting booking...');
    await page.evaluate(() => {
      document.getElementById('btn-submit-pc-booking').click();
    });

    // Wait for passModal
    await page.waitForFunction(() => {
      const el = document.getElementById('passModal');
      return el && window.getComputedStyle(el).display === 'flex';
    }, { timeout: 8000 });

    console.log('✅ Pass modal is open!');

    // Check buttons state inside modal
    const buttonsCheck = await page.evaluate(() => {
      const modal = document.getElementById('passModal');
      const allText = modal.innerText;
      const waBtn = document.getElementById('pass-whatsapp-inquiry-btn');
      const exitBtn = document.getElementById('pass-exit-home-btn');

      return {
        hasWaBtn: !!waBtn && waBtn.offsetParent !== null,
        hasExitBtn: !!exitBtn && exitBtn.offsetParent !== null,
        exitHref: exitBtn ? exitBtn.getAttribute('href') : null,
        hasPrintBtn: allText.includes('طباعة') || allText.includes('PDF'),
        hasNewBookingBtn: allText.includes('حجز جلسة جديدة')
      };
    });

    console.log('📊 Buttons Check:', JSON.stringify(buttonsCheck, null, 2));

    if (!buttonsCheck.hasWaBtn) {
      throw new Error('WhatsApp button is missing!');
    }
    if (!buttonsCheck.hasExitBtn || buttonsCheck.exitHref !== 'bio.html') {
      throw new Error(`Exit button has incorrect href: expected bio.html, got ${buttonsCheck.exitHref}`);
    }
    if (buttonsCheck.hasPrintBtn) {
      throw new Error('Print button was NOT removed!');
    }
    if (buttonsCheck.hasNewBookingBtn) {
      throw new Error('New booking button was NOT removed!');
    }

    console.log('🎯 Verified: Only WhatsApp & Exit buttons are present. Print & New Booking buttons removed completely!');

    // Capture screenshot
    const shotPath = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/pc_pass_modal_simplified.png';
    await page.screenshot({ path: shotPath });
    console.log(`📸 Screenshot saved: ${shotPath}`);

    // Test Exit button navigation
    console.log('Testing Exit button click...');
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle2' }),
      page.click('#pass-exit-home-btn')
    ]);

    const finalUrl = page.url();
    console.log('Navigated to:', finalUrl);
    if (!finalUrl.includes('bio')) {
      throw new Error(`Expected redirect to bio.html, got: ${finalUrl}`);
    }

    console.log('🎉 ALL MODAL BUTTON CHECKS PASSED 100%! Exited to bio.html successfully!');
  } catch (err) {
    console.error('❌ Test failed with error:', err);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
