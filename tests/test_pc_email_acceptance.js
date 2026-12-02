const puppeteer = require('puppeteer');

(async () => {
  console.log('🚀 Starting Comprehensive PC Email Acceptance Test...');

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });

    const testEmails = [
      'h.cakir@doorbeyondwar.org',
      '  nour.ghasheem@gmail.com  ',
      'INFO@MAJARRA.CENTER',
      'test.user+tag@domain.co.uk'
    ];

    for (const testEmail of testEmails) {
      console.log(`\n📧 Testing booking submission with email: "${testEmail}"`);
      await page.goto('http://127.0.0.1:3000/pc-booking.html', { waitUntil: 'networkidle2' });

      // Step 1: Select PC-02
      await page.waitForSelector('#card-station-PC-02', { timeout: 5000 });
      await page.click('#card-station-PC-02');
      await page.click('#btn-step-1-next');

      // Step 2: Time Selection
      await page.waitForSelector('#pcStartTimeWrapper .custom-select-trigger', { timeout: 5000 });
      await page.click('#pcStartTimeWrapper .custom-select-trigger');
      await page.waitForSelector('#pcStartTimeMenu .custom-option:not(.disabled)', { timeout: 5000 });
      const startOpts = await page.$$('#pcStartTimeMenu .custom-option:not(.disabled)');
      if (startOpts[0]) await startOpts[0].click();

      await page.waitForSelector('#pcEndTimeWrapper .custom-select-trigger', { timeout: 5000 });
      await page.click('#pcEndTimeWrapper .custom-select-trigger');
      await page.waitForSelector('#pcEndTimeMenu .custom-option:not(.disabled)', { timeout: 5000 });
      const endOpts = await page.$$('#pcEndTimeMenu .custom-option:not(.disabled)');
      if (endOpts[0]) await endOpts[0].click();

      await page.waitForSelector('#btn-step-2-next:not([disabled])', { timeout: 5000 });
      await page.click('#btn-step-2-next');

      // Step 3: Fill Form
      await page.waitForSelector('#step-panel-3.is-active', { timeout: 5000 });
      await page.type('#pc-user-name', 'محمد نور');
      await page.type('#pc-user-whatsapp', '05343657858');
      await page.type('#pc-user-email', testEmail);

      // Submit Form
      await page.click('#btn-submit-pc-booking');

      // Check if error toast appears
      await new Promise(r => setTimeout(r, 600));
      const errorToast = await page.evaluate(() => {
        const toast = document.querySelector('.toast-notification.error, .toast.error');
        return toast ? toast.innerText : null;
      });

      if (errorToast && errorToast.includes('بريد')) {
        throw new Error(`Email validation failed unexpectedly for "${testEmail}": ${errorToast}`);
      }

      // Check if Digital Pass modal opens
      await page.waitForSelector('#passModal.is-open', { timeout: 8000 });
      const passCode = await page.$eval('#pass-code-val', el => el.innerText);
      console.log(`✅ Success! Digital Pass Issued with Code: ${passCode}`);
    }

    console.log('\n🎉 ALL EMAIL ACCEPTANCE TESTS PASSED 100%!');
  } catch (err) {
    console.error('❌ Test failed with error:', err);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
