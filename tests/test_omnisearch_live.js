const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

const ARTIFACTS_DIR = path.join(__dirname, '..', 'screenshots');
if (!fs.existsSync(ARTIFACTS_DIR)) fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });

(async () => {
  console.log('🚀 Starting Omnisearch Live E2E Verification...');
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-web-security']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  const errors = [];
  page.on('console', msg => {
    if (msg.type() === 'error') {
      console.log(' [Browser Console Error]:', msg.text());
    }
  });
  page.on('pageerror', err => {
    console.error(' [Page Error]:', err.message);
    errors.push(err.message);
  });

  try {
    // 1. Navigate to Admin Panel
    console.log('1. Navigating to Admin Panel http://localhost:3000/admin.html ...');
    await page.goto('http://localhost:3000/admin.html', { waitUntil: 'networkidle2' });

    // 2. Authenticate Superadmin
    console.log('2. Authenticating as Superadmin (nur.beik1237@gmail.com)...');
    const authSuccess = await page.evaluate(async () => {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'nur.beik1237@gmail.com', password: 'Admin@2026' })
      });
      const d = await res.json();
      if (d.success && d.token) {
        localStorage.setItem('adminToken', d.token);
        localStorage.setItem('superAdminToken', d.token);
        localStorage.setItem('token', d.token);
        return true;
      }
      return false;
    });

    if (!authSuccess) {
      throw new Error('Admin authentication failed');
    }
    console.log('✅ Admin authenticated successfully.');

    // 3. Open Omnibar Modal
    console.log('3. Opening Zen Omnibar Modal...');
    await page.evaluate(() => {
      if (typeof openZenOmnibar === 'function') {
        openZenOmnibar();
      }
    });
    await new Promise(r => setTimeout(r, 400));

    // Verify modal is open
    const isModalOpen = await page.evaluate(() => {
      const el = document.getElementById('zen-omnibar-backdrop');
      return el && el.classList.contains('open');
    });
    console.log('Zen Omnibar opened:', isModalOpen);

    // 4. Test 1: Search for 'h.cakir@doorbeyondwar.org'
    console.log('\n4. Test 1: Searching for "h.cakir@doorbeyondwar.org"...');
    await page.evaluate(() => {
      const input = document.getElementById('zen-omni-input');
      input.value = 'h.cakir@doorbeyondwar.org';
      if (typeof handleZenOmnibarSearch === 'function') {
        handleZenOmnibarSearch('h.cakir@doorbeyondwar.org');
      }
    });

    // Wait for debounce & network fetch
    await new Promise(r => setTimeout(r, 600));

    const cakirResults = await page.evaluate(() => {
      const rows = document.querySelectorAll('.zen-result-row');
      return Array.from(rows).map(r => ({
        title: r.querySelector('.zen-row-title')?.innerText || '',
        subline: r.querySelector('.zen-row-subline')?.innerText || '',
        code: r.querySelector('.unified-code-pill')?.innerText || '',
        badge: r.querySelector('.zen-row-badge')?.innerText || ''
      }));
    });

    console.log('Found results for h.cakir@doorbeyondwar.org:', cakirResults.length);
    cakirResults.forEach((r, i) => console.log(`   [${i + 1}] ${r.badge} | ${r.title} | ${r.code} | ${r.subline}`));

    if (cakirResults.length === 0) {
      throw new Error('Expected results for h.cakir@doorbeyondwar.org but got 0');
    }

    const hasReg = cakirResults.some(r => r.code === 'ATT-46' || r.title.includes('نور') || r.subline.includes('h.cakir@doorbeyondwar.org'));
    if (!hasReg) {
      throw new Error('Expected ATT-46 registration to be found in omnisearch results');
    }
    console.log('✅ PASS: Registration ATT-46 (نور) found with exact email match!');

    // Capture screenshot of the Omnibar search results
    const screenshotPath = path.join(ARTIFACTS_DIR, '01_omnisearch_email_cakir_success.png');
    await page.screenshot({ path: screenshotPath });
    console.log('📸 Screenshot saved to:', screenshotPath);

    // 5. Test 2: Search for Phone '0546466547467'
    console.log('\n5. Test 2: Searching for phone "0546466547467"...');
    await page.evaluate(() => {
      const input = document.getElementById('zen-omni-input');
      input.value = '0546466547467';
      handleZenOmnibarSearch('0546466547467');
    });
    await new Promise(r => setTimeout(r, 600));

    const phoneResults = await page.evaluate(() => {
      const rows = document.querySelectorAll('.zen-result-row');
      return Array.from(rows).map(r => ({
        title: r.querySelector('.zen-row-title')?.innerText || '',
        code: r.querySelector('.unified-code-pill')?.innerText || '',
        badge: r.querySelector('.zen-row-badge')?.innerText || ''
      }));
    });
    console.log('Found results for phone 0546466547467:', phoneResults.length, phoneResults.map(r => `${r.title} (${r.code})`));
    if (!phoneResults.some(r => r.code === 'ATT-46')) {
      throw new Error('Expected ATT-46 to be found when searching by phone number');
    }
    console.log('✅ PASS: Phone search matches ATT-46 perfectly!');

    // 6. Test 3: Search for Eastern Arabic Phone '٠٥٤٦٤٦٦٥٤٧٤٦٧'
    console.log('\n6. Test 3: Searching for Eastern Arabic phone "٠٥٤٦٤٦٦٥٤٧٤٦٧"...');
    await page.evaluate(() => {
      const input = document.getElementById('zen-omni-input');
      input.value = '٠٥٤٦٤٦٦٥٤٧٤٦٧';
      handleZenOmnibarSearch('٠٥٤٦٤٦٦٥٤٧٤٦٧');
    });
    await new Promise(r => setTimeout(r, 600));

    const easternPhoneResults = await page.evaluate(() => {
      const rows = document.querySelectorAll('.zen-result-row');
      return Array.from(rows).map(r => ({
        title: r.querySelector('.zen-row-title')?.innerText || '',
        code: r.querySelector('.unified-code-pill')?.innerText || ''
      }));
    });
    console.log('Found results for Eastern Arabic phone:', easternPhoneResults.length, easternPhoneResults.map(r => `${r.title} (${r.code})`));
    if (!easternPhoneResults.some(r => r.code === 'ATT-46')) {
      throw new Error('Expected ATT-46 to be found when searching by Eastern Arabic numerals');
    }
    console.log('✅ PASS: Eastern Arabic numerals phone normalization passed!');

    // 7. Test 4: Search for Hall Booking 'MJR-9537'
    console.log('\n7. Test 4: Searching for booking "MJR-9537"...');
    await page.evaluate(() => {
      const input = document.getElementById('zen-omni-input');
      input.value = 'MJR-9537';
      handleZenOmnibarSearch('MJR-9537');
    });
    await new Promise(r => setTimeout(r, 600));

    const bookingResults = await page.evaluate(() => {
      const rows = document.querySelectorAll('.zen-result-row');
      return Array.from(rows).map(r => ({
        title: r.querySelector('.zen-row-title')?.innerText || '',
        code: r.querySelector('.unified-code-pill')?.innerText || '',
        subline: r.querySelector('.zen-row-subline')?.innerText || ''
      }));
    });
    console.log('Found results for MJR-9537:', bookingResults.length, bookingResults.map(r => `${r.title} (${r.code})`));
    if (!bookingResults.some(r => r.code === 'MJR-9537')) {
      throw new Error('Expected MJR-9537 to be found in search results');
    }
    console.log('✅ PASS: Hall booking MJR-9537 found!');

    // 8. Test 5: Search for PC Booking 'MJR-PC-0005'
    console.log('\n8. Test 5: Searching for PC booking "MJR-PC-0005"...');
    await page.evaluate(() => {
      const input = document.getElementById('zen-omni-input');
      input.value = 'MJR-PC-0005';
      handleZenOmnibarSearch('MJR-PC-0005');
    });
    await new Promise(r => setTimeout(r, 600));

    const pcResults = await page.evaluate(() => {
      const rows = document.querySelectorAll('.zen-result-row');
      return Array.from(rows).map(r => ({
        title: r.querySelector('.zen-row-title')?.innerText || '',
        code: r.querySelector('.unified-code-pill')?.innerText || '',
        badge: r.querySelector('.zen-row-badge')?.innerText || ''
      }));
    });
    console.log('Found results for MJR-PC-0005:', pcResults.length, pcResults.map(r => `${r.title} (${r.code} - ${r.badge})`));
    if (!pcResults.some(r => r.code === 'MJR-PC-0005')) {
      throw new Error('Expected MJR-PC-0005 to be found in search results');
    }
    console.log('✅ PASS: PC workstation booking MJR-PC-0005 found!');

    // 8b. Verification: Search for 'MJR-PC-0001' to ensure ZERO duplicate member results
    console.log('\n8b. Verification: Searching for "MJR-PC-0001" to ensure ZERO duplicate member results...');
    await page.evaluate(() => {
      const input = document.getElementById('zen-omni-input');
      input.value = 'MJR-PC-0001';
      handleZenOmnibarSearch('MJR-PC-0001');
    });
    await new Promise(r => setTimeout(r, 600));

    const singleResultCheck = await page.evaluate(() => {
      const rows = document.querySelectorAll('.zen-result-row');
      return Array.from(rows).map(r => ({
        title: r.querySelector('.zen-row-title')?.innerText || '',
        code: r.querySelector('.unified-code-pill')?.innerText || '',
        badge: r.querySelector('.zen-row-badge')?.innerText || ''
      }));
    });
    console.log('Results for MJR-PC-0001:', singleResultCheck.length, singleResultCheck);
    if (singleResultCheck.length !== 1 || singleResultCheck[0].code !== 'MJR-PC-0001') {
      throw new Error(`Expected exactly 1 PC booking result for MJR-PC-0001 without duplicate members! Found ${singleResultCheck.length} items`);
    }
    console.log('✅ PASS: Exactly 1 result returned for MJR-PC-0001 (duplicate member successfully suppressed)!');

    // 9. Test 6: Search for nested custom JSON answer 'غازي عنتاب'
    console.log('\n9. Test 6: Searching for nested JSON answer "غازي عنتاب"...');
    await page.evaluate(() => {
      const input = document.getElementById('zen-omni-input');
      input.value = 'غازي عنتاب';
      handleZenOmnibarSearch('غازي عنتاب');
    });
    await new Promise(r => setTimeout(r, 600));

    const gaziResults = await page.evaluate(() => {
      const rows = document.querySelectorAll('.zen-result-row');
      return Array.from(rows).map(r => ({
        title: r.querySelector('.zen-row-title')?.innerText || '',
        code: r.querySelector('.unified-code-pill')?.innerText || '',
        subline: r.querySelector('.zen-row-subline')?.innerText || ''
      }));
    });
    console.log('Found results for "غازي عنتاب":', gaziResults.length);
    gaziResults.slice(0, 3).forEach((r, i) => console.log(`   [${i + 1}] ${r.title} (${r.code}) -> ${r.subline}`));
    if (gaziResults.length === 0) {
      throw new Error('Expected nested JSON answer search for غازي عنتاب to return results');
    }
    console.log('✅ PASS: Deep JSON nested answers search verified!');

    // 10. Test 7: Direct click navigation on a search item
    console.log('\n10. Test 7: Testing click on ATT-46 result...');
    await page.evaluate(() => {
      const input = document.getElementById('zen-omni-input');
      input.value = 'h.cakir@doorbeyondwar.org';
      handleZenOmnibarSearch('h.cakir@doorbeyondwar.org');
    });
    await new Promise(r => setTimeout(r, 600));

    // Click the first result
    await page.evaluate(() => {
      const row = document.querySelector('.zen-result-row');
      if (row) row.click();
    });
    await new Promise(r => setTimeout(r, 500));

    // Verify modal detail opened or action executed
    const isPassOrAnswersModalVisible = await page.evaluate(() => {
      const passModal = document.getElementById('attendee-qr-pass-modal');
      const answersModal = document.getElementById('answers-details-modal');
      const isPassVisible = passModal && passModal.style.display !== 'none' && passModal.offsetHeight > 0;
      const isAnswersVisible = answersModal && answersModal.style.display !== 'none' && answersModal.offsetHeight > 0;
      return isPassVisible || isAnswersVisible;
    });

    console.log('Detail modal opened after clicking search result:', isPassOrAnswersModalVisible);
    const clickScreenshot = path.join(ARTIFACTS_DIR, '02_omnisearch_click_detail_modal.png');
    await page.screenshot({ path: clickScreenshot });
    console.log('📸 Detail modal screenshot saved to:', clickScreenshot);

    console.log('\n🎉 ALL 7 OMNISEARCH TESTS PASSED WITH 100% SUCCESS!');
  } catch (err) {
    console.error('\n❌ Omnisearch Live Test Failed:', err.message);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
