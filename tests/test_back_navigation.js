const puppeteer = require('puppeteer');

(async () => {
  console.log('🚀 Starting Back Navigation & Receipt Routing Verification...');
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });

  try {
    // -------------------------------------------------------------
    // Test 1: Step-by-step navigation in /book.html
    // -------------------------------------------------------------
    console.log('\n--- TEST 1: Booking Wizard Step Navigation ---');
    await page.goto('http://localhost:3000/book.html', { waitUntil: 'networkidle2' });

    // Step 1: Verify "العودة للموقع الرئيسي" button exists and points to index.html
    const step1BackBtn = await page.$('#wizardStep1 .step-nav-actions .btn-prev-step');
    if (!step1BackBtn) throw new Error('Step 1 Return to Main Site button not found');
    const href = await page.evaluate(el => el.getAttribute('href'), step1BackBtn);
    const text = await page.evaluate(el => el.innerText.trim(), step1BackBtn);
    console.log(`✓ Step 1 Back button: text="${text}", href="${href}"`);
    if (!href.includes('index.html')) throw new Error(`Step 1 back button does not link to index.html (got ${href})`);

    // Select category and pace in Step 1
    await page.click('#entityChoiceVolunteer');
    await page.click('#sessionChoiceSingle');

    // Click Next to Step 2
    await page.click('#wizardStep1 .btn-next-step');
    await new Promise(r => setTimeout(r, 200));

    // Verify Step 2 is active
    let isStep2Visible = await page.evaluate(() => {
      const s2 = document.getElementById('wizardStep2');
      return s2 && s2.style.display !== 'none' && s2.classList.contains('active');
    });
    if (!isStep2Visible) throw new Error('Step 2 is not active after Next from Step 1');
    console.log('✓ Successfully advanced to Step 2');

    // Enter data in Step 2
    await page.type('#organizerName', 'أحمد المحمدي');
    await page.type('#executorName', 'فريق مجرة التطوعي');
    await page.type('#whatsappNumber', '05550000001');

    // Click "السابق" in Step 2 to go back to Step 1
    await page.click('#wizardStep2 .btn-prev-step');
    await new Promise(r => setTimeout(r, 200));

    // Verify Step 1 is active and choices preserved
    let isStep1Visible = await page.evaluate(() => {
      const s1 = document.getElementById('wizardStep1');
      return s1 && s1.style.display !== 'none' && s1.classList.contains('active');
    });
    if (!isStep1Visible) throw new Error('Step 1 is not active after clicking السابق in Step 2');
    const savedCat = await page.evaluate(() => document.getElementById('applicantCategory').value);
    const savedPace = await page.evaluate(() => document.getElementById('sessionType').value);
    console.log(`✓ Returned to Step 1 successfully. Preserved values: category=${savedCat}, sessionType=${savedPace}`);
    if (savedCat !== 'volunteer' || savedPace !== 'single') throw new Error('Step 1 values were lost!');

    // Advance to Step 2 again and check input values are still there
    await page.click('#wizardStep1 .btn-next-step');
    await new Promise(r => setTimeout(r, 200));
    const savedOrgName = await page.evaluate(() => document.getElementById('organizerName').value);
    const savedExecName = await page.evaluate(() => document.getElementById('executorName').value);
    console.log(`✓ Advanced back to Step 2. Preserved values: organizer="${savedOrgName}", executor="${savedExecName}"`);
    if (savedOrgName !== 'أحمد المحمدي' || savedExecName !== 'فريق مجرة التطوعي') {
      throw new Error('Step 2 field values were wiped!');
    }

    // -------------------------------------------------------------
    // Test 2: Receipt Voucher Navigation (?from=admin)
    // -------------------------------------------------------------
    console.log('\n--- TEST 2: Voucher Opened from Admin (?from=admin) ---');
    // Fetch a valid booking ID from DB or endpoint
    const bookingsRes = await page.evaluate(async () => {
      const res = await fetch('/api/public/calendar-events');
      return res.json();
    });
    const testBookingId = (bookingsRes && bookingsRes.data && bookingsRes.data[0] && bookingsRes.data[0].id) || 'MJR-2026-0001';

    await page.goto(`http://localhost:3000/voucher/${testBookingId}?admin=1&from=admin`, { waitUntil: 'networkidle2' });

    // Check back button attributes and click behavior
    const voucherBackBtn = await page.$('#btnVoucherBack');
    if (!voucherBackBtn) throw new Error('Voucher back button #btnVoucherBack not found');
    const backHref = await page.evaluate(el => el.getAttribute('href'), voucherBackBtn);
    const backTitle = await page.evaluate(el => el.getAttribute('title'), voucherBackBtn);
    console.log(`✓ Admin Voucher Back button: href="${backHref}", title="${backTitle}"`);
    if (!backHref.includes('admin.html') || !backHref.includes('requests')) {
      throw new Error(`Admin voucher back button did not point to requests tab: got ${backHref}`);
    }

    // Click back button and verify navigation to admin.html with requests tab
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle2' }),
      page.click('#btnVoucherBack')
    ]);
    const currentUrl = page.url();
    console.log(`✓ Navigated URL after clicking back: ${currentUrl}`);
    if (!currentUrl.includes('admin.html')) throw new Error('Did not navigate to admin.html');

    // -------------------------------------------------------------
    // Test 3: Receipt Voucher Navigation (?from=archive)
    // -------------------------------------------------------------
    console.log('\n--- TEST 3: Voucher Opened from Archive (?from=archive) ---');
    await page.goto(`http://localhost:3000/voucher/${testBookingId}?admin=1&from=archive`, { waitUntil: 'networkidle2' });
    const archiveBackBtn = await page.$('#btnVoucherBack');
    const archiveBackHref = await page.evaluate(el => el.getAttribute('href'), archiveBackBtn);
    console.log(`✓ Archive Voucher Back button href: "${archiveBackHref}"`);
    if (!archiveBackHref.includes('archive')) {
      throw new Error(`Archive voucher back button did not point to archive: got ${archiveBackHref}`);
    }

    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle2' }),
      page.click('#btnVoucherBack')
    ]);
    const archiveUrl = page.url();
    console.log(`✓ Navigated URL after clicking back: ${archiveUrl}`);
    if (!archiveUrl.includes('admin.html')) throw new Error('Did not navigate to admin.html');

    // -------------------------------------------------------------
    // Test 4: Receipt Voucher Navigation (?from=public / Visitor)
    // -------------------------------------------------------------
    console.log('\n--- TEST 4: Voucher Opened by Public Visitor (?from=public) ---');
    // Clear any admin tokens in localStorage to simulate visitor
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    });

    const trackRes = await page.evaluate(async (bId) => {
      const res = await fetch(`/api/bookings/track/${bId}`);
      return res.json();
    }, testBookingId);
    const rToken = (trackRes && trackRes.booking && trackRes.booking.receipt_token) ? trackRes.booking.receipt_token : '';
    await page.goto(`http://localhost:3000/voucher/${testBookingId}?from=public${rToken ? '&token=' + rToken : ''}`, { waitUntil: 'networkidle2' });
    const publicBackBtn = await page.$('#btnVoucherBack');
    const publicBackHref = await page.evaluate(el => el.getAttribute('href'), publicBackBtn);
    console.log(`✓ Public Voucher Back button href: "${publicBackHref}"`);
    if (!publicBackHref.includes('index.html')) {
      throw new Error(`Public voucher back button did not point to index.html: got ${publicBackHref}`);
    }

    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle2' }),
      page.click('#btnVoucherBack')
    ]);
    const publicDestUrl = page.url();
    console.log(`✓ Navigated URL after clicking back as visitor: ${publicDestUrl}`);
    if (!publicDestUrl.includes('index.html') && !publicDestUrl.endsWith(':3000/')) {
      throw new Error(`Did not navigate to index.html or root: got ${publicDestUrl}`);
    }

    console.log('\n============================================================');
    console.log('🎉 ALL BACK NAVIGATION & RECEIPT ROUTING AUDITS PASSED 100%!');
    console.log('============================================================\n');

  } finally {
    await browser.close();
  }
})();
